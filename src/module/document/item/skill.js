import { OQBaseItem } from './base-item.js';
import { makeSlug, minMaxValue, skillIdentity } from '../../utils/utils.js';
import { skillTestContributions, skillValues } from '../../utils/effect-contributions.js';

export class OQSkill extends OQBaseItem {
  prepareDerivedData() {
    // Set before roll values are calculated, so effects matching a standard skill by slug see it.
    this.system.slug = makeSlug(this.name);
    super.prepareDerivedData();
    this.system.typeName = this.getTypeLabel();
  }

  getTypeLabel() {
    const group = this.system.type;
    if (group === 'custom') {
      return this.system.customTypeName;
    } else {
      return `OQ.SkillTypes.${group}`;
    }
  }

  evalRollSafe(formula, rollData) {
    // A new skill has no formula yet, and Foundry cannot evaluate an empty roll.
    if (!formula?.trim()) return 0;
    try {
      return new Roll(formula, rollData).evaluateSync().total;
    } catch (e) {
      console.error(e);
      return 0;
    }
  }

  /** @override */
  get testedSkill() {
    const { id, slug } = skillIdentity(this);
    return { id, slug, group: this.system.type, formula: this.system.formula };
  }

  /**
   * The effective value, from effective characteristics, and the learned value, from unmodified ones; see
   * `skillValues`. `magicModifier` is what the actor's effects add to tests of this skill, and to weapon and casting
   * tests that use it, and `skillMultiplier`, when effects multiply them, the factor applied to the effective value for
   * those tests; see `skillTestModifier` and `skillTestMultiplier`. Neither changes the skill's values or Master
   * eligibility, nor combat order.
   */
  calculateRollValues() {
    if (this.parent) {
      const { formula, advancement, mod } = this.system;
      const finalMod = mod ?? 0;
      const actorData = this.parent.getDataForItems();
      const values = skillValues(
        {
          base: this.evalRollSafe(formula, actorData),
          learnedBase: this.evalRollSafe(formula, this.parent.getDataForItems({ learned: true })),
          advancement,
        },
        CONFIG.OQ.Rules,
      );
      const valueWithMod = mod && minMaxValue(values.value + mod);

      return {
        ...values,
        mod: finalMod,
        valueWithMod,
        ...skillTestContributions(this.testedSkill, actorData.effectChanges),
      };
    } else {
      return {};
    }
  }

  getTestRollData() {
    const context = super.getTestRollData();

    return {
      ...context,
      rollType: 'skill',
    };
  }

  getItemDataForChat() {
    const context = super.getItemDataForChat();
    const { type, customTypeName } = this.system;
    const typeLabel = type === CONFIG.OQ.ItemConfig.skillTypes.custom ? customTypeName ?? '' : `OQ.SkillTypes.${type}`;

    return {
      ...context,
      itemSubtypeLabel: typeLabel,
    };
  }
}
