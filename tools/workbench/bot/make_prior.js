// Set priors for guessing their sets: which Smogon OU set each Pokémon most often runs, and how often it shows each move,
// from the 60 smogtours teams (test/tour-replays-2026-12.json) plus every ladder game recorded (games/*.jsonl 'sets').
// A Pokémon counts once per team; its set is the OU set sharing the most moves with what it revealed (ties: no set counted).
// Writes data/set-prior-gen3.json: { species: { n, sets: { name: count }, moves: { move: count } } }.
// Usage: node bot/make_prior.js [games dir ...]
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const CS = require(path.join(root, 'data/calc-sets-gen3.json'));
const norm = (m) => String(m).replace(/^Hidden Power.*/, 'Hidden Power');
const prior = {};
function add(sp, moves) {
  const e = prior[sp] || (prior[sp] = { n: 0, sets: {}, moves: {} });
  e.n++;
  const seen = [...new Set(moves.map(norm))];
  for (const m of seen) e.moves[m] = (e.moves[m] || 0) + 1;
  const cands = Object.entries((CS.sets || {})[sp] || {}).filter(([n]) => n.startsWith('OU '));
  if (!cands.length || !seen.length) return;
  const sc = cands.map(([n, c]) => [n.slice(3), c.moves.map(norm).filter((m) => seen.includes(m)).length]).sort((a, b) => b[1] - a[1]);
  if (sc[0][1] > 0 && (sc.length === 1 || sc[0][1] > sc[1][1])) e.sets[sc[0][0]] = (e.sets[sc[0][0]] || 0) + 1;
}
let tour = 0, ladder = 0;
const tf = path.join(root, 'test/tour-replays-2026-12.json');
if (fs.existsSync(tf)) for (const g of require(tf)) for (const t of g.team || []) if (t) for (const [sp, x] of Object.entries(t)) { add(sp, x.moves || []); tour++; }
for (const dir of process.argv.slice(2).concat(fs.existsSync(path.join(root, 'games')) ? [path.join(root, 'games')] : [])) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
    if (!l.includes('"t":"sets"')) continue;
    for (const s of JSON.parse(l).foe) { add(s.sp, s.moves); ladder++; }
  }
}
fs.writeFileSync(path.join(root, 'data/set-prior-gen3.json'), JSON.stringify(prior));
console.log(`set priors: ${Object.keys(prior).length} Pokémon from ${tour} tournament and ${ladder} ladder appearances`);
for (const sp of ['Salamence', 'Gengar', 'Blissey', 'Metagross', 'Dugtrio']) if (prior[sp]) console.log(` ${sp}: ${JSON.stringify(prior[sp].sets)} | ${Object.entries(prior[sp].moves).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([m, n]) => `${m} ${n}`).join(', ')} (n ${prior[sp].n})`);
