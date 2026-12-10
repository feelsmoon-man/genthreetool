# Start here (read this first; open other docs only when needed)

Updated 2026-12-09. Full details: `plan/handoff.md`. This week's goals: `plan/week-2026-12-09.md`.

## How we work (keeps usage low; the user hit 85% of a 5-hour limit in an hour)
- One goal per chat. Start fresh chats; long chats get re-read on every message.
- Heavy jobs (ladder, `review.js`, `replay.js`, simulations) run on the user's PC, which costs no tokens. Only their short summary output comes into chat.
- Plan in plain chat, with a smaller model for routine steps. Use code sessions for actual code changes, one change per session.
- Read only the files a task needs (use search). Don't read whole docs or many files "to get oriented", and don't copy code files through chat: project files arrive as plain text and have to be retyped.
- Batch requests into one message instead of several small ones.
- The user mostly works from a phone; the bot and games are on their PC.
- GitHub (`feelsmoon-man/genthreetool`, public) now holds a copy of the code and notes (added 2026-12-10), plus the published page and a zip. The project is still the main copy until this is confirmed in sync. Large data files and the old test reports may be missing from it.

## What this is
A personal Gen 3 (ADV) OU team builder. It builds teams around underused Pokémon, judges them by simulating battles, and a ladder bot (Showdown account bug-townie, ~1150 rating) plays them against real people to check the engine. Code is in the project under `tools/workbench/`. The bot's running copy and game records are on the user's PC at `C:\Users\Andy\Documents\gen3-bot`.

## Standing preferences
- Theoretical teams: find a niche for underused Pokémon and build around it; don't copy popular teams or usage stats.
- Reason like the article writers (vapicuno, UD). Improve the reasoning, never tune toward expected results.
- Pass standard: at least 5 of 6 from an archetype's core + pool.
- Simulation decides and must stay fast. Teams carry a plan file.
- Save everything to the project; the user has no other copy.

## Where things stand
- Done 12/09: Baton Pass/Smeargle fixes, Vaporeon niche team (66.4%), two rain archetypes, page v1.0 with My games, look-ahead player.
- Bot: beats ~1000-1100 players, loses long games to stronger ones. Simulator expects ~79% wins vs ladder teams; actual ~57%.

## Open tasks, in order
1. Copy the 12/09 files to the PC (list in `plan/handoff.md`, "To pick up"), or connect the `gen3-bot` folder.
2. Review the 12/05 games on the PC: `node bot/review.js games --md games/review.md`, then refit the opponent model with `bot/replay.js`. Bring the summary to chat.
3. Ladder the niche teams (regirock, ludicolo, vaporeon), 20 games each.
4. Push bug-townie to 1300.
5. Ideas to improve play, one per session: deeper endgame look-ahead (`src/player_look.js`), infer sets from damage rolls and items, punish repeat moves, choose leads by opponent style.
6. Deriver follow-up, then add the rain archetypes to the page.

## Commands (run in `Documents\gen3-bot`)
```
node bot/ladder.js --user bug-townie --team bot/teams/gyarados.txt --games 20 --replays
node bot/review.js --md games/review.md
node bot/replay.js games --legacy --diff
```
