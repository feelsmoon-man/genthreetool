# Start here (read this first; open other docs only when needed)

Updated 2026-12-19. Full details: `plan/handoff.md`. This week's goals: `plan/week-2026-12-09.md`.

## Bot registration (found 12/19, must be done before more laddering)
Smogon/Pokémon Showdown now requires ladder bots to be registered; running an unregistered bot is a bannable offense (Smogon forum "Initial policy on bots" thread). To register: type `/ht` in Showdown chat, choose "Something else > I want to register my bot". Registered bots only play people who opt in to playing bots, and those games don't change human ratings. That changes who the bot plays, so ladder results after registration are a different opponent pool from earlier games: keep them separate when comparing predicted and actual win rates.

## How we work (keeps usage low; the user hit 85% of a 5-hour limit in an hour)
- One goal per chat. Start fresh chats; long chats get re-read on every message.
- Heavy jobs (ladder, `review.js`, `replay.js`, simulations) run on the user's PC, which costs no tokens. Only their short summary output comes into chat.
- Plan in plain chat, with a smaller model for routine steps. Use code sessions for actual code changes, one change per session.
- Read only the files a task needs (use search). Don't read whole docs or many files "to get oriented", and don't copy code files through chat: project files arrive as plain text and have to be retyped. Copying all of them to GitHub in one go used well over a million tokens in helpers; don't repeat it.
- Batch requests into one message instead of several small ones.
- The user mostly works from a phone; the bot and games are on their PC. They have little programming background: use plain words and give exact steps. On the PC they may use PowerShell: there, `cd $HOME\Documents\gen3-bot` (not `%USERPROFILE%`), and commands run from `gen3-bot`, not `gen3-bot\bot`.
- The PC's `gen3-bot` folder can be connected to a chat (the user approves access). Then Claude can list, read and write files there directly.

## GitHub copy (status 2026-12-21)
`feelsmoon-man/genthreetool` is public. It has the published page and a zip, plus a copy of the code and notes pushed on 12/10 (80 files: `src/`, `bot/` with teams, `page/`, root scripts, changelogs, 4 small data files, `plan/`, `reference/`, `metagame/`). On 12/21 it was brought up to the project's state of 12/20 (`bot/setup-check.md`, `bot/ladder-2.md`, and the changes to `showdown.js`, `player.js`, `player_reads.js`, `sim.js`, plus this page and `verify-against-pc.js`). The copies were retyped by a model and only syntax-checked; the project stays the main copy until verified.
- Not on GitHub yet: the ~230 files in `tools/workbench/test/`, and 6 large data files (`archetypes-gen3`, `beam-sim-gen3`, `calc-sets-gen3`, `rain-archetypes-built`, `smogon-checks-gen3`, `smogon-checks-labeled`). The PC folder holds only the files the bot runs, so the `test/` files exist only in the project. The 4 small data files in the repo were saved minified.
- To verify: `tools/workbench/verify-against-pc.js` compares repo files with the PC's `gen3-bot` folder. Run it from `tools/workbench` in the repo with the PC folder path as its argument.

## What this is
A personal Gen 3 (ADV) OU team builder. It builds teams around underused Pokémon, judges them by simulating battles, and a ladder bot (Showdown account bug-townie, ~1150 rating) plays them against real people to check the engine. Code is in the project under `tools/workbench/`. The bot's running copy and game records are on the user's PC at `C:\Users\Andy\Documents\gen3-bot`.

## The goal (decided 12/09)
The end is interesting, competent teams. The bot is only a way to check the simulator's judgment of teams. The bot's rating is not a goal.
- Success measure: for each team, the simulator's predicted win rate is within ~5 points of its actual ladder win rate.
- Work on bot play only when it closes that gap (better modeling of opponents). Don't add play skill that just raises rating, because a stronger pilot hides team weaknesses.
- Once the gap is small, spend most effort on new niches and archetypes.

## Standing preferences
- Theoretical teams: find a niche for underused Pokémon and build around it; don't copy popular teams or usage stats.
- Reason like the article writers (vapicuno, UD). Improve the reasoning, never tune toward expected results.
- Pass standard: at least 5 of 6 from an archetype's core + pool.
- Simulation decides and must stay fast. Teams carry a plan file.
- Save everything to the project; the user has no other copy.

## Where things stand
- Done 12/09: Baton Pass/Smeargle fixes, Vaporeon niche team (66.4%), two rain archetypes, page v1.0 with My games, look-ahead player.
- Done 12/11: the 10 files from 12/09 copied to the PC (look-ahead player, `player_strong.js`, Vaporeon team). Checked against the PC's old copies and run on two recorded games (decisions ~9 ms each). The PC bot now uses look-ahead by default.
- 12/11: Ludicolo 9 ladder games, 5–4 (rating 1169 → 1167). Played by the OLD bot (no look-ahead): the run started before the new files were copied.
- Calibration gap: simulator expects ~79% wins vs ladder teams; actual ~57%. The engine overrates teams; closing this is the top priority.

## Review of 34 ladder games (12/19, `node bot/review.js games`)
- Won 21 of 34 (61.8%). A/B: human 9–5, engine 7–5.
- Prediction: top-1 30.4%, among predicted replies 73.6%, log-likelihood −3.21. Refit best: temp 100, eps 0.1, window 25, switch −0.5 (−1.458 vs the human setting's −1.510): a small gain only. Predicted switch → they attacked 107×, switched 25×.
- Damage: their hits on us outside the calc range were above it 52×, below 24× (opponents' sets hit harder than the guessed standard sets); our hits on them below range 60×, above 26×.
- Blind spots: Endeavor and Flail calc as 0% (did 70–90%); Hidden Power types guessed wrong (Zapdos HP on Swampert: calc 89–104%, did 24%; HPs on Blissey did 40–70% vs calc ~10%).
- Set guesses: Swampert's first guess misses Earthquake (6×) and Hydro Pump/Surf; Metagross item guessed wrong 4×.
- Proposed next code session (task 3): correct the opponent's guessed set from the damage it does (stronger spread, Choice Band, the real Hidden Power type), and compute HP-based moves (Endeavor, Flail, Reversal).
- `replay.js --legacy --diff` output still to bring.

## Open tasks, in order
1. Register bug-townie as a bot (`/ht` in Showdown chat). No laddering until done.
2. Bring the `replay.js games --legacy --diff` summary.
3. Ladder the niche teams (vaporeon, regirock, ludicolo) with the new bot, 20 games each. Record predicted vs actual win rate per team.
4. Close the predicted-vs-actual gap to ~5 points per team, starting with the code session above. Deeper endgame look-ahead only if it brings simulated play closer to the bot's real play.
5. Deriver follow-up, then add the rain archetypes to the page.
6. New niches and archetypes (main work once task 4 is done).

Dropped 12/09: "push bug-townie to 1300" (it measures piloting, not teams).

## Commands (run in `Documents\gen3-bot`)
```
node bot/ladder.js --user bug-townie --team bot/teams/vaporeon.txt --games 20 --replays
node bot/review.js games --md games/review.md
node bot/replay.js games --legacy --diff
```
