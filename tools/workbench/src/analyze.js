// Team analysis and game plans, shared by the workbench page and the scripts.
//   analyze(team): which archetype it's closest to (the 14 reasoning chains), which plan jobs it does and by whom, which it
//     misses, and swaps that would fill a missing job (a Pokémon the role list has for that job, in place of the member the
//     team needs least, ranked by the needs judge). With no close archetype, the plan is derived from the team itself
//     (derive_jobs.js) with a guessed style.
//   gamePlan(team, chain, arch): how the team wins, who to keep healthy, who handles each of the most used threats, the
//     Spikes plan and the trapping plan, in words.
function makeAnalyzer({ V, D, N, fills, ROLES, ARCHS, B, R }) {
  const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const REC = ['Recover', 'Soft-Boiled', 'Milk Drink', 'Slack Off', 'Synthesis', 'Moonlight', 'Morning Sun', 'Rest', 'Wish'];
  const SETUP = ['Dragon Dance', 'Calm Mind', 'Curse', 'Swords Dance', 'Bulk Up', 'Agility'];
  const byUse = [...V.field].sort((a, b) => b.usage - a.usage);
  const anyFills = (team, j) => team.filter((m) => fills(team, m, j.job)).map((m) => m.species);
  // how well a team matches an archetype: its core and pool members, and the share of the plan jobs it already does
  function match(team, a) {
    const names = team.map((m) => m.species), plan = a.jobs.filter((j) => j.need);
    const core = a.core.filter((m) => names.includes(m.species)).length / a.core.length;
    const pool = names.filter((n) => a.pool.includes(n) || a.core.some((m) => m.species === n)).length / 6;
    const done = plan.filter((j) => anyFills(team, j).length).length / Math.max(1, plan.length);
    return { a, score: 0.45 * core + 0.25 * pool + 0.3 * done, core, pool, done };
  }
  function guessStyle(team) {
    const walls = team.filter((m) => m.moves.some((mv) => REC.includes(mv))).length, spikes = team.some((m) => m.moves.includes('Spikes')), phaze = team.some((m) => m.moves.some((mv) => ['Roar', 'Whirlwind'].includes(mv)));
    return walls >= 3 && spikes && phaze ? 'stall' : walls <= 1 ? 'offense' : 'balance';
  }
  function analyze(team, opts = {}) {
    team = team.filter((m) => m && m.species);
    const ranked = ARCHS.map((a) => match(team, a)).sort((x, y) => y.score - x.score), best = ranked[0];
    let chain, arch, title, how, derived = false;
    if (best.score >= 0.45 && best.core > 0) { chain = best.a; arch = best.a.key; title = best.a.title; how = best.a.wins; }
    else { const style = guessStyle(team), W = team.find((m) => m.moves.some((mv) => SETUP.includes(mv)));
      chain = R.derive(team, style, W && W.species); arch = W ? 'gen:setup' : `gen:${style}`; title = `Your own (${style}${W ? ', wins with ' + W.species : ''})`; how = chain.wins; derived = true; }
    const jobs = chain.jobs.filter((j) => !j.core).map((j) => ({ j, by: anyFills(team, j) }));
    return { team, ranked: ranked.slice(0, 3), chain, arch, title, how, derived, jobs, opts: { core: derived ? [] : chain.core.map((m) => m.species).filter((n) => team.some((m) => m.species === n)), arch } };
  }
  // swaps that fill a missing plan job: a Pokémon the role list has for the job, in place of the member the team needs
  // least (the one whose loss raises the judge's score least), best few by the judge. async: yields between judge calls.
  async function fixes(res, tick, max = 2) {
    const team = res.team, opts = res.opts, judge = (t) => { const r = N.evaluate(t, opts); return r.risk + 0.6 * r.plan; };
    const j0 = judge(team), keepCore = new Set(opts.core);
    const loss = team.map((m, i) => (keepCore.has(m.species) ? Infinity : judge(team.filter((_, k) => k !== i)) - j0));
    const missing = res.jobs.filter((x) => x.j.need && !x.by.length);
    const out = [];
    for (const { j } of missing) {
      const cands = B.ALLSETS.filter((c) => !team.some((m) => m.species === c.species) && B.roleOf(c.species, j.job) === 'main');
      const tries = [];
      for (const c of cands) for (const i of team.map((_, k) => k).filter((k) => loss[k] !== Infinity).sort((x, y) => loss[x] - loss[y]).slice(0, 2)) {
        const t = team.map((m, k) => (k === i ? c : m)); if (!fills(t, c, j.job)) continue;
        tries.push({ job: j, out: team[i], inn: c, score: judge(t) }); if (tick) await tick();
      }
      tries.sort((a, b) => a.score - b.score);
      out.push({ job: j, swaps: tries.slice(0, max).map((x) => Object.assign(x, { better: x.score < j0 })) });
    }
    return out;
  }
  // the game plan, in words
  function gamePlan(team, chain, opts) {
    const names = team.map((m) => m.species), JW = (job) => job, plan = {};
    const setup = team.filter((m) => fills(team, m, 'win')), cleaners = team.filter((m) => !setup.includes(m) && fills(team, m, 'clean'));
    plan.wins = { how: chain.wins, by: [...setup.map((m) => `${m.species} (sets up and sweeps)`), ...cleaners.map((m) => `${m.species} (cleans late)`)] };
    if (!plan.wins.by.length) plan.wins.none = 'nothing on the team sets up or cleans: it has to win by chip (Spikes, status) and trades';
    // keep healthy (at most three): the setup sweepers, the main cleaner, then the member whose loss makes the team riskiest
    const r0 = N.evaluate(team, opts).risk, lossRisk = team.map((m, i) => ({ m, d: N.evaluate(team.filter((_, k) => k !== i), opts).risk - r0 })).sort((a, b) => b.d - a.d);
    plan.keep = [...new Set([...setup.map((m) => m.species), ...cleaners.slice(0, setup.length ? 0 : 1).map((m) => m.species), ...lossRisk.map((x) => x.m.species)])].slice(0, 3);
    // the most used threats: who handles them, and how, with the Spikes the engine expects on your side (setEnv: more when
    // nothing spins or the foe's Spikers go unhandled)
    const env = V.analyzeLight(team).env; plan.spikesOnMe = env.spikesOnMe;
    plan.threats = byUse.slice(0, 12).filter((f) => !names.includes(f.set.species)).map((f) => {
      const boosted = f.set.moves.some((mv) => SETUP.includes(mv)), c = V.checkThreat(team, f.set, boosted);
      const real = (w) => !/^(spins its Spikes|Taunt shuts)/.test(w), by = c.by.filter((e) => e.ways.some(real)).map((e) => `${e.by} (${e.ways.find(real)})`);
      return { name: f.set.species, set: f.name || '', by: by.slice(0, 3), none: !by.length };
    });
    // Spikes: who lays, spins, blocks spin; who is hurt most
    plan.spikes = { lay: team.filter((m) => fills(team, m, 'spikes')).map((m) => m.species), spin: team.filter((m) => fills(team, m, 'spin')).map((m) => m.species), block: team.filter((m) => fills(team, m, 'spinblock')).map((m) => m.species),
      hurt: team.filter((m) => { const sp = D.species[id(m.species)]; return !sp.types.includes('Flying') && m.ability !== 'Levitate' && !m.moves.some((mv) => REC.includes(mv)); }).map((m) => m.species) };
    // trapping and removal: who takes out which common Pokémon
    plan.removes = [];
    for (const f of byUse.slice(0, 20)) { if (names.includes(f.set.species)) continue;
      for (const m of team) for (const [k, w] of [['trap', 'traps'], ['pursuit', 'Pursuits']]) if (fills(team, m, `${k} ${f.set.species}`)) plan.removes.push(`${m.species} ${w} ${f.set.species}`); }
    // Explosion removes one Pokémon a game: each exploder on the most used wall it takes out
    const WALLS = ['Skarmory', 'Blissey', 'Swampert', 'Snorlax', 'Celebi', 'Milotic', 'Suicune'].filter((w) => V.fieldBy[w] && !names.includes(w)).sort((a, b) => V.fieldBy[b].usage - V.fieldBy[a].usage);
    for (const m of team) { const x = WALLS.find((w) => fills(team, m, `explode ${w}`)); if (x) plan.removes.push(`${m.species} can explode on ${x}`); }
    return plan;
  }
  return { analyze, fixes, gamePlan, match };
}
if (typeof module !== 'undefined') module.exports = { makeAnalyzer }; else window.makeAnalyzer = makeAnalyzer;
