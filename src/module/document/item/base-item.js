import { displayItem } from '../../utils/chat.js';
import { damageRoll, hasMatchingChoice, testRoll } from '../../utils/roll.js';
import { promptTestRoll } from '../../application/test-roll-dialog.js';
import { promptDamageRoll } from '../../application/damage-roll-dialog.js';
import { renderTemplate } from '../../utils/utils.js';
import { skillTestOptions } from '../../utils/effect-calculations.js';
import { followMaximums } from '../owning-actor.js';

/**
 * @typedef {object} ItemRollValue
 * @property {number|undefined} rollValue
 * @property {number|undefined} rollMod
 * @property {number|undefined} rollValueWithMod
 */
export class OQBaseItem extends Item {
  static getDefaultArtwork(itemData) {
    const itemConfig = CONFIG.OQ.ItemConfig;
    const img = itemConfig.defaultIcons[itemData.type];

    if (img) {
      return {
        img,
      };
    } else {
      return super.getDefaultArtwork(itemData);
    }
  }

  /**
   * `flags.oq.newActor` marks the items copied into new actors, see `getDefaultItemsForActor`. An item added to an
   * actor drops it, so dragging the item back to the sidebar doesn't create another default item. Default items
   * embedded in a new actor's creation data skip this hook and are cleared by `getDefaultItemsForActor`.
   */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    if (this.parent && this.flags?.oq?.newActor !== undefined) {
      this.updateSource({ flags: { oq: { newActor: new foundry.data.operators.ForcedDeletion() } } });
    }
  }

  /** @override */
  static async _onCreateOperation(documents, operation, user) {
    await super._onCreateOperation(documents, operation, user);
    await followMaximums(operation, user);
  }

  /** @override */
  static async _onUpdateOperation(documents, operation, user) {
    await super._onUpdateOperation(documents, operation, user);
    await followMaximums(operation, user);
  }

  /** @override */
  static async _onDeleteOperation(documents, operation, user) {
    await super._onDeleteOperation(documents, operation, user);
    await followMaximums(operation, user);
  }

  prepareDerivedData() {
    super.prepareDerivedData();
    this.system.rollValues = this.calculateRollValues();
    this.system.damageRollValues = this.calculateDamageRollValues();
  }

  /**
   * Rolls a test of this item.
   * @param {boolean} [skipDialog] Rolls without asking, unless a conditional choice matches the test
   */
  async rollItemTest(skipDialog) {
    const rollData = this.getTestRollData();

    if (skipDialog && !hasMatchingChoice(rollData)) {
      await testRoll(rollData);
    } else {
      const rollOptions = await promptTestRoll(rollData);
      if (rollOptions) await testRoll({ ...rollData, ...rollOptions });
    }
  }

  async rollItemDamage(skipDialog = true) {
    const rollData = this.getDamageRollData();

    if (skipDialog) await damageRoll(rollData);
    else {
      const rollOptions = await promptDamageRoll(rollData);
      if (rollOptions?.customFormula) await damageRoll({ ...rollData, ...rollOptions });
    }
  }

  async sendItemToChat() {
    const chatData = this.getItemDataForChat();
    const description = await foundry.applications.ux.TextEditor.implementation.enrichHTML(chatData.description, {
      relativeTo: this,
    });
    await displayItem({ ...chatData, description });
  }

  makeRollString(rollFormula) {
    if (this.parent && rollFormula) {
      try {
        const roll = new Roll(rollFormula, this.parent.getDataForItems());
        if (roll.isDeterministic) {
          return roll.evaluateSync().total;
        } else {
          return roll.formula;
        }
      } catch (e) {
        console.error(e);
        return '';
      }
    } else return '';
  }

  /**
   *
   * @returns {{img: string, entityName: string, speaker: (object|undefined)}}
   */
  getBaseRollData() {
    const speaker = ChatMessage.getSpeaker({ actor: this.actor, token: this.actor?.token });
    return {
      img: this.img,
      speaker,
      entityName: this.name,
      type: this.actor?.type,
    };
  }

  getTestRollData() {
    return {
      ...this.getBaseRollData(),
      ...this.getRollValues(),
      ...this.getTestOptions(),
      hasDamage: this.hasDamage,
      uuid: this.uuid,
    };
  }

  /**
   * What a test of this item rolls, by which effects match the test: the identity of its skill, or a rolled ability's
   * own formula. Undefined on items used without a test, without a skill, or with an ability formula that gives no
   * value.
   * @returns {import('../../utils/effect-vocabulary.js').EffectTest|undefined}
   */
  get effectTest() {
    return undefined;
  }

  /** The conditional choices and reminders of a test of this item, for its dialog and card; see `skillTestOptions`. */
  getTestOptions() {
    const test = this.effectTest;
    if (!test || !this.parent) return {};
    return skillTestOptions(
      test,
      this.parent.getDataForItems().effectChanges,
      this.parent.changingEffects,
      this.effects,
    );
  }

  get hasDamage() {
    return !!this.system.damageRollValues?.finalDamageFormula;
  }

  getDamageRollData() {
    return {
      ...this.getBaseRollData(),
      ...this.getDamageRollValues(),
      actorRollData: this.parent.getRollData(),
    };
  }

  /**
   * Async, so call it while building a sheet context, never from data preparation.
   */
  async getTooltipWithTraits() {
    const description = await foundry.applications.ux.TextEditor.implementation.enrichHTML(this.system.description, {
      relativeTo: this,
    });
    const traits = this.getTraits().join(', ');
    if (!description && !traits) return '';
    return await renderTemplate('systems/oq/templates/tooltip.hbs', { description, traits });
  }

  getTraits() {
    return this.system.traits ?? [];
  }

  getItemDataForChat() {
    return {
      speaker: ChatMessage.getSpeaker({ actor: this.actor, token: this.actor?.token }),
      name: this.name,
      itemTypeLabel: `TYPES.Item.${this.type}`,
      img: this.img,
      description: this.system.description,
      traits: this.system.traits,
    };
  }

  /**
   * returns {undefined|ItemRollValue}
   */
  getRollValues(forceCalculation = false) {
    if (forceCalculation || !this.system.rollValues) return this.calculateRollValues();
    else return this.system.rollValues;
  }

  getDamageRollValues(forceCalculation = false) {
    if (forceCalculation || !this.system.damageRollValues) return this.calculateDamageRollValues();
    else return this.system.damageRollValues;
  }

  calculateRollValues() {}

  calculateDamageRollValues() {}
}
