# vapicuno: "ADV Teambuilding: Concepts of Offense" (v3, Oct 2023)

A 128-slide guide, written for the 2021 meta and updated after CALLOUS Invitational VII (2023). Its own disclaimer: the ideas are opinion and depend on the metagame. This doc is a digest in my own words. The original PDF lives with the user.

Why it matters here: the guide's philosophy is close to this project's (question the standard, exploit trends, value set choices relative to alternatives, use surprise). Several of its ideas translate directly into engine features (see "For the engine" at the end).

## 1. Philosophy
- **Lose to learn.** Try "wrong" plays and teams. A loss shows exactly when an idea fails, and a win disproves a paradigm. Question everything: hax, T1 sacrifices, move choices, EVs, common sequences.
- **Exploit trends.** Most sets are only good in a given metagame, and move sequences follow trends too.
- **Value is relative.** Don't ask "is MixTar good vs TSS?"; ask "how is MixTar different from UDTar?" and weigh the trade-offs of every choice.
- **Turn common thinking on its head.** For example, use Magneton with special offense to free up moveslots; use CB Metagross *with* Magneton so Skarmory stays in and gets trapped; use Double Spikes on Smeargle HO to win even faster.
- **Maximise upside.** A Bo3 only needs a 67% win rate. Having an edge in several matchups at the cost of losing badly to one is good. Being far behind on T1 is acceptable.
- **Antifragility.** Fragile teams have bottlenecks (Pert as the only physical check, Pursuit TTar as the only Gengar answer) and rely on chains of events. Antifragile teams have several imperfect answers per threat and several paths to victory, and they *benefit* from variance by clicking attacks (15% crit/status chances add up).

## 2. Disruption
Disruption is stopping the opponent's Pokémon from fulfilling its role.
- **Generic game plans:**
  - Balance: chip by hitting and switching out, pivot defensively, then clean.
  - Offense / bulky setup: break walls or trap, set up, sweep.
  - Defensive: one impenetrable wall.
- **Balanced teams** (the most common style; usually one role per Pokémon, e.g. Spikes balance = TTar, Spiker, physical wall, special wall, support, cleaner) are hard to beat when all six function. Their weakness is **no role redundancy**: sleep or KO Swampert in a TSS and DD TTar may sweep.
- **Offensive disruptors** (they disrupt defensive plans):
  - Trappers.
  - Explosion / Self-Destruct / Endeavor: remove a role, force chip on Rock/Steel types, end the turn to deny recovery or setup.
  - Sleep: early game for pivot-based mixed offense, late game for trade-based offense. Use sleep turns for high-tempo moves, not Leech Seed.
  - Taunt: blocks phazing, recovery, status, Spikes.
  - Toxic: disrupts checks when unexpected (Metagross Toxic on non-Refresh Pert or Zapdos) and forces Natural Cure mons out.
  - Rapid Spin: decides matchups; use it to support bulky offense vs stall.
  - Speed Pass: beats revenge killers and gets CMers past Dugtrio.
  - Paralysis: full-para breaks recovery users; forced para (T-Wave Gyara, Stun Spore Breloom) disables revenge killers.
  - Knock Off.
- **Defensive disruptors** (they disrupt offense):
  - Wish, phazing, status, Intimidate.
  - Fast physical offense: CB Aero/Mence/Flygon cut Celebi pass chains and beat SubCM Jirachi/Celebi; Mach Punch stops DD TTar.
  - "Sequence disruptors": Flygon ignores Spikes/HP Grass wallbreaking; Moltres shields physical walls from Metagross and Blissey from Gengar's WoW; Zapdos/Jolteon draw in special walls instead of physical breakers.
- **Deception and ambiguity:**
  - Unexpected moves: Lum TTar with Ice/Grass/EQ/FP.
  - Forced scouting: unrevealed HP Rock Gyarados still EQs TTar even with Celebi around.
  - Exploiting respect: Liechi/Salac DD TTar while everyone expects Lum; Jolly DD TTar that Dugtrio fears is bulky.
  - Role redundancy hides sets: CB Meta + Magneton; Forre + Claydol; double HP Grass or double HP Ice.
  - Disguising setup as hit-and-run: an unrevealed Aero/Zapdos/Flygon Subs on a predicted sacrifice; DD FP TTar DDs on Skarm's Protect.
  - Baiting wrong sacrifices: sleep-sac Pursuit TTar while Gengar is unrevealed.
  - Deception works best under **high pressure** (no time to scout), with **unrevealed** teammates, and with **versatile** Pokémon (an unrevealed Jirachi with only TBolt/HP Grass still scares Mence out for fear of Ice Punch). It works better on offense than balance.

## 3. General principles of offense
- **Tactical offense** (Spikes balance, Drypass/Wishpass to fighters or CBers) is pivot-based and needs a solid defensive backbone and type synergy. Sequences end in loops; you win with more Pokémon left by out-predicting. It's easier to build and reuse, but easier to scout, and gains come slowly.
- **Strategic offense** (ZapDug special offense, DD spam, Smeargle offense) is built on trapping, trades or momentum, and can get away with a weaker backbone. It uses disruption and ambiguity. Sequences end in trades; you win with the *right* Pokémon left. It's harder to build and fails if the opponent knows the plan, but the gains are bigger.
- Two strategies:
  - **Divide and conquer:** split the team so separate threats beat separate matchups. Pokémon that fill the same function rarely appear together, so attack each one with its own threat.
  - **Overloading:** pile pressure on the physical side, the special side, or specific checks until they crack (physical offense, Magneton offense, special offense, Spikes HO).
- **Physical vs special asymmetry in ADV:** physical walls don't heal well; special walls heal and wall well. Physical offense is slower (the fast ones are choice-locked); special offense is faster apart from CMers. So most breaking happens on the physical side, through trappers, through Spikes, or by forcing special walls out.

## 4. Divide and conquer: backbone triangles
You divide **cores**, not single Pokémon. Jirachi beating Milotic doesn't solve Milotic + Dugtrio + Claydol. Disruption (e.g. sleeping Claydol) lets fewer resources dismantle a core. Sets can be divided too: Aero/Taunt Rock Gyara splits Drill Peck Skarm from Toxic Skarm.

**Physical (Water) backbones**, with "Revenge" (TTar, Mence, Starmie, Dugtrio) at the top corner:
- **SkarmPert (TSS):** weak to Fire/Grass, Toxic, offensive Waters.
- **MiloDugDol** (Milotic/Dugtrio/Claydol; Refresh Pert and Suicune sit here): weak to hard-hitting STAB, Ice/Electric, Calm Mind, Snorlax; easy targets for Metagross Explosion and Meteor Mash boosts; lack of Ice Beam can be exploited.
- Don't over-invest in bulky wallbreaking that then loses to sweepers or revenge killers. Dugtrio traps physical attackers more easily when they're used as pivots.
- Also: fighters/Flygon as Rock resists; Mence+Meta cores are handled by this framework, but it needs prediction; Zapdos/Moltres check Metagross.

**Special backbones**, with the same "Revenge" corner:
- **Blissey:** weak to Fighting and bulky physical attackers (especially with Baton Pass), RestTalk Suicune, offensive Pert, SpD Dugtrio.
- **Distributed SpD cores** (Zapdos/Celebi/Jirachi): weak to Fire/Ice, offensive CM, offensive Starmie/Suicune, DD Mence. They usually come with Dugtrio counterplay.
- Dugtrio traps CMers.
- Also: TTar checks Electrics and CMers; Snorlax works without sand; Skarm checks CMers; Heracross/Jolteon/Flygon all threaten special attackers.

## 5. Overloading
**The Goldilocks theorem (the guide's key idea).** A lure must be just strong enough against its target. Too strong and the target switches out; too weak and nothing breaks. **Plan for the lowest damage your moveset does among all likely switch-ins; that Pokémon is your real target.**
- Drill Peck/HP Fighting Zapdos ends up luring **Swampert**, not TTar or Blissey. If HP Fighting KOs those, you're already winning.
- Slapping Zapdos on a team that's weak to Skarmory doesn't help, because Zapdos never gets to hit Skarm. Give the attackers or special walls more punch vs Skarm instead (e.g. Leech Seed + HP Fire Celebi).
- HP Grass Metagross *looks* like a Pert lure, but after Protect reveals HP Grass, Skarm comes back in, so its real target is **Skarmory**.
- Focus Punch TTar may break Skarm teams better than Fire Blast because it's harder to pivot around.

**Overloading Skarmory.** Good Skarm chippers hit it moderately hard with no easy pivot, ignore Toxic, resist Drill Peck, switch in well under Spikes, and ideally deny free Wish turns. Candidates: Heracross, Breloom, Medicham, Hariyama (Focus Punch / Knock Off / Spore); Focus Punch Lum TTar; HP Grass Metagross (Leftovers or CB); mixed Jirachi; TBolt/Flamethrower + Toxic Blissey; offensive Pert; offensive SubPass Vaporeon; Leech Seed + HP Fire Celebi and Venusaur.

**Overloading physical walls with setup sweepers.** DD users (Mence, Gyarados) and CM users (Celebi, Jirachi) share the same checks: physical TTar, Metagross, Snorlax, and surprisingly Blissey. So they break those walls *for each other*. Other chippers that help: Endeavor Pert, offensive Curse+Boom Snorlax, mixed Jirachi, (Sub)Seed Celebi, mixed TTar, Spikes+Boom Cloyster.

**Overloading hoverers** (other than Skarm):
- Groups with similar defensive roles: [Mence, Gengar, Gyarados], [Moltres, Zapdos], [Claydol, Flygon], [Aerodactyl].
- Shared weaknesses: Pursuit-able; chipped by fighters, Celebi, MixMence/Charizard and Metagross; fast but frail; take full sand damage and aren't CB users; tend to invite Explosions from mons strong vs grounded Pokémon (Claydol, Cloyster, MixMeta); easy to chip, hard to remove; weak to Starmie.
- Overloaders: Medicham, Hariyama, Heracross, Breloom, Salamence, Celebi, Metagross, Charizard, Tyranitar, Claydol, Cloyster.

**Trapping + breaking the same target isn't waste.** Once the trap target is gone, the breaker's damage lands on the *next* check. Magneton removing Skarm lets CB Meta explode on TTar/Meta/Waters for DD sweepers. Magneton + Pursuit TTar let CB Medicham focus on Pert and Metagross, which in turn lets DD Brick Break Mence target Blissey.

## 6. Momentum
Momentum means keeping up pressure and taking time away from the opponent, sometimes at the cost of a sacrifice. Better offenses therefore *look* less consistent and have apparent "defensive holes", because defensive roles turn into counter-offensive ones. Attacking instead of pivoting also moves luck in your favour: in a Zapdos mirror, clicking TBolt instead of pivoting to TTar is roughly a 30% swing in crit/para chances.
- **Uses:**
  - Control the tempo: turn a high-risk, high-return spot into a low-risk sure gain (early Zapdos-vs-Mence pivots into Metagross-vs-special-wall).
  - Reverse damage (booms, Salac).
  - Force trades that lead to a winning endgame even when the opponent has a potential sweeper.
  - Defend against setup (Fighting coverage stops DD TTar from reaching +2).
- **Three core concepts:**
  - *Reversal:* feed off damage. Torrent/Blaze, Endeavor, Salac (+Endure; Spikes can activate EndPert's Salac), DD while tanking a hit.
  - *Neutralisation*, the get-out-of-jail cards: Explosion / Self-Destruct / Destiny Bond, revenge killing (Dugtrio is the foolproof one; Moltres shreds offense and vice versa), sleep, an Intimidate sacrifice vs DDers, a Spikes sacrifice to steal a turn.
  - *Maintenance*, always one turn ahead: DD/CM, Baton Pass, Sub+Seed, setup-prevention moves (Fighting coverage for DD TTar, Roar until sacrificed), Curse on offensive Pert so Starmie and Suicune can't exploit its passivity.

## 7. Example teams in the guide
**"Double Ice" mixed offense** (vapicuno; topped the ladder from below 1500; he rates it about 7/10):
- Venusaur @ Leftovers, Overgrow, Timid, 8 HP / 192 SpA / 56 SpD / 252 Spe, IVs 2 Atk / 30 Def: Sleep Powder, Leech Seed, Hidden Power [Ice], Giga Drain.
- Charizard @ Leftovers, Blaze, Hasty, 4 Atk / 252 SpA / 252 Spe: Fire Blast, Brick Break, Beat Up, Hidden Power [Ice].
- Gyarados @ Leftovers, Intimidate, Jolly, 24 HP / 252 Atk / 232 Spe: Dragon Dance, Taunt, Earthquake, Hidden Power [Rock].
- Salamence @ Leftovers, Intimidate, Adamant, 252 HP / 88 Atk / 44 Def / 56 SpD / 68 Spe, IVs 30 SpA / 30 SpD / 30 Spe: Hidden Power [Flying], Earthquake, Rock Slide, Dragon Dance.
- Metagross @ Leftovers, Clear Body, Naughty, 248 HP / 140 Atk / 60 SpA / 60 Spe: Explosion, Hidden Power [Grass], Meteor Mash, Earthquake.
- Jirachi @ Leftovers, Serene Grace, Modest, 252 HP / 80 SpA / 176 Spe, IVs 2 Atk / 30 SpA: Substitute, Calm Mind, Thunderbolt, Hidden Power [Grass].

Points the guide makes about it:
- Four Pokémon "don't touch Skarmory". Instead, sleep and pressure make the balanced teams around Skarm uncomfortable, so Skarm gets overloaded.
- Charizard's Fire Blast + Beat Up + HP Ice cover the three main Wish users (Jirachi, Blissey, Mence).
- Venusaur walls the Ice-Beam-less Waters. HP Ice twice removes opposing Mence, whose Intimidate hurts the team's DDers.
- The bulky DD Mence survives Rock Slide (~93%) and Ice Punch and OHKOs max-HP TTar at +2. On this team it beats MixMence because forcing sequences set up DD Gyara better than wide coverage does.
- Venusaur's lead plays: vs TTar, Sleep then Giga Drain; vs Skarm, Sleep until it hits, then Charizard; vs Zapdos, HP Ice (don't Sleep); vs Metagross, switch to Charizard; vs Mence, HP Ice.

**Roselia offense** (the guide's step-by-step example; used by SEA at CALLOUS Inv VI):
- Zapdos @ Leftovers, Pressure, Lonely, 252 Atk / 72 SpA / 184 Spe: Hidden Power [Fighting], Drill Peck, Thunderbolt, Thunder Wave.
- Roselia @ Leftovers, Natural Cure, Calm, 252 HP / 84 Def / 116 SpD / 56 Spe, 0 Atk IVs: Spikes, Stun Spore, Aromatherapy, Leech Seed.
- Tyranitar @ Leftovers, Sand Stream, Adamant, 252 HP / 68 Atk / 20 Def / 168 Spe: Dragon Dance, Double-Edge / Hyper Beam, Rock Slide, Earthquake.
- Swampert @ Leftovers, Torrent, Quiet, 252 HP / 88 Def / 96 SpA / 32 SpD / 40 Spe: Earthquake, Hydro Pump, Ice Beam, Curse.
- Gengar @ Leftovers, Levitate, Timid, 168 HP / 164 SpD / 176 Spe, 0 Atk IVs: Ice Punch, Will-O-Wisp, Thunderbolt, Taunt.
- Metagross @ Leftovers, Clear Body, Adamant, 252 HP / 148 Atk / 108 Spe: Agility, Meteor Mash, Earthquake, Rock Slide.

**Agility Pass Zapdos → Rest offensive Suicune** (the "harder example", built during the BP suspect test; it reached #4 on the ladder):
- CB Gengar lead (Brick Break, Explosion, Destiny Bond, Hypnosis) to lure and explode on Zapdos.
- Lum TTar (Ice Beam, HP Grass, EQ, Focus Punch) to lure the Ground-types.
- HP Grass Metagross with Explosion as the physical pass recipient (Marowak noted as an alternative).
- Leech Seed + 3 attacks Celebi (HP Fire, Giga Drain) as glue vs Blissey.
- Max Modest Agility/Sub/BP/TBolt Zapdos and Rest offensive Suicune.

Other teams referenced: pokepast.es/8acaea68f5542963 (vapicuno 2019, divide and conquer), pokepast.es/212afd9c22137d6f (Hclat, SPL 2021, overloading hoverers for Reversal Scizor + Starmie), pokepast.es/ea74262205422c17 (vapicuno, triple DD vs Starmie). Replays: smogtours-gen3ou-574537, -537302, -448398; gen3ou-1319647516.

## 8. Step-by-step teambuilding (the guide's method)
1. Pick a **concept** to build around (lead, midgame or endgame). What are its unique properties?
2. Pick a **lead (A)** to support it.
3. Sketch an **endgame concept** (it firms up during steps 4–6).
4. A breaks some Pokémon (**X**) and is useless against others (**Y**).
5. Add **B** to exploit X by *overloading*, thinking about what comes next and the endgame.
6. Add **C** to beat Y *and its cores* by *divide and conquer*.
7. Repeat 4–6 with B and C as the new A.
8. Refine sets and spreads, covering weaknesses through **momentum and deception** rather than more defence, and make sure there's enough **disruption**.

## 9. How to learn from a replay
1. Jump to the last turn: read the sets and the **endgame Pokémon**.
2. Watch the game's shape (order of reveals, chip and faints). Does it lead to that endgame?
3. Zoom in on anything strange ("how did this beat Blissey?") and name the tool used: deception, overloading, divide and conquer, disruption or momentum.

The guide's worked examples come from CALLOUS Invitational VII (2023), where SEA and Mana placed 1st and 2nd runner-up with mostly strategic offense:
- Mana vs Jester (R5G2): Pursuit TTar's "useless" EQ chipped Blissey into DD Brick Break Mence range, which is the Goldilocks theorem at work. Magneton + Suicune removed Skarm and Gengar, which pointed Medicham's and Curselax's damage at Pert.
- SEA vs robjr (R6G1): a "wasted" CB Meta Explosion on Magneton still paid off. Toxic Zapdos kept switching in to Toxic Blissey and force switches. A surprise Adamant Brick Break Mence KO'd Blissey. SEA clicked 10 attacks in 31 turns to robjr's 1 non-Seismic Toss attack: luck favours the side that attacks.

## For the engine (ideas this guide suggests)
- **Goldilocks lure scoring (M2):** for any set, compute damage against each *likely switch-in* (from usage checks and teammates), find the one taking the least, and label it the set's real target. This is a direct, computable version of the guide's key rule, and it fits the Set Lab's "usual answers" model.
- **Backbone classification:** tag field teams as SkarmPert / MiloDugDol / Blissey / distributed SpD, and score a concept against each corner (divide and conquer) rather than against single Pokémon.
- **Role-redundancy check (antifragility):** flag roles covered by only one member (single physical check, single Gengar answer, etc.).
- **Team Workshop flow:** the 8 steps above map onto the Workshop: concept → lead → endgame → X/Y split → overload partner → divide-and-conquer partner → repeat → refine.
- **Shared-check finder:** find threats whose check lists overlap (DD and CM users share TTar/Meta/Lax/Blissey) so one can break walls for the other.
- **Tactical vs strategic label** for a team, which affects what the score should reward (Pokémon left vs the right Pokémon left).
