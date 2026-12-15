// Chrome DevTools evaluate_script, function mode. Run against a ready oq-dev tab.
async () => {
  function check(condition, message) {
    if (!condition) throw new Error(message);
  }

  async function waitFor(read, description) {
    for (let i = 0; i < 100; i++) {
      const result = read();
      if (result) return result;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('Timed out waiting for ' + description);
  }

  check(game.ready && game.world.id === 'oq-dev' && game.user.isGM, 'Requires a GM in oq-dev');
  const render = Hooks.events.renderChatMessageHTML.find((hook) => hook.fn.name === 'addApplyEffectButton');
  check(render, 'Apply effect chat hook missing');
  const dialogs = [];
  const actor = await Actor.create({ name: 'Apply effect QA', type: 'character' }, { renderSheet: false });

  // Give each card its own confirmation without posting to chat.
  async function open(name, magnitude = 1) {
    const id = foundry.utils.randomID();
    const snapshot = {
      version: 1,
      sourceName: name,
      sourceUuid: actor.uuid,
      sourceType: 'spell',
      speaker: { actorUuid: actor.uuid },
      magnitude,
      outcome: 'success',
      templates: [
        {
          key: name,
          name,
          img: 'icons/svg/aura.svg',
          rulesText: name + ' reminder',
          duration: { clock: 'rounds', amount: 3 },
          changes: name === 'Protection' ? [{ target: 'ap', type: 'add', value: magnitude }] : [],
        },
      ],
    };
    const html = document.createElement('div');
    html.innerHTML = '<div class="oq chat roll"></div>';
    render.fn({ id, alias: 'QA', isContentVisible: true, getFlag: () => snapshot }, html);
    const dialogId = 'ApplyEffectDialog-' + id;
    dialogs.push(dialogId);
    html.querySelector('button.apply-effect').click();
    const form = await waitFor(
      () => document.getElementById(dialogId)?.querySelector('button[type=submit]')?.form,
      name,
    );
    form.querySelector('input[name=recipient][value="' + actor.uuid + '"]').click();
    return form;
  }

  async function apply(form) {
    form.querySelector('button[type=submit]').click();
    await waitFor(() => !form.isConnected, 'confirmation to close');
  }

  function choose(form, value) {
    const button = form.querySelector('button[type=submit]');
    const select = form.querySelector('select');
    check(button.disabled && select.value === '', 'Duplicate must require an explicit choice');
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    check(!button.disabled, 'Choice did not enable Apply');
  }

  async function expectReview(form) {
    const original = form.querySelector('input[name=recipient]');
    form.querySelector('button[type=submit]').click();
    await waitFor(() => !original.isConnected, 'fresh review');
    check(form.isConnected && form.querySelector('input[name=recipient]'), 'Stale confirmation closed');
    await foundry.applications.instances.get(form.id).close();
  }

  try {
    await actor.createEmbeddedDocuments('Item', [
      { name: 'Leather', type: 'armour', system: { ap: 2, state: 'worn' } },
    ]);
    const stale = await open('Protection', 3);
    await apply(await open('Protection', 2));
    const old = actor.effects.contents[0];
    const ap = () => actor.system.attributes.ap.value;
    await expectReview(stale);
    check(actor.effects.size === 1 && ap() === 4, 'Stale card applied a second effect');

    const keep = await open('Protection', 3);
    choose(keep, 'keep');
    const before = JSON.stringify(old.toObject());
    await apply(keep);
    check(ap() === 4 && JSON.stringify(actor.effects.get(old.id)?.toObject()) === before, 'Keep changed Protection');

    await apply(await open('Fanaticism'));
    const fan = actor.effects.find((effect) => effect.name === 'Fanaticism');
    function markFanaticism(form) {
      const row = [...form.querySelectorAll('.existing-effect')].find((el) =>
        el.textContent.includes('Fanaticism reminder'),
      );
      row.querySelector('input[type=checkbox]').click();
    }
    const edited = await open('Demoralise');
    markFanaticism(edited);
    await fan.update({ 'system.applied.duration.amount': 5 });
    await expectReview(edited);
    check(
      actor.effects.get(fan.id)?.system.applied.duration.amount === 5 && actor.effects.size === 2,
      'Edited effect lost',
    );

    const cancel = await open('Demoralise');
    markFanaticism(cancel);
    await apply(cancel);
    const ended = (id) => !actor.effects.has(id) && actor.system.applicationReceipts[id]?.endedTime != null;
    const demoralise = actor.effects.find((effect) => effect.name === 'Demoralise');
    check(ended(fan.id) && demoralise, 'End-mark or receipt failed');

    const replace = await open('Protection', 3);
    choose(replace, 'replace');
    await demoralise.delete();
    await apply(replace);
    check(ap() === 5 && ended(old.id) && actor.effects.size === 1, 'Replace failed after unrelated removal');
    return {
      version: game.version,
      world: game.world.id,
      passed: ['new duplicate', 'keep', 'edited end-mark', 'end and receipt', 'replace after unrelated removal'],
    };
  } finally {
    try {
      for (const id of dialogs) await foundry.applications.instances.get(id)?.close();
    } finally {
      await actor.delete();
    }
  }
};
