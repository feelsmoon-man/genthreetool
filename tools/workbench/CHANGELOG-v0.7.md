# ADV Workbench v0.6 → v0.7 (2026-12-04)

Published page: https://claude.ai/artifact/RXKdBEqwU9P9eAgwePEk8c
Game log (Sheet): https://claude.ai/artifact/8XhMJgTDq1mVDaycAuFC9y

## v0.6: analysis, game plan, simulator moves
- **Analyze my team** (src/analyze.js): paste a team. The analyzer matches it to an archetype (core, pool, plan jobs), shows which jobs are covered, and suggests swaps for unfilled jobs.
- **Game plan card:** how the team wins, who to keep healthy, threats (states the Spikes assumption), the Spikes plan, and removals.
- **Simulator:** now models Perish Song, Destiny Bond, Encore, Trick, Counter and Mirror Coat (28 unit tests). With these, SkarmBliss TSS now plays Offensive Gengar (+13 over the Perish Trap version).
- **Fixes:**
  - Calm Mind Spam's "trap Blissey" became "remove Blissey" (Dugtrio, or Explosion Gengar or Regice). Builder #1 wins 51%.
  - Bulky Offense with Spikes Control's article version (Gyarados + Snorlax) is now play-tested too. It won by +15.

## v0.7: five more archetypes, hosted page
- **New archetypes** from Smogon's ADV OU Sample Teams thread (smogon.com/forums/threads/3687813), each with a chain in data/chains-gen3.json, a core in test/<key>-core.txt and a judge profile in src/needs.js:

| Key | Archetype | Core | Simulator team | Win rate | Fresh replay vs builder #1 |
|---|---|---|---|---|---|
| superman | Superman TSS | Skarmory, Wish Jirachi | + Pursuit Tyranitar, Defensive Flygon, Defensive Gengar, Moltres | 55% | +15 |
| smeargle | Smeargle Offense | Smeargle lead, CB Aerodactyl | + CB Metagross, Pursuit Tyranitar, Gengar, Swampert | 26% | builder #1 kept |
| bpass | Baton Pass | SD Pass Celebi, CB Aerodactyl | + Magneton, Pursuit Tyranitar, SubSalac Heracross, Swampert | 32% | +6 |
| beatdown | Skarmory Beatdown | CB Metagross, Claydol | + Mixed Salamence, Curse Snorlax, Pursuit Tyranitar, Offensive Suicune | 69% | +18 |
| quadband | Quad Band | CB Tyranitar, CB Metagross | + CB Dugtrio, CB Aerodactyl, Mixed Salamence, Offensive Swampert | 65% | +9 |

  - Smeargle and Baton Pass score low in the simulator. The simulator player likely undervalues suicide leads and passing, so treat those numbers with doubt.
- **New job: `pass`** (src/jobs.js): Baton Pass plus a boosting move. It maps to the role list's "Baton Pass" section (src/jobbuild.js).
- **Hosted page fixes:**
  - The artifact viewer blocks confirm, prompt and downloads:
    - Deleting a saved set now takes two clicks.
    - Saved sets are named from their species and moves.
    - "Download save" also shows the save as text to copy; pasting that text into Import restores it.
  - The stats table fits a 390px phone screen.
- **Tests:** test/page_check3.js (new archetypes open) and test/page_check4.js (hosted-frame save flow at phone width).
