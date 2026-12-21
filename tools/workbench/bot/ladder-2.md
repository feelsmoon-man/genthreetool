# Ladder run 2 (new bot with look-ahead), started 2026-12-19

Bot: the 12/09 code (look-ahead player, `src/player_look.js`), copied to the PC 12/11. Account bug-townie, still unregistered as a bot (Showdown's bot policy requires registration; the user chose to wait). Source: `games/results.csv` on the PC.

## Vaporeon balance (`bot/teams/vaporeon.txt`), 20 games, 2026-12-19 evening
- 9 wins of 20 (45%); 8 of 19 not counting a 3-turn win that was an early forfeit. Rating 1240s → 1202 (low 1130, high 1222).
- Simulator's figure for this team: 66.4% against the tournament field (test/niche_build.js). Gap about 20 points. Note the field is tournament teams, not ladder teams, so this is not a like-for-like comparison yet.
- Losses were mostly clean sweeps (0 of ours left in all 11 losses); wins usually kept 4–6.
- Games of 40+ turns: won 1 of 5.
- A/B prediction setting: human 7–3, engine 2–8. With run 1 (human 9–5, engine 7–5): human 16 of 24 (67%), engine 9 of 22 (41%). Small samples, but it points the same way as the review's refit (real players are less predictable and switch less than the engine assumes).
- No sign of being flagged: all 20 searches found games and finished normally.

## Why the 11 Vaporeon losses snowballed (studied 2026-12-19 from the games' .jsonl records)
What ended each game:
- A boosted sweeper cleaned up the last 4–6 of ours in 6 of 11: Kabutops Swords Dance + Flail (twice, same player "Berserker Pure", 6 KOs each time), Gyarados and Tyranitar after one Dragon Dance, Salamence at +5 Attack/Speed, Swampert with a Baton-Passed Calm Mind boost.
- Swampert was the main problem in 3: it beat Vaporeon, Blissey, Dugtrio, Claydol and Magneton one after another.
- Explosion (Metagross ×2, Snorlax, Cloyster) took one of ours early in 4 games.

Bot faults behind them (each seen in the records):
1. Flail / Reversal / Endeavor were valued at their weakest. The calc sees every Pokémon at full HP, so Flail came out at power 20: against a Kabutops at 11% HP after Swords Dance (really power 100), the bot expected ~10% damage and sent in Pokémon one at a time to be KOed. This alone lost 2 of the 11 games. FIXED 12/19 (below).
2. Choice-locked Dugtrio stayed in on Hidden Power (10% a hit) while Salamence went from +1 to +5. On a closer look (replay of that game) there was no better option: the only teammate left, Claydol at 36%, would have been KOed coming in. The game was already lost when Dugtrio locked itself into Hidden Power to KO Celebi the turn before. Not a fault to fix.
3. Opponents hit harder than the guessed sets. Swampert's Earthquake did 31–36% to Vaporeon against a calc of 25–30%, Focus Punch 96% against 71–84%; the bot kept Wishing and Hazing in front of it until Vaporeon fainted. Same pattern as the 34-game review (52 hits above the calc range, 24 below).
4. Vaporeon, the team's only answer to setup (Haze), is not kept healthy for that job. Haze was used 0–2 times a game; in the boosted sweeps Vaporeon was already low, paralyzed, frozen or fainted. importance() in player.js counts only damage-race matchups, not Haze or phazing against boosters.
5. Smaller: switching back and forth between Claydol and Magneton in front of a boosted Tyranitar, taking a Double-Edge each time; Protect used 3 turns running at 8% HP.

Team finding (for the builder, not the bot): the Vaporeon team's plan assigns Dugtrio to Swampert (`vaporeon.plan.json`), but Dugtrio can't beat a healthy Swampert (its Earthquake does ~50%; Swampert's Earthquake KOs it). The bot followed the plan and lost Dugtrio to Swampert repeatedly. The team's only real Swampert answer is Zapdos's Hidden Power Grass. The simulator's 66.4% likely missed this because simulated Swampert sets hit softer than real ones (fault 3).

## Fix 1, made 2026-12-19: HP-based moves
- `src/sim.js` dmg(): Flail and Reversal get their Gen 3 power from the user's HP (p = floor(48 × HP / max): 200 / 150 / 100 / 80 / 40 / 20); the calc's power-20 damage is scaled by power / 20 (slightly high at the top powers, since the formula's +2 gets scaled too). Endeavor returns the target's HP above the user's. `sim.setHpMoves(false)` restores the old behaviour. This changes the simulator's own battles too (Flail users now hit as hard as they really do), so team verdicts that involve Flail/Reversal users change.
- `src/player.js` bestHit(): the cache key includes the HP band for users of these moves (it was keyed without HP, which would have reused one HP's answer for all).
- Check: +2 Kabutops Flail on Claydol now reads 12–14% at full HP, 60–71% at 11%, 120–142% at 3% (the real game: 60.5%, a KO). Replaying the first Kabutops loss, the bot now uses Psychic instead of Earthquake at T8, so it no longer knocks Kabutops into Salac/Flail range; later turns can't change in a replay (the real faints are forced). 4 recorded games replayed without errors, 10 ms median per decision; 40 simulated games with a Kabutops on the other side ran normally (39 ms a game).
- Copied to the PC and saved in the project (sim.js, player.js) the same evening.

## Tried and rejected, 2026-12-19: valuing boosts by sweep threat
Idea: the look-ahead's position judgment (player_strong.js sideValue) counts each boost stage at only 0.05 (a healthy Pokémon is ~1.25), so an opponent's Dragon Dance looks nearly free. Tried: (a) each of the other side's Pokémon that the boosted active beats in a damage race only because of its boosts adds 0.6 (on both sides, or on the opponent's side only); (b) importance() counts a Haze / Roar / Whirlwind user as needed against each living foe with a boosting move.
Tests (simulator, same seeds, sides swapped where relevant):
- New vs old bot, our 4 teams round robin: new won 44 of 96 (46%).
- Our Vaporeon team against the 11 opposing teams it lost to on the ladder (revealed sets filled with the best-fitting Smogon set, opponent played by the old bot), 16 seeds each: old bot 136 of 176 (77%); threat on the opponent's side only 136 of 176; both sides (8 seeds) 63 of 88 vs old 69 of 88; anti-setup alone 65 of 88; both parts 66 of 88.
- Replays of the sweep losses: the decisions at the setup turns barely changed.
Verdict: no gain anywhere, slightly worse in some variants. Not shipped; the PC and project copies are unchanged.
What the test does show: the simulator gives Vaporeon 77% against the very teams that beat it 11 times on the ladder (a selection of losses, so some gap is expected, but not this much). Real opponents used a boosting move 2.0 times per loss; the same teams played by our bot in the simulator, 1.3 times per game. So the bigger cause is likely how the simulated opponent plays (it doesn't set up or play the Sub/Salac/Flail and Baton Pass lines as real players do), not how our side values boosts. Next diagnostic: from the ladder records, how often real players chose a boosting move when they had one, against the probability the bot's prediction gave it.

## Next fixes, in order
3. Correct the opponent's guessed set from the damage it does (stronger spread, Choice Band, the real Hidden Power type).
4. Check how often real players set up compared with the bot's prediction (diagnostic above); if they set up much more, make the prediction and the simulated opponent do the same.
Then check the builder's job assignment for Dugtrio → Swampert.

## Next ladder runs
- Run the remaining teams with `--no-ab` (human prediction only).
- Regirock and Ludicolo, 20 games each (with the Flail fix).
- To make the comparison like-for-like: simulate each team against ladder-style opponents (the sets seen in `games/`) as well as the tournament field.
