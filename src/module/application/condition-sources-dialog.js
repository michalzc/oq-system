import { ConditionPalette } from '../consts/conditions-config.js';
import { deleteEffectAfterConfirmation, editEffect, effectFromElement } from '../sheet/effect/effect-list-actions.js';
import { conditionOf, hasStandaloneMarker, isPaletteCondition } from '../utils/condition-sources.js';
import { OQLiveActorDialog } from './actor-dialog.js';

/**
 * The condition sources view: what supplies one condition of one actor, and the effects that carry it without working,
 * with their reason. Its actions need the right to edit the actor, which is also the right to edit its items; anyone
 * else only reads it. It is re-rendered when the actor, its effects or its items change. An item's passive is not ended
 * here but switched off, and on again: it stays on its item.
 */
export class ConditionSourcesDialog extends OQLiveActorDialog {
  static DEFAULT_OPTIONS = {
    classes: ['condition-sources'],
    position: { width: 480 },
    actions: {
      editEffect: ConditionSourcesDialog.onEditEffect,
      endEffect: deleteEffectAfterConfirmation,
      switchOffPassive: ConditionSourcesDialog.onSwitchOffPassive,
      switchOnPassive: ConditionSourcesDialog.onSwitchOnPassive,
      addMarker: ConditionSourcesDialog.onAddMarker,
      removeMarker: ConditionSourcesDialog.onRemoveMarker,
    },
  };

  static PARTS = {
    // The part itself scrolls; a re-render keeps its position, and core keeps the opened rules texts by `data-sync`.
    form: { template: 'systems/oq/templates/applications/condition-sources-dialog.hbs', scrollable: [''] },
  };

  /**
   * @param {object} options
   * @param {Actor} options.actor for an unlinked token, its own
   * @param {string} options.statusId the condition, or a status outside the palette that an effect carries
   */
  constructor(options) {
    super(options);
    this.statusId = options.statusId;
  }

  static dialogId(actor, { statusId }) {
    return `${super.dialogId(actor)}-${statusId}`;
  }

  /** The handlers of the effects lists find effects through the `document` and `isEditable` of a sheet. */
  get document() {
    return this.actor;
  }

  get isEditable() {
    return this.actor.isOwner && !game.packs.get(this.actor.pack)?.locked;
  }

  get title() {
    const { label } = conditionOf(ConditionPalette, this.actor.conditionRecords, this.statusId);
    return game.i18n.format('OQ.Conditions.SourcesTitle', {
      condition: game.i18n.localize(label),
      name: this.actor.token?.name ?? this.actor.name,
    });
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const records = this.actor.conditionRecords;
    const { sources, inactive, ...condition } = conditionOf(ConditionPalette, records, this.statusId);
    const inPalette = isPaletteCondition(ConditionPalette, this.statusId);
    return Object.assign(context, {
      condition,
      editable: this.isEditable,
      sources: await this.#prepareRows(sources),
      inactive: await this.#prepareRows(inactive),
      offersMarker: this.isEditable && inPalette && !hasStandaloneMarker(ConditionPalette, records, this.statusId),
    });
  }

  /** @param {import('../utils/condition-sources.js').ConditionCarrier[]} carriers */
  async #prepareRows(carriers) {
    return Promise.all(
      carriers.map(async ({ id, name, img, sourceName, kind, owner, inactiveReason, rulesText }) => ({
        id,
        itemId: owner.id,
        name,
        img,
        sourceName,
        kind,
        // An ineligible or expired passive has no switch here: neither position would make it work.
        switchedOff: inactiveReason === 'disabled',
        switchable: kind === 'itemPassive' && (!inactiveReason || inactiveReason === 'disabled'),
        kindLabel: game.i18n.format(`OQ.Conditions.Kinds.${kind}`, { item: owner.name }),
        reasonLabel: inactiveReason && `OQ.Conditions.InactiveReasons.${inactiveReason}`,
        // Secret blocks show only to the actor's owners.
        enrichedRulesText: await foundry.applications.ux.TextEditor.implementation.enrichHTML(rulesText, {
          secrets: this.actor.isOwner,
          relativeTo: this.actor,
        }),
      })),
    );
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    // Only document sheets handle core's button that reveals a secret block.
    for (const block of this.element.querySelectorAll('secret-block')) block.revealable = false;
  }

  static onEditEffect(event, target) {
    if (this.isEditable) editEffect.call(this, event, target);
  }

  static async onSwitchOffPassive(event, target) {
    if (this.isEditable) await effectFromElement(this, target)?.update({ disabled: true });
  }

  static async onSwitchOnPassive(event, target) {
    if (this.isEditable) await effectFromElement(this, target)?.update({ disabled: false });
  }

  static async onAddMarker() {
    if (this.isEditable) await this.actor.toggleStatusEffect(this.statusId, { active: true });
  }

  static async onRemoveMarker() {
    if (this.isEditable) await this.actor.toggleStatusEffect(this.statusId, { active: false });
  }
}
