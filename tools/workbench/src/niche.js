// Niche Finder (roadmap feature 3): what an underused Pokémon measurably does that its closest popular alternative doesn't.
// This module is the calc side (no simulation), so the page can use it too:
//   alternatives(set)            Pokémon that share this set's main job (data/roles-gen3.json), ranked by the other roles
//                                and types they share, then by field usage; only ones more used than it
//   profile(set, alt, field)     speed tier, type matchups, ability and moves it has that the alternative lacks, and the
//                                field Pokémon where the two differ most (damage dealt and taken, who moves first)
//   explain(set, alt, team)      for one opposing team: the members where swapping the alternative for it changes the most
// field: [{ set, w }] (w = how often it appears). Damage figures are expected % of max HP (Smogon calc via vapi's hit()).
// test/niche.js adds the simulation: real host teams with the alternative, played with each, against every field team.
'use strict';

function makeNiche({ V, D, SC, ROLES, Calc }) {
  const GEN = SC.Generations.get(3);
  const id = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const sp = (n) => D.species[id(n)];
  const TYPES = ['Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel'];
  const ABILITY_IMMUNE = { Levitate: 'Ground', 'Flash Fire': 'Fire', 'Volt Absorb': 'Electric', 'Water Absorb': 'Water', 'Wonder Guard': null };
  const eff = (atk, set) => { let m = sp(set.species).types.reduce((t, ty) => t * GEN.types.get(id(atk)).effectiveness[ty], 1);
    if (ABILITY_IMMUNE[set.ability] === atk) m = 0; if (set.ability === 'Thick Fat' && (atk === 'Fire' || atk === 'Ice')) m *= 0.5; return m; };
  const roleNames = Object.keys(ROLES).filter((k) => !k.startsWith('_'));
  const rolesOf = (s) => roleNames.filter((r) => ROLES[r].main.includes(s) || ROLES[r].niche.includes(s));
  const isAttack = (m) => { const md = D.moves[id(String(m).replace(/^Hidden Power.*/, 'Hidden Power'))]; return md && md.category !== 'Status'; };
  const SELF_KO = ['Explosion', 'Self-Destruct'];
  // best expected hit of a on d (Explosion and Focus Punch left out: one-time or conditional)
  function best(a, d) {
    let b = { move: '-', avg: 0 };
    for (const m of a.moves) { if (!isAttack(m) || SELF_KO.includes(m) || m === 'Focus Punch') continue; const h = V.hit(a, d, m); if (h && h.avg > b.avg) b = { move: m === 'Hidden Power' ? h.base || 'Hidden Power' : m, avg: h.avg }; }
    return b;
  }
  const speed = (s) => V.speedOf(s);

  // ---- the roles a given SET plays (not every role its species can play) ----
  // A role named after a move or an ability counts only if the set has it; the attacking roles go by what its attacks are
  // (Gen 3: physical or special by type); the rest (walls, resists, immunities) come with the species.
  const SPEC_T = ['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark'];
  const has = (set, ms) => set.moves.some((m) => ms.includes(m));
  const ROLE_TEST = {
    'Spikes': (s) => has(s, ['Spikes']), 'Rapid Spin': (s) => has(s, ['Rapid Spin']), 'Sandstream': (s) => s.ability === 'Sand Stream',
    'Explosion / Self-Destruct': (s) => has(s, SELF_KO), 'Beat Up': (s) => has(s, ['Beat Up']), 'Taunt': (s) => has(s, ['Taunt']),
    'Dragon Dance': (s) => has(s, ['Dragon Dance']), 'Curse': (s) => has(s, ['Curse']), 'Bulk Up': (s) => has(s, ['Bulk Up']), 'Agility': (s) => has(s, ['Agility']),
    'Speed Boost': (s) => s.ability === 'Speed Boost', 'Calm Mind': (s) => has(s, ['Calm Mind']), 'Roar, Whirlwind': (s) => has(s, ['Roar', 'Whirlwind']),
    'Haze': (s) => has(s, ['Haze']), 'Intimidate': (s) => s.ability === 'Intimidate', 'Water Absorb': (s) => s.ability === 'Water Absorb',
    'Reliable Recovery': (s) => has(s, ['Recover', 'Soft-Boiled', 'Milk Drink', 'Slack Off', 'Moonlight', 'Synthesis', 'Morning Sun']),
    'Wish': (s) => has(s, ['Wish']), 'Leech Seed': (s) => has(s, ['Leech Seed']), 'Pressure': (s) => s.ability === 'Pressure',
    'Arena trap': (s) => s.ability === 'Arena Trap', 'Magnet Pull': (s) => s.ability === 'Magnet Pull', 'Trace': (s) => s.ability === 'Trace',
    'Pursuit': (s) => has(s, ['Pursuit']), 'Mean Look': (s) => has(s, ['Mean Look', 'Block']), 'Perish Song': (s) => has(s, ['Perish Song']),
    'Baton Pass': (s) => has(s, ['Baton Pass']), 'Sleep': (s) => has(s, ['Spore', 'Sleep Powder', 'Hypnosis', 'Lovely Kiss', 'Sing', 'Grass Whistle', 'Yawn']),
    'Burn': (s) => has(s, ['Will-O-Wisp']), 'Paralysis': (s) => has(s, ['Thunder Wave', 'Stun Spore', 'Glare', 'Body Slam']), 'Toxic (frequent users)': (s) => has(s, ['Toxic']),
    'Natural Cure': (s) => s.ability === 'Natural Cure', 'Heal Bell': (s) => has(s, ['Heal Bell', 'Aromatherapy']), 'Refresh': (s) => has(s, ['Refresh']),
    'Guts': (s) => s.ability === 'Guts', 'Marvel Scale': (s) => s.ability === 'Marvel Scale', 'Knock Off': (s) => has(s, ['Knock Off']), 'Encore': (s) => has(s, ['Encore']),
    'Swift Swim': (s) => s.ability === 'Swift Swim', 'Swords Dance': (s) => has(s, ['Swords Dance']), 'Volt Absorb': (s) => s.ability === 'Volt Absorb', 'Flash Fire': (s) => s.ability === 'Flash Fire',
  };
  const ATTACK_ROLES = ['Choice Band / Physical Wallbreaker', 'Bulky Physical Attacker', 'Mixed Wallbreaker', 'Special Attacker', 'Fast Revenge Killers'];
  const WALL_ROLES = ['Mixed Wall', 'Physical Wall', 'Special Wall'];
  function attackKind(set) {
    const atk = set.moves.filter((m) => isAttack(m) && !SELF_KO.includes(m));
    const typeOf = (m) => (/^Hidden Power/.test(m) ? (Calc ? Calc.hiddenPower(set.ivs || {}).type : 'Dark') : (D.moves[id(m)] || {}).type);
    const spec = atk.filter((m) => SPEC_T.includes(typeOf(m))).length;
    return { n: atk.length, phys: atk.length - spec, spec };
  }
  // a role filled by a move or an ability counts for any species whose set has it (Alakazam isn't in the role list, but its
  // Calm Mind set plays the Calm Mind role); attacking roles by its attacks; the rest only if the role list names the species
  const PHYS_ROLES = ['Choice Band / Physical Wallbreaker', 'Bulky Physical Attacker'], SPEC_ROLES = ['Special Attacker'];
  const attackRole = (r, k) => (PHYS_ROLES.includes(r) ? k.phys >= 2 : SPEC_ROLES.includes(r) ? k.spec >= 2 : r === 'Mixed Wallbreaker' ? k.phys >= 1 && k.spec >= 1 && k.n >= 3 : r === 'Fast Revenge Killers' ? k.n >= 2 : null);
  function setRoles(set) {
    const k = attackKind(set), listed = rolesOf(set.species);
    return roleNames.filter((r) => {
      if (ROLE_TEST[r]) return ROLE_TEST[r](set);
      // an unlisted species plays an attacking role only with the stat for it (base 90+ in the attacking stat)
      const a = attackRole(r, k), bs = sp(set.species).baseStats;
      if (a !== null) return a && (listed.includes(r) || (r !== 'Fast Revenge Killers' && (PHYS_ROLES.includes(r) ? bs.atk >= 90 : SPEC_ROLES.includes(r) ? bs.spa >= 90 : bs.atk >= 90 && bs.spa >= 90)));
      return listed.includes(r); // walls, resists, immunities, spinblocking, weather clearing: the species brings them
    });
  }
  // roles teams are built around: if a set plays one, it is part of its main job
  const DEFINING = ['Spinblocker', 'Spikes', 'Rapid Spin', 'Arena trap', 'Magnet Pull', 'Baton Pass', 'Sandstream', 'Swift Swim'];
  // its main job: its attacking roles if it carries 2+ attacks (physical and special attackers each count as one job),
  // else its wall roles; plus any defining role
  function primaryRoles(set) {
    const r = setRoles(set), k = attackKind(set), def = r.filter((x) => DEFINING.includes(x));
    if (k.n >= 2) { const atk = r.filter((x) => ATTACK_ROLES.includes(x) && x !== 'Fast Revenge Killers'); if (atk.length) return atk.concat(def); }
    const wall = r.filter((x) => WALL_ROLES.includes(x));
    return wall.length || def.length ? wall.concat(def) : r.filter((x) => ROLE_TEST[x]);
  }
  // the Pokémon that can do a job: physical attackers are one pool (both physical roles), as are special ones
  const pool = (r) => (PHYS_ROLES.includes(r) ? PHYS_ROLES : [r]).flatMap((x) => ROLES[x].main.concat(ROLES[x].niche));
  // ---- alternatives: Pokémon that share this set's main job, ranked by how many of its other roles (and types) they share,
  // then by how often the field uses them; only ones more used than it ----
  function alternatives(set, usage = {}, n = 3) {
    const species = set.species, prim = primaryRoles(set), mine = setRoles(set), types = sp(species).types, u = (s) => usage[s] || 0;
    const cands = new Map();
    for (const r of prim) for (const o of pool(r)) if (o !== species && sp(o)) cands.set(o, true);
    return [...cands.keys()].map((o) => {
      const shared = mine.filter((r) => rolesOf(o).includes(r)), sharedTypes = sp(o).types.filter((t) => types.includes(t));
      return { species: o, shared: shared.concat(sharedTypes.map((t) => `${t} type`)), score: shared.length + sharedTypes.length, usage: u(o) };
    }).filter((x) => x.usage > u(species)).sort((a, b) => b.score - a.score || b.usage - a.usage).slice(0, n);
  }

  // ---- static profile against the field ----
  function profile(set, alt, field) {
    const tot = field.reduce((t, f) => t + f.w, 0) || 1;
    const share = (pred) => (100 * field.filter(pred).reduce((t, f) => t + f.w, 0)) / tot;
    const sp1 = speed(set), sp2 = speed(alt);
    const out = {
      speed: { mine: sp1, alt: sp2, outspeedsMine: share((f) => sp1 > speed(f.set)), outspeedsAlt: share((f) => sp2 > speed(f.set)),
        onlyMine: [...new Set(field.filter((f) => sp1 > speed(f.set) && sp2 <= speed(f.set)).map((f) => f.set.species))],
        onlyAlt: [...new Set(field.filter((f) => sp2 > speed(f.set) && sp1 <= speed(f.set)).map((f) => f.set.species))] },
      types: { mine: sp(set.species).types, alt: sp(alt.species).types, better: [], worse: [] },
      ability: { mine: set.ability, alt: alt.ability },
      moves: { onlyMine: set.moves.filter((m) => !alt.moves.includes(m)), onlyAlt: alt.moves.filter((m) => !set.moves.includes(m)) },
      rows: [],
    };
    for (const t of TYPES) { const a = eff(t, set), b = eff(t, alt); if (a < b) out.types.better.push(`${t} ×${a} (vs ×${b})`); else if (a > b) out.types.worse.push(`${t} ×${a} (vs ×${b})`); }
    // per field Pokémon: what each does to it and takes from it, and who moves first; sorted by how much the swap changes
    const seen = new Set();
    for (const f of field) {
      const key = f.set.species + '|' + f.set.moves.join(','); if (seen.has(key)) continue; seen.add(key);
      const w = field.filter((g) => g.set.species + '|' + g.set.moves.join(',') === key).reduce((t, g) => t + g.w, 0);
      const o1 = best(set, f.set), o2 = best(alt, f.set), i1 = best(f.set, set), i2 = best(f.set, alt);
      const fs = speed(f.set), first1 = sp1 > fs, first2 = sp2 > fs;
      // a one-number swing: damage dealt minus damage taken, +25 for moving first (same race the simulator's player scores)
      const net = (o, i, first) => Math.min(100, o.avg) - Math.min(100, i.avg) + (first ? 25 : -25);
      out.rows.push({ foe: f.set.species, set: f.set.setName || '', w, dealt: [o1, o2], taken: [i1, i2], first: [first1, first2], swing: net(o1, i1, first1) - net(o2, i2, first2) });
    }
    out.rows.sort((a, b) => Math.abs(b.swing) * b.w - Math.abs(a.swing) * a.w);
    return out;
  }

  // ---- for one opposing team: the members where the swap matters most ----
  function explain(set, alt, team, n = 2) {
    return profile(set, alt, team.map((s) => ({ set: s, w: 1 }))).rows.slice(0, n);
  }

  const r0 = (x) => Math.round(x);
  const short = (m) => String(m).replace(/^Hidden Power /, 'HP ');
  // one line per row: "Celebi: Shadow Ball 48% vs Megahorn 92%; takes Psychic 70% vs 55%; moves first ✓ vs ✓"
  const rowText = (r, a, b) => `${r.foe}${r.set ? ` (${r.set})` : ''}: ${a} ${short(r.dealt[0].move)} ${r0(r.dealt[0].avg)}% vs ${b} ${short(r.dealt[1].move)} ${r0(r.dealt[1].avg)}%; takes ${short(r.taken[0].move)} ${r0(r.taken[0].avg)}% vs ${short(r.taken[1].move)} ${r0(r.taken[1].avg)}%; ${r.first[0] === r.first[1] ? (r.first[0] ? 'both outspeed it' : 'it outspeeds both') : r.first[0] ? `only ${a} outspeeds it` : `only ${b} outspeeds it`}`;

  return { alternatives, profile, explain, rolesOf, setRoles, primaryRoles, rowText, best };
}

if (typeof module !== 'undefined') module.exports = { makeNiche }; else window.makeNiche = makeNiche;
