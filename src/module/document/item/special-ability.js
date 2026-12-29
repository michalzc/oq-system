import { OQBaseItem } from './base-item.js';
import { minMaxValue } from '../../utils/utils.js';
import { skillTestContributions } from '../../utils/effect-calculations.js';

export class OQSpecialAbility extends OQBaseItem {
  /**
   * An ability is no skill, so only its own formula identifies its test. One whose formula gives no value, such as a
   * formula with dice, has no test.
   * @override
   */
  get effectTest() {
    return Number.isFinite(this.getRollValues().value) ? { formula: this.system.formula } : undefined;
  }

  calculateDamageRollValues() {
    const finalDamageFormula = this.makeRollString(this.system.damageFormula);

    return {
      damageFormula: finalDamageFormula,
      formula: finalDamageFormula,
      finalDamageFormula,
    };
  }

  /**
   * The effective value, from effective characteristics, and the learned value, from unmodified ones, which Master
   * eligibility reads. Rolled abilities get the contributions of test changes on all skills or on a
   * characteristic their own formula references.
   */
  calculateRollValues() {
    if (this.parent && this.system.formula) {
      try {
        const actorData = this.parent.getDataForItems();
        const roll = new Roll(this.system.formula, actorData);
        if (roll.isDeterministic) {
          const value = minMaxValue(roll.evaluateSync().total);
          const learned = new Roll(this.system.formula, this.parent.getDataForItems({ learned: true }));
          const learnedValue = minMaxValue(learned.evaluateSync().total);

          return {
            value,
            learnedValue,
            ...skillTestContributions({ formula: this.system.formula }, actorData.effectChanges),
          };
        }
      } catch (e) {
        console.error(e);
      }
    }

    return {};
  }

  getTestRollData() {
    const context = super.getTestRollData();
    return {
      ...context,
      rollType: 'specialAbility',
    };
  }

  getItemDataForChat() {
    const context = super.getItemDataForChat();
    return {
      ...context,
      itemSubtypeLabel: `OQ.Labels.SpecialAbilityTypes.${this.system.type}`,
    };
  }
}
