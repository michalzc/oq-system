// Browser suite for `start-dev test` in oq-dev: owner passives of items on disposable characters and NPCs. Builds a
// ring of protection in the effect editor and checks its AP in every item state, the eligible states ticked in the
// editor, the "Effects from items" group (state, switch, delete, no clipped text), a missing skill, copies of the
// ring on the same and another actor, a passive copied onto an actor and, on a temporary scene, two unlinked tokens
// of one actor. A ring of life moves current HP with the maximum on a character, an NPC and an unlinked token of each.
// Also a special ability's passive: its section and editor without states, its switch, and a named-skill change copied
// to another actor and rebound in the editor. Real reloads are not covered; the state one leaves the items of an
// unlinked token in is, by `unlinkSources`.
import { fixtureActors } from './fixture-actors.mjs';

const RING = 'QA Ring of protection with a long name';
const ABILITY = 'QA Thick hide of a very old troll';
const KINDS = ['character', 'npc'];

const text = (element) => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';
const change = (target, value, more) => ({ key: '', target, type: 'add', value, phase: 'initial', ...more });
const ap = (actor) => actor.system.attributes.ap.value;

function ringData(changes = [change('ap', 2)]) {
  return {
    name: RING,
    type: 'equipment',
    system: { state: 'readied' },
    effects: [{ name: 'QA Protection', system: { role: 'ownerWhileActive', changes } }],
  };
}

const hp = ({ system }) => `${system.attributes.hp.value}/${system.attributes.hp.max}`;

const setState = (item, state) => item.update({ 'system.state': state });

/**
 * Leaves an unlinked token's items as a page load does: their sources are copies of the entries in the token's delta,
 * not the same objects (`docs/foundry-v14-notes.md`, Unlinked tokens).
 */
function unlinkSources(actor) {
  const sources = actor.token.delta._source.items;
  sources.splice(0, sources.length, ...globalThis.foundry.utils.deepClone(sources));
}

/** The rows of the "Effects from items" group whose content does not fit in them. */
function clippedRows(rows) {
  return rows
    .filter((row) => row.scrollHeight > row.offsetHeight)
    .map((row) => `${text(row)}: ${row.scrollHeight} in ${row.offsetHeight}`)
    .join('; ');
}

export default async function itemPassives({ check, defer, until, section, note }) {
  const fixtures = fixtureActors({ defer });
  const createActor = (name, type) => fixtures.create({ name, type }, (id) => note(name, { actorId: id }));

  /** The actors of new unlinked tokens of one actor, on a temporary scene. */
  async function unlinkedActors(actor, names) {
    // Not in the fixture record: after a reload in the middle of the suite, delete the scene by hand.
    const scene = await globalThis.foundry.documents.Scene.implementation.create({
      name: 'QA item passives',
      active: false,
      navigation: false,
    });
    defer(() => scene.delete());
    note(`scene of ${names.join(', ')}`, { sceneId: scene.id });
    const tokens = [];
    for (const name of names) {
      const token = await actor.getTokenDocument({ name, x: 0, y: 0, actorLink: false }, { parent: scene });
      tokens.push(...(await scene.createEmbeddedDocuments('Token', [token.toObject()])));
    }
    return tokens.map((token) => token.actor);
  }

  /**
   * A ring with +4 HP maximum on an actor at HP 6/10 with 3 temporary HP: each step moves the points once.
   * `beforeStep` runs before each of them.
   */
  async function checkRingOfLife(label, actor, beforeStep = () => {}) {
    const steps = [];
    let updates = 0;
    const hook = globalThis.Hooks.on('updateActor', (updated) => (updates += updated === actor ? 1 : 0));
    const step = async (name, operation) => {
      updates = 0;
      beforeStep(actor);
      await operation();
      steps.push(`${name} ${hp(actor)} (${updates})`);
    };
    let ring;
    const theSwitch = (disabled) => ring.effects.contents[0].update({ disabled });
    try {
      await step('create', async () => {
        [ring] = await actor.createEmbeddedDocuments('Item', [ringData([change('hpMax', 4)])]);
      });
      await step('store', () => setState(ring, 'stored'));
      await step('carry', () => setState(ring, 'carried'));
      await step('ready', () => setState(ring, 'readied'));
      await step('switch off', () => theSwitch(true));
      await step('switch on', () => theSwitch(false));
      await step('prepare again', () => actor.reset());
      await step('delete', () => ring.delete());
    } finally {
      globalThis.Hooks.off('updateActor', hook);
    }
    const expected = [
      'create 10/14 (1)',
      'store 6/10 (1)',
      'carry 6/10 (0)',
      'ready 10/14 (1)',
      'switch off 6/10 (1)',
      'switch on 10/14 (1)',
      'prepare again 10/14 (0)',
      'delete 6/10 (1)',
    ];
    check(`${label}: a ring of life moves current HP`, steps.join() === expected.join(), steps.join(', '));
    const { temporary } = actor.system.attributes.hp;
    check(`${label}: and leaves temporary HP alone`, temporary === 3, `temporary ${temporary}`);
  }

  await section('effect editor', async () => {
    const actor = await createActor('QA passive editor', 'character');
    const [ring] = await actor.createEmbeddedDocuments('Item', [{ ...ringData(), effects: [] }]);
    await ring.sheet.render(true);
    ring.sheet.element.querySelector('[data-action=addEffect][data-role=ownerWhileActive]').click();
    const effect = await until(() => ring.effects.contents[0], 5000, 'the new passive');
    const boxes = () => [...(effect.sheet.element?.querySelectorAll('multi-checkbox input') ?? [])];
    await until(() => boxes().length, 5000, 'the eligible states in the editor');
    const states = boxes().map((box) => `${box.value}:${box.checked}`);
    check(
      'a new equipment passive works while readied',
      states.join() === 'readied:true,carried:false,stored:false',
      states.join(),
    );
    check('it transfers to the owner', effect.transfer === true);
    effect.sheet.element.querySelector('[data-action=addEffectChange]').click();
    const value = await until(
      () => effect.sheet.element.querySelector('[name="oqChanges.0.value"]'),
      5000,
      'the change row',
    );
    value.value = '2';
    effect.sheet.element.querySelector('button[type=submit]').click();
    await until(() => ap(actor) === 2, 5000, '2 AP from the readied ring');

    await setState(ring, 'carried');
    check('the carried ring gives nothing', ap(actor) === 0, `AP ${ap(actor)}`);
    const saveBoxes = async (wanted) => {
      await effect.sheet.render(true);
      await until(() => boxes().length, 5000, 'the editor to open again');
      for (const box of boxes()) if (box.checked !== wanted.includes(box.value)) box.click();
      effect.sheet.element.querySelector('button[type=submit]').click();
      await until(
        () => effect.toObject().system.eligibleStates.toSorted().join() === wanted.toSorted().join(),
        5000,
        `the eligible states ${wanted.join() || 'none'} to be stored`,
      );
    };
    await saveBoxes(['readied', 'carried']);
    check('with carried ticked it works while carried', ap(actor) === 2, `AP ${ap(actor)}`);
    await saveBoxes([]);
    check('with no state ticked it never works', ap(actor) === 0, `AP ${ap(actor)}`);
    await ring.sheet.close();
  });

  for (const type of KINDS) {
    await section(type, async () => {
      const actor = await createActor(`QA passive ${type}`, type);
      const [ring] = await actor.createEmbeddedDocuments('Item', [ringData()]);
      const effect = ring.effects.contents[0];
      const seen = [ap(actor)];
      for (const state of ['carried', 'stored', 'readied']) {
        await setState(ring, state);
        seen.push(ap(actor));
      }
      check(`${type}: AP readied, carried, stored, readied`, seen.join() === '2,0,0,2', seen.join());

      await actor.sheet.render(true);
      if (type === 'character') actor.sheet.changeTab('effects', 'primary');
      const rows = () => [...(actor.sheet.element?.querySelectorAll('.item-passives .item.effect') ?? [])];
      const rowShowing = (...parts) =>
        until(
          () => rows().find((row) => parts.every((part) => text(row).includes(part))),
          5000,
          `a row showing ${parts.join(', ')}`,
        );
      await rowShowing(RING, '(Readied)', 'Enabled');
      await setState(ring, 'carried');
      const ineligible = await rowShowing('(Carried)', 'Ineligible');
      const hint = ineligible.querySelector('.effect-state').dataset.tooltip ?? '';
      check(`${type}: the tooltip names the eligible states`, hint.includes('Readied'), hint);
      const clipped = clippedRows(rows());
      check(`${type}: the rows clip nothing`, !clipped, clipped);

      await setState(ring, 'readied');
      (await rowShowing('(Readied)')).querySelector('[data-action=toggleEffect]').click();
      await rowShowing('Disabled');
      check(`${type}: the switch turns off the effect on the item`, effect.disabled && ap(actor) === 0);
      rows()[0].querySelector('[data-action=toggleEffect]').click();
      await rowShowing('Enabled');
      check(`${type}: and on again, with no copy on the actor`, ap(actor) === 2 && actor.effects.size === 0);

      const gone = change('skillTest', 10, { selector: { type: 'skill', value: 'missing000000000' } });
      await effect.update({ 'system.changes': [change('ap', 2), gone] });
      await rowShowing('Missing target');
      check(`${type}: a missing skill leaves the other change working`, ap(actor) === 2, `AP ${ap(actor)}`);
      await setState(ring, 'stored');
      await rowShowing('Missing target', 'Ineligible');
      rows()[0].querySelector('[data-action=deleteEffect]').click();
      await until(() => !rows().length, 5000, 'the row to go');
      check(`${type}: deleting the row deletes the effect on the item`, ring.effects.size === 0);
      await actor.sheet.close();
    });
  }

  for (const type of KINDS) {
    await section(`${type} HP`, async () => {
      const actor = await createActor(`QA passive HP ${type}`, type);
      await actor.update({
        'system.characteristics.con': { base: 10, mod: 0 },
        'system.characteristics.siz': { base: 10, mod: 0 },
      });
      await actor.setOrdinaryHp(6);
      await actor.grantTemporaryPoints('hp', 3);
      check(`${type}: starts at HP 6/10`, hp(actor) === '6/10', hp(actor));
      const [unlinked] = await unlinkedActors(actor, [`QA token HP ${type}`]);
      await checkRingOfLife(type, actor);
      await checkRingOfLife(`${type}, unlinked token`, unlinked);
      await checkRingOfLife(`${type}, unlinked token as loaded`, unlinked, unlinkSources);
      check(`${type}: the token's ring leaves the actor alone`, hp(actor) === '6/10', hp(actor));
    });
  }

  await section('copies', async () => {
    const actorA = await createActor('QA passive A', 'character');
    const actorB = await createActor('QA passive B', 'npc');
    const [ring] = await actorA.createEmbeddedDocuments('Item', [ringData()]);
    const [twin] = await actorA.createEmbeddedDocuments('Item', [ring.toObject()]);
    const sources = actorA.system.attributes.ap.effects.contributions.map(({ effectId }) => effectId);
    check('two copies on one actor both count', ap(actorA) === 4, `AP ${ap(actorA)}`);
    check('and are told apart', new Set(sources).size === 2, sources.join());
    const [copy] = await actorB.createEmbeddedDocuments('Item', [ring.toObject()]);
    await ring.delete();
    await twin.delete();
    check('deleting the rings ends their benefit', ap(actorA) === 0 && actorA.effects.size === 0, `AP ${ap(actorA)}`);
    check('the copy keeps working on the other actor', ap(actorB) === 2 && actorB.effects.size === 0);
    await setState(copy, 'stored');
    check('and follows its own state', ap(actorB) === 0, `AP ${ap(actorB)}`);

    const [onActor] = await actorA.createEmbeddedDocuments('ActiveEffect', [copy.effects.contents[0].toObject()]);
    const { role, eligibleStates } = onActor.toObject().system;
    check(
      'a passive copied onto an actor becomes an ordinary effect',
      role === undefined && eligibleStates === undefined && !onActor.transfer,
      JSON.stringify({ role, eligibleStates, transfer: onActor.transfer }),
    );
  });

  for (const type of KINDS) {
    await section(`${type} ability`, async () => {
      const actor = await createActor(`QA ability ${type}`, type);
      const [ability] = await actor.createEmbeddedDocuments('Item', [{ name: ABILITY, type: 'specialAbility' }]);
      await ability.sheet.render(true);
      const buttons = [...ability.sheet.element.querySelectorAll('.item-effects [data-action=addEffect]')];
      const roles = buttons.map((button) => button.dataset.role).join();
      check(`${type}: the ability offers only "owner while active"`, roles === 'ownerWhileActive', roles);
      buttons[0].click();
      const effect = await until(() => ability.effects.contents[0], 5000, 'the new passive');
      const editor = () => effect.sheet.element;
      const add = await until(() => editor()?.querySelector('[data-action=addEffectChange]'), 5000, 'the editor');
      check(`${type}: the editor shows no eligible states`, !editor().querySelector('multi-checkbox'));
      const hint = text(editor().querySelector('.effect-role .hint'));
      check(`${type}: nor does its role hint mention them`, hint !== '' && !hint.includes('ticked'), hint);
      check(`${type}: none are stored`, effect.toObject().system.eligibleStates === undefined);
      add.click();
      const value = await until(() => editor().querySelector('[name="oqChanges.0.value"]'), 5000, 'the change row');
      value.value = '2';
      editor().querySelector('button[type=submit]').click();
      await until(() => ap(actor) === 2, 5000, '2 AP from the ability');
      await ability.sheet.close();

      await actor.sheet.render(true);
      if (type === 'character') actor.sheet.changeTab('effects', 'primary');
      const row = () => actor.sheet.element?.querySelector('.item-passives .item.effect');
      const rowShowing = (state) => until(() => text(row()).includes(state) && row(), 5000, `the row showing ${state}`);
      await rowShowing('Enabled');
      const source = text(row().querySelector('.effect-source'));
      check(`${type}: the row names the ability, with no state`, source === ABILITY, source);
      const clipped = clippedRows([row()]);
      check(`${type}: the ability row clips nothing`, !clipped, clipped);
      const itemData = () => {
        const { name, img, system, flags } = ability.toObject();
        return JSON.stringify({ name, img, system, flags });
      };
      const before = itemData();
      row().querySelector('[data-action=toggleEffect]').click();
      await rowShowing('Disabled');
      check(`${type}: switched off, the ability gives nothing`, ap(actor) === 0, `AP ${ap(actor)}`);
      row().querySelector('[data-action=toggleEffect]').click();
      await rowShowing('Enabled');
      check(`${type}: switched on, it gives 2 AP once`, ap(actor) === 2 && !actor.effects.size, `AP ${ap(actor)}`);
      check(`${type}: the ability item is unchanged`, itemData() === before, itemData());
      await actor.sheet.close();
    });
  }

  await section('ability copy rebound', async () => {
    const skillData = { name: 'QA Scent', type: 'skill', system: { type: 'practical', formula: '50' } };
    const [actorA, actorB] = [await createActor('QA ability A', 'npc'), await createActor('QA ability B', 'character')];
    const [skillA] = await actorA.createEmbeddedDocuments('Item', [skillData]);
    const [skillB] = await actorB.createEmbeddedDocuments('Item', [skillData]);
    const modifier = (skill) => skill.system.rollValues.magicModifier?.value ?? 0;
    const named = change('skillTest', 20, { selector: { type: 'skill', value: skillA.id } });
    const [ability] = await actorA.createEmbeddedDocuments('Item', [
      {
        name: ABILITY,
        type: 'specialAbility',
        effects: [{ name: 'QA Scent', system: { role: 'ownerWhileActive', changes: [named] } }],
      },
    ]);
    check('the passive changes tests of its named skill', modifier(skillA) === 20, `modifier ${modifier(skillA)}`);
    const [copy] = await actorB.createEmbeddedDocuments('Item', [ability.toObject()]);
    const effect = copy.effects.contents[0];
    check(
      'its copy on another actor misses the target and gives nothing',
      effect.listEntry.state === 'missingTarget' && modifier(skillB) === 0,
      `${effect.listEntry.state}, modifier ${modifier(skillB)}`,
    );
    await effect.sheet.render(true);
    const select = await until(
      () => effect.sheet.element?.querySelector('[name="oqChanges.0.selector.value"]'),
      5000,
      'the skill list in the editor',
    );
    check('the editor marks the missing target', Boolean(effect.sheet.element.querySelector('.missing-target')));
    select.value = skillB.id;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    effect.sheet.element.querySelector('button[type=submit]').click();
    await until(() => modifier(skillB) === 20, 5000, 'the rebound passive to change the skill of the other actor');
    check('rebound, it is enabled', effect.listEntry.state === 'enabled', effect.listEntry.state);
    check('and the original still names its own skill', modifier(skillA) === 20, `modifier ${modifier(skillA)}`);
  });

  await section('unlinked tokens', async () => {
    const actor = await createActor('QA passive unlinked', 'npc');
    const data = ringData();
    data.system.state = 'carried';
    await actor.createEmbeddedDocuments('Item', [data]);
    const [one, two] = await unlinkedActors(actor, ['QA token one', 'QA token two']);
    const rings = [one, two].map((owner) => owner.items.getName(RING));
    check('the tokens share the ring ID', rings[0].id === rings[1].id);
    await setState(rings[0], 'readied');
    const values = [one, two, actor].map(ap).join();
    check('readying one ring changes only its token', values === '2,0,0', values);
    await rings[0].effects.contents[0].update({ disabled: true });
    check('so does its switch', ap(one) === 0 && !rings[1].effects.contents[0].disabled, `AP ${ap(one)}`);

    // Every write to a token's actor rebuilds it from the token's delta.
    const writeActor = () => one.update({ name: `${one.name}+` });
    unlinkSources(one);
    const [added] = await rings[0].createEmbeddedDocuments('ActiveEffect', [ringData([change('ap', 3)]).effects[0]]);
    await writeActor();
    check('as loaded, a passive added to its ring outlasts a write to the actor', ap(one) === 3, `AP ${ap(one)}`);
    unlinkSources(one);
    await rings[0].effects.get(added.id)?.delete();
    await writeActor();
    check('and so does its deletion', ap(one) === 0 && rings[0].effects.size === 1, `AP ${ap(one)}`);
  });
}
