import { ConditionPalette } from '../../consts/conditions-config.js';
import { DURATION_CLOCKS, TIME_UNITS } from '../../utils/applied-effects.js';
import {
  conditionsField,
  effectChangesToSave,
  roleHint,
  statusesToSave,
  unreadableDamageTerms,
} from '../../utils/effect-editing.js';
import { VALUE_KINDS } from '../../utils/effect-value-kinds.js';
import {
  EFFECT_ROLES,
  EFFECT_TARGETS,
  eligibleStates,
  isPassive,
  isTemplate,
  ITEM_STATES,
  roleTransfer,
  selectorTypes,
  SKILL_SELECTORS,
} from '../../utils/effect-vocabulary.js';

const FormDataExtended = foundry.applications.ux.FormDataExtended;
const SHOW_ICON = CONST.ACTIVE_EFFECT_SHOW_ICON;

/**
 * The system effect editor, registered as the default sheet for every Active Effect. It edits name, icon, enabled,
 * rules text, source name and OpenQuest changes chosen from the curated vocabulary instead of free key/type/value rows:
 * actor targets on actor effects, its role's targets on an item effect with a role (`EFFECT_ROLES`). Stored changes it
 * does not manage (made by macros or modules) are only listed, and saved back exactly as stored. An effect that can
 * mark a creature also edits the conditions it carries, stored as core's `statuses`, and when its icon shows; stored
 * statuses outside the condition palette are kept and can only be removed. A passive ("owner while active") also edits
 * the item states in which it works. A template ("apply to recipient") also edits the duration its applied copies get,
 * kept in its system data; core's duration stays hidden until the clocks chunk adds it. A skill test change applies to
 * a named skill among the owner's skills, a standard skill from the SRD basic skills, a skill group, the skills based
 * on a characteristic or all skills; a template offers all but the named skill. It may be conditional, with a text
 * saying when it applies. One bound to a deleted or missing skill shows a missing target until repaired.
 */
export class OQActiveEffectConfig extends foundry.applications.sheets.ActiveEffectConfig {
  static DEFAULT_OPTIONS = {
    // Keep the parchment palette until the sheets support both colour schemes.
    classes: ['oq', 'sheet', 'effect', 'themed', 'theme-light'],
    window: { resizable: true },
    actions: {
      addEffectChange: OQActiveEffectConfig.#onAddEffectChange,
      deleteEffectChange: OQActiveEffectConfig.#onDeleteEffectChange,
      removeStoredStatus: OQActiveEffectConfig.#onRemoveStoredStatus,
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
   * The states of the item bearing a passive, with those ticked in which it works. Undefined for other effects and for
   * items without states.
   */
  #eligibleStatesContext() {
    const { _source: source, item } = this.document;
    const states = item && isPassive(source) && ITEM_STATES[item.type];
    if (!states) return undefined;
    return {
      value: eligibleStates(source, item.type),
      choices: Object.fromEntries(states.map((state) => [state, `OQ.Labels.ItemStates.${state}`])),
    };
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
   * The selector of a skill test change: its type (`SKILL_SELECTORS`, narrowed to the types its role allows) and the
   * values to choose from. A blank option shows while none is chosen, and a "missing" option keeps a value naming a
   * skill the owner no longer has or an unknown standard skill.
   * @param {object} change from the list entry
   */
  #selectorContext(change) {
    const types = selectorTypes(change.target, this.document._source.system.role);
    if (!types.length) return { hasSelector: false };
    const selectorType = types.includes(change.selector?.type) ? change.selector.type : types[0];
    const { valueLabel, choose, missing, options } = SKILL_SELECTORS[selectorType];
    const context = {
      hasSelector: true,
      selectorType,
      selectorTypeOptions: Object.fromEntries(types.map((type) => [type, SKILL_SELECTORS[type].label])),
    };
    if (!valueLabel) return context;
    const chosen = change.selector?.value || '';
    const localized = ({ value, label }) => ({ value, label: game.i18n.localize(label) });
    const known =
      options?.map(localized) ?? (this.document.ownerSkills ?? []).map(({ id, name }) => ({ value: id, label: name }));
    const unlisted = [];
    if (!chosen) unlisted.push(localized({ value: '', label: choose }));
    else if (missing && !known.some(({ value }) => value === chosen)) {
      unlisted.push(localized({ value: chosen, label: missing }));
    }
    return { ...context, valueLabel, selectedValue: chosen, valueOptions: [...unlisted, ...known] };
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
        isPassive: isPassive(this.document._source),
        // "This item" effects and templates never reach an actor, so no token would show their icon.
        offersShowIcon: roleTransfer(this.document._source) !== false,
        showIconOptions: [
          { value: SHOW_ICON.ALWAYS, label: game.i18n.localize('OQ.Effects.ShowIconOptions.always') },
          { value: SHOW_ICON.CONDITIONAL, label: game.i18n.localize('OQ.Effects.ShowIconOptions.conditional') },
          { value: SHOW_ICON.NEVER, label: game.i18n.localize('OQ.Effects.ShowIconOptions.never') },
        ],
        eligibleStates: this.#eligibleStatesContext(),
        systemFields: this.document.system.schema.fields,
        offersChanges: this.offersChanges,
        conditions: conditionsField(ConditionPalette, this.document._source),
        role: role && {
          label: EFFECT_ROLES[role].label,
          hint: roleHint(this.document._source, this.document.parent?.type),
        },
        changes: entry.changes.map((change) => ({
          ...change,
          perMagnitude: change.perMagnitude ?? false,
          allowsMinimum: EFFECT_TARGETS[change.target].allowsMinimum ?? false,
          valueInput: EFFECT_TARGETS[change.target].kind.input,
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

  /**
   * Saves the form outside its own submission, which alone reports a refusal in core: a value the editor cannot save
   * leaves the form as it is and shows why.
   * @param {() => object} [submitOptions] called with the form as it is, so it may refuse too
   */
  async #save(submitOptions = () => ({})) {
    try {
      await this.submit(submitOptions());
    } catch (error) {
      // Core already notifies about socket errors.
      if (error instanceof foundry.helpers.SocketError) return;
      ui.notifications.error(error.message, { console: false });
    }
  }

  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    // Another target may allow other operations or a minimum: save, so the row is drawn again for its new target.
    if (event.target.matches('.oq-changes select.target')) {
      // A number no damage term can be (2.5) would be refused, leaving the row drawn for its old target.
      const value = event.target.closest('li.change').querySelector('input.value');
      const { kind } = EFFECT_TARGETS[event.target.value];
      if (!kind.canSave(value.value)) value.value = kind.blank;
      this.#save();
    }
    // Another selector type chooses from other values: drop the chosen one, then draw the row again.
    if (event.target.matches('.oq-changes select.selector-type')) {
      event.target.closest('.selector').querySelector('.selector-value')?.remove();
      this.#save();
    }
    // Only a conditional change has a condition to describe.
    if (event.target.matches('.oq-changes .conditional-flag')) this.#save();
    // Another clock shows other duration fields.
    if (event.target.matches('.template-duration select.clock')) this.#save();
  }

  _processFormData(event, form, formData) {
    const submitData = super._processFormData(event, form, formData);
    const { oqChanges, ...data } = submitData;
    // Absent when the effect is not offered the Conditions field, which leaves its statuses as they are.
    if (data.statuses) data.statuses = statusesToSave(ConditionPalette, this.document._source.statuses, data.statuses);
    if (!this.offersChanges) return data;
    data.system ??= {};
    // Neither the operation select nor the selector type select is named `type`: core's change listener would take it
    // for one of its own rows.
    const edited = Object.values(oqChanges ?? {}).map(({ operation, selector, ...change }) => ({
      ...change,
      type: operation,
      ...(selector && { selector: { type: selector.kind, value: selector.value } }),
    }));
    // Thrown, as core's own validation does here: the submission shows the message and the editor stays open.
    for (const kind of Object.values(VALUE_KINDS)) {
      const refused = unreadableDamageTerms(edited.filter(({ target }) => EFFECT_TARGETS[target]?.kind === kind));
      if (refused.length) throw new Error(game.i18n.format(kind.refusal, { terms: refused.join(', ') }));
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
    const targets = this.document.targets;
    const [target] = targets;
    const { types, kind } = EFFECT_TARGETS[target];
    const added = effectChangesToSave(
      [],
      [{ target, type: types[0], value: kind.blank }],
      targets,
      this.document._source.system.role,
    );
    await this.#save(() => {
      const { system } = this._processFormData(null, this.form, new FormDataExtended(this.form));
      return { updateData: { system: { changes: [...system.changes, ...added] } } };
    });
  }

  /**
   * Saves the form without the OpenQuest change of the clicked row.
   * @this {OQActiveEffectConfig}
   */
  static async #onDeleteEffectChange(event, target) {
    target.closest('li.change').remove();
    await this.#save();
  }

  /**
   * Saves the form without the clicked stored status, one outside the condition palette.
   * @this {OQActiveEffectConfig}
   */
  static async #onRemoveStoredStatus(event, target) {
    await this.#save(() => {
      const selected = new FormDataExtended(this.form).object.statuses;
      const stored = this.document._source.statuses;
      return { updateData: { statuses: statusesToSave(ConditionPalette, stored, selected, target.dataset.status) } };
    });
  }
}
