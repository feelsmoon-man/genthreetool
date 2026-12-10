# ADV Workbench v0.8 → v0.9 (2026-12-09)

Published page: https://claude.ai/artifact/RXKdBEqwU9P9eAgwePEk8c (the same artifact as before; it now says version 0.9)

The engine changes learned from the ladder bot's real games, brought into the page and the bot.

## In the page
The page's simulator and its player were the 2026-12-04 copies. They are now the current `src/sim.js` and `src/player.js`, so
play-tests, lead tests and every simulated win rate in the page use:
- **Weather:** rain and sun (Rain Dance, Sunny Day, Drizzle, Drought), with Swift Swim and Chlorophyll speed.
- **The v4 player fixes** (from bot/ladder-1.md and the games after it):
  - sleep without Sleep Talk counts as a lost turn;
  - Destiny Bond, perish-trap escape, Leech Seed and Toxic relief;
  - no switching into a boosted foe for free;
  - Protect and Substitute absorb attacks;
  - the win condition is kept out of Explosion;
  - the plan's jobs (`set.jobs`) get a bonus;
  - **healing by importance** (`healV2`, `importance`, `healChance`): a Pokémon that is the team's best answer to more foes
    heals sooner, and sacking it costs more. This fixed Blissey switching out chunked and then losing to Kingdra;
  - the **healer race** matchup fix: a slow healer that would lose the race is not counted as a check.
- Simulator duel, v4 against the old player: 57.1%; importance and healer race on against off: 56.8%.
- In-page check (headless browser, the 15 sample lineups against each other, 210 games): no errors, about 16 ms a game.

The calc interface (`src/vapi.js`, `src/calc.js`) was already current. Nothing else in the page changed.

## In the ladder bot (`bot/`, not in the page)
- **Look-ahead** (`src/player_look.js`, new): the reads player's shortlist (its top 4 options plus its best switch) is played
  out with the simulator, one turn plus one more, 3 times each against the opponent's 4 likeliest replies, and judged by the
  long-game evaluation in `src/player_strong.js` (HP, Pokémon alive, status, Spikes, boosts, win condition and its stoppers).
  About 13 ms a decision (median; slowest 60 ms).
  - Against the same bot without it, in Showdown's own simulator (`bot/local_test.js`, the gyarados, regirock and ludicolo
    teams in every pairing, sides swapped, 360 games a setting):

    | Setting | Look-ahead won |
    |---|---|
    | the one turn only (depth 0) | 47.5% |
    | depth 1 | 54.4% |
    | depth 1, more weight on the reads player | 51.1% |
    | **depth 1, 3 rollouts (chosen)** | **57.5%** |
    | depth 1, 6 rollouts | 56.7% |
    | depth 2, 3 rollouts | 52.8% |

  - In the workbench's own simulator, where both sides know both teams, it wins far more (depth 1 77.7%), so that number
    overstates it: on the ladder the opponent's sets are guesses.
  - It changes 44% of the decisions in the 15 recorded ladder games (`node bot/replay.js games --diff`). Blissey heals more,
    Swampert uses Earthquake more.
  - `--no-look` (bot/ladder.js, bot/replay.js) turns it off; `--foe-no-look` / `--bot-no-look` in bot/local_test.js.
    It is off with `--legacy`.
- **Unknown moves:** until all 4 of an opponent's moves are seen, the reads player also keeps up to 6 moves from the set
  priors that the guessed set lacks (share ≥ 0.1, learnable), weighted 0.5. On the 252 recorded opponent choices
  (tournament-only priors):

  | Setting | Choices the prediction covers | Log-likelihood | Top-1 |
  |---|---|---|---|
  | no extra moves | 69.8% | −3.00 | 35.7% |
  | extra moves (now) | 81.7% | −2.59 | 36.5% |
  | first ladder settings | — | −3.36 | 31.3% |

## Files
- New: `src/player_look.js`, `src/player_strong.js` (the rollout player, restored from the project; the look-ahead uses
  its evaluation).
- Changed: `src/player.js`, `src/player_reads.js`, `bot/showdown.js`, `bot/ladder.js`, `bot/replay.js`, `bot/local_test.js`.
- Page: `index.html` (version 0.9); `niche-tab.js` unchanged.

## Not done yet
- Ladder games with look-ahead on. The A/B in `bot/ladder.js` still compares the two opponent models; run `--no-look` for
  a batch to compare look-ahead on real players.
- The 20-game batch from 2026-12-05 is still to be reviewed (`bot/review.js`, `bot/replay.js`).
