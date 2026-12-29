import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { ConditionPalette } from '../src/module/consts/conditions-config.js';
import {
  DURATION_CLOCKS,
  TIME_UNITS,
  appliedEffectData,
  applicationPlan,
  castSnapshot,
  validateSnapshot,
} from '../src/module/utils/applied-effects.js';
import {
  activeEffectChanges,
  attributeContribution,
  effectiveCharacteristics,
  normalMaximums,
  skillTestContributions,
} from '../src/module/utils/effect-calculations.js';
import { effectListEntry } from '../src/module/utils/effect-editing.js';
import {
  ACTOR_TARGETS,
  CHARACTERISTICS,
  EFFECT_ROLES,
  EFFECT_TARGETS,
  SKILL_SELECTORS,
  SKILL_TEST_SELECTORS,
  STANDARD_SKILLS,
  isTemplate,
  selectorTypes,
} from '../src/module/utils/effect-vocabulary.js';
import { makeSlug, multipliedSkill } from '../src/module/utils/utils.js';
import { withFoundrySlugify } from './helpers/foundry.js';

// Checks that the pack sources and the Spell and Ability Coverage journal agree. The journal is generated from
// docs/packs/ by `yarn build:docs`; this test reads the generated source, which is what the system ships.
const PACKS = new URL('../src/packs/', import.meta.url);

const loadPack = (pack) =>
  readdirSync(new URL(`${pack}/`, PACKS))
    .filter((name) => name.endsWith('.yml'))
    .map((name) => yaml.load(readFileSync(new URL(`${pack}/${name}`, PACKS), 'utf8')));

const spells = loadPack('spells').filter((doc) => doc.type === 'spell');
const coverage = loadPack('documentation').find((journal) => journal.name === 'Spell and Ability Coverage');

// Spells pack folders and their coverage pages.
const SPELL_FOLDERS = {
  PmL84WZU2luOrJSw: 'Personal Magic',
  dbvkv9rUDY2YT8qS: 'Divine Magic',
  '9nSgoZ4l88FtYgms': 'Sorcery',
};
const SPELL_PAGES = Object.values(SPELL_FOLDERS);
// SRD spells the pack doesn't have yet. Their rows name them without a link until the item is added.
const SRD_SPELLS_MISSING_FROM_PACK = { 'Divine Magic': ['Earth Scream'], Sorcery: ['Venom'] };
const SYSTEM_PATH = 'systems/oq/';
const THEMED_ICONS = `${SYSTEM_PATH}assets/icons/themed/`;

// Ids of the released spell items: links, macros and owned copies refer to them, so they must never change.
const RELEASED_SPELLS = {
  rzUkvxkHaMuRixJq: '(Sense) Projection',
  FSUyJvSSGKPldst4: 'Absorption',
  Ma4gtc3Giu4qJAu3: 'Animal Whisperer',
  oxkr594sSiIhxz8u: 'Animate (Substance)',
  BSGBMMjjtThXnSdw: 'Babel',
  lVK6BXRyvyctdYMw: 'Back Eyes',
  iwKYAf5tMHlh3eaB: 'Beast Call',
  dkm3WaqZ20np7giO: 'Befuddle',
  eoV2leIgJPw2iyQK: 'Berserk',
  jEIUyZGN8LsE8V71: 'Binding Spirits',
  '0pmS2Susu2kHNEsR': 'Block Fertility',
  ozNubPa2QeVHcBe4: 'Block Sense (Sense)',
  '8j11rODY3T0YW7BA': 'Breathe Water',
  WUXAmrHElifNImVK: 'Call (Elemental)',
  '05bkzEpg5cvTlJHr': 'Call (Undead)',
  Guze8QoPo8pHfNAE: 'Call Spirit (Type)',
  vki0TblIDyvLzexW: 'Care',
  kN1GsbUG1kb4i6o2: 'Cast Back',
  '1D8E2p8uLU78BcO3': 'Clear Path',
  I4Ak2ANGvQbQ6NqQ: 'Consecrate',
  MtrN7Hi63h17yCU6: 'Coordination',
  zunOLK1W20gqEX38: 'Countermagic',
  ZOJzXJBKf49TXjrC: 'Cover Blind Side',
  NRAM5ojrX8HG1iSe: 'Create Blessed Items',
  rGSj5N0pUmsCpADO: 'Create Charms',
  UpX9ItK8A2jRV0A0: 'Create Godform (Deity)',
  lEgJonAZfQ3T4eUR: 'Create Idol',
  '0PGqW5LIHcwCrtHb': 'Create Magic Point Store',
  dYIe4pVDjD4Iy9so: 'Create Potion',
  IYC4DNTyAzPBr2ox: 'Create Scroll',
  mPyPzBjMwJFt18Xd: 'Create the Crystal Ship',
  A2H5Z7m0fHwHbE9O: 'Cushion Fall',
  zfWT49tSe3dDtjkP: 'Damage Boosting',
  qn7ln67EwnxwPJYt: 'Damage Resistance',
  KTbOwmCnqkPx0qDP: 'Darkwall',
  '41oB62JwTINNK0lR': 'Demoralise',
  qw1qjNPrcxtU5j6k: 'Detect (Type)',
  hx0NVLA3ztZSG9t2: 'Diminish (characteristic)',
  nC5HcRYq2YI5O4Ku: 'Dismiss Magic',
  DsJmssMEUeKIman3: 'Dispel Magic',
  BIGBwfiGy0G6H4TY: 'Disruption',
  GavvbZLlG1uqC0Aq: 'Divination',
  eF8YF44A5Tii0B5n: 'Divine Heal',
  pBDrbl6FxOQLdXCr: 'Dominate (Species)',
  VOPxet0yrdFGYcd9: 'Drive Out Spirit',
  CDoZFt6A4Auhu1rA: 'Dull Weapon',
  VsLsqVQWZzAAE3K1: 'Energy Projection (Type)',
  '0mhbcAktVEx4tvcJ': 'Enhance (characteristic)',
  mwsxUWy7n0yQbcYH: 'Enhance (Skill)',
  jK7gGWc2bUFrc6x8: 'Enhance Fertility',
  GV7xvej6LIirtfi4: 'Enhance Unit',
  Zh56rSMPJTw0DMDR: 'Excommunicate',
  wpXN1hHb7y3KaOGf: 'Exorcism',
  '6NoxXlRBK74V7iZO': 'Extension',
  '8OrPsVhdGKtXNG9c': 'Extinguish',
  '8Gfm6mER1EmtGt88': 'Fanaticism',
  cz1SqNZ0UbkCv086: 'Farsight',
  gzeRlysv5hgRjKET: 'Fear',
  oBSpMm16611Z84Ye: 'Find (Type)',
  QXXWPPq6r9zVf8ix: 'Firearrow',
  '6MGL5vr5eJyzrelJ': 'Fireblade',
  '7DsZL0kXlZPwQRZF': 'Fist of Gold',
  zr5mLyRPWg3CK5dw: 'Fist of Wind',
  l7uJhOIwudd1OKKq: 'Fly',
  Ajwf99HqefYE4EH7: 'Form/Set (Substance)',
  nIVMdctYj4lUc6vv: 'Frostbite',
  d9SqAdCwDo8tiX3O: 'Glow',
  HVxhfYTp8OK3Nfig: 'Glue',
  HXxuHDJlbvYVhG3t: 'Hamper',
  '2iuxEOg9k5rqfARf': 'Harden',
  BP18Xb3D1CTmsvlg: 'Haste',
  VNQBunIs7U7XwhvY: 'Heal',
  YEaEdiMtDpvGDU9H: 'Hinder (Skill)',
  T5SGHWVvsbIRpAQr: 'Holdfast',
  neD6x5aAxSJK0TM1: 'Ignite',
  oYARj64dcsEfXsDl: 'Illusion',
  i3NHltbvhBHnbKkn: 'Invisibility',
  '0GyQnxPmYhhKYdfP': 'Ironmind',
  NeA6bNptFoxI3HOc: 'Jigsaw',
  gk05aa2CD9elc0eZ: 'Leap',
  QTadCqCvts21QBPg: 'Levitating Disc',
  aEi0aLb9CQZErKb2: 'Light',
  ePuLxQCaEbpPAvZL: 'Lightning Strike',
  ehBwQ8Ste0WUgvLs: 'Lock',
  pXl21cEIqPk4aNWr: 'Madness',
  T4a0AiQ0Xc1hIUhA: 'Make Potion',
  YEDpGZAgk0HDBDZD: 'Make Scroll',
  '0U6PN7RfN37vy82Q': 'Make Spell Matrix',
  rPeODzETP0RADKM7: 'Mindblast',
  Ihjzo7f8OtIbTkEL: 'Mindlink',
  ebUWB1yhqUg19fBY: 'Mindspeech',
  Nn4TpYbm4WEWreG9: 'Miraculous Item',
  it9tKtGRVyEW7scj: 'Mirage',
  CmFKFlpiVh97mWOs: 'Mischief',
  W6LfOE2qnouv14aY: 'Mobility',
  xVKWKkfGPhkiTeHo: 'Multimissile',
  frJm16WSd9AIPXuZ: 'Mystic Vision',
  hSUXbaloqUbKjzC2: 'Mythic Journey',
  '3QoWPalsZ3pHGwai': 'Neutralise Magic',
  gbeRoZYWjkwrJmlU: 'Other World Portal (Other World)',
  lEecNAFaJ4SaFTQB: 'Palsy',
  CXBIhgsML0GalQWH: 'Personal Insight',
  WvwDHB2bmQwD4aMd: 'Pierce',
  KHy3APO0uTzRw2ey: 'Poison Antidote',
  g6dVEuxsN0egrt3O: 'Protection',
  CruUt8ITSuMD3rJU: 'Protective Sphere',
  B4ngnK4ax4P6IJFJ: 'Puppet',
  MXc0aHSQ3QhMKYVy: 'Purity (Religion/Creed)',
  ISkvUuoIXNJRrhS8: 'Push/Pull',
  WsJbrecvFpTTVJws: 'Quicksand',
  SF096BXtZL46OCiU: 'Radiant Appearance',
  XRgS94ul4XHHLRWE: 'Read Emotion',
  Jz12EtbfmaTLP74x: 'Reflection',
  pIXIOsw0SMWdYSbM: 'Remove Disease',
  ms7fxNiZVU4hRqNm: 'Repair and Replace',
  B06EbrTwKUAhjXSb: 'Resist (Element)',
  cp8ivAlWQwPKvOmS: 'Restore Energy',
  brpMOooM5ZNOtkBv: 'Resurrect',
  bh52vvlzWkhauQsG: 'Rout',
  gFDVZ3s5sFMurNUK: 'Sap Energy',
  mkwN0uOp91TtfqgZ: 'Scare',
  '4Y6au3m7arIgydU4': 'Second Sight',
  GolLLFPwvy4jvHQG: 'See Past',
  qiZf4e4diMqWnepo: 'Sense (Substance)',
  xszcrH50hk7d1KsK: 'Shapechange (Species) to (Species)',
  lj0twPzomiKt38zt: 'Shield',
  zRAyfvMbDv4twIac: 'Skin of Life',
  bh5Ja3uvvmwA9oDu: 'Slip',
  rXyoelLqE1hOMmmq: 'Slow',
  pY1D1sV4kBV50hvm: 'Smother',
  '6CKcTOlbUpjq2neF': 'Soul Sight',
  '4C94G7NBZiO28ovx': 'Speedart',
  fwZelUXJzFIbI570: 'Spell Resistance',
  wyfZN6Mp8YX96YHx: 'Spirit Block',
  mJQ9Om9YPEZbkkwa: 'Spirit Resistance',
  akhNtGzmNREsv40l: 'Spirit Shield',
  sgLb81cI2dsJmiOm: 'Stink Bomb',
  PgUTzWcFwek9oPOt: 'Strength',
  FAn7AP1r45hPJmtb: 'Summon (Other World creature)',
  '4rqfsDSILFs1UCyl': 'Sun Disc',
  qMmMlJb18wsdBDrT: 'Sunspear',
  XLCdMS05SHjLhyv5: 'Sureshot',
  vUFkB9O3d5SjlZVL: 'Talk to Animal',
  '98aCb2Pi67dGoeqr': 'Tap (characteristic)',
  T04kbM58hkmOFcbv: 'Teleport',
  r1E6HrbwbRz0cwwL: 'Thunder’s Voice',
  '2dXZTpCS4KHppGhm': 'Time Travel (Time Period)',
  l6xH28jDM3a2mX8k: 'Tongues',
  SlDgudUIdJv8Fo0n: 'Touch of Death',
  '2pKPHDklkrBPpkRG': 'Treasury',
  jRqKpVYkarizFu9B: 'Treat Wounds',
  rMuHpVgIkmWZCJBV: 'True (Weapon)',
  jrIlieYWs3qS4qGA: 'Truth Seeker',
  JcLmy8uLAvjBTfGm: 'Unlock',
  bl6L0iB5JANGwvxH: 'Vigour',
  cqpoOFizBVzf1CZU: 'Vomit',
  UZxbpl0Ii2BbrGUs: 'Walk on (Element)',
  '3SxWvERdMlFUb7mo': 'Ward Camp',
  vV0qFKzEZB7TS5CO: 'Water Breath',
  K3SLpM6iCLCCahbF: 'Wax Effigy',
  eHXXJHdIh2BD67eD: 'Weapon Enhance',
  irpNqiEPzbwLN8G1: 'Whirlwind',
};

const TREATMENTS = ['Automated', 'Assisted', 'Manual'];
// Token status markers the coverage rows may name: the condition palette, by its English labels.
const en = yaml.load(readFileSync(new URL('../src/lang/en.yaml', import.meta.url), 'utf8'));
const STATUS_MARKERS = ConditionPalette.map(({ id }) => en.OQ.Conditions[id].Label);

/**
 * The marker names in coverage text that are not in the palette. Every "marker" must follow a palette label ("the Prone
 * status marker", "the Blinded or Deafened marker") or refer back to one named before ("remove the marker", "the effect
 * and markers"); anything else is returned, so an unknown or misspelt name is never skipped.
 */
function unknownMarkers(text) {
  const endsWithLabel = (words) => STATUS_MARKERS.find((label) => new RegExp(`\\b${label}$`).test(words));
  const unknown = [];
  for (const match of text.matchAll(/ (?:status )?markers?\b/g)) {
    let words = text.slice(0, match.index);
    if (/\b(?:the|and|or)$/.test(words)) continue;
    // Walk back through a list: "Prone, Blinded or Deafened".
    for (let listed = true; listed; ) {
      const label = endsWithLabel(words);
      if (!label) {
        unknown.push(words.split(' ').slice(-3).join(' '));
        break;
      }
      const rest = words.slice(0, -label.length);
      words = rest.replace(/(?:,| or| and) $/, '');
      listed = words !== rest;
    }
  }
  return unknown;
}
const SPELL_LINK = /@UUID\[Compendium\.oq\.oq-system-spells\.Item\.([a-zA-Z0-9]{16})\]/;

const bestiary = loadPack('bestiary').find((journal) => journal.name === 'Bestiary');
const BESTIARY_PAGE_LINK =
  /@UUID\[Compendium\.oq\.oq-system-bestiary-journal\.JournalEntry\.([a-zA-Z0-9]{16})\.JournalEntryPage\.([a-zA-Z0-9]{16})\]/;
// Creatures from the SRD Animal List have no Bestiary page: their rows cite the SRD section instead.
const ANIMAL_LIST_CREATURES = ['Giant Spider', 'Viper'];
// Creature rule families from the SRD bestiary (inventory B001–B088), counted per Bestiary page or Animal List
// creature. Nymphs (Dryad, Hag, Naiad, Oread) and Spirits share one page each.
const CREATURE_RULE_FAMILIES = {
  Basilisk: 4,
  Bloodweed: 2,
  Dragon: 2,
  Dwarf: 1,
  Duck: 1,
  Elemental: 6,
  Gargoyle: 1,
  Ghoul: 3,
  Giant: 1,
  Goblin: 1,
  Gorgon: 3,
  Merpeople: 1,
  Manticore: 1,
  Mummy: 5,
  Nymphs: 9,
  Orc: 1,
  Pentaghast: 5,
  Pixie: 1,
  Troll: 3,
  Skeleton: 3,
  Slime: 5,
  Spirits: 11,
  Unicorn: 1,
  Vampire: 7,
  Zombie: 1,
  Werewolf: 5,
  Wyvern: 1,
  'Giant Spider': 2,
  Viper: 1,
};

const cellText = (html) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

// The row contract: one <tr> per spell or creature rule family in a page's <tbody>; the first cell links the item by
// compendium UUID (or names a source-only spell, or links the creature's Bestiary page, or cites the SRD Animal List),
// the second is its coverage treatment.
function coverageRows(pageName) {
  const page = coverage?.pages.find((candidate) => candidate.name === pageName);
  assert.ok(page, `The Spell and Ability Coverage journal has no ${pageName} page`);
  const bodies = [...page.text.content.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map((match) => match[1]);
  return bodies.flatMap((body) =>
    [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) => {
      const cells = [...row[1].matchAll(/<td>([\s\S]*?)<\/td>/g)].map((cell) => cell[1]);
      return {
        page: pageName,
        itemId: cells[0]?.match(SPELL_LINK)?.[1],
        label: cellText(cells[0] ?? ''),
        treatment: cellText(cells[1] ?? ''),
        cells,
      };
    }),
  );
}

// Every row: the second cell is exactly one treatment, and further cells say what the system calculates and what to do
// by hand.
function assertRowCells(rows) {
  for (const row of rows) {
    assert.ok(TREATMENTS.includes(row.treatment), `${row.label} has treatment "${row.treatment}"`);
    assert.ok(row.cells.length >= 4, `${row.label} should say what the system calculates and what to do by hand`);
  }
}

// Effect templates in the item packs. Every content batch authors its templates under these rules.
const ITEM_PACKS = ['spells', 'equipment', 'basic-skills'];
const items = ITEM_PACKS.flatMap(loadPack).filter((doc) => doc._key?.startsWith('!items!'));
const templatesOf = (item) => (item.effects ?? []).filter(isTemplate);
const itemNamed = (name) => items.find((candidate) => candidate.name === name);

// The skills in the basic-skills pack, with the name slug the system stores when it prepares a skill. The pack is
// read directly, so a skill moved to another pack cannot keep the standard-skill check satisfied.
const basicSkillDocuments = loadPack('basic-skills');
const basicSkills = basicSkillDocuments.filter((doc) => doc._key?.startsWith('!items!'));
const skillNameSlug = (name) => withFoundrySlugify(() => makeSlug(name));
const basicSkillSlugs = new Set(
  basicSkills.map((skill) => {
    assert.equal(skill.type, 'skill', `${skill.name} in the basic-skills pack has unexpected type ${skill.type}`);
    return skillNameSlug(skill.name);
  }),
);

// Ids of the released effect templates: applied effects record a template's key (its item's compendium UUID plus the
// template id), so a changed id orphans every applied copy. By template id: its item's id and name.
const RELEASED_TEMPLATES = {
  JQMDBtdJBZBhSZFV: ['g6dVEuxsN0egrt3O', 'Protection'],
  WzpopcygyhAMFu0Q: ['lj0twPzomiKt38zt', 'Shield'],
  Q9LfsEn6NMKFq6jO: ['r1E6HrbwbRz0cwwL', 'Thunder’s Voice'],
  fqqFLHBpN25tmvPF: ['SF096BXtZL46OCiU', 'Radiant Appearance'],
  oggfCEyLq1u92xyJ: ['sgLb81cI2dsJmiOm', 'Stink Bomb'],
  h2329z5BFIRZEn1w: ['8Gfm6mER1EmtGt88', 'Fanaticism'],
  i8vfAjBjAnFM1Vaf: ['eoV2leIgJPw2iyQK', 'Berserk'],
  GB9TKe0N9ZKA7PX9: ['41oB62JwTINNK0lR', 'Demoralise'],
  iI2ORl381FRiGcA9: ['d9SqAdCwDo8tiX3O', 'Glow'],
  xpBeaVuESdKPF3MS: ['gzeRlysv5hgRjKET', 'Fear'],
  rVuMCXpNpnJkALet: ['gzeRlysv5hgRjKET', 'Fear'],
  N3eN2BWV9YdMLvbs: ['gzeRlysv5hgRjKET', 'Fear'],
  BEoCzNZxyYDndOih: ['gzeRlysv5hgRjKET', 'Fear'],
  DMWQXZPmBW7yVDNM: ['pXl21cEIqPk4aNWr', 'Madness'],
  pY3lM9agKu3SLxcU: ['pXl21cEIqPk4aNWr', 'Madness'],
  '7wKyYHK8PXClwt0f': ['pXl21cEIqPk4aNWr', 'Madness'],
  dVJKPulUof8HsuEd: ['pXl21cEIqPk4aNWr', 'Madness'],
};

// The fields an OpenQuest change may carry. A batch adding a template capability extension (a selector, a step, a
// value entered at application) adds its field here with the module support that reads it.
const CHANGE_FIELDS = [
  'key',
  'target',
  'type',
  'value',
  'minimum',
  'selector',
  'conditional',
  'condition',
  'perMagnitude',
  'phase',
  'priority',
];

/** The broken selector rules of one change, as messages naming the item and the effect. */
function selectorRuleBreaks(change, role, where) {
  const breaks = [];
  const selector = change.selector;
  const targetTakesSelector = (EFFECT_TARGETS[change.target]?.selectors?.length ?? 0) > 0;
  if (!targetTakesSelector) {
    if (selector !== undefined) breaks.push(`${where} has a selector on ${change.target}, which takes none`);
    return breaks;
  }
  if (selector === undefined) {
    breaks.push(`${where} has a ${change.target} change with no selector`);
    return breaks;
  }
  if (typeof selector !== 'object' || selector === null || Array.isArray(selector)) {
    breaks.push(`${where} has a malformed selector on ${change.target}`);
    return breaks;
  }
  const unknown = Object.keys(selector).filter((field) => !['type', 'value'].includes(field));
  if (unknown.length) breaks.push(`${where} has a selector with unknown fields ${unknown}`);
  const { type, value } = selector;
  if (!SKILL_TEST_SELECTORS.includes(type)) {
    breaks.push(`${where} has the unknown selector type "${type}"`);
  } else if (!selectorTypes(change.target, role).includes(type)) {
    breaks.push(
      `${where} has selector type "${type}" on a ${role} effect, which allows ${selectorTypes(change.target, role)}`,
    );
  }
  if (typeof value !== 'string') {
    breaks.push(`${where} has a non-string selector value`);
    return breaks;
  }
  if (type === 'all') {
    if (value !== '') breaks.push(`${where} gives its all-skills selector the value "${value}"`);
  } else if (type === 'standard') {
    if (!basicSkillSlugs.has(value)) {
      breaks.push(`${where} names standard skill "${value}", which is not a slug of a basic-skills pack skill`);
    }
  } else if (type === 'skill' && !value) {
    breaks.push(`${where} has a named-skill selector with no skill`);
  } else if (
    SKILL_SELECTORS[type]?.options &&
    !SKILL_SELECTORS[type].options.some((option) => option.value === value)
  ) {
    breaks.push(`${where} names the unknown ${type} "${value}"`);
  }
  return breaks;
}

/** The broken condition rules of one change: only a skill test change is conditional, and it says when it applies. */
function conditionRuleBreaks(change, where) {
  const { conditional, condition } = change;
  if (conditional === undefined && condition === undefined) return [];
  if (!EFFECT_TARGETS[change.target].selectors)
    return [`${where} has a condition on ${change.target}, which takes none`];
  if (conditional !== true) return [`${where} has a condition on a change not marked conditional: true`];
  if (typeof condition !== 'string' || !condition.trim())
    return [`${where} has a conditional change with no condition`];
  return [];
}

/**
 * The broken template rules of one item effect, as messages naming the item and the effect. An effect with a role must
 * use only that role's targets and the operations the vocabulary allows them; a template also needs rules text and a
 * readable duration. Values per magnitude only make sense on spells, which have a magnitude.
 */
function templateRuleBreaks(item, effect) {
  const where = `${item.name} (${item._id}), effect ${effect.name} (${effect._id})`;
  const breaks = [];
  const role = EFFECT_ROLES[effect.system?.role];
  // A pack effect without a role would keep core behaviour, outside the vocabulary and the treatment check.
  if (!role) return [`${where} has the unknown role "${effect.system?.role ?? ''}"`];
  if (effect._key !== `!items.effects!${item._id}.${effect._id}`) breaks.push(`${where} has the key ${effect._key}`);
  if (effect.transfer !== role.transfer) breaks.push(`${where} should have transfer ${role.transfer}`);
  for (const change of effect.system.changes ?? []) {
    const vocabulary = EFFECT_TARGETS[change.target];
    if (!role.targets.includes(change.target)) {
      breaks.push(
        `${where} has a change with the target "${change.target}", unknown to its role ${effect.system.role}`,
      );
      continue;
    }
    if (!vocabulary.types.includes(change.type)) {
      breaks.push(`${where} has the operation "${change.type}" on ${change.target}, which allows ${vocabulary.types}`);
    }
    const unknown = Object.keys(change).filter((field) => !CHANGE_FIELDS.includes(field));
    if (unknown.length) breaks.push(`${where} has a change on ${change.target} with unknown fields ${unknown}`);
    if (change.key) breaks.push(`${where} has a change on ${change.target} with the core key "${change.key}"`);
    if (!vocabulary.kind.isGiven(change.value)) {
      breaks.push(`${where} has the unreadable value "${change.value}" on ${change.target}`);
    }
    if (change.minimum !== undefined && !vocabulary.allowsMinimum) {
      breaks.push(`${where} sets a minimum on ${change.target}, which allows none`);
    }
    if (change.perMagnitude && item.type !== 'spell') breaks.push(`${where} has a value per magnitude on a non-spell`);
    breaks.push(...selectorRuleBreaks(change, effect.system.role, where));
    breaks.push(...conditionRuleBreaks(change, where));
  }
  if (!role.dormant) return breaks;
  const duration = effect.system.templateDuration;
  if (!effect.description?.trim()) breaks.push(`${where} has no rules text`);
  if (!duration || !DURATION_CLOCKS.includes(duration.clock)) {
    breaks.push(`${where} has no readable duration clock`);
  } else if (duration.clock !== 'none') {
    if (!Number.isFinite(duration.base) || !Number.isFinite(duration.perMagnitude)) {
      breaks.push(`${where} has an unreadable duration amount`);
    }
    if (duration.clock === 'worldTime' && !TIME_UNITS.includes(duration.unit)) {
      breaks.push(`${where} has the unknown duration unit "${duration.unit}"`);
    }
  }
  if (duration?.perMagnitude && item.type !== 'spell')
    breaks.push(`${where} lasts longer per magnitude on a non-spell`);
  return breaks;
}

/**
 * A cast of a pack item at a magnitude, as its card records it: the same snapshot resolution the game uses.
 * @param {object} item pack source
 * @param {number} magnitude
 */
function packCast(item, magnitude) {
  // Only identifies the templates within the snapshot here; in the game it is the item's compendium source.
  const uuid = `Item.${item._id}`;
  return castSnapshot({
    source: { name: item.name, uuid, type: item.type },
    spellType: item.system?.type,
    speaker: { actorUuid: 'Actor.caster' },
    magnitude,
    outcome: 'success',
    templates: templatesOf(item).map((template) => ({ template, item: { uuid } })),
  });
}

/** The applied effects a confirmation of the chosen entries of a cast snapshot would create. */
function appliedEffects(snapshot, entries, prefix = 'applied') {
  return entries.map((entry, index) => ({
    _id: `${prefix}${index}`,
    ...appliedEffectData(snapshot, entry, {
      sourceName: snapshot.sourceName,
      messageId: 'message',
      applicationId: 'application',
      start: { worldTime: 0 },
    }),
  }));
}

// A magnitude at which every per-magnitude value contributes, including one counted per N points of magnitude.
const NUMERIC_CHECK_MAGNITUDE = 12;

/**
 * Whether a template changes any value once applied: a reminder carrying only rules text does not. Any target its role
 * names counts, so a target added to the vocabulary counts without changing this test.
 */
function isNumericTemplate(item, template) {
  const snapshot = packCast(item, NUMERIC_CHECK_MAGNITUDE);
  const entry = snapshot.templates.find(({ key }) => key.endsWith(`.ActiveEffect.${template._id}`));
  return activeEffectChanges(appliedEffects(snapshot, [entry]), EFFECT_ROLES.applyToRecipient.targets).length > 0;
}

// The strongest treatment among an item's coverage rows decides: an ability item may group several rule families.
const TREATMENT_STRENGTH = { Manual: 0, Assisted: 1, Automated: 2 };
const strongestTreatment = (rows) =>
  rows
    .map((row) => row.treatment)
    .reduce((strongest, treatment) =>
      TREATMENT_STRENGTH[treatment] > TREATMENT_STRENGTH[strongest] ? treatment : strongest,
    );

/** The coverage rows linking each item, by item id. */
function coverageRowsByItem() {
  const rowsByItem = new Map();
  for (const row of SPELL_PAGES.flatMap(coverageRows).filter((candidate) => candidate.itemId)) {
    rowsByItem.set(row.itemId, [...(rowsByItem.get(row.itemId) ?? []), row]);
  }
  return rowsByItem;
}

/**
 * A fixture actor: what an actor's preparation reads before effects. Characteristics are unmodified values (base plus
 * native modifier); `ap` is armour points from worn armour and the attribute's own base and modifier; `mr` likewise.
 * A skill in `skills` is `{ id?, name, slug?, group, value }`: its slug is derived from its name when omitted, as on a
 * hand-built NPC.
 */
const fixtureActor = ({ characteristics = {}, skills = [], ...rest } = {}) => ({
  characteristics: { str: 12, con: 12, dex: 12, siz: 12, int: 12, pow: 12, cha: 12, ...characteristics },
  mods: { hp: 0, mp: 0 },
  ap: 0,
  mr: 15,
  skills,
  ...rest,
});

/** The fixture actor's skills with the name slug the system prepares. */
function actorSkills(actor) {
  return (actor.skills ?? []).map(({ id, name, slug, group, value }) => {
    const preparedSlug = slug ?? skillNameSlug(name);
    return { id: id ?? `skill-${preparedSlug}`, name, slug: preparedSlug, group, value };
  });
}

/**
 * The actor values effects change, as the actor's preparation calculates them (`OQBaseActor`): effective
 * characteristics, the HP and MP normal maximums, armour points, movement rate, each skill's test value and the names
 * of applied effects whose standard or named skill target is missing.
 */
function actorValues(actor, effects) {
  const changes = activeEffectChanges(effects, ACTOR_TARGETS);
  const characteristics = effectiveCharacteristics(actor.characteristics, changes);
  const { hp, mp } = normalMaximums(characteristics, actor.mods, changes);
  const skills = actorSkills(actor);
  const missingTargets = effects.flatMap((effect) => {
    const entry = effectListEntry(effect, ACTOR_TARGETS, { skills });
    return entry.state === 'missingTarget' ? [entry.name] : [];
  });
  return {
    ...Object.fromEntries(CHARACTERISTICS.map((key) => [key, characteristics[key].value])),
    hpMax: hp.value,
    mpMax: mp.value,
    ap: attributeContribution('ap', actor.ap, changes).value,
    mr: attributeContribution('mr', actor.mr, changes).value,
    skills: Object.fromEntries(
      skills.map((skill) => {
        const { magicModifier, skillMultiplier } = skillTestContributions(
          { id: skill.id, group: skill.group, slug: skill.slug },
          changes,
        );
        return [skill.slug, multipliedSkill(skill.value, skillMultiplier) + magicModifier.value];
      }),
    ),
    missingTargets,
  };
}

/**
 * Worked examples: a pack item cast at a magnitude and applied to a fixture actor. `expected` lists the values the
 * application changes; every other value of `actorValues` must stay as it was. `choices` names the templates applied
 * when the item has alternatives; `entered` holds values entered at application, by label. `treatment` is the item's
 * coverage row. Each content batch adds the rows of its acceptance examples here.
 */
const WORKED_EXAMPLES = [
  {
    name: 'Protection 3 gives +3 AP',
    item: 'Protection',
    magnitude: 3,
    actor: fixtureActor({ ap: 2 }),
    expected: { ap: 5 },
    treatment: 'Automated',
  },
  {
    name: 'Shield 2 gives +2 AP; its resistance bonus stays manual',
    item: 'Shield',
    magnitude: 2,
    actor: fixtureActor(),
    expected: { ap: 2 },
    treatment: 'Assisted',
  },
  {
    name: 'Fanaticism adds +20 to Close and Unarmed Combat and +50 to Persistence',
    item: 'Fanaticism',
    magnitude: 2,
    actor: fixtureActor({
      skills: [
        { name: 'Persistence', group: 'resistance', value: 40 },
        { name: 'Close Combat', group: 'combat', value: 50 },
        { name: 'Unarmed Combat', group: 'combat', value: 40 },
      ],
    }),
    expected: {
      skills: { persistence: 90, 'close-combat': 70, 'unarmed-combat': 60 },
    },
    treatment: 'Assisted',
  },
  {
    name: 'Thunder’s Voice adds +20 to a hand-built NPC’s Influence skill',
    item: 'Thunder’s Voice',
    magnitude: 2,
    actor: fixtureActor({ skills: [{ name: 'Influence', group: 'practical', value: 40 }] }),
    expected: { skills: { influence: 60 } },
    treatment: 'Automated',
  },
  {
    name: 'Thunder’s Voice on an NPC without Influence shows a missing target and changes nothing',
    item: 'Thunder’s Voice',
    magnitude: 2,
    actor: fixtureActor({ skills: [{ name: 'Dodge', group: 'resistance', value: 30 }] }),
    expected: { missingTargets: ['Thunder’s Voice'] },
    treatment: 'Automated',
  },
  {
    name: 'Demoralise ends active Fanaticism in review and halves Close Combat from 65 to 32',
    item: 'Demoralise',
    magnitude: 2,
    existing: [{ item: 'Fanaticism', magnitude: 2 }],
    decisions: { Fanaticism: 'end' },
    conflicts: ['Fanaticism'],
    ended: ['Fanaticism'],
    beforeSkills: { 'close-combat': 85, dodge: 40, persistence: 90, 'unarmed-combat': 60 },
    actor: fixtureActor({
      skills: [
        { name: 'Close Combat', group: 'combat', value: 65 },
        { name: 'Dodge', group: 'resistance', value: 40 },
        { name: 'Persistence', group: 'resistance', value: 40 },
        { name: 'Unarmed Combat', group: 'combat', value: 40 },
      ],
    }),
    expected: {
      skills: { 'close-combat': 32, dodge: 40, persistence: 40, 'unarmed-combat': 20 },
    },
    treatment: 'Assisted',
  },
  {
    name: 'Fear: Shaken gives −20 to all skill tests',
    item: 'Fear',
    magnitude: 1,
    choices: ['Fear: Shaken'],
    actor: fixtureActor({
      skills: [
        { name: 'Close Combat', group: 'combat', value: 50 },
        { name: 'Influence', group: 'practical', value: 40 },
        { name: 'Persistence', group: 'resistance', value: 60 },
      ],
    }),
    expected: { skills: { 'close-combat': 30, influence: 20, persistence: 40 } },
    treatment: 'Assisted',
  },
  {
    name: 'Fear: Coma is a reminder and leaves HP untouched',
    item: 'Fear',
    magnitude: 1,
    choices: ['Fear: Coma'],
    actor: fixtureActor(),
    expected: {},
    treatment: 'Assisted',
  },
  {
    name: 'Madness: Shaken gives −20 to all skill tests',
    item: 'Madness',
    magnitude: 1,
    choices: ['Madness: Shaken'],
    actor: fixtureActor({ skills: [{ name: 'Influence', group: 'practical', value: 40 }] }),
    expected: { skills: { influence: 20 } },
    treatment: 'Assisted',
  },
  {
    name: 'Madness: Catatonia is a reminder and leaves INT untouched',
    item: 'Madness',
    magnitude: 1,
    choices: ['Madness: Catatonia'],
    actor: fixtureActor(),
    expected: {},
    treatment: 'Assisted',
  },
];

/**
 * Runs a worked example through the game's pure modules: the snapshot its card records, the applied effects a
 * confirmation creates, the actor values with them, and any conflict review and end decision through
 * `applicationPlan`.
 * @returns {{before: object, after: object, plan: object}}
 */
function runWorkedExample({
  name,
  item: itemName,
  magnitude,
  choices,
  entered = {},
  actor,
  existing = [],
  decisions = {},
  conflicts,
  ended,
  beforeSkills,
}) {
  const label = `Worked example "${name}"`;
  const item = itemNamed(itemName);
  assert.ok(item, `${label}: no pack item ${itemName}`);
  const snapshot = packCast(item, magnitude);
  assert.ok(snapshot, `${label}: ${itemName} has no effect template`);
  assert.deepEqual(validateSnapshot(snapshot), { valid: true }, `${label}: the card could not apply ${itemName}`);
  let entries = snapshot.templates;
  if (choices) {
    entries = choices.map((choice) => {
      const entry = snapshot.templates.find((candidate) => candidate.name === choice);
      assert.ok(entry, `${label}: ${itemName} has no template ${choice}`);
      return entry;
    });
  } else {
    assert.equal(entries.length, 1, `${label}: ${itemName} has alternative templates: name the choices`);
  }
  // No template takes a value entered at application yet: Sp3 adds them.
  assert.deepEqual(Object.keys(entered), [], `${label}: ${itemName} takes no entered values`);
  const existingEffects = existing.flatMap((spec, index) => {
    const existingItem = itemNamed(spec.item);
    assert.ok(existingItem, `${label}: no pack item ${spec.item}`);
    const cast = packCast(existingItem, spec.magnitude ?? magnitude);
    assert.ok(cast, `${label}: ${spec.item} has no effect template`);
    assert.deepEqual(validateSnapshot(cast), { valid: true }, `${label}: the card could not apply ${spec.item}`);
    const existingEntries = spec.choices
      ? spec.choices.map((choice) => {
          const entry = cast.templates.find((candidate) => candidate.name === choice);
          assert.ok(entry, `${label}: ${spec.item} has no template ${choice}`);
          return entry;
        })
      : cast.templates;
    if (!spec.choices) assert.equal(existingEntries.length, 1, `${label}: name the choices of ${spec.item}`);
    return appliedEffects(cast, existingEntries, `existing${index}-`);
  });
  const decisionById = {};
  for (const [effectName, decision] of Object.entries(decisions)) {
    const matching = existingEffects.filter((effect) => effect.name === effectName);
    assert.equal(matching.length, 1, `${label}: ${effectName} is not one active applied effect`);
    decisionById[matching[0]._id] = decision;
  }
  const plan = applicationPlan({
    receipts: {},
    effects: existingEffects,
    messageId: 'message',
    applicationId: 'application',
    newApplication: false,
    templates: entries,
    decisions: decisionById,
  });
  if (conflicts) {
    assert.deepEqual(
      plan.existing.map(({ name: effectName }) => effectName),
      conflicts,
      `${label}: conflict review`,
    );
  }
  if (ended) {
    const endedIds = existingEffects.filter((effect) => ended.includes(effect.name)).map(({ _id }) => _id);
    assert.equal(plan.complete, true, `${label}: plan should be complete`);
    assert.deepEqual(plan.endIds, endedIds, `${label}: ended effects`);
  }
  const before = actorValues(actor, existingEffects);
  if (beforeSkills) assert.deepEqual(before.skills, beforeSkills, `${label}: active effects before applying`);
  const remaining = existingEffects.filter((effect) => !plan.endIds.includes(effect._id));
  return {
    before,
    after: actorValues(actor, [...remaining, ...appliedEffects(snapshot, entries)]),
    plan,
  };
}

describe('Pack content', function () {
  describe('Spell coverage', function () {
    let rows;
    before(function () {
      rows = SPELL_PAGES.flatMap(coverageRows);
    });
    const inPack = (name) => spells.some((spell) => spell.name === name);

    it('Should list every spell item in exactly one coverage row', function () {
      for (const spell of spells) {
        const found = rows.filter((row) => row.itemId === spell._id);
        assert.equal(found.length, 1, `${spell.name} (${spell._id}) has ${found.length} coverage rows, expected 1`);
      }
    });

    it('Should list each spell on the page of its tradition', function () {
      for (const [folder, pageName] of Object.entries(SPELL_FOLDERS)) {
        const ids = new Set(rows.filter((row) => row.page === pageName).map((row) => row.itemId));
        for (const spell of spells.filter((candidate) => candidate.folder === folder)) {
          assert.ok(ids.has(spell._id), `${spell.name} (${spell._id}) should be listed on the ${pageName} page`);
        }
      }
    });

    it('Should give every row one valid treatment and the calculation and table cells', function () {
      assertRowCells(rows);
    });

    it('Should link every row to a spell item, except the SRD spells the pack lacks', function () {
      for (const row of rows.filter((candidate) => !candidate.itemId)) {
        const name = SRD_SPELLS_MISSING_FROM_PACK[row.page]?.find((candidate) => row.label.startsWith(candidate));
        assert.ok(name, `${row.label} on the ${row.page} page links no spell item`);
        assert.ok(!inPack(name), `${name} is in the pack now: link its item`);
      }
      for (const [page, names] of Object.entries(SRD_SPELLS_MISSING_FROM_PACK)) {
        for (const name of names) {
          if (inPack(name)) continue;
          assert.ok(
            rows.some((row) => row.page === page && !row.itemId && row.label.startsWith(name)),
            `${name} has no coverage row`,
          );
        }
      }
    });

    it('Should link only existing spell items', function () {
      const ids = new Set(spells.map((spell) => spell._id));
      for (const row of rows.filter((candidate) => candidate.itemId)) {
        assert.ok(ids.has(row.itemId), `${row.label} links ${row.itemId}, which is not in the spells pack`);
      }
    });

    it('Should have 164 spell rows: 163 SRD spells and the Binding Spirits procedure', function () {
      assert.equal(rows.length, 164, 'spell coverage rows');
    });
  });

  describe('Creature coverage', function () {
    let rows;
    before(function () {
      assert.ok(bestiary, 'The bestiary pack has no Bestiary journal');
      rows = coverageRows('Creature Abilities').map((row) => {
        const [, journalId, pageId] = row.cells[0]?.match(BESTIARY_PAGE_LINK) ?? [];
        const page = journalId === bestiary._id && bestiary.pages.find((candidate) => candidate._id === pageId);
        const animal = ANIMAL_LIST_CREATURES.find((name) => row.label.startsWith(name));
        return { ...row, pageId, animal, creature: pageId ? page?.name : animal };
      });
    });

    it('Should link every row to an existing Bestiary page', function () {
      for (const row of rows.filter((candidate) => candidate.pageId)) {
        assert.ok(row.creature, `${row.label} links Bestiary page ${row.pageId}, which is not in the Bestiary journal`);
      }
    });

    it('Should cite the SRD Animal List for creatures without a Bestiary page', function () {
      for (const row of rows.filter((candidate) => !candidate.pageId)) {
        assert.ok(row.animal, `${row.label} links no Bestiary page and names no Animal List creature`);
        assert.match(row.label, /Animal List/, `${row.label} should cite the SRD Animal List`);
      }
    });

    it('Should give every row one valid treatment and the calculation and table cells', function () {
      assertRowCells(rows);
    });

    it('Should list every rule family of each creature', function () {
      for (const [creature, expected] of Object.entries(CREATURE_RULE_FAMILIES)) {
        const found = rows.filter((row) => row.creature === creature).length;
        assert.equal(found, expected, `${creature} has ${found} creature coverage rows, expected ${expected}`);
      }
      for (const row of rows) {
        assert.ok(row.creature in CREATURE_RULE_FAMILIES, `${row.label} belongs to no known creature`);
      }
    });

    it('Should have 88 creature rule family rows', function () {
      assert.equal(rows.length, 88, 'creature coverage rows');
    });
  });

  describe('Coverage text', function () {
    it('Should name only status markers that exist', function () {
      for (const page of coverage.pages) {
        const text = page.text.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
        assert.deepEqual(unknownMarkers(text), [], `Markers the ${page.name} page names that do not exist`);
      }
    });

    it('Should recognise unknown marker names in any wording', function () {
      for (const text of [
        'put the Prone status marker',
        'the Fatigued or Heavily fatigued marker',
        'remove the marker',
      ]) {
        assert.deepEqual(unknownMarkers(text), [], text);
      }
      for (const text of [
        'the Restrained marker',
        'the prone marker',
        'the Frozen and Prone markers',
        'a status marker',
      ]) {
        assert.equal(unknownMarkers(text).length, 1, text);
      }
    });
  });

  describe('Spell items', function () {
    it('Should keep every released spell id', function () {
      for (const [id, name] of Object.entries(RELEASED_SPELLS)) {
        const spell = spells.find((candidate) => candidate._id === id);
        assert.ok(spell, `${name} (${id}) is missing from the spells pack or changed its id`);
      }
    });

    it('Should give every spell a unique id', function () {
      const seen = new Map();
      for (const spell of spells) {
        assert.ok(!seen.has(spell._id), `${spell.name} reuses the id ${spell._id} of ${seen.get(spell._id)}`);
        seen.set(spell._id, spell.name);
      }
    });

    it('Should give every spell a themed icon that exists', function () {
      for (const spell of spells) {
        assert.ok(
          spell.img?.startsWith(THEMED_ICONS),
          `${spell.name} has icon ${spell.img}, expected ${THEMED_ICONS}…`,
        );
        const file = new URL(`../src/public/${spell.img.slice(SYSTEM_PATH.length)}`, import.meta.url);
        assert.ok(existsSync(file), `${spell.name} has icon ${spell.img}, which does not exist`);
      }
    });
  });

  describe('Effect templates', function () {
    it('Should follow the template rules in every item effect', function () {
      const breaks = items.flatMap((item) =>
        (item.effects ?? []).flatMap((effect) => templateRuleBreaks(item, effect)),
      );
      assert.deepEqual(breaks, [], breaks.join('\n'));
    });

    it('Should contain only skills and legitimate folders in the basic-skills pack', function () {
      for (const doc of basicSkillDocuments) {
        if (doc._key?.startsWith('!folders!')) {
          assert.equal(doc._key, `!folders!${doc._id}`, `${doc.name} is not a valid folder document`);
          assert.equal(doc.type, 'Item', `${doc.name} folder has unexpected type ${doc.type}`);
          continue;
        }
        assert.ok(doc._key?.startsWith('!items!'), `${doc.name} has the unexpected key ${doc._key}`);
        assert.equal(doc.type, 'skill', `${doc.name} in the basic-skills pack has unexpected type ${doc.type}`);
      }
      assert.ok(basicSkills.length > 0, 'the basic-skills pack has no skills');
    });

    it('Should offer the SRD basic skills as a fixed standard-skill list matching the basic-skills pack', function () {
      const packSkills = basicSkills
        .map(({ name }) => ({ slug: skillNameSlug(name), name }))
        .sort((a, b) => a.slug.localeCompare(b.slug));
      const fixed = [...STANDARD_SKILLS].sort((a, b) => a.slug.localeCompare(b.slug));
      assert.deepEqual(fixed, packSkills, 'STANDARD_SKILLS must match the basic-skills pack');
      for (const { slug, name } of STANDARD_SKILLS) {
        assert.equal(
          en.OQ.Effects.StandardSkills[slug],
          name,
          `OQ.Effects.StandardSkills.${slug} should name the basic skill ${name}`,
        );
      }
    });

    it('Should reject malformed, unknown or template-forbidden selectors', function () {
      const item = { name: 'Probe', _id: 'probe00000000001', type: 'spell', effects: [] };
      const probe = (change) => ({
        _id: 'tmplProbe0000001',
        _key: '!items.effects!probe00000000001.tmplProbe0000001',
        name: 'Probe',
        img: 'systems/oq/assets/icons/themed/magic-swirl.svg',
        type: 'base',
        disabled: false,
        transfer: false,
        description: '<p>Rules text.</p>',
        system: {
          role: 'applyToRecipient',
          sourceName: '',
          changes: [{ key: '', target: 'skillTest', type: 'add', value: 5, phase: 'initial', ...change }],
          templateDuration: { clock: 'none', unit: 'minutes', base: 0, perMagnitude: 0 },
        },
      });
      const breaks = (selector) => templateRuleBreaks(item, probe({ selector }));
      assert.deepEqual(breaks({ type: 'standard', value: 'influence' }), []);
      assert.ok(breaks({ type: 'skill', value: 'npcInfluence' }).some((message) => /allows/.test(message)));
      assert.ok(breaks({ type: 'standard', value: 'stealth' }).some((message) => /not a slug/.test(message)));
      assert.ok(breaks({ type: 'group', value: 'custom' }).some((message) => /unknown group/.test(message)));
      assert.deepEqual(breaks({ type: 'characteristic', value: 'int' }), []);
      assert.ok(
        breaks({ type: 'characteristic', value: '' }).some((message) => /unknown characteristic/.test(message)),
      );
      assert.ok(breaks({ type: 'all', value: 'influence' }).some((message) => /all-skills/.test(message)));
      assert.ok(breaks('influence').some((message) => /malformed selector/.test(message)));
      assert.ok(
        breaks({ type: 'group', value: 'combat', extra: true }).some((message) => /unknown fields/.test(message)),
      );
      assert.ok(breaks({ type: 'standard', value: 20 }).some((message) => /non-string/.test(message)));
      assert.ok(templateRuleBreaks(item, probe({})).some((message) => /no selector/.test(message)));
    });

    it('Should reject unreadable values, damage terms included', function () {
      const item = { name: 'Probe', _id: 'probe00000000001', type: 'spell' };
      const breaks = (target, value) =>
        templateRuleBreaks(item, { system: { role: 'applyToRecipient', changes: [{ target, type: 'add', value }] } });
      const unreadable = (messages) => messages.some((message) => /unreadable value/.test(message));
      assert.ok(!unreadable(breaks('weaponDamage', '1D6')));
      assert.ok(unreadable(breaks('weaponDamage', '@str')));
      assert.ok(unreadable(breaks('weaponDamage', '')));
      assert.ok(unreadable(breaks('ap', '1')));
    });

    it('Should reject conditions without a text, without the mark or off skill tests', function () {
      const all = { type: 'all', value: '' };
      const change = (data) => ({ target: 'skillTest', type: 'add', value: 5, selector: all, ...data });
      const breaks = (data) => conditionRuleBreaks(change(data), 'Probe');
      assert.deepEqual(breaks({}), []);
      assert.deepEqual(breaks({ conditional: true, condition: 'STR-based Athletics only' }), []);
      assert.match(breaks({ conditional: true })[0], /no condition/);
      assert.match(breaks({ conditional: true, condition: ' ' })[0], /no condition/);
      assert.match(breaks({ condition: 'STR-based' })[0], /not marked/);
      assert.match(breaks({ target: 'ap', conditional: true, condition: 'STR-based' })[0], /takes none/);
    });

    it('Should name the conflicting spells in the rules text of Fanaticism, Berserk and Demoralise', function () {
      const rules = (name) => templatesOf(itemNamed(name))[0]?.description ?? '';
      assert.match(rules('Fanaticism'), /Demoralise/);
      assert.match(rules('Fanaticism'), /Berserk/);
      assert.match(rules('Demoralise'), /Fanaticism/);
      assert.match(rules('Berserk'), /Fanaticism/);
    });

    it('Should state the initial resistance in the Demoralise and Stink Bomb templates', function () {
      const rules = (name) => templatesOf(itemNamed(name))[0]?.description ?? '';
      assert.match(rules('Demoralise'), /Resist \(Persistence\)/);
      assert.match(rules('Demoralise'), /at the cast/);
      assert.match(rules('Stink Bomb'), /Resist \(Resilience\)/);
      assert.match(rules('Stink Bomb'), /at the cast/);
    });

    it('Should keep every released template id', function () {
      for (const [id, [itemId, name]] of Object.entries(RELEASED_TEMPLATES)) {
        const item = items.find((candidate) => candidate._id === itemId);
        assert.ok(item, `${name} (${itemId}), bearing the template ${id}, is missing from the packs`);
        assert.ok(
          templatesOf(item).some((template) => template._id === id),
          `${item.name} lost its template ${id}, or the template changed its id`,
        );
      }
    });

    it('Should give every item effect a unique id', function () {
      const seen = new Map();
      for (const item of items) {
        for (const effect of item.effects ?? []) {
          const where = `${item.name}, effect ${effect.name}`;
          assert.ok(!seen.has(effect._id), `${where} reuses the id ${effect._id} of ${seen.get(effect._id)}`);
          seen.set(effect._id, where);
        }
      }
    });

    it('Should give every template a themed icon that exists', function () {
      for (const item of items) {
        for (const template of templatesOf(item)) {
          const where = `${item.name}, template ${template.name}`;
          assert.ok(
            template.img?.startsWith(THEMED_ICONS),
            `${where} has icon ${template.img}, expected ${THEMED_ICONS}…`,
          );
          const file = new URL(`../src/public/${template.img.slice(SYSTEM_PATH.length)}`, import.meta.url);
          assert.ok(existsSync(file), `${where} has icon ${template.img}, which does not exist`);
        }
      }
    });

    it('Should keep Fear and Madness one-off consequences as reminder text, with Shaken as the only numeric branch', function () {
      const branches = {
        Fear: {
          names: ['Fear: Shaken', 'Fear: Fleeing', 'Fear: Coma', 'Fear: Critical immunity'],
          manual: { 'Fear: Coma': [/half original hit points/, /by hand/i] },
        },
        Madness: {
          names: ['Madness: Shaken', 'Madness: Random actions', 'Madness: Catatonia', 'Madness: Critical immunity'],
          manual: { 'Madness: Catatonia': [/1D4 INT/, /by hand/i] },
        },
      };
      for (const [name, { names, manual }] of Object.entries(branches)) {
        const item = itemNamed(name);
        const templates = templatesOf(item);
        assert.deepEqual(
          templates.map((template) => template.name),
          names,
          `${name} should carry one template per lasting branch`,
        );
        const numeric = templates.filter((template) => isNumericTemplate(item, template));
        assert.deepEqual(
          numeric.map((template) => template.name),
          [`${name}: Shaken`],
          `${name} should make only Shaken numeric`,
        );
        assert.deepEqual(numeric[0].system.changes, [
          {
            key: '',
            target: 'skillTest',
            type: 'add',
            value: -20,
            selector: { type: 'all', value: '' },
            phase: 'initial',
          },
        ]);
        for (const [branch, patterns] of Object.entries(manual)) {
          const description = templates.find((template) => template.name === branch)?.description ?? '';
          for (const pattern of patterns) assert.match(description, pattern, `${branch} rules text`);
        }
      }
    });

    it('Should record each spell template on a cast card with its rules text and duration', function () {
      for (const spell of spells.filter((candidate) => templatesOf(candidate).length)) {
        const snapshot = packCast(spell, 1);
        assert.deepEqual(validateSnapshot(snapshot), { valid: true }, `${spell.name}'s cast snapshot is invalid`);
        for (const entry of snapshot.templates) {
          assert.ok(entry.rulesText.trim(), `${spell.name}, template ${entry.name} records no rules text`);
        }
      }
    });
  });

  describe('Treatments against templates', function () {
    let rowsByItem;
    before(function () {
      rowsByItem = coverageRowsByItem();
    });

    it('Should carry a numeric change exactly when a coverage row is Automated or Assisted', function () {
      for (const [itemId, rows] of rowsByItem) {
        const item = items.find((candidate) => candidate._id === itemId);
        assert.ok(item, `${rows[0].label} links ${itemId}, which is in no item pack`);
        const treatment = strongestTreatment(rows);
        const numeric = templatesOf(item).filter((template) => isNumericTemplate(item, template));
        if (treatment === 'Manual') {
          assert.deepEqual(
            numeric.map((template) => template.name),
            [],
            `${item.name} is Manual on the coverage page but has numeric templates`,
          );
        } else {
          assert.ok(numeric.length, `${item.name} is ${treatment} on the coverage page but has no numeric change`);
        }
      }
    });
  });

  describe('Worked examples', function () {
    let rowsByItem;
    before(function () {
      rowsByItem = coverageRowsByItem();
    });

    for (const example of WORKED_EXAMPLES) {
      it(`${example.item}: ${example.name}`, function () {
        const { before, after } = runWorkedExample(example);
        assert.deepEqual(after, { ...before, ...example.expected }, `Worked example "${example.name}"`);
        if (!example.treatment) return;
        const rows = rowsByItem.get(itemNamed(example.item)._id) ?? [];
        assert.deepEqual(
          rows.map((row) => row.treatment),
          [example.treatment],
          `Worked example "${example.name}": ${example.item}'s coverage row`,
        );
      });
    }
  });
});
