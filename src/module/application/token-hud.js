import { ConditionPalette } from '../consts/conditions-config.js';
import { hudClickAction, hudState } from '../utils/condition-sources.js';
import { ConditionSourcesDialog } from './condition-sources-dialog.js';

const isPaletteCondition = (statusId) => ConditionPalette.some(({ id }) => id === statusId);

/**
 * The token HUD with source-aware conditions: a condition is active while anything supplies it, one supplied by more
 * than its standalone marker has a badge with the number of its sources, and a click on it opens them instead of
 * deleting anything. Statuses other modules add to the list keep core's behaviour.
 *
 * Core renders the HUD again after every change of the token's actor, its effects and its items
 * (`TokenDocument#_onRelatedUpdate`), so the states need no refresh of their own.
 */
export class OQTokenHUD extends foundry.applications.hud.TokenHUD {
  static DEFAULT_OPTIONS = {
    actions: {
      effect: { handler: OQTokenHUD.onClickCondition, buttons: [0, 2] },
    },
  };

  /** @override */
  _getStatusEffectChoices() {
    const choices = super._getStatusEffectChoices();
    const records = this.actor?.conditionRecords ?? [];
    for (const choice of Object.values(choices)) {
      if (!isPaletteCondition(choice.id)) continue;
      const { state, count } = hudState(ConditionPalette, records, choice.id);
      const marker = this.actor?.effects.get(choice._id);
      choice.isActive = state !== 'off';
      choice.isOverlay = Boolean(marker?.active && marker.getFlag('core', 'overlay'));
      choice.sourceCount = state === 'sourceBacked' ? count : 0;
      choice.cssClass = [choice.isActive && 'active', choice.isOverlay && 'overlay'].filter(Boolean).join(' ');
    }
    return choices;
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    for (const icon of this.element.querySelectorAll('.effect-control[data-status-id]')) {
      this.#showCondition(icon, context.statusEffects[icon.dataset.statusId]?.sourceCount);
    }
  }

  /** Gives a condition's icon its label and rules summary as tooltip, and its badge while effects supply it. */
  #showCondition(icon, sourceCount) {
    const condition = CONFIG.statusEffects[icon.dataset.statusId];
    if (!condition?.description) return;
    const line = (tag, text) => {
      const element = document.createElement(tag);
      element.textContent = text;
      return element;
    };
    const tooltip = [
      line('strong', game.i18n.localize(condition.name)),
      line('p', game.i18n.localize(condition.description)),
    ];
    if (sourceCount) {
      tooltip.push(line('p', game.i18n.format('OQ.Conditions.HudSources', { count: sourceCount })));
      const badged = document.createElement('span');
      badged.className = 'oq-source-backed';
      icon.replaceWith(badged);
      const badge = line('span', sourceCount);
      badge.className = 'source-count';
      badged.append(icon, badge);
    }
    icon.dataset.tooltipHtml = tooltip.map((element) => element.outerHTML).join('');
  }

  /**
   * @this {OQTokenHUD}
   * @param {PointerEvent} event a right click adds the standalone marker as an overlay
   * @param {HTMLElement} target
   */
  static async onClickCondition(event, target) {
    const { statusId } = target.dataset;
    if (!this.actor || !isPaletteCondition(statusId)) {
      return foundry.applications.hud.TokenHUD.DEFAULT_OPTIONS.actions.effect.handler.call(this, event, target);
    }
    const action = hudClickAction(ConditionPalette, this.actor.conditionRecords, statusId);
    if (action === 'openSources') return ConditionSourcesDialog.open(this.actor, { statusId });
    await this.actor.toggleStatusEffect(statusId, { active: action === 'create', overlay: event.button === 2 });
  }
}
