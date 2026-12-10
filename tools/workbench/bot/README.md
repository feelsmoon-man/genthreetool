# Ladder bot

The workbench's battle player (the reads player from the simulator) plays real Gen 3 OU games on Pokémon Showdown. Every game is recorded, so the engine can be checked against real players and tuned.

## Run it

Open a terminal in the `gen3-bot` folder (Windows: right-click the folder → *Open in Terminal*) and run:

```
node bot/ladder.js --user YourBotName --team bot/teams/gyarados.txt --games 10 --replays
```

- **Password:** it asks for the account's password. You can also set it beforehand with `set PS_PASS=...` on Windows or `export PS_PASS=...` on Mac/Linux.
- **`--replays`:** saves each game as a Showdown replay too.
- **Stopping:** Ctrl+C stops it. A game in progress is forfeited; finished games are already saved.
- **Teams:** `bot/teams/gyarados.txt`, `regirock.txt` and `ludicolo.txt`. Any Showdown export works.
- **Team plans:** a team can have a plan file beside it with the same name (`gyarados.plan.json`). It names the win condition and which teammate is assigned to each threat, so the bot plays the plan the builder made the team for.

**Setup (once):**

1. Install Node.js 22 or newer.
2. Unzip this folder.
3. Use an alt account, so your main's rating isn't affected.

## What gets recorded

The bot writes these to `games/`:

- **`<battle>.jsonl`:**
  - **every turn:** what the engine believed, its options, its predicted probability for each choice the opponent could make, and what they did;
  - **every hit:** next to the calc's range;
  - **end of game:** their revealed sets next to the guesses.
- **`<battle>.log`:** the full battle with the bot's reasoning.
- **`results.csv`:** one line per game.

`node bot/review.js --md games/review.md` turns it into a report covering predictions, damage, set guesses and results.

## Learning from the games

- **Set priors:** `bot/make_prior.js` rebuilds `data/set-prior-gen3.json` from 30 tournament games plus every recorded ladder game. It records which Smogon set each Pokémon usually runs and how often it shows each move. `ladder.js` runs it at the start of every session, so set guesses improve as games pile up.
- **Re-running old games:** `node bot/replay.js games --legacy --diff` re-plays the recorded games through the current engine. Each position is the real one; only the bot's choices and predictions change. It reports how well the opponent's actual choices were predicted, and every turn where the bot would now choose differently.
- **A/B test:** by default, games alternate between two ways of predicting the opponent:
  - **human:** fitted to real players' choices;
  - **engine:** the simulator's own prediction.

  Each game records which one it used, and the review compares their results.

## Version 2 changes (2026-12-05, from the first 8 ladder games; details in `bot/ladder-1.md`)

**Opponent model (human setting):**

- Switches are predicted about a third as often.
- Predictions are spread wider over their options.
- A move they used last turn is more likely again.
- Set guesses start from the set they most often run.
- Surprise moves a Pokémon often carries (Explosion, Destiny Bond, Counter, Perish Song, Mean Look) stay in view until all four moves are known.
- A guessed Choice Band is dropped once they use Protect or Substitute.

On the recorded games, this predicted their actual choice better: the average log-likelihood went from −3.41 to −2.72, or from −2.4 to −1.35 counting only the choices the engine could know about.

**Engine fixes (v4, on by default in the simulator too; 57% against the old player in same-team duels):**

- A sleeping Pokémon without Sleep Talk doesn't count its moves.
- It won't KO a faster Destiny Bond user it would go down with.
- It leaves a Mean Look + Perish Song user before it gets trapped.
- Switching out of Leech Seed and a building Toxic is credited.
- Switching gives a boosted foe a free turn, so it's penalised.
- Their Protect and Substitute absorb its attacks in the valuation.
- An attack their Substitute or Protect keeps absorbing is held back.
- The win condition doesn't switch into a likely Explosion.
- The plan's assigned teammate is preferred against each threat.

## Offline check (optional)

To check a team and the bot without connecting, install Showdown's simulator with `npm i pokemon-showdown`. Then run:

```
node bot/local_test.js bot/teams/regirock.txt bot/teams/gyarados.txt --games 4
```

This validates both teams for gen3ou and plays bot vs bot locally.
