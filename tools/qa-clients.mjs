// Drives the Foundry clients of a running `start-dev` session from Node, over the debug port of its Chromium. For
// in-world QA the MCP is clumsy at: many page reloads, or two clients at once. Import it from a throwaway script
// (recipe in .agents/skills/dev-world-qa/SKILL.md); it writes nothing to the world except the
// fixtures of `createFixtures` and the temporary user of `joinSecondClient`.
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const DEBUG_URL = 'http://127.0.0.1:9222';
const FOUNDRY_URL = 'http://127.0.0.1:32000';
const PROBLEM_LEVELS = ['error', 'warning', 'assert'];

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error(`Cannot connect to ${url}`));
  });
  const pending = new Map();
  const events = [];
  let lastId = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) return events.push(message);
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  };
  socket.onclose = () => {
    for (const { reject } of pending.values()) reject(new Error('The browser closed the connection'));
    pending.clear();
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      if (socket.readyState !== WebSocket.OPEN) return reject(new Error('The connection to the browser is closed'));
      const id = ++lastId;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  return { send, events, close: () => socket.close() };
}

/** Repeats a check until it returns something truthy; an error, as while a page navigates, counts as not yet. */
async function until(check, what, timeout = 60_000) {
  const end = Date.now() + timeout;
  let lastError;
  while (Date.now() < end) {
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${what}`, { cause: lastError });
}

/** The text of a console or exception event that reports a problem. */
function problemText({ method, params }) {
  if (method === 'Runtime.exceptionThrown') {
    const { exception, text } = params.exceptionDetails;
    return exception?.description ?? text;
  }
  if (method === 'Runtime.consoleAPICalled' && PROBLEM_LEVELS.includes(params.type)) {
    return `${params.type}: ${params.args.map((arg) => arg.value ?? arg.description).join(' ')}`;
  }
  if (method === 'Log.entryAdded' && PROBLEM_LEVELS.includes(params.entry.level)) {
    return `${params.entry.level}: ${params.entry.text}`;
  }
  return null;
}

async function openClient(targetId) {
  const { send, events, close } = await connect(`${DEBUG_URL.replace('http', 'ws')}/devtools/page/${targetId}`);
  for (const domain of ['Runtime', 'Page', 'Log']) await send(`${domain}.enable`);
  // Enabling a domain replays what the page logged before.
  events.length = 0;

  /**
   * Runs a function in the page with one JSON argument and returns its JSON result. Return plain data: a document or
   * one of its collections fails with "Object reference chain is too long".
   */
  async function run(fn, arg = null) {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: `(${fn})(${JSON.stringify(arg)})`,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  const ready = () =>
    until(() => run(() => globalThis.game?.ready === true && (!canvas.scene || canvas.ready)), 'the world to be ready');

  /** Reloads the page and waits until the world is ready again. */
  async function reload() {
    await run(() => {
      globalThis.qaBeforeReload = true;
    });
    await send('Page.reload', { ignoreCache: true });
    await until(() => run(() => !globalThis.qaBeforeReload), 'the page to reload');
    await ready();
  }

  /** Views a scene and waits for its canvas. A reload returns the client to the active scene, so view it again. */
  async function viewScene(sceneId) {
    await run(async (id) => {
      await game.scenes.get(id).view();
    }, sceneId);
    await until(() => run((id) => canvas.ready && canvas.scene?.id === id, sceneId), 'the canvas of the scene');
  }

  /** The distinct errors and warnings of the page since the client was opened. */
  const problems = () => [...new Set(events.map(problemText).filter(Boolean))];

  return { run, ready, reload, viewScene, problems, close };
}

/** The Gamemaster client of the session. */
export async function gmClient() {
  const targets = await (await fetch(`${DEBUG_URL}/json/list`)).json();
  const target = targets.find(({ type, url }) => type === 'page' && url.startsWith(`${FOUNDRY_URL}/game`));
  if (!target) throw new Error(`No tab is on ${FOUNDRY_URL}/game: start the session first`);
  const client = await openClient(target.id);
  await client.ready();
  if (!(await client.run(() => game.user.isGM && game.world.id === 'oq-dev'))) {
    client.close();
    throw new Error('The tab is not a GM in oq-dev');
  }
  return client;
}

/** Runs a script written for the `evaluate_script` tool of the MCP: one function expression in a file of `tools/`. */
async function runScript(client, name) {
  const source = await readFile(new URL(name, import.meta.url), 'utf8');
  return client.run(source.trim().replace(/;$/, ''));
}

/**
 * Creates the linked and unlinked fixtures of `qa-fixtures-create.js` and views their scene.
 * @param {object} gm the client of `gmClient`
 * @returns {Promise<{scene: string, combat: string, actors: string[], tokens: Object<string, string>}>} their IDs
 */
export async function createFixtures(gm) {
  const ids = await runScript(gm, 'qa-fixtures-create.js');
  await gm.viewScene(ids.scene);
  return ids;
}

/** Removes the recorded fixtures, also after a reload or a failed creation; call it in a `finally`. */
export function removeFixtures(gm) {
  return runScript(gm, 'qa-fixtures-remove.js');
}

/**
 * Joins the world a second time, as a new user in a browser context of its own.
 * @param {object} gm the client of `gmClient`
 * @param {{name: string, role?: number}} user role 1 is a player, 4 a Gamemaster
 * @returns {Promise<object>} a client whose `leave` closes it and deletes the user; call it in a `finally`
 */
export async function joinSecondClient(gm, { name, role = 1 }) {
  const { webSocketDebuggerUrl } = await (await fetch(`${DEBUG_URL}/json/version`)).json();
  const browser = await connect(webSocketDebuggerUrl);
  const userId = await gm.run(async (data) => (await foundry.documents.User.implementation.create(data)).id, {
    name,
    role,
  });
  let browserContextId;
  let client;
  async function leave() {
    try {
      client?.close();
      if (browserContextId) await browser.send('Target.disposeBrowserContext', { browserContextId });
    } finally {
      browser.close();
      await gm.run(async (id) => {
        await game.users.get(id)?.delete();
      }, userId);
    }
  }
  try {
    ({ browserContextId } = await browser.send('Target.createBrowserContext'));
    const url = `${FOUNDRY_URL}/join`;
    const { targetId } = await browser.send('Target.createTarget', { url, browserContextId });
    client = await openClient(targetId);
    await until(() => client.run(() => Boolean(document.getElementById('join-game-form'))), 'the join form');
    await client.run((id) => {
      const form = document.getElementById('join-game-form');
      form.querySelector('[name=userId]').value = id;
      // Submitting navigates, which destroys this script: let it return first.
      setTimeout(() => form.querySelector('button[type=submit]').click(), 50);
    }, userId);
    await client.ready();
  } catch (error) {
    await leave();
    throw error;
  }
  return { ...client, leave };
}
