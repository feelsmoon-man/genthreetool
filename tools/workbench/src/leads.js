// Opposing lead distribution for the simulator's player: UD's lead table from vapicuno's archetype thread
// (metagame/leads.md). Each entry: species, Smogon calc set name (or an inline set), count.
'use strict';
const LEADS = [
  { species: 'Tyranitar', set: 'Pursuit', n: 19 },
  { species: 'Tyranitar', inline: { item: 'Leftovers', ability: 'Sand Stream', nature: 'Adamant', evs: { hp: 252, atk: 252, def: 0, spa: 0, spd: 4, spe: 0 }, moves: ['Rock Slide', 'Earthquake', 'Focus Punch', 'Fire Blast'] }, n: 13 },
  { species: 'Skarmory', set: 'Standard', n: 13 + 10 },
  { species: 'Salamence', set: 'Mixed', n: 13 },
  { species: 'Zapdos', set: 'Standard Offensive', n: 12 + 11 },
  { species: 'Salamence', set: 'Choice Band', n: 11 },
  { species: 'Metagross', set: 'Choice Band', n: 11 },
  { species: 'Tyranitar', set: 'Choice Band', n: 10 },
  { species: 'Tyranitar', set: 'Mixed', n: 8 },
];
// build sets with vapi's fromCalc (needs CALCSETS)
function leadField(V, CALCSETS) {
  const tot = LEADS.reduce((t, x) => t + x.n, 0);
  return LEADS.map((x) => {
    const set = x.inline ? Object.assign({ species: x.species, level: 100, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, boosts: {}, status: '' }, x.inline) : V.fromCalc(x.species, CALCSETS.sets[x.species]['OU ' + x.set]);
    return { set, w: x.n / tot };
  });
}
if (typeof module !== 'undefined') module.exports = { LEADS, leadField }; else window.SIM_LEADS = { LEADS, leadField };
