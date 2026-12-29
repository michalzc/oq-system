// Browser suite for `start-dev test` in oq-dev: the conditions and the Show icon setting of the effect editor, on a
// character, an NPC and an unlinked token of each. Saves conditions beside stored statuses outside the palette,
// removes one of those with unsaved edits in the form, keeps unsaved ticks while a change row is added and deleted,
// checks which effects are offered the two fields, and that the widened `showIcon` is never stored. The effect icons
// of the combat tracker, in a temporary encounter: which effects show one, that every icon of a long row can be
// hovered, their tooltips, and Dead. Conditions ticked on a spell's template reach the recipients of its cast card,
// also after the template is edited and the spell deleted; a card without them applies none. The canvas,
// real reloads and a player's client are not covered.
import { castSnapshot } from '../../src/module/utils/applied-effects.js';
import { castCards } from './cast-cards.mjs';
import { fixtureActors } from './fixture-actors.mjs';
import { unlinkedActors } from './unlinked-tokens.mjs';

const ALWAYS = 2;
const CONDITIONAL = 1;
const NEVER = 0;
const MANY = 14;

const text = (element) => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';
const armour = { key: '', target: 'ap', type: 'add', value: 3, phase: 'initial' };
const frame = () => new Promise((resolve) => globalThis.requestAnimationFrame(resolve));

/** The effect as the server stores it, for an effect of a world actor. */
async function storedEffect(effect) {
  const { result } = await new Promise((resolve) =>
    globalThis.game.socket.emit(
      'modifyDocument',
      { type: 'Actor', action: 'get', operation: { query: { _id: effect.parent.id } } },
      resolve,
    ),
  );
  const actor = result.find(({ _id }) => _id === effect.parent.id);
  return actor.effects.find(({ _id }) => _id === effect.id);
}

export default async function effectEditor({ check, defer, until, section, note }) {
  const fixtures = fixtureActors({ defer });
  const createActor = (name, type) => fixtures.create({ name, type }, (id) => note(name, { actorId: id }));
  // One per call: Foundry can lose effects created in one batch on a new unlinked token.
  const addEffect = async (parent, data) => (await parent.createEmbeddedDocuments('ActiveEffect', [data]))[0];

  const open = async (effect) => {
    await effect.sheet.render(true);
    return until(() => effect.sheet.rendered && effect.sheet.form, 5000, `the editor of ${effect.name}`);
  };
  const submit = async (effect) => {
    effect.sheet.form.querySelector('button[type=submit]').click();
    await until(() => !effect.sheet.rendered, 5000, `the editor of ${effect.name} to save and close`);
  };
  const box = (form, status) => form.querySelector(`.conditions input[name=statuses][value=${status}]`);
  const ticked = (form) => [...form.querySelectorAll('[name=statuses]:checked')].map(({ value }) => value).join();
  const statuses = (effect) => effect.toObject().statuses.join();

  async function checkConditions(label, actor) {
    const effect = await addEffect(actor, {
      name: 'QA statuses',
      statuses: ['stun', 'prone', 'shock'],
      system: { changes: [armour] },
    });
    let form = await open(effect);
    check(`${label}: the stored condition is ticked`, ticked(form) === 'prone', ticked(form));
    await submit(effect);
    check(`${label}: a save changes no status`, statuses(effect) === 'stun,prone,shock', statuses(effect));

    form = await open(effect);
    box(form, 'paralysis').checked = true;
    form.querySelector('[data-action=addEffectChange]').click();
    await until(() => effect.toObject().system.changes.length === 2, 5000, 'the added change');
    await until(() => effect.sheet.form.querySelectorAll('.oq-changes li.change').length === 2, 5000, 'its row');
    check(`${label}: a tick survives adding a change`, ticked(effect.sheet.form) === 'prone,paralysis');
    box(effect.sheet.form, 'held').checked = true;
    [...effect.sheet.form.querySelectorAll('[data-action=deleteEffectChange]')].at(-1).click();
    await until(() => effect.toObject().system.changes.length === 1, 5000, 'the change to go');
    await until(() => effect.sheet.form.querySelectorAll('.oq-changes li.change').length === 1, 5000, 'its row to go');
    check(
      `${label}: and deleting one`,
      ['prone', 'held', 'paralysis'].every((status) => box(effect.sheet.form, status).checked),
      ticked(effect.sheet.form),
    );

    ({ form } = effect.sheet);
    box(form, 'prone').checked = false;
    form.querySelector('[name="system.sourceName"]').value = 'QA unsaved source';
    form.querySelector('[data-action=removeStoredStatus][data-status=stun]').click();
    await until(() => !effect.statuses.has('stun'), 5000, 'the stored status to go');
    const saved = new Set(effect.toObject().statuses);
    check(
      `${label}: removing a stored status keeps the other and the unsaved ticks`,
      saved.symmetricDifference(new Set(['shock', 'held', 'paralysis'])).size === 0,
      [...saved].join(),
    );
    const { sourceName } = effect.toObject().system;
    check(`${label}: and unsaved text`, sourceName === 'QA unsaved source', sourceName);
    await until(
      () => !effect.sheet.form?.querySelector('[data-status=stun]') && effect.sheet.form,
      5000,
      'the editor without the removed status',
    );
    for (const input of effect.sheet.form.querySelectorAll('[name=statuses]')) input.checked = false;
    await submit(effect);
    check(
      `${label}: unticking every condition keeps the stored status`,
      statuses(effect) === 'shock',
      statuses(effect),
    );
    await effect.delete();
  }

  for (const type of ['character', 'npc']) {
    await section(`${type} conditions`, async () => {
      const actor = await createActor(`QA editor ${type}`, type);
      const [unlinked] = await unlinkedActors({ defer, note }, actor, [`QA editor token ${type}`]);
      await checkConditions(type, actor);
      await checkConditions(`${type}, unlinked token`, unlinked);
    });
  }

  await section('offered fields', async () => {
    const actor = await createActor('QA editor roles', 'character');
    const offered = async (effect) => {
      const form = await open(effect);
      const fields = ['showIcon', 'statuses'].filter((name) => form.querySelector(`[name=${name}]`)).join();
      return { form, fields };
    };
    const own = await addEffect(actor, { name: 'QA own' });
    const { form, fields } = await offered(own);
    check('an actor effect has both fields', fields === 'showIcon,statuses', fields);
    const clipped = [...form.querySelectorAll('.condition-choices label')]
      .filter((label) => label.scrollWidth > label.offsetWidth)
      .map(text);
    check('no condition label is clipped', form.querySelector('.condition-choices') && !clipped.length, clipped.join());
    await own.sheet.close();

    for (const [type, role, expected] of [
      ['equipment', 'ownerWhileActive', 'showIcon,statuses'],
      ['equipment', undefined, 'showIcon,statuses'],
      ['weapon', 'thisItem', ''],
      ['spell', 'applyToRecipient', 'statuses'],
      ['specialAbility', 'applyToRecipient', 'statuses'],
    ]) {
      const label = `${type} effect, ${role ?? 'no role'}`;
      const [item] = await actor.createEmbeddedDocuments('Item', [{ name: `QA ${type}`, type }]);
      const effect = await addEffect(item, { name: 'QA role', statuses: ['prone', 'stun'], system: { role } });
      const { fields: shown } = await offered(effect);
      check(`${label}: offers ${expected || 'neither field'}`, shown === expected, shown);
      await submit(effect);
      check(`${label}: a save keeps its statuses`, statuses(effect) === 'prone,stun', statuses(effect));
      await item.delete();
    }
  });

  await section('conditions of a template', async () => {
    const { openCard, findDialog, dialogForm } = castCards({ defer });
    const caster = await createActor('QA editor caster', 'character');
    const npc = await createActor('QA editor recipient', 'npc');
    const [unlinked] = await unlinkedActors({ defer, note }, npc, ['QA editor recipient token']);
    const [spell] = await caster.createEmbeddedDocuments('Item', [{ name: 'QA venom', type: 'spell' }]);
    const template = await addEffect(spell, { name: 'QA venom', system: { role: 'applyToRecipient' } });
    box(await open(template), 'paralysis').checked = true;
    await submit(template);
    check('a template saves its conditions', statuses(template) === 'paralysis', statuses(template));
    check('and marks no one itself', !caster.statuses.size, [...caster.statuses].join());

    const cast = (speaker) =>
      castSnapshot({
        source: { name: spell.name, uuid: spell.uuid, type: spell.type },
        speaker,
        magnitude: 1,
        outcome: 'success',
        templates: [{ template: template.toObject(), item: spell }],
      });
    // Each recipient is the speaker of its card, so the dialog offers it as Self.
    const cards = [
      ['linked character', caster, cast({ actorUuid: caster.uuid }), 'paralysis'],
      ['unlinked NPC', unlinked, cast({ actorUuid: unlinked.uuid, tokenUuid: unlinked.token.uuid }), 'paralysis'],
      ['older card', caster, cast({ actorUuid: caster.uuid }), ''],
    ];
    delete cards.at(-1)[2].templates[0].statuses;
    await template.update({ statuses: ['prone'] });
    await spell.delete();

    for (const [label, recipient, snapshot, expected] of cards) {
      const messageId = openCard(snapshot);
      const form = await until(() => dialogForm(messageId), 5000, `the Apply effect form, ${label}`);
      const listed = form.querySelectorAll('.applied-entry .condition-marker').length;
      check(`${label}: the dialog lists the conditions`, listed === (expected ? 1 : 0), `${listed} listed`);
      form.querySelector('input[name=recipient]').click();
      const button = form.querySelector('button[type=submit]');
      await until(() => !button.disabled, 5000, 'the Apply button to enable');
      button.click();
      await until(() => !findDialog(messageId), 5000, 'the Apply effect dialog to close');
      const effect = recipient.effects.find(({ name }) => name === 'QA venom');
      check(
        `${label}: the applied effect has them`,
        effect && statuses(effect) === expected,
        effect && statuses(effect),
      );
      const marked = [...recipient.statuses].join();
      check(`${label}: and so has the recipient`, marked === expected, marked);
      await effect?.delete();
    }
  });

  await section('show icon', async () => {
    const actor = await createActor('QA editor icon', 'npc');
    const effect = await addEffect(actor, { name: 'QA reminder' });
    check('a reminder is prepared to show always', effect.showIcon === ALWAYS, `prepared ${effect.showIcon}`);
    let form = await open(effect);
    check('its editor shows the stored setting', form.elements.showIcon.value === String(CONDITIONAL));
    form.elements.name.value = 'QA reminder renamed';
    await submit(effect);
    const stored = await storedEffect(effect);
    check(
      'an unrelated edit does not store the prepared value',
      stored.name === 'QA reminder renamed' && stored.showIcon === CONDITIONAL,
      JSON.stringify({ name: stored.name, showIcon: stored.showIcon }),
    );
    form = await open(effect);
    form.elements.showIcon.value = String(NEVER);
    await submit(effect);
    check('Never is stored and prepared', effect.toObject().showIcon === NEVER && effect.showIcon === NEVER);
  });

  await section('combat tracker', async () => {
    const { ui, Combat } = globalThis;
    const actor = await createActor('QA tracker', 'character');
    const before = { tab: ui.sidebar.tabGroups.primary, expanded: ui.sidebar.expanded, viewed: ui.combat.viewed };
    const combat = await Combat.implementation.create({ scene: null });
    defer(async () => {
      await combat.delete();
      await ui.combat.render({ combat: before.viewed });
      ui.sidebar.changeTab(before.tab, 'primary');
      ui.sidebar.toggleExpanded(before.expanded);
    });
    note('encounter', { combatId: combat.id });
    const [combatant] = await combat.createEmbeddedDocuments('Combatant', [{ actorId: actor.id }]);
    ui.sidebar.toggleExpanded(true);
    ui.sidebar.changeTab('combat', 'primary');
    await ui.combat.render({ force: true, combat });
    const row = () => ui.combat.element.querySelector(`[data-combatant-id="${combatant.id}"]`);
    const icons = () => [...(row()?.querySelectorAll('.token-effects img') ?? [])];
    const names = () =>
      icons()
        .map(({ alt }) => alt)
        .toSorted()
        .join();
    const shows = (wanted, what) =>
      until(() => names() === wanted, 5000, `${what}; expected icons: ${wanted || 'none'}`);
    await until(row, 5000, 'the combatant in the tracker');

    const bonus = await addEffect(actor, { name: 'QA bonus', system: { changes: [armour] } });
    const reminder = await addEffect(actor, { name: 'QA <b>reminder</b>', description: '<p>QA rules</p>' });
    await shows(reminder.name, 'the reminder but not the bonus');
    check('a reminder shows an icon and a numeric effect does not', true);
    const tip = globalThis.document.createElement('div');
    tip.innerHTML = icons()[0].dataset.tooltipHtml;
    check('the tooltip has the name as text', text(tip.querySelector('h4')) === reminder.name, tip.innerHTML);
    check('and the rules text', text(tip.querySelector('.rules-text')) === 'QA rules', tip.innerHTML);
    await bonus.update({ showIcon: ALWAYS });
    await shows([bonus.name, reminder.name].toSorted().join(), 'the bonus set to Always');
    await bonus.update({ disabled: true });
    await shows(reminder.name, 'a disabled effect without its icon');
    await reminder.update({ showIcon: NEVER });
    await shows('', 'the reminder set to Never');
    check('Always, Never and disabling an effect change its icon', true);

    await actor.toggleStatusEffect('prone');
    const marker = await until(() => actor.effects.find(({ statuses: ids }) => ids.has('prone')), 5000, 'the marker');
    await marker.update({ name: 'QA knocked down' });
    await shows('QA knocked down', 'the renamed marker');
    tip.innerHTML = icons()[0].dataset.tooltipHtml;
    const [condition] = globalThis.CONFIG.statusEffects.filter(({ id }) => id === 'prone');
    const label = globalThis.game.i18n.localize(condition.name);
    check('a renamed marker names its condition', text(tip.querySelector('.marker')) === label, tip.innerHTML);
    await marker.delete();

    for (let i = 0; i < MANY; i++) await addEffect(actor, { name: `QA reminder ${i}` });
    await until(() => icons().length === MANY, 5000, `${MANY} icons`);
    row().scrollIntoView({ block: 'center' });
    await frame();
    const hidden = icons().filter((icon) => {
      const { x, y, width, height } = icon.getBoundingClientRect();
      return globalThis.document.elementFromPoint(x + width / 2, y + height / 2) !== icon;
    });
    check('every icon of a long row can be hovered', !hidden.length, `${hidden.length} of ${MANY} cannot`);

    await actor.toggleStatusEffect('dead');
    await until(() => row().classList.contains('defeated'), 5000, 'the defeated row');
    check('Dead shows as defeated, with no icon', icons().length === MANY, names());
  });
}
