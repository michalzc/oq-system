const ICON_PATH = 'systems/oq/assets/icons/themed/conditions';

/**
 * The condition palette: the OpenQuest conditions that replace the core status list, in the order the token HUD shows
 * them. Entries have the shape of core's `CONFIG.statusEffects`. `description` is the localization key of the rules
 * summary. `_id` is the fixed ID of the condition's standalone marker: core's status toggle creates and removes only
 * the effect with that ID, never another effect carrying the same status. Worlds store both IDs, so never change them.
 *
 * `id`s match core's where the condition is the same, so effects stored before v0.9 keep their meaning.
 */
export const ConditionPalette = Object.freeze(
  [
    { id: 'dead', _id: 'oqConditionDead0', icon: 'death-skull' },
    { id: 'unconscious', _id: 'oqConditionUncon', icon: 'coma' },
    { id: 'sleep', _id: 'oqConditionSleep', icon: 'night-sleep' },
    { id: 'prone', _id: 'oqConditionProne', icon: 'half-body-crawling' },
    { id: 'surprised', _id: 'oqConditionSurpr', icon: 'surprised' },
    { id: 'fatigued', _id: 'oqConditionFatig', icon: 'tired-eye' },
    { id: 'heavilyFatigued', _id: 'oqConditionHvFat', icon: 'oppression' },
    { id: 'blind', _id: 'oqConditionBlind', icon: 'blindfold' },
    { id: 'deaf', _id: 'oqConditionDeaf0', icon: 'hearing-disabled' },
    { id: 'paralysis', _id: 'oqConditionParal', icon: 'frozen-body' },
    { id: 'held', _id: 'oqConditionHeld0', icon: 'grab' },
    { id: 'entangled', _id: 'oqConditionEntan', icon: 'spider-web' },
    { id: 'stuck', _id: 'oqConditionStuck', icon: 'sticky-boot' },
    { id: 'burning', _id: 'oqConditionBurn0', icon: 'flame' },
    { id: 'poison', _id: 'oqConditionPoisn', icon: 'poison-bottle' },
    { id: 'disease', _id: 'oqConditionDisea', icon: 'plague-doctor-profile' },
    { id: 'invisible', _id: 'oqConditionInvis', icon: 'invisible' },
  ].map(({ id, _id, icon }, order) =>
    Object.freeze({
      id,
      _id,
      order,
      name: `OQ.Conditions.${id}.Label`,
      description: `OQ.Conditions.${id}.Summary`,
      img: `${ICON_PATH}/${icon}.svg`,
    }),
  ),
);
