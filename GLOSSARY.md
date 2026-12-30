# OpenQuest system

Foundry VTT implementation of the OpenQuest SRD rules, with optional deviations a GM can switch on per world.

## Rules

**Skill**:
A percentile value a character tests by rolling D100 equal to or under it.

**Effective characteristic**:
A characteristic after the effects on it (Enhance STR, Diminish INT); the value skills, Damage Modifier and the HP
normal maximum are calculated from. Its **unmodified** value is base plus the native modifier, without effects.

**Learned skill**:
A skill calculated from unmodified characteristics: what training gave, without effects. Its **effective** value,
from effective characteristics, is the one tested; Master eligibility reads the learned value.

**Modified skill**:
A skill after temporary effects, difficulty and any situational modifiers are applied; the value a test is actually
rolled against. Temporary effects do not change the character's learned skill.
_Avoid_: total value, final skill

**Standard skill**:
An SRD basic skill targeted by its name slug (such as `influence` or `close-combat`) rather than by a particular skill
item. A standard-skill change matches any skill on the recipient with that slug, so it works on templates, on
hand-built NPCs and after copying to another actor; without such a skill it is a missing target and changes nothing.

**Test modifier**:
A bonus or penalty applied when resolving a skill test without changing the character's learned skill.

**Magic modifier**:
The test modifier that effects contribute to one test: the single strongest of those that match it, added to the
Modified skill alongside difficulty. Equal and opposite strongest modifiers are a tie, and neither applies.

**Skill multiplier**:
A factor that effects apply to the effective skill for one test (Demoralise halves combat skills), rounded down,
before difficulty and the magic modifier are added. Several multiply together; the learned and effective skill are
unchanged.

**Combat order**:
The value a declared action acts on in a round: the declared skill or ability, plus combat order effects
(Coordination), plus the declaration modifier. Test modifiers and skill multipliers never change it.

**Characteristic-based skill**:
A skill whose own base formula directly references a given characteristic; one formula may qualify for several
characteristics. Fixed percentages and references through another skill do not establish that basis.

**Conditional effect**:
An effect whose relevance to a particular test is decided by the person making the roll. Matching the skill makes
the effect eligible; its numeric contribution applies only when that person chooses to use it for the test.

**Quick roll**:
A test or cast asked to skip its dialog (Shift-click on the sheet). The dialog still opens when a conditional choice
matches the test, because only the person rolling can decide on it.

**Effect template**:
A reusable definition of an ongoing benefit or restriction that a spell or ability can place on a recipient.
Recorded as an item effect with the role *Apply to recipient*; dormant on its item, it changes nothing until a cast
is applied.

**Alternative templates**:
Several effect templates on one item that are alternatives the applier chooses among, each chosen template becoming
its own applied effect; none is preselected, and a one-template item has no choice to make.

**Cast snapshot**:
The record a successful cast's chat card keeps of what was cast: source, caster, magnitude and each effect template
resolved at that magnitude, status markers included. Applying a cast reads only its snapshot, never the item as it is
now.

**Item-local effect**:
A benefit or restriction that changes only the item bearing it, rather than its owner's general capabilities.
Recorded as an item effect with the role *This item*.

**Passive effect**:
A benefit or restriction supplied by an owned item or ability while its activation requirements are met.
An ability may supply passive effects as well as effect templates used explicitly.
An **owner passive** is recorded as an item effect with the role *Owner while active* and changes the item's owner.

**Eligible state**:
An item state (readied, carried, stored, worn, natural) in which an owner passive of that item works. In any other
state the passive is **ineligible**: switched on, but changing nothing. A special ability has no states, so only the
switch of its passive turns it off.

**Applied effect**:
A particular instance of an ongoing benefit or restriction on a recipient, with its own duration and ending.

**Coverage treatment**:
How much of a spell or creature ability the installed system handles, as listed in the Spell and Ability Coverage
journal: **Automated** (an effect template's numbers are the whole ongoing effect), **Assisted** (some numbers are
calculated, the rest is done by hand) or **Manual** (nothing is calculated beyond casting; the table follows written
steps). It states shipped behaviour, never a plan, and in every treatment a person decides outcome, recipient and
application.

**Application receipt**:
A short record on a recipient of one effect applied to it from a chat card: the card, the confirmation, the effect
and, once it ended, when. It lets the card show earlier applications without anyone editing the caster's message, and
never recreates an effect.

**Condition**:
A named state affecting a creature's actions or circumstances. Its precise consequences and ending can depend on
what caused it.

**Status marker**:
A visible indication of a condition. The marker supplies no numeric modifiers by itself; any such consequences
belong to the effect causing the condition.

**Condition palette**:
The curated list of OpenQuest conditions offered for marking a creature.

**Standalone marker**:
An effect placed directly from the condition palette that only marks its condition, independent of anything else that
causes it.

**Condition source**:
An active effect that supplies a condition: a standalone marker, another effect on the actor or an item's passive
effect. A condition lasts while it has at least one.

**Reminder**:
A visible rule or instruction retained for human adjudication. It may accompany numeric effects or stand alone
without changing any values.

**Temporary points**:
HP or MP granted in addition to ordinary points and spent before them. Ordinary healing and regeneration do not
restore these points; they require an explicit temporary-point grant.

**Temporary-point pool**:
The remaining temporary HP or MP from one grant, distinct from points supplied by other grants. Ending that grant
removes only its remaining points.

**Recovered excess**:
The temporary-point pool that keeps HP or MP stored above the normal maximum by a version before 0.9, created once
when the world is upgraded or the old data is imported. It is an ordinary temporary-point pool, not an applied effect:
spent first, never refilled by healing or regeneration, and editable or removable like any other.

**Magic point store**:
An enchanted physical item holding a separate supply of MP, with its own capacity and remaining balance.
_Avoid_: temporary MP pool

**Stored spell**:
A spell held in an enchanted item for a wielder to invoke; its use rules depend on the kind of enchantment.

**Charm**:
A physical item holding one or more Personal Magic spells, invoked using the wielder's Personal Magic Casting skill
and MP.

**Spell refresh**:
A deliberate, Referee-initiated update of a character's copy of an official SRD spell to the current official rules
text and effect templates. The character's learned magnitude, remaining magnitude, casting skill and chosen name are
kept; only copies known to come from the official spells are eligible.
_Avoid_: spell migration, spell update

**Normal maximum**:
The capacity for ordinary HP or MP, including effects that change that capacity. Temporary points are separate and
do not increase this maximum.

**Master**:
A character whose learned skill is 100% or more; under the SRD their tests are automatic criticals and are not rolled.
A skill only modified up to 100%, including through temporary effects, does not make a Master.

**Critical success**:
The best result of a successful test.
_Avoid_: crit (in UI text)

**Fumble**:
The worst result of a failed test.

**Difficulty level**:
A named modifier to a skill (Easy, Simple, Normal, Difficult, Hard) chosen by the Referee for a test.

## Rules customization

**Rule Option**:
A single world-wide switch or value that changes a core rule away from (or back to) the SRD, e.g. whether skills are
capped at 100%.
_Avoid_: house rule, variant, customization, setting

**Rules Preset**:
A named bundle of Rule Option values; "OpenQuest SRD" is the default, "Custom" is any combination that matches no
named preset.
_Avoid_: ruleset, rules mode
