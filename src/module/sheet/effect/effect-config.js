import { DURATION_CLOCKS, TIME_UNITS } from '../../utils/applied-effects.js';
import {
  CHARACTERISTICS,
  EFFECT_ROLES,
  EFFECT_TARGETS,
  effectChangesToSave,
  isTemplate,
  selectorTypes,
  SKILL_GROUPS,
  STANDARD_SKILLS,
  unreadableDamageTerms,
} from '../../utils/effect-contributions.js';

const FormDataExtended = foundry.applications.ux.FormDataExtended;

/**
 * The system effect editor, registered as the default sheet for every Active Effect. It edits name, icon, enabled,
 * rules text, source name and OpenQuest changes chosen from the curated vocabulary instead of free key/type/value
 * rows: actor targets on actor effects, its role's targets on an item effect with a role (`EFFECT_ROLES`). Stored
 * changes it does not manage (made by macros or modules) are only listed, and saved back exactly as stored. A
 * template ("apply to recipient") also edits the duration its applied copies get, kept in its system data; core's
 * statuses and duration stay hidden until the conditions and clocks chunks add them. A skill test change applies to a
 * named skill among the owner's skills, a standard skill from the SRD basic skills, a skill group, the skills based on
 * a characteristic or all skills; a template offers all but the named skill. It may be conditional, with a text saying
 * when it applies. One bound to a deleted or missing skill shows a missing target until repaired.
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
   * The selector of a skill test change: its type (`SKILL_TEST_SELECTORS`, narrowed to the types its role allows)
   * and, for a standard skill, the fixed basic skills list; for a named skill, the owner's skills by name with a
   * "missing target" option keeping a binding to a skill the owner no longer has; for a group, the skill groups; for a
   * characteristic, the characteristics. All but all skills have a blank option while none is chosen.
   * @param {object} change from the list entry
   */
  #selectorContext(change) {
    const role = this.document._source.system.role;
    const types = selectorTypes(change.target, role);
    if (!types.length) return { hasSelector: false };
    const selectorType = types.includes(change.selector?.type) ? change.selector.type : types[0];
    const chosen = change.selector?.value || '';
    const choose = (key) => (chosen ? [] : [{ value: '', label: game.i18n.localize(key) }]);
    const context = {
      hasSelector: true,
      selectorType,
      selectorTypeOptions: Object.fromEntries(types.map((type) => [type, `OQ.Effects.Selectors.${type}`])),
      selectedValue: chosen,
    };
    if (selectorType === 'skill') {
      const skills = this.document.ownerSkills ?? [];
      context.valueOptions = [
        ...choose('OQ.Effects.ChooseSkill'),
        ...(chosen && change.missingTarget
          ? [{ value: chosen, label: game.i18n.localize('OQ.Effects.MissingSkillOption') }]
          : []),
        ...skills.map(({ id, name }) => ({ value: id, label: name })),
      ];
      context.valueLabel = 'OQ.Effects.Skill';
    } else if (selectorType === 'standard') {
      const standard = STANDARD_SKILLS.map(({ slug }) => ({
        value: slug,
        label: game.i18n.localize(`OQ.Effects.StandardSkills.${slug}`),
      }));
      context.valueOptions = [
        ...choose('OQ.Effects.ChooseStandardSkill'),
        ...(chosen && !standard.some(({ value }) => value === chosen)
          ? [{ value: chosen, label: game.i18n.localize('OQ.Effects.MissingStandardSkillOption') }]
          : []),
        ...standard,
      ];
      context.valueLabel = 'OQ.Effects.StandardSkill';
    } else if (selectorType === 'group') {
      context.valueOptions = [
        ...choose('OQ.Effects.ChooseGroup'),
        ...SKILL_GROUPS.map((group) => ({
          value: group,
          label: game.i18n.localize(`OQ.SkillTypes.${group}`),
        })),
      ];
      context.valueLabel = 'OQ.Effects.SkillGroup';
    } else if (selectorType === 'characteristic') {
      context.valueOptions = [
        ...choose('OQ.Effects.ChooseCharacteristic'),
        ...CHARACTERISTICS.map((key) => ({
          value: key,
          label: game.i18n.localize(`OQ.Labels.CharacteristicsNames.${key}.label`),
        })),
      ];
      context.valueLabel = 'OQ.Effects.Characteristic';
    }
    return context;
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
          ...this.#selectorContext(change),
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
    // Another selector type chooses from other values: drop the chosen one, then draw the row again.
    if (event.target.matches('.oq-changes select.selector-type')) {
      event.target.closest('.selector').querySelector('.selector-value')?.remove();
      this.submit();
    }
    // Only a conditional change has a condition to describe.
    if (event.target.matches('.oq-changes .conditional-flag')) this.submit();
    // Another clock shows other duration fields.
    if (event.target.matches('.template-duration select.clock')) this.submit();
  }

  _processFormData(event, form, formData) {
    const submitData = super._processFormData(event, form, formData);
    const { oqChanges, ...data } = submitData;
    if (!this.offersChanges) return data;
    data.system ??= {};
    // Neither the operation select nor the selector type select is named `type`: core's change listener would take it
    // for one of its own rows.
    const edited = Object.values(oqChanges ?? {}).map(({ operation, selector, ...change }) => ({
      ...change,
      type: operation,
      ...(selector && { selector: { type: selector.kind, value: selector.value } }),
    }));
    const unreadable = unreadableDamageTerms(edited);
    // Thrown, as core's own validation does here: the submission shows the message and the editor stays open.
    if (unreadable.length) {
      throw new Error(game.i18n.format('OQ.Effects.InvalidDamageTerms', { terms: unreadable.join(', ') }));
    }
    data.system.changes = effectChangesToSave(
      this.document._source.system.changes,
      edited,
      this.document.targets,
      this.document._source.system.role,
    );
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
    const added = effectChangesToSave(
      [],
      [{ target, type: types[0], value: formula ? '' : 0 }],
      targets,
      this.document._source.system.role,
    );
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
