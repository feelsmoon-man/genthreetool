# How often real opponents set up, against the bot's prediction (2026-12-19)

Source: all 54 finished ladder games' .jsonl records on the PC (12/05 Gyarados run, 12/11 Ludicolo, 12/19 Vaporeon). Script: /home/claude/an/setup.js in that chat (reads each 'turn' record: the opponent's actual choice, the bot's predicted replies with probabilities, the opponent's guessed set, and the moves revealed by the end of the game).

Turns counted: the opponent's active Pokémon had a boosting move (Dragon Dance, Swords Dance, Calm Mind, Bulk Up, Curse, Agility, Tail Glow, Belly Drum, Growth, Amnesia, Acid Armor, Iron Defense, Cosmic Power, Barrier) in the bot's guessed set, or showed one later in the game. 346 such turns.

| Situation | Turns | Real players set up | Bot predicted |
| --- | --- | --- | --- |
| All | 346 | 25.7% | 8.2% |
| First turn in front of our Pokémon | 113 | 44.2% | 9.9% |
| Later turns | 233 | 16.7% | 7.3% |
| Opponent at 75%+ HP | 204 | 33.3% | 10.3% |
| Opponent below 75% HP | 142 | 14.8% | 5.1% |
| Boosting move in the guessed set | 314 | 21.7% | 8.9% |
| Boosting move not in the guessed set (shown later) | 32 | 65.6% | 0.7% |

By Pokémon (10+ turns): Celebi 42% vs 14% predicted, Gyarados 41% vs 13%, Jirachi 36% vs 13%, Snorlax 32% vs 9%, Salamence 26% vs 4%, Tyranitar 25% vs 2%, Suicune 18% vs 14%, Metagross 16% vs 3%, Kabutops 11% vs 1%.

(A split by "already boosted" was dropped: the record's boosts are written at the end of the turn, so they include that turn's boost.)

## What it means
- Real players set up about three times as often as the bot expects, and most of all on the first turn a setup Pokémon faces ours and at high HP: the classic "come in on something you beat, then boost" play.
- In a sixth of the turns that mattered, the set guess didn't include the boosting move at all (Tyranitar and Salamence guessed as non-boosting sets), so the bot gave it ~0%.
- The simulator's opponents are the same player, so they also set up far less than real players. That is a likely reason teams weak to setup (Vaporeon: 66.4% simulated, 45% real) look better in the simulator than on the ladder.

## Step 1 done (2026-12-19): the prediction expects setup more often
- `src/player_reads.js` replies1: new options setupBonus / setupFirst / setupHP, added to a boosting move's log-odds (all of the time / when the Pokémon came in this turn or last / at 75%+ HP). Default 0, so the simulator's own players are unchanged.
- Fitted by log-likelihood of the opponents' real choices, replaying all 54 recorded games each with the team it was played with (fit.js in that chat; 1,228 choices; 90 settings: setupBonus 0–2.5 × setupFirst 0–2 × setupHP 0–1). Best: setupFirst 1, setupHP 0.5, setupBonus 0. Log-likelihood −2.069 → −2.044, top-1 37.9% → 39.3%; on setup turns the predicted share of setup went from 11.7% to 19.0% (real 23.0%). Neighbouring settings score within 0.003, so the fit is not fragile.
- Set for real opponents in `bot/showdown.js` makeContext (the `tuned` settings), so the ladder bot, replay.js and review.js use it.
- Simulator check (Vaporeon vs the 11 teams it lost to, opponent = the old bot, 16 seeds each): 133 of 176 with the new prediction, 127 of 176 without. No harm; the real test is the ladder. Note: loadTeam picks the lead with Math.random, so separate test runs differ by several games even on the same seeds; future comparisons should fix the lead.
- Copied to the PC (player_reads.js, showdown.js) and saved in the project. The ladder run already in progress (Regirock, started before the copy) still uses the old prediction; the next run picks it up.

## Still to do
2. Set guessing (bot/showdown.js guess): prefer the boosting set for Pokémon whose ladder priors show it often (Tyranitar, Salamence), so the move is in view before it is used.
3. Then test whether the simulated opponent should set up more too (base player's boost value), checking that the simulator's verdicts move toward the ladder results.
