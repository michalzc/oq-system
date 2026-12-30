import assert from 'node:assert/strict';
import { ConditionPalette } from '../src/module/consts/conditions-config.js';
import {
  conditionOf,
  conditionSources,
  conditionSummary,
  effectIcons,
  effectMarkers,
  hasStandaloneMarker,
  hudClickAction,
  hudState,
  showsIcon,
  standaloneTogglePlan,
  widenedShowIcon,
} from '../src/module/utils/condition-sources.js';

const PRONE_MARKER = 'oqConditionProne';
const PARALYSED_MARKER = 'oqConditionParal';
const DEAD_MARKER = 'oqConditionDead0';

/** An active effect record on the actor, as the effect documents supply it. */
const record = (data) => ({
  id: 'venomEffect00001',
  name: 'Ghoul venom',
  img: 'venom.svg',
  sourceName: '',
  rulesText: '',
  statuses: [],
  hasChanges: false,
  showIcon: 1,
  isTemporary: false,
  active: true,
  disabled: false,
  inactiveReason: undefined,
  owner: { kind: 'actor' },
  ...data,
});
const venom = record({ sourceName: 'Ghoul', statuses: ['paralysis'] });
const paralysedMarker = record({ id: PARALYSED_MARKER, name: 'Paralysed', statuses: ['paralysis'] });
const curse = record({
  id: 'cursePassive0001',
  name: 'Wasting',
  statuses: ['disease'],
  owner: { kind: 'item', id: 'amuletItem000001', name: 'Cursed amulet' },
});

const sourcesOf = (records, statusId) => conditionSources(ConditionPalette, records).find(({ id }) => id === statusId);
const kinds = (sources) => sources.map(({ name, kind }) => [name, kind]);

describe('Condition sources', function () {
  describe('Active sources', function () {
    it('lists every palette condition in palette order, without sources when nothing supplies it', function () {
      const conditions = conditionSources(ConditionPalette, []);
      assert.equal(conditions.length, 17);
      assert.deepEqual([conditions[0].id, conditions[16].id], ['dead', 'invisible']);
      assert.ok(conditions.every(({ sources, inactive }) => !sources.length && !inactive.length));
    });

    it('tells a standalone marker, an actor effect and an item passive apart', function () {
      assert.deepEqual(kinds(sourcesOf([venom, paralysedMarker], 'paralysis').sources), [
        ['Ghoul venom', 'actorEffect'],
        ['Paralysed', 'standalone'],
      ]);
      const [passive] = sourcesOf([curse], 'disease').sources;
      assert.equal(passive.kind, 'itemPassive');
      assert.deepEqual(passive.owner, { kind: 'item', id: 'amuletItem000001', name: 'Cursed amulet' });
    });

    it('takes only the effect with the fixed ID for the standalone marker, not one that merely looks like it', function () {
      const oldMarker = record({ id: 'oldDeadMarker001', name: 'Dead', statuses: ['dead'] });
      assert.deepEqual(kinds(sourcesOf([oldMarker], 'dead').sources), [['Dead', 'actorEffect']]);
      const passive = { ...paralysedMarker, owner: curse.owner };
      assert.equal(sourcesOf([passive], 'paralysis').sources[0].kind, 'itemPassive');
    });

    it('counts an effect with several statuses for each of them', function () {
      const web = record({ id: PRONE_MARKER, name: 'Prone', statuses: ['prone', 'entangled'] });
      assert.deepEqual(kinds(sourcesOf([web], 'prone').sources), [['Prone', 'standalone']]);
      assert.deepEqual(kinds(sourcesOf([web], 'entangled').sources), [['Prone', 'actorEffect']]);
    });

    it('returns disabled, suppressed and expired records separately, with their reason', function () {
      const inactive = ['disabled', 'suppressed', 'expired'].map((inactiveReason) =>
        record({ id: inactiveReason, name: inactiveReason, statuses: ['prone'], active: false, inactiveReason }),
      );
      const prone = sourcesOf([...inactive, record({ statuses: ['prone'] })], 'prone');
      assert.deepEqual(kinds(prone.sources), [['Ghoul venom', 'actorEffect']]);
      assert.deepEqual(
        prone.inactive.map(({ id, inactiveReason }) => [id, inactiveReason]),
        [
          ['disabled', 'disabled'],
          ['suppressed', 'suppressed'],
          ['expired', 'expired'],
        ],
      );
    });

    it('names the item of an inactive passive: switched off, or suppressed by the state of its item', function () {
      for (const inactiveReason of ['disabled', 'suppressed']) {
        const { sources, inactive } = sourcesOf([{ ...curse, active: false, inactiveReason }], 'disease');
        assert.deepEqual(sources, [], inactiveReason);
        assert.equal(inactive.length, 1);
        assert.deepEqual(
          [inactive[0].kind, inactive[0].owner.name, inactive[0].inactiveReason],
          ['itemPassive', 'Cursed amulet', inactiveReason],
        );
      }
    });

    it('lists stored statuses outside the palette after it, under their status ID and the icon of the effect', function () {
      const stunned = record({ name: 'Stunned', img: 'icons/svg/daze.svg', statuses: ['stun'] });
      const conditions = conditionSources(ConditionPalette, [stunned]);
      assert.equal(conditions.length, 18);
      const { id, label, rulesSummary, img, sources } = conditions.at(-1);
      assert.deepEqual([id, label, rulesSummary, img], ['stun', 'stun', '', 'icons/svg/daze.svg']);
      assert.deepEqual(kinds(sources), [['Stunned', 'actorEffect']]);
    });
  });

  describe('One condition', function () {
    it('keeps its label, summary and icon when nothing carries it', function () {
      assert.deepEqual(conditionOf(ConditionPalette, [curse], 'prone'), {
        id: 'prone',
        label: 'OQ.Conditions.prone.Label',
        rulesSummary: 'OQ.Conditions.prone.Summary',
        img: 'systems/oq/assets/icons/themed/conditions/half-body-crawling.svg',
        sources: [],
        inactive: [],
      });
    });

    it('is only a status ID once the last effect with a status outside the palette is gone', function () {
      const { label, img, sources } = conditionOf(ConditionPalette, [], 'stun');
      assert.deepEqual([label, img, sources], ['stun', '', []]);
    });

    it('has its standalone marker also while that is disabled', function () {
      const marked = (records) => hasStandaloneMarker(ConditionPalette, records, 'paralysis');
      assert.equal(marked([{ ...paralysedMarker, active: false, inactiveReason: 'disabled' }]), true);
      assert.equal(marked([venom]), false);
    });
  });

  describe('Summary', function () {
    const summary = (records) => conditionSummary(conditionSources(ConditionPalette, records));

    it('has one entry per active condition, with its label, rules summary, icon and sources', function () {
      assert.deepEqual(summary([venom, paralysedMarker, curse]), [
        {
          id: 'paralysis',
          label: 'OQ.Conditions.paralysis.Label',
          rulesSummary: 'OQ.Conditions.paralysis.Summary',
          img: 'systems/oq/assets/icons/themed/conditions/frozen-body.svg',
          sources: [
            { name: 'Ghoul venom', origin: 'Ghoul', kind: 'actorEffect' },
            { name: 'Paralysed', origin: '', kind: 'standalone' },
          ],
        },
        {
          id: 'disease',
          label: 'OQ.Conditions.disease.Label',
          rulesSummary: 'OQ.Conditions.disease.Summary',
          img: 'systems/oq/assets/icons/themed/conditions/plague-doctor-profile.svg',
          sources: [{ name: 'Wasting', origin: 'Cursed amulet', kind: 'itemPassive' }],
        },
      ]);
    });

    it('leaves out conditions whose every source is inactive', function () {
      const disabled = { ...venom, active: false, inactiveReason: 'disabled' };
      assert.deepEqual(summary([disabled]), []);
    });
  });

  describe('Markers of one effect', function () {
    it('are the conditions it carries, active or not, then other stored statuses', function () {
      const effect = record({ img: 'own.svg', statuses: ['stun', 'prone'], active: false, inactiveReason: 'disabled' });
      assert.deepEqual(
        effectMarkers(ConditionPalette, effect).map(({ id, label, img }) => [id, label, img]),
        [
          ['prone', 'OQ.Conditions.prone.Label', 'systems/oq/assets/icons/themed/conditions/half-body-crawling.svg'],
          ['stun', 'stun', 'own.svg'],
        ],
      );
    });
  });

  describe('Icon visibility', function () {
    // Core's `CONST.ACTIVE_EFFECT_SHOW_ICON`.
    const NEVER = 0;
    const CONDITIONAL = 1;
    const ALWAYS = 2;
    const effects = {
      'plain numeric': record({ name: 'Protection', hasChanges: true }),
      'temporary numeric': record({ name: 'Protection', hasChanges: true, isTemporary: true }),
      'marked numeric': record({ name: 'Web', hasChanges: true, statuses: ['entangled'] }),
      'numeric with a status outside the palette': record({ hasChanges: true, statuses: ['stun'] }),
      reminder: record({ name: 'Demoralised' }),
    };
    const shown = (data) => Object.keys(effects).filter((kind) => showsIcon({ ...effects[kind], ...data }));

    it('by default shows temporary and marked effects and reminders, not plain numeric ones', function () {
      assert.deepEqual(shown({ showIcon: CONDITIONAL }), [
        'temporary numeric',
        'marked numeric',
        'numeric with a status outside the palette',
        'reminder',
      ]);
    });

    it('shows every effect set to always and none set to never', function () {
      assert.deepEqual(shown({ showIcon: ALWAYS }), Object.keys(effects));
      assert.deepEqual(shown({ showIcon: NEVER }), []);
    });

    it('shows no inactive effect, whatever its setting', function () {
      for (const inactiveReason of ['disabled', 'suppressed', 'expired']) {
        for (const showIcon of [NEVER, CONDITIONAL, ALWAYS]) {
          assert.deepEqual(shown({ showIcon, active: false, inactiveReason }), [], `${inactiveReason}, ${showIcon}`);
        }
      }
    });

    it('widens only the default setting, leaving temporariness and activity to core', function () {
      const widened = (kind, data) => widenedShowIcon({ ...effects[kind], ...data });
      assert.equal(widened('reminder'), ALWAYS);
      assert.equal(widened('reminder', { active: false }), ALWAYS);
      assert.equal(widened('marked numeric'), ALWAYS);
      assert.equal(widened('temporary numeric'), CONDITIONAL);
      assert.equal(widened('plain numeric'), CONDITIONAL);
      assert.equal(widened('reminder', { showIcon: NEVER }), NEVER);
      assert.equal(widened('plain numeric', { showIcon: ALWAYS }), ALWAYS);
    });
  });

  describe('Icons of the combat tracker', function () {
    const labels = { 'OQ.Conditions.prone.Label': 'Prone', 'OQ.Conditions.held.Label': 'Held' };
    const icons = (records) => effectIcons(ConditionPalette, records, 'dead', (key) => labels[key] ?? key);

    it('have the name, icon and origin of each effect, with the conditions it carries', function () {
      const healed = { ...venom, rulesText: '<p>Lasts until 1 HP is healed.</p>' };
      assert.deepEqual(icons([healed, curse]), [
        {
          name: 'Ghoul venom',
          img: 'venom.svg',
          origin: 'Ghoul',
          rulesText: '<p>Lasts until 1 HP is healed.</p>',
          markers: [{ label: 'OQ.Conditions.paralysis.Label', rulesSummary: 'OQ.Conditions.paralysis.Summary' }],
        },
        {
          name: 'Wasting',
          img: 'venom.svg',
          origin: 'Cursed amulet',
          rulesText: '',
          markers: [{ label: 'OQ.Conditions.disease.Label', rulesSummary: 'OQ.Conditions.disease.Summary' }],
        },
      ]);
    });

    it('are only those of effects whose icon shows', function () {
      const protection = record({ name: 'Protection', hasChanges: true });
      const disabled = { ...venom, name: 'Old venom', active: false, inactiveReason: 'disabled' };
      const names = icons([protection, disabled, venom, { ...protection, name: 'Shown', showIcon: 2 }]).map(
        ({ name }) => name,
      );
      assert.deepEqual(names, ['Ghoul venom', 'Shown']);
    });

    it('leave out every effect that carries the defeated status', function () {
      const deadMarker = record({ id: DEAD_MARKER, name: 'Dead', statuses: ['dead'], showIcon: 2 });
      const slain = record({ name: 'Slain', statuses: ['prone', 'dead'] });
      assert.deepEqual(icons([deadMarker, slain]), []);
    });

    describe('of a standalone marker', function () {
      const summary = '<p>Close combat: −20 to attack and defend.</p>';
      const prone = record({ id: PRONE_MARKER, name: 'Prone', statuses: ['prone', 'held'], rulesText: summary });
      const held = { label: 'OQ.Conditions.held.Label', rulesSummary: 'OQ.Conditions.held.Summary' };

      it('do not repeat the condition its name already tells', function () {
        assert.deepEqual(icons([prone])[0].markers, [held]);
      });

      it('name the condition once the marker is renamed, without the summary its rules text holds', function () {
        const renamed = icons([{ ...prone, name: 'Knocked down by the troll' }])[0];
        assert.deepEqual(renamed.markers, [{ label: 'OQ.Conditions.prone.Label', rulesSummary: '' }, held]);
        assert.equal(renamed.rulesText, summary);
      });
    });
  });

  describe('HUD', function () {
    const spiderBite = record({ id: 'spiderBite000001', name: 'Spider bite', statuses: ['paralysis', 'poison'] });
    const disabled = { active: false, inactiveReason: 'disabled' };
    const state = (records, statusId = 'paralysis') => hudState(ConditionPalette, records, statusId);
    const click = (records, statusId = 'paralysis') => hudClickAction(ConditionPalette, records, statusId);

    it('shows a condition without sources as off, and a click adds the standalone marker', function () {
      assert.deepEqual(state([curse]), { state: 'off', count: 0 });
      assert.equal(click([curse]), 'create');
    });

    it('shows a lone standalone marker as such, and a click removes it', function () {
      assert.deepEqual(state([paralysedMarker]), { state: 'standalone', count: 1 });
      assert.equal(click([paralysedMarker]), 'remove');
    });

    it('counts every active source once another effect supplies the condition, and a click opens them', function () {
      for (const [records, count] of [
        [[venom], 1],
        [[venom, spiderBite], 2],
        [[venom, spiderBite, paralysedMarker], 3],
      ]) {
        assert.deepEqual(state(records), { state: 'sourceBacked', count });
        assert.equal(click(records), 'openSources');
      }
    });

    it('counts an effect with several statuses for each, and an item passive', function () {
      assert.deepEqual(state([spiderBite], 'poison'), { state: 'sourceBacked', count: 1 });
      assert.deepEqual(state([curse], 'disease'), { state: 'sourceBacked', count: 1 });
    });

    it('does not count disabled, suppressed and expired sources', function () {
      for (const inactiveReason of ['disabled', 'suppressed', 'expired']) {
        const inactive = { ...venom, active: false, inactiveReason };
        assert.deepEqual(state([inactive]), { state: 'off', count: 0 }, inactiveReason);
        assert.equal(click([inactive]), 'create', inactiveReason);
        assert.deepEqual(state([inactive, paralysedMarker]), { state: 'standalone', count: 1 }, inactiveReason);
        assert.deepEqual(state([inactive, spiderBite]), { state: 'sourceBacked', count: 1 }, inactiveReason);
      }
    });

    it('does not count a passive that is switched off or whose item is in no eligible state', function () {
      for (const inactiveReason of ['disabled', 'suppressed']) {
        const inactive = { ...curse, active: false, inactiveReason };
        assert.deepEqual(state([inactive], 'disease'), { state: 'off', count: 0 }, inactiveReason);
        const cough = record({ statuses: ['disease'] });
        assert.deepEqual(state([inactive, cough], 'disease'), { state: 'sourceBacked', count: 1 }, inactiveReason);
      }
    });

    it('opens the sources when the standalone marker exists but is inactive: it can be neither added nor seen', function () {
      const records = [{ ...paralysedMarker, ...disabled }];
      assert.deepEqual(state(records), { state: 'off', count: 0 });
      assert.equal(click(records), 'openSources');
    });
  });

  describe('Toggle plan', function () {
    const plan = (records, statusId, active) => {
      const { action, remaining } = standaloneTogglePlan(ConditionPalette, records, statusId, active);
      return [action, remaining.map(({ name }) => name)];
    };
    const deadMarker = record({ id: DEAD_MARKER, name: 'Dead', statuses: ['dead'] });
    const oldDead = record({ id: 'oldDeadMarker001', name: 'Old Dead', statuses: ['dead'] });

    it('creates the marker when it is absent, also when another effect supplies the condition', function () {
      assert.deepEqual(plan([], 'paralysis'), ['create', []]);
      assert.deepEqual(plan([venom], 'paralysis'), ['create', []]);
    });

    it('removes the marker when it is the only source', function () {
      assert.deepEqual(plan([paralysedMarker], 'paralysis'), ['remove', []]);
    });

    it('removes the marker and reports the other active sources', function () {
      const disabled = record({ id: 'other', name: 'Other', statuses: ['paralysis'], active: false });
      assert.deepEqual(plan([venom, paralysedMarker, disabled], 'paralysis'), ['remove', ['Ghoul venom']]);
    });

    it('removes a disabled marker, as core does', function () {
      const disabledMarker = { ...paralysedMarker, active: false, inactiveReason: 'disabled' };
      assert.deepEqual(plan([venom, disabledMarker], 'paralysis'), ['remove', ['Ghoul venom']]);
    });

    it('unmarking defeated reports what still supplies Dead, with or without a standalone marker', function () {
      assert.deepEqual(plan([deadMarker], 'dead', false), ['remove', []]);
      assert.deepEqual(plan([deadMarker, oldDead], 'dead', false), ['remove', ['Old Dead']]);
      assert.deepEqual(plan([oldDead], 'dead', false), ['none', ['Old Dead']]);
      assert.deepEqual(plan([], 'dead', false), ['none', []]);
    });

    it('marking defeated creates the marker once and reports nothing', function () {
      assert.deepEqual(plan([oldDead], 'dead', true), ['create', []]);
      assert.deepEqual(plan([deadMarker, oldDead], 'dead', true), ['none', []]);
    });

    it('leaves statuses outside the palette to core', function () {
      assert.equal(standaloneTogglePlan(ConditionPalette, [], 'stun'), undefined);
    });
  });
});
