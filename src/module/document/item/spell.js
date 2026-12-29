import { OQBaseItem } from './base-item.js';
import _ from 'lodash-es';
import { inRangeValue, renderTemplate } from '../../utils/utils.js';
import { evaluateTestRoll, hasMatchingChoice, postTestRoll } from '../../utils/roll.js';
import {
  isInSpellGroup,
  maxAffordableMagnitude,
  sorceryMaxMagnitude,
  spellCastingCost,
  spellMagicPointCost,
} from '../../utils/magic.js';
import { createChatMessage } from '../../utils/chat.js';
import { castSnapshot } from '../../utils/applied-effects.js';
import { isTemplate } from '../../utils/effect-vocabulary.js';
import { promptSpellCast } from '../../application/spell-cast-dialog.js';

const SpellCastTemplate = 'systems/oq/templates/chat/parts/spell-cast.hbs';

export class OQSpell extends OQBaseItem {
  /**
   * A variable sorcery spell added to an actor gets the highest magnitude the actor's casting skill allows, see the
   * SRD Manipulation table. Without the casting skill the magnitude is kept.
   */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;

    const { type, nonVariant, noMagicPoints } = this.system;
    if (type !== CONFIG.OQ.ItemConfig.spellsTypes.sorcery || nonVariant || noMagicPoints) return;
    const skill = this.actor && this.castingSkill;
    if (skill) this.updateSource({ 'system.magnitude': sorceryMaxMagnitude(skill.getRollValues().value) });
  }

  getItemDataForChat() {
    const context = super.getItemDataForChat();
    return { ...context, traits: [...this.getTraits()], itemSubtypeLabel: this.typeLabel };
  }

  /**
   * The custom type name of a custom type spell, otherwise the localization key of the spell type.
   * @returns {string}
   */
  get typeLabel() {
    const { type, customTypeName } = this.system;
    const isCustom = type === CONFIG.OQ.ItemConfig.spellsTypes.custom;
    return (isCustom && customTypeName) || `OQ.Labels.SpellTypes.${type}`;
  }

  calculateRollValues() {
    // Skills are prepared before spells, so their roll values can be read as they are.
    const skill = this.castingSkill;
    return skill ? skill.getRollValues() : {};
  }

  get castingSkill() {
    const skillReference = this.system.skillReference;
    return (skillReference && this.parent?.system.skillsBySlug?.[skillReference]) || undefined;
  }

  /**
   * That of the casting skill. A spell with no magic point cost is cast without a test.
   * @override
   */
  get effectTest() {
    return this.noMagicPoints ? undefined : this.castingSkill?.effectTest;
  }

  getTestRollData() {
    const context = super.getTestRollData();
    return {
      ...context,
      rollType: 'spell',
      skillName: this.castingSkill?.name,
      spellTypeLabel: this.typeLabel,
    };
  }

  /**
   * Casts the spell. Spells that cost magic points are rolled against their casting skill; spells with no magic
   * point cost use up their remaining magnitude instead.
   * @param {boolean} [skipDialog] Casts at the highest available magnitude without asking, unless a conditional choice
   *   matches the casting test
   */
  async rollItemTest(skipDialog) {
    if (!this.parent) return this.sendItemToChat();
    if (this.noMagicPoints) return this.castNoMagicPointsSpell(skipDialog);
    return this.castMagicPointsSpell(skipDialog);
  }

  async castMagicPointsSpell(skipDialog) {
    const rollData = this.getTestRollData();
    if (!this.castingSkill) return warn('OQ.Warnings.NoCastingSkill');

    // Available MP: ordinary plus temporary, which is spent first.
    const magnitude = this.castingMagnitude;
    const magicPoints = this.parent.availableMp();
    const variant = !this.system.nonVariant;
    const minimalCost = this.magicPointCost(variant ? 1 : magnitude);
    if (magicPoints < minimalCost) return warn('OQ.Warnings.NotEnoughMagicPoints');

    const maxMagnitude = variant ? maxAffordableMagnitude(this.system.type, magnitude, magicPoints) : magnitude;
    const quick = skipDialog && !hasMatchingChoice(rollData);
    const castOptions = quick
      ? { magnitude: maxMagnitude }
      : await promptSpellCast({ ...rollData, rollable: true, variant, maxMagnitude });
    if (!castOptions) return;
    // MP can change while the dialog is open, so the cast is checked and paid from the current balance.
    const fullCost = this.magicPointCost(castOptions.magnitude);
    if (fullCost > this.parent.availableMp()) {
      return warn('OQ.Warnings.NotEnoughMagicPoints');
    }

    const castRollData = { ...rollData, ...castOptions };
    const testRollResult = await evaluateTestRoll(castRollData);
    const mpSpent = spellCastingCost(testRollResult.rollResult, fullCost);
    await this.parent.spendMp(mpSpent);
    const flags = this.castSnapshotFlags(castRollData, testRollResult.rollResult);
    await postTestRoll(castRollData, testRollResult, { rollable: true, mpSpent }, flags);
  }

  /**
   * A cast card's flags in the system scope: its snapshot, when it records one.
   * @param {{magnitude: number, speaker: object}} castRollData
   * @param {string} outcome
   * @returns {object}
   */
  castSnapshotFlags(castRollData, outcome) {
    const snapshot = this.castSnapshot(castRollData, outcome);
    return snapshot ? { [CONFIG.OQ.ChatConfig.MessageFlags.castSnapshot]: snapshot } : {};
  }

  /**
   * What the card of a cast records for Apply effect: the enabled templates resolved at the cast magnitude, with the
   * spell and its caster. Undefined unless the test succeeded and the spell has templates.
   * @param {{magnitude: number, speaker: object}} castRollData
   * @param {string} outcome
   * @returns {object|undefined}
   */
  castSnapshot({ magnitude, speaker }, outcome) {
    const enabledTemplates = this.effects.filter((effect) => isTemplate(effect) && !effect.disabled);
    if (!enabledTemplates.length) return undefined;
    const item = { uuid: this.uuid, compendiumSource: this._stats.compendiumSource };
    const templates = enabledTemplates.map((effect) => ({ template: effect.toObject(), item }));
    const speakerToken = speaker?.scene && speaker.token ? `Scene.${speaker.scene}.Token.${speaker.token}` : null;
    return castSnapshot({
      source: { name: this.name, uuid: this.uuid, type: this.type },
      spellType: this.system.type,
      // The caster's own UUID: a token actor's names its token, so Self never falls back to the base actor.
      speaker: { actorUuid: this.parent.uuid, tokenUuid: speakerToken },
      magnitude,
      outcome,
      templates,
    });
  }

  async castNoMagicPointsSpell(skipDialog) {
    if (this.expended) return warn('OQ.Warnings.SpellExpended');

    const variant = this.hasSplitDivineCasting;
    const maxMagnitude = this.system.magnitude;
    const remaining = variant ? this.system.remainingMagnitude : maxMagnitude;
    const rollData = this.getTestRollData();

    const castOptions = skipDialog
      ? { magnitude: remaining }
      : await promptSpellCast({ ...rollData, rollable: false, variant, maxMagnitude: remaining });
    if (!castOptions) return;
    // The spell can be cast or regained while the dialog is open, so the cast uses its current remaining magnitude.
    if (this.expended) return warn('OQ.Warnings.SpellExpended');
    const currentRemaining = variant ? this.system.remainingMagnitude : maxMagnitude;
    if (castOptions.magnitude > currentRemaining) {
      ui.notifications.warn(game.i18n.format('OQ.Warnings.InvalidMagnitude', { max: currentRemaining }));
      return;
    }

    const remainingMagnitude = currentRemaining - castOptions.magnitude;
    await this.castDivineSpell(remainingMagnitude);

    const content = await renderTemplate(SpellCastTemplate, {
      ...rollData,
      ...castOptions,
      rollable: false,
      remainingMagnitude,
      maxMagnitude,
    });
    // A non-rolled cast always takes effect, so its card records the snapshot of a rolled success.
    const success = CONFIG.OQ.RollConfig.rollResults.success;
    const flags = {
      [CONFIG.OQ.ChatConfig.MessageFlags.scope]: this.castSnapshotFlags({ ...rollData, ...castOptions }, success),
    };
    await createChatMessage({ speaker: rollData.speaker, content, flags }, castOptions.messageMode);
  }

  /**
   * The magnitude a magic point spell is cast at by default. A spell always costs at least one magic point.
   * @returns {number}
   */
  get castingMagnitude() {
    return Math.max(1, this.system.magnitude ?? 0);
  }

  /**
   * The full magic point cost of casting the spell at the given magnitude.
   * @param {number} magnitude
   * @returns {number}
   */
  magicPointCost(magnitude) {
    return spellMagicPointCost(this.system.type, magnitude);
  }

  getTraits() {
    const constTraits = [
      this.hasSplitDivineCasting &&
        `${game.i18n.localize('OQ.Labels.RemainingMagnitude')}(${this.system.remainingMagnitude})`,
      this.system.magnitude && `${game.i18n.localize('OQ.Labels.Magnitude')}(${this.system.magnitude})`,
      this.system.expended && game.i18n.localize('OQ.Labels.Expended'),
      this.system.nonVariant && game.i18n.localize('OQ.Labels.NonVariable'),
      this.system.noMagicPoints && game.i18n.localize('OQ.Labels.NoMagicPoints'),
    ].filter((trait) => !!trait);
    return _.concat(constTraits, super.getTraits());
  }

  get hasSplitDivineCasting() {
    return this.system.hasSplitDivineCasting;
  }

  get expended() {
    return this.system.expended;
  }

  get noMagicPoints() {
    return this.system.noMagicPoints;
  }

  /**
   * Whether the spell has been cast and not yet regained, in part or in full.
   * @returns {boolean}
   */
  get spent() {
    return this.noMagicPoints && this.system.remainingMagnitude < this.system.magnitude;
  }

  async castDivineSpell(magnitude = 0) {
    if (this.noMagicPoints) {
      const update = inRangeValue(0, this.system.magnitude, magnitude);
      return this.update({ 'system.remainingMagnitude': update });
    }
  }

  async regainDivineSpell() {
    if (this.noMagicPoints) {
      return this.update({ 'system.remainingMagnitude': this.system.magnitude });
    }
  }

  /**
   * Regains every spent spell with no magic point cost of the actor in a single update.
   * @param {Actor} actor
   * @param {string} [spellType] Regains only the spells of this type
   * @param {string} [customTypeName] Regains only the custom type spells of this name, with the custom spell type
   */
  static async regainAllDivineSpells(actor, spellType, customTypeName) {
    const updates = actor.items
      .filter((item) => item.type === 'spell' && item.spent && isInSpellGroup(item, spellType, customTypeName))
      .map((spell) => ({ _id: spell.id, 'system.remainingMagnitude': spell.system.magnitude }));
    if (updates.length) await actor.updateEmbeddedDocuments('Item', updates);
  }
}

function warn(messageKey) {
  ui.notifications.warn(messageKey, { localize: true });
}
