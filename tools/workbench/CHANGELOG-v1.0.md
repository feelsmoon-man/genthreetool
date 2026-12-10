# ADV Workbench v0.9 → v1.0 (2026-12-09)

Published page: https://claude.ai/artifact/RXKdBEqwU9P9eAgwePEk8c (the same artifact; the header now says 1.0, it said 0.7 through v0.9 by mistake)

## My games (new mode)
A fourth mode next to Set Lab, Team Workshop and Archetype Builder.
- **Input:** a Showdown replay's log (on a replay page, add `.log` to the address and copy it), or the replay link. The page tries to fetch the link; if the viewer blocks that, it says to paste the log. Your name, and optionally your team.
- **Summary:** how often the engine picked what you did (and had it in its top three), how often its first read of your opponent was right, and how many hits landed in the calc's range.
- **Turn by turn:** position, your choice, the engine's top three with scores, its top three reads of the opponent with probabilities, and what they did (✓ when it read them right). Turns where you and the engine differ are shaded; one box shows only those.
- **Damage outside the calc's range,** for the sets as guessed. A KO only counts as outside the range if it's above the top roll.
- **Their team as revealed,** with the set it was guessed to be.
- **Without your team,** your side is guessed from what it showed, and switches only go to Pokémon already seen.
- **Built from:** `bot/showdown.js` (`analyzeLog`, new), `src/player_reads.js`, the set priors, and `page/games_ui.js`, bundled by `page/games_build.js` into `games-tab.js`, served next to `index.html`.

## Engine (the page's simulator player, and the bot)
- **Baton Pass** goes to the teammate that does best with the boosts (passV2). Switching out throws usable boosts away.
- **Destiny Bond** is used when the user moves first (dbV2); it was the wrong way round.
- **Support leads** (sleep, Spikes, Destiny Bond) are scored by what they get done before they faint, and stay in while they still have that job (leadV2).
- **Results:** Smeargle Offense 48.5% → 56.6%, Baton Pass 27.9% → 31.6%, Calm Mind pass 40.4% → 44.1%. Same-team duels on ordinary teams: 53.7% for the new player. Details in `test/week-2026-12-09.md`.

## Builder results (not in the page yet)
- **Vaporeon** (Phazer, Hydro Pump): 66.4% against the field, +5.9 over Suicune. It's the best underdog team so far (`bot/teams/vaporeon.txt`).
- **Rain Special Offense and Rain Spike Stack** were built from "A deep look at Rain Offense": 49.4% / 49.7%, 4 and 3 of 6 from core + pool (`data/new-archetypes-gen3.json`, `test/arch_build.js`). They aren't in the Archetype Builder yet.

## Checks
- **In a headless browser:** the 15 sample lineups play 210 games with no errors (version 1.0).
- **My games** with a recorded ladder game, with and without the team: no errors. The mode switch hides and shows the right panels. The layout fits a 390 px wide phone.
- **Tests:** `test/pass_test.js` 5/5, `test/sim_test.js` 36/36, `test/v4_test.js` 6/6.
