# ADV Workbench v1.2 → v1.4 (2026-12-09)

Published page: https://claude.ai/artifact/RXKdBEqwU9P9eAgwePEk8c

## v1.3: Download save file works in the viewer
- **The bug:** the button made a plain browser download, which the Claude artifact viewer blocks, so it did nothing for anyone opening the page there. The publish tool warned about it on every release.
- **The fix:** the page now declares the viewer's `downloads` capability and saves through it. The viewer shows a confirmation, then the file downloads (on iPhone, through the share sheet).
- **Fallbacks:** opened outside the viewer, the button makes a normal download. If neither works, the save is shown as text to copy and paste back with Import, as before.

## v1.4: the job planner judges rain teams in rain; rain archetypes in the page
- **The cause.** The rain archetypes missed the 5-of-6 standard because the planner gave them "remove Skarmory". Without rain, Skarmory takes under 45% from Kingdra's and Ludicolo's best hits, so the planner treated it as a wall that stops them. It doesn't stop them once rain is up.
- **The fix** (`src/derive_jobs.js`): a core that sets Rain Dance and has a Swift Swim sweeper has its attackers, and the walls that stop them, judged in rain. Sunny Day plus Chlorophyll is judged in sun. `dopts.weather === false` turns it off.
- **Nothing else moved:** the derived jobs of all 14 existing archetypes are identical (`scratch/derive_diff.js` compared them). Only the two rain archetypes change.
- **Also tried, left off by default:** "remove only walls that stop the attackers" (`dopts.stopOnly`). It removes one unlisted job each from Spikes Offense (Skarmory) and Bulky Offense with Spikes Control (Suicune). It also drops Spikeless Offense's Blissey, which its write-up does break.
- **Rebuilt** (`test/arch_build.js`):

| Archetype | Before | After |
|---|---|---|
| Rain Special Offense | 49.4%, 4 of 6 | **50.3%, 5 of 6**: Kingdra / Ludicolo / CB Metagross (remove Blissey) / Claydol (remove Suicune) / Magneton (remove Milotic) / Defensive Swampert (check Tyranitar) |
| Rain Spike Stack | 49.7%, 3 of 6 (built as balance) | 35.8%, 4 of 6 (offense, as the guide presents it) |

  - Rain Special Offense now meets the standard. Its one Pokémon outside the guide's pool, Magneton, takes "remove Milotic"; for Milotic the guide names Zapdos or Jolteon, also Electric types.
  - Spike Stack was first built as balance by my mistake. As offense it plays poorly in the simulator: Omastar's Spikes plus one sweeper doesn't get there.
- **In the page:**
  - Both rain archetypes are in the Archetype Builder. They use the generic offense judging profile (`profile: "gen:offense"`).
  - Full-search team, Rebuild and the Coach ("how does a rain team win") all work.
  - The page's own copy of the planner is the fixed one, so "Your own" rain cores are judged in rain too.
- **Data:** `data/rain-archetypes-built.json` holds the two entries as the page carries them. To add them to `data/archetypes-gen3.json`, append them to its archetypes list.

## Not done: the tournament review
Running the 51 tournament replays through My games needs their logs. My workspace can't reach replay.pokemonshowdown.com, and the web reader only returns summaries. To unblock it, either:
- add the site to the allowed domains (claude.ai Settings → Capabilities, in a web browser), or
- download the logs on the PC with `test/fetch_replays.sh`.
