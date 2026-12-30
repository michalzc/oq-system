// Browser suite for `start-dev test` in oq-dev: conditions on the token HUD and the condition sources view, for a
// linked character and two unlinked tokens of one NPC on a temporary scene the canvas shows meanwhile. The three HUD
// states with their badges, left and right clicks, and that the HUD follows effect and item changes. The view: its
// rows, inactive records with their reason, ending a source with and without confirming, the standalone marker, opened
// rules texts across a re-render, and that ending a source reaches no other token; a view reopened while closing, and a
// confirmation whose effect is already gone. Passives of items: of an amulet in and out of its eligible states, and of
// an ability switched off and on from the view. The sheet's chips and row conditions, and unmarking defeated in the
// tracker. Real reloads and a player's client are not covered.
import { fixtureActors } from './fixture-actors.mjs';
import { cutOffButtons, squeezedText } from './layout.mjs';
import { viewedScene } from './viewed-scene.mjs';

const PARALYSED_MARKER = 'oqConditionParal';
const ABILITY = 'QA stiffness of a very old and very unquiet corpse';
const text = (element) => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';

export default async function conditionSources({ check, defer, until, section, note }) {
  const { foundry, game, canvas, ui, CONFIG } = globalThis;
  const fixtures = fixtureActors({ defer });
  const createActor = (name, type) => fixtures.create({ name, type }, (id) => note(name, { actorId: id }));
  // One per call: Foundry can lose effects created in one batch on a new unlinked token.
  const addEffect = async (parent, data) => (await parent.createEmbeddedDocuments('ActiveEffect', [data]))[0];
  const localize = (key) => game.i18n.localize(key);

  const views = () =>
    [...foundry.applications.instances.values()].filter(
      ({ constructor }) => constructor.name === 'ConditionSourcesDialog',
    );
  const viewOf = (actor, statusId) =>
    views().find((view) => view.rendered && view.actor === actor && view.statusId === statusId);
  const viewOpen = (actor, statusId) =>
    until(() => viewOf(actor, statusId), 5000, `the ${statusId} sources of ${actor.name}`);
  const rows = (view, list) =>
    [...view.element.querySelectorAll(`.${list} .condition-source`)].map((row) => row.dataset.effectId);
  const rowOf = (view, effect) => view.element.querySelector(`[data-effect-id="${effect.id}"]`);
  const closeViews = () => Promise.all(views().map((view) => view.close({ animate: false })));
  defer(closeViews);

  const character = await createActor('QA sources character', 'character');
  const npc = await createActor('QA sources NPC', 'npc');
  const { scene, view: viewScene } = await viewedScene({ defer, until, note }, 'QA scene of condition sources');
  const tokens = [];
  for (const [actor, name, actorLink] of [
    [character, 'QA sources linked', true],
    [npc, 'QA sources goblin 1', false],
    [npc, 'QA sources goblin 2', false],
  ]) {
    const position = { x: 200 + 300 * tokens.length, y: 200 };
    const token = await actor.getTokenDocument({ name, actorLink, ...position }, { parent: scene });
    tokens.push(...(await scene.createEmbeddedDocuments('Token', [token.toObject()])));
  }
  await viewScene();
  const [linked, goblin, otherGoblin] = tokens;

  const openHud = async (token) => {
    await canvas.tokens.hud.bind(token.object);
    canvas.tokens.hud.togglePalette('effects', true);
  };
  const icon = (statusId) => canvas.tokens.hud.element.querySelector(`.effect-control[data-status-id=${statusId}]`);
  /** `off`, `standalone` or the count on the badge. */
  const shown = (statusId) => {
    const badge = icon(statusId)?.closest('.oq-source-backed')?.querySelector('.source-count');
    if (badge) return text(badge);
    return icon(statusId)?.classList.contains('active') ? 'standalone' : 'off';
  };
  const hudShows = (statusId, state) =>
    until(() => shown(statusId) === state, 5000, `${statusId} as ${state} on the HUD; it is ${shown(statusId)}`);
  /** The number of effect icons on the token; the container also holds their background. */
  const drawnIcons = ({ object: { effects } }) => effects.children.filter((child) => child !== effects.bg).length;
  const rightClick = (element) =>
    element.dispatchEvent(new globalThis.MouseEvent('auxclick', { bubbles: true, button: 2 }));
  /** Clicks End on a row and answers the confirmation. */
  const end = async (view, effect, answer) => {
    rowOf(view, effect).querySelector('[data-action=endEffect]').click();
    const button = await until(
      () => globalThis.document.querySelector(`.application.dialog button[data-action=${answer}]`),
      5000,
      'the confirmation',
    );
    button.click();
    await until(() => !button.isConnected, 5000, 'the confirmation to close');
  };

  for (const token of [linked, goblin]) {
    const label = token.name;
    const { actor } = token;
    await section(`HUD and view, ${label}`, async () => {
      await openHud(token);
      check(`${label}: no condition is active`, shown('paralysis') === 'off' && shown('prone') === 'off');
      icon('paralysis').click();
      await hudShows('paralysis', 'standalone');
      check(`${label}: a click adds the standalone marker`, actor.effects.has(PARALYSED_MARKER));
      icon('paralysis').click();
      await hudShows('paralysis', 'off');
      check(`${label}: and the next one removes it`, !actor.effects.has(PARALYSED_MARKER));
      rightClick(icon('paralysis'));
      await until(() => icon('paralysis').classList.contains('overlay'), 5000, 'the overlay');
      check(
        `${label}: a right click adds it as an overlay`,
        actor.effects.get(PARALYSED_MARKER).getFlag('core', 'overlay'),
      );
      icon('paralysis').click();
      await hudShows('paralysis', 'off');

      const venom = await addEffect(actor, {
        name: 'QA venom',
        statuses: ['paralysis', 'poison'],
        description: '<p>QA venom rules</p>',
        system: { sourceName: 'QA ghoul' },
      });
      const web = await addEffect(actor, { name: 'QA <b>web</b>', statuses: ['paralysis'] });
      const fallen = await addEffect(actor, { name: 'QA fallen', statuses: ['prone'], disabled: true });
      await hudShows('paralysis', '2');
      check(`${label}: an effect with two conditions counts for each`, shown('poison') === '1', shown('poison'));
      check(`${label}: a disabled effect does not count`, shown('prone') === 'off', shown('prone'));

      icon('paralysis').click();
      const view = await viewOpen(actor, 'paralysis');
      const listed = rows(view, 'active-sources');
      check(
        `${label}: a click opens both sources`,
        listed.length === 2 && [venom, web].every(({ id }) => listed.includes(id)),
      );
      check(`${label}: and deletes nothing`, actor.effects.size === 3, `${actor.effects.size} effects`);
      const row = rowOf(view, venom);
      check(
        `${label}: a row names the effect and its source`,
        text(row.querySelector('.source-name')) === 'QA venom (QA ghoul)',
      );
      check(
        `${label}: and its kind`,
        text(row.querySelector('.source-kind')) === localize('OQ.Conditions.Kinds.actorEffect'),
        text(row.querySelector('.source-kind')),
      );
      check(`${label}: a name is shown as text`, text(rowOf(view, web).querySelector('.source-name')) === web.name);
      const squeezed = squeezedText(view.element);
      check(`${label}: no text is squeezed`, !squeezed, squeezed);
      row.querySelector('details').open = true;
      check(`${label}: and has the rules text`, text(row.querySelector('.rules-text')) === 'QA venom rules');
      const buttons = view.element.querySelectorAll('button[data-action=addMarker]');
      const cutOff = cutOffButtons(view.element, buttons);
      check(`${label}: the button adding a marker is visible`, buttons.length === 1 && !cutOff, cutOff);

      await closeViews();
      rightClick(icon('paralysis'));
      const again = await viewOpen(actor, 'paralysis');
      check(`${label}: a right click opens it too`, actor.effects.size === 3);

      rowOf(again, venom).querySelector('details').open = true;
      again.element.querySelector('[data-action=addMarker]').click();
      await hudShows('paralysis', '3');
      await until(() => rows(again, 'active-sources').length === 3, 5000, 'the marker in the view');
      check(`${label}: a re-render keeps an opened rules text`, rowOf(again, venom).querySelector('details').open);
      check(`${label}: the marker is offered once`, !again.element.querySelector('[data-action=addMarker]'));
      again.element.querySelector('[data-action=removeMarker]').click();
      await hudShows('paralysis', '2');
      check(
        `${label}: the view removes only the marker`,
        actor.effects.size === 3 && !actor.effects.has(PARALYSED_MARKER),
      );

      await end(again, web, 'no');
      check(`${label}: a refused confirmation ends nothing`, actor.effects.has(web.id));
      await end(again, web, 'yes');
      await hudShows('paralysis', '1');
      await until(() => rows(again, 'active-sources').join() === venom.id, 5000, 'the venom alone in the view');
      check(
        `${label}: ending one source leaves the other`,
        actor.statuses.has('paralysis') && !actor.effects.has(web.id),
      );
      await venom.update({ disabled: true });
      await hudShows('paralysis', 'off');
      await until(() => rows(again, 'inactive-sources').join() === venom.id, 5000, 'the disabled venom');
      check(
        `${label}: a disabled source is listed with its reason`,
        text(again.element.querySelector('.inactive-reason')) === localize('OQ.Conditions.InactiveReasons.disabled'),
      );
      await venom.update({ disabled: false });
      await hudShows('paralysis', '1');
      await end(again, venom, 'yes');
      await hudShows('paralysis', 'off');
      check(`${label}: ending the last clears the condition`, !actor.statuses.has('paralysis'));

      icon('paralysis').click();
      await hudShows('paralysis', 'standalone');
      await actor.effects.get(PARALYSED_MARKER).update({ disabled: true });
      await hudShows('paralysis', 'off');
      await closeViews();
      icon('paralysis').click();
      const inactive = await viewOpen(actor, 'paralysis');
      check(
        `${label}: a disabled marker opens the view`,
        rows(inactive, 'inactive-sources').join() === PARALYSED_MARKER,
      );
      inactive.element.querySelector('[data-action=removeMarker]').click();
      await until(() => inactive.element.querySelector('[data-action=addMarker]'), 5000, 'the marker offered again');
      check(`${label}: which removes it`, !actor.effects.has(PARALYSED_MARKER));
      await fallen.delete();
      await closeViews();
    });
  }

  await section('unlinked tokens', async () => {
    for (const { actor } of [goblin, otherGoblin])
      await addEffect(actor, { name: 'QA venom', statuses: ['paralysis'] });
    const base = await addEffect(npc, { name: 'QA curse', statuses: ['disease'] });
    await openHud(goblin);
    await hudShows('disease', '1');
    icon('paralysis').click();
    const view = await viewOpen(goblin.actor, 'paralysis');
    await end(
      view,
      goblin.actor.effects.find(({ name }) => name === 'QA venom'),
      'yes',
    );
    await hudShows('paralysis', 'off');
    check('ending a source on one token leaves the other', otherGoblin.actor.statuses.has('paralysis'));
    icon('disease').click();
    const curse = await viewOpen(goblin.actor, 'disease');
    await end(curse, base, 'yes');
    await hudShows('disease', 'off');
    check('and an inherited one the base actor', npc.effects.has(base.id) && otherGoblin.actor.statuses.has('disease'));
    await otherGoblin.actor.effects.find(({ name }) => name === 'QA venom').delete();
    await base.delete();
    await closeViews();
    await canvas.tokens.hud.close();
  });

  await section('item passive', async () => {
    await openHud(linked);
    const [item] = await character.createEmbeddedDocuments('Item', [{ name: 'QA amulet', type: 'equipment' }]);
    const passive = await addEffect(item, {
      name: 'QA wasting',
      statuses: ['disease'],
      system: { role: 'ownerWhileActive' },
    });
    await passive.update({ system: { eligibleStates: ['readied', 'carried', 'stored'] } });
    await hudShows('disease', '1');
    icon('disease').click();
    const view = await viewOpen(character, 'disease');
    const kind = text(rowOf(view, passive).querySelector('.source-kind'));
    check('the view names the item of a passive', kind.includes(item.name), kind);
    check('and does not end it', !rowOf(view, passive).querySelector('[data-action=endEffect]'));
    await item.update({ 'system.state': 'stored' });
    await passive.update({ system: { eligibleStates: ['readied'] } });
    await hudShows('disease', 'off');
    await until(() => rows(view, 'inactive-sources').join() === passive.id, 5000, 'the passive of the stored item');
    const reason = text(rowOf(view, passive).querySelector('.inactive-reason'));
    check(
      'a stored item leaves its passive inactive, with the reason',
      reason === localize('OQ.Conditions.InactiveReasons.suppressed'),
      reason,
    );
    const theSwitch = () => rowOf(view, passive).querySelector('[data-action=toggleEffect]');
    theSwitch().click();
    await until(() => theSwitch().querySelector('.fa-toggle-off'), 5000, 'the switch off');
    theSwitch().click();
    await until(() => theSwitch().querySelector('.fa-toggle-on'), 5000, 'the switch on');
    check('and its switch works both ways', !passive.disabled && !character.statuses.has('disease'));
    await until(() => !drawnIcons(linked), 5000, 'the token icon to go');
    await item.update({ 'system.state': 'readied' });
    await hudShows('disease', '1');
    await until(() => rows(view, 'active-sources').join() === passive.id, 5000, 'the passive of the readied item');
    rowOf(view, passive).querySelector('[data-action=editEffect]').click();
    await until(() => passive.sheet.rendered, 5000, 'the editor of the passive');
    check('but opens it', true);
    await passive.sheet.close({ animate: false });
    await item.delete();
    await hudShows('disease', 'off');
    check('the HUD follows item changes', true);
    await closeViews();
    await canvas.tokens.hud.close();
  });

  for (const token of [linked, goblin]) {
    const { actor, name } = token;
    await section(`ability passive, ${name}`, async () => {
      const others = tokens.filter((other) => other !== token);
      const [ability] = await actor.createEmbeddedDocuments('Item', [{ name: ABILITY, type: 'specialAbility' }]);
      const passive = await addEffect(ability, {
        name: 'QA rigor of the unquiet dead of the old barrow',
        statuses: ['paralysis'],
        system: { role: 'ownerWhileActive' },
      });
      await openHud(token);
      await hudShows('paralysis', '1');
      await until(() => drawnIcons(token) === 1, 5000, 'the icon of the passive on the token');
      await actor.sheet.render(true);
      await until(() => actor.sheet.rendered, 5000, 'the sheet');
      const chip = () => actor.sheet.element.querySelector('.condition-chip[data-condition-id=paralysis]');
      check(`${name}: the chip names the ability`, chip()?.dataset.tooltipHtml.includes(ability.name));
      icon('paralysis').click();
      const view = await viewOpen(actor, 'paralysis');
      const theSwitch = (position) =>
        rowOf(view, passive)?.querySelector(`[data-action=toggleEffect]:has(.fa-toggle-${position})`);
      const squeezed = squeezedText(view.element);
      check(`${name}: no text beside the switch is squeezed`, !squeezed, squeezed);
      const cutOff = cutOffButtons(view.element, [theSwitch('on')]);
      check(`${name}: the switch is visible`, !cutOff, cutOff);
      const { scrollWidth, clientWidth } = view.element.querySelector('.dialog-body');
      check(`${name}: the row fits the view`, scrollWidth <= clientWidth, `${scrollWidth} in ${clientWidth}`);
      theSwitch('on').click();
      await hudShows('paralysis', 'off');
      await until(() => theSwitch('off'), 5000, 'the switched-off passive');
      check(
        `${name}: switching off keeps the ability and its effect`,
        actor.items.has(ability.id) && ability.effects.get(passive.id)?._source.disabled === true,
      );
      check(`${name}: copies nothing to the actor`, !actor.effects.size, `${actor.effects.size} effects`);
      check(`${name}: and clears the condition`, !actor.statuses.has('paralysis'));
      const reason = text(rowOf(view, passive).querySelector('.inactive-reason'));
      check(`${name}: it is listed as disabled`, reason === localize('OQ.Conditions.InactiveReasons.disabled'), reason);
      await until(() => !chip() && !drawnIcons(token), 5000, 'the chip and the token icon to go');
      theSwitch('off').click();
      await hudShows('paralysis', '1');
      await until(() => chip() && drawnIcons(token) === 1, 5000, 'the chip and the token icon again');
      check(`${name}: switching on restores it`, actor.statuses.has('paralysis'));
      check(
        `${name}: other tokens are not affected`,
        others.every((other) => !other.actor.statuses.has('paralysis') && !other.actor.items.has(ability.id)),
      );
      await actor.sheet.close({ animate: false });
      await ability.delete();
      await hudShows('paralysis', 'off');
      await closeViews();
      await canvas.tokens.hud.close();
    });
  }

  await section('reopening and conflicts', async () => {
    const effect = await addEffect(character, { name: 'QA venom', statuses: ['paralysis'] });
    await openHud(linked);
    icon('paralysis').click();
    const first = await viewOpen(character, 'paralysis');
    const closing = first.close();
    await until(() => !first.rendered, 5000, 'the view to start closing');
    icon('paralysis').click();
    await closing;
    const second = await until(
      () => views().find((view) => view.rendered && view !== first && rows(view, 'active-sources').length === 1),
      5000,
      'the view opened again',
    );
    await character.update({ name: 'QA sources renamed' });
    const title = () => text(second.element.querySelector('.window-title'));
    await until(() => title().includes('QA sources renamed'), 5000, 'the new name in the title');
    check('a view reopened while closing follows changes', second.rendered, title());
    rowOf(second, effect).querySelector('[data-action=endEffect]').click();
    const yes = await until(
      () => globalThis.document.querySelector('.application.dialog button[data-action=yes]'),
      5000,
      'the confirmation',
    );
    await effect.delete();
    await until(() => !rows(second, 'active-sources').length, 5000, 'the view without the effect');
    yes.click();
    await until(() => !yes.isConnected, 5000, 'the confirmation to close');
    check('confirming the end of an effect already gone closes the confirmation', true);
    await closeViews();
    await canvas.tokens.hud.close();
  });

  for (const actor of [character, goblin.actor]) {
    await section(`sheet, ${actor.type}`, async () => {
      const prone = await addEffect(actor, { name: 'QA fallen', statuses: ['prone'], disabled: true });
      const stunned = await addEffect(actor, { name: 'QA stunned', statuses: ['stun'] });
      await actor.sheet.render(true);
      await until(() => actor.sheet.rendered, 5000, 'the sheet');
      if (actor.type === 'character') actor.sheet.changeTab('effects', 'primary');
      const { element } = actor.sheet;
      element.querySelector('.condition-chip[data-condition-id=stun]').click();
      const stun = await viewOpen(actor, 'stun');
      check(`${actor.type}: a chip opens the view`, rows(stun, 'active-sources').join() === stunned.id);
      check(
        `${actor.type}: a status outside the palette has no marker to add`,
        !stun.element.querySelector('[data-action=addMarker]'),
      );
      element.querySelector('.condition-marker[data-condition-id=prone]').click();
      const view = await viewOpen(actor, 'prone');
      check(
        `${actor.type}: the condition of a disabled effect opens it as inactive`,
        rows(view, 'inactive-sources').join() === prone.id,
      );
      await stunned.delete();
      await until(() => !rows(stun, 'active-sources').length, 5000, 'the view without the deleted effect');
      check(`${actor.type}: the view of a status nothing carries stays open`, stun.rendered);
      await prone.delete();
      await closeViews();
      await actor.sheet.close({ animate: false });
    });
  }

  await section('defeated', async () => {
    const viewed = ui.combat.viewed;
    const combat = await globalThis.Combat.implementation.create({ scene: null });
    defer(async () => {
      await combat.delete();
      await ui.combat.render({ combat: viewed });
    });
    note('encounter', { combatId: combat.id });
    const [combatant] = await combat.createEmbeddedDocuments('Combatant', [{ actorId: character.id }]);
    await ui.combat.render({ force: true, combat });
    const skull = () =>
      ui.combat.element.querySelector(`[data-combatant-id="${combatant.id}"] [data-action=toggleDefeated]`);
    await until(skull, 5000, 'the defeated toggle');
    const { DEFEATED } = CONFIG.specialStatusEffects;
    const marked = () => character.effects.some(({ id }) => id === 'oqConditionDead0');

    skull().click();
    await until(() => combatant.isDefeated && marked(), 5000, 'the defeated combatant');
    skull().click();
    await until(() => !combatant.isDefeated && !marked(), 5000, 'the combatant back');
    check('unmarking the only source opens nothing', !viewOf(character, DEFEATED));

    const slain = await addEffect(character, { name: 'QA slain', statuses: [DEFEATED] });
    await character.toggleStatusEffect(DEFEATED, { active: true });
    skull().click();
    const view = await viewOpen(character, DEFEATED);
    await until(() => rows(view, 'active-sources').join() === slain.id, 5000, 'the other source alone');
    check('unmarking removes the marker and opens the other source', !marked() && character.effects.has(slain.id));
    await closeViews();
    skull().click();
    await viewOpen(character, DEFEATED);
    check('also without a marker', character.effects.has(slain.id));
    await slain.delete();
    await closeViews();
  });
}
