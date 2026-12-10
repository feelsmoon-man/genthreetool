// Team-needs tuning: change moves, EVs and natures to fix THIS team's unmet needs (the needs judge's list), not to chase
// generic per-set benchmarks. Example (user, 2026-12-04): "if a team is weak to Swampert it can run Hidden Power Grass on
// something". For the team's biggest unmet needs (threats nothing handles, speed problems), it drafts targeted edits on every
// member: a legal attacking move that hits the threat hard (any Gen 3 learnset move, every Hidden Power type) in place of
// the member's least useful attack; EVs to take the threat's hit; EVs or a nature to outspeed it. Quick calcs pre-screen the
// drafts; the best few are scored with the whole-team judge; the edit that improves the team most is kept, and it repeats
// (up to MAXEDITS). Guardrails: every member keeps doing its article jobs, identity moves (recovery, setup, status, hazards,
// phazing, support, Explosion, Pursuit) are never replaced, and a nature never lowers a stat the set attacks with.
function makeTeamTuner({ V, D, N, fills }) {
  const id = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const fset = (x) => (V.fieldBy[x] ? V.fieldBy[x].set : null);
  const totU = V.field.reduce((t, f) => t + f.usage, 0);
  const PROTECTED = ['Recover', 'Soft-Boiled', 'Milk Drink', 'Slack Off', 'Synthesis', 'Moonlight', 'Morning Sun', 'Wish', 'Rest', 'Sleep Talk', 'Protect', 'Substitute',
    'Dragon Dance', 'Calm Mind', 'Curse', 'Swords Dance', 'Bulk Up', 'Agility', 'Baton Pass', 'Spikes', 'Rapid Spin', 'Roar', 'Whirlwind', 'Haze', 'Toxic', 'Thunder Wave',
    'Will-O-Wisp', 'Spore', 'Sleep Powder', 'Hypnosis', 'Leech Seed', 'Heal Bell', 'Aromatherapy', 'Refresh', 'Explosion', 'Self-Destruct', 'Pursuit', 'Mean Look', 'Perish Song',
    'Taunt', 'Encore', 'Trick', 'Counter', 'Mirror Coat', 'Focus Punch', 'Destiny Bond', 'Stun Spore', 'Glare', 'Yawn'];
  const SPEC_T = ['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark'];
  const HP_T = ['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark', 'Fighting', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Poison', 'Flying'];
  const typeOf = (mv) => (/^Hidden Power (\w+)/.test(mv) ? mv.split(' ')[2] : (D.moves[id(mv)] || {}).type);
  const cat3 = (mv) => { const d = D.moves[id(mv)] || D.moves.hiddenpower; if (d.category === 'Status') return 'Status'; return SPEC_T.includes(typeOf(mv)) ? 'Special' : 'Physical'; };
  const SKIP = ['solarbeam', 'skyattack', 'razorwind', 'skullbash', 'hyperbeam', 'blastburn', 'hydrocannon', 'frenzyplant', 'dreameater', 'snore', 'focuspunch', 'selfdestruct', 'explosion', 'futuresight', 'doomdesire', 'bide', 'dig', 'fly', 'dive', 'bounce', 'outrage', 'thrash', 'petaldance', 'uproar', 'rollout', 'iceball', 'superfang', 'seismictoss', 'nightshade', 'dragonrage', 'sonicboom', 'endeavor', 'flail', 'reversal', 'eruption', 'waterspout', 'present', 'magnitude', 'facade', 'revenge', 'pursuit', 'beatup', 'spitup', 'counter', 'mirrorcoat', 'lowkick', 'return', 'frustration', 'secretpower', 'weatherball'];
  const learn = new Map();
  // Gen 3 legal attacking moves for a species, the strongest of each type (plus every Hidden Power type)
  function attacksFor(species) {
    if (learn.has(species)) return learn.get(species);
    const ls = D.learnsets[id(species)] || {}, byType = new Map();
    for (const [mid, codes] of Object.entries(ls)) {
      if (!codes.some((c) => c.startsWith('3')) || SKIP.includes(mid)) continue; const d = D.moves[mid]; if (!d || d.category === 'Status' || !d.basePower || (d.accuracy !== true && d.accuracy < 70)) continue;
      if (mid === 'hiddenpower') continue;
      const cur = byType.get(d.type); if (!cur || d.basePower * (d.accuracy === true ? 100 : d.accuracy) > cur.p) byType.set(d.type, { name: d.name, p: d.basePower * (d.accuracy === true ? 100 : d.accuracy) });
    }
    const out = [...[...byType.values()].map((x) => x.name), ...(ls.hiddenpower ? HP_T.map((t) => `Hidden Power ${t}`) : [])];
    learn.set(species, out); return out;
  }
  // the member's least useful replaceable attack: the one whose loss costs the least usage-weighted damage across the field
  function weakestAttack(m) {
    // never the set's last STAB attack (Milotic keeps Surf)
    const stab = (mv) => (D.species[id(m.species)].types || []).includes(typeOf(mv)) && cat3(mv) !== 'Status';
    const slots = m.moves.map((mv, k) => ({ mv, k })).filter(({ mv }) => !PROTECTED.includes(mv) && cat3(mv) !== 'Status' && !(stab(mv) && m.moves.filter(stab).length === 1));
    if (!slots.length) return null;
    const val = (x) => V.field.reduce((t, f) => t + f.usage * Math.min(100, V.best(x, f.set).avg), 0) / totU, v0 = val(m);
    return slots.map((s) => ({ ...s, loss: v0 - val(Object.assign({}, m, { moves: m.moves.filter((_, j) => j !== s.k) })) })).sort((a, b) => a.loss - b.loss)[0];
  }
  const NAT = { Adamant: ['atk', 'spa'], Jolly: ['spe', 'spa'], Modest: ['spa', 'atk'], Timid: ['spe', 'atk'], Impish: ['def', 'spa'], Bold: ['def', 'atk'], Careful: ['spd', 'spa'], Calm: ['spd', 'atk'], Relaxed: ['def', 'spe'], Sassy: ['spd', 'spe'], Brave: ['atk', 'spe'], Quiet: ['spa', 'spe'], Naive: ['spe', 'spd'], Hasty: ['spe', 'def'], Lonely: ['atk', 'def'], Mild: ['spa', 'def'], Rash: ['spa', 'spd'], Naughty: ['atk', 'spd'], Lax: ['def', 'spd'], Gentle: ['spd', 'def'] };
  const natOk = (m, nat) => { const n = NAT[nat]; if (!n) return true; const used = new Set(m.moves.map(cat3)); return !((n[1] === 'atk' && used.has('Physical')) || (n[1] === 'spa' && used.has('Special'))); };
  // Speed EVs may only move if the member still outspeeds as much of the field (its speed plan stays intact)
  const outspeed = (m) => V.field.reduce((t, f) => t + (V.speedOf(m) > V.speedOf(f.set) ? f.usage : 0), 0) / totU;
  const withEv0 = (m, from, to, amt) => { const ev = Object.assign({ hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, m.evs); const a = Math.min(amt, ev[from], 252 - ev[to]); if (a <= 0) return null; ev[from] -= a; ev[to] += a; return Object.assign({}, m, { evs: ev }); };
  const withEv = (m, from, to, amt) => { const y = withEv0(m, from, to, amt); return y && (from !== 'spe' || outspeed(y) >= outspeed(m) - 0.001) ? y : null; };
  const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  // drafts that target threat X, scored by a quick calc gain
  function draftsFor(team, x, jobsOf) {
    const s = fset(x); if (!s) return [];
    const out = [];
    team.forEach((m, i) => {
      const hitNow = V.best(m, s).avg, takeNow = V.best(s, m).avg, w = weakestAttack(m);
      // 1. a move that hits X hard
      // a set has one Hidden Power type (its IVs): a typed Hidden Power is stored as 'Hidden Power' plus that type's IVs
      const hasHP = m.moves.includes('Hidden Power') && w && w.mv !== 'Hidden Power';
      if (w) for (const mv of attacksFor(m.species)) { if (m.moves.includes(mv) || cat3(mv) !== cat3(w.mv) || (hasHP && /^Hidden Power/.test(mv))) continue;
        const hpT = /^Hidden Power (\w+)/.exec(mv), y = Object.assign({}, m, { moves: m.moves.map((z, j) => (j === w.k ? (hpT ? 'Hidden Power' : mv) : z)) }, hpT ? { ivs: Object.assign({ hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, D.hpIVs[hpT[1]] || {}) } : {}); const g = V.best(y, s).avg - hitNow;
        // only if it changes the outcome: fewer hits to KO X, and at most 3 (a 20% → 36% hit changes nothing)
        const nHits = (a) => (a > 0 ? Math.ceil(100 / a) : 99), aft = V.best(y, s).avg;
        if (outspeed(y) < outspeed(m) - 0.001) continue; // a Hidden Power IV spread may not cost Speed that matters
        if (g >= 10 && nHits(aft) < nHits(hitNow) && nHits(aft) <= 3) out.push({ i, set: y, gain: g + 30 * (nHits(hitNow) - nHits(aft)), what: `${w.mv} → ${mv}`, why: `hits ${x} for ${aft.toFixed(0)}% (was ${hitNow.toFixed(0)}%): ${nHits(aft) === 1 ? 'an OHKO' : nHits(aft) + 'HKO'} instead of ${nHits(hitNow) >= 99 ? 'no damage' : nHits(hitNow) + 'HKO'}` }); }
      // 2. EVs to take X's hit (move up to 168 EVs from the stat it uses least into the defense X hits)
      // a member with an attacking job never gives up the attacking stat its moves use (a CB Metagross keeps its Attack)
      const OFFJ = /^(break|clean|remove|trap|pursuit|win|special|explode)/, keep = new Set(jobsOf(i).some((j) => OFFJ.test(j)) ? m.moves.map(cat3).filter((c) => c !== 'Status').map((c) => (c === 'Special' ? 'spa' : 'atk')) : []);
      const xcat = cat3(V.best(s, m).move ? V.best(s, m).move.replace(/ \[.*$/, '') : 'Tackle'), def = xcat === 'Special' ? 'spd' : 'def';
      for (const from of STATS.filter((z) => z !== def && z !== 'hp' && !keep.has(z))) for (const amt of [84, 168]) { const y = withEv(m, from, def, amt); if (!y) continue;
        // only if it changes the outcome: now survives a hit it didn't (under 100%), or two (under 50%)
        const after = V.best(s, y), before = V.best(s, m); const crosses = (before.hi >= 100 && after.hi < 100) || (before.hi >= 50 && after.hi < 50);
        const g = takeNow - after.avg; if (crosses && g >= 3) out.push({ i, set: y, gain: g, what: `EVs ${amt} ${from} → ${def}`, why: `takes ${V.best(s, y).avg.toFixed(0)}% from ${x} (was ${takeNow.toFixed(0)}%)` }); }
      // 3. outspeed X (EVs into Speed, or a Speed nature)
      if (V.speedOf(m) <= V.speedOf(s) && hitNow >= 45) {
        for (const from of STATS.filter((z) => z !== 'spe' && !keep.has(z))) for (const amt of [84, 168]) { const y = withEv(m, from, 'spe', amt); if (y && V.speedOf(y) > V.speedOf(s)) { out.push({ i, set: y, gain: 20, what: `EVs ${amt} ${from} → spe`, why: `outspeeds ${x}` }); break; } }
        for (const nat of ['Jolly', 'Timid']) if (nat !== m.nature && natOk(m, nat)) { const y = Object.assign({}, m, { nature: nat }); if (V.speedOf(y) > V.speedOf(s)) out.push({ i, set: y, gain: 20, what: `nature ${m.nature} → ${nat}`, why: `outspeeds ${x}` }); }
      }
    });
    return out.sort((a, b) => b.gain - a.gain);
  }
  // tick: optional async callback between judge calls (the page stays responsive); returns false to stop
  async function tune(team, opts, jobsOf, MAXEDITS = 3, TRY = 6, tick) {
    const judge = (t) => { const r = N.evaluate(t, opts); return { s: r.risk + 0.6 * r.plan, r }; };
    let cur = team.slice(), J = judge(cur); const edits = [];
    const jobsOk = (t) => t.every((m, i) => jobsOf(team[i]).every((j) => !fills(cur, cur[i], j) || fills(t, m, j)));
    for (let e = 0; e < MAXEDITS; e++) {
      // the team's biggest unmet needs with a named opponent
      const unmet = J.r.needs.filter((n) => n.opp && V.fieldBy[n.opp]).map((n) => ({ n, u: n.w * (1 - n.filled) })).sort((a, b) => b.u - a.u);
      const targets = [...new Set(unmet.map((x) => x.n.opp))].slice(0, 3);
      let best = null;
      for (const x of targets) for (const d of draftsFor(cur, x, (i) => jobsOf(team[i])).slice(0, TRY)) {
        const t = cur.map((m, k) => (k === d.i ? d.set : m)); if (!jobsOk(t)) continue;
        if (tick && (await tick()) === false) return { team: cur, edits, stopped: true };
        const Jt = judge(t); if (Jt.s < J.s * 0.99 && (!best || Jt.s < best.J.s)) best = { d, t, J: Jt, x };
      }
      if (!best) break;
      const before = unmet.find((y) => y.n.opp === best.x);
      edits.push({ i: best.d.i, before: cur[best.d.i], after: best.d.set, member: cur[best.d.i].species, what: best.d.what, why: best.d.why, need: before ? `${before.n.kind}: ${before.n.label}` : best.x, team: `${J.s.toFixed(0)} → ${best.J.s.toFixed(0)}` });
      cur = best.t; J = best.J;
    }
    return { team: cur, edits };
  }
  return { tune };
}
if (typeof module !== 'undefined') module.exports = { makeTeamTuner }; else Object.assign(window, { makeTeamTuner });
