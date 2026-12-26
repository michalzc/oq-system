import { OQ } from './consts/consts.js';
import { log } from './utils/logger.js';
import { oqGame } from './utils/oq-game.js';
import { preloadTemplates } from './init/preload-templates.js';
import { registerCustomHookHandlers } from './init/custom-hook-handlers.js';
import { registerChatCommands } from './chat-handlers/chat-command-listener.js';
import { registerConditions } from './init/register-conditions.js';
import { registerDataModels } from './init/register-data-models.js';
import { registerDocuments } from './init/register-documents.js';
import { registerHelpers } from './init/handlebar-helpers.js';
import { registerIconFilters } from './init/icon-filters.js';
import { applyCoreSettingDefaults, readRules, registerSettings } from './init/register-settings.js';
import { buildMoneyService } from './utils/money.js';
import { applyPendingMigrations, migrateWorld } from './migration/migration-runner.js';
import '../styles/oq.less';

async function init() {
  log('Initializing OQ');
  CONFIG.OQ = OQ;
  game.oq = oqGame;

  registerDataModels();
  registerDocuments();
  registerConditions();

  registerHelpers();
  registerCustomHookHandlers();
  registerChatCommands();
  registerIconFilters();
  registerSettings();
  // Rule code reads this snapshot, never the setting; changing the setting requires a reload.
  CONFIG.OQ.Rules = readRules();

  await preloadTemplates();

  game.oq.moneyService = buildMoneyService();

  log('Initialized');
}

async function ready() {
  log('Ready');
  await migrateWorld();
  // The coins setting requires a reload, so checking once here covers every change to it.
  if (game.user.isGM && !game.oq.moneyService?.fields.length) ui.notifications.warn('Invalid money configuration!');
}

async function setup() {
  log('Setup');
  applyCoreSettingDefaults();
  applyPendingMigrations();
}

Hooks.once('init', init);

// Setup system
Hooks.once('setup', setup);

// When ready
Hooks.once('ready', ready);
