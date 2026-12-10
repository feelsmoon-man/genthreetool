// Offline check of the bot against Showdown's own simulator (npm package pokemon-showdown), no server needed:
// the team is validated for gen3ou, then the bot plays games against a random player or against itself with another team.
// Usage: node bot/local_test.js <team.txt> [<foe team.txt> | --random] [--games 10] [--ps /path/to/node_modules/pokemon-showdown]
//   [--foe-no-look | --bot-no-look]: one side plays without look-ahead (src/player_look.js), to measure it under real mechanics
'use strict';
const fs = require('fs'), path = require('path');
const B = require('./showdown.js');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const PS = opt('ps', 'pokemon-showdown'), OUT = opt('out', null);
const { BattleStream, getPlayerStreams, Teams, TeamValidator } = require(PS);
const { RandomPlayerAI } = require(path.join(path.dirname(require.resolve(PS)), 'tools/random-player-ai.js'));
const ctx = B.makeContext(path.join(__dirname, '..'), args.includes('--bot-no-look') ? { look: false } : { lookOpts: JSON.parse(opt('look', '{}')) });
const ctxFoe = args.includes('--foe-no-look') ? B.makeContext(path.join(__dirname, '..'), { look: false }) : ctx;
const load = (f) => B.loadTeam(ctx, f);
const A = load(args[0]), foeFile = args[1] && !args[1].startsWith('--') ? args[1] : null, Bt = foeFile ? load(foeFile) : null;
const val = TeamValidator.get('gen3ou');
for (const [f, t] of [[args[0], A], [foeFile, Bt]]) if (t) { const errs = val.validateTeam(Teams.unpack(B.packTeam(t))); console.log(`${path.basename(f)}: ${errs ? 'INVALID\n  ' + errs.join('\n  ') : 'valid for gen3ou'}`); }

async function game(n) {
  const streams = getPlayerStreams(new BattleStream());
  const errors = [], turns = { n: 0 };
  const bot = (side, team) => {
    const b = new B.Battle(side === 'p1' ? ctx : ctxFoe, team, (txt) => streams[side].write(txt.replace(/^\/choose /, '').replace(/\|\d+$/, '')), (l) => { if (l.startsWith('!')) errors.push(`${side} ${l}`); });
    b.username = side === 'p1' ? 'Bot' : 'Foe';
    if (OUT && side === 'p1') { fs.mkdirSync(OUT, { recursive: true }); const f = path.join(OUT, `local-${n}.jsonl`); fs.writeFileSync(f, ''); b.rec = (o) => fs.appendFileSync(f, JSON.stringify(o) + '\n'); }
    (async () => { for await (const chunk of streams[side]) { if (/^\|error\|/m.test(chunk)) { errors.push(`${side} ${chunk.trim()}`); b.refused(chunk); } b.receive(chunk); if (/\|turn\|(\d+)/.test(chunk)) turns.n = +chunk.match(/\|turn\|(\d+)/)[1]; } })();
    return b;
  };
  const b1 = bot('p1', A);
  if (Bt) bot('p2', Bt); else new RandomPlayerAI(streams.p2).start();
  const p2team = Bt ? B.packTeam(Bt) : Teams.pack(Teams.generate('gen3randombattle'));
  let winner = null;
  const done = (async () => { for await (const chunk of streams.omniscient) { const m = chunk.match(/\|win\|(.*)/); if (m) { winner = m[1].trim(); break; } if (/^\|tie(\||$)/m.test(chunk)) break; } })();
  streams.omniscient.write(`>start {"formatid":"gen3ou","seed":[${n},${n + 1},${n + 2},${n + 3}]}\n>player p1 ${JSON.stringify({ name: 'Bot', team: B.packTeam(A) })}\n>player p2 ${JSON.stringify({ name: 'Foe', team: p2team })}`);
  await Promise.race([done, new Promise((r) => setTimeout(r, 120000))]);
  return { win: winner === 'Bot', winner, turns: turns.n, errors, notes: b1.decisions };
}
(async () => {
  const N = +opt('games', 10); let w = 0, errs = 0, t0 = Date.now();
  for (let g = 1; g <= N; g++) {
    const r = await game(g * 7);
    w += r.win ? 1 : 0; errs += r.errors.length;
    console.log(`game ${g}: ${r.winner || 'no result'} in ${r.turns} turns${r.errors.length ? `; ${r.errors.length} errors: ${r.errors.slice(0, 3).join(' / ')}` : ''}`);
    if (g === 1 && args.includes('--show')) console.log(r.notes.slice(0, 15).join('\n'));
  }
  console.log(`bot won ${w}/${N}, ${errs} errors, ${((Date.now() - t0) / 1000 / N).toFixed(1)} s a game`);
  process.exit(0);
})();
