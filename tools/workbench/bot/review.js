// What the recorded games say about the engine (reads games/*.jsonl from bot/ladder.js).
//   1. results
//   2. predicting the opponent: how often their actual choice was the engine's top prediction, the probability it gave the
//      actual choice (log-loss), switches predicted vs made; and a refit of the prediction's spread (temperature, even share,
//      window) on the base player's values for their options, which says whether real players are more or less predictable
//      than the engine assumes (src/player_reads.js: temp 15, eps 0.15, window 25)
//   3. damage: observed damage next to the calc's range for the sets as guessed (outside it means a wrong set guess:
//      item, EVs, nature, or a different move); the worst misses
//   4. set guesses: revealed moves and items the guessed set didn't have, by Pokémon
//   5. what the ladder uses: their Pokémon by games seen
// Usage: node bot/review.js [games dir] [--md out.md]
'use strict';
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), dir = args[0] && !args[0].startsWith('--') ? args[0] : path.join(__dirname, '..', 'games');
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'));
const games = files.map((f) => ({ f, recs: fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) }));
const L = [], P = (s = '') => L.push(s), pct = (x) => (100 * x).toFixed(1) + '%';

// 1. results
const res = games.map((g) => g.recs.find((r) => r.t === 'result')).filter(Boolean);
const won = res.filter((r) => r.win).length;
P(`# Ladder review: ${games.length} games`, '');
P(`**Results:** won ${won} of ${res.length} (${res.length ? pct(won / res.length) : '—'}); average ${(res.reduce((t, r) => t + r.turns, 0) / Math.max(1, res.length)).toFixed(0)} turns.`, '');
const ab = {}; for (const r of res) if (r.settings) { const e = ab[r.settings] || (ab[r.settings] = { w: 0, n: 0 }); e.n++; if (r.win) e.w++; }
if (Object.keys(ab).length) P(`**A/B (how the opponent is predicted):** ${Object.entries(ab).map(([k, e]) => `${k} ${e.w}–${e.n - e.w}`).join(', ')}. (Win rates this close need well over 100 games each to tell apart.)`, '');

// 2. predictions
const turns = games.flatMap((g) => g.recs.filter((r) => r.t === 'turn' && r.theirs && r.pred && r.pred.length));
let top1 = 0, ll = 0, inPred = 0, unseen = 0, swAct = 0, swPred = 0;
for (const t of turns) {
  if (t.theirs.type === 'switch' && !t.theirs.known) { unseen++; swAct++; swPred += t.pred.filter((x) => x.o.startsWith('>')).reduce((a, x) => a + x.p, 0); continue; }
  const hit = t.pred.find((x) => x.o === t.theirs.o);
  if (t.pred[0].o === t.theirs.o) top1++;
  if (hit) inPred++;
  ll += Math.log(Math.max(1e-3, hit ? hit.p : 0));
  if (t.theirs.type === 'switch') swAct++;
  swPred += t.pred.filter((x) => x.o.startsWith('>')).reduce((a, x) => a + x.p, 0);
}
const known = turns.length - unseen;
P('## Predicting the opponent', '');
P(`${turns.length} opponent choices recorded (${unseen} were switches to a Pokémon not yet seen, which the engine can't name; left out below).`, '');
if (known) {
  P(`- Their actual choice was the engine's top prediction ${pct(top1 / known)} of the time, among its predicted replies ${pct(inPred / known)}.`);
  P(`- Average log-likelihood of the actual choice: ${(ll / known).toFixed(2)} (closer to 0 is better; 0.001 floor for choices it gave no chance).`);
  P(`- Switches: they switched on ${pct(swAct / turns.length)} of turns; the engine expected ${pct(swPred / turns.length)}.`, '');
  // refit the level-1 spread on the base values of their options
  const fit = turns.filter((t) => t.opts1 && t.opts1.length && t.opts1.some((x) => x.o === t.theirs.o));
  // the spread over the base player's values for their options: temperature T, even share E over options within W points of
  // the best, and S added to switch options' log-odds (the bot's human setting uses its own level-2 values: bot/replay.js)
  const score = (T, E, W, S) => { let s = 0; for (const t of fit) { const top = t.opts1[0].v; const w = t.opts1.map((x) => Math.exp((x.v - top) / T + (x.o.startsWith('>') ? S : 0))), tot = w.reduce((a, b) => a + b, 0); const pl = t.opts1.filter((x) => x.v >= top - W).length; const k = t.opts1.findIndex((x) => x.o === t.theirs.o); s += Math.log(Math.max(1e-6, (1 - E) * w[k] / tot + (t.opts1[k].v >= top - W ? E / pl : 0))); } return s / Math.max(1, fit.length); };
  if (fit.length >= 20) {
    let best = null;
    for (const T of [10, 15, 30, 60, 100]) for (const E of [0.05, 0.1, 0.25]) for (const W of [25, 40, 100]) for (const S of [0, -0.5, -1, -1.5]) { const s = score(T, E, W, S); if (!best || s > best.s) best = { T, E, W, S, s }; }
    P(`- Refit on ${fit.length} choices (base player's values): the engine's own spread (temp 15, eps 0.15, window 25, no switch penalty) scores ${score(15, 0.15, 25, 0).toFixed(3)}; the human setting's (temp 60, eps 0.1, window 40, switch −1) ${score(60, 0.1, 40, -1).toFixed(3)}; best: temp ${best.T}, eps ${best.E}, window ${best.W}, switch ${best.S}, ${best.s.toFixed(3)}.`);
    P(`  ${best.S < 0 ? 'Real players switch less than their switch options\' values suggest. ' : ''}${best.T > 15 || best.E > 0.15 ? 'They are less predictable than the engine assumes: a wider spread fits.' : 'A sharper prediction fits.'}`, '');
  } else P(`- Refit of the prediction's spread: needs 20+ recorded choices (have ${fit.length}).`, '');
  // what they did when the engine was most wrong: the actual choice's category vs the predicted top
  const cat = (o) => (o.startsWith('>') ? 'switch' : 'move');
  const conf = {}; for (const t of turns) if (t.theirs.known !== false) { const k = `${cat(t.pred[0].o)} → ${cat(t.theirs.o)}`; conf[k] = (conf[k] || 0) + 1; }
  P(`- Predicted top choice → what they did: ${Object.entries(conf).map(([k, v]) => `${k} ${v}`).join(', ')}.`, '');
}

// 3. damage
const hits = games.flatMap((g) => g.recs.filter((r) => r.t === 'hit' && r.lo != null && !r.crit && !r.ko));
P('## Damage vs the calc', '');
for (const by of ['us', 'them']) {
  const h = hits.filter((x) => x.by === by); if (!h.length) continue;
  const inside = h.filter((x) => x.obs >= x.lo - 1 && x.obs <= x.hi + 1).length;
  const over = h.filter((x) => x.obs > x.hi + 1).length, under = h.filter((x) => x.obs < x.lo - 1).length;
  P(`- ${by === 'us' ? 'Our hits on them' : 'Their hits on us'}: ${h.length}; inside the calc's range ${pct(inside / h.length)}, above it ${over}, below it ${under}.${by === 'them' ? ' (Our sets are exact, so misses here are their set being guessed wrong.)' : ' (Their HP is shown in whole percents; misses here are their defenses or HP guessed wrong.)'}`);
}
const miss = hits.map((x) => Object.assign(x, { off: x.obs > x.hi ? x.obs - x.hi : x.obs < x.lo ? x.obs - x.lo : 0 })).filter((x) => Math.abs(x.off) > 3).sort((a, b) => Math.abs(b.off) - Math.abs(a.off));
if (miss.length) { P('', 'Biggest misses (crits and KOs left out):', ''); for (const x of miss.slice(0, 12)) P(`- ${x.att} ${x.mv} → ${x.def}: ${x.obs}% (calc ${x.lo}–${x.hi}%, guessed ${x.by === 'them' ? x.att : x.def} as ${x.guess || '?'})`); }
P('');

// 4. set guesses
const sets = games.flatMap((g) => (g.recs.find((r) => r.t === 'sets') || { foe: [] }).foe);
const norm = (m) => (/^Hidden Power/.test(m) ? 'Hidden Power' : m);
const bySp = {};
for (const s of sets) {
  const e = bySp[s.sp] || (bySp[s.sp] = { n: 0, moves: 0, off: {}, items: {}, itemOff: 0 });
  e.n++; e.moves += s.moves.length;
  const g0 = s.first || { moves: s.guessMoves, item: s.guessItem, set: s.guess };
  for (const m of s.moves) if (!g0.moves.map(norm).includes(norm(m))) e.off[m] = (e.off[m] || 0) + 1;
  if (s.item != null && s.item !== '') { e.items[s.item] = (e.items[s.item] || 0) + 1; if (s.item !== g0.item) e.itemOff++; }
}
P('## Set guesses', '');
P('Moves their Pokémon showed that the first guess (the Smogon set picked when it came in) didn\'t have, and the items seen:', '');
for (const [sp, e] of Object.entries(bySp).sort((a, b) => b[1].n - a[1].n)) {
  const off = Object.entries(e.off).sort((a, b) => b[1] - a[1]);
  P(`- **${sp}** (${e.n} games, ${e.moves} moves seen): ${off.length ? 'off-set moves ' + off.map(([m, n]) => `${m} ×${n}`).join(', ') : 'all revealed moves were in the guessed set'}${e.itemOff ? `; item guessed wrong ${e.itemOff}×` : ''}${Object.keys(e.items).length ? `; items seen ${Object.entries(e.items).map(([m, n]) => `${m} ×${n}`).join(', ')}` : ''}`);
}
P('');
const md = L.join('\n');
if (opt('md')) fs.writeFileSync(opt('md'), md + '\n');
console.log(md);
