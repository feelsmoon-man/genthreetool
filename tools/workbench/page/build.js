// Builds page/niche-tab.js for the published workbench page (v0.8 "Niche" tab).
const fs = require('fs'), path = require('path');
const roles = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/roles-gen3.json'), 'utf8')); delete roles._about;
for (const k of Object.keys(roles)) if (k.startsWith('_')) delete roles[k];
const { ARCHS } = require('../test/archetypes.js');
const tour = require('../test/tour-replays-2026-12.json').map((g) => ({ id: g.id, win: g.win, team: g.team.map((t) => Object.fromEntries(Object.entries(t).map(([s, x]) => [s, x.moves || []]))) }));
// the sets the saved runs used (test/niche.js now also writes them into its JSON)
const MOVES = { Medicham: ['Focus Punch', 'Brick Break', 'Shadow Ball', 'Recover'], Breloom: ['Spore', 'Focus Punch', 'Brick Break', 'Mach Punch'],
  Kingdra: ['Rain Dance', 'Surf', 'Ice Beam', 'Hidden Power'], Umbreon: ['Curse', 'Baton Pass', 'Taunt', 'Moonlight'], Dusclops: ['Shadow Ball', 'Focus Punch', 'Will-O-Wisp', 'Pain Split'],
  Gyarados: ['Dragon Dance', 'Hidden Power', 'Earthquake', 'Double-Edge'], Alakazam: ['Calm Mind', 'Psychic', 'Fire Punch', 'Encore'] };
const r3 = (o) => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(3) : v])) : o);
// usage: node page/build.js [folder of test/niche.js --json outputs, one per Pokémon]
const RUNS = process.argv[2] || '/tmp/niche';
const results = {};
for (const f of fs.readdirSync(RUNS).filter((f) => f.endsWith('.json'))) {
  const J = JSON.parse(fs.readFileSync(path.join(RUNS, f), 'utf8'));
  results[J.star] = { starSet: J.starSet, moves: J.moves || MOVES[J.star], note: '24 games vs each archetype lineup and 12 vs each tournament team, per host and version (2026-12-04)',
    alts: J.alts.filter((a) => a.hosts.length).map((a) => ({ alt: a.alt, overall: r3(a.overall), onAlt: r3(a.onAlt), onOwn: r3(a.onOwn),
      byArchetype: a.byArchetype.map((x) => ({ opp: x.opp, d: +x.d.toFixed(3), se: +x.se.toFixed(3) })),
      hosts: a.hosts.map((h) => ({ host: h.host.replace(/ \((\d+)-\d(, won)?\)$/, (m, g, w) => ` (${g}${w || ''})`), built: h.built, with: +h.with.toFixed(3), swapped: +h.swapped.toFixed(3) })) })) };
}
const data = { roles, archs: ARCHS, tour, results };
const lean = (s) => s.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
// one script file served next to the page's index.html (loaded by <script src="niche-tab.js"> at the end of the page)
const out = `// ADV Workbench Niche tab (built by page/build.js from src/niche.js, page/niche_ui.js and the saved test/niche.js runs)\nwindow.NICHE_DATA = ${JSON.stringify(data)};\n${lean(fs.readFileSync(path.join(__dirname, '../src/niche.js'), 'utf8'))}\n${lean(fs.readFileSync(path.join(__dirname, 'niche_ui.js'), 'utf8'))}\n`;
fs.writeFileSync(path.join(__dirname, 'niche-tab.js'), out);
console.log('niche-tab.js', (out.length / 1024).toFixed(0), 'KB; results for', Object.keys(results).join(', '));
