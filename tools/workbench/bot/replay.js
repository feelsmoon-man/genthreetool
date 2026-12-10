// Re-play recorded ladder games (games/*.log, everything the server sent) through the bot with other settings, to check
// changes on real positions without playing new games: the position each turn is the real one; only the choices the bot
// would make, and its prediction of the opponent, change.
//   prediction: top-1 hits and average log-likelihood of the opponent's actual choice (switches to a Pokémon not yet seen
//               are left out: no setting can name them)
//   decisions:  how often the new settings choose what the bot chose in the game, and each turn where they differ
// Usage: node bot/replay.js <games dir> [--team bot/teams/gyarados.txt] [--user bug-townie] [--legacy] [--no-look] [--diff] [--set k=v ...]
'use strict';
const fs = require('fs'), path = require('path');
const B = require('./showdown.js');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const dir = args[0];
const playerOpts = {}; args.forEach((a, n) => { if (a === '--set') { const [k, v] = args[n + 1].split('='); playerOpts[k] = isNaN(+v) ? v === 'true' ? true : v === 'false' ? false : v : +v; } });

function replayGame(ctx, team, text, user) {
  const recs = [], notes = [];
  const b = new B.Battle(ctx, team, () => {}, (s) => { if (!s.startsWith('!')) notes.push(s); });
  b.username = user; b.rec = (o) => recs.push(o);
  let chunk = [];
  const flush = () => { if (chunk.length) b.receive(chunk.join('\n')); chunk = []; };
  for (const l of text.split('\n')) {
    if (l.startsWith('# ')) continue;
    if (l.startsWith('|request|')) { flush(); b.receive(l); continue; }
    chunk.push(l);
  }
  flush(); clearTimeout(b.timer);
  return { recs, notes };
}
const played = (text) => text.split('\n').filter((l) => l.startsWith('# T') && /→/.test(l)).map((l) => l.slice(2));
const key = (n) => n.replace(/ \(\d+%[^)]*\)/g, '').replace(/ +\[.*$/, '').replace(/ \([^)]*\)/g, ''); // "T5: Swampert vs Snorlax → Hydro Pump"

function run(o) {
  const ctx = B.makeContext(path.join(__dirname, '..'), o);
  const team = B.loadTeam(ctx, opt('team', path.join(__dirname, 'teams/gyarados.txt')));
  const out = { top1: 0, ll: 0, n: 0, same: 0, cmp: 0, diffs: [], ms: [] };
  // time per decision (the ladder's turn timer allows ~150 s per game plus 10 s a turn; aim for well under a second)
  const rk = ctx.player.rank; ctx.player.rank = (...a) => { const t0 = Date.now(); const r = rk(...a); out.ms.push(Date.now() - t0); return r; };
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.log')).sort()) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    const { recs, notes } = replayGame(ctx, team, text, opt('user', 'bug-townie'));
    for (const t of recs.filter((r) => r.t === 'turn' && r.theirs && r.pred && r.pred.length)) {
      if (t.theirs.type === 'switch' && !t.theirs.known) continue;
      const h = t.pred.find((x) => x.o === t.theirs.o);
      out.n++; if (t.pred[0].o === t.theirs.o) out.top1++; out.ll += Math.log(Math.max(1e-3, h ? h.p : 0));
    }
    // decisions: the game's choices (its notes) next to the replay's, matched in order by turn and situation
    const was = played(text), now = notes.filter((s) => /→/.test(s));
    const byKey = new Map(); for (const s of now) { const k = key(s).split(' → ')[0]; if (!byKey.has(k)) byKey.set(k, s); }
    for (const w of was) {
      const k = key(w).split(' → ')[0], n2 = byKey.get(k); if (!n2) continue;
      out.cmp++; const a = key(w).split(' → ')[1], c = key(n2).split(' → ')[1];
      if (a === c) out.same++; else out.diffs.push(`${f.replace(/^battle-gen3ou-|\.log$/g, '').slice(0, 10)} ${k}: played ${a}, now ${c}`);
    }
  }
  return out;
}
const pct = (x) => (100 * x).toFixed(1) + '%';
for (const [name, o] of (args.includes('--legacy') ? [['first ladder settings', { legacy: true }]] : []).concat([['current settings', { playerOpts, look: !args.includes('--no-look') }]])) {
  const r = run(o);
  console.log(`${name}: prediction top-1 ${pct(r.top1 / r.n)}, log-likelihood ${(r.ll / r.n).toFixed(2)} (${r.n} choices); same decision as in the games ${pct(r.same / Math.max(1, r.cmp))} of ${r.cmp}`);
  const ms = r.ms.sort((a, b) => a - b); if (ms.length) console.log(`  time per decision: median ${ms[ms.length >> 1]} ms, slowest ${ms[ms.length - 1]} ms (${ms.length} decisions)`);
  if (args.includes('--diff')) for (const d of r.diffs) console.log('  ' + d);
}
process.exit(0);
