// First team builder: fills the open slots around a core using the reasoning engine's own verdicts.
// Candidates: every Smogon OU analysis set in the damage calc (not limited by usage).
// Score (lower is better), all weighted by ladder usage:
//   U = threats left unchecked by the threat check (field sets, second sets, analysis sets at 0.35 weight)
//   D = field Pokémon with no answer, wall, trap or Choice-lock switch-in
//   O = walls in the backbones that nothing on the team breaks (Explosion counts half)
// plus archetype goals. Beam search: add one Pokémon at a time, keep the best few partial teams.
'use strict';
const ARCH = {
  // S = Spikes on your side (expected layers × grounded members), R = Spikes on their side (a reward), E = enabling
  // F = checks the opponent can trap away. Stall plays long games, so Spikes on your side (S) cost it more.
  // R is now expected Spikes damage dealt per game (% HP; one layer ≈ 240), so its weights are per % HP.
  // P = 100 − the best breaker's Goldilocks damage after removals; M = usage of that breaker's punishers nobody can come in on.
  offense: { label: 'Offensive balance', w: { U: 1, D: 0.6, O: 1.2, S: 3, R: 0.025, E: 0.5, F: 1, P: 0.5, M: 0.5 } },
  curselax: { label: 'CurseLax setup', w: { U: 1, D: 0.6, O: 0.5, S: 4, R: 0.025, E: 0.3, F: 1 }, must: (s) => s.species === 'Snorlax' && s.moves.includes('Curse') },
  stall: { label: 'Spikes stall', w: { U: 1.3, D: 1, O: 0.3, S: 8, R: 0.085, E: 0.2, F: 1.3 }, must: (s) => s.moves.includes('Spikes') },
};
const GHOSTS = ['Gengar', 'Misdreavus', 'Dusclops', 'Sableye', 'Shedinja', 'Haunter'];

function makeBuilder(V, sp) {
  const usage = (name) => (V.entryBy[name] ? V.entryBy[name].usage : 0);
  // fragility: chance (by usage) that the opponent brings a trapper that catches and KOs this member
  // (Magnet Pull vs Steel, Arena Trap vs grounded), i.e. the reason for Skarmdug/Skarmmag and Porygon2 vs Dugtrio
  const trappers = V.fieldAll.filter((f) => ['Magnet Pull', 'Arena Trap'].includes(f.set.ability));
  const fragCache = new Map();
  function fragility(m) {
    const k = `${m.species}|${m.moves.join('/')}|${m.item}`;
    if (fragCache.has(k)) return fragCache.get(k);
    let p = 0;
    for (const f of trappers) {
      const t = f.set, steel = sp(m.species).types.includes('Steel'), grounded = !sp(m.species).types.includes('Flying') && m.ability !== 'Levitate';
      if (!((t.ability === 'Magnet Pull' && steel) || (t.ability === 'Arena Trap' && grounded))) continue;
      const o = V.best(t, m), inc = V.best(m, t), faster = V.speedOf(t) > V.speedOf(m);
      const lk = (h) => h.ko.n === 1 || (h.ko.n === 2 && h.ko.chance >= 0.5);
      if ((faster && lk(o)) || (o.ko.n === 1 && o.ko.chance >= 0.5 && inc.hi < 100) || (2 * inc.hi < 100 && lk(o))) p += f.usage / 100;
    }
    p = Math.min(1, p); fragCache.set(k, p); return p;
  }
  function components(team, arch) {
    const a = V.analyzeLight(team);
    const unchecked = a.threats.filter((t) => !t.by.length);
    const U = unchecked.reduce((s, t) => s + t.usage * (t.calc ? 0.35 : 1), 0);
    // a threat whose every check can be trapped away is only as checked as the chance the opponent lacks that trapper
    const byName = Object.fromEntries(team.map((m) => [m.species, m]));
    const fragile = [];
    let F = 0;
    for (const t of a.threats) if (t.by.length) {
      const pAll = t.by.reduce((pp, x) => pp * fragility(byName[x.by]), 1);
      if (pAll > 0.05) { F += t.usage * (t.calc ? 0.35 : 1) * pAll; fragile.push(`${t.foe} (${Math.round(100 * pAll)}%)`); }
    }
    const noAns = a.pivots.filter((p) => !p.answers.length && !p.walls.length && !p.traps.length && !p.onLock.length);
    const D = noAns.reduce((s, p) => s + p.usage, 0);
    const seen = new Map();
    for (const b of a.backbones) for (const m of b.members) {
      const broken = m.breakers.length || m.boostedBreakers.length || m.tauntBreakers.length;
      const v = broken ? 0 : m.boomers.length ? 0.5 : 1;
      seen.set(m.name, Math.min(seen.has(m.name) ? seen.get(m.name) : 1, v));
    }
    const unbroken = [...seen].filter(([, v]) => v > 0);
    const O = unbroken.reduce((s, [n, v]) => s + usage(n) * v, 0);
    const extra = {};
    // Spikes economy
    const grounded = team.filter((m) => !sp(m.species).types.includes('Flying') && m.ability !== 'Levitate').length;
    const S = a.env.spikesOnMe * grounded, R = a.spikesDealt; // R: expected Spikes damage dealt per game (% HP)
    extra.spikes = { onMe: a.env.spikesOnMe, onThem: a.env.spikesOnThem, detail: a.env.detail };
    // enabling: the best-enabled breaker among the non-core members (its unremoved walls), plus a little for the rest
    const coreN = 2;
    const costs = a.enable.slice(coreN).filter((e) => !e.support).map((e) => ({ by: e.by, cost: e.cost, open: e.open.map((w) => w.foe) }));
    const bestE = costs.length ? costs.reduce((x, y) => (y.cost < x.cost ? y : x)) : { cost: 100, open: [] };
    const E = bestE.cost + 0.2 * costs.reduce((t, c) => t + c.cost, 0);
    extra.enabled = bestE;
    // momentum (offense): the best non-core breaker's power after removals, and whether teammates can come in on its punishers
    const brk = a.enable.slice(coreN).filter((e) => !e.support);
    const top = brk.length ? brk.reduce((x, y) => (y.power > x.power ? y : x)) : null;
    const P = top ? 100 - top.power : 100;
    const coverOf = (foe, self) => { const pv = a.pivots.find((x) => x.foe === foe); return pv && [...pv.answers, ...pv.walls, ...pv.onLock].some((n) => n !== self); };
    const unsupported = top ? top.punishers.filter((x) => !coverOf(x.foe, top.by)) : [];
    const M = unsupported.reduce((t, x) => t + x.usage, 0);
    extra.breaker = top ? { by: top.by, power: top.power, target: top.target, unsupported: unsupported.map((x) => x.foe) } : null;
    if (arch === 'curselax') {
      const lax = a.sweepers.list.find((x) => x.by === 'Snorlax');
      const mates = team.filter((m) => m.species !== 'Snorlax');
      // reliable removal (trap and KO, Pursuit, Explosion, fast/priority OHKO) = 0; only chipped (45%+) = half; nothing = full
      const left = (foe) => {
        const fs = V.entryBy[foe] && V.entryBy[foe].set; if (!fs) return 0;
        if (V.fieldBy[foe] && V.removers(mates, foe).length) return 0;
        return mates.some((m) => V.best(m, fs).avg >= V.T.breakAvg) ? 0.5 : 1;
      };
      const stop = lax ? [...new Set([...lax.stoppers.map((r) => r.foe), ...lax.statusStop.map((x) => x.foe), ...lax.countered])] : [];
      extra.laxStoppersLeft = stop.filter((f) => left(f) > 0).map((f) => (left(f) === 0.5 ? `${f} (chip only)` : f));
      extra.L = 2 * stop.reduce((s, f) => s + usage(f) * left(f), 0);
    }
    if (arch === 'stall') {
      // spinners / own spin / spinblocking now live in the Spikes economy (S and R); a phazer racks up Spikes damage
      extra.spinnersLeft = a.env.detail.unhandledSpinners;
      extra.noSpin = !a.env.detail.spinner;
      extra.noPhazer = !team.some((m) => ['Roar', 'Whirlwind', 'Haze'].some((x) => m.moves.includes(x)));
      extra.L = extra.noPhazer ? 20 : 0;
    }
    const w = ARCH[arch].w;
    const score = w.U * U + w.D * D + w.O * O + w.S * S - w.R * R + w.E * E + w.F * F + (w.P || 0) * P + (w.M || 0) * M + (extra.L || 0);
    extra.fragile = fragile;
    return { score, U, D, O, S, R, E, F, P, M, L: extra.L || 0, unchecked: unchecked.map((t) => t.foe), noAnswer: noAns.map((p) => p.foe), unbroken: unbroken.map(([n]) => n), extra };
  }
  const key = (team) => team.map((m) => `${m.species}|${m.moves.join('/')}`).sort().join(' + ');
  function build(core, candidates, arch, beam = 3) {
    let frontier = [{ team: core }];
    const slots = 6 - core.length;
    for (let step = 0; step < slots; step++) {
      const seenTeams = new Set(), next = [];
      for (const node of frontier) {
        let pool = candidates.filter((c) => !node.team.some((m) => m.species === c.species));
        const needs = ARCH[arch].must && !node.team.some(ARCH[arch].must);
        if (needs && step === 0) pool = pool.filter(ARCH[arch].must); // the archetype's defining piece goes in first
        for (const c of pool) {
          const team = node.team.concat([c]), k = key(team);
          if (seenTeams.has(k)) continue; seenTeams.add(k);
          next.push({ team, ...components(team, arch) });
        }
      }
      next.sort((x, y) => x.score - y.score);
      frontier = next.slice(0, beam);
      process.stderr.write(`  step ${step + 1}/${slots}: ${next.length} teams scored, best ${frontier[0].score.toFixed(1)} (${frontier[0].team.slice(core.length).map((m) => m.species).join(', ')})\n`);
    }
    // hill-climb: try every single swap of a non-core slot; keep improving until nothing helps
    const out = [];
    for (const node of frontier) {
      let cur = node, improved = true, passes = 0;
      while (improved && passes < 4) {
        improved = false; passes++;
        for (let i = core.length; i < 6; i++) for (const c of candidates) {
          if (cur.team.some((m, j) => j !== i && m.species === c.species)) continue;
          const team = cur.team.slice(); team[i] = c;
          if (ARCH[arch].must && !team.some(ARCH[arch].must)) continue;
          const r = components(team, arch);
          if (r.score < cur.score - 1e-9) { cur = { team, ...r }; improved = true; }
        }
        process.stderr.write(`  hill-climb pass ${passes}: ${cur.score.toFixed(1)} (${cur.team.slice(core.length).map((m) => m.species).join(', ')})\n`);
      }
      if (!out.some((o) => key(o.team) === key(cur.team))) out.push(cur);
    }
    return out.sort((x, y) => x.score - y.score);
  }
  // why a pool Pokémon was not picked: best swap into a non-core slot, and what changes
  function swapReport(best, core, setsBySpecies, species, arch) {
    let top = null;
    for (const s of setsBySpecies[species] || []) for (let i = core.length; i < 6; i++) {
      const team = best.team.slice(); const out = team[i]; team[i] = s;
      if (team.filter((m) => m.species === s.species).length > 1) continue;
      if (ARCH[arch].must && !team.some(ARCH[arch].must)) continue;
      const c = components(team, arch);
      if (!top || c.score < top.c.score) top = { set: s, out, c };
    }
    return top;
  }
  return { build, components, swapReport };
}
module.exports = { makeBuilder, ARCH };
