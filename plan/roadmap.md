# Gen 3 OU Team Builder: Roadmap & Spec

## Vision
A **theorycrafting workbench** for ADV OU that I explore alongside. Its focus is **weird sets**: unusual moves, EV spreads and roles on any Pokémon, common or not. It also explores **any team concept I can think of**: mechanics (burn stall, Pressure stall, Explosion offense, 4 phazers), restrictions (monotype) and themes (an in-game NPC's team). Underused Pokémon are welcome too. The tool finds ideas and backs them with numbers; I test them, steer and reject. Nothing is expected to be right on the first try. The game is too complicated for that, so the tool is built for iterating.

The test is real ladder games: original ideas that actually win.

## Core principles
- **Data-driven, no AI inside.** The program runs only on data I control: the Showdown data files, usage snapshots and my own notes. Every fact and every number it shows can be traced to a file. Nothing depends on an AI's knowledge or on usage limits.
- **Claude works outside the program.** Brainstorming, interpreting results, turning my notes into data and rules, and writing the code happen in this project's chats.
- **Exploration, not one-shot output.** Every idea is something to poke at: change a move, lock a teammate, ask "what if", see the numbers update.
- **Weird sets are the main event.** A strange set on a popular Pokémon counts as much as a strange Pokémon.
- **Concepts are open-ended.** There's no fixed list of team types; any idea can be expressed as rules the engine works with.
- **Explain why.** Every suggestion shows the numbers behind it, plus a comparison with the standard option.
- **Usage data describes the opponents, in two ways:**
  1. The ladder field: what I'll face, how often, with which sets.
  2. **What opponents expect from me.** Without team preview, players react to the standard set. Knowing what they expect and how they respond (their usual switch-ins and checks) is what makes a surprise set work.
- **Usage data never decides my own team.** Looking "standard" counts for nothing.
- **My notes are the experience layer.** Per-Pokémon notes (`pokemon/`) and concept notes (`concepts/`) cover how games actually go, which the numbers can't. The program shows them alongside the numbers.
- **Success means winning games.** Inside the tool that's the matchup score against the field; outside it, real ladder results.

## Delivery: a single file
- The program is **one `.html` file** that I open in my browser on my PC. Offline, no account, no install, mine to keep.
- **The data is built into the file.** Showdown data, the usage snapshot and my notes are packed in when Claude builds a new version. Updating = Claude rebuilds the file from the latest project docs and sends me the new version.
- **Data drop-in (later):** the file can also load a new usage snapshot or data file from my PC directly, so a monthly refresh doesn't need a rebuild.
- **My saved work (teams, concepts, notebook) lives in a save file.** "Save" downloads a `.json` file; "Load" opens it. The browser's own storage is used only as a convenience, because it can be wiped or tied to one browser. Keeping the save file in a backed-up folder protects my work. Program updates never touch the save file.
- **Versions:** each build is named with its version and date (for example `adv-workbench-v0.3-2026-11-30.html`), so an older version can always be reopened.

## How to rebuild (for Claude)
1. Shallow-clone smogon/pokemon-showdown and run `node tools/extract-gen3.js <showdown-dir> <out-dir>` to get `gen3-data.json` (reads the files; never runs Showdown's code). Optionally check it with `tools/crosscheck-calc.js` against a smogon/damage-calc clone.
2. Shallow-clone smogon/damage-calc. Compile `calc/src` (excluding `src/test`) to CommonJS with the TypeScript compiler (module commonjs, target es2019, noEmitOnError false). Then pack it: `node tools/workbench/pack-calc.js <compiled-dir> smogon-calc.bundle.js "<version (commit)>"`. The packer makes one documented change to their `index.js` (a script-tag workaround that loops forever under a module loader).
3. Copy `tools/workbench/` and run `node build.js <gen3-data.json> <version> <out.html> <smogon-calc.bundle.js> "<calc label>"`. Since v0.3 the build also packs `data/calc-sets-gen3.json`, `src/vapi.js`, `src/method.js` and `src/workshop.js`.
4. Test: `node test/calc.test.js <gen3-data.json> <smogon-calc.bundle.js>` (Showdex numbers through the engine; editor stat formulas vs Smogon for every Pokémon), `python3 test/page_test.py <out.html> <shots-dir>` (Set Lab, headless Chrome) and `python3 test/workshop_test.py <out.html> <shots-dir>` (Team Workshop: plan, use a top-5 alternative, reject, export, open in Set Lab, reload). The user agreed (2026-11-29) to running Smogon's calculator code in the workspace for testing.

## Main features

### 1. Set Lab (flagship)
Pick any Pokémon.
- **Profile:** typing, stats, abilities, full Gen 3 learnset, speed tiers against the field.
- **The standard set and its usual answers:** what opponents expect, and which Pokémon they normally switch in to handle it.
- **Lure and anti-check sets:** move choices that beat those usual answers. Example shape: "the usual answer to X is Y; Y loses to move Z, which X can learn."
- **Real target (Goldilocks check):** for any set, the likely switch-in that takes the *least* damage from it, which is what the set actually ends up hitting (from vapicuno's guide; see `reference/vapicuno-offense-guide.md`).
- **Unexplored moves:** moves in its learnset that are rarely or never used, with what each would actually do against the field.
- **EV spreads built from benchmarks:** outspeed X, survive Y's attack, Spikes/Leftovers maths.
- **Free editing:** change anything and every calculation updates.
- **My notes** for that Pokémon shown alongside.

### 2. Concept Lab
Build any team idea from **rules**, using a rule builder (menus and fields, no free-text interpretation).

Kinds of rules:
- **Requirements:** "at least [4] members with a move in [Roar, Whirlwind, Haze]", "at least [3] members with [Will-O-Wisp]", "every member has a move in [Explosion, Self-Destruct]".
- **Restrictions on the pool:** "type = [Water]" (monotype), "exclude [Tyranitar]", "usage under [5]%".
- **A fixed or themed roster:** a saved list of Pokémon (for example an in-game NPC's team, stored as a data file), with slots allowed or not allowed to be swapped.
- **Goals the score rewards:** for example PP stalling, Spikes + phazing, 1-for-1 trades that open a path for a sweeper.
- **Strictness:** each rule is either hard (must hold) or soft (preferred, with a penalty in the score if broken).

Then:
- **Every Pokémon and set that fits the rules,** found from abilities and learnsets, popular or not.
- **What the concept is weak to in the ladder field:** the field threats the team can't handle, also grouped by backbone type (SkarmPert, MiloDugDol, Blissey, distributed SpD).
- **Saved concepts:** rules can be saved and reused, next to my notes in `concepts/`.
- **Feeds into the Team Workshop.**

### 3. Niche Finder
For underused Pokémon: what does it measurably do that the field doesn't (speed tiers, resistances, matchups, unique moves or abilities), and how does it compare with the closest popular alternative? Shows the numbers, even when they say "nothing".

### 4. Team Workshop (first version in v0.3)
Build a team around a set, niche or concept, together:
- The tool works out what the star or concept needs (obstacles to remove, weaknesses to cover) and ranks teammates for each need by score, while keeping the concept's rules.
- Guided flow based on vapicuno's method: concept → lead → endgame → what the lead breaks (X) / can't touch (Y) → partner to overload X → partner to beat Y and its cores → repeat → refine.
- I lock, reject or swap any slot; the tool re-plans around my choices.
- "What if" questions, for example "what if I drop the spinner?" or "what if I relax the monotype rule for one slot?", show the matchup changes.
- A running score against the field, a list of its hard matchups, and a flag for roles covered by only one member.

### 5. Lab Notebook
Every idea, set and team version gets saved with notes. After ladder games I log what happened; those notes feed the next round of ideas and fixes to the scoring.

### 6. Showdown import/export
Throughout.

## Engine pieces
- Full Gen 3 data: stats, types, abilities, learnsets, moves (from Showdown's files)
- Gen 3 damage calculator (type-based physical/special split, sand, Spikes, items, abilities)
- Ladder field + "expected set / usual answers" model from the usage snapshot
- Speed tier and EV benchmark solver
- Search over movepools and spreads for lure/anti-check options
- Rules engine: requirements, pool restrictions, fixed rosters, goals; hard vs soft rules
- Mechanic search: find every Pokémon with a given ability, move, move type or typing
- Scoring formula with weights I can tune (field threats beaten, weighted by usage and danger; speed tiers; role coverage; shared weaknesses; rule penalties)
- Explanations generated from the numbers (for example "2HKOs Skarmory, avg 54%; outspeeds 6 of the top 20 threats")
- Legality checks
- Save/load to a `.json` file

## Project layout
- `plan/roadmap.md`: this doc
- `metagame/`: usage snapshots (one per month), plus `archetypes-and-cores.md` (team styles, synergy, threat roles)
- `reference/`: `gen3-data.md` (dataset notes, tiers, OU format rules), `speed-and-benchmarks.md` (speed tiers, magic numbers), `adv-mechanics.md` (Gen 3 mechanics, tools, code sources), `vapicuno-offense-guide.md` (offense teambuilding concepts, example teams, step-by-step method)
- `tools/`: `extract-gen3.js` (builds the Gen 3 data JSON from a Showdown checkout without running its code), `crosscheck-calc.js` (checks it against smogon/damage-calc)
- `tools/workbench/`: the program's source. `src/calc.js` (editor stat formulas, Hidden Power, speed), `pack-calc.js` (packs Smogon's damage calculator into one browser script), `src/field.js` (top-30 field sets from the usage snapshot), `src/app.js` (Set Lab UI), `src/vapi.js` (vapicuno-style team reasoning), `src/method.js` (the guide's step-by-step method), `src/workshop.js` (Team Workshop UI), `src/builder.js` (score-based builder, experimental), `src/shell.html` (page and styles), `build.js` (packs one offline HTML file), `data/calc-sets-gen3.json` (Smogon analysis sets), `test/` (calc, engine and headless-browser tests)
- `notebook/ladder-log.md`: my ladder games, lessons and patterns
- `pokemon/<name>.md`: my notes per Pokémon (template: `pokemon/_template.md`)
- `concepts/<name>.md`: my notes per team concept (template: `concepts/_template.md`)
- Viability list: still to come
- Rosters (for example NPC teams): still to come

## Milestones

### M0: Data (mostly done)
- [x] Metagame snapshot, Oct 2026: `metagame/adv-ou-2026-10.md`
- [x] Showdown Gen 3 data: species, learnsets, events, moves, abilities, items, type chart, natures. Extracted from smogon/pokemon-showdown and checked against damage-calc (392/392 species, 370/370 moves match). See `reference/gen3-data.md`
- [x] Archetypes, cores, synergy and threat roles: `metagame/archetypes-and-cores.md`
- [x] Speed tiers and magic numbers: `reference/speed-and-benchmarks.md`
- [x] Mechanics differences: `reference/adv-mechanics.md`
- [x] Current tier list and ban list (in `reference/gen3-data.md`)
- [x] vapicuno's Offense Teambuilding Guide v3: `reference/vapicuno-offense-guide.md`
- [x] Damage engine: Smogon's damage calculator (@smogon/calc, MIT), bundled into the program since v0.2; reproduces Showdex on 6 real-battle cases (it's the same engine). An earlier hand port (v0.1) was retired.
- [ ] Viability list (which Pokémon count as usable in OU)
- [ ] Per-Pokémon notes
- [ ] Concept notes
- [ ] Usage stats "checks and counters" section, if available (Oct 2026 only lists them for Blissey and Skarmory)
- [x] My own teams: playing vapicuno's Roselia Offense and Double Ice to start; games logged in `notebook/ladder-log.md`

### M1: Set Lab basics (v0.2 delivered 2026-11-29: `adv-workbench-v0.2-2026-11-29.html`)
- [x] Data layer (all 386 Pokémon + formes, Gen 3 learnsets with sources, moves, items, abilities)
- [x] Damage via Smogon's calculator: my moves → each top-30 field set, and the field's standard moves → me; weather, Spikes, screens, crit, Intimidate, Pursuit on a switching target; KO chances including Leftovers, weather and Spikes; hover shows Smogon's full calc line
- [x] Speed tiers vs the field (standard spreads, plus +1 DD and +2 Agility users)
- [x] Free set editing: item, ability, nature, EVs, IVs, Hidden Power type, boosts, status, current HP, moves (from the learnset)
- [x] Showdown import/export (single set or whole team)
- [x] Save file (download/open `.json`), browser autosave as a convenience, saved-sets library, notes per Pokémon
- [x] Light legality check: EVs, learnset, bans, egg/event-move warnings (not full breeding-chain checks)
- [x] "What opponents expect" card: standard set, usual teammates, listed checks
- [ ] **Done when:** the profile and calculations for a Pokémon I know well match my understanding (my verdict pending)
- Known limits: field sets are assembled from the most-used pieces, not real teams; legality doesn't trace breeding chains.
- History: v0.1 used a hand port of the Gen 3 formula; v0.2 switched to Smogon's engine (same numbers on all tests, plus Leftovers/weather/Spikes in KO chances and full edge-case coverage).

### Reasoning engine: "think like vapicuno" (v0.6, 2026-11-30)
- Instead of one team score, the engine reasons with vapicuno's named moves, all computed from sets + data + Smogon's calc + the field: **Goldilocks** real targets (switch-ins judged on the set opponents *expect*, damage from the set you *actually* run, so lures show up), **overloading** (walls that must answer several of your threats, and their combined chip), **next-target chains** (who your threat hits once Explosion/trapping/a fast KO removes the first answer), **divide and conquer over backbones** (SkarmPert, Mono-Water/MiloDugDol, Blissey, distributed special walls, physical walls, hoverers), **setup sweepers** (what they beat after DD×1 / CM×2, what stops them, and which teammate breaks those stoppers), **defensive pivots** and a **disruption inventory**.
- **v0.2 (2026-11-30)** added Gen 3 Beat Up, Taunt vs passive walls, field second sets (10 common variants), an "expected set" switch-in model, Explosion scored separately and less overload noise.
- **v0.3 (2026-11-30)** added a status model (burn, paralysis, sleep, Toxic, Leech Seed; type/ability immunities; Lum, Substitute, Natural Cure, Rest, Guts, Marvel Scale, Synchronize), recovery vs chip (a wall healing ~56%/turn is only "broken" by more than that, counting the attacker's own Toxic/Seed/burn), "answers" (pivots that 2HKO back, minus those a Will-O-Wisp burn neuters), status that stops each sweeper, slow sweepers that set up while taking hits and then OHKO, Pursuit on a switching target, and an **opponent-team mode** (`--vs opponent.txt`).
- **v0.4 (2026-11-30)** added Gen 3 mechanics checked against Showdown's code (`reference/adv-mechanics.md`): Taunt lasts 2 turns (a Taunt sweeper must 2HKO inside the window), Focus Punch only counts on a predicted switch or behind a Substitute, sandstorm chip (assumed up on the ladder; Leftovers nets zero), Spikes on every switch-in (counted in Goldilocks and overloading), accuracy (damage is expected damage), and Toxic resetting / Leech Seed ending when the target switches.
- **v0.5 (2026-11-30)** added the rest of the Gen 3 mechanics list: Intimidate on switch-in, Wish to the receiver, paralysis turn loss, secondary effects and contact abilities on move labels, Rest's 2 sleep turns, PP under Pressure, Counter/Mirror Coat, priority revenge-killers, pinch berries, crits in expected damage, screens/Brick Break, switching notes. No scorecard verdict changed.
- **v0.6 (2026-11-30)**, after the Milotic/Celebi archetype showed the defence model was built for offense: **walls** (a switch-in that heals more per turn than the threat deals, with Wish counted properly), **trapping as an answer** (Arena Trap / Magnet Pull users that catch and KO a threat), and a **threat check**: every threat set (field, second sets, and Smogon's analysis sets from the calc) judged after it sets up, against outspeed-OHKO, priority, answers, walls, phazing (Roar moves last), status, and traps, with Taunt blocking walls/phazers/status for its 2 turns.
- **First sequencing step (2026-11-30): wear down, then trap.** A trapper that can't KO a target at full health still removes it once the rest of the team has worn it down: the best hit a teammate lands, one turn of its Toxic/Seed/burn, and sand, capped at 60%, with one recovery allowed between two trapper hits. Used by the engine's removal lists and the method builder (worth 0.8 of a clean removal). The method builder's step 6 now also counts only what a pick *adds* over the team's other non-core members (divide and conquer, not two Pokémon for the same wall). Result: CurseLax around Milotic/Celebi now picks **Dugtrio** to finish Registeel/Jirachi/Metagross (was #14), giving Milotic / Celebi / Snorlax / Charizard / Dugtrio / Skarmory; Dugtrio rose to #3 for stall. Magneton stays outside the top 5 (it doesn't outdamage Registeel's healing even after chip).
- **Graded against vapicuno's own worked examples** (`tools/workbench/test/*-scorecard.md`):
  - Double Ice: 13 of 17 matched, 4 partly, 0 missed (v0.4: 2-turn Taunt means Taunt Gyarados no longer beats Milotic/Suicune; v0.2–0.3 was 14/3/0, v0.1 11/5/0).
  - Agility Pass Zapdos → Suicune: 8 of 11 matched, 3 partly (v0.4 counts Meteor Mash's 85% accuracy; illegal today under Speed Pass Clause, which the engine flags).
  - Roselia offense: 7 of 15 matched, 8 partly, 0 missed (v0.2 was 5/8/1 with 1 out of scope; status fixed the miss).
  - Mana vs Jester (CALLOUS VII replay, opponent-team mode): 8 of 10 matched, 1 partly, 1 out of scope (deception).
  - Where the guide or a replay doesn't give spreads, sets are filled from **Smogon's analysis sets in the damage calc** (`tools/workbench/calc-sets.js`, data in `tools/workbench/data/calc-sets-gen3.json`: 250 OU sets for 106 Pokémon). Known moves are kept; the best-matching named set supplies the rest; ties are flagged.
  - **Builders (2026-11-30)**: a score-based builder (`src/builder.js`) and a method builder that follows the guide's steps 4–8 (`src/method.js`), both tested by building the three Milotic/Celebi archetypes and comparing with vapicuno's pools (`test/build-milocebi-summary.md`, `test/method-*.md`). The method builder produces teams that make sense in the guide's terms (overload X, beat Y and its cores) and explains every pick with its top five alternatives.
  - Milotic/Celebi archetype (vapicuno + UD, three lineups): 19 of 30 matched, 10 partly, 1 missed (v0.5 baseline: 9/12/9). Choice lock added after review: a Choice Band threat locked into what it picked against your other Pokémon can be switched into by a member that resists all those locks (Jirachi on CB Aerodactyl). The earlier four examples kept every verdict.
  - Meta drift shows up usefully: e.g. Registeel, not Swampert, is now the real Goldilocks target for DP/HP Fighting Zapdos; today's Mence carries Brick Break on 76% of sets.
- **Some "lost" matches are corrections:** v0.2–0.3 agreed with vapicuno partly because they overrated Taunt and ignored accuracy.
- **Every item on the mechanics list is now modeled** (see `reference/adv-mechanics.md` for how, and the limits: e.g. Wish and sleep are noted, not simulated turn by turn).
- **What's left is mostly sequencing:** "chip it first, then the lure finishes it" for breakers (trappers are done), lead and switch order, who gets removed before whom. Also: Toxic used against you (absorbers like Gengar/Steels), Stun Spore targets you survive but can't switch into freely, and turn-count effects (sleep turns, Rest).
- **Also possible with the calc sets:** a "load analysis set" picker in the Set Lab, and using them to sanity-check the field's assembled sets.
- Code: `tools/workbench/src/vapi.js`; run with `node test/vapi_run.js <gen3-data.json> <smogon bundle> <paste.txt> [out.md] [--vs opponent.txt]`. Method builds: `node test/method_run.js <gen3-data.json> <smogon bundle> <offense|curselax|stall> <out.md> <pool>`.

### v0.3 program (2026-11-30): `adv-workbench-v0.3-2026-11-30.html`
- **Team Workshop tab** (switch with the Set Lab / Team Workshop buttons in the header). Runs the method builder inside the page, a few candidates at a time so the page stays responsive (about 5 s for a full plan in Chrome).
  - **Core:** 1–3 starting sets, picked from Smogon's analysis sets or My sets.
  - **Archetype:** Offensive balance (overload X, beat Y, repeat), CurseLax setup (Curse Snorlax, then beat its stoppers twice, then refine), Spikes stall (a Spiker, beat what undoes it, refine twice). If the core already holds the concept (e.g. Snorlax), that member is the concept and the slot becomes a normal pick.
  - **Each step** shows what it is about (X: switch-ins hurt but not broken; Y: what the focus can't touch), the pick with its reasons, and the top 5 with scores and expandable reasons.
  - **Use** any top-5 option: it is pinned and the steps after it are re-planned around it. **Pin/Unpin** the engine's own pick. **✕** rejects a Pokémon everywhere (undo from the Rejected list).
  - **Candidates:** Smogon analysis sets with a minimum usage (default 1%), optionally plus My sets.
  - **Team report:** threats nothing checks, threats with no answer/wall/trap, expected Spikes layers on your side; export the team as a Showdown paste, open any member in the Set Lab, or save the six sets to My sets.
  - Workshop choices (core, archetype, pins, rejections) are kept in the browser and in the save file.
- **Not yet in the Workshop:** the full engine report for a pasted team (vapi_run's report), opponent-team mode, custom plans, "what if" swaps.

### M2: Weird-set finding
- Standard set + usual answers, Goldilocks real-target check, lure/anti-check search, unexplored moves, benchmark EV spreads, generated explanations
- **Done when:** for test Pokémon, it surfaces sets I find genuinely interesting and the calcs hold up.

### M3: Team Workshop + Concept Lab
- [x] Guided method flow with lock (pin) / reject / swap from the top 5 and re-planning (v0.3)
- [ ] Rule builder and rules engine, concept → rules → candidates → team
- [ ] Paste-a-team report and opponent-team mode in the page, what-if swaps, single-answer (role redundancy) flags

### M4: Lab Notebook + ladder loop
- Saved ideas and versions, game logs, fixes to the scoring based on real results

### M5: Niche Finder + monthly refresh (data drop-in)

## Test cases (draft; swap in my own)
- Weird sets on common Pokémon: Salamence, Metagross, Swampert, Skarmory, Blissey, Gengar
- Underused Pokémon: Houndoom, Sceptile, Ludicolo, Cradily, Dusclops, Hariyama
- Concepts: burn stall, Pressure stall, Explosion offense, 4 phazers (Roar/Whirlwind/Haze), a monotype team, an in-game NPC's team
- Known-good weird teams to sanity-check the scoring: vapicuno's "Double Ice" mixed offense and Roselia offense (sets in `reference/vapicuno-offense-guide.md`)

## Decisions
- Personal use only; Showdown rules; Gen 3 OU only.
- **No AI inside the program.** It runs only on data I control; Claude helps from outside (ideas, interpretation, code).
- **Delivered as a single offline `.html` file** with data built in; saved work in a separate `.json` save file.
- Collaborative exploration over finished answers.
- Weird sets are the priority; concepts and weird Pokémon alongside.
- Concepts are built with a rule builder: editable hard/soft rules.
- Usage data = the opponents and what they expect from me; never a template for my team.
- Success = winning with original ideas, confirmed by ladder results.
- **No single team score.** Team judgement comes from the vapicuno-style reasoning engine, which is tested against his written analyses of real teams; a score only gets added if ladder results later support one.
- **Game data comes from the official smogon/pokemon-showdown repo**, extracted by reading its files, never running its code. The ButterfishGames fork was last updated in 2019 and is only a code reference.
