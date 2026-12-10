# ADV OU Archetypes, Cores & Threat Roles

Sources:
- vapicuno's "ADV OU Teambuilding Strategy: Archetypes and Cores, a Data-Driven Approach" (Smogon forums thread 3654874), with input from UD and Gacu. Archetypes come from fuzzy spectral clustering of a private team sample. "Confidence" (0–1) measures how strongly a set belongs to an archetype; "frequency" is its share of that sample.
- The Smogon ADV Threatlist article (an older, RS-era piece). It's useful for roles; the sets in it can be dated.
- Not captured: vapicuno's Offense Teambuilding Guide v3. It's a PDF (`2023_ADV_teambuilding_vapicuno_v3.pdf`, linked in post #37) and couldn't be read from the web. To include it, attach the PDF in a chat.

The archetype data predates the current "slop" (TTar/Pert/Mence/Registeel) trend, which shows up in the Oct 2026 usage snapshot.

## Archetypes

### 1. Milotic/Celebi Stall/Balance
- Core: Milotic (11.6% frequency, 0.97 confidence) + Recover Celebi (including HP Grass Recover).
- Variants: Offensive Balance (Heracross, Magneton, Flygon, Porygon2, Metagross, Tyranitar); Curselax Setup (Snorlax, Magneton, Dugtrio, Metagross); Spikes Stall (Skarmory, Claydol, Dugtrio, Metagross, Magneton, Tyranitar, Donphan).
- Roles: Milotic and Celebi wall and recover. Magneton or Claydol handles Spikes. Dugtrio traps TTar and Magneton. Pursuit TTar removes Gengar. Porygon2 traps Dugtrio so Heracross can come in.
- Weak to: CM sweepers (Celebi, Jirachi, Raikou, Suicune), DD TTar, Spikes chip.

### 2. Magneton Offense
- Core: physical attackers that Skarmory would wall, plus Magneton to trap and remove Skarmory.
- Members: Snorlax, Salamence, Magneton, Metagross, Gyarados, Heracross, Aerodactyl, Tyranitar, Swampert.
- Confidence: Atk/SpD EQ Snorlax 0.93, DD Mence 0.93, HP Grass Magneton 0.88 (HP Fire Magneton is common but only 0.33).
- Roles: HP Grass Magneton is preferred because Swampert is otherwise a problem. Snorlax is the special wall and Swampert is the glue. Claydol is a niche Rock resist. SD-pass Celebi is a sub-style.
- Weak to: Skarmory→Dugtrio or HP Fire Magneton double switches; Forretress.

### 3. SkarmBliss TSS ("Big 5")
- Core: Tyranitar, Skarmory, Blissey, Swampert, Gengar, plus a cleaner (Starmie/Moltres/Zapdos). Flygon or Claydol fill in.
- Roles: Skarmory sets Spikes. Blissey is the special wall and Swampert the physical wall. TTar runs four attacks to punish switches into Spikes. Gengar blocks spin. Starmie, Moltres or Zapdos cleans.
- Stats: Whirlwind Skarm 18.3% frequency; Blissey 0.74–0.84 confidence; Protect Pert 0.59; Moltres 0.34.
- Variants: Claydol replacing Gengar, partnered with Rest Zapdos. Offensive Skarmbliss: Taunt Skarm with Metagross, Breloom, Venusaur, Hariyama, mixed Zapdos and Endeavor Pert. Flygon replaces Pert on Moltres builds.
- Countered by: Magneton + Claydol, Destiny Bond Gengar, mixed offense.

### 4. Spikeless (/Mixed) Offense
- Plan: wallbreakers early, cleaners late.
- Members: Metagross, Tyranitar, Salamence, Swampert, Zapdos, Snorlax, Jirachi, Heracross.
- Confidence: CB Metagross 0.96, HP Grass DD TTar 0.97, Fire Blast Mence 0.89, Sub Pert 0.75, HP Grass/Thunderbolt Zapdos 0.64.
- Roles: wallbreakers; lures (Zapdos baits special walls); cleaners (DD Mence, DD HP Bug TTar, CM Jirachi, Aerodactyl).
- Sub-styles: Special Spikeless (Ludicolo, Kingdra, Explosion Gengar); Stallbreaking (Marowak, SD Heracross, Rest Gyarados, Suicune); Momentum (CM+BP Celebi, Agility+BP Zapdos, Sub+BP Vaporeon, Breloom, Charizard).
- Weak to: special Spikes offense, Natural Cure walls.

### 5. Porygon2
- Core: Porygon2 traces Arena Trap and traps Dugtrio, which frees Heracross, Jirachi, Celebi, Raikou and Metagross/TTar.
- Confidence: HP Fire Celebi 0.98, HP/Def Toxic P2 0.98, Protect Jirachi 0.51, Suicune 0.29.
- Variants: Offensive (Heracross, Metagross, TTar, Jirachi, Celebi); older CM spam (Dugtrio, Explosion Gengar, Regice, CM+BP Celebi).
- Roles: P2 fully walls DD Mence and pivots into Jolteon and Aerodactyl.
- Weak to: Moltres.

### 6. Pursuit Tyranitar
- Core: Pursuit TTar (24.5% frequency, 0.90 confidence). Players usually think of it as an enabler, but the clustering shows strong synergies.
- Members: Tyranitar, Aerodactyl, Forretress, Blissey, Venusaur, Skarmory, Swampert, Magneton, Flygon, Breloom.
- Roles: Pursuit removes Gengar, chips choice-locked Mence and Aero, and scares off Zapdos. Aerodactyl, Flygon, Gyarados, Venusaur, Breloom and Forretress benefit.
- Weak to: Moltres, SpD Gengar, Dugtrio double switches.

### 7. Special Spikes Offense (Spikes Stack)
- Core: fast, non-boosting special attackers plus Spikes.
- Members: Cloyster, Jolteon, Gengar, Metagross, Skarmory, Tyranitar, Zapdos, Moltres, Starmie, Jynx.
- Confidence: SpA/Spe Gengar 0.93, SpA/Spe Focus Punch Pert 0.68, HP Grass Jolteon 0.98, Cloyster 0.98.
- Roles: Cloyster, Gengar (spinblock) or Taunt Skarm set Spikes. Jolteon checks special attackers. Zapdos spreads Thunder Wave. Pert is the glue, Starmie cleans, and Jynx leads. Sub-style: Skarmory + Jolteon TSS.
- Weak to: Claydol (beats double Electrics); spin Starmie (vs Moltres builds).

### 8. Dugtrio Stall (/Balance)
- Core: Band Dugtrio (18.7% frequency, 0.92 confidence).
- Members: Dugtrio, Suicune, Zapdos, Jirachi, Claydol, Skarmory, Blissey, Gengar, Milotic, Tyranitar, Hariyama.
- Roles: Dugtrio removes TTar, Heracross, Metagross and Celebi. Sunny Day resets sand, which makes Rest Suicune and Rest Zapdos sturdier. CM Jirachi gets free setup. Hariyama can replace Dugtrio.
- Weak to: Snorlax, Heracross and other Fighting types (including Salac Heracross), Cloyster, Refresh Claydol.

### 9. Spinner / Magneton Balance / Bulky Offense
- Lineups: Bulky Setup Balance (Claydol, Starmie, Suicune, Snorlax, Mence, Celebi, Magneton, Dugtrio, Metagross, Jirachi, Zapdos); Balance with an immediate offensive threat (Mence, TTar, Claydol, Magneton, Blissey, Celebi, Skarm, Metagross, Pert, Jirachi); Bulky Offense with Spikes control (Claydol, Magneton, Gyarados, Mence, Metagross, Snorlax, Celebi, Suicune).
- Endgame win conditions: Rest Suicune (0.83) and Curse Snorlax (0.78). Both stay out of early chip so they arrive at full HP.
- Support: Dugtrio traps TTar/Metagross and resets weather. Claydol spins, pivots and checks TTar. Magneton traps Skarm/Forre/Metagross, resists Rock and can run Rain Dance. Starmie brings speed plus Psychic or T-Wave for Gengar. Celebi is special glue with Leech Seed. Defensive Metagross or Wish Jirachi keeps the endgame Pokémon healthy.
- Weak to: opposing Snorlax; Heracross and Fighting moves when Skarm is the only physical wall; Wish Blissey + Skarm (when Claydol has no Magneton); a well-timed Explosion on Claydol; CB Mence and CB TTar; bulky spikeless offense. It does well against Electric Spikes offense and TSS.

## Synergy (high-scoring trios from UD/vapicuno tables)
| Core | Score | Note |
|---|---|---|
| SD-pass Celebi / Atk-Spe RS Explosion Claydol / HP-Spe HP Grass Metagross | 4.38 | rare (2 teams), Magneton likely |
| HP-Spe Rest Gyarados / SpA-Spe HP Grass Magneton / Steelix | 2.95 | few shared weaknesses |
| HP-SpA Magneton / Milotic / HP-SpD Curse Snorlax | 2.66 | trap + Curse |
| SpA-Spe HP Grass Jirachi / Atk-SpD DD Mence / Atk-Spe HP Grass DD TTar | 2.61 | offense |
| Donphan / HP-SpA Magneton / Milotic | 2.56 | stall |
| Blissey / RS Explosion Claydol / Vaporeon | 2.46 | |
| HP-SpD HP Grass Recover Celebi / HP-SpA Magneton / Milotic | 1.91 | 7 teams, usually with Claydol |

## Anti-synergy (pairs that almost never appear together)
- Band Dugtrio + Band Metagross: Dugtrio removes threats for special offense, while physical offense just overpowers them.
- Skarmory + Snorlax: the two want different game speeds; sand and Spikes wear Snorlax down.
- Milotic + Band Metagross, and Milotic + Zapdos: also a pace mismatch, since Milotic wants bulky partners.
- Jolteon + Pursuit TTar: overlapping roles and different game speeds.
- Magneton + Band TTar: without Leftovers TTar suffers from Spikes, so Claydol is the better partner.
- Gengar + Magneton: redundant, since both keep Spikes up.
- Forretress + Skarmory: redundant, two Spikers.

## Threat roles (ADV Threatlist; older article)
| Pokemon | Role | Sets/moves noted | Answers noted |
|---|---|---|---|
| Aerodactyl | cleaner, revenge killer | CB Rock Slide | frail |
| Blissey | special wall, cleric, setup bait | T-Wave, Toxic, Wish, CM | worn down by Seismic Toss, Ice Beam |
| Breloom | sleep inducer | Spore, Focus Punch, Sub, Leech Seed, SD | Focus Punch resists |
| Celebi | utility tank, passer, attacker | Leech Seed, Perish Song, CM, BP, Psychic, Giga Drain | Dugtrio, Houndoom Pursuit, Magneton+Dugtrio, Suicune Ice Beam |
| Claydol | spinner, screens, anti-stall | Rapid Spin, Reflect, Light Screen | immune to Spikes and sand |
| Cloyster | Spikes, spinner | Spikes, Spin, Explosion, Ice Beam | low HP/SpD; escapes Magneton |
| Dugtrio | trapper, revenge killer | Arena Trap | Porygon2 (Trace) |
| Dusclops | spinblocker, staller | WoW, Shadow Ball, Pressure | Pursuit (Houndoom, TTar), sand/Spikes, CM Suicune/Jirachi |
| Flygon | physical attacker, Electric counter | EQ/Rock Slide, HP Bug, Fire Blast | HP Ice from Electrics |
| Forretress | physical wall, spinner, Spikes | Spikes, Spin, Explosion, EQ | Fire, EQ, phazing, Magneton, Gengar |
| Gengar | special attacker, spinblocker | Giga Drain, WoW, Hypnosis, Taunt, Destiny Bond, Explosion, Perish Song | Pursuit, RestTalk Magneton, Dusclops, Starmie, Metagross Psychic |
| Gyarados | DD sweeper | DD, Roar, T-Wave | Skarmory (#1), P2 Thunderbolt |
| Heracross | CB / Salac attacker | Megahorn, Sub, Salac | Skarmory, Dugtrio |
| Houndoom | Pursuit trapper | Pursuit, HP Grass, WoW, Counter | Dugtrio, bulky Waters (not Pert), Gyarados, Mence HP Ice |
| Jirachi | CM sweeper, support | CM, Thunder/Thunderbolt, elemental punches, Wish, Light Screen | Dugtrio, Magneton+Dugtrio, CB Aero/Mence (HP Flying, Rock Slide) |
| Jolteon | passer, Roar, Wish | BP, Roar, Wish | passive damage, status, long games |
| Magneton | trapper, RestTalk | Magnet Pull | Cloyster escapes |
| Medicham | CB sweeper | Focus Punch, Bulk Up, Recover, BP | Focus Punch can OHKO Skarm |
| Metagross | Explosion, cleaner | Explosion, Meteor Mash, HP Grass/Fire, ThunderPunch, Psychic, Pursuit | Milotic, Pert, Forre, Skarm, Dugtrio |
| Milotic | bulky Water, status sponge | Hypnosis, Recover | |
| Porygon2 | Dugtrio killer, Dragon check | Trace, Thunderbolt, Ice Beam, Recover, T-Wave, Toxic, Sharpen, Return | |
| Raikou | fast CM sweeper | CM, Thunderbolt, HP Grass/Ice | Dugtrio, Aero |
| Regice | special wall, BoltBeam | Ice Beam, Thunderbolt, Explosion, Focus Punch | Blissey, Snorlax, Regice, Suicune |
| Salamence | DD sweeper, tank | DD, Wish, Intimidate | bulky Waters with Ice Beam, P2, HP Ice |
| Skarmory | physical wall, Spikes, phazer | Spikes, Whirlwind, Roar | Gyarados, Magneton, Fire, Medicham Focus Punch, ThunderPunch Metagross |
| Slaking | CB attacker | CB Shadow Ball | Protect / fast Sub |
| Snorlax | Curse sweeper, special wall | Curse, EQ, Shadow Ball, Fire Blast, Self-Destruct | Gengar (vs no-Shadow-Ball sets), Metagross/TTar/Jirachi (vs Shadow Ball), Celebi Leech Seed, sand |
| Starmie | spinner, special attacker | Spin, T-Wave, Recover | deters Gengar |
| Suicune | CM wall/sweeper | CM, Roar, Reflect, Sub | Snorlax Roar, Blissey, Regice; Dusclops is setup fodder |
| Swampert | TTar answer, attacker | EQ, Surf, Hydro Pump, Endeavor | HP Grass (TTar, Houndoom, Metagross) |
| Tyranitar | DD / CB sweeper | DD, CB, Rock Slide, Fire Blast, Pursuit, HP Grass | Pert, Flygon, Houndoom, Dugtrio |
| Umbreon | Mean Look passer | Mean Look, BP, Curse, Charm, Wish | Taunt (Gyara, Gengar), Sub users |
| Vaporeon | Wish passer | Wish, Toxic, Acid Armor | TTar Rock Slides, status |
| Zapdos | RestTalk, mixed, lead | Rest, Sleep Talk, Metal Sound, Drill Peck, Thunderbolt, Agility | Magneton (partial) |
