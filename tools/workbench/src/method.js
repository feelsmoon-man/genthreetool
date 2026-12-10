// Method builder: vapicuno's step-by-step teambuilding (guide §8), driven by the reasoning engine.
//   4. The focus Pokémon A hurts some common switch-ins (X: 20–45%, not broken) and can't touch others (Y: <15%;
//      for a setup sweeper also its stoppers; for a Spiker the opposing spinners and the trappers that remove it).
//   5. B exploits X by overloading: it draws the same switch-ins and chips them, so the combined damage cracks them.
//   6. C beats Y and its cores (divide and conquer): reliable removal (trap and KO, Pursuit, Explosion, fast/priority OHKO)
//      counts fully, breaking it (45%+, beating its recovery) counts 0.6, and breaking Y's usual partners adds a little.
//   7. Repeat with the new members as the focus.
//   8. Refine: list remaining weaknesses and the single swap that best covers them.
// Every pick records its reason, and the top five candidates at each step are kept.
'use strict';

function makeMethod(V, sp, FIELD) {
  const usageOf = (n) => (V.entryBy[n] ? V.entryBy[n].usage : 0);
  const isAttacker = (s) => s.moves.some((m) => { const md = V.best(s, V.field[0].set); return md && md.avg > 0; });
  const PHAZE = ['Roar', 'Whirlwind', 'Haze'];

  // step 4: X and Y for a focus group
  function xy(team, focus) {
    V.setEnv(team);
    const X = new Map(), Y = new Map();
    for (const a of focus) {
      const g = V.goldilocks(a);
      if (g.support) continue;
      for (const c of g.switchIns) {
        if (c.usage < 5) continue;
        if (c.actual.avg >= 20 && c.actual.avg < V.T.breakAvg) {
          const e = X.get(c.foe) || { usage: c.usage, chips: [] }; e.chips.push({ by: a.species, avg: c.actual.avg }); X.set(c.foe, e);
        } else if (c.actual.avg < 15) {
          const e = Y.get(c.foe) || { usage: c.usage, why: [] }; e.why.push(`walls ${a.species}`); Y.set(c.foe, e);
        }
      }
      // a setup sweeper's stoppers
      const sw = V.sweepers([a]).list[0];
      if (sw) for (const r of sw.stoppers) if (V.fieldBy[r.foe] && r.usage >= 5) { const e = Y.get(r.foe) || { usage: r.usage, why: [] }; e.why.push(`stops ${a.species}`); Y.set(r.foe, e); }
      // a Spiker: opposing spinners undo it, opposing trappers remove it
      if (a.moves.includes('Spikes')) for (const f of V.field) {
        if (f.usage < 5) continue;
        if (f.set.moves.includes('Rapid Spin')) { const e = Y.get(f.name) || { usage: f.usage, why: [] }; e.why.push(`spins away ${a.species}'s Spikes`); Y.set(f.name, e); }
        if (V.removers([f.set].map((s) => Object.assign({}, s)), a.species).length === 0) {
          const steel = sp(a.species).types.includes('Steel'), grounded = !sp(a.species).types.includes('Flying') && a.ability !== 'Levitate';
          if ((f.set.ability === 'Magnet Pull' && steel) || (f.set.ability === 'Arena Trap' && grounded)) { const e = Y.get(f.name) || { usage: f.usage, why: [] }; e.why.push(`traps ${a.species}`); Y.set(f.name, e); }
        }
      }
    }
    return { X, Y };
  }

  // step 5: overload X
  function scoreB(team, X, c) {
    V.setEnv(team.concat([c]));
    const g = V.goldilocks(c); if (g.support) return { score: 0, why: [] };
    let score = 0; const why = [];
    for (const [foe, e] of X) {
      const si = g.switchIns.find((x) => x.foe === foe);
      if (!si || si.actual.avg < 20) continue;
      const sum = e.chips.reduce((t, x) => t + x.avg, 0) + si.actual.avg;
      // overloading means the combined chip cracks it (70%+); weaker chip gets little credit
      const share = sum >= 70 ? 1 : 0.25 * sum / 70;
      score += e.usage * share;
      why.push(`${foe} must also answer it (${e.chips.map((x) => `${x.by} ${Math.round(x.avg)}%`).join(' + ')} + ${Math.round(si.actual.avg)}%)`);
    }
    // what comes next: its own Goldilocks real target
    const rt = g.realTarget ? g.realTarget.actual.avg : 0;
    score += 0.2 * rt;
    return { score, why, next: g.realTarget ? `${g.realTarget.foe} ${Math.round(rt)}%` : null };
  }

  // how well a group already handles one Y member: 1 reliable removal (incl. wear down, then trap, 0.8), 0.6 breaks, 0.3 chips
  function handledValue(group, team, foe) {
    const f = V.fieldBy[foe]; if (!f) return 0;
    let v = 0;
    for (const m of group) {
      const rem = V.removers([m], foe, team).filter((x) => !/Explosion/.test(x));
      if (rem.length) v = Math.max(v, rem.some((x) => !/worn it down/.test(x)) ? 1 : 0.8);
      const h = V.best(m, f.set), rec = V.recovery(f.set);
      if (h.avg >= V.T.breakAvg) v = Math.max(v, !rec.r || h.avg >= rec.total ? 0.6 : 0.3);
    }
    return v;
  }
  // step 6: beat Y and its cores (divide and conquer: only what C adds over the team's non-core members counts)
  function scoreC(team, Y, c, coreN = 2) {
    V.setEnv(team.concat([c]));
    const helpers = team.slice(coreN);
    let score = 0; const why = [];
    // Explosion removes one Pokémon, once: credit it only for the single most valuable target
    let boomUsed = null;
    const boomTarget = (() => { let bt = null; for (const [foe, e] of Y) { const f = V.fieldBy[foe]; if (!f) continue; const r = V.removers([c], foe).filter((x) => !/Explosion/.test(x)); const bm = V.boom(c, f.set); if (!r.length && bm && bm.avg >= 70 && (!bt || e.usage > bt.usage)) bt = { foe, usage: e.usage }; } return bt && bt.foe; })();
    for (const [foe, e] of Y) {
      const f = V.fieldBy[foe]; if (!f) continue;
      let v = 0, how = '';
      const rem = V.removers([c], foe, team.concat([c])).filter((x) => !/Explosion/.test(x) || foe === boomTarget);
      if (rem.length) { const full = rem.find((x) => !/worn it down/.test(x)); v = full ? 1 : 0.8; how = (full || rem[0]).replace(`${c.species} `, ''); if (/Explosion/.test(full || '')) boomUsed = foe; }
      else {
        const h = V.best(c, f.set), rec = V.recovery(f.set);
        if (h.avg >= V.T.breakAvg && (!rec.r || h.avg >= rec.total)) { v = 0.6; how = `breaks it (${String(h.move).replace(/ \[.*\]/, '')} ${Math.round(h.avg)}%)`; }
        else if (h.avg >= V.T.breakAvg) { v = 0.3; how = `chips it (${Math.round(h.avg)}%, it outheals)`; }
      }
      const already = handledValue(helpers, team.concat([c]), foe);
      if (v <= already) continue;
      v -= already;
      if (already) how += ` (adds to a teammate that ${already >= 0.8 ? 'removes' : already >= 0.6 ? 'breaks' : 'chips'} it)`;
      // cores: Y's usual partners that C also breaks
      const mates = (FIELD.teammates[foe] || []).filter(([n]) => V.fieldBy[n] && V.best(c, V.fieldBy[n].set).avg >= V.T.breakAvg);
      const core = mates.reduce((t, [, share]) => t + share / 100, 0);
      score += e.usage * (v + 0.3 * core);
      why.push(`${foe} (${e.why.join(', ')}): ${how}${mates.length ? `; also breaks its partners ${mates.map(([n]) => n).join('/')}` : ''}`);
    }
    return { score, why };
  }

  // step 8 helper: remaining weaknesses of a full team
  function weaknesses(team) {
    const a = V.analyzeLight(team);
    const unchecked = a.threats.filter((t) => !t.by.length);
    const U = unchecked.reduce((s, t) => s + t.usage * (t.calc ? 0.35 : 1), 0);
    const noAns = a.pivots.filter((p) => !p.answers.length && !p.walls.length && !p.traps.length && !p.onLock.length);
    const grounded = team.filter((m) => !sp(m.species).types.includes('Flying') && m.ability !== 'Levitate').length;
    const S = a.env.spikesOnMe * grounded;
    return { U, D: noAns.reduce((s, p) => s + p.usage, 0), S, score: U + 0.6 * noAns.reduce((s, p) => s + p.usage, 0) + 3 * S,
      unchecked: unchecked.map((t) => t.foe), noAnswer: noAns.map((p) => p.foe), spikesOnMe: a.env.spikesOnMe, detail: a.env.detail };
  }

  // Threats to the core (a defensive core's first job): threat sets the team doesn't check yet, weighted by usage
  // (analysis sets 0.35) and by how many core members they threaten (2HKO once in). A candidate scores what it would check.
  function threatsToCore(team, core) {
    V.setEnv(team);
    const a = V.analyzeLight(team), T = new Map();
    for (const t of a.threats) {
      if (t.by.length) continue;
      const hit = core.filter((m) => t.threatens.some((x) => x.startsWith(`${m.species} (`))).map((m) => m.species);
      T.set(t.foe, { usage: t.usage, w: t.usage * (t.calc ? 0.35 : 1) * (1 + hit.length), hit, uses: t.uses });
    }
    return T;
  }
  function scoreT(team, T, c) {
    V.setEnv(team.concat([c]));
    const a = V.analyzeLight(team.concat([c]));
    let score = 0; const why = [];
    for (const t of a.threats) {
      const e = T.get(t.foe); if (!e) continue;
      const mine = t.by.find((x) => x.by === c.species); if (!mine) continue;
      score += e.w;
      why.push(`${t.foe}${e.uses ? ` after ${e.uses}` : ''}${e.hit.length ? ` (threatens ${e.hit.join(', ')})` : ''}: ${mine.ways.join('; ')}`);
    }
    why.sort((x, y) => (/threatens/.test(y) ? 1 : 0) - (/threatens/.test(x) ? 1 : 0));
    return { score, why };
  }
  // Enabling: the common switch-ins (5%+) each attacker on the team doesn't break and no teammate reliably removes.
  // Those become Y for a step-6 style pick (reliable removal 1, wear down then trap 0.8, break 0.6, chip 0.3).
  function attackerWalls(team) {
    V.setEnv(team);
    const a = V.analyzeLight(team), Y = new Map();
    for (const e of a.enable) for (const w of e.open || []) {
      const y = Y.get(w.foe) || { usage: w.usage, why: [] }; y.why.push(`walls ${e.by}`); Y.set(w.foe, y);
    }
    return Y;
  }

  // a plan is a list of steps: { kind: 'concept'|'B'|'C'|'refine', focus: 'core'|'last'|'lastTwo'|'concept'|'conceptAndCore', filter?, what? }
  // stepSpec says what one step is about and how to score a candidate, so a UI can score candidates a few at a time.
  // picked: the members chosen at earlier steps, in order.
  function stepSpec(core, picked, st, candidates, exclude, concept) {
    const team = core.concat(picked);
    const focus = st.focus === 'core' ? core : st.focus === 'concept' ? (concept ? [concept] : picked.slice(0, 1)) : st.focus === 'conceptAndCore' ? core.concat(concept ? [concept] : picked.slice(0, 1)) : st.focus === 'lastTwo' ? picked.slice(-2) : picked.slice(-1);
    const pool = (st.filter ? candidates.filter(st.filter) : candidates).filter((c) => !team.some((m) => m.species === c.species) && !(exclude && exclude(c)));
    let { X, Y } = (st.kind === 'B' || st.kind === 'C') && focus.length ? xy(team, focus) : { X: new Map(), Y: new Map() };
    const TT = st.kind === 'T' ? threatsToCore(team, core) : null;
    if (st.kind === 'E') Y = attackerWalls(team);
    // nothing to overload / nothing it can't touch / nothing threatening: fall through to step 8
    const kind = (st.kind === 'B' && !X.size) || ((st.kind === 'C' || st.kind === 'E') && !Y.size) || (st.kind === 'T' && !TT.size) ? 'refine' : st.kind;
    if (kind === 'T') {
      const top = [...TT.entries()].sort((x, y) => y[1].w - x[1].w).slice(0, 8).map(([f, e]) => `${f}${e.hit.length ? ` → ${e.hit.join('/')}` : ''}`);
      return { kind, team, pool, X, Y, TT, label: `Step T: answer what threatens ${core.map((m) => m.species).join(' + ')} (unchecked: ${top.join(', ')}${TT.size > 8 ? ` and ${TT.size - 8} more` : ''})`, scorer: (c) => scoreT(team, TT, c) };
    }
    if (kind === 'E') return { kind, team, pool, X, Y, label: `Step E: remove what walls the team's attackers (Y: ${[...Y.keys()].join(', ')})`, scorer: (c) => scoreC(team, Y, c, core.length) };
    const names = focus.map((m) => m.species).join(' + ');
    if (kind === 'B') return { kind, team, pool, X, Y, label: `Step 5: overload what ${names} hurts (X: ${[...X.keys()].join(', ')})`, scorer: (c) => scoreB(team, X, c) };
    if (kind === 'C') return { kind, team, pool, X, Y, label: `Step 6: beat what ${names} can't touch, and its cores (Y: ${[...Y.keys()].join(', ')})`, scorer: (c) => scoreC(team, Y, c, core.length) };
    return { kind, team, pool, X, Y, label: st.kind === 'concept' ? `Step 1: the concept piece (${st.what})` : 'Step 8: cover the remaining weaknesses',
      scorer: (c) => { const w = weaknesses(team.concat([c])); const u = [...new Set(w.unchecked)]; return { score: -w.score, why: [`unchecked: ${u.length ? u.slice(0, 8).join(', ') + (u.length > 8 ? ` and ${u.length - 8} more` : '') : 'none'}; Spikes on you ${w.spikesOnMe.toFixed(1)} layers`] }; } };
  }
  // rank scored rows: one set per species
  function rank(label, rows) {
    rows.sort((x, y) => y.score - x.score);
    const seen = new Set(), top = [];
    for (const r of rows) { if (seen.has(r.c.species)) continue; seen.add(r.c.species); top.push(r); }
    return { label, chosen: top[0], top: top.slice(0, 5), rank: (species) => top.findIndex((r) => r.c.species === species) + 1, all: top };
  }
  function run(core, candidates, plan, log) {
    const picked = [], steps = [];
    for (const st of plan) {
      const spec = stepSpec(core, picked, st, candidates);
      const step = rank(spec.label, spec.pool.map((c) => Object.assign({ c }, spec.scorer(c))));
      picked.push(step.chosen.c); steps.push(step);
      if (log) log(`  ${step.label.slice(0, 60)}… → ${step.chosen.c.species}`);
    }
    return { team: core.concat(picked), steps, final: weaknesses(core.concat(picked)) };
  }
  return { run, stepSpec, rank, weaknesses, xy };
}
if (typeof module !== 'undefined') module.exports = { makeMethod }; else window.makeMethod = makeMethod;
