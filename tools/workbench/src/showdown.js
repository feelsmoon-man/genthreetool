// Showdown paste export and Gen 3 OU legality checks, shared by the workbench page and the node scripts.
// Sets use the engine's shape: { species, item, ability, nature, level, evs, ivs, moves }; Hidden Power is stored as the
// plain move 'Hidden Power' with its type in the IVs (as in the game). normalize() turns a typed 'Hidden Power Grass'
// (as the tuner names it) into that shape.
(function (root) {
  const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'], LABEL = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
  const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const blankIVs = () => ({ hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 });
  function normalize(set, D) {
    const ivs = Object.assign(blankIVs(), set.ivs || {}); let moves = set.moves.slice();
    const typed = moves.find((m) => /^Hidden Power \w+/.test(m));
    if (typed) { const t = typed.split(' ')[2]; Object.assign(ivs, blankIVs(), D.hpIVs[t] || {}); moves = moves.map((m) => (m === typed ? 'Hidden Power' : m)); }
    return Object.assign({}, set, { level: set.level || 100, ivs, evs: Object.assign({ hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, set.evs || {}), moves });
  }
  function exportSet(set0, D, Calc) {
    const set = normalize(set0, D), sp = D.species[id(set.species)];
    const lines = [`${sp ? sp.name : set.species}${set.item ? ' @ ' + set.item : ''}`, `Ability: ${set.ability}`];
    if (set.level !== 100) lines.push(`Level: ${set.level}`);
    const evs = STATS.filter((s) => set.evs[s]).map((s) => `${set.evs[s]} ${LABEL[s]}`); if (evs.length) lines.push(`EVs: ${evs.join(' / ')}`);
    lines.push(`${set.nature} Nature`);
    const ivs = STATS.filter((s) => set.ivs[s] !== 31).map((s) => `${set.ivs[s]} ${LABEL[s]}`); if (ivs.length) lines.push(`IVs: ${ivs.join(' / ')}`);
    const hp = Calc.hiddenPower(set.ivs);
    for (const m of set.moves) if (m) lines.push(`- ${m === 'Hidden Power' ? `Hidden Power [${hp.type}]` : m}`);
    return lines.join('\n');
  }
  // problems that would stop Showdown from accepting the set in Gen 3 OU (or that need a check)
  // known: optional { species: [move lists of Smogon sets] }; egg moves seen together in a Smogon set are known compatible
  function warnings(set0, D, known) {
    const set = normalize(set0, D), sp = D.species[id(set.species)], w = [];
    if (!sp) return [`unknown Pokémon ${set.species}`];
    const ls = D.learnsets[id(set.species)] || {};
    const total = STATS.reduce((s, k) => s + (+set.evs[k] || 0), 0);
    if (total > 510) w.push(`EVs total ${total} (max 510)`);
    STATS.forEach((k) => { if (set.evs[k] > 252) w.push(`${LABEL[k]} EVs over 252`); if (set.ivs[k] > 31 || set.ivs[k] < 0) w.push(`${LABEL[k]} IV out of range`); });
    if (!Object.values(sp.abilities || {}).includes(set.ability)) w.push(`${sp.name} can't have ${set.ability}`);
    if (set.item && D.items && !D.items[id(set.item)]) w.push(`unknown item ${set.item}`);
    if (!D.natures[set.nature]) w.push(`unknown nature ${set.nature}`);
    const chosen = set.moves.filter(Boolean);
    for (const m of chosen) { const s = ls[id(m)]; if (!s || !s.some((c) => c.startsWith('3') || /^[12]/.test(c))) w.push(`${sp.name} can't learn ${m} in Gen 3`); }
    if (new Set(chosen).size !== chosen.length) w.push('duplicate move');
    if (chosen.length > 4) w.push('more than four moves');
    const eggOnly = chosen.filter((m) => { const s = ls[id(m)]; return s && s.every((x) => x[1] === 'E'); });
    const seenTogether = known && (known[sp.name] || []).some((ms) => eggOnly.every((m) => ms.includes(m)));
    if (eggOnly.length > 1 && !seenTogether) w.push(`several egg-only moves (${eggOnly.join(', ')}): check they can be bred together`);
    if (sp.tier === 'Uber') w.push(`${sp.name} is banned from OU (Uber)`);
    if (['Sand Veil', 'Soundproof'].includes(set.ability)) w.push(`${set.ability} is banned in Gen 3 OU`);
    if (['Quick Claw', 'Bright Powder', 'Lax Incense'].includes(set.item)) w.push(`${set.item} is banned in Gen 3 OU`);
    if (chosen.some((m) => ['Swagger', 'Assist', 'Double Team', 'Minimize', 'Fissure', 'Guillotine', 'Horn Drill', 'Sheer Cold'].includes(m))) w.push('a banned move (Swagger, Assist, evasion or OHKO)');
    return w;
  }
  const api = { normalize, exportSet, warnings };
  if (typeof module !== 'undefined') module.exports = api; else root.Showdown = api;
})(typeof window !== 'undefined' ? window : this);
