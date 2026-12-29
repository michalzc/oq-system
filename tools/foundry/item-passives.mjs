// Browser suite for `start-dev test` in oq-dev: owner passives of items on disposable characters and NPCs. Builds a
// ring of protection in the effect editor and checks its AP in every item state, the eligible states ticked in the
// editor, the "Effects from items" group (state, switch, delete, no clipped text), a missing skill, copies of the
// ring on the same and another actor, a passive copied onto an actor and, on a temporary scene, two unlinked tokens
// of one actor. Also a special ability's passive: its section and editor without states, its switch, and a named-skill
// change copied to another actor and rebound in the editor. Reloads are not covered.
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

const setState = (item, state) => item.update({ 'system.state': state });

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
    // Not in the fixture record: after a reload in the middle of the suite, delete the scene by hand.
    const scene = await globalThis.foundry.documents.Scene.implementation.create({
      name: 'QA item passives',
      active: false,
      navigation: false,
    });
    defer(() => scene.delete());
    note('unlinked tokens', { sceneId: scene.id });
    const tokens = [];
    for (const name of ['QA token one', 'QA token two']) {
      const token = await actor.getTokenDocument({ name, x: 0, y: 0, actorLink: false }, { parent: scene });
      tokens.push(...(await scene.createEmbeddedDocuments('Token', [token.toObject()])));
    }
    const [one, two] = tokens.map((token) => token.actor);
    const rings = [one, two].map((owner) => owner.items.getName(RING));
    check('the tokens share the ring ID', rings[0].id === rings[1].id);
    await setState(rings[0], 'readied');
    const values = [one, two, actor].map(ap).join();
    check('readying one ring changes only its token', values === '2,0,0', values);
    await rings[0].effects.contents[0].update({ disabled: true });
    check('so does its switch', ap(one) === 0 && !rings[1].effects.contents[0].disabled, `AP ${ap(one)}`);
  });
}
