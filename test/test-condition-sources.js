import assert from 'node:assert/strict';
import { ConditionPalette } from '../src/module/consts/conditions-config.js';
import {
  conditionSources,
  conditionSummary,
  effectMarkers,
  standaloneTogglePlan,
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
  statuses: [],
  hasChanges: false,
  showIcon: 1,
  isTemporary: false,
  active: true,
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

    it('lists stored statuses outside the palette after it, under their status ID and the icon of the effect', function () {
      const stunned = record({ name: 'Stunned', img: 'icons/svg/daze.svg', statuses: ['stun'] });
      const conditions = conditionSources(ConditionPalette, [stunned]);
      assert.equal(conditions.length, 18);
      const { id, label, rulesSummary, img, sources } = conditions.at(-1);
      assert.deepEqual([id, label, rulesSummary, img], ['stun', 'stun', '', 'icons/svg/daze.svg']);
      assert.deepEqual(kinds(sources), [['Stunned', 'actorEffect']]);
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
