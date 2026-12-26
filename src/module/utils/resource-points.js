/**
 * Point arithmetic of the HP and MP resources: ordinary current points, the normal maximum and an ordered list of
 * temporary-point pools. Pure, without Foundry calls, so data models, migrations and actors share it.
 */

/** The identity of the pool that recovers points stored above the normal maximum by versions before 0.9. */
export const RECOVERED_EXCESS_POOL_ID = 'recoveredExcess';

/** Localization key of the recovered pool's label. Callers store it translated, like the labels people type. */
export const RECOVERED_EXCESS_LABEL_KEY = 'OQ.Resources.RecoveredExcess';

/**
 * The HP normal maximum, used by actor preparation and legacy conversion alike.
 * @param {number} siz SIZ value
 * @param {number} con CON value
 * @param {number} mod HP modifier
 * @returns {number}
 */
export const hpNormalMaximum = (siz, con, mod) => Math.round((siz + con) / 2) + mod;

/**
 * The MP normal maximum, used by actor preparation and legacy conversion alike.
 * @param {number} pow POW value
 * @param {number} mod MP modifier
 * @returns {number}
 */
export const mpNormalMaximum = (pow, mod) => pow + mod;

/**
 * Whether a stored resource has a pool list. One without it was stored by a version before 0.9, the legacy signal.
 * @param {object} resource stored `hp` or `mp` source
 * @returns {boolean}
 */
export const hasPoolList = (resource) => Array.isArray(resource?.pools);

/**
 * The available temporary points of a resource: the remaining amounts of its pools.
 * @param {object[]} [pools]
 * @returns {number}
 */
export const availableTemporaryPoints = (pools = []) => pools.reduce((total, pool) => total + pool.remaining, 0);

/** A characteristic's value in a stored source: base plus modifier. */
const sourceCharacteristic = (characteristic) => (characteristic?.base ?? 0) + (characteristic?.mod ?? 0);

/**
 * Converts ordinary current points of a legacy resource, which may exceed the normal maximum, into ordinary points
 * within it and a pool holding the excess.
 * @param {number} current stored ordinary current points
 * @param {number} max normal maximum, floored at zero
 * @param {string} label label of the pool holding the excess
 * @returns {{value: number, pools: object[]}}
 */
function recoverExcess(current, max, label) {
  const normalMax = Math.max(0, max);
  if (current <= normalMax) return { value: current, pools: [] };
  return {
    value: normalMax,
    pools: [{ id: RECOVERED_EXCESS_POOL_ID, label, remaining: current - normalMax }],
  };
}

/**
 * Legacy HP, stored by a version before 0.9 without a pool list (see {@link hasPoolList}, checked by callers),
 * converted to ordinary current points and pools. The normal maximum is computed from the stored characteristics and HP
 * modifier, never read from the stored maximum.
 * @param {object} [characteristics] stored characteristics, `{siz: {base, mod}, con: {base, mod}, ...}`
 * @param {{value?: number, mod?: number}} hp stored HP
 * @param {string} label label of a recovered excess pool: the translation of {@link RECOVERED_EXCESS_LABEL_KEY}
 * @returns {{value: number, pools: object[]}}
 */
export function convertLegacyHp(characteristics, hp, label) {
  const { siz, con } = characteristics ?? {};
  const max = hpNormalMaximum(sourceCharacteristic(siz), sourceCharacteristic(con), hp.mod ?? 0);
  return recoverExcess(hp.value ?? 0, max, label);
}

/**
 * Legacy MP, stored by a version before 0.9 without a pool list, converted like {@link convertLegacyHp}: the normal
 * maximum comes from the stored POW and MP modifier.
 * @param {object} [characteristics] stored characteristics, `{pow: {base, mod}, ...}`
 * @param {{value?: number, mod?: number}} mp stored MP
 * @param {string} label label of a recovered excess pool: the translation of {@link RECOVERED_EXCESS_LABEL_KEY}
 * @returns {{value: number, pools: object[]}}
 */
export function convertLegacyMp(characteristics, mp, label) {
  const max = mpNormalMaximum(sourceCharacteristic(characteristics?.pow), mp.mod ?? 0);
  return recoverExcess(mp.value ?? 0, max, label);
}

/** The legacy conversion of each resource with temporary-point pools, by its key under `system.attributes`. */
const LEGACY_CONVERSIONS = { hp: convertLegacyHp, mp: convertLegacyMp };

/** The resources with temporary-point pools, by their key under `system.attributes`. */
export const TEMPORARY_POINT_RESOURCES = Object.freeze(Object.keys(LEGACY_CONVERSIONS));

/**
 * The resource with temporary-point pools a token bar attribute shows.
 * @param {string} [attribute] a bar attribute path, e.g. `attributes.hp`
 * @returns {string|undefined} the resource key, undefined for any other attribute
 */
export function temporaryPointResourceOfBar(attribute) {
  const key = attribute?.startsWith('attributes.') ? attribute.slice('attributes.'.length) : undefined;
  return TEMPORARY_POINT_RESOURCES.includes(key) ? key : undefined;
}

/**
 * The legacy resources of a stored actor, converted (see {@link convertLegacyHp}). HP and MP are detected and
 * converted independently: either may already have its pool list. A resource without a stored current value is
 * partial data and left alone.
 * @param {object} [characteristics] stored characteristics
 * @param {object} [attributes] stored `system.attributes`
 * @param {string} label label of a recovered excess pool: the translation of {@link RECOVERED_EXCESS_LABEL_KEY}
 * @returns {Record<string, {value: number, pools: object[]}>} the converted resources by key, empty when none is legacy
 */
export function convertLegacyResources(characteristics, attributes, label) {
  const converted = {};
  for (const [key, convert] of Object.entries(LEGACY_CONVERSIONS)) {
    const resource = attributes?.[key];
    if (resource?.value === undefined || hasPoolList(resource)) continue;
    converted[key] = convert(characteristics, resource, label);
  }
  return converted;
}

/**
 * Whether a value is a valid amount of points: a nonnegative whole number, without an upper cap.
 * @param {*} amount
 * @returns {boolean}
 */
const isPointAmount = (amount) => Number.isInteger(amount) && amount >= 0;

/**
 * A typed amount of points, from a form input.
 * @param {string} [text]
 * @returns {number|null} null unless the text is a nonnegative whole number
 */
export function parsePointAmount(text) {
  const trimmed = String(text ?? '').trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

function assertPointAmount(amount) {
  if (!isPointAmount(amount)) throw new RangeError(`Invalid amount of points: ${amount}`);
}

/**
 * Grants temporary points as a new pool after every existing one, so it is spent last.
 * @param {object[]} pools
 * @param {{id: string, label: string, amount: number}} grant `id` must be new
 * @returns {object[]} the new pool list
 */
export function grantPool(pools, { id, label, amount }) {
  assertPointAmount(amount);
  if (pools.some((pool) => pool.id === id)) throw new Error(`Pool ${id} already exists`);
  return [...pools, { id, label, remaining: amount }];
}

/**
 * Corrects the remaining amount of a pool, keeping its place in the spending order. A pool at zero stays listed.
 * @param {object[]} pools
 * @param {string} id
 * @param {number} remaining
 * @returns {object[]} the new pool list
 */
export function correctPool(pools, id, remaining) {
  assertPointAmount(remaining);
  if (!pools.some((pool) => pool.id === id)) throw new Error(`Unknown pool ${id}`);
  return pools.map((pool) => (pool.id === id ? { ...pool, remaining } : pool));
}

/**
 * Removes a pool with its remaining points; the other pools keep theirs. Removing a pool already gone changes nothing.
 * @param {object[]} pools
 * @param {string} id
 * @returns {object[]} the new pool list
 */
export const removePool = (pools, id) => pools.filter((pool) => pool.id !== id);

/**
 * @typedef {object} ResourceState A resource's points: ordinary current, normal maximum and pools in spending order.
 * @property {number} value ordinary current points, within 0…maximum
 * @property {number} max normal maximum
 * @property {object[]} pools
 */

/**
 * The points that can be spent: ordinary current plus every pool's remaining points. Used for MP affordability.
 * @param {ResourceState} state
 * @returns {number}
 */
export const availablePoints = (state) => state.value + availableTemporaryPoints(state.pools);

/** Ordinary points clamped to zero and the normal maximum (itself floored at zero). */
const clampOrdinary = (value, max) => Math.min(Math.max(0, max), Math.max(0, value));

/**
 * Spends points, for damage or MP spending: temporary points first, the oldest pool emptied before the next and
 * exhausted pools skipped, then ordinary points, floored at zero.
 * @param {ResourceState} state
 * @param {number} amount a nonnegative whole number
 * @returns {{state: ResourceState, fromPools: number, fromOrdinary: number}} the points actually taken from each
 */
export function spendPoints(state, amount) {
  assertPointAmount(amount);
  let left = amount;
  const pools = state.pools.map((pool) => {
    const taken = Math.min(pool.remaining, left);
    left -= taken;
    return taken ? { ...pool, remaining: pool.remaining - taken } : pool;
  });
  const fromOrdinary = Math.min(state.value, left);
  return {
    state: { ...state, value: state.value - fromOrdinary, pools },
    fromPools: amount - left,
    fromOrdinary,
  };
}

/**
 * Restores ordinary points, for healing or MP gain, up to the normal maximum. Pools are never refilled.
 * @param {ResourceState} state
 * @param {number} amount a nonnegative whole number
 * @returns {{state: ResourceState, restored: number}} the ordinary points actually restored
 */
export function restorePoints(state, amount) {
  assertPointAmount(amount);
  const value = Math.max(state.value, clampOrdinary(state.value + amount, state.max));
  return { state: { ...state, value }, restored: value - state.value };
}

/**
 * Sets ordinary points, as typed on the sheet, clamped to zero and the normal maximum. Pools are untouched.
 * @param {ResourceState} state
 * @param {number} value a whole number
 * @returns {{state: ResourceState}}
 */
export function setOrdinaryPoints(state, value) {
  if (!Number.isInteger(value)) throw new RangeError(`Invalid amount of points: ${value}`);
  return { state: { ...state, value: clampOrdinary(value, state.max) } };
}

/**
 * Moves ordinary points with a change of the normal maximum by effects: by the same amount, floored at zero and capped
 * at the new maximum. Points lost to a floor are not remembered. Pools are untouched.
 * @param {ResourceState} state the points before the change, with the old maximum
 * @param {number} max the new normal maximum
 * @returns {{state: ResourceState}}
 */
export function adjustForMaximumChange(state, max) {
  return { state: { ...state, value: clampOrdinary(state.value + max - state.max, max), max } };
}

/**
 * A value typed into a token HUD bar input: a relative decrease spends (temporary points first), a relative increase
 * restores ordinary points, and an absolute value sets ordinary points, clamped. The same rules as damage, healing and
 * typing on the sheet.
 * @param {ResourceState} state
 * @param {number} value a whole number: the change when `isDelta`, otherwise the new ordinary value
 * @param {boolean} isDelta
 * @returns {{state: ResourceState}}
 */
export function applyBarInput(state, value, isDelta) {
  if (!Number.isInteger(value)) throw new RangeError(`Invalid amount of points: ${value}`);
  if (!isDelta) return setOrdinaryPoints(state, value);
  return { state: value < 0 ? spendPoints(state, -value).state : restorePoints(state, value).state };
}
