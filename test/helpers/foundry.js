/**
 * Runs with a Foundry-shaped non-strict `String.prototype.slugify`, restoring the environment afterwards. Foundry's
 * slugify translates mapped characters, lowercases, trims and collapses whitespace and replacement hyphens; the names
 * tested here need only the lowercase and hyphen parts.
 * @param {() => *} run
 */
export function withFoundrySlugify(run) {
  const previous = Object.getOwnPropertyDescriptor(String.prototype, 'slugify');
  Object.defineProperty(String.prototype, 'slugify', {
    configurable: true,
    writable: true,
    value: function slugify() {
      return this.trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '-');
    },
  });
  try {
    return run();
  } finally {
    if (previous) Object.defineProperty(String.prototype, 'slugify', previous);
    else delete String.prototype.slugify;
  }
}

/** The document callbacks of an operation, which core's own versions of these classes leave empty. */
class OperationCallbacks {
  static async _onCreateOperation() {}
  static async _onUpdateOperation() {}
  static async _onDeleteOperation() {}
}

/**
 * Stands in for Foundry's `Item`. The item document classes are evaluated once per mocha run and keep the `Item` global
 * of that moment as their base, so every test file importing them sets this same class.
 */
export class FakeItem extends OperationCallbacks {
  documentName = 'Item';

  get actor() {
    return this.parent;
  }

  async _preCreate() {}

  reset() {}
}

/**
 * Stands in for Foundry's `Actor`, for the same reason as `FakeItem`. Like core's, it prepares itself again after an
 * operation on the effects of one of its items, whose reset does not reach the actor
 * (`client/documents/actor.mjs`, `_on…DescendantDocuments`).
 */
export class FakeActor {
  documentName = 'Actor';

  prepareBaseData() {}

  _preCreateDescendantDocuments() {}
  _preUpdateDescendantDocuments() {}
  _preDeleteDescendantDocuments() {}

  _onCreateDescendantDocuments(parent) {
    if (parent !== this) this.reset();
  }
  _onUpdateDescendantDocuments(parent) {
    if (parent !== this) this.reset();
  }
  _onDeleteDescendantDocuments(parent) {
    if (parent !== this) this.reset();
  }
}

/** Stands in for Foundry's `ActiveEffect`, for the same reason as `FakeItem`. It never expires. */
export class FakeActiveEffect extends OperationCallbacks {
  documentName = 'ActiveEffect';

  get item() {
    return this.parent.documentName === 'Item' ? this.parent : null;
  }

  get isSuppressed() {
    return false;
  }

  get active() {
    return !this.disabled && !this.isSuppressed;
  }
}

/** What the module of the actor dialogs, which the actor documents import, reads of `foundry.applications` to load. */
export const fakeApplications = {
  api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (Base) => class extends Base {} },
};
