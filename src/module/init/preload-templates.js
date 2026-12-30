import _ from 'lodash-es';

export async function preloadTemplates() {
  const templatePaths = [
    'systems/oq/templates/actor/parts/notes.hbs',
    'systems/oq/templates/actor/parts/skills.hbs',
    'systems/oq/templates/actor/parts/combat.hbs',
    'systems/oq/templates/actor/parts/attributes.hbs',
    'systems/oq/templates/actor/parts/skill.hbs',
    'systems/oq/templates/actor/parts/skill-value.hbs',
    'systems/oq/templates/actor/parts/weapon.hbs',
    'systems/oq/templates/actor/parts/armour.hbs',
    'systems/oq/templates/actor/parts/equipment-list.hbs',
    'systems/oq/templates/actor/parts/equipment.hbs',
    'systems/oq/templates/actor/parts/spell.hbs',
    'systems/oq/templates/actor/parts/magic.hbs',
    'systems/oq/templates/actor/parts/ability.hbs',
    'systems/oq/templates/actor/parts/initiative.hbs',
    'systems/oq/templates/actor/parts/condition-tooltip.hbs',
    'systems/oq/templates/actor/parts/effects.hbs',
    'systems/oq/templates/actor/parts/effect-row.hbs',
    'systems/oq/templates/actor/parts/effect-contributions-tooltip.hbs',
    'systems/oq/templates/actor/parts/effect-value.hbs',
    'systems/oq/templates/actor/parts/effect-marker.hbs',
    'systems/oq/templates/actor/parts/resource-maximum.hbs',
    'systems/oq/templates/actor/parts/temporary-points.hbs',
    'systems/oq/templates/chat/parts/skill-ability-roll.hbs',
    'systems/oq/templates/chat/parts/damage-roll.hbs',
    'systems/oq/templates/chat/parts/weapon-roll.hbs',
    'systems/oq/templates/chat/parts/spell-cast.hbs',
    'systems/oq/templates/chat/parts/magic-modifier.hbs',
    'systems/oq/templates/chat/parts/selected-choices.hbs',
    'systems/oq/templates/chat/parts/reminder-entries.hbs',
    'systems/oq/templates/chat/parts/reminders.hbs',
    'systems/oq/templates/applications/parts/test-choices.hbs',
    'systems/oq/templates/applications/parts/condition-source.hbs',
    'systems/oq/templates/item/parts/traits.hbs',
    'systems/oq/templates/item/parts/effects.hbs',
    'systems/oq/templates/applications/combat-tracker/effect-tooltip.hbs',
    'systems/oq/templates/applications/rules-config-dialog.hbs',
    'systems/oq/templates/applications/apply-effect-dialog.hbs',
  ];

  return foundry.applications.handlebars.loadTemplates(
    _.concat(templatePaths, _.values(CONFIG.OQ.ItemConfig.itemSheetPartials)),
  );
}
