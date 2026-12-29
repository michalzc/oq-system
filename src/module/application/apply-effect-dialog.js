import {
  appliedEffectData,
  appliedEffectId,
  applicationPlan,
  decideApplication,
  DUPLICATE_CHOICES,
  revalidateApplication,
  applicationReceipts,
  proposedTiming,
  recipientChoices,
  selectedTemplates,
  templateChoices,
  validateSnapshot,
} from '../utils/applied-effects.js';
import { ConditionPalette } from '../consts/conditions-config.js';
import {
  applyConfirmation,
  confirmationAllowed,
  PENDING_APPLICATION_FLAG,
  recoverPendingApplication,
} from '../utils/apply-transaction.js';
import { effectMarkers } from '../utils/condition-sources.js';
import { formatContribution } from '../utils/effect-value-kinds.js';
import { EFFECT_TARGETS } from '../utils/effect-vocabulary.js';

/**
 * The review dialog of Apply effect: a thin caller of `utils/applied-effects.js` and `utils/apply-transaction.js`. It
 * shows what a card's cast snapshot gives a recipient, offers the user's targeted tokens and Self, and on confirmation
 * creates the applied effects on the chosen recipient. It reads only the snapshot, never the cast item, and never
 * rolls or spends anything.
 *
 * One open dialog is one confirmation, with one application id: a double submission, or a retry of a recipient it
 * already wrote, derives the same effect ids and so cannot create a second effect. A recipient with an earlier
 * application from the card is kept as it is unless its "new application" is ticked.
 */
export class ApplyEffectDialog extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2,
) {
  static DEFAULT_OPTIONS = {
    // Keep the parchment palette until the dialogs support both colour schemes.
    classes: ['oq', 'oq-dialog', 'apply-effect', 'themed', 'theme-light'],
    tag: 'form',
    position: { width: 480 },
    window: { title: 'OQ.Apply.Title' },
    // Closed by the handler: a refused or failed confirmation keeps the dialog, and its application id, for a retry.
    form: { handler: ApplyEffectDialog.#onConfirm, closeOnSubmit: false },
  };

  static PARTS = {
    // The part itself scrolls; a re-render keeps its position.
    form: { template: 'systems/oq/templates/applications/apply-effect-dialog.hbs', scrollable: [''] },
    footer: { template: 'templates/generic/form-footer.hbs' },
  };

  /**
   * Opens the dialog of a card, or brings an open one to the front.
   * @param {ChatMessage} message
   */
  static async open(message) {
    const existing = foundry.applications.instances.get(ApplyEffectDialog.dialogId(message));
    if (existing?.rendered) {
      existing.bringToFront();
      return existing;
    }
    return new ApplyEffectDialog({ message }).render({ force: true });
  }

  static dialogId(message) {
    return `ApplyEffectDialog-${message.id}`;
  }

  /**
   * @param {object} options
   * @param {ChatMessage} options.message the card applied from
   */
  constructor({ message, ...options }) {
    super({ ...options, id: ApplyEffectDialog.dialogId(message) });
    this.message = message;
    this.snapshot = message.getFlag(CONFIG.OQ.SYSTEM_ID, CONFIG.OQ.ChatConfig.MessageFlags.castSnapshot);
    /** The recipients offered at the last render, from `recipientChoices`. */
    this.choices = [];
    /**
     * What the user has chosen so far: the recipient key, the indices of ticked templates (when alternatives exist)
     * and each recipient's repeat and existing-effect decisions, keyed by recipient key so live target changes never
     * move a decision to another recipient. Kept across a re-render after a template choice.
     */
    this.formState = { recipient: undefined, templates: [], recipients: {} };
    /** This confirmation. */
    this.applicationId = foundry.utils.randomID();
  }

  /** Whether a confirmation is being written; further submissions are ignored meanwhile. */
  #writing = false;

  get title() {
    return game.i18n.format('OQ.Apply.Title', { source: this.snapshot?.sourceName ?? '' });
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const snapshot = this.snapshot;
    const { choices, selected: selectedRecipient } = recipientChoices({
      targets: targetedCandidates(),
      self: speakerCandidate(snapshot.speaker),
      isGM: game.user.isGM,
    });
    this.choices = choices;
    const state = this.formState;
    state.recipient ??= selectedRecipient;
    const { alternatives, choices: templateOptions } = templateChoices(snapshot);
    const now = clockNow();
    const entries = await Promise.all(
      templateOptions.map(async ({ index, name, selected }) => ({
        ...(await entryContext(snapshot.templates[index], now)),
        name,
        index,
        selected: selected || state.templates.includes(index),
      })),
    );
    const recipients = await Promise.all(
      choices.map(async (choice, index) => {
        const actor = choice.permitted && recipientActor(choice);
        if (actor) await recoverActor(actor);
        choice.review = actor ? this.#plan(actor, state.templates) : null;
        const review = choice.review;
        const chosen = state.recipients[choice.key] ?? {};
        return {
          ...choice,
          index,
          checked: choice.key === state.recipient,
          repeat: Boolean(chosen.repeat),
          earlier: review?.earlier.map((receipt) => ({
            confirmed: game.time.calendar.format(receipt.confirmedTime),
            state: `OQ.Apply.States.${receipt.state}`,
          })),
          existing: await Promise.all(
            (review?.existing ?? []).map(async (effect) => {
              const decision = chosen.decisions?.[effect.id] ?? '';
              return {
                ...effect,
                state: `OQ.Apply.States.${effect.state}`,
                rulesText: await enrichRules(effect.rulesText),
                decision: effect.duplicate && Object.hasOwn(DUPLICATE_CHOICES, decision) ? decision : '',
                end: !effect.duplicate && decision === 'end',
              };
            }),
          ),
        };
      }),
    );
    const choice = this.#selectedChoice(state.recipient);
    const decision = choice?.review ? this.#decision(choice, state) : null;
    return Object.assign(context, {
      rootId: this.id,
      duplicateChoices: DUPLICATE_CHOICES,
      sourceName: snapshot.sourceName,
      casterName: this.message.alias,
      magnitude: snapshot.magnitude,
      alternatives,
      entries,
      recipients,
      buttons: [
        {
          type: 'submit',
          icon: 'fa-solid fa-wand-magic-sparkles',
          label: 'OQ.Apply.Confirm',
          disabled: this.#writing || !decision?.complete,
        },
      ],
    });
  }

  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    const form = this.element;
    this.formState = this.#readForm(form);
    if (event?.target?.matches?.('input[name^="template."]')) return this.render();
    const choice = this.#selectedChoice(this.formState.recipient);
    form.querySelector('button[type=submit]').disabled =
      this.#writing || !choice?.review || !this.#decision(choice, this.formState).complete;
  }

  /** Reads the form's current choices into the plain state kept across renders. */
  #readForm(form) {
    const recipient = form.querySelector('input[name=recipient]:checked')?.value;
    const templates = [...form.querySelectorAll('input[name^="template."]')]
      .filter((input) => input.checked)
      .map((input) => Number(input.name.slice('template.'.length)));
    const recipients = {};
    for (const [index, choice] of this.choices.entries()) {
      const repeat = Boolean(form.elements.namedItem(`newApplication.${index}`)?.checked);
      const decisions = {};
      for (const effect of choice.review?.existing ?? []) {
        const field = form.elements.namedItem(`decision.${index}.${effect.id}`);
        if (!field) continue;
        decisions[effect.id] = effect.duplicate ? field.value : field.checked && 'end';
      }
      recipients[choice.key] = { repeat, decisions };
    }
    return { recipient, templates, recipients };
  }

  #decision(choice, state) {
    const selection = selectedTemplates(this.snapshot, state.templates);
    const chosen = state.recipients[choice.key] ?? {};
    const repeat = Boolean(chosen.repeat);
    const decisions = {};
    for (const { id, duplicate } of choice.review.existing) {
      const value = chosen.decisions?.[id];
      decisions[id] = duplicate ? value : value === 'end' && 'end';
    }
    const decision = decideApplication(choice.review, repeat, decisions);
    return { ...decision, selection, complete: selection.complete && decision.complete };
  }

  #plan(actor, selected = []) {
    const selection = selectedTemplates(this.snapshot, selected);
    return applicationPlan({
      templates: selection.complete ? selection.entries : [],
      receipts: actor.system.applicationReceipts ?? {},
      effects: actor.effects.map((effect) => ({
        ...effect.toObject(),
        duration: { expired: effect.duration?.expired },
      })),
      messageId: this.message.id,
      applicationId: this.applicationId,
      newApplication: false,
    });
  }

  #selectedChoice(key) {
    return this.choices.find((choice) => choice.key === key && choice.permitted);
  }

  /**
   * Writes the confirmation to the chosen recipient through the transactional recovery module: every write rechecks
   * the session guard, and the saved pending record is kept until the write or its rollback succeeds. Nothing is
   * written to the card.
   * @this {ApplyEffectDialog}
   */
  static async #onConfirm(event, form, formData) {
    if (this.#writing) return;
    this.#writing = true;
    let submit;
    let result;
    let applied = false;
    try {
      submit = form.querySelector('button[type=submit]');
      submit?.setAttribute('disabled', '');
      result = await this.#confirm(form, formData);
      applied = result === 'applied';
    } finally {
      this.#writing = false;
      if (!applied) submit?.removeAttribute('disabled');
    }
    if (result === 'applied' || result === 'close') return this.close();
    if (result === 'render') return this.render();
  }

  /**
   * Performs one confirmation while the writing guard is held. Returns what the handler does once the guard is
   * released: `applied` or `close` closes the dialog, `render` re-renders it; an early refusal returns nothing.
   */
  async #confirm(form, formData) {
    this.formState = this.#readForm(form);
    const choice = this.#selectedChoice(formData.object.recipient ?? this.formState.recipient);
    const actor = choice && recipientActor(choice);
    if (!choice?.review) return;
    const notify = (key, level = 'info') => ui.notifications[level](game.i18n.format(key, { recipient: choice.name }));
    if (actor) {
      const recovery = await recoverActor(actor);
      if (recovery.status !== 'none' && recovery.status !== 'cleared') {
        notify('OQ.Apply.Failed', 'error');
        return 'render';
      }
    }
    const permitted = actor && (game.user.isGM || actor.isOwner);
    const plan = this.#decision(choice, this.formState);
    if (!plan.complete) return;
    if (
      revalidateApplication(plan, permitted && this.#plan(actor, plan.selection.indices), permitted) === 'needsReview'
    ) {
      // A refreshed review clears stale repeat/replace/end decisions so a destructive choice is never kept unseen.
      this.formState = { ...this.formState, recipient: undefined, recipients: {} };
      ui.notifications.warn('OQ.Apply.NeedsReview', { localize: true });
      return 'render';
    }
    const snapshot = this.snapshot;
    if (!validateSnapshot(snapshot).valid) {
      ui.notifications.error('OQ.Apply.InvalidSnapshot', { localize: true });
      return;
    }

    if (plan.action === 'keep' || plan.action === 'alreadyApplied') {
      notify(plan.action === 'keep' ? 'OQ.Apply.Kept' : 'OQ.Apply.AlreadyApplied');
      return 'close';
    }

    const now = clockNow();
    const sourceName = game.i18n.format('OQ.Apply.SourceName', {
      source: snapshot.sourceName,
      caster: this.message.alias,
    });
    const effects = plan.selection.entries.map((entry) => ({
      _id: appliedEffectId(this.applicationId, choice.key, entry.key),
      ...appliedEffectData(snapshot, entry, {
        sourceName,
        messageId: this.message.id,
        applicationId: this.applicationId,
        start: proposedTiming(entry.duration, now).start,
      }),
    }));
    const receipts = applicationReceipts({
      applicationId: this.applicationId,
      messageId: this.message.id,
      sourceName: snapshot.sourceName,
      confirmedTime: now.worldTime,
      effects,
    });

    const outcome = await applyConfirmation({
      port: actorPort(actor),
      guard: sessionGuard(actor),
      applicationId: this.applicationId,
      messageId: this.message.id,
      effects,
      receipts,
      endIds: plan.endIds,
    });
    if (outcome.status === 'applied') {
      ui.notifications.info(
        game.i18n.format('OQ.Apply.Applied', {
          effects: effects.map(({ name }) => name).join(', '),
          recipient: choice.name,
        }),
      );
      return 'applied';
    }
    notify('OQ.Apply.Failed', 'error');
    return 'render';
  }
}

/**
 * The world time and the viewed combat's round, if it has started.
 * @returns {{worldTime: number, combat: {id: string, round: number}|null}}
 */
function clockNow() {
  const combat = game.combat?.started ? { id: game.combat.id, round: game.combat.round } : null;
  return { worldTime: game.time.worldTime, combat };
}

/**
 * A token with an actor as a recipient candidate for `recipientChoices`.
 * @param {TokenDocument} token
 */
function tokenCandidate(token) {
  return {
    tokenUuid: token.uuid,
    actorUuid: token.actor.uuid,
    linked: token.actorLink,
    name: token.name,
    owned: token.actor.isOwner,
  };
}

/** The user's targeted tokens that have an actor, as recipient candidates. */
function targetedCandidates() {
  return [...game.user.targets]
    .map((token) => token.document)
    .filter((token) => token.actor)
    .map(tokenCandidate);
}

/**
 * The cast's speaker as it is now: its token when the card recorded one that still exists, otherwise its actor. A
 * token actor's UUID names its token, so a caster whose unlinked token is gone offers no Self.
 * @param {{actorUuid: string, tokenUuid: string|null}} speaker
 * @returns {object|null}
 */
function speakerCandidate({ actorUuid, tokenUuid }) {
  const token = tokenUuid ? foundry.utils.fromUuidSync(tokenUuid) : null;
  if (token?.actor) return tokenCandidate(token);
  const actor = foundry.utils.fromUuidSync(actorUuid);
  return actor
    ? { tokenUuid: null, actorUuid: actor.uuid, linked: true, name: actor.name, owned: actor.isOwner }
    : null;
}

/**
 * The actor a recipient choice stands for: an unlinked token's own synthetic actor (`recipientKey` keyed the choice by
 * its token), otherwise the world actor.
 * @param {{key: string, tokenUuid: string|null, actorUuid: string}} choice
 * @returns {Actor|null}
 */
function recipientActor({ key, tokenUuid, actorUuid }) {
  if (tokenUuid && key === tokenUuid) return foundry.utils.fromUuidSync(tokenUuid)?.actor ?? null;
  return foundry.utils.fromUuidSync(actorUuid);
}

/** Rechecks Foundry readiness, the current user session and the current GM or owner role before every write. */
function sessionGuard(actor) {
  const expectedUserId = game.user?.id;
  return () =>
    confirmationAllowed({
      ready: game.ready,
      userId: game.user?.id,
      expectedUserId,
      isGM: Boolean(game.user?.isGM),
      isOwner: Boolean(actor.isOwner),
    });
}

/** The recipient actor's plain effect data, including `_id`, for transaction snapshots and rollback. */
function plainEffects(actor) {
  return actor.effects.map((effect) => {
    const data = typeof effect.toObject === 'function' ? effect.toObject() : effect;
    return { ...data, _id: effect.id ?? data._id };
  });
}

/** The recipient's document operations used by the confirmation transaction. */
function actorPort(actor) {
  return {
    pending: () => actor.getFlag(CONFIG.OQ.SYSTEM_ID, PENDING_APPLICATION_FLAG) ?? undefined,
    effects: () => plainEffects(actor),
    receipts: () => actor.system.applicationReceipts ?? {},
    async writePending(record) {
      await actor.setFlag(CONFIG.OQ.SYSTEM_ID, PENDING_APPLICATION_FLAG, record);
    },
    async clearPending() {
      await actor.unsetFlag(CONFIG.OQ.SYSTEM_ID, PENDING_APPLICATION_FLAG);
    },
    async createEffects(effects) {
      await actor.createEmbeddedDocuments('ActiveEffect', effects, { keepId: true });
    },
    async deleteEffects(ids) {
      await actor.deleteEmbeddedDocuments('ActiveEffect', ids);
    },
    async updateReceipts(changes) {
      const patch = Object.fromEntries(
        Object.entries(changes).map(([id, value]) => [
          id,
          value === null ? new foundry.data.operators.ForcedDeletion() : value,
        ]),
      );
      await actor.update({ system: { applicationReceipts: patch } });
    },
  };
}

async function recoverActor(actor) {
  const port = actorPort(actor);
  if (!port.pending()) return { status: 'none' };
  return recoverPendingApplication({ port, guard: sessionGuard(actor) });
}

function enrichRules(text) {
  return foundry.applications.ux.TextEditor.implementation.enrichHTML(text ?? '');
}

/** One snapshot entry as the dialog shows it. */
async function entryContext(entry, now) {
  const timing = proposedTiming(entry.duration, now);
  return {
    img: entry.img,
    markers: effectMarkers(ConditionPalette, { statuses: entry.statuses ?? [], img: entry.img }),
    changes: entry.changes.map((change) => ({
      target: game.i18n.localize(EFFECT_TARGETS[change.target]?.label ?? change.target),
      amount: formatContribution(change),
      minimum: change.minimum,
      hasMinimum: change.minimum !== undefined,
      conditional: change.conditional ?? false,
      condition: change.condition,
    })),
    rulesText: await enrichRules(entry.rulesText),
    duration: durationLabel(entry.duration),
    start: game.time.calendar.format(timing.start.worldTime),
    deadline: deadlineLabel(timing),
    outsideCombat: timing.outsideCombat ?? false,
  };
}

function durationLabel({ clock, unit, amount }) {
  if (clock === 'rounds') return game.i18n.format('OQ.Apply.DurationRounds', { amount });
  if (clock === 'worldTime') {
    return game.i18n.format('OQ.Apply.DurationTime', {
      amount,
      unit: game.i18n.localize(`OQ.Effects.TimeUnits.${unit}`),
    });
  }
  return game.i18n.localize('OQ.Effects.Clocks.none');
}

function deadlineLabel({ deadline }) {
  if (!deadline) return game.i18n.localize('OQ.Apply.NoDeadline');
  if (deadline.round !== undefined) return game.i18n.format('OQ.Apply.DeadlineRound', { round: deadline.round });
  return game.time.calendar.format(deadline.worldTime);
}
