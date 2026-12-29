import { endedReceiptTime } from '../utils/applied-effects.js';
import { effectListEntry } from '../utils/effect-editing.js';
import {
  effectTargets,
  eligibleStates,
  isOpenQuestChange,
  isPassive,
  passiveInactiveReason,
  roleTransfer,
} from '../utils/effect-vocabulary.js';
import { skillIdentity } from '../utils/utils.js';

/**
 * The actor whose own effects a parent holds: the parent itself or, for an unlinked token, the synthetic actor of the
 * ActorDelta that core works on. Undefined for an item.
 * @param {Document} [parent]
 * @returns {OQBaseActor|undefined}
 */
function owningActor(parent) {
  const actor = parent?.documentName === 'ActorDelta' ? parent.syntheticActor : parent;
  return actor?.documentName === 'Actor' ? actor : undefined;
}

export class OQActiveEffect extends foundry.documents.ActiveEffect {
  /** Core uses it as the initial `img` of new effects; icons come only from the themed set. */
  static DEFAULT_ICON = 'systems/oq/assets/icons/themed/flint-spark.svg';

  /**
   * Creates an empty effect on an actor or an item and opens it in the effect editor.
   * @param {Actor|Item} parent
   * @param {object} [data] more data of the new effect, such as an item effect's `system.role`
   * @returns {Promise<OQActiveEffect|undefined>}
   */
  static async createOn(parent, data = {}) {
    const [effect] = await parent.createEmbeddedDocuments('ActiveEffect', [
      { name: game.i18n.localize('OQ.Effects.NewEffect'), ...data },
    ]);
    effect?.sheet.render(true);
    return effect;
  }

  /** Core localizes only the name of a status effect; a standalone marker's rules text is a localization key too. */
  static async _fromStatusEffect(statusId, effectData, options) {
    if (effectData.description) effectData.description = `<p>${game.i18n.localize(effectData.description)}</p>`;
    return super._fromStatusEffect(statusId, effectData, options);
  }

  /**
   * An effect with a role transfers as its role requires, whatever its data says. A new passive on an item stores the
   * default eligible states of the item's type. A passive copied onto an actor becomes an ordinary effect of the actor,
   * since no item state could turn it off.
   */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    if (this.parent && !this.item && isPassive(this._source)) {
      const { ForcedDeletion } = foundry.data.operators;
      this.updateSource({ system: { role: new ForcedDeletion(), eligibleStates: new ForcedDeletion() } });
    }
    const transfer = roleTransfer(this._source);
    if (transfer !== undefined && transfer !== this._source.transfer) this.updateSource({ transfer });
    if (!this.item || !isPassive(this._source) || this._source.system.eligibleStates) return;
    const states = eligibleStates(this._source, this.item.type);
    if (states) this.updateSource({ system: { eligibleStates: states } });
  }

  /** An update never gives an effect with a role another `transfer` than its role requires. */
  async _preUpdate(changes, options, user) {
    if ((await super._preUpdate(changes, options, user)) === false) return false;
    const transfer = roleTransfer({ system: { role: changes.system?.role ?? this._source.system.role } });
    if (transfer !== undefined && (changes.transfer ?? this._source.transfer) !== transfer) changes.transfer = transfer;
  }

  /**
   * Deleting an applied effect marks its application receipt ended, so its card shows that the application ended.
   * Only the deleting user's client writes it, on a world actor or an unlinked token's actor.
   */
  _onDelete(options, userId) {
    super._onDelete(options, userId);
    const actor = owningActor(this.parent);
    if (userId !== game.user.id || !this.system.applied || !actor) return;
    // The whole actor is being deleted: there is nothing to mark.
    if (!actor.isToken && !game.actors.has(actor.id)) return;
    const endedTime = endedReceiptTime(actor.system.applicationReceipts ?? {}, this.id, game.time.worldTime);
    if (endedTime !== undefined) actor.update({ [`system.applicationReceipts.${this.id}.endedTime`]: endedTime });
  }

  /** @override */
  static async _onCreateOperation(documents, operation, user) {
    await super._onCreateOperation(documents, operation, user);
    await OQActiveEffect.#followMaximums(operation, user);
  }

  /** @override */
  static async _onUpdateOperation(documents, operation, user) {
    await super._onUpdateOperation(documents, operation, user);
    await OQActiveEffect.#followMaximums(operation, user);
  }

  /** @override */
  static async _onDeleteOperation(documents, operation, user) {
    await super._onDeleteOperation(documents, operation, user);
    await OQActiveEffect.#followMaximums(operation, user);
  }

  /**
   * After an operation on an actor's own effects, the client that made it moves current HP and MP with their maximums.
   * Core awaits the operation callbacks, so whoever awaits the operation finds the points already moved.
   */
  static async #followMaximums({ parent }, user) {
    if (!user?.isSelf) return;
    const actor = owningActor(parent);
    if (actor) await actor.followMaximums();
  }

  /**
   * OpenQuest changes are applied only by the actor's own preparation (`utils/effect-calculations.js`), so core
   * key-path application skips them. Other changes keep core behaviour. Statuses and `token.` changes are collected by
   * `Actor#applyActiveEffects` around this check, so they are unaffected.
   */
  shouldApplyChange(change, options) {
    return !isOpenQuestChange(change) && super.shouldApplyChange(change, options);
  }

  /**
   * A passive is also suppressed while its item is in no eligible state. The item's stored state is read, as the actor
   * collects passives before its items are prepared.
   * @override
   */
  get isSuppressed() {
    if (super.isSuppressed) return true;
    return Boolean(this.item) && passiveInactiveReason(this, this.item._source) === 'ineligible';
  }

  /** The change targets this effect may name, by its role or its parent. See `effectTargets`. */
  get targets() {
    return effectTargets(this._source, this.parent?.documentName);
  }

  /**
   * What the effects list and the editor show, read from the stored data. On an actor, and on a passive of its item,
   * named skill selectors are resolved against its skills. See `effectListEntry`.
   */
  get listEntry() {
    return effectListEntry(this._source, this.targets, { skills: this.ownerSkills, item: this.item?._source });
  }

  /**
   * For a passive that its item's state alone keeps from working, a sentence naming the states in which it works.
   * @returns {string|undefined}
   */
  get ineligibleHint() {
    if (!this.item || passiveInactiveReason(this._source, this.item._source) !== 'ineligible') return undefined;
    const states = eligibleStates(this._source, this.item.type);
    if (!states.length) return game.i18n.localize('OQ.Effects.NoEligibleStatesHint');
    const labels = states.map((state) => game.i18n.localize(`OQ.Labels.ItemStates.${state}`));
    return game.i18n.format('OQ.Effects.IneligibleHint', {
      states: game.i18n.getListFormatter({ type: 'disjunction' }).format(labels),
    });
  }

  /**
   * This effect as plain data for `utils/condition-sources.js`.
   * @returns {import('../utils/condition-sources.js').EffectRecord}
   */
  get conditionRecord() {
    const { id, name, img, showIcon, isTemporary, active, parent } = this;
    // Core's `active` leaves out expired effects too: `isSuppressed` includes expiry.
    // Expired before disabled, as on application receipts.
    const reason = this.duration.expired ? 'expired' : this.disabled ? 'disabled' : 'suppressed';
    return {
      id,
      name,
      img,
      sourceName: this.system.sourceName,
      statuses: [...this.statuses],
      hasChanges: this.listEntry.changes.length > 0,
      showIcon,
      isTemporary,
      active,
      inactiveReason: active ? undefined : reason,
      owner: parent?.documentName === 'Item' ? { kind: 'item', id: parent.id, name: parent.name } : { kind: 'actor' },
    };
  }

  /**
   * The skills of the actor this effect changes, by name, which named and standard skill selectors may resolve against:
   * the actor holding it or, for a passive, owning its item. Undefined on other item effects.
   * @returns {Array<{id: string, name: string, slug: string}>|undefined}
   */
  get ownerSkills() {
    const actor = isPassive(this) ? this.actor : owningActor(this.parent);
    return actor?.items
      .filter((item) => item.type === 'skill')
      .map(skillIdentity)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}
