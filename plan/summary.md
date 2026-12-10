# Gen 3 OU team builder: summary (2026-12-05)

## Goal

A personal Gen 3 (ADV) OU team builder that is smart enough to build a well-performing team around any concept or Pokémon. The focus is on "theoretical" teams: finding a niche for an underused Pokémon (from its abilities, stats, movepool and typing), then building a team to support it. These are not copies of popular teams. The teams play real ladder opponents, but success isn't measured by matching usage stats.

## What exists

- **ADV Workbench** (published page; `tools/workbench/`):
  - Set Lab and damage calc (Smogon's calculator, bundled)
  - archetype builder (14+ archetypes from vapicuno/UD and Smogon's sample teams)
  - "Analyze my team"
  - game plan card
  - Niche tab
- **Engine:**
  - **Job-driven builder:** each archetype's plan jobs are filled first, then optional jobs, then the team's next problem (`src/jobs.js`, `src/derive_jobs.js`, `src/jobbuild.js`).
  - **Battle simulator:** turn by turn, with a heuristic player and a "reads" player that predicts the opponent (`src/sim.js`, `src/player.js`, `src/player_reads.js`). Teams are judged by playing them against a field of 9 archetype lineups and 60 tournament teams.
- **Niche Finder** (`src/niche.js`): compares an underused Pokémon with its closest popular alternative. **Niche → team** (`test/niche_build.js`) builds and plays teams around it.
  - **Best results:**

    | Pokémon | Team win rate | Points over its popular alternative |
    |---|---|---|
    | Gyarados | 64.9% | +4.6 over Salamence (+1.9 with ladder teams in the field) |
    | Regirock | 57.2% | +7.5 over Tyranitar |
    | Ludicolo | 57.6% | +5.8 over Celebi |

  - Details: `test/niche-scan.md`.
- **Ladder bot** (`bot/`):
  - runs on the PC in `Documents\gen3-bot` as **bug-townie**;
  - plays gen3ou with the reads player;
  - records every game (what the engine predicted vs what happened, damage vs calc, set guesses);
  - `bot/review.js` reports on the games;
  - `bot/replay.js` re-plays recorded positions through the current engine;
  - `bot/make_prior.js` learns set guesses from tournament and ladder games.

## Key decisions

- **The builder must think like the article writers** (vapicuno, UD), not run a generic matchup score. The articles lead; the community role list (most standard first) is secondary.
- **Reasoning over tuning:** improve the builder's reasoning; don't tune results toward expected Pokémon. Each archetype's stated identity is an engine rule.
- **Pass standard:** a team passes when it includes the archetype's pool Pokémon for the reasons the writers chose them. The target is at least 5 of 6 from core + pool, without feeding the pool in as candidates.
- **No Tyranitar look-alikes:** they don't count as substitutes (e.g. Pursuit Houndoom).
- **Simulation:** teams are judged by turn-by-turn simulation, and it must stay fast.
- **Real data:** the engine is improved with real ladder data (the bot). The simulator chooses between candidate teams; the plan doesn't decide on its own.
- **Teams carry a plan** (`bot/teams/*.plan.json`): the win condition and which teammate is assigned to each threat. It is worth about 3 points in simulation.
- **Two opponent models:** the simulator keeps the engine's own prediction of the opponent. The bot A/B-tests a prediction fitted to real players against it, alternating game by game.

## Findings from the ladder (`bot/ladder-1.md`)

- **Record:** about 8–6 so far, rating ~1000 → 1150. It beats players around 1000–1100 and loses to stronger ones in long games.
- **Real players are hard to predict:**
  - They switch far less than the engine expected.
  - They repeat moves about 37% of the time.
  - A third of their turns are status moves.
  - About 25% of their choices are moves the guessed set didn't have.
- **The simulator overrates the team against people:** it expects ~79% against the ladder teams the bot faced, against the actual ~57%.
- **Engine fixes made from the games** (on by default; each tested in simulator duels):
  - Explosion and Destiny Bond threats;
  - sleep without Sleep Talk;
  - escaping perish traps;
  - Substitute/Protect stalls and damage over time;
  - recovery valued properly;
  - a needed Pokémon's HP protected (no more chunked-then-sacked Blissey);
  - healers winning long races.

  The first set scored 57% against the old player, and the HP and healer changes another 57% on top. On the recorded positions it now avoids the Explosion switch-in, switches a sleeping Gyarados out, leaves Blissey's Mean Look trap, and stops breaking Substitutes.

## Current state

- **Bot team:** Gyarados (Rest DD) / Magneton / Blissey / Swampert / Gengar / CB Tyranitar.
  - Swampert was just changed to Standard Defensive (+1.3 in simulation); the old team is `gyarados-v1.txt`.
  - A rebuild with the new engine and the ladder teams chose the same six.
- **A batch of 20 games is running:** human vs engine prediction alternating; defensive Swampert from the next start.

## Open tasks

1. **Next batch:** review it (`node bot/review.js --md games/review.md`):
   - Does the defensive Swampert help?
   - Which prediction (human or engine) wins more?
   - Refit the opponent model on the new choices.
2. **Look-ahead:** long, grinding games are where the bot loses. It needs look-ahead beyond one turn (setup sweepers, stall wars, saving key Pokémon).
3. **Surprise moves:** cover moves the engine hasn't seen, e.g. keep a share of probability for an unknown move.
4. **Ladder the niche teams too** (Regirock, Ludicolo) to test the Niche Finder against people.
5. **Fold the engine changes into the published page** (v0.9) and update the changelog.
6. **Open questions from earlier:**
   - the archetype pass standard (5 of 6) across all archetypes;
   - making new archetypes, not just reproducing known ones;
   - Smeargle and Baton Pass are undervalued by the simulator.

## Context

- The user has built everything through Claude chats and expects the project to hold it all; there's no separate copy except the bot folder on the PC.
- Showdown accounts:
  - main: bugotownmayorswife
  - bot: bug-townie
- **Where things are:**
  - published page: https://claude.ai/artifact/RXKdBEqwU9P9eAgwePEk8c (latest edits in artifact c6971e43-df5d-4b6e-bd70-b273a7a3504d)
  - changelogs: `tools/workbench/CHANGELOG-v0.7.md`, `CHANGELOG-v0.8.md`
  - roadmap: `plan/roadmap.md`
