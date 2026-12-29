import assert from 'node:assert/strict';
import { FakeItem } from './helpers/foundry.js';
import { RollConfig } from '../src/module/consts/rolls-config.js';
import { SrdRules } from '../src/module/consts/rules-config.js';
import { activeEffectChanges } from '../src/module/utils/effect-calculations.js';

const globals = ['Item', 'Roll', 'ChatMessage', 'CONFIG', 'game', 'foundry', 'document'];
const ANSWER = { difficulty: 'normal', mod: null, messageMode: 'public' };

describe('Special ability tests', function () {
  let savedGlobals, OQSpecialAbility, dialogs, cards, answer;

  before(async function () {
    savedGlobals = Object.fromEntries(globals.map((key) => [key, globalThis[key]]));
    globalThis.Item = FakeItem;
    ({ OQSpecialAbility } = await import('../src/module/document/item/special-ability.js'));
  });

  after(function () {
    for (const key of globals) {
      if (savedGlobals[key] === undefined) delete globalThis[key];
      else globalThis[key] = savedGlobals[key];
    }
  });

  beforeEach(function () {
    dialogs = [];
    cards = [];
    answer = ANSWER;
    globalThis.CONFIG = {
      OQ: { RollConfig, Rules: SrdRules, ChatConfig: { MessageFlags: { scope: 'oq' } } },
      ChatMessage: { modes: {} },
    };
    globalThis.game = { settings: { get: () => 'public' }, i18n: { localize: (key) => key } };
    globalThis.document = { createElement: () => ({ innerHTML: '' }) };
    globalThis.foundry = {
      utils: { randomID: () => 'dialog' },
      applications: {
        handlebars: { renderTemplate: async (_template, context) => JSON.stringify(context) },
        ux: { TextEditor: { implementation: { enrichHTML: async (html) => `enriched ${html}` } } },
        api: {
          DialogV2: {
            wait: async ({ content }) => {
              dialogs.push(JSON.parse(content.innerHTML));
              return answer;
            },
          },
        },
      },
    };
    globalThis.ChatMessage = {
      getSpeaker: () => ({}),
      create: async ({ content }) => cards.push(JSON.parse(content)),
    };
    // Formulas here are "<characteristic>+<number>" or a number; the test itself always rolls 20. As in Foundry, a
    // formula with dice is not deterministic and one with a missing term throws.
    globalThis.Roll = class {
      constructor(formula, data) {
        this.formula = formula;
        this.data = data;
        if (formula.endsWith('+')) throw new Error(`Unparsable formula ${formula}`);
        this.isDeterministic = !/\d*d\d+/i.test(formula);
      }
      evaluateSync() {
        const terms = this.formula
          .split('+')
          .map((term) => (term[0] === '@' ? this.data[term.slice(1)] : Number(term)));
        return { total: terms.reduce((sum, term) => sum + term, 0) };
      }
      async evaluate() {
        this.total = 20;
        return this;
      }
    };
  });

  const testChange = (selector, value, more) => ({ target: 'skillTest', type: 'add', value, selector, ...more });
  const effect = (name, changes, description = '') => ({
    id: name,
    name,
    description,
    disabled: false,
    system: { sourceName: '', changes },
  });
  const conditional = { conditional: true, condition: 'Next test' };
  const on = (type, value = '') => ({ type, value });

  function ability(formula, effects) {
    const effectChanges = activeEffectChanges(effects);
    const parent = {
      type: 'npc',
      changingEffects: effects,
      getDataForItems: () => ({ int: 12, pow: 10, effectChanges }),
    };
    return Object.assign(new OQSpecialAbility(), { name: 'Gaze', parent, effects: [], system: { formula } });
  }

  const effects = [
    effect('Hinder', [testChange(on('all'), -20, conditional)]),
    effect('Focus', [testChange(on('characteristic', 'int'), 10, conditional)]),
    effect('Will', [testChange(on('characteristic', 'pow'), 10, conditional)]),
    effect('Grace', [testChange(on('group', 'combat'), 10, conditional)]),
    effect('Named', [testChange(on('skill', 'abc'), 10, conditional)]),
    effect('Favour', [], '<p>Owes a favour.</p>'),
  ];
  const names = (entries) => entries.map(({ name }) => name);

  it("offers the choices on all skills and on its own formula's characteristics, with the reminders", async function () {
    await ability('@int+50', effects).rollItemTest(false);
    await ability('60', effects).rollItemTest(false);

    assert.deepEqual(
      dialogs.map(({ choices }) => names(choices)),
      [['Hinder', 'Focus'], ['Hinder']],
    );
    assert.deepEqual(
      dialogs.map(({ reminders }) => reminders.map(({ enrichedRulesText }) => enrichedRulesText)),
      [['enriched <p>Owes a favour.</p>'], ['enriched <p>Owes a favour.</p>']],
    );
  });

  it('offers no choices or reminders when its formula gives no value', async function () {
    const unparsable = '1D6+';
    const savedError = console.error;
    console.error = () => {};
    try {
      for (const formula of ['', undefined, '1D6+@str', unparsable]) {
        const { choices = [], reminders = [] } = ability(formula, effects).getTestRollData();
        assert.deepEqual({ choices, reminders }, { choices: [], reminders: [] }, String(formula));
      }
    } finally {
      console.error = savedError;
    }
  });

  it('counts only the ticked choices and records them and the reminders on the card', async function () {
    await ability('@int+50', effects).rollItemTest(false);
    answer = { ...ANSWER, 'choices.0': true, 'choices.1': true };
    await ability('@int+50', effects).rollItemTest(false);

    // 62, then the strongest of -20 and +10.
    assert.deepEqual(
      cards.map(({ totalValue }) => totalValue),
      [62, 42],
    );
    assert.deepEqual(
      cards.map(({ selectedChoices }) => names(selectedChoices)),
      [[], ['Hinder', 'Focus']],
    );
    assert.deepEqual(
      cards.map(({ reminders }) => names(reminders)),
      [['Favour'], ['Favour']],
    );
  });

  it('opens the dialog of a quick roll when a choice matches, unticked, and rolls nothing if cancelled', async function () {
    await ability('60', effects).rollItemTest(true);
    assert.deepEqual(names(dialogs[0].choices), ['Hinder']);
    assert.equal(cards[0].totalValue, 60);
    assert.deepEqual(cards[0].selectedChoices, []);

    answer = 'cancel';
    await ability('60', effects).rollItemTest(true);
    assert.equal(dialogs.length, 2);
    assert.equal(cards.length, 1);
  });

  it('rolls quickly when no choice matches, with the magic modifier and reminders on the card', async function () {
    const unmatched = effects.filter(({ name }) => ['Will', 'Grace', 'Named', 'Favour'].includes(name));
    const cursed = effect('Cursed', [testChange(on('all'), -20)], '<p>Cursed rules.</p>');
    await ability('60', [...unmatched, cursed]).rollItemTest(true);

    assert.equal(dialogs.length, 0);
    assert.equal(cards[0].totalValue, 40);
    assert.equal(cards[0].magicModifier.applied.name, 'Cursed');
    assert.deepEqual(names(cards[0].reminders), ['Favour', 'Cursed']);
  });
});
