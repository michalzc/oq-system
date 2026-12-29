// Browser suite for `start-dev test` in oq-dev: opens the test dialog of a skill on a disposable character and NPC and
// checks conditional choices, reminders, the modifiers it redraws, cancelling and the resulting card. Then checks a
// characteristic-based change on tests of skills, a weapon, a spell and special abilities, the choices and reminders of
// a casting test and a rolled ability (and their absence from a Divine cast), quick rolls (immediate without a matching
// conditional choice, otherwise opening the dialog), an actor-wide damage term from the effect editor to the damage
// card, and that the buttons of a dialog taller than the screen stay visible. No card is posted: a hook keeps its
// content and prevents the message.
import { fixtureActors } from './fixture-actors.mjs';
import { cutOffButtons } from './visible-buttons.mjs';

const SKILL = 'QA Lift';
const DIALOGS = [
  SKILL,
  'QA Athletics',
  'QA Cast',
  'QA Gaze',
  'QA Prayer',
  'QA Tall skill',
  'QA Tall cast',
  'QA Tall gaze',
];
const KINDS = ['character', 'npc'];

const text = (element) => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';

function findDialog(name = SKILL) {
  return [...globalThis.foundry.applications.instances.values()].find(
    (app) => text(app.element?.querySelector('.roll-dialog h1')) === name,
  );
}

export default async function rollDialog({ check, defer, until, section, note }) {
  const fixtures = fixtureActors({ defer });
  const cards = [];
  const actorIds = new Set();
  const hook = globalThis.Hooks.on('preCreateChatMessage', (message) => {
    if (!actorIds.has(message.speaker?.actor)) return undefined;
    cards.push(message.content);
    return false;
  });
  defer(() => globalThis.Hooks.off('preCreateChatMessage', hook));
  defer(async () => {
    for (const name of DIALOGS) await findDialog(name)?.close();
  });

  /**
   * Opens the item's test or cast dialog, hands its element to `use`, presses the `action` button and returns the
   * card if any. `skipDialog` asks for a quick roll, which opens the dialog only when a conditional choice matches.
   */
  async function withDialog(item, use, { action = 'roll', skipDialog = false } = {}) {
    cards.length = 0;
    const rolled = item.rollItemTest(skipDialog);
    const dialog = await until(() => findDialog(item.name), 5000, 'the test dialog');
    const result = await use(dialog.element, dialog);
    dialog.element.querySelector(`[data-action="${action}"]`).click();
    await rolled;
    await until(() => !findDialog(item.name), 5000, 'the test dialog to close');
    if (cards.length > 1) throw new Error(`One test made ${cards.length} cards`);
    let card = null;
    if (cards.length) {
      card = globalThis.document.createElement('div');
      card.innerHTML = cards[0];
    }
    return { ...result, card };
  }

  const boxes = (element) => [...element.querySelectorAll('.conditional-choice input')];
  const target = (card) => Number(/(\d+)$/.exec(text(card?.querySelector('.dice-formula')))?.[1]);
  const modifiers = (element) => text(element.querySelector('.chosen-modifiers'));

  await section('visible buttons', async () => {
    const actor = await fixtures.create({ name: 'QA tall dialogs', type: 'character' }, (id) => {
      actorIds.add(id);
      note('tall dialogs', { actorId: id });
    });
    await actor.update({ system: { characteristics: { pow: { base: 12 } }, attributes: { mp: { value: 12 } } } });
    await actor.createEmbeddedDocuments('Item', [
      { name: 'QA Tall skill', type: 'skill', system: { formula: '50', type: 'knowledge' } },
    ]);
    await actor.createEmbeddedDocuments('Item', [
      {
        name: 'QA Tall cast',
        type: 'spell',
        system: { type: 'personal', magnitude: 2, skillReference: 'qa-tall-skill' },
      },
      { name: 'QA Tall gaze', type: 'specialAbility', system: { formula: '60' } },
    ]);
    const choice = (value) => ({
      key: '',
      target: 'skillTest',
      type: 'add',
      value,
      selector: { type: 'all', value: '' },
      conditional: true,
      phase: 'initial',
    });
    await actor.createEmbeddedDocuments('ActiveEffect', [
      { name: 'Boon', system: { sourceName: 'QA', changes: [choice(20)] } },
      { name: 'Bane', system: { sourceName: 'QA', changes: [choice(-20)] } },
    ]);
    const tie = async (element) => {
      for (const box of boxes(element)) box.click();
      await until(() => element.querySelector('.magic-modifier-tie'), 5000, 'the tie in the dialog');
    };

    const grown = await withDialog(
      actor.items.getName('QA Tall cast'),
      async (element, dialog) => {
        dialog.setPosition({ top: globalThis.innerHeight });
        const before = element.offsetHeight;
        await tie(element);
        return { by: element.offsetHeight - before, cutOff: cutOffButtons(element) };
      },
      { action: 'cancel' },
    );
    check('a dialog at the bottom of the screen grows with a tie', grown.by > 0, `by ${grown.by}`);
    check('its buttons stay visible', !grown.cutOff, grown.cutOff);

    // Rules text taller than any screen.
    const paragraphs = Math.ceil(globalThis.innerHeight / 10);
    await actor.createEmbeddedDocuments('ActiveEffect', [
      { name: 'Lengthy', description: '<p>Long rules text.</p>'.repeat(paragraphs), system: { changes: [] } },
    ]);
    for (const name of ['QA Tall skill', 'QA Tall cast', 'QA Tall gaze']) {
      const tall = await withDialog(
        actor.items.getName(name),
        async (element) => {
          const opened = cutOffButtons(element);
          await tie(element);
          const content = element.querySelector('.dialog-content');
          content.scrollTop = content.scrollHeight;
          const end = element.querySelector('.reminder:last-child').getBoundingClientRect().bottom;
          return {
            opened,
            tied: cutOffButtons(element),
            overflows: content.scrollHeight > content.clientHeight,
            endVisible: end <= content.getBoundingClientRect().bottom,
          };
        },
        { action: 'cancel' },
      );
      check(`${name}: the buttons are visible beside overflowing content`, !tall.opened && tall.overflows, tall.opened);
      check(`${name}: the buttons stay visible with a tie`, !tall.tied, tall.tied);
      check(`${name}: the content scrolls to its end`, tall.endVisible, 'the last reminder is out of view');
    }
  });

  for (const type of KINDS) {
    await section(type, async () => {
      const actor = await fixtures.create({ name: `QA roll dialog ${type}`, type }, (id) => {
        actorIds.add(id);
        note(type, { actorId: id });
      });
      // The unlearned fixed formula makes the skill 60 whatever the characteristics.
      const [skill] = await actor.createEmbeddedDocuments('Item', [
        { name: SKILL, type: 'skill', system: { formula: '60', type: 'practical' } },
      ]);
      const change = (value, more) => ({
        key: '',
        target: 'skillTest',
        type: 'add',
        value,
        selector: { type: 'skill', value: skill.id },
        phase: 'initial',
        ...more,
      });
      const addEffect = (name, changes, description = '') =>
        actor.createEmbeddedDocuments('ActiveEffect', [{ name, description, system: { sourceName: 'QA', changes } }]);
      await addEffect('Strength', [change(20, { conditional: true, condition: 'Lifting' })]);
      await addEffect('Favour', [], '<p>Owes a favour.</p>');
      const effectsBefore = JSON.stringify(actor.toObject().effects);

      const unticked = await withDialog(skill, (element) => ({
        checked: boxes(element).map((box) => box.checked),
        choice: text(element.querySelector('.conditional-choice')),
        reminders: text(element.querySelector('.reminders')),
        colours: {
          header: globalThis.getComputedStyle(element.querySelector('.dialog-header')).backgroundColor,
          legend: globalThis.getComputedStyle(element.querySelector('.conditional-choices legend')).color,
        },
      }));
      check(`${type}: the choice starts unticked`, unticked.checked.join() === 'false', unticked.checked.join());
      check(
        `${type}: the choice shows its amount, effect, source and condition`,
        unticked.choice === '+20 Strength (QA) Lifting',
        unticked.choice,
      );
      check(`${type}: the reminder is listed`, unticked.reminders.includes('Owes a favour.'), unticked.reminders);
      check(
        `${type}: the sections take the header's accent colour`,
        unticked.colours.header === unticked.colours.legend,
        JSON.stringify(unticked.colours),
      );
      check(`${type}: unticked rolls against 60`, target(unticked.card) === 60, text(unticked.card));
      check(
        `${type}: the card lists no choice`,
        !unticked.card?.querySelector('.selected-choice'),
        text(unticked.card),
      );

      const ticked = await withDialog(skill, async (element) => {
        boxes(element)[0].click();
        await until(() => modifiers(element).includes('+20 Strength'), 5000, 'the ticked modifier in the dialog');
      });
      check(`${type}: ticked rolls against 80`, target(ticked.card) === 80, text(ticked.card));
      check(
        `${type}: the card lists the ticked choice`,
        text(ticked.card?.querySelector('.selected-choice')) === '+20 Strength (QA): Lifting',
        text(ticked.card),
      );

      const cancelled = await withDialog(
        skill,
        (element) => {
          const checked = boxes(element).map((box) => box.checked);
          boxes(element)[0].click();
          return { checked };
        },
        { action: 'cancel' },
      );
      check(`${type}: the choice is unticked again`, cancelled.checked.join() === 'false', cancelled.checked.join());
      check(`${type}: cancelling makes no card`, cancelled.card === null, text(cancelled.card));
      check(
        `${type}: the effects are unchanged`,
        JSON.stringify(actor.toObject().effects) === effectsBefore,
        'an effect changed',
      );

      await addEffect('Cursed', [change(-20)]);
      const tied = await withDialog(skill, async (element) => {
        const before = modifiers(element);
        boxes(element)[0].click();
        await until(() => element.querySelector('.magic-modifier-tie'), 5000, 'the tie in the dialog');
        boxes(element)[0].click();
        await until(() => modifiers(element) === before, 5000, 'the modifiers without the choice');
        boxes(element)[0].click();
        await until(() => element.querySelector('.magic-modifier-tie'), 5000, 'the tie in the dialog again');
        return { before };
      });
      check(`${type}: the penalty shows before ticking`, tied.before.includes('−20 Cursed'), tied.before);
      check(
        `${type}: a tie applies neither modifier`,
        target(tied.card) === 60 && Boolean(tied.card.querySelector('.magic-modifier-tie')),
        text(tied.card),
      );
    });

    await section(`${type}: characteristic-based changes`, async () => {
      const actor = await fixtures.create({ name: `QA characteristic ${type}`, type }, (id) => {
        actorIds.add(id);
        note(`${type} characteristic`, { actorId: id });
      });
      await actor.update({
        system: {
          characteristics: { int: { base: 12 }, pow: { base: 12 }, dex: { base: 12 }, str: { base: 12 } },
          attributes: { mp: { value: 12 } },
        },
      });
      const skill = (name, formula) => ({ name, type: 'skill', system: { formula, type: 'knowledge' } });
      // Skills first: weapons and spells find theirs by slug when prepared.
      await actor.createEmbeddedDocuments('Item', [
        skill('QA Lore', '@int+50'),
        skill('QA Fixed', '70'),
        skill('QA Athletics', '@dex+@str+30'),
      ]);
      await actor.createEmbeddedDocuments('Item', [
        {
          name: 'QA Weapon',
          type: 'weapon',
          system: { correspondingSkill: { skillReference: 'qa-lore' }, damage: { damageFormula: '1d6' } },
        },
        { name: 'QA Spell', type: 'spell', system: { type: 'personal', magnitude: 1, skillReference: 'qa-lore' } },
        { name: 'QA INT ability', type: 'specialAbility', system: { formula: '@int+50' } },
        { name: 'QA POW ability', type: 'specialAbility', system: { formula: '@pow+50' } },
      ]);
      const change = (characteristic, value, more) => ({
        key: '',
        target: 'skillTest',
        type: 'add',
        value,
        selector: { type: 'characteristic', value: characteristic },
        phase: 'initial',
        ...more,
      });
      await actor.createEmbeddedDocuments('ActiveEffect', [
        { name: 'Befuddle', system: { sourceName: 'QA', changes: [change('int', -20)] } },
        { name: 'Strength', system: { changes: [change('str', 20, { conditional: true, condition: 'STR' })] } },
        { name: 'Coordination', system: { changes: [change('dex', 10, { conditional: true, condition: 'DEX' })] } },
      ]);

      // INT 12 + 50 with Befuddle's -20, or the value untouched.
      const expected = {
        'QA Lore': 42,
        'QA Fixed': 70,
        'QA Weapon': 42,
        'QA Spell': 42,
        'QA INT ability': 42,
        'QA POW ability': 62,
      };
      // By name: documents created in one batch come back in any order.
      const itemNamed = (name) => actor.items.getName(name);
      for (const [name, wanted] of Object.entries(expected)) {
        cards.length = 0;
        await itemNamed(name).rollItemTest(true);
        const card = globalThis.document.createElement('div');
        card.innerHTML = cards[0] ?? '';
        check(`${type}: ${name} rolls against ${wanted}`, target(card) === wanted, text(card) || 'no card');
      }

      // The quick roll opens the dialog, because conditional choices match.
      const athletics = await withDialog(
        itemNamed('QA Athletics'),
        (element) => ({
          choices: [...element.querySelectorAll('.conditional-choice')].map(text).sort(),
          checked: boxes(element).some((box) => box.checked),
        }),
        { skipDialog: true },
      );
      check(`${type}: a quick roll with matching choices ticks none`, !athletics.checked, 'a choice was ticked');
      check(
        `${type}: QA Athletics unticked rolls against 54`,
        target(athletics.card) === 54,
        text(athletics.card) || 'no card',
      );
      check(
        `${type}: a skill based on two characteristics offers the choices of both`,
        athletics.choices.join('; ') === '+10 Coordination DEX; +20 Strength STR',
        athletics.choices.join('; '),
      );
    });

    await section(`${type}: casting and ability choices`, async () => {
      const actor = await fixtures.create({ name: `QA casting ${type}`, type }, (id) => {
        actorIds.add(id);
        note(`${type} casting`, { actorId: id });
      });
      await actor.update({
        system: { characteristics: { pow: { base: 12 } }, attributes: { mp: { value: 12 } } },
      });
      const [magic] = await actor.createEmbeddedDocuments('Item', [
        { name: 'QA Magic', type: 'skill', system: { formula: '50', type: 'knowledge' } },
      ]);
      await actor.createEmbeddedDocuments('Item', [
        { name: 'QA Cast', type: 'spell', system: { type: 'personal', magnitude: 2, skillReference: 'qa-magic' } },
        {
          name: 'QA Prayer',
          type: 'spell',
          system: {
            type: 'divine',
            magnitude: 2,
            skillReference: 'qa-magic',
            noMagicPoints: true,
            remainingMagnitude: 2,
          },
        },
        { name: 'QA Gaze', type: 'specialAbility', system: { formula: '60' } },
      ]);
      const conditional = (value, selector, condition) => ({
        key: '',
        target: 'skillTest',
        type: 'add',
        value,
        selector,
        conditional: true,
        condition,
        phase: 'initial',
      });
      await actor.createEmbeddedDocuments('ActiveEffect', [
        {
          name: 'Ironmind',
          system: { changes: [conditional(20, { type: 'skill', value: magic.id }, 'Mental magic')] },
        },
        { name: 'Hinder', system: { changes: [conditional(-10, { type: 'all', value: '' }, 'Next test')] } },
        { name: 'Favour', description: '<p>Owes a favour.</p>', system: { changes: [] } },
      ]);

      const shown = (element) => ({
        choices: [...element.querySelectorAll('.conditional-choice')].map(text).sort().join('; '),
        checked: boxes(element).some((box) => box.checked),
        reminders: text(element.querySelector('.reminders')),
      });
      const tick = async (element, name, modifier) => {
        const choice = [...element.querySelectorAll('.conditional-choice')].find((label) => text(label).includes(name));
        choice.querySelector('input').click();
        await until(() => modifiers(element).includes(modifier), 5000, `${modifier} in the dialog`);
      };
      for (const { name, choices, unticked, tickedName, modifier, ticked, selected } of [
        {
          name: 'QA Cast',
          choices: '+20 Ironmind Mental magic; −10 Hinder Next test',
          unticked: 50,
          tickedName: 'Ironmind',
          modifier: '+20 Ironmind',
          ticked: 70,
          selected: '+20 Ironmind: Mental magic',
        },
        {
          name: 'QA Gaze',
          choices: '−10 Hinder Next test',
          unticked: 60,
          tickedName: 'Hinder',
          modifier: '−10 Hinder',
          ticked: 50,
          selected: '−10 Hinder: Next test',
        },
      ]) {
        const item = actor.items.getName(name);
        // A quick roll or cast: the matching choices open the dialog.
        const plain = await withDialog(item, shown, { skipDialog: true });
        check(`${type}: ${name} offers its choices`, plain.choices === choices, plain.choices);
        check(`${type}: ${name} ticks none by itself`, plain.checked === false, 'a choice was ticked');
        check(`${type}: ${name} lists the reminder`, plain.reminders.includes('Owes a favour.'), plain.reminders);
        check(`${type}: ${name} unticked rolls against ${unticked}`, target(plain.card) === unticked, text(plain.card));

        const chosen = await withDialog(item, (element) => tick(element, tickedName, modifier));
        check(`${type}: ${name} ticked rolls against ${ticked}`, target(chosen.card) === ticked, text(chosen.card));
        check(
          `${type}: the card of ${name} lists the ticked choice alone`,
          [...(chosen.card?.querySelectorAll('.selected-choice') ?? [])].map(text).join('; ') === selected,
          text(chosen.card),
        );
        check(
          `${type}: the card of ${name} lists the reminder`,
          text(chosen.card?.querySelector('.reminders')).includes('Owes a favour.'),
          text(chosen.card),
        );
      }

      const parts = '.conditional-choices, .reminders, .chosen-modifiers, [name="difficulty"], [name="mod"]';
      const prayer = await withDialog(actor.items.getName('QA Prayer'), (element) => ({
        tested: element.querySelectorAll(parts).length,
      }));
      check(`${type}: a Divine cast dialog has no test fields`, prayer.tested === 0, `${prayer.tested} found`);
      check(
        `${type}: a Divine cast card has no test, choice or reminder`,
        prayer.card !== null && !prayer.card.querySelector('.dice-formula, .selected-choice, .reminders'),
        text(prayer.card) || 'no card',
      );
      await actor.items.getName('QA Prayer').regainDivineSpell();
      cards.length = 0;
      await actor.items.getName('QA Prayer').rollItemTest(true);
      check(`${type}: a quick Divine cast stays quick`, cards.length === 1, `${cards.length} cards`);
    });

    await section(`${type}: actor-wide weapon damage`, async () => {
      const actor = await fixtures.create({ name: `QA damage ${type}`, type }, (id) => {
        actorIds.add(id);
        note(`${type} damage`, { actorId: id });
      });
      // STR + SIZ 27: Damage Modifier +1d4.
      await actor.update({ system: { characteristics: { str: { base: 14 }, siz: { base: 13 } } } });
      // The sheets list a weapon in combat under its skill.
      await actor.createEmbeddedDocuments('Item', [
        { name: 'QA Combat', type: 'skill', system: { formula: '50', type: 'combat' } },
      ]);
      const [sword] = await actor.createEmbeddedDocuments('Item', [
        {
          name: 'QA Sword',
          type: 'weapon',
          system: {
            correspondingSkill: { skillReference: 'qa-combat' },
            damage: { damageFormula: '1d8', includeDamageMod: true },
          },
        },
      ]);
      const formula = () => sword.system.damageRollValues.finalDamageFormula;
      const before = formula();
      const [effect] = await actor.createEmbeddedDocuments('ActiveEffect', [
        { name: 'Strength 2', system: { sourceName: 'Strength' } },
      ]);

      await effect.sheet.render(true);
      const field = (name) => effect.sheet.element.querySelector(`[name="oqChanges.0.${name}"]`);
      effect.sheet.element.querySelector('[data-action=addEffectChange]').click();
      await until(() => field('target'), 5000, 'the change row');
      const retarget = async (target, inputType) => {
        field('target').value = target;
        field('target').dispatchEvent(new globalThis.Event('change', { bubbles: true }));
        await until(() => field('target')?.value === target && field('value').type === inputType, 5000, target);
      };
      // A multiplied movement rate has an operation and a value weapon damage does not allow.
      await retarget('mr', 'number');
      field('operation').value = 'multiply';
      field('value').value = '0.5';
      await retarget('weaponDamage', 'text');
      check(
        `${type}: a row retargeted from a multiplier becomes a blank addition`,
        field('operation').value === 'add' && field('value').value === '',
        `${field('operation').value}, ${field('value').value}`,
      );
      check(`${type}: a row just retargeted adds nothing`, formula() === before, formula());

      // A save the editor refuses keeps the form and says why, also when a change to another row triggers it.
      const row = (index, name) => effect.sheet.element.querySelector(`[name="oqChanges.${index}.${name}"]`);
      effect.sheet.element.querySelector('[data-action=addEffectChange]').click();
      await until(() => row(1, 'target'), 5000, 'the second change row');
      const refused = (term) =>
        until(
          () => [...globalThis.document.querySelectorAll('.notification')].some((shown) => text(shown).includes(term)),
          5000,
          `the message refusing ${term}`,
        );
      field('value').value = `oops-${type}`;
      row(1, 'target').value = 'skillTest';
      row(1, 'target').dispatchEvent(new globalThis.Event('change', { bubbles: true }));
      await refused(`oops-${type}`);
      field('value').value = `nope-${type}`;
      effect.sheet.element.querySelector('[data-action=addEffectChange]').click();
      await refused(`nope-${type}`);
      check(
        `${type}: a refused save keeps the form and stores nothing`,
        field('value').value === `nope-${type}` &&
          !row(2, 'target') &&
          effect
            .toObject()
            .system.changes.map(({ value }) => value)
            .join() === ',0',
        JSON.stringify(effect.toObject().system.changes),
      );
      field('value').value = '';
      row(1, 'target').closest('li.change').querySelector('[data-action=deleteEffectChange]').click();
      await until(() => effect.toObject().system.changes.length === 1 && !row(1, 'target'), 5000, 'one row');

      field('value').value = '2';
      effect.sheet.element.querySelector('button[type=submit]').click();
      await until(() => formula() !== before, 5000, 'the changed damage');
      check(`${type}: the term follows the Damage Modifier`, formula() === `${before} + 2`, `${before}; ${formula()}`);
      check(
        `${type}: STR and the Damage Modifier are unchanged`,
        actor.system.characteristics.str.value === 14 && actor.system.attributes.dm.value.toLowerCase() === '+1d4',
        `${actor.system.characteristics.str.value}, ${actor.system.attributes.dm.value}`,
      );

      await actor.sheet.render(true);
      const shown = await until(
        () => actor.sheet.element.querySelector(`[data-item-id="${sword.id}"] [data-tooltip-html*="Strength 2"]`),
        5000,
        'the damage tooltip',
      );
      check(`${type}: the sheet shows the formula`, text(shown).includes(formula()), text(shown));
      check(`${type}: the formula has the effect marker`, Boolean(shown.querySelector('i')), shown.innerHTML);
      await actor.sheet.close();

      cards.length = 0;
      await sword.rollItemDamage(true);
      const card = globalThis.document.createElement('div');
      card.innerHTML = cards[0] ?? '';
      check(
        `${type}: the damage roll uses the formula`,
        text(card.querySelector('.dice-formula')) === formula(),
        text(card),
      );
      check(`${type}: the damage card lists the term`, text(card).includes('Strength 2 +2'), text(card));

      await effect.update({ disabled: true });
      check(`${type}: disabling restores the damage`, formula() === before, formula());
    });
  }
}
