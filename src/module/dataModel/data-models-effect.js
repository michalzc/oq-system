import { DURATION_CLOCKS, TIME_UNITS } from '../utils/applied-effects.js';
import { EFFECT_ROLES, ITEM_STATES, SKILL_TEST_SELECTORS } from '../utils/effect-vocabulary.js';

const fields = foundry.data.fields;

/**
 * System data of every Active Effect. Extends the core change schema, so `type`, `phase` and `priority` keep their core
 * definitions and changes stored before v0.9 load and save untouched. OpenQuest fields are added by the chunk that
 * first needs them.
 *
 * An OpenQuest change names a `target` from the curated vocabulary (`EFFECT_TARGETS` in
 * `utils/effect-vocabulary.js`) and uses `type` as its operation and `value` as its amount. Where the target allows
 * it, `minimum` is the floor of the effective value; on skill test changes, `selector` names the tests it applies to
 * and `conditional` leaves applying it to the person rolling.
 * Its `key` stays blank, so core key-path application ignores it. Changes without a target are macro or module
 * changes and keep core behaviour.
 */
export class OQEffectDataModel extends foundry.data.ActiveEffectTypeDataModel {
  static defineSchema() {
    const schema = super.defineSchema();
    // Adopt core's own change fields, including its private type validator. The schema they came from is thrown
    // away, and a field with a parent may not join another schema.
    const coreChangeFields = schema.changes.element.fields;
    for (const field of Object.values(coreChangeFields)) field.parent = undefined;
    return {
      ...schema,
      changes: new fields.ArrayField(
        new fields.SchemaField({
          ...coreChangeFields,
          // No initial value, so changes stored without a target are saved back without one.
          target: new fields.StringField({ required: false, blank: true }),
          // The rule's floor for the effective value (Slow: 1m), on targets that allow one. Absent when not set.
          minimum: new fields.NumberField({ required: false, nullable: true }),
          // On skill test changes: the tests the change applies to. `{type: 'skill', value}` names one skill by its
          // item ID, so it never attaches to another skill of the same name; `{type: 'standard', value}` a standard
          // skill by its name slug, matched on the recipient; `{type: 'group', value}` a skill group;
          // `{type: 'characteristic', value}` the skills whose own formula references a characteristic;
          // `{type: 'all', value: ''}` every skill. A blank value has nothing chosen yet.
          selector: new fields.SchemaField(
            {
              type: new fields.StringField({ required: true, blank: false, choices: SKILL_TEST_SELECTORS }),
              value: new fields.StringField({ required: true, blank: true }),
            },
            { required: false, nullable: true, initial: undefined },
          ),
          // On skill test changes: the change is only offered in the dialog of a matching test, with the condition text
          // telling people when it applies. Absent when not set.
          conditional: new fields.BooleanField({ required: false, initial: undefined }),
          condition: new fields.StringField({ required: false, blank: true, trim: true }),
          // On spell templates: the value counts once per point of the cast magnitude. Absent when not set.
          perMagnitude: new fields.BooleanField({ required: false, initial: undefined }),
        }),
      ),
      // Readable text, so it survives the deletion of whatever the effect came from.
      sourceName: new fields.StringField({ trim: true, initial: '' }),
      // What an item-borne effect does (`EFFECT_ROLES`), which also fixes its `transfer`. Absent on actor effects and
      // on item effects stored before v0.9.
      role: new fields.StringField({ required: false, blank: false, choices: () => Object.keys(EFFECT_ROLES) }),
      // On owner passives: the item states in which the passive works (`eligibleStates`). Absent means the defaults of
      // the item's type; empty means none. Absent on other effects.
      eligibleStates: new fields.SetField(
        new fields.StringField({ blank: false, choices: () => [...new Set(Object.values(ITEM_STATES).flat())] }),
        { required: false, initial: undefined },
      ),
      // How long an applied copy of a template lasts. Kept out of core's duration fields so core never tracks or
      // expires a template. Absent on other effects.
      templateDuration: new fields.SchemaField(
        {
          clock: new fields.StringField({ required: true, blank: false, initial: 'none', choices: DURATION_CLOCKS }),
          unit: new fields.StringField({ required: true, blank: false, initial: 'minutes', choices: TIME_UNITS }),
          base: new fields.NumberField({ required: true, nullable: false, initial: 0, min: 0 }),
          perMagnitude: new fields.NumberField({ required: true, nullable: false, initial: 0, min: 0 }),
        },
        { required: false, nullable: true },
      ),
      // Where an applied effect came from and when it started, recorded once at application. Absent on other effects.
      applied: new fields.SchemaField(
        {
          templateKey: new fields.StringField({ required: true, blank: false }),
          sourceName: new fields.StringField({ required: true, blank: true }),
          sourceUuid: new fields.StringField({ required: false, blank: true }),
          sourceType: new fields.StringField({ required: false, blank: true }),
          messageId: new fields.StringField({ required: true, blank: false }),
          applicationId: new fields.StringField({ required: true, blank: false }),
          magnitude: new fields.NumberField({ required: false, nullable: true }),
          duration: new fields.SchemaField({
            clock: new fields.StringField({ required: true, blank: false, initial: 'none', choices: DURATION_CLOCKS }),
            unit: new fields.StringField({ required: false, blank: false, choices: TIME_UNITS }),
            amount: new fields.NumberField({ required: false, nullable: true }),
          }),
          start: new fields.SchemaField({
            worldTime: new fields.NumberField({ required: true, nullable: false, initial: 0 }),
            combatId: new fields.StringField({ required: false, blank: false }),
            round: new fields.NumberField({ required: false, nullable: true }),
          }),
        },
        { required: false, nullable: true },
      ),
    };
  }
}
