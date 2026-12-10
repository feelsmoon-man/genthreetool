# ADV (Gen 3) Mechanics & Tools Reference

Source: DkKoba's Mechanical Differences cheatsheet (Smogon "ADV OU Metagame Discussion" thread 3687814, post #101, last edited Sep 2023). These rules drive the engine's damage calc and battle logic. The section "Verified against Showdown's Gen 3 code" below checks them against what the ladder actually runs, and lists what the reasoning engine doesn't account for yet.

## Global
- **Weather from abilities is permanent** until replaced. Tyranitar (Sand Stream) is the only legal weather setter in OU.
- **Category comes from type (no physical/special split).** Physical: Normal, Fighting, Poison, Ground, Flying, Bug, Rock, Ghost, Steel. Special: Fire, Water, Grass, Electric, Ice, Psychic, Dragon, Dark.
- **No team preview.** Opposing Pokémon are revealed only when they switch in.
- **Item pool:** viable items are Choice Band, Leftovers, pinch berries (Salac/Liechi/Petaya, etc.), Lum and Chesto Berry, type-boosting items, and White Herb (niche, for Overheat).
- **Burn** deals 1/8 max HP per turn. **Paralysis** quarters Speed.
- **Critical hits:** 1/16 chance, 2× damage. They ignore the attacker's stat drops and the defender's boosts.
- **Steel resists Ghost and Dark** (until Gen 6).

## End of turn
- If a Pokémon faints to self-inflicted or passive damage (Explosion, recoil, Rough Skin, confusion), the turn ends immediately. End-of-turn effects resolve after the replacement comes in.
- If both players switch and the first switch causes a KO, the second switch is cancelled.
- Overlapping end-of-turn effects resolve in Speed order (the full order is in a pastebin linked from the post).

## Moves, Pokémon, abilities
- **Sleep Talk quirk:** verified in Showdown's Gen 3 code: turns spent using Sleep Talk/Snore right before switching out are added back to the sleep counter on switch-out, so Sleep Talk-then-switch doesn't run sleep down. Non-Rest sleep lasts 1–4 turns; Rest lasts exactly 2.
- **Blizzard** is not guaranteed to hit in Hail.
- **Explosion/Self-Destruct** halve the target's Defense, which effectively doubles their power (nerfed in Gen 5).
- **Knock Off** is 20 BP and disables the item rather than removing it (Thief can't take a disabled item).
- **Rapid Spin** is 20 BP and clears only the user's side. There is no Defog.
- **Hidden Power:** type set by IVs, effectively 70 BP. Mirror Coat fails against HP of a special type, and Counter always works because HP counts as Normal (physical) for those checks.
- **Volt Absorb** blocks only Electric attacks, not Thunder Wave. Ground types are still immune to T-Wave.
- **Toxic** is a TM that nearly every Pokémon learns.
- **Power differences:** some moves are weaker than in later gens (Future Sight, Outrage). Brick Break is the main Fighting move (no Close Combat yet).
- **Truant:** Slaking switching in on the same turn another Pokémon faints to passive damage gets its Truant counter ticked.
- **Sturdy** blocks only OHKO moves (it doesn't work like Focus Sash).
- **Grass types** are NOT immune to powder moves (Spore, Sleep Powder). Their only immunity is Leech Seed.

## Tools (for use outside the program)
- Showdown damage calc, ADV mode: https://calc.pokemonshowdown.com/?gen=3 (teams can be imported at the bottom).
- Showdex (Chrome extension): the Smogon calc inside Showdown battles.
- Beat Up damage calc (Google Sheet; save a copy). Beat Up works differently in Gen 3, and the main calc can't handle it.
- Replay Scouter: https://fulllifegames.com/Tools/ReplayScouter/ shows what an opponent tends to bring, from their username and gen3ou replays.

## Code sources for the engine
- Pokémon Showdown simulator: the official https://github.com/smogon/pokemon-showdown (the user-linked ButterfishGames fork is from 2019, reference only). Data: `data/pokedex.ts`, `data/learnsets.ts`, `data/moves.ts`, `data/abilities.ts`, `data/items.ts`, `data/typechart.ts`; Gen 3 overrides in `data/mods/gen3/` (moves, items, abilities, formats-data/tiers, conditions, scripts, rulesets); format rules in `config/formats.ts`.
- Smogon damage calc: https://github.com/smogon/damage-calc. Gen 3 damage formula in `calc/src/mechanics/gen3.ts`; Gen 3 species/moves/items in `calc/src/data/`; Smogon analysis sets in `src/js/data/sets/gen3.js` (exported to `tools/workbench/data/calc-sets-gen3.json`).
- Other mechanics write-ups: Smogon "Mechanics differences between generations" (thread 3668073, post 8553246) lists the Gen 3 move/ability/item differences.

## Verified against Showdown's Gen 3 code (2026-11-30)
Checked by reading (not running) smogon/pokemon-showdown at commit 118e8f7: `config/formats.ts`, `data/rulesets.ts`, `data/mods/gen3/*` and the Gen 4 code Gen 3 inherits. This is what the ladder actually runs.

**Gen 3 OU rules on Showdown:** Standard (Sleep Clause Mod, Switch Priority Clause Mod, Species, OHKO, Evasion Items/Moves clauses) + One Boost Passer Clause, Accuracy Trap Clause, Freeze Clause Mod, Speed Pass Clause. Banned: Ubers, Smeargle + Ingrain, **Sand Veil, Soundproof, Quick Claw**, Assist, Swagger, Baton Pass + Block/Mean Look/Spider Web.

**Corrections to the notes above**
- Sleep Talk: sleep lasts 1–4 turns (Rest: exactly 2). Turns spent using Sleep Talk/Snore right before switching out are added back on switch-out, so Sleep Talk-then-switch does not run the counter down.

## Mechanics the reasoning engine doesn't account for yet
Ordered by how much they can change its conclusions. **All 19 rows are now in the engine** (rows 1–6 in v0.4, rows 7–19 in v0.5, both 2026-11-30). How the v0.5 rows are modeled, and their limits:
- 7 Wish: noted as healing the receiver 50% of *its own* max HP; the wisher's self-recovery still counts as 50%. Not simulated turn by turn.
- 8 Intimidate: applied to your pivots' incoming physical hits (marked "(Int)") and to opposing Intimidate switch-ins in Goldilocks; Clear Body/Hyper Cutter/White Smoke block it. Physical sweepers list the Intimidate users that weaken them.
- 9 Paralysis: a paralyzed attacker's expected damage × 3/4 (plus Speed ÷4).
- 10 Secondary effects: shown on move labels (Serene Grace doubles); 30%+ status side effects (Body Slam, Thunder, Sludge Bomb) are evaluated like status moves.
- 11 Sleep: Rest-only walls (no Sleep Talk) count as broken by a likely 2HKO, since they sleep exactly 2 turns; sleep moves are labeled 1–4 turns.
- 12 PP/Pressure: shown on breakers whose move has 8 or fewer uses left (PP Ups counted; Pressure halves).
- 13 Counter/Mirror Coat: a hit that doesn't OHKO a Counter/Mirror Coat user and would get KO'd by the doubled return isn't counted as breaking it, and makes that foe a stopper for a sweeper.
- 14 Priority: priority OHKOs count as removers; sweepers list foes whose priority move can revenge-kill them.
- 15 Pinch berries: Salac/Liechi/Petaya/Ganlon/Apicot on a set with Substitute or Endure count as a +1 boost (end of turn, at ≤25% HP, so 25% hits stop it).
- 16 Contact abilities: shown on move labels (Static/Flame Body/Poison Point 33%, Effect Spore 10%, Rough Skin 1/16).
- 17 Crits: in expected damage (1/16 chance, ×2, ignoring the defender's boosts, via Smogon's crit calc).
- 18 Screens: with your own Reflect/Light Screen, the Defence section lists extra pivots (and flags threats with Brick Break); in opponent-team mode, an "Under their screens" section shows your damage through their screens.
- 19 Switching: noted (faster Pokémon switches first; Pursuit fails if its user is asleep or frozen). "Engine" = `tools/workbench/src/vapi.js` v0.3. Damage numbers come from Smogon's calc, which already handles the damage formula, type-based categories, Explosion, burn, Guts, weather/screens/crits when asked.

| # | Mechanic (Gen 3, Showdown) | What the engine does now | Effect on its conclusions |
|---|---|---|---|
| 1 | **Taunt lasts 2 turns** (`duration: 2`) | Assumes Taunt blocks recovery/phazing for the whole fight | Overrates Taunt sweepers vs Recover/Rest walls. The wall must fall within ~2 turns of Taunt. |
| 2 | **Focus Punch (−3 priority) fails if the user is hit first** | Treats it as a freely usable 150 BP move | Overrates Focus Punch "breakers" (e.g. TTar Focus Punch 92% on Blissey). It only lands on a predicted switch, behind a Substitute, or vs. a non-attacking target. |
| 3 | **Sandstorm: 1/16 per turn** to non-Rock/Ground/Steel (no Rock SpD boost in Gen 3); TTar is on ~66% of teams | No weather in the engine's calcs | Leftovers holders in sand net 0 instead of +6%. Recovery math (56%/turn) and KO counts are too generous to walls; sand also chips your own team. |
| 4 | **Spikes: 1/8, 1/6, 1/4** of max HP on switch-in (1–3 layers); Flying/Levitate immune; Rapid Spin clears only the user's side; Ghosts block spin | Ignored | Every pivot costs HP; overload and "chips but it outheals" math should add Spikes for the walls being forced in and out. |
| 5 | **Accuracy** (Hypnosis 60, Thunder 70, Will-O-Wisp/Stun Spore/Sleep Powder 75, Hydro Pump 80, Fire Blast/Megahorn/Meteor Mash/Toxic 85, Rock Slide/Leech Seed 90) | Everything hits | Overrates Hydro Pump/Fire Blast/Megahorn breakers and low-accuracy status. |
| 6 | **Toxic counter resets on switch-in** (stays poisoned, damage restarts at 1/16); Natural Cure cures it fully | Toxic = flat 12.5%/turn | Overrates Toxic vs walls that pivot out; matches vapicuno's "Toxic forces Natural Cure mons out". |
| 7 | **Wish heals half of the *recipient's* max HP**, at the end of the next turn | Counted as the wisher's own 50% recovery | Undercounts Wish passing (Jirachi/Blissey keeping teammates healthy). |
| 8 | **Intimidate on switch-in** (−1 Atk; fails if the target is behind a Substitute) | Not applied to pivots | Undercounts Salamence/Gyarados as pivots into physical threats; overcounts your own physical attackers vs opposing Mence. |
| 9 | **Paralysis: 25% full-para chance** (plus Speed ÷4) | Only the Speed drop | Undercounts T-Wave/Stun Spore value and Body Slam/Thunder side effects. |
| 10 | **Secondary effects:** Body Slam/Thunder 30% par, Rock Slide 30% flinch, Sludge Bomb 30% psn, Crunch/Shadow Ball 20% SpD −1, Meteor Mash 20% Atk +1, Psychic 10% SpD −1, Ice Beam/Ice Punch 10% freeze (20% thaw per turn; Freeze Clause Mod), fire moves 10% burn | Ignored | Small per hit, but they decide long games (e.g. Body Slam Snorlax spreading para). |
| 11 | **Sleep: 1–4 turns, Rest exactly 2, Sleep Clause Mod** | Sleep = a disabled Pokémon, no turn count | Can't tell a Rest wall's free turns or how long a sleeper is out. |
| 12 | **PP and Pressure** (PP-maxed: Giga Drain/Hydro Pump/Fire Blast/Explosion 8, Soft-Boiled/Rest 16, Recover 32; Pressure doubles PP use; Zapdos, Suicune, Moltres, Raikou all carry it) | Ignored | Misses stall plans that win on PP (e.g. Pressure + Protect vs Hydro Pump). |
| 13 | **Counter/Mirror Coat (−5 priority)**: Counter answers physical moves *and Hidden Power*; Mirror Coat answers special moves except Hidden Power | Counter does nothing | Field Registeel carries Counter: physical attackers into Registeel are worse off than the engine says. |
| 14 | **Priority:** Fake Out/Mach Punch/Extreme Speed +1 (Fake Out isn't contact in Gen 3), Protect +3, Endure +4, Roar/Whirlwind −6 | Priority only listed in the disruption inventory | "Outspeeds and OHKOs" ignores revenge-killers with priority (Mach Punch Breloom, Extreme Speed). |
| 15 | **Pinch berries (Salac, Liechi, Petaya…) activate at the end of the turn** | Items other than Leftovers/Choice Band/Lum barely modeled | Salac Heracross/Endure, Salac Swampert sets aren't evaluated. |
| 16 | **Contact abilities:** Static/Flame Body/Poison Point 1/3, Effect Spore 10% (sleep/par/poison), Rough Skin 1/16 | Ignored | Matters mostly for Breloom's Effect Spore vs contact attackers. |
| 17 | **Critical hits:** 1/16, ×2, ignore the attacker's drops and the defender's boosts | Ignored | Setup walls (CM Suicune, Curse Snorlax) are less safe than the engine says. |
| 18 | **Brick Break shatters Reflect/Light Screen** (even through a Substitute) | Screens ignored in team reasoning | Screens teams can't be evaluated yet. |
| 19 | **Switching:** on double switches the faster Pokémon switches first (Switch Priority Clause Mod); a Pursuit user that is asleep or frozen doesn't intercept | Pursuit modeled as a flat hit on a switching target | Minor. |
