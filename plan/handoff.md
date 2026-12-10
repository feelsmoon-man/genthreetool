# Gen 3 OU team builder: handoff

2026-12-09 · Doc version (2026-12-07): https://claude.ai/artifact/8HY41oG85Prev4RT2eZFSV

## Purpose and where things live

The project is a personal Gen 3 (ADV) OU team builder that builds a strong team around any concept or underused Pokémon. It is now being improved with real ladder games played by its own battle bot. Everything lives in the claude.ai Project "Gen 3 OU team builder", except the bot's running copy on the user's PC.

| What | Where |
| --- | --- |
| Engine and scripts | Project `tools/workbench/` (`src/`, `test/`, `bot/`, `data/`, `page/`) |
| One-page project summary | Project `plan/summary.md`; roadmap `plan/roadmap.md` |
| Ladder findings and engine changes | Project `tools/workbench/bot/ladder-1.md`; latest release notes `tools/workbench/CHANGELOG-v0.9.md` |
| Bot setup and commands | Project `tools/workbench/bot/README.md` |
| Underdog team results | Project `tools/workbench/test/niche-scan.md` |
| Published workbench page (v0.9) | [ADV Workbench](https://claude.ai/artifact/RXKdBEqwU9P9eAgwePEk8c) = artifact c6971e43-df5d-4b6e-bd70-b273a7a3504d |
| Bot's running copy and game records | User's PC: `C:\Users\Andy\Documents\gen3-bot` (games in `games\`) |
| Showdown accounts | Main: bugotownmayorswife · bot: bug-townie |

**To pick up:**

1. Read `plan/summary.md`, `bot/ladder-1.md` and `CHANGELOG-v0.9.md` in the project.
2. **First: copy the 2026-12-09 changes to the PC** (it was offline that day). Files: `src/player.js`, `src/player_reads.js`, `src/player_look.js` (new), `src/player_strong.js` (new on the PC), `bot/showdown.js`, `bot/ladder.js`, `bot/replay.js`, `bot/local_test.js`, `bot/teams/vaporeon.txt` + `.plan.json` (new). The zip `gen3-bot-update-2026-12-09b.zip` (sent in chat) has them all; or connect the `gen3-bot` folder to the chat, or download them from the project.
   This week's goals and progress: `plan/week-2026-12-09.md`; results: `tools/workbench/test/week-2026-12-09.md`.
3. Ask the user for the latest games: either connect the `gen3-bot` folder, or zip and attach `games\`.
4. Run `node bot/review.js <games dir> --md review.md` and `node bot/replay.js <games dir> --legacy --diff` on them.
5. Take the open tasks below in order.

## State of the system

The engine builds teams with a job-driven builder and judges them by simulating games turn by turn. A Niche Finder picks underused Pokémon worth building around. A ladder bot plays the results against real people and records every game.

| Part | Files | State |
| --- | --- | --- |
| Workbench page | `src/app.js`, `src/archetype.js`, `page/` | v1.0 (2026-12-09): Set Lab, damage calc, 19 archetypes, Analyze my team, game plan card, Niche tab, **My games** (paste a replay log: engine vs your choices, its read of the opponent, damage vs calc; `page/games_build.js` → `games-tab.js`); simulator and player are the current `src/sim.js` and `src/player.js` |
| Job-driven builder | `src/jobs.js`, `src/derive_jobs.js`, `src/jobbuild.js` | Plan jobs first, then optional jobs, then the team's next problem; beam search |
| Simulator | `src/sim.js`, `src/simpool.js` | Turn-by-turn Gen 3 battles; worker pool; rain, sun, sand, Spikes, Perish Song, Counter, Trick, etc. |
| Players | `src/player.js` (heuristic), `src/player_reads.js` (predicts the opponent), `src/player_look.js` (look-ahead, bot only), `src/player_strong.js` (rollout player; its evaluation judges the look-ahead) | v4 fixes on by default; look-ahead on in the bot |
| Test field | `test/archetypes.js`, `test/tour_field.js` | 9 archetype lineups + 60 tournament teams; `--ladder <dir>` adds teams met on the ladder |
| Niche Finder / Niche → team | `src/niche.js`, `test/niche_build.js` | Best: **Vaporeon 66.4% (+5.9 over Suicune, 2026-12-09)**, Gyarados 64.9% (+4.6 over Salamence), Regirock 57.2% (+7.5 over Tyranitar), Ludicolo 57.6% (+5.8 over Celebi) |
| New archetypes | `data/new-archetypes-gen3.json`, `test/arch_build.js` | Rain Special Offense 49.4% (4/6 core + pool), Rain Spike Stack 49.7% (3/6); not in the page's Archetype Builder yet |
| Ladder bot | `bot/showdown.js`, `bot/ladder.js` | Plays gen3ou as bug-townie; A/B-alternates two opponent models; reads a team plan file; look-ahead and unknown moves on |
| Data tools | `bot/review.js`, `bot/replay.js`, `bot/make_prior.js`, `bot/local_test.js`, `test/member_sets.js` | Report on games; re-play real positions (now with time per decision); learn set guesses; bot vs bot in Showdown's simulator; try teammates' other sets |

**The data loop:**

1. The bot plays and records each turn: what the engine believed and predicted, what the opponent did, damage vs the calc, set guesses vs revealed sets.
2. `review.js` measures prediction and set-guess accuracy and refits the opponent model.
3. `replay.js` checks engine changes on the recorded real positions.
4. Duels check that a change doesn't weaken play: in the workbench simulator, and in Showdown's own simulator with `bot/local_test.js` (sides swapped; this one guesses foe sets as on the ladder, so trust it more).
5. `make_prior.js` refreshes set guesses from tournaments plus every ladder game at each bot start, then the bot plays again.

**Current bot team** (`bot/teams/gyarados.txt` + `gyarados.plan.json`): Gyarados (Rest Dragon Dance, win condition) / Magneton / Blissey / Swampert (Standard Defensive, changed 2026-12-05) / Gengar / Choice Band Tyranitar. The previous version is `gyarados-v1.txt`.

## Decisions and standing preferences

These come from the user and hold for all future work.

- **Theoretical teams.** The aim is finding a niche for underused Pokémon (abilities, stats, movepool, typing) and building around it, not copying popular teams or matching usage stats.
- **Think like the article writers.** The builder reasons like vapicuno's and UD's guides; the articles lead and the community role list (most standard first) is secondary. A generic matchup score isn't trusted.
- **Improve reasoning, never tune toward expected results.** Each archetype's stated identity from its article is an engine rule.
- **Pass standard:** a team passes when it includes the archetype's pool Pokémon for the reasons the writers chose them; target at least 5 of 6 from core + pool, without feeding the pool in as candidates.
- **No Tyranitar look-alikes** counted in its place (e.g. Pursuit Houndoom).
- **Simulation decides,** and must stay fast. The simulator chooses between candidate teams; the plan alone doesn't.
- **Real data improves the engine.** The ladder bot is the way to check the engine against people.
- **Teams carry a plan** (`*.plan.json`: win condition and who handles each threat); worth about 3 points in simulation.
- **Two opponent models:** the simulator keeps the engine's own prediction; the bot A/B-tests a model fitted to real players against it.
- **Save everything to the project.** The user has no copy outside the chats and the project, except the bot folder on the PC.

## Ladder results and engine changes

Through 2026-12-05 the bot was about 8–6 (rating ~1000 → 1150). It beats players around 1000–1100 and loses long games to stronger ones. The simulator overrates it against people: about 79% expected against the ladder teams it met, about 57% actual.

**What real players do differently** (first 8 games, 179 opponent choices):

- They switch far less than the engine expected (it predicted a switch 42 times; they switched 12).
- They repeat their last move against the same Pokémon 37% of the time; a third of their turns are status moves.
- About a quarter of their choices were moves the guessed set didn't have (Counter Blissey, Destiny Bond Gengar, Substitute/Protect Dugtrio).

**Changes made, and how each was checked:**

| Change | Where | Check |
| --- | --- | --- |
| Human opponent model: switch −1, repeat +1, temperature 60, eps 0.1, window 40, 10 replies, mix 0.5 | `bot/showdown.js` (bot only) | Recorded positions: log-likelihood −3.41 → −2.72 (−2.38 → −1.35 on knowable choices) |
| Set guesses start from the usual set; surprise moves kept in view; Choice Band dropped after Protect/Substitute | `bot/showdown.js`, `bot/make_prior.js` | Salamence now guessed Dragon Dance |
| v4 fixes: sleep without Sleep Talk, Destiny Bond, perish-trap escape, Leech Seed/Toxic relief, boosted foes, Protect/Substitute in valuation, win condition kept out of Explosion, plan assignments | `src/player.js`, `src/player_reads.js` (on by default) | 57.1% vs the old player in same-team duels |
| Repeatedly absorbed attacks held back | `bot/showdown.js` | Recorded egal1986 game: Dragon Dance instead of breaking Substitutes |
| Recovery valued like damage; a needed Pokémon's HP protected; healers win long races | `src/player.js`, `src/player_reads.js` | 56.8% vs v4 without them |
| Swampert → Standard Defensive | `bot/teams/gyarados.txt` | +1.3 vs the field in simulation (about one standard error) |
| **Unknown moves** (2026-12-09): until all 4 moves are seen, up to 6 prior moves the guess lacks (share ≥ 0.1) are kept in the prediction, weight 0.5 | `bot/showdown.js` (`set.extra`), `src/player.js`, `src/player_reads.js` | 252 recorded choices, tournament-only priors: covered 69.8% → 81.7%, log-likelihood −3.00 → −2.59, top-1 35.7% → 36.5% |
| **Look-ahead** (2026-12-09): the shortlist (top 4 + best switch) played out 1 turn + 1 more, 3 rollouts, vs the 4 likeliest replies, judged by `player_strong.js`'s evaluation | `src/player_look.js`, `bot/showdown.js` (`--no-look` turns it off) | Showdown's simulator, 360 games, sides swapped: **57.5%** vs the bot without it (depth 0: 47.5%, depth 2: 52.8%, 6 rollouts: 56.7%); ~13 ms a decision; changes 44% of decisions in the recorded games (Blissey heals more, Swampert uses Earthquake more) |

The human-fitted prediction loses to the engine's own inside the simulator (41.5%), as expected: it's fitted to people. That's why the bot A/B-tests both on the ladder. Player checks: `test/v4_test.js` (6 pass).

Note: the workbench simulator, where both sides know both teams, overstates the look-ahead (77.7%). Measure bot changes in Showdown's simulator with `bot/local_test.js` and the three team files in every pairing, both sides.

## Open tasks

- [ ] **Copy the 2026-12-09 files to the PC** (list under "To pick up").
- [ ] **Review the batch** started 2026-12-05. Run `node bot/review.js games --md games/review.md` on the PC, or get the `games` folder.
    - Does the defensive Swampert help? It applies to games played after the change (check times in `results.csv`); watch the Dragon Dance Tyranitar + Agility Metagross and Charizard/Blissey/Swampert matchups.
    - Human vs engine prediction: compare win rates (the review's A/B line); 100+ games each are needed to call it.
    - Refit the opponent model on the new choices with `bot/replay.js` and a grid over temperature, switch, repeat and mix.
- [ ] **Ladder games with look-ahead.** Play a batch with it on, and later one with `--no-look`, and compare against real players.
- [ ] **Ladder the niche teams** (`bot/teams/regirock.txt`, `ludicolo.txt`) to test the Niche Finder against people.
- [ ] **Ladder Vaporeon** (`bot/teams/vaporeon.txt`), and use the page's My games on the games the simulator got most wrong.
- [ ] **Deriver follow-up:** offense derivation adds "remove X" for walls that don't stop the core's attackers (rain: remove Skarmory → Magneton); try dropping those, rebuild all archetypes, check nothing else moves. Then add the rain archetypes to the page.
- [x] Baton Pass / Destiny Bond / support leads (2026-12-09): Smeargle Offense 48.5% → 56.6%, Baton Pass 27.9% → 31.6%; `test/pass_test.js`.
- [x] Page v1.0 with My games (2026-12-09).
- [ ] **Look-ahead in the page** (optional): the page's play-tests still use the base player; `player_look.js` needs `require` removed to run there, and costs about 6× the time per game.
- [ ] **Earlier open questions:** the 5-of-6 pass standard across all archetypes; making new archetypes; Smeargle and Baton Pass undervalued by the simulator.
- [x] Look-ahead beyond one turn (2026-12-09).
- [x] Unknown moves (2026-12-09).
- [x] Publish v0.9 of the page (2026-12-09).

**Bot commands** (in `Documents\gen3-bot`):

```
node bot/ladder.js --user bug-townie --team bot/teams/gyarados.txt --games 20 --replays
node bot/ladder.js --user bug-townie --team bot/teams/gyarados.txt --games 20 --no-look
node bot/review.js --md games/review.md
node bot/replay.js games --legacy --diff
node bot/local_test.js bot/teams/gyarados.txt bot/teams/regirock.txt --foe-no-look --games 20 --ps <path to pokemon-showdown>
```

## Working notes

- **Saving to the project:** a project write is refused if the session hasn't seen the doc's current text; read it (or repeat the write after the refusal shows the content). A write from a local file needs that file read in full in the session, from under the working directory, not `/tmp`.
- **Local layout:** the engine scripts expect `data/gen3-data.json` (with learnsets), `data/calc-sets-gen3.json`, `vendor/smogon-calc.bundle.js`. `GEN3_DATA` overrides the data path.
- **The PC copy** (`gen3-bot`) holds only the files the bot needs (`bot/`, `src/` subset, `data/`, `vendor/`, `test/tour-replays-2026-12.json`). Updates go in by writing those files into the connected folder; the bot loads code at start, so a running batch keeps the old code.
- **The page** (`index.html`, 2.1 MB) embeds the engine sources as script blocks: the simulator block starts at the line beginning "A simplified Gen 3 (ADV) singles battle simulator", followed by the player and `src/leads.js`. To update, swap those blocks for the current `src/` files and check in a headless browser that battles run. `src/vapi.js` and `src/calc.js` in the page match the source as of v0.9.
- **Showdown order:** the server sends a turn's log, then the request; the bot decides as soon as the request arrives. The offline harness (`bot/local_test.js`, needs `npm i pokemon-showdown`) validates teams and plays bot vs bot.
- **Speed:** the cloud workspace has had only 2 CPUs: a full `niche_build.js` run takes 5–8 minutes, `member_sets.js` about 15 seconds per variant, a 420-game duel about 45 seconds, a 360-game `local_test.js` comparison about 3 minutes.
- **Noise:** about 1,000 games give ±1.5 points; 360 games about ±2.6. Differences under 2 points between teams are leans, not results. Seeds are fixed, so reruns are identical.
- **Simulator limits:** Solar Beam's charge turn and similar two-turn or random-power moves aren't modelled (the set search skips them); Smeargle and Baton Pass are undervalued.
