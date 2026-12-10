# Ladder data, first 8 games (2026-12-05)

The bot (bot/ladder.js) played the Gyarados team (Gyarados / Magneton / Blissey / Swampert / Gengar / Tyranitar) as bug-townie on the gen3ou ladder, using the reads player.

**Results:** 5 wins, 3 losses; rating 1000 → 1135 (peak 1151). It won against players rated about 1000–1100. It lost to irambolo (1250), egal1986 (1369) and d00d.

## Predicting the opponent (179 choices)

**The actual choice was often one the engine didn't know about.** Only 115 of 179 actual choices were among the options it was weighing:

- 19 were switches to a Pokémon not yet seen.
- About 45 were moves the guessed set didn't have.

**The engine's prediction was poor.**

- Its top prediction was right 30% of the time.
- The actual choice was among its predicted replies 74% of the time.
- Average log-likelihood of the actual choice: −3.49.

**It badly over-predicts switching.** Its top prediction was a switch 42 times, and they switched only 12 of those. Overall, they switched on 18% of turns and the engine expected 23%. "Predicted switch → they attacked" happened 30 times.

**They use status moves on a third of turns.** Of 179 choices: 88 attacks, 59 status moves (Protect, Substitute, boosts, Thunder Wave, Toxic, recovery), 32 switches.

**Refit on the base player's values** (115 choices, model p ∝ exp(v/T + s·switch) with a share e spread evenly):

| Model | Top-1 | Log-likelihood |
|---|---|---|
| Current engine (temp 15, eps 0.15, window 25) | 30% | −3.28 |
| Even over the options | — | −1.57 |
| Best fit: T 100, switch −1, e 0.02 | 46% | −1.35 |
| "Uses its best-valued move" | 45% | — |

The base player's values barely separate real players' choices (a near-flat temperature fits best). Real players switch about a third as often as their switch options' values suggest.

## Damage vs the calc

- **Their hits on us:** 77% inside the calc's range for the guessed set.
- **Our hits on them:** 62% inside. Their HP shows only in whole percents, and their EVs are guessed.

## Set guesses

**First guesses miss common sets.** With nothing revealed, the guess takes the first Smogon set listed, so Salamence was guessed as Mixed and showed Dragon Dance / Earthquake 3 of 4 games.

**Off-set moves seen:**

- Gengar: Destiny Bond ×2, Perish Song, Fire Punch
- Blissey: Counter, Flamethrower ×2, Heal Bell, Aromatherapy
- Dugtrio: Substitute / Protect / Toxic
- Swampert: Substitute / Endeavor
- Celebi: Calm Mind / Baton Pass / Giga Drain
- Snorlax: Shadow Ball

## Decision mistakes seen in the replays

1. **Explosion.** It switched Gyarados (the win condition) into a Choice Band Metagross, which exploded and took Gyarados with it (d00d, turn 2). The player leaves Explosion out of the opponent's predicted hit (bestHit skips SELF_KO), so switch-ins never account for it.
2. **Destiny Bond.** It attacked into Destiny Bond Gengar twice and lost Tyranitar (d00d turn 3) and Swampert (irambolo turn 30).
3. **Substitute/Protect stalling.** Gyarados and Swampert kept attacking into a Substitute / Protect / Toxic Dugtrio while poison, Leech Seed and sand drained them (egal1986).
4. **Staying in asleep.** A sleeping Gyarados with no Sleep Talk stayed in against Gengar and was KO'd (irambolo).
5. **Perish trap.** Blissey stayed in front of Misdreavus until Mean Look trapped it.
6. **Setup sweeper.** It switched passively while a Dragon Dance Tyranitar boosted twice.
7. **No team plan.** The bot doesn't know Gyarados is the win condition, or which teammate is assigned to each threat (Gengar → Suicune).
8. **Off-standard sets.** It attacked into Counter Blissey with Tyranitar.

## Next

- **Opponent model:** a switch penalty and a wider spread from the refit; set priors by usage instead of list order.
- **Engine:** count Explosion and Destiny Bond in the opponent's threats; handle sleep without Sleep Talk; handle Substitute/Protect stalls and damage over time; pass the team plan to the bot.

## What was changed (same day)

The engine and bot changes are listed in bot/README.md (version 2). Checks on the 8 recorded games use bot/replay.js, which re-plays the real positions:

**Prediction of their choices (160 choices):**

| Settings | Top-1 | Log-likelihood |
|---|---|---|
| First ladder settings | 31.3% | −3.41 |
| New settings | 34.4% | −2.72 |

- **Choices the engine could know about** (82, excluding moves it hadn't seen and switches to unseen Pokémon): log-likelihood −2.38 → −1.35, top-1 44% → 48%.
- **Fitted values:** temperature 60, switch −1, repeat +1 (they repeat their last move against the same Pokémon 37% of the time), even share 0.1, level-2 mix 0.5.

**The mistake positions:**

| Game | Turn | Was | Now |
|---|---|---|---|
| d00d | T2 | Gyarados in on Metagross | Swampert in (the win condition stays out of a likely Explosion) |
| irambolo | T29 | Sleeping Gyarados stays vs Gengar | Switches to Swampert |
| egal1986 | T10 | Blissey stays in front of Misdreavus | Switches to Magneton before Mean Look |
| egal1986 | T20+ | Keeps breaking the Dugtrio's Substitutes | Dragon Dance once its attacks have been absorbed, then switches out |
| d00d | T3 | Rock Slide into Gengar | Unchanged: Destiny Bond is a 12% reply there, and the KO still pays |

**Simulator duels (same team on both sides, 24 tournament teams):**

- The v4 fixes beat the old player 57.1% (±2.8). They are now on by default in src/player.js and src/player_reads.js.
- The human-fitted prediction loses to the engine's own (41.5%). That's expected: it is fitted to people, not to the engine.

So the bot A/B tests the two predictions on the ladder (bot/ladder.js alternates them game by game), and the simulator keeps the engine's own prediction.

**Checks:** test/v4_test.js (6 checks; the perish-trap check fails without v4). The local Showdown-simulator games ran with 0 errors.
