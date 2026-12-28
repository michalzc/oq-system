// Browser suite for `start-dev test` in oq-dev: opens the test dialog of a skill on a disposable character and NPC and
// checks conditional choices, reminders, the modifiers it redraws, cancelling and the resulting card. Then checks a
// characteristic-based change on tests of skills, a weapon, a spell and special abilities. No card is posted: a hook
// keeps its content and prevents the message.
import { fixtureActors } from './fixture-actors.mjs';

const SKILL = 'QA Lift';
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
    for (const name of [SKILL, 'QA Athletics']) await findDialog(name)?.close();
  });

  /** Opens the test dialog of the skill, hands its element to `use`, presses a button and returns the card, if any. */
  async function withDialog(skill, use, action = 'roll') {
    cards.length = 0;
    const rolled = skill.rollItemTest(false);
    const dialog = await until(() => findDialog(skill.name), 5000, 'the test dialog');
    const result = await use(dialog.element);
    dialog.element.querySelector(`[data-action="${action}"]`).click();
    await rolled;
    await until(() => !findDialog(skill.name), 5000, 'the test dialog to close');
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
        'cancel',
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
        'QA Athletics': 54,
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

      const athletics = await withDialog(
        itemNamed('QA Athletics'),
        (element) => ({ choices: [...element.querySelectorAll('.conditional-choice')].map(text).sort() }),
        'cancel',
      );
      check(
        `${type}: a skill based on two characteristics offers the choices of both`,
        athletics.choices.join('; ') === '+10 Coordination DEX; +20 Strength STR',
        athletics.choices.join('; '),
      );
    });
  }
}
