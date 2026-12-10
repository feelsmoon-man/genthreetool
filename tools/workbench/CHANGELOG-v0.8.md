# ADV Workbench v0.7 → v0.8 (2026-12-04)

Published page: https://claude.ai/artifact/RXKdBEqwU9P9eAgwePEk8c (the same artifact as before)

## Niche tab in the Set Lab
A new tab after Learnset, for the set being edited. It shows:
- **The roles this set plays and its main job.** Roles that come from a move or an ability count only if the set has them (`src/niche.js`).
- **Its closest popular alternatives,** as buttons with their field usage. Any other field Pokémon can be picked from a menu.
- **Simulation results, where saved** (`test/niche.js`, base player):
  - overall win rate with each one;
  - on the alternative's teams and on its own team;
  - points for each archetype as a bar (faded when within 2 standard errors);
  - the host teams.

  Saved for the 7 tournament underdogs: Medicham, Breloom, Kingdra, Umbreon, Dusclops, Gyarados and Alakazam. The tab says whether the simulated set matches the set loaded in the Set Lab. For other Pokémon it gives the command to run.
- **Calcs against the field,** worked out live:
  - speed tier, typing and ability;
  - moves only one of the two has;
  - the 14 field Pokémon where the swap changes the matchup most (damage dealt and taken, who moves first).
- **No moves loaded** (a fresh pick): the tab uses the set the Pokémon ran in the field, and says so.

The field is 69 teams: the 9 archetype sample lineups plus the 60 tournament teams, rebuilt in the page by the same rule as `test/tour_field.js`.

## How it's built
- `page/niche_ui.js` is the tab.
- `page/build.js` packs `src/niche.js`, the tab, the role list, the archetype lineups, the tournament teams and the saved runs into `niche-tab.js`. That file is served next to the page's `index.html`.
- **Hooks in the page:**
  - the tab button and the tab body in the Set Lab's render;
  - `<script src="niche-tab.js">` at the end of the page.
- **Adding saved runs:**
  1. `node test/niche.js <Pokémon> --json <dir>/<Pokémon>.json`
  2. `node page/build.js <dir>`
  3. Republish `niche-tab.js`.
- `test/niche.js` now writes the set's moves into its JSON.
- **Checked** in the artifact viewer with Medicham: the tab opens, alternatives and bars show, and there are no console errors.
