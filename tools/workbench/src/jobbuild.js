// The job-driven team builder, shared by the workbench page and test/job_build.js. It builds the way the builders' reasoning
// chain goes (data/chains-gen3.json, or a chain derived from a core: derive_jobs.js):
//   1. plan jobs (★) first: each slot goes to a Pokémon that fills a plan job the team hasn't filled yet;
//   2. then the optional jobs;
//   3. then the team's next problem (the needs judge).
// Who may take a job: the article's own pick for it is free; anyone else must be on the ADV OU role list for that job (the list
// is in order, most standard first) and pays a cost (ARTW + its place on the list + how far short it falls of the best at
// the job); the calcs must confirm the job (jobs.js). Each article job is done by its own Pokémon (a member doing one job
// doesn't count for a different one unless the article gives it both), and one Pokémon never fills two copies of a job.
// With oneJob (no write-up), each pick takes a single job. Beam search judged by risk + 0.6 × plan × usage tiebreaker.
function makeJobBuilder({ V, D, N, CALCSETS, FIELD, ROLES, fills, quality }) {
  const USAGE = Object.fromEntries([...FIELD.mons.map((m) => [m.name, m.usage]), ...(FIELD.more || [])]), MAXU = Math.max(...Object.values(USAGE));
  const SPECIES = Object.keys(CALCSETS.sets);
  const SETUPR = ['Dragon Dance', 'Swords Dance', 'Curse', 'Bulk Up', 'Agility', 'Speed Boost', 'Calm Mind'];
  const JOBROLES = { spikes: ['Spikes'], spin: ['Rapid Spin'], spinblock: ['Spinblocker'], sand: ['Sandstream'],
    break: ['Choice Band / Physical Wallbreaker', 'Bulky Physical Attacker', 'Mixed Wallbreaker'],
    remove: ['Arena trap', 'Magnet Pull', 'Trace', 'Pursuit', 'Explosion / Self-Destruct', 'Choice Band / Physical Wallbreaker', 'Bulky Physical Attacker', 'Mixed Wallbreaker'],
    clean: ['Fast Revenge Killers', 'Special Attacker', ...SETUPR], win: SETUPR, specialwall: ['Special Wall', 'Mixed Wall'], physicalwall: ['Physical Wall', 'Mixed Wall'],
    phaze: ['Roar, Whirlwind'], special: ['Special Attacker', 'Mixed Wallbreaker'], wish: ['Wish', 'Leech Seed'], sleep: ['Sleep'], paralyze: ['Paralysis'],
    trap: ['Arena trap', 'Magnet Pull', 'Trace'], pass: ['Baton Pass'], pursuit: ['Pursuit'], explode: ['Explosion / Self-Destruct'] };
  const ARTW = 0.3, RANKW = 0.3, QUAL = 0.5, TIE = 0.03, LAMBDA = 0.6;
  const orderOf = (job) => { if (!ROLES) return null; const [kind, x] = job.split(' ');
    if (kind === 'check' || kind === 'wall') { const c = ROLES._checks && ROLES._checks[x]; return c ? { main: [...c.main, ...c.niche], niche: [] } : null; }
    const rs = JOBROLES[kind]; if (!rs) return null;
    const main = [...new Set(rs.flatMap((r) => (ROLES[r] ? ROLES[r].main : [])))], niche = [...new Set(rs.flatMap((r) => (ROLES[r] ? ROLES[r].niche : [])))].filter((n) => !main.includes(n));
    return { main, niche }; };
  const roleOf = (sp, job) => { const o = orderOf(job); if (!o) return 'main'; return o.main.includes(sp) ? 'main' : o.niche.includes(sp) ? 'niche' : null; };
  const rankOf = (sp, job) => { const o = orderOf(job); if (!o) return -1; return [...o.main, ...o.niche].indexOf(sp); };
  const rankCost = (sp, job) => { const o = orderOf(job); if (!o) return 0; const all = [...o.main, ...o.niche], i = all.indexOf(sp); return i < 0 || all.length < 2 ? 0 : RANKW * i / (all.length - 1); };
  const ALLSETS = Object.entries(CALCSETS.sets).flatMap(([species, ss]) => Object.entries(ss).map(([n, cs]) => Object.assign(V.fromCalc(species, cs), { setName: n.replace(/^OU /, '') })))
    .filter((c) => !['Skarmory (Offensive Spikes)'].includes(`${c.species} (${c.setName})`));
  const nm = (s) => `${s.species} (${s.setName || 'core'})`;
  // viable: listed as standard (not niche) for some role on the ADV OU role list. With opts.viable, the team's leftover slots
  // (the next problem) only consider these, so they don't pull in fringe Pokémon (Granbull, Hitmonlee) for a generic need.
  const VIABLE = new Set(ROLES ? Object.entries(ROLES).filter(([k]) => !k.startsWith('_')).flatMap(([, r]) => r.main || []) : []);
  // opts: { arch, nopicks, oneJob, viable, beam, minUsage, include: [species], exclude: [species], tick: async fn, every }
  async function build(core, C, opts = {}) {
    const coreN = core.map((m) => m.species), BEAM = opts.beam || 5, arch = opts.arch;
    const articlePicks = (j) => (opts.nopicks || !j.by ? [] : [j.by, ...SPECIES.filter((n) => n !== j.job.split(' ')[1] && new RegExp(`\\b${n}\\b`).test(j.why || ''))]);
    const excl = opts.exclude || [], incl = (opts.include || []).filter((s) => !coreN.includes(s));
    const cands = ALLSETS.filter((c) => !coreN.includes(c.species) && !excl.includes(c.species) && (!opts.minUsage || (USAGE[c.species] || 0) >= opts.minUsage || incl.includes(c.species)));
    const judge = (t) => { const r = N.evaluate(t, { core: coreN, arch }); const picks = t.slice(core.length), tf = 1 - TIE * picks.reduce((x, p) => x + (USAGE[p.species] || 0) / MAXU, 0); return (r.risk + LAMBDA * r.plan) * tf; };
    const assignedOf = (picks, why) => { const a = new Map(); const add = (sp, j) => { if (!a.has(sp)) a.set(sp, new Set()); a.get(sp).add(j); };
      for (const j of C.jobs) if (coreN.includes(j.by)) add(j.by, j); picks.forEach((p, i) => { if (why[i]) why[i].did.forEach((j) => add(p.species, j)); }); return a; };
    const doneBy = (team, a, j) => team.filter((m) => { const as = a.get(m.species); return fills(team, m, j.job) && (!as || as.has(j) || (m.species === j.by && ![...as].some((k) => k !== j && k.job === j.job))); });
    const coreOwns = (j) => coreN.includes(j.by) && C.jobs.filter((k) => k.job === j.job).length === 1;
    const open = (team, need, a) => C.jobs.filter((j) => !!j.need === need && !coreOwns(j) && !doneBy(team, a, j).length);
    let beam = [{ picks: [], why: [], gap: 0, score: judge(core) }], n = 0;
    const slots = 6 - core.length;
    for (let step = 0; step < slots; step++) {
      const next = new Map();
      for (const b of beam) {
        const team = core.concat(b.picks), missing = incl.filter((s) => !b.picks.some((p) => p.species === s)), left = slots - b.picks.length;
        const avail = cands.filter((c) => !b.picks.some((p) => p.species === c.species) && (missing.length < left || missing.includes(c.species)));
        let tier = null, pool = [];
        for (const [label, need] of [['plan job', true], ['optional job', false]]) {
          const jobs = open(team, need, assignedOf(b.picks, b.why)); if (!jobs.length) continue;
          pool = avail.map((c) => { const t = team.concat([c]); const did = jobs.filter((j) => roleOf(c.species, j.job) && fills(t, c, j.job));
            const one = []; for (const j of did) { const k = one.findIndex((x) => x.job === j.job); if (k < 0) one.push(j); else if (articlePicks(j).includes(c.species) && !articlePicks(one[k]).includes(c.species)) one[k] = j; }
            return { c, did: one }; }).filter((x) => x.did.length);
          if (opts.oneJob) pool = pool.flatMap((x) => x.did.map((j) => ({ c: x.c, did: [j] })));
          // a Pokémon you asked for always gets a slot, even without a job
          for (const s of missing) for (const c of avail.filter((c) => c.species === s)) if (!pool.some((x) => x.c === c)) pool.push({ c, did: [] });
          if (pool.some((x) => x.did.length)) { tier = label; break; }
        }
        if (!tier) { tier = 'next problem'; pool = avail.filter((c) => !opts.viable || VIABLE.has(c.species) || incl.includes(c.species)).map((c) => ({ c, did: [] })); }
        const qbest = new Map(); for (const { c, did } of pool) for (const j of did) qbest.set(j.job, Math.max(qbest.get(j.job) || 0, quality(c, j.job)));
        for (const { c, did } of pool) {
          const picks = b.picks.concat([c]), key = picks.map(nm).sort().join('|') + (opts.oneJob ? '#' + b.why.concat([{ did }]).flatMap((w) => w.did.map((j) => j.job)).sort().join(',') : ''); if (next.has(key)) continue;
          const g = did.length ? Math.min(...did.map((j) => { if (articlePicks(j).includes(c.species)) return 0; const qb = qbest.get(j.job); return ARTW + (qb > 0 ? 1 - quality(c, j.job) / qb : 0) + rankCost(c.species, j.job); })) : 0;
          next.set(key, { picks, why: b.why.concat([{ tier: did.length ? tier : (tier === 'next problem' ? tier : 'your pick'), did, g }]), gap: b.gap + g, score: judge(core.concat(picks)) * (1 + QUAL * (b.gap + g)) });
          if (opts.tick && ++n % (opts.every || 8) === 0 && (await opts.tick(step, slots)) === false) return null;
        }
      }
      beam = [...next.values()].sort((x, y) => x.score - y.score).slice(0, BEAM);
    }
    const top = beam[0], team = core.concat(top.picks), A = assignedOf(top.picks, top.why);
    const plan = C.jobs.filter((j) => j.need).map((j) => ({ job: j, done: coreOwns(j) || doneBy(team, A, j).length > 0, by: coreOwns(j) ? [j.by] : doneBy(team, A, j).map((m) => m.species) }));
    return { core, coreN, team, picks: top.picks, why: top.why, beam, plan, articlePicks };
  }
  // why each member is there, in words
  function explain(res, C) {
    const { core, coreN, picks, why, articlePicks } = res, out = [];
    for (const m of core) out.push({ m, core: true, lines: C.jobs.filter((j) => j.by === m.species).map((j) => `${j.job}${j.why ? ': ' + j.why : ''}`) });
    picks.forEach((p, i) => { const w = why[i];
      if (w.did.length) out.push({ m: p, tier: w.tier, lines: w.did.map((j) => (j.by === p.species ? `${j.job}: the article's own pick ("${j.why}")` : articlePicks(j).includes(p.species) ? `${j.job}: named by the article ("${j.why}")` : j.by ? `${j.job}: the article uses ${j.by}; this was picked over it (#${rankOf(p.species, j.job) + 1} on the role list)` : `${j.job}: ${j.why} (#${rankOf(p.species, j.job) + 1} on the role list)`)) });
      else out.push({ m: p, tier: w.tier, lines: [] }); });
    return out;
  }
  return { build, explain, roleOf, rankOf, ALLSETS, USAGE };
}
if (typeof module !== 'undefined') module.exports = { makeJobBuilder }; else window.makeJobBuilder = makeJobBuilder;
