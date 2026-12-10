// Smogon analysis sets from smogon/damage-calc (src/js/data/sets/gen3.js), as data we control.
//   node calc-sets.js export <damage-calc dir> <calc-sets-gen3.json>
//       Reads the set file as JSON (never runs it) and keeps the OU sets.
//   node calc-sets.js fill <calc-sets-gen3.json> <partial.txt> <out.txt>
//       Fills a partial Showdown paste (species, item, the moves you know) from the best-matching named set.
//       Known moves are kept; the rest of the moves, nature, EVs, IVs and ability come from that set.
//       Matching: each known move scores 1 / (how many of that Pokémon's OU sets carry it), +1 if the item matches.
//       Force a set with a line "Calc set: <name>" (e.g. "Calc set: OU Offensive"); "Calc set: none" keeps the paste as is.
'use strict';
const fs = require('fs');
const path = require('path');
const STAT = { hp: 'HP', at: 'Atk', df: 'Def', sa: 'SpA', sd: 'SpD', sp: 'Spe' };

function exportSets(calcDir, outPath) {
  const src = fs.readFileSync(path.join(calcDir, 'src/js/data/sets/gen3.js'), 'utf8');
  const all = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
  const ou = {};
  for (const [species, sets] of Object.entries(all)) {
    for (const [name, set] of Object.entries(sets)) if (/^OU /.test(name)) (ou[species] = ou[species] || {})[name] = set;
  }
  const out = { source: 'smogon/damage-calc src/js/data/sets/gen3.js (Smogon analysis sets), OU only', sets: ou };
  fs.writeFileSync(outPath, JSON.stringify(out, null, 1));
  console.log(`${Object.keys(ou).length} Pokémon, ${Object.values(ou).reduce((s, x) => s + Object.keys(x).length, 0)} OU sets -> ${outPath}`);
}

const typeOf = (() => { // only used to avoid filling a second attack of a type already covered
  const T = { Surf: 'Water', 'Hydro Pump': 'Water', 'Ice Beam': 'Ice', Thunderbolt: 'Electric', Earthquake: 'Ground', 'Rock Slide': 'Rock', 'Fire Blast': 'Fire', Flamethrower: 'Fire', 'Giga Drain': 'Grass', 'Razor Leaf': 'Grass', 'Brick Break': 'Fighting', 'Focus Punch': 'Fighting', 'Body Slam': 'Normal', Return: 'Normal', 'Double-Edge': 'Normal', Crunch: 'Dark', Pursuit: 'Dark', 'Shadow Ball': 'Ghost', Psychic: 'Psychic', 'Meteor Mash': 'Steel', 'Dragon Claw': 'Dragon', 'Drill Peck': 'Flying' };
  return (m) => (/^Hidden Power (\w+)/.exec(m) || [])[1] || T[m] || null;
})();

function parseBlocks(text) {
  return text.replace(/\r/g, '').split(/\n\s*\n/).filter((b) => b.trim()).map((b) => {
    const L = b.split('\n').map((x) => x.trim()).filter(Boolean);
    const [head, item] = L[0].split(' @ ');
    const o = { species: head.trim(), item: (item || '').trim(), moves: [], lines: L, hint: null };
    for (const l of L.slice(1)) {
      let m;
      if ((m = /^Calc set:\s*(.+)$/i.exec(l))) o.hint = m[1].trim();
      else if ((m = /^-\s*(.+)$/.exec(l))) o.moves.push(m[1].replace(/\[(\w+)\]/, '$1').trim());
    }
    return o;
  });
}

function fill(setsPath, partialPath, outPath) {
  const { sets } = JSON.parse(fs.readFileSync(setsPath, 'utf8'));
  const out = [];
  for (const p of parseBlocks(fs.readFileSync(partialPath, 'utf8'))) {
    const mine = sets[p.species] || {};
    if (p.hint && /^none$/i.test(p.hint)) { out.push(p.lines.filter((l) => !/^Calc set:/i.test(l)).join('\n')); console.log(`${p.species}: kept as written`); continue; }
    const count = (mv) => Object.values(mine).filter((s) => s.moves.includes(mv)).length;
    const scored = Object.entries(mine).map(([name, s]) => ({
      name, s, score: p.moves.reduce((t, mv) => t + (s.moves.includes(mv) ? 1 / count(mv) : 0), 0) + (p.item && s.item === p.item ? 1 : 0),
    })).sort((a, b) => b.score - a.score);
    const pick = p.hint ? scored.find((x) => x.name.toLowerCase().includes(p.hint.toLowerCase())) : scored[0];
    if (!pick) { console.log(`${p.species}: no calc set${p.hint ? ` matching "${p.hint}"` : ''}; kept as written`); out.push(p.lines.filter((l) => !/^Calc set:/i.test(l)).join('\n')); continue; }
    const s = pick.s, moves = [...p.moves];
    for (const mv of s.moves) {
      if (moves.length >= 4) break;
      if (moves.includes(mv)) continue;
      const t = typeOf(mv);
      if (t && moves.some((x) => typeOf(x) === t)) continue;
      moves.push(mv);
    }
    for (const mv of s.moves) if (moves.length < 4 && !moves.includes(mv)) moves.push(mv);
    const evs = Object.entries(s.evs || {}).filter(([, v]) => v).map(([k, v]) => `${v} ${STAT[k]}`).join(' / ');
    const ivs = Object.entries(s.ivs || {}).map(([k, v]) => `${v} ${STAT[k]}`).join(' / ');
    const item = p.item || s.item;
    const L = [`${p.species} @ ${item}`, `Ability: ${s.ability}`];
    if (s.level && s.level !== 100) L.push(`Level: ${s.level}`);
    if (evs) L.push(`EVs: ${evs}`);
    L.push(`${s.nature} Nature`);
    if (ivs) L.push(`IVs: ${ivs}`);
    for (const mv of moves) L.push(`- ${mv.replace(/^Hidden Power (\w+)$/, 'Hidden Power [$1]')}`);
    out.push(L.join('\n'));
    const alt = scored.filter((x) => x !== pick && x.score > 0).slice(0, 2).map((x) => `${x.name} ${x.score.toFixed(2)}`).join(', ');
    const tie = !p.hint && scored[1] && scored[1].score === pick.score ? ' **TIE: add a Calc set: line to choose**' : '';
    console.log(`${p.species}: ${pick.name}${p.hint ? ' (forced)' : ` (score ${pick.score.toFixed(2)})`}${tie}${item !== s.item ? ` [item kept: ${item}; set has ${s.item}]` : ''}${alt ? `; next: ${alt}` : ''}`);
  }
  fs.writeFileSync(outPath, out.join('\n\n') + '\n');
}

const [cmd, a, b, c] = process.argv.slice(2);
if (cmd === 'export') exportSets(a, b);
else if (cmd === 'fill') fill(a, b, c);
else console.log('usage: node calc-sets.js export <damage-calc dir> <out.json> | fill <sets.json> <partial.txt> <out.txt>');
