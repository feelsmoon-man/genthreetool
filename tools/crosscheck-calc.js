// Cross-check extracted Gen 3 data against smogon/damage-calc's ADV tables (parsed, not executed).
// Usage: node crosscheck-calc.js <damage-calc-dir> <gen3-data.json>
'use strict';
const fs = require('fs');
const path = require('path');
const ts = require('/opt/node-tools/node_modules/typescript');
const [, , DC, DATA] = process.argv;
const D = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const toID = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');

function lit(n) {
  switch (n.kind) {
    case ts.SyntaxKind.StringLiteral: case ts.SyntaxKind.NoSubstitutionTemplateLiteral: return n.text;
    case ts.SyntaxKind.NumericLiteral: return Number(n.text);
    case ts.SyntaxKind.TrueKeyword: return true; case ts.SyntaxKind.FalseKeyword: return false;
    case ts.SyntaxKind.ArrayLiteralExpression: return n.elements.map(lit);
    case ts.SyntaxKind.ObjectLiteralExpression: { const o = {}; for (const p of n.properties) if (ts.isPropertyAssignment(p)) { const v = lit(p.initializer); if (v !== undefined) o[p.name.text ?? p.name.getText()] = v; } return o; }
    case ts.SyntaxKind.AsExpression: return lit(n.expression);
    default: return undefined;
  }
}
function deepMerge(a, b) { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object') ? deepMerge(a[k], v) : v; return o; }
function tables(file) {
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const t = {};
  src.forEachChild(st => { if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (d.initializer && ts.isObjectLiteralExpression(d.initializer)) t[d.name.text] = lit(d.initializer); });
  return t;
}
function adv(file) { const t = tables(file); let x = t.RBY; for (const k of Object.keys(x)) x[k] = x[k]; x = Object.fromEntries(Object.keys({ ...x, ...t.GSC_PATCH }).map(k => [k, deepMerge(x[k] || {}, t.GSC_PATCH[k] || {})])); return Object.fromEntries(Object.keys({ ...x, ...t.ADV_PATCH }).map(k => [k, deepMerge(x[k] || {}, t.ADV_PATCH[k] || {})])); }

const map = { hp: 'hp', at: 'atk', df: 'def', sa: 'spa', sd: 'spd', sp: 'spe' };
const sp = adv(path.join(DC, 'calc/src/data/species.ts'));
let sOK = 0; const sBad = [];
for (const [name, s] of Object.entries(sp)) {
  const mine = D.species[toID(name)];
  if (!mine) { if (!(s.bs && s.bs.sl)) sBad.push(`${name}: missing in extract`); continue; }
  const diffs = [];
  for (const [k, v] of Object.entries(s.bs || {})) if (map[k] && mine.baseStats[map[k]] !== v) diffs.push(`${map[k]} calc=${v} ps=${mine.baseStats[map[k]]}`);
  if (s.types && s.types.join('/') !== mine.types.join('/')) diffs.push(`types calc=${s.types} ps=${mine.types}`);
  const ca = Object.values(s.abilities || {}).join('/'); const ma = Object.values(mine.abilities).join('/');
  if (ca && !ma.split('/').includes(ca.split('/')[0])) diffs.push(`abilities calc=${ca} ps=${ma}`);
  if (diffs.length) sBad.push(`${name}: ${diffs.join('; ')}`); else sOK++;
}
const mv = adv(path.join(DC, 'calc/src/data/moves.ts'));
let mOK = 0; const mBad = [];
for (const [name, m] of Object.entries(mv)) {
  if (name === '(No Move)') continue;
  const mine = D.moves[toID(name)];
  if (!mine) { mBad.push(`${name}: missing in extract`); continue; }
  const diffs = [];
  if (m.bp !== undefined && m.bp !== mine.basePower) diffs.push(`bp calc=${m.bp} ps=${mine.basePower}`);
  if (m.type && m.type !== mine.type) diffs.push(`type calc=${m.type} ps=${mine.type}`);
  if (diffs.length) mBad.push(`${name}: ${diffs.join('; ')}`); else mOK++;
}
console.log(`species: ${sOK} match, ${sBad.length} differ`); sBad.forEach(x => console.log('  S', x));
console.log(`moves: ${mOK} match, ${mBad.length} differ`); mBad.forEach(x => console.log('  M', x));
