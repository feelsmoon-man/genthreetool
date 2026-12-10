// Packs the workbench into one offline HTML file.
// Usage: node build.js <gen3-data.json> <version> <out.html> <smogon-calc.bundle.js> <smogon-calc-label>
'use strict';
const fs = require('fs');
const path = require('path');
const [, , dataPath, version, out, smogonPath, smogonLabel] = process.argv;
if (!smogonPath) throw new Error('pass the packed Smogon calc bundle (see pack-calc.js)');
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const full = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
// keep what the program uses; long descriptions are dropped to keep the file small
const slim = { species: full.species, learnsets: full.learnsets, eventData: full.eventData, typechart: full.typechart, hpIVs: full.hpIVs, natures: full.natures, meta: full.meta, moves: {}, abilities: {}, items: {} };
for (const [k, m] of Object.entries(full.moves)) { const c = Object.assign({}, m); delete c.desc; slim.moves[k] = c; }
for (const [k, a] of Object.entries(full.abilities)) slim.abilities[k] = { num: a.num, name: a.name, shortDesc: a.shortDesc };
for (const [k, i] of Object.entries(full.items)) { const c = Object.assign({}, i); delete c.desc; slim.items[k] = c; }
const FIELD = require('./src/field.js');
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
const html = src('shell.html')
  .split('__VERSION__').join(version)
  .replace('__FIELD_SOURCE__', FIELD.source)
  .replace('__SMOGON_VERSION__', smogonLabel || '')
  .replace('__SMOGON__', () => safe(fs.readFileSync(smogonPath, 'utf8')))
  .replace('__DATA__', () => safe(JSON.stringify(slim)))
  .replace('__FIELD__', () => safe(src('field.js').replace("if (typeof module !== 'undefined') module.exports = FIELD;", 'window.FIELD = FIELD;')))
  .replace('__CALC__', () => safe(src('calc.js')))
  .replace('__APP__', () => safe(src('app.js')))
  .replace('__CALCSETS__', () => safe(fs.readFileSync(path.join(__dirname, 'data', 'calc-sets-gen3.json'), 'utf8')))
  .replace('__VAPI__', () => safe(src('vapi.js')))
  .replace('__METHOD__', () => safe(src('method.js')))
  .replace('__WORKSHOP__', () => safe(src('workshop.js')))
  .replace('__NEEDS__', () => safe(src('needs.js')))
  .replace('__SIMSTACK__', () => safe(['sim.js', 'player.js', 'leads.js'].map(src).join('\n;\n')))
  .replace('__ARCHDATA__', () => safe(fs.readFileSync(path.join(__dirname, 'data', 'archetypes-gen3.json'), 'utf8')))
  .replace('__ARCHETYPE__', () => safe(src('archetype.js')));
fs.writeFileSync(out, html);
console.log(`${out}: ${(html.length / 1024).toFixed(0)} KB`);
