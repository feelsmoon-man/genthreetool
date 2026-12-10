# Gen 3 Game Data (from Showdown) — Dataset Notes & OU Format Rules

## What it is
Gen 3 game data, taken from the official **smogon/pokemon-showdown** repo (commit `118e8f7`, 2026-11-28) by `tools/extract-gen3.js`. The script **reads the data files as text and parses them; it never runs Showdown's code.** It applies Showdown's mod chain (base → gen8 → gen7 → gen6 → gen5 → gen4 → gen3) itself, which yields the real Gen 3 values.

To regenerate it, shallow-clone smogon/pokemon-showdown and run `node tools/extract-gen3.js <showdown-dir> <out-dir>`. The extracted JSON is not stored in the project because it's large and can always be rebuilt. The program build bundles it.

**Validation (2026-11-28).** `tools/crosscheck-calc.js` compares the data against **smogon/damage-calc**'s own ADV tables (commit `f3931a7`). All **392/392 species** match on base stats, types and first ability, and all **370/370 moves** match on BP and type. The only extras in the calc are 3 CAP moves, which aren't part of Gen 3.

Spot checks also pass: pre-Gen 6 stats (Pikachu Def 30, Alakazam SpD 85, Butterfree SpA 80), no hidden abilities, Crunch drops SpD, Explosion 250, Knock Off/Rapid Spin 20, Hypnosis 60% accuracy, Steel resists Dark and Ghost, no Fairy type.

**Fork note.** The user-linked fork ButterfishGames/Pokemon-Showdown was last updated **May 2019**. Use the official repo for data; the fork is fine as a code reference only.

## Files produced (`gen3-*.json`, plus everything combined in `gen3-data.json`)
| File | Content |
|---|---|
| species | 392 entries (#1–386 + Deoxys-Attack/Defense/Speed + Castform-Sunny/Rainy/Snowy). num, name, types, baseStats, abilities (Gen 3 slots only), weightkg, gender, prevo/evos, eggGroups, **tier** (Gen 3 formats-data), eventOnly |
| learnsets | Gen 3 sources only. Codes: `3M` TM/HM, `3T` tutor, `3L<lvl>` level-up, `3E` egg, `3S<n>` event #n, `3V` virtual console. A source inherited from a pre-evolution has an `@prevo` suffix (e.g. Salamence DD = `3S1`, `3E@bagon`) |
| eventData | Gen 3 event distributions per species (level, moves, shiny, IV/nature limits), used to check legality of event-only moves |
| moves | 354 moves + 16 Hidden Power types. Type, **category derived from type** (the Gen 3 split), BP, accuracy, PP, priority, target, flags, secondary effects, boosts, status, recoil/drain/heal, multihit, etc. `customLogic` names the Showdown hooks where the behaviour lives in code (the engine must implement those itself) |
| abilities | 76 Gen 3 abilities with Gen 3 descriptions |
| items | 128 items from Gen ≤3, with descriptions; `customLogic` as above |
| typechart | `typechart[defender][attacker]` = multiplier, 17 types |
| hpIVs | IV patterns for each Hidden Power type |
| natures | 25 natures with +/− stats |

Moves flagged `customLogic` that matter most for the calc: Hidden Power (type and BP from IVs; BP 30–70), Knock Off, Focus Punch, Rapid Spin, Baton Pass, Sleep Talk, Explosion/Self-Destruct (the Gen 3 Defense-halving is in the damage formula), Beat Up, Counter/Mirror Coat, Seismic Toss/Night Shade, Endeavor, Reversal/Flail, Low Kick, Pursuit, Magnitude, Present, Return/Frustration.

## Gen 3 tiers (Showdown formats-data)
- **Uber (banned from OU):** Mewtwo, Mew, Wobbuffet, Wynaut, Lugia, Ho-Oh, Latias, Latios, Kyogre, Groudon, Rayquaza, Deoxys (all formes).
- **OU (30):** Charizard, Dugtrio, Magneton, Cloyster, Gengar, Starmie, Gyarados, Jolteon, Aerodactyl, Snorlax, Zapdos, Moltres, Forretress, Heracross, Skarmory, Blissey, Raikou, Suicune, Tyranitar, Celebi, Swampert, Breloom, Medicham, Flygon, Claydol, Milotic, Salamence, Metagross, Registeel, Jirachi. "(OU)" (low-usage OU): Porygon2, Regice.
- **UUBL (41):** Venusaur, Kadabra, Alakazam, Machamp, Slowbro, Dodrio, Exeggutor, Marowak, Weezing, Rhydon, Chansey, Jynx, Tauros, Vaporeon, Articuno, Dragonite, Typhlosion, Crobat, Espeon, Umbreon, Steelix, Scizor, Ursaring, Houndoom, Kingdra, Donphan, Smeargle, Miltank, Entei, Sceptile, Blaziken, Linoone, Ludicolo, Swellow, Gardevoir, Slaking, Hariyama, Zangoose, Armaldo, Dusclops, Regirock.
- Everything below Uber (UU, RU, NU, PU, ZU, NFE, LC) is legal in OU; the tier only shows usage level.

## [Gen 3] OU format rules (Showdown `config/formats.ts`)
- **Ruleset:** Standard + One Boost Passer Clause + Accuracy Trap Clause + Freeze Clause Mod + Speed Pass Clause.
- **Standard (Gen 3)** = Standard AG (Obtainable, HP Percentage Mod, Cancel Mod, Endless Battle Clause) + Sleep Clause Mod, Switch Priority Clause Mod, Species Clause, Nickname Clause, OHKO Clause, Evasion Items Clause, Evasion Moves Clause. Gen 3 has no team preview.
- **Banlist:** Uber tier, Smeargle + Ingrain, Sand Veil (so Dugtrio must use Arena Trap), Soundproof, Quick Claw, Assist, Baton Pass + Block, Baton Pass + Mean Look, Baton Pass + Spider Web, Swagger.
- **What each clause does:**
  - Sleep Clause Mod: you can't put more than one opposing Pokémon to sleep at a time.
  - Freeze Clause Mod: same limit for freezing.
  - Species Clause: one of each species per team.
  - OHKO Clause: bans Fissure, Guillotine, Horn Drill, Sheer Cold.
  - Evasion Items: bans Bright Powder and Lax Incense.
  - Evasion Moves: bans Minimize and Double Team.
  - Switch Priority Clause Mod: on a double switch, the faster Pokémon switches first.
  - One Boost Passer Clause: a Baton Passer can't have more than one way to boost its stats, and the team can have at most one Baton Passer that can boost.
  - Speed Pass Clause: no Baton Pass user that can boost its own Speed.
  - Accuracy Trap Clause: no guaranteed accuracy-dropping moves on a Pokémon that also has a trapping move or ability.
