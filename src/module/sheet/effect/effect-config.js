import { DURATION_CLOCKS, TIME_UNITS } from '../../utils/applied-effects.js';
import {
  EFFECT_ROLES,
  EFFECT_TARGETS,
  effectChangesToSave,
  isTemplate,
  takesSelector,
  unreadableDamageTerms,
} from '../../utils/effect-contributions.js';

const FormDataExtended = foundry.applications.ux.FormDataExtended;

/**
 * The system effect editor, registered as the default sheet for every Active Effect. It edits name, icon, enabled, rules
 * text, source name and OpenQuest changes chosen from the curated vocabulary instead of free key/type/value rows: actor
 * targets on actor effects, its role's targets on an item effect with a role (`EFFECT_ROLES`). Stored changes it does not manage (made by macros or modules) are only listed, and saved back
 * exactly as stored. A template ("apply to recipient") also edits the duration its applied copies get, kept in its
 * system data; core's statuses and duration stay hidden until the conditions and clocks chunks add them. A skill test
 * change names its skill among the owner's skills; one bound to a deleted skill shows a missing target until rebound.
 */
export class OQActiveEffectConfig extends foundry.applications.sheets.ActiveEffectConfig {
  static DEFAULT_OPTIONS = {
    // Keep the parchment palette until the sheets support both colour schemes.
    classes: ['oq', 'sheet', 'effect', 'themed', 'theme-light'],
    window: { resizable: true },
    actions: {
      addEffectChange: OQActiveEffectConfig.#onAddEffectChange,
      deleteEffectChange: OQActiveEffectConfig.#onDeleteEffectChange,
    },
  };

  static PARTS = {
    header: { template: 'templates/sheets/active-effect/header.hbs' },
    details: { template: 'systems/oq/templates/effect/effect-config.hbs', scrollable: [''] },
    footer: { template: 'templates/generic/form-footer.hbs' },
  };

  // A single tab without navigation: core part preparation expects a tab for the details part.
  static TABS = {
    sheet: {
      tabs: [{ id: 'details' }],
      initial: 'details',
      labelPrefix: 'EFFECT.TABS',
    },
  };

  /** Item effects stored before v0.9 have no role and are offered no OpenQuest changes. */
  get offersChanges() {
    return this.document.targets.length > 0;
  }

  /** Spell templates may scale a change value or their duration with the cast magnitude; other effects may not. */
  get offersPerMagnitude() {
    return isTemplate(this.document._source) && this.document.parent?.type === 'spell';
  }

  /**
   * The template duration fields, with the stored values or the field defaults.
   * @param {boolean} perMagnitude whether the increase per magnitude is offered
   */
  #templateDurationContext(perMagnitude) {
    const fields = this.document.system.schema.fields.templateDuration.fields;
    const stored = this.document._source.system.templateDuration;
    const value = Object.fromEntries(
      Object.entries(fields).map(([key, field]) => [key, stored?.[key] ?? field.getInitialValue({})]),
    );
    return {
      fields,
      value,
      clockOptions: Object.fromEntries(DURATION_CLOCKS.map((clock) => [clock, `OQ.Effects.Clocks.${clock}`])),
      unitOptions: Object.fromEntries(TIME_UNITS.map((unit) => [unit, `OQ.Effects.TimeUnits.${unit}`])),
      hasAmount: value.clock !== 'none',
      hasUnit: value.clock === 'worldTime',
      perMagnitude,
    };
  }

  /**
   * The skill select of a skill test change: the owner's skills by name, a "missing target" option keeping a binding
   * to a skill the owner no longer has, so it survives saves until someone rebinds it, and a blank option while no
   * skill is chosen.
   * @param {object} change from the list entry
   */
  #skillSelectorContext(change) {
    if (!takesSelector(change.target, 'skill')) return { selectsSkill: false };
    const chosen = change.selector?.value;
    const skills = this.document.ownerSkills ?? [];
    const skillOptions = [
      ...(chosen ? [] : [{ value: '', label: game.i18n.localize('OQ.Effects.ChooseSkill') }]),
      ...(chosen && change.missingTarget
        ? [{ value: chosen, label: game.i18n.localize('OQ.Effects.MissingSkillOption') }]
        : []),
      ...skills.map(({ id, name }) => ({ value: id, label: name })),
    ];
    return { selectsSkill: true, skillOptions, selectedSkill: chosen ?? '' };
  }

  async _preparePartContext(partId, context) {
    const partContext = await super._preparePartContext(partId, context);
    if (partId === 'details') {
      const entry = this.document.listEntry;
      const targetOptions = Object.fromEntries(this.document.targets.map((key) => [key, EFFECT_TARGETS[key].label]));
      const role = this.document._source.system.role;
      const perMagnitude = this.offersPerMagnitude;
      Object.assign(partContext, {
        perMagnitude,
        templateDuration: isTemplate(this.document._source) && this.#templateDurationContext(perMagnitude),
        systemFields: this.document.system.schema.fields,
        offersChanges: this.offersChanges,
        role: role && { label: EFFECT_ROLES[role].label, hint: `OQ.Effects.RoleHint.${role}` },
        changes: entry.changes.map((change) => ({
          ...change,
          perMagnitude: change.perMagnitude ?? false,
          allowsMinimum: EFFECT_TARGETS[change.target].allowsMinimum ?? false,
          isFormula: EFFECT_TARGETS[change.target].formula ?? false,
          ...this.#skillSelectorContext(change),
          targetOptions,
          typeOptions: Object.fromEntries(
            EFFECT_TARGETS[change.target].types.map((type) => [type, `OQ.Effects.Operations.${type}`]),
          ),
        })),
        otherChanges: entry.otherChanges,
      });
    }
    return partContext;
  }

  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    // Another target may allow other operations or a minimum: save, so the row is drawn again for its new target.
    if (event.target.matches('.oq-changes select.target')) this.submit();
    // Another clock shows other duration fields.
    if (event.target.matches('.template-duration select.clock')) this.submit();
  }

  _processFormData(event, form, formData) {
    const submitData = super._processFormData(event, form, formData);
    const { oqChanges, ...data } = submitData;
    if (!this.offersChanges) return data;
    data.system ??= {};
    // The operation select is not named `type`: core's change listener would take it for one of its own rows.
    const edited = Object.values(oqChanges ?? {}).map(({ operation, ...change }) => ({ ...change, type: operation }));
    const unreadable = unreadableDamageTerms(edited);
    // Thrown, as core's own validation does here: the submission shows the message and the editor stays open.
    if (unreadable.length) {
      throw new Error(game.i18n.format('OQ.Effects.InvalidDamageTerms', { terms: unreadable.join(', ') }));
    }
    data.system.changes = effectChangesToSave(this.document._source.system.changes, edited, this.document.targets);
    return data;
  }

  /**
   * Saves the form with one more OpenQuest change, as core does for its change rows.
   * @this {OQActiveEffectConfig}
   */
  static async #onAddEffectChange() {
    const { system } = this._processFormData(null, this.form, new FormDataExtended(this.form));
    const targets = this.document.targets;
    const [target] = targets;
    const { types, formula } = EFFECT_TARGETS[target];
    const added = effectChangesToSave([], [{ target, type: types[0], value: formula ? '' : 0 }], targets);
    return this.submit({ updateData: { system: { changes: [...system.changes, ...added] } } });
  }

  /**
   * Saves the form without the OpenQuest change of the clicked row.
   * @this {OQActiveEffectConfig}
   */
  static async #onDeleteEffectChange(event, target) {
    target.closest('li.change').remove();
    return this.submit();
  }
}
