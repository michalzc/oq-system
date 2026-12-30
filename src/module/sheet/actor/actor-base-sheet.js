import _ from 'lodash-es';
import { AttributesDialog } from '../../application/attributes-dialog.js';
import { ConditionSourcesDialog } from '../../application/condition-sources-dialog.js';
import { TemporaryPointsDialog } from '../../application/temporary-points-dialog.js';
import { ConditionPalette } from '../../consts/conditions-config.js';
import { OQBaseActor } from '../../document/actor/base-actor.js';
import { OQActiveEffect } from '../../document/active-effect.js';
import { OQSpell } from '../../document/item/spell.js';
import { deleteEffect, editEffect, effectFromElement, toggleEffect } from '../effect/effect-list-actions.js';
import { conditionSources, conditionSummary, effectMarkers } from '../../utils/condition-sources.js';
import { formatContribution } from '../../utils/effect-value-kinds.js';
import { effectKey, referencedCharacteristics } from '../../utils/effect-vocabulary.js';
import { getInitiativeOptions } from '../../utils/initiative.js';
import { customSpellGroups } from '../../utils/magic.js';
import {
  asyncFlattenItemsFromFolder,
  renderTemplate,
  withAttributeLabels,
  withCharacteristicLabels,
} from '../../utils/utils.js';

/**
 * The tooltip listing the effects that changed a value.
 * @param {{label: string, value: number, unmodified: number, unmodifiedLabel?: string, needsReview?: boolean,
 *   contributions: Array<{name: string, sourceName: string, amount: string, minimum?: number}>}} data
 * @returns {Promise<string>}
 */
function renderContributionsTooltip(data) {
  return renderTemplate('systems/oq/templates/actor/parts/effect-contributions-tooltip.hbs', {
    unmodifiedLabel: 'OQ.Effects.WithoutEffects',
    ...data,
    contributions: data.contributions.map((contribution) => ({
      ...contribution,
      minimumLabel:
        contribution.minimum === undefined
          ? ''
          : game.i18n.format('OQ.Effects.MinimumOf', { minimum: contribution.minimum }),
    })),
  });
}

/**
 * The effects on some characteristics, for the tooltip of a value calculated from them: `Con +4`.
 * @param {object[]} characteristics from `withCharacteristicLabels`
 * @returns {{needsReview: boolean, contributions: object[]}}
 */
function characteristicContributions(characteristics) {
  return {
    needsReview: characteristics.some(({ effects }) => effects?.needsReview),
    contributions: characteristics.flatMap(({ effects, abbr }) => {
      const characteristic = game.i18n.localize(abbr);
      return (effects?.contributions ?? []).map((contribution) => ({
        ...contribution,
        amount: `${characteristic} ${formatContribution(contribution)}`,
      }));
    }),
  };
}

export class OQActorBaseSheet extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.sheets.ActorSheetV2,
) {
  static DEFAULT_OPTIONS = {
    // Keep the parchment palette until the sheets support both colour schemes.
    classes: ['oq', 'sheet', 'actor', 'themed', 'theme-light'],
    position: { width: 900, height: 1024 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      addItem: OQActorBaseSheet.onAddNewItem,
      editItem: OQActorBaseSheet.onModifyItem,
      deleteItem: OQActorBaseSheet.onDeleteItem,
      rollItem: OQActorBaseSheet.onItemTestRoll,
      regainSpell: OQActorBaseSheet.onRegainSpell,
      regainAllSpells: OQActorBaseSheet.onRegainAllSpells,
      rollDamage: OQActorBaseSheet.onDamageRoll,
      itemToChat: OQActorBaseSheet.onItemToChat,
      changeQuantity: OQActorBaseSheet.onItemQuantityIncreaseDecrease,
      modifyAttributes: OQActorBaseSheet.onModifyAttributes,
      editTemporaryPoints: OQActorBaseSheet.onEditTemporaryPoints,
      addEffect: OQActorBaseSheet.onAddEffect,
      editEffect,
      deleteEffect,
      toggleEffect,
      openConditionSources: OQActorBaseSheet.onOpenConditionSources,
      toggleEffectRulesText: OQActorBaseSheet.onToggleEffectRulesText,
      // Left click raises the value, right click lowers it.
      adjustResource: { handler: OQActorBaseSheet.onUpdateResource, buttons: [0, 2] },
    },
  };

  /** Keys (`effectKey`) of effects whose rules text is expanded in the effects list; kept across re-renders. */
  #expandedEffects = new Set();

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.actor.system;
    return Object.assign(context, {
      actor: this.actor,
      system,
      characteristics: withCharacteristicLabels(system.characteristics),
      attributes: withAttributeLabels(system.attributes),
      initiativeOptions: this.getInitiativeOptions(),
      groupedItems: this.prepareGroupedItems(),
      itemTooltips: await this.prepareItemTooltips(),
      conditions: await this.prepareConditions(),
      effects: await this.prepareEffects(this.actor.effects.contents),
      passives: await this.prepareEffects(this.actor.itemPassives),
      effectTooltips: await this.prepareEffectTooltips(),
      skillEffectTooltips: await this.prepareSkillEffectTooltips(),
      weaponDamageTooltips: await this.prepareWeaponDamageTooltips(),
      ...this.prepareSpentSpells(),
    });
  }

  /**
   * The spell types with spent spells that can be regained, and whether there are any.
   * @returns {{spentSpellTypes: Object<string, boolean>, hasSpentSpells: boolean}}
   */
  prepareSpentSpells() {
    const spentSpells = this.actor.items.filter((item) => item.type === 'spell' && item.spent);
    return {
      spentSpellTypes: _.fromPairs(spentSpells.map((spell) => [spell.system.type, true])),
      hasSpentSpells: spentSpells.length > 0,
    };
  }

  async enrichHTML(content) {
    return foundry.applications.ux.TextEditor.implementation.enrichHTML(content, {
      secrets: this.actor.isOwner,
      relativeTo: this.actor,
    });
  }

  /**
   * The condition summary above the effects list: every active condition, with a tooltip listing its rules summary
   * and active sources.
   * @returns {Promise<object[]>}
   */
  async prepareConditions() {
    const conditions = conditionSummary(conditionSources(ConditionPalette, this.actor.conditionRecords));
    return Promise.all(
      conditions.map(async (condition) => ({
        ...condition,
        tooltip: await renderTemplate('systems/oq/templates/actor/parts/condition-tooltip.hbs', condition),
      })),
    );
  }

  /**
   * Rows of the effects list, working or not: the actor's own effects or its items' passives, each passive with its
   * item. On an unlinked token's sheet these are the token's.
   * @param {OQActiveEffect[]} effects
   * @returns {Promise<object[]>}
   */
  async prepareEffects(effects) {
    return Promise.all(
      _.sortBy(effects, (effect) => effect.name).map(async (effect) => {
        const entry = effect.listEntry;
        const expanded = this.#expandedEffects.has(effectKey(effect));
        const item = effect.item;
        return {
          ...entry,
          id: effect.id,
          item: item && { id: item.id, name: item.name, state: item.system.state },
          ineligibleHint: effect.ineligibleHint,
          markers: effectMarkers(ConditionPalette, effect.conditionRecord),
          expanded,
          enrichedRulesText: expanded && entry.rulesText ? await this.enrichHTML(entry.rulesText) : '',
        };
      }),
    );
  }

  /**
   * Tooltips listing the effects that changed an attribute, a characteristic or the declared combat order and by how
   * much, keyed by attribute or characteristic (`initiative` for combat order; `hp` and `mp` for their maximums). One
   * without a tooltip is not changed by effects. The HP maximum also lists the effects on CON and SIZ.
   * @returns {Promise<Object<string, string>>}
   */
  async prepareEffectTooltips() {
    const attributes = withAttributeLabels(this.actor.system.attributes);
    attributes.initiative.label = 'OQ.Labels.Initiative';
    attributes.hp.label = 'OQ.Effects.Targets.hpMax';
    attributes.mp.label = 'OQ.Effects.Targets.mpMax';
    const characteristics = withCharacteristicLabels(this.actor.system.characteristics);
    const inherited = { hp: characteristicContributions([characteristics.con, characteristics.siz]) };
    const tooltips = await Promise.all(
      [
        ...Object.entries(_.pick(attributes, ['hp', 'mp', 'mr', 'ap', 'initiative'])),
        ...Object.entries(characteristics),
      ]
        .filter(([, { effects }]) => effects)
        .map(async ([key, { effects, label }]) => [
          key,
          await renderContributionsTooltip({
            ...effects,
            label,
            needsReview: effects.needsReview || inherited[key]?.needsReview,
            contributions: [
              ...(inherited[key]?.contributions ?? []),
              ...effects.contributions.map((contribution) => ({
                ...contribution,
                amount: formatContribution(contribution),
              })),
            ],
          }),
        ]),
    );
    return Object.fromEntries(tooltips);
  }

  /**
   * Tooltips of the skills whose effective value differs from the learned one, keyed by item ID. Each shows the learned
   * value and the effects on the characteristics the skill's formula references directly.
   * @returns {Promise<Object<string, string>>}
   */
  async prepareSkillEffectTooltips() {
    const characteristics = withCharacteristicLabels(this.actor.system.characteristics);
    const skills = this.actor.items.filter((item) => item.type === 'skill' && item.system.rollValues?.changedByEffects);
    const tooltips = await Promise.all(
      skills.map(async (skill) => {
        const { value, learnedValue } = skill.system.rollValues;
        const referenced = referencedCharacteristics(skill.system.formula).map((key) => characteristics[key]);
        const html = await renderContributionsTooltip({
          label: skill.name,
          value,
          unmodifiedLabel: 'OQ.Effects.Learned',
          unmodified: learnedValue,
          ...characteristicContributions(referenced),
        });
        return [skill.id, html];
      }),
    );
    return Object.fromEntries(tooltips);
  }

  /**
   * Tooltips of the weapons whose damage effects add terms to, keyed by item ID.
   * @returns {Promise<Object<string, string>>}
   */
  async prepareWeaponDamageTooltips() {
    const weapons = this.actor.items.filter((item) => item.type === 'weapon' && item.system.damageRollValues?.effects);
    const tooltips = await Promise.all(
      weapons.map(async (weapon) => {
        const { finalDamageFormula, effects } = weapon.system.damageRollValues;
        const html = await renderContributionsTooltip({
          label: 'OQ.Labels.Damage',
          value: finalDamageFormula,
          unmodified: effects.unmodified,
          contributions: effects.contributions.map((contribution) => ({ ...contribution, amount: contribution.term })),
        });
        return [weapon.id, html];
      }),
    );
    return Object.fromEntries(tooltips);
  }

  async prepareItemTooltips() {
    const tooltips = await Promise.all(
      this.actor.items.map(async (item) => [item.id, await item.getTooltipWithTraits()]),
    );
    return _.fromPairs(tooltips);
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);

    // Bound once to the application element; the menus find their targets when opened, so they survive re-renders.
    this.statusMenu(CONFIG.OQ.ItemConfig.weaponStates, '.item-state-weapon');
    this.statusMenu(CONFIG.OQ.ItemConfig.armourStates, '.item-state-armour');
    this.statusMenu(CONFIG.OQ.ItemConfig.equipmentStates, '.item-state-equipment');
  }

  statusMenu(statuses, selector) {
    const elems = _.map(statuses, (elem, key) => ({
      label: `OQ.Labels.ItemStates.${key}`,
      icon: elem.icon,
      visible: () => this.isEditable,
      onClick: (event, target) => this.onItemUpdateState(key, target),
    }));

    // Fixed menus open in the document body, so they aren't clipped by the scrolling tab or stretch its content.
    new foundry.applications.ux.ContextMenu.implementation(this.element, selector, elems, {
      eventName: 'click',
      fixed: true,
      relative: 'target',
      jQuery: false,
    });
  }

  _onChangeForm(formConfig, event) {
    // Inputs of embedded items have no name, so they are left out of the actor's form data and update the item instead.
    if (event.target.matches('.item-adv')) {
      if (this.isEditable) return this.onUpdateItemAdv(event);
      return;
    }
    if (event.target.matches('.item-quantity-value')) {
      if (this.isEditable) return this.onItemUpdateQuantity(event);
      return;
    }
    // Ordinary HP and MP have no name either: typing sets them through the actor, clamped, without touching
    // temporary points.
    if (event.target.matches('.ordinary-points')) {
      if (this.isEditable) return this.onSetOrdinaryPoints(event);
      return;
    }
    return super._onChangeForm(formConfig, event);
  }

  async _onDropFolder(event, folder) {
    if (!this.actor.isOwner || folder.type !== 'Item') return null;
    const content = await asyncFlattenItemsFromFolder(folder);
    if (content.length) await this.actor.createEmbeddedDocuments('Item', content);
    return folder;
  }

  getItemFromElement(element) {
    const itemId = element.closest('[data-item-id]')?.dataset.itemId;
    return itemId ? this.actor.items.get(itemId) : undefined;
  }

  static async onAddNewItem(event, target) {
    event.preventDefault();
    if (!this.isEditable) return;
    const dataset = target.dataset;
    const type = dataset.type;
    const systemType = dataset.systemType;
    const { skillTypes, spellsTypes } = CONFIG.OQ.ItemConfig;
    const isCustomType = systemType === skillTypes.custom || systemType === spellsTypes.custom;
    const customTypeName = (isCustomType && dataset.customTypeName) || '';
    const typeLabel = `TYPES.Item.${type}`;
    const name = `${game.i18n.localize('OQ.Labels.New')} ${game.i18n.localize(typeLabel)}`;
    const itemData = {
      name,
      type,
      system: {
        customTypeName,
        type: systemType,
      },
    };
    await this.actor.createEmbeddedDocuments('Item', [itemData], { renderSheet: true });
  }

  async onSetOrdinaryPoints(event) {
    const { resourceId } = event.target.dataset;
    const typed = Number(event.target.value);
    if (event.target.value.trim() !== '' && Number.isFinite(typed)) {
      const value = Math.trunc(typed);
      await this.actor.resourceRoutes(resourceId).setOrdinary(value);
    }
    // A value clamped to the stored one changes nothing, so nothing re-renders the field: show the stored value.
    if (Number(event.target.value) !== this.actor.system.attributes[resourceId].value) this.render();
  }

  async onItemUpdateQuantity(event) {
    event.preventDefault();
    const input = event.target;
    const item = this.getItemFromElement(input);
    if (item) await item.update({ 'system.quantity': input.value });
  }

  static async onItemQuantityIncreaseDecrease(event, target) {
    event.preventDefault();
    if (!this.isEditable) return;
    const item = this.getItemFromElement(target);
    if (item) {
      const currentValue = item.system.quantity ?? 0;
      const updateValue = parseInt(target.dataset.value);
      const newValue = Math.max(0, currentValue + updateValue);
      if (newValue !== currentValue) await item.update({ 'system.quantity': newValue });
    }
  }

  async onItemUpdateState(state, elem) {
    if (!this.isEditable) return;
    const item = this.getItemFromElement(elem);
    if (item) await item.update({ 'system.state': state });
  }

  static onModifyAttributes(event) {
    event.preventDefault();
    if (!this.isEditable) return;
    return AttributesDialog.open(this.actor);
  }

  static onEditTemporaryPoints(event, target) {
    event.preventDefault();
    if (!this.isEditable) return;
    return TemporaryPointsDialog.open(this.actor, { resource: target.dataset.resourceId });
  }

  /** Viewers may open it too: they get the view read-only. */
  static onOpenConditionSources(event, target) {
    event.preventDefault();
    return ConditionSourcesDialog.open(this.actor, { statusId: target.dataset.conditionId });
  }

  async onUpdateItemAdv(event) {
    event.preventDefault();

    const targetElem = event.target;
    const item = this.getItemFromElement(targetElem);
    if (item) {
      const value = parseInt(targetElem.value);
      if (!isNaN(value)) {
        if (value < 0) {
          const rollData = item.getTestRollData();
          // A negative value sets the learned skill: effects do not become advancement.
          const advancement = -value - (rollData.learnedBaseValue ?? 0);
          await item.update({ 'system.advancement': advancement });
        } else {
          await item.update({ 'system.advancement': value });
        }
      }
    }
  }

  static onModifyItem(event, target) {
    event.preventDefault();
    // Viewers get the item sheet in read-only mode.
    const item = this.getItemFromElement(target);
    if (item) {
      item.sheet.render(true);
    }
  }

  static async onDeleteItem(event, target) {
    event.preventDefault();
    if (!this.isEditable) return;
    const item = this.getItemFromElement(target);
    if (item) {
      await item.delete();
    }
  }

  static async onAddEffect(event) {
    event.preventDefault();
    if (!this.isEditable) return;
    await OQActiveEffect.createOn(this.actor);
  }

  static onToggleEffectRulesText(event, target) {
    event.preventDefault();
    const effect = effectFromElement(this, target);
    if (!effect) return;
    const key = effectKey(effect);
    if (this.#expandedEffects.has(key)) this.#expandedEffects.delete(key);
    else this.#expandedEffects.add(key);
    return this.render();
  }

  static async onItemTestRoll(event, target) {
    event.preventDefault();
    if (!this.actor.isOwner) return;
    const item = this.getItemFromElement(target);
    if (item) {
      await item.rollItemTest(event.shiftKey);
    }
  }

  static async onRegainSpell(event, target) {
    event.preventDefault();
    if (!this.isEditable) return;
    const item = this.getItemFromElement(target);
    if (item) {
      await item.regainDivineSpell();
    }
  }

  static async onRegainAllSpells(event, target) {
    event.preventDefault();
    if (!this.isEditable) return;
    const { spellType, customTypeName } = target.dataset;
    await OQSpell.regainAllDivineSpells(this.actor, spellType, customTypeName);
  }

  static async onDamageRoll(event, target) {
    event.preventDefault();
    if (!this.actor.isOwner) return;
    const item = this.getItemFromElement(target);
    if (item) {
      await item.rollItemDamage(!event.shiftKey);
    }
  }

  static async onItemToChat(event, target) {
    event.preventDefault();
    if (!this.actor.isOwner) return;
    const item = this.getItemFromElement(target);
    if (item) {
      await item.sendItemToChat();
    }
  }

  static async onUpdateResource(event, target) {
    event.preventDefault();
    if (!this.isEditable) return;

    // +1 restores ordinary points only; -1 is damage or spending and takes temporary points first.
    const routes = this.actor.resourceRoutes(target.dataset.resourceId);
    return event.button === 2 ? routes.spend(1) : routes.restore(1);
  }

  getInitiativeOptions() {
    return getInitiativeOptions(this.actor);
  }

  prepareGroupedItems() {
    const allItems = _.sortBy([...this.actor.items], (item) => item.name);
    const groupedItems = _.groupBy(allItems, (item) => item.type);
    const skills = groupedItems.skill ?? [];
    const abilities = groupedItems.specialAbility ?? [];
    const groupedSkills = _.groupBy(skills, (skill) => skill.system.type);
    const groupedAbilities = _.groupBy(abilities, (ability) => ability.system.type);

    const otherSkills = _.filter(skills, (skill) => _.includes(OQBaseActor.otherSkillsTypes, skill.system.type));

    const generalAbilities = groupedAbilities.general ?? [];
    const skillsAndAbilities = _.concat(otherSkills, generalAbilities);

    const magicSkills = groupedSkills.magic ?? [];
    const magicAbilities = groupedAbilities.magic ?? [];
    // Custom type spells are listed in their own groups, after the other spells.
    const [customSpells, spells] = _.partition(
      groupedItems.spell ?? [],
      (spell) => spell.system.type === CONFIG.OQ.ItemConfig.spellsTypes.custom,
    );
    const magic = _.concat(magicSkills, magicAbilities, spells);

    const resistances = groupedSkills.resistance ?? [];
    const combatAbilities = groupedAbilities.combat ?? [];
    const weapons = groupedItems.weapon ?? [];
    const armours = groupedItems.armour ?? [];

    const equipment = groupedItems.equipment ?? [];
    const equipmentByType = _.fromPairs(
      _.sortBy(_.toPairs(_.groupBy(equipment, (eq) => eq.system.type)), ([key]) => key),
    );
    const weaponsBySkills = this.getWeaponBySkills(weapons, groupedSkills.combat);

    return {
      abilities,
      armours,
      combatAbilities,
      customSpellGroups: customSpellGroups(customSpells),
      equipment,
      groupedSkills,
      magic,
      magicAbilities,
      resistances,
      skillsAndAbilities,
      weapons,
      weaponsBySkills,
      equipmentByType,
    };
  }

  getWeaponBySkills(weapons, combatSkills) {
    const combatSkillsRefs = (combatSkills ?? []).map((skill) => skill.system.slug);
    const groupedWeapons = _.groupBy(weapons, (weapon) => weapon.system.correspondingSkill.skillReference);
    const buildEntity = (reference) => ({
      skill: this.actor.system.skillsBySlug[reference],
      weapons: groupedWeapons[reference] ?? [],
    });

    return _.map(_.sortedUniq(_.sortBy(_.concat(combatSkillsRefs ?? [], _.keys(groupedWeapons)))), buildEntity).filter(
      (entity) => !!entity.skill,
    );
  }
}
