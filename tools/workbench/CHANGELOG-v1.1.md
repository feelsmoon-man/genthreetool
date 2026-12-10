# ADV Workbench v1.0 → v1.1 (2026-12-09)

Published page: https://claude.ai/artifact/RXKdBEqwU9P9eAgwePEk8c

## Coach (new mode)
An assistant inside the page that runs only on the workbench's own engine and the project's notes. It makes no AI calls, sends nothing over the network, uses no tokens, and works offline. It doesn't understand free-form language. It recognises Pokémon names (and nicknames like "ttar", "pert", "lax", "mence"), set names ("CB", "DD", "Curse"…), archetype names and question patterns:

| Ask | It answers with |
|---|---|
| two Pokémon ("Gyarados vs Skarmory", "CB Metagross vs Swampert") | each side's best hits (calc ranges), speed, a simulated 1v1 (30 games), the engine's race score |
| "what checks / counters X" | the 40 most used Pokémon ranked by switching in and winning (`matchupX` with entry), what each takes and deals, and how it wins |
| "sets for X" | its OU sets, ladder usage, its roles from the community list, a link to open it in the Set Lab |
| "is X faster than Y", "speed X" | speed stats, and the field Pokémon just above and below |
| an archetype ("how does CurseLax win") | how it wins, core, pool, jobs, the builder's team |
| "who can spin / trap / phaze / wish…" | the community role list |
| "build around X" | saved Niche Finder results, plus the project's notes on X |
| a pasted team | closest archetype, plan jobs done and missing, a quick play-test against the 15 sample lineups (60 games) |
| anything else | a search over 74 sections of the project's notes: summary, this week's results, ladder findings, niche scan, archetypes and cores, metagame, leads, viability, speed benchmarks, release notes |

- **Built from:** `page/coach_ui.js` and the notes, by `page/coach_build.js` into `coach-tab.js` (97 KB). To refresh the notes after the project changes, rebuild and republish.
- **Checked:** in a headless browser, 13 sample questions plus a pasted team (no errors, under 2 s each). The layout fits a 390 px phone.

# v1.1 → v1.2 (2026-12-09): a conversational Coach
Still no AI calls and nothing sent anywhere; it's the same engine with a better front end.
- **Follow-ups use the conversation:**
  - "Gyarados vs Skarmory" → "what about vs Blissey?" → "and Rest Gyarados?" → "what checks it?"
  - "Tell me about Vaporeon" → "is it faster than Zapdos?"
  - A set named earlier carries over only for the Pokémon it was named with.
- **Typos are fine:** a word within one letter of a Pokémon with OU sets, or two letters for long names ("salamance" → Salamence).
- **More ways of asking:** "how do I beat X", "what beats X", "what is X weak to", "tell me about X", "how much does X do to Y", "who moves first", "who can trap"…
- **A plain-English answer first, then the tables.** For example: "Skarmory usually wins this one (29 of 30 simulated games). Gyarados's Double-Edge does 15–18% to Skarmory; Skarmory's Drill Peck does 27–32% to Gyarados. Gyarados moves first." Matchups that mostly end in Explosion trades say so.
- **Small talk** ("hi", "thanks") gets a short reply; an unclear question gets example questions to tap.
- **Checked:** a 15-message conversation with follow-ups, typos and small talk, plus the earlier 13 questions and a team paste. No errors, and the mode switching still works.
