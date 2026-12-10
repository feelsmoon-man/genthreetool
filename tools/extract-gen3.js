// Extract Gen 3 data from a Pokemon Showdown checkout WITHOUT executing its code.
// Parses each data file's syntax tree with the TypeScript parser and keeps only literal values.
// Usage: node extract-gen3.js <showdown-dir> <out-dir>
'use strict';
const fs = require('fs');
const path = require('path');
const ts = require('/opt/node-tools/node_modules/typescript');

const [, , PS, OUT] = process.argv;
if (!PS || !OUT) { console.error('usage: node extract-gen3.js <showdown-dir> <out-dir>'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });

const FN = Symbol('fn');
function lit(node) {
  switch (node.kind) {
    case ts.SyntaxKind.StringLiteral:
    case ts.SyntaxKind.NoSubstitutionTemplateLiteral: return node.text;
    case ts.SyntaxKind.NumericLiteral: return Number(node.text);
    case ts.SyntaxKind.TrueKeyword: return true;
    case ts.SyntaxKind.FalseKeyword: return false;
    case ts.SyntaxKind.NullKeyword: return null;
    case ts.SyntaxKind.PrefixUnaryExpression:
      if (node.operator === ts.SyntaxKind.MinusToken) { const v = lit(node.operand); return typeof v === 'number' ? -v : undefined; }
      return undefined;
    case ts.SyntaxKind.ArrayLiteralExpression: return node.elements.map(lit).filter(v => v !== undefined && v !== FN);
    case ts.SyntaxKind.ObjectLiteralExpression: {
      const o = {};
      const fns = [];
      for (const p of node.properties) {
        const key = p.name && (p.name.text ?? p.name.getText());
        if (key === undefined) continue;
        if (ts.isMethodDeclaration(p) || ts.isGetAccessor(p)) { fns.push(key); continue; }
        if (ts.isPropertyAssignment(p)) {
          const init = p.initializer;
          if (ts.isFunctionExpression(init) || ts.isArrowFunction(init)) { fns.push(key); continue; }
          const v = lit(init);
          if (v === FN) { fns.push(key); continue; }
          if (v !== undefined) o[key] = v;
        }
      }
      if (fns.length) Object.defineProperty(o, '_fns', { value: fns, enumerable: true, writable: true });
      return o;
    }
    case ts.SyntaxKind.AsExpression:
    case ts.SyntaxKind.SatisfiesExpression:
    case ts.SyntaxKind.ParenthesizedExpression: return lit(node.expression);
    default: return undefined; // identifiers, calls, etc. are skipped
  }
}

function readTable(file, exportName) {
  if (!fs.existsSync(file)) return null;
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  let table = null;
  src.forEachChild(st => {
    if (!ts.isVariableStatement(st)) return;
    for (const d of st.declarationList.declarations) {
      if (d.name.text === exportName && d.initializer) table = lit(d.initializer);
    }
  });
  return table;
}

// Mod chain, nearest-last: base (gen9) <- gen8 <- gen7 <- gen6 <- gen5 <- gen4 <- gen3
const CHAIN = ['gen8', 'gen7', 'gen6', 'gen5', 'gen4', 'gen3'];
function mergeEntry(parent, child) {
  if (!child.inherit || !parent) { const c = { ...child }; delete c.inherit; return c; }
  const out = { ...parent };
  for (const [k, v] of Object.entries(child)) {
    if (k === 'inherit') continue;
    if (k === '_fns') { out._fns = [...new Set([...(parent._fns || []), ...v])]; continue; }
    out[k] = v;
  }
  // a literal override of a key drops that key from _fns; a function override drops the literal
  if (child._fns) for (const f of child._fns) if (f in out && f !== '_fns' && !(f in child)) delete out[f];
  return out;
}
function loadChained(fileName, exportName) {
  let table = readTable(path.join(PS, 'data', fileName), exportName) || {};
  for (const mod of CHAIN) {
    const t = readTable(path.join(PS, 'data', 'mods', mod, fileName), exportName);
    if (!t) continue;
    table = { ...table };
    for (const [id, entry] of Object.entries(t)) table[id] = mergeEntry(table[id], entry);
  }
  return table;
}

// Text (descriptions): entry.gen3 ?? entry.gen4 ?? ... ?? entry
function genText(entry) {
  if (!entry) return {};
  const out = { desc: entry.desc, shortDesc: entry.shortDesc };
  for (const g of ['gen8', 'gen7', 'gen6', 'gen5', 'gen4', 'gen3']) {
    if (entry[g]) { if (entry[g].desc) out.desc = entry[g].desc; if (entry[g].shortDesc) out.shortDesc = entry[g].shortDesc; }
  }
  if (!out.shortDesc) out.shortDesc = out.desc;
  return out;
}

// ---------- Abilities (Gen 3 = num 1..76) ----------
const abilitiesRaw = loadChained('abilities.ts', 'Abilities');
const abilityText = readTable(path.join(PS, 'data/text/abilities.ts'), 'AbilitiesText') || {};
const abilities = {};
const abilityByName = {};
for (const [id, a] of Object.entries(abilitiesRaw)) {
  if (!a.num || a.num < 1 || a.num > 76 || a.isNonstandard) continue;
  const t = genText(abilityText[id]);
  abilities[id] = { num: a.num, name: a.name, shortDesc: t.shortDesc, desc: t.desc };
  abilityByName[a.name] = id;
}

// ---------- Type chart ----------
const typeRaw = loadChained('typechart.ts', 'TypeChart');
const DMG = { 0: 1, 1: 2, 2: 0.5, 3: 0 }; // Showdown damageTaken codes
const GEN3_TYPES = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel'];
const PHYSICAL_TYPES = ['Normal', 'Fighting', 'Poison', 'Ground', 'Flying', 'Bug', 'Rock', 'Ghost', 'Steel'];
const typechart = {}; // typechart[defender][attacker] = multiplier
for (const def of GEN3_TYPES) {
  const e = typeRaw[def.toLowerCase()];
  typechart[def] = {};
  for (const atk of GEN3_TYPES) typechart[def][atk] = DMG[e.damageTaken[atk] ?? 0];
}
const hpIVs = {};
for (const t of GEN3_TYPES) { const e = typeRaw[t.toLowerCase()]; if (e.HPivs) hpIVs[t] = e.HPivs; }

// ---------- Moves (Gen 3 = num 1..354) ----------
const movesRaw = loadChained('moves.ts', 'Moves');
const moveText = readTable(path.join(PS, 'data/text/moves.ts'), 'MovesText') || {};
const moves = {};
for (const [id, m] of Object.entries(movesRaw)) {
  if (!m.num || m.num < 1 || m.num > 354 || m.isNonstandard === 'Past' && false) continue;
  if (m.isZ || m.isMax) continue;
  const t = genText(moveText[id]);
  const category = m.category === 'Status' ? 'Status' : (PHYSICAL_TYPES.includes(m.type) ? 'Physical' : 'Special');
  const mv = {
    num: m.num, name: m.name, type: m.type, category, basePower: m.basePower ?? 0,
    accuracy: m.accuracy, pp: m.pp, priority: m.priority ?? 0, target: m.target,
    flags: Object.keys(m.flags || {}).filter(k => m.flags[k]),
  };
  for (const k of ['secondary', 'secondaries', 'boosts', 'self', 'selfBoost', 'status', 'volatileStatus', 'drain', 'recoil', 'heal', 'multihit', 'critRatio', 'willCrit', 'ohko', 'selfdestruct', 'forceSwitch', 'selfSwitch', 'weather', 'sideCondition', 'pseudoWeather', 'ignoreImmunity', 'damage', 'breaksProtect', 'stallingMove', 'sleepUsable', 'struggleRecoil', 'thawsTarget', 'hasCrashDamage', 'mindBlownRecoil', 'noPPBoosts', 'isNonstandard']) {
    if (m[k] !== undefined) mv[k] = m[k];
  }
  if (m._fns && m._fns.length) mv.customLogic = m._fns; // behaviour lives in code; the engine must implement it
  mv.shortDesc = t.shortDesc; mv.desc = t.desc;
  moves[id] = mv;
}

// ---------- Items (Gen <= 3) ----------
const itemsRaw = loadChained('items.ts', 'Items');
const itemText = readTable(path.join(PS, 'data/text/items.ts'), 'ItemsText') || {};
const items = {};
for (const [id, it] of Object.entries(itemsRaw)) {
  if (!it.gen || it.gen > 3 || !it.num || it.num < 0) continue;
  const t = genText(itemText[id]);
  const o = { num: it.num, name: it.name, gen: it.gen };
  for (const k of ['isBerry', 'naturalGift', 'isChoice', 'onPlate', 'fling', 'isNonstandard']) if (it[k] !== undefined) o[k] = it[k];
  if (it._fns && it._fns.length) o.customLogic = it._fns;
  o.shortDesc = t.shortDesc; o.desc = t.desc;
  items[id] = o;
}

// ---------- Species (Gen 3 = num 1..386) ----------
const dexRaw = loadChained('pokedex.ts', 'Pokedex');
const fmtRaw = loadChained('formats-data.ts', 'FormatsData');
const learnRaw = loadChained('learnsets.ts', 'Learnsets');
const toID = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
const species = {};
for (const [id, s] of Object.entries(dexRaw)) {
  if (!s.num || s.num < 1 || s.num > 386) continue;
  const forme = s.forme || '';
  // Gen 3 formes: Deoxys formes, Castform weather formes (in-battle), Unown letters (cosmetic)
  const okForme = !forme || (s.baseSpecies === 'Deoxys') || (s.baseSpecies === 'Castform') || (s.baseSpecies === 'Unown');
  if (!okForme) continue;
  const ab = {};
  for (const [slot, name] of Object.entries(s.abilities || {})) {
    if (slot === 'H' || slot === 'S') continue;
    if (abilityByName[name]) ab[slot] = name;
  }
  const f = fmtRaw[id] || {};
  species[id] = {
    num: s.num, name: s.name, types: s.types, baseStats: s.baseStats, abilities: ab,
    weightkg: s.weightkg, genderRatio: s.genderRatio, gender: s.gender,
    prevo: s.prevo, evos: (s.evos || []).filter(e => dexRaw[toID(e)] && dexRaw[toID(e)].num <= 386),
    evoLevel: s.evoLevel, evoType: s.evoType, baseSpecies: s.baseSpecies, forme: s.forme,
    eggGroups: s.eggGroups,
    tier: f.tier, isNonstandard: f.isNonstandard ?? s.isNonstandard,
  };
  if (s.battleOnly) species[id].battleOnly = s.battleOnly;
}

// ---------- Learnsets: Gen 3 sources only, prevo moves merged ----------
function gen3Sources(arr) { return (arr || []).filter(src => src[0] === '3'); }
function ownLearnset(id) {
  const out = {};
  const e = learnRaw[id];
  if (!e || !e.learnset) return out;
  for (const [mv, srcs] of Object.entries(e.learnset)) {
    const g = gen3Sources(srcs);
    if (g.length && moves[mv]) out[mv] = g;
  }
  return out;
}
const learnsets = {};
const eventData = {};
for (const id of Object.keys(species)) {
  const s = species[id];
  let lid = id;
  if (s.baseSpecies && s.baseSpecies !== s.name && !learnRaw[id]) lid = toID(s.baseSpecies); // formes share base learnset unless listed
  const merged = {};
  const chain = [];
  let cur = lid;
  while (cur) { chain.push(cur); const p = dexRaw[cur] && dexRaw[cur].prevo; cur = p ? toID(p) : null; }
  for (const cid of chain) {
    const own = ownLearnset(cid);
    for (const [mv, srcs] of Object.entries(own)) {
      const tagged = cid === lid ? srcs : srcs.map(x => x + '@' + cid); // moves from a pre-evolution are tagged with where they come from
      merged[mv] = [...(merged[mv] || []), ...tagged];
    }
    const ev = learnRaw[cid] && learnRaw[cid].eventData;
    if (ev) { const g3 = ev.filter(e => e.generation === 3); if (g3.length) eventData[cid] = g3; }
  }
  learnsets[id] = merged;
  if (learnRaw[lid] && learnRaw[lid].eventOnly) species[id].eventOnly = true;
}

// ---------- Natures ----------
const naturesRaw = readTable(path.join(PS, 'data/natures.ts'), 'Natures') || {};
const natures = {};
for (const n of Object.values(naturesRaw)) natures[n.name] = { plus: n.plus || null, minus: n.minus || null };

// ---------- Write ----------
const meta = { source: 'smogon/pokemon-showdown', extractedBy: 'tools/extract-gen3.js (syntax-tree parse; no repo code executed)', generatedAt: new Date().toISOString() };
const files = { species, learnsets, eventData, moves, abilities, items, typechart, hpIVs, natures, meta };
for (const [k, v] of Object.entries(files)) fs.writeFileSync(path.join(OUT, `gen3-${k}.json`), JSON.stringify(v));
fs.writeFileSync(path.join(OUT, 'gen3-data.json'), JSON.stringify(files));
console.log('species', Object.keys(species).length, 'moves', Object.keys(moves).length, 'abilities', Object.keys(abilities).length, 'items', Object.keys(items).length, 'learnsets', Object.keys(learnsets).length, 'eventSpecies', Object.keys(eventData).length);
