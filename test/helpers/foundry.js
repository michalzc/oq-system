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

/**
 * Stands in for Foundry's `Item`. The item document classes are evaluated once per mocha run and keep the `Item` global
 * of that moment as their base, so every test file importing them sets this same class.
 */
export class FakeItem {
  get actor() {
    return this.parent;
  }

  async _preCreate() {}
}
