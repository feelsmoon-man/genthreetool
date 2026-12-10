// Gen 3 (ADV) stat helpers for the editor: stat formula, Hidden Power type/power, speed with boosts and paralysis.
// Damage and KO chances come from Smogon's damage calculator (@smogon/calc), bundled separately.
// Works on plain objects so it runs in the browser and in node tests.
'use strict';
const Calc = (() => {
  const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const HP_ORDER = ['hp', 'atk', 'def', 'spe', 'spa', 'spd']; // the game's order for Hidden Power
  const HP_TYPES = ['Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark'];
  const fl = Math.floor;

  function natureMult(natures, nature, stat) {
    const n = natures[nature];
    if (!n || n.plus === n.minus) return 1;
    return n.plus === stat ? 1.1 : n.minus === stat ? 0.9 : 1;
  }
  function stat(natures, s, base, iv, ev, level, nature) {
    if (s === 'hp') return base === 1 ? 1 : fl(((base * 2 + iv + fl(ev / 4)) * level) / 100) + level + 10;
    return fl((fl(((base * 2 + iv + fl(ev / 4)) * level) / 100) + 5) * natureMult(natures, nature, s));
  }
  function allStats(natures, species, set) {
    const out = {};
    for (const s of STATS) out[s] = stat(natures, s, species.baseStats[s], set.ivs[s], set.evs[s], set.level, set.nature);
    return out;
  }
  function hiddenPower(ivs) {
    let t = 0, p = 0, i = 1;
    for (const s of HP_ORDER) { t += i * (ivs[s] % 2); p += i * (fl(ivs[s] / 2) % 2); i *= 2; }
    return { type: HP_TYPES[fl((t * 15) / 63)], power: fl((p * 40) / 63) + 30 };
  }
  // stat stages: (2+n)/2 up, 2/(2-n) down
  function boosted(v, stage) {
    if (!stage) return v;
    return stage > 0 ? fl((v * (2 + stage)) / 2) : fl((v * 2) / (2 - stage));
  }
  function speed(natures, species, set, opts = {}) {
    let s = boosted(allStats(natures, species, set).spe, (set.boosts && set.boosts.spe) || 0);
    if (set.status === 'par') s = fl(s / 4);
    const w = opts.weather;
    if ((set.ability === 'Swift Swim' && w === 'Rain') || (set.ability === 'Chlorophyll' && w === 'Sun')) s *= 2;
    return s;
  }

  return { STATS, HP_TYPES, stat, allStats, hiddenPower, boosted, speed };
})();
if (typeof module !== 'undefined') module.exports = Calc;
