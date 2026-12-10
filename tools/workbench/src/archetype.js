// ADV Workbench: Archetype Builder (job-driven). Pick one of the 14 archetypes from vapicuno and UD's analysis, or describe
// your own (a core, a style, a win condition), and the engine builds the team the way the builders reason: the plan jobs
// first (who traps Skarmory, who spins, who cleans...), then the optional jobs, then the team's next problem. Every member
// shows the job it was picked for and why. Then it suggests set changes for THIS team's unmet needs (accept or reject each),
// gives a Showdown paste with legality checks, and tries leads. Engine: src/jobs.js, src/derive_jobs.js, src/jobbuild.js,
// src/tune_team.js, src/needs.js (same code as the project's scripts).
'use strict';
(() => {
  const D = window.DATA, F = window.FIELD, CS = window.CALCSETS, AD = window.ARCHDATA, ROLES = AD.roles;
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const spOf = (n) => D.species[id(n)];
  const fresh = (s) => JSON.parse(JSON.stringify(s));
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const STYLES = { offense: 'Offense: break the walls, clean late', balance: 'Balance: walls plus a way to win', stall: 'Stall: Spikes, phazing and walls' };

  let V, N, J, B, R, T, A, KNOWN;
  function engine() {
    if (V) return;
    V = Vapi.create({ SC: window.SmogonCalc, D, Calc, FIELD: F, CALCSETS: CS });
    N = window.makeNeeds(V, D, spOf);
    J = window.makeJobs(V, D, { roles: true });
    B = window.makeJobBuilder({ V, D, N, CALCSETS: CS, FIELD: F, ROLES, fills: J.fills, quality: J.quality });
    R = window.makeDeriver({ V, D, fills: J.fills, ROLES });
    T = window.makeTeamTuner({ V, D, N, fills: J.fills });
    A = window.makeAnalyzer({ V, D, N, fills: J.fills, ROLES, ARCHS: AD.archetypes, B, R });
    KNOWN = Object.fromEntries(Object.entries(CS.sets).map(([sp, ss]) => [sp, Object.values(ss).map((cs) => cs.moves)]));
    for (const a of AD.archetypes) for (const m of a.core) (KNOWN[m.species] = KNOWN[m.species] || []).push(m.moves);
  }
  const setOf = (species, setName) => Object.assign(V.fromCalc(species, CS.sets[species]['OU ' + setName]), { setName });

  // ---------- state ----------
  let st = { arch: AD.archetypes[0].key, include: '', exclude: '', depth: 'quick',
    paste: '', custom: { core: [{ species: 'Skarmory', set: '' }, { species: '', set: '' }, { species: '', set: '' }], style: 'balance', win: '', spikeless: false } };
  let view = null;     // { title, wins, arch, core, team, members: [{ m, core, tier, lines }], plan, chain, edits, on }
  let busy = null;     // { what, pct, stop }
  let plan = null;     // derived chain shown before building (custom)
  const host = () => $('#archetype');
  const curArch = () => AD.archetypes.find((a) => a.key === st.arch);
  const listOf = (s) => s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => spOf(x) && spOf(x).name).filter(Boolean);

  // ---------- reading the jobs ----------
  const JOBTXT = { trap: 'trap', pursuit: 'Pursuit-trap', explode: 'Explode on', break: 'break', remove: 'remove', check: 'check', wall: 'wall', paralyze: 'paralyze',
    sleep: 'put something to sleep', spikes: 'lay Spikes', spin: 'Rapid Spin', spinblock: 'block Rapid Spin', phaze: 'phaze (Roar/Whirlwind)', sand: 'set sand',
    wish: 'Wish / Leech Seed support', win: 'win condition', clean: 'clean late', specialwall: 'special wall', physicalwall: 'physical wall', special: 'grounded special attacker' };
  function jobWords(job) {
    const [k, x, mod] = job.split(' ');
    if (k === 'win') return x === 'cm' ? `win condition (Calm Mind${mod === 'bulky' ? ', bulky' : ''})` : 'win condition';
    if (k === 'specialwall') return x === 'active' ? 'special wall that keeps momentum' : 'special wall';
    if (k === 'break' && mod === 'grounded') return `break ${x} (grounded)`;
    if (k === 'special') return 'grounded special attacker';
    return x ? `${JOBTXT[k] || k} ${x}` : (JOBTXT[k] || k);
  }
  const KIND = { threat: 'checks', enable: 'gets past', win: 'clears the way', spikes: 'Spikes on your side', spikesOut: 'Spikes on their side', protect: 'protects from a trapper', breaking: 'breaking', glue: 'covers a shared weakness', speed: 'speed control', sustain: 'healing', lock: 'handles what switches into a Choice lock', attrition: 'outlasts', identity: 'archetype rule', coreUse: 'gets use out of the core' };
  const say = (n) => (n.kind === 'threat' ? `checks ${n.label.replace(/ \(threatens the core\)/, '')}${/threatens the core/.test(n.label) ? ' (a threat to the core)' : ''}` : `${KIND[n.kind] || n.kind}: ${n.label}`);
  // what a "next problem" pick fixes: the needs that get worse without it
  function fixes(team, m, opts) {
    const key = (n) => `${n.kind}|${n.opp || n.label}`, Rr = N.evaluate(team, opts), W = N.evaluate(team.filter((x) => x !== m), opts), wm = new Map(W.needs.map((n) => [key(n), n]));
    return Rr.needs.map((n) => { const o = wm.get(key(n)); return { n, d: (o ? o.w * (1 - o.filled) : 0) - n.w * (1 - n.filled) }; }).filter((x) => x.d > 3).sort((a, b) => b.d - a.d).slice(0, 2).map((x) => say(x.n));
  }

  // ---------- building ----------
  function archOpts() { return { core: view.core.map((m) => m.species), arch: view.arch }; }
  function planOf(team, chain, core) {
    const coreN = core.map((m) => m.species);
    return chain.jobs.filter((j) => j.need).map((j) => { const by = coreN.includes(j.by) && chain.jobs.filter((k) => k.job === j.job).length === 1 ? [j.by] : team.filter((m) => J.fills(team, m, j.job)).map((m) => m.species); return { job: j, done: by.length > 0, by }; });
  }
  const pct = (x) => (x == null ? 'not playable' : `${Math.round(100 * x)}%`);
  function playNote(p) {
    if (!p) return 'Full search (every Smogon set). Rebuild to change what it may use.';
    const art = p.article || [], w = p.wins.map((x, k) => `${art[k] ? `the article's version (${art[k].join(' + ')} forced in)` : '#' + (k + 1)} ${pct(x)}`).join(', ');
    if (art[p.chosen]) return `Full search, then play-tested: the builder preferred other Pokémon over the article's ${art[p.chosen].join(' and ')}, so the article's version was built and played too, and it won most (${w}; confirmed on a fresh replay: +${p.verified} points over the builder's #1).`;
    return p.chosen ? `Full search, then play-tested: the builder's top teams all do the article's plan; this is #${p.chosen + 1}, which won most in the simulator (${w}; confirmed on a fresh replay: +${p.verified} points over #1).`
      : `Full search, then play-tested: the builder's #1 kept (${w})${p.note ? '; ' + p.note : ''}.`;
  }
  // the full-search team of one of the 14 archetypes (precomputed: every Smogon set, beam 5, play-tested)
  function showBest(a) {
    engine();
    const core = a.core.map(fresh), picks = a.best.picks.map((p) => setOf(p.species, p.setName)), team = core.concat(picks);
    const members = [...core.map((m) => ({ m, core: true, jobs: a.jobs.filter((j) => j.by === m.species).map((j) => j.job), lines: a.jobs.filter((j) => j.by === m.species).map((j) => `${jobWords(j.job)}: ${j.why}`) })),
      ...a.best.picks.map((p, i) => ({ m: picks[i], tier: p.tier, jobs: p.jobs, lines: [...new Set(p.jobs)].map((js) => { const j = a.jobs.find((x) => x.job === js && x.by === p.species) || a.jobs.find((x) => x.job === js);
        return !j ? jobWords(js) : j.by === p.species ? `${jobWords(js)}: the article's own pick ("${j.why}")` : `${jobWords(js)}: the article uses ${j.by}; this was picked over it`; }) }))];
    view = { title: a.title, wins: a.wins, arch: a.key, core, team, members, chain: a, plan: planOf(team, a, core), edits: null, on: [], note: playNote(a.best.play) };
    render();
  }
  async function runBuild(core, chain, arch, title, wins, opts) {
    engine();
    const token = {}; busy = { what: 'Building', pct: 0, token }; render();
    const res = await B.build(core, chain, Object.assign({ arch, beam: st.depth === 'thorough' ? 5 : 2, minUsage: st.depth === 'thorough' ? 0 : 1, include: listOf(st.include), exclude: listOf(st.exclude),
      tick: async (step, slots) => { if (busy && busy.token === token) { busy.pct = Math.round(100 * step / slots); renderBusy(); } await tick(); return !!(busy && busy.token === token); } }, opts));
    if (!res) return;
    busy = null;
    const ex = B.explain(res, chain), o = { core: core.map((m) => m.species), arch };
    const members = ex.map((e, i) => ({ m: e.m, core: e.core, tier: e.tier, jobs: e.core ? chain.jobs.filter((j) => j.by === e.m.species).map((j) => j.job) : res.why[i - core.length].did.map((j) => j.job), lines: e.lines.map((l) => l.replace(/^(\S+(?: \S+)?(?: \S+)?):/, (_, j) => jobWords(j) + ':')) }));
    view = { title, wins, arch, core, team: res.team, members, chain, plan: res.plan, edits: null, on: [], res, opts: Object.assign({ arch }, opts), note: `Built just now: ${st.depth === 'thorough' ? 'every Smogon set, beam 5' : 'Pokémon with 1%+ usage, beam 2'}.` };
    for (const mb of members) if (!mb.core && !mb.lines.length) mb.lines = fixes(res.team, mb.m, o).map((x) => `next problem: ${x}`);
    render();
  }
  function customCore() {
    engine();
    return st.custom.core.filter((c) => spOf(c.species) && CS.sets[spOf(c.species).name]).map((c) => { const name = spOf(c.species).name, sets = Object.keys(CS.sets[name]).map((n) => n.replace(/^OU /, '')); return setOf(name, sets.includes(c.set) ? c.set : sets[0]); });
  }
  // the judge's profile for a custom team: generic building blocks (no article)
  const customArch = () => (st.custom.win ? 'gen:setup' : `gen:${st.custom.style}`);

  // ---------- analyze a pasted team ----------
  function analyzeTeam(team) {
    engine();
    const r = A.analyze(team), names = r.team.map((m) => m.species);
    const members = r.team.map((m) => ({ m, tier: 'your team', jobs: r.jobs.filter((x) => x.by.includes(m.species)).map((x) => x.j.job),
      lines: r.jobs.filter((x) => x.by.includes(m.species)).map((x) => `${jobWords(x.j.job)}${x.j.by && x.j.by !== m.species && !r.derived ? ` (the article uses ${x.j.by})` : ''}`) }));
    const match = r.derived ? `No close archetype (closest: ${r.ranked.map((x) => `${x.a.title} ${Math.round(100 * x.score)}%`).join(', ')}), so the plan is worked out from the team itself.`
      : `Closest archetype: ${r.title} (${Math.round(100 * r.ranked[0].score)}% match: core ${Math.round(100 * r.ranked[0].core)}%, pool ${Math.round(100 * r.ranked[0].pool)}%, plan ${Math.round(100 * r.ranked[0].done)}%). Next: ${r.ranked.slice(1).map((x) => `${x.a.title} ${Math.round(100 * x.score)}%`).join(', ')}.`;
    view = { title: r.title, wins: r.how, arch: r.arch, core: r.team.filter((m) => r.opts.core.includes(m.species)), team: r.team, members, chain: r.chain, analysis: r, fixes: null,
      plan: r.jobs.filter((x) => x.j.need).map((x) => ({ job: x.j, done: x.by.length > 0, by: x.by })), edits: null, on: [], note: match };
    render();
  }
  async function findFixes() {
    engine();
    const token = {}; busy = { what: 'Looking for swaps', pct: 0, token }; render(); let n = 0;
    const fx = await A.fixes(view.analysis, async () => { if (busy) { busy.pct = Math.min(95, ++n); renderBusy(); } if (n % 4 === 0) await tick(); return true; });
    busy = null; view.fixes = fx; render();
  }
  function useSwap(sw) { const team = view.team.map((m) => (m === sw.out ? Object.assign(fresh(sw.inn), { setName: sw.inn.setName }) : m)); analyzeTeam(team); }
  // ---------- game plan (cached per team) ----------
  const planCache = new Map();
  function gamePlanFor(team) {
    const key = team.map((m) => `${m.species}|${m.moves.join(',')}|${m.item}|${JSON.stringify(m.evs)}`).join('/');
    if (!planCache.has(key)) planCache.set(key, A.gamePlan(team, view.chain, archOpts()));
    return planCache.get(key);
  }

  // ---------- set changes for this team's needs ----------
  async function suggest() {
    engine();
    const token = {}; busy = { what: 'Looking for set changes', pct: 0, token }; render();
    let n = 0;
    const out = await T.tune(view.team, archOpts(), (m) => { const mb = view.members.find((x) => x.m === m); return mb ? mb.jobs : []; }, 3, 6, async () => { if (busy) { busy.pct = Math.min(95, ++n * 2); renderBusy(); } await tick(); return !!(busy && busy.token === token); });
    busy = null; view.edits = out.edits; view.on = out.edits.map(() => true); render();
  }
  // the team with the accepted changes applied, in order
  function finalTeam() { const t = view.team.slice(); (view.edits || []).forEach((e, k) => { if (view.on[k]) t[e.i] = e.after; }); return t; }

  // ---------- play-test the builder's top 5 (all do the plan): the simulator picks among them ----------
  async function playTop(out) {
    engine();
    const sim = window.makeSim(V, D), P = window.makePlayer(V, sim, { D, lead: 'smart', leadField: window.SIM_LEADS.leadField(V, CS) });
    const opps = AD.lineups.map((l) => l.picks.map(([s, nn]) => V.fromCalc(s, CS.sets[s]['OU ' + nn])));
    const G = 10, res = view.res, wins = [];
    for (let k = 0; k < res.beam.length; k++) { const team = view.core.concat(res.beam[k].picks); let w = 0, n = 0;
      for (const o of opps) { for (let g = 0; g < G; g++) { const sw = g % 2 === 1; const r = sim.battle(sw ? o : team, sw ? team : o, P, P, { seed: 1009 * g + 17 }); if (r.winner === (sw ? 1 : 0)) w++; n++; } await tick(); }
      wins.push(w / n); out.textContent = `Play-testing… team ${k + 1} of ${res.beam.length}`; await tick(); }
    const k = wins.indexOf(Math.max(...wins));
    out.innerHTML = `Wins against the ${opps.length} sample lineups (${G * opps.length} games each, about ±8 points): ${wins.map((w, i) => `${i === k ? '<b>' : ''}#${i + 1} ${pct(w)}${i === k ? '</b>' : ''}`).join(', ')}. ${k ? `<button id="ab-usek" class="ghost">Use #${k + 1}</button>` : 'The builder\'s #1 won most.'}`;
    const u = $('#ab-usek', out); if (u) u.addEventListener('click', () => {
      const b = res.beam[k]; res.picks = b.picks; res.why = b.why; res.team = view.core.concat(b.picks);
      const ex = B.explain(res, view.chain), o = { core: view.core.map((m) => m.species), arch: view.arch };
      view.members = ex.map((e, i) => ({ m: e.m, core: e.core, tier: e.tier, jobs: e.core ? view.chain.jobs.filter((j) => j.by === e.m.species).map((j) => j.job) : b.why[i - view.core.length].did.map((j) => j.job), lines: e.lines.map((l) => l.replace(/^(\S+(?: \S+)?(?: \S+)?):/, (_, j) => jobWords(j) + ':')) }));
      for (const mb of view.members) if (!mb.core && !mb.lines.length) mb.lines = fixes(res.team, mb.m, o).map((x) => `next problem: ${x}`);
      view.team = res.team; view.edits = null; view.on = []; view.note += ` Play-tested: #${k + 1} of the top 5 (${pct(wins[k])} vs ${pct(wins[0])} for #1).`; render(); });
  }

  // ---------- lead test: each member forced as the lead, against the 15 sample lineups ----------
  async function leadTest(team, out) {
    engine();
    const sim = window.makeSim(V, D), P = window.makePlayer(V, sim, { D, lead: 'smart', leadField: window.SIM_LEADS.leadField(V, CS) });
    const opps = AD.lineups.map((l) => l.picks.map(([s, nn]) => V.fromCalc(s, CS.sets[s]['OU ' + nn])));
    const G = 12, res = [];
    for (let k = 0; k < team.length; k++) {
      let w = 0, n = 0;
      const PL = Object.assign({}, P, { lead: (s, i) => (s.S[i].team.some((p) => p.set === team[k]) ? s.S[i].team.findIndex((p) => p.set === team[k]) : P.lead(s, i)) });
      for (const o of opps) { for (let g = 0; g < G; g++) { const sw = g % 2 === 1; const r = sim.battle(sw ? o : team, sw ? team : o, sw ? P : PL, sw ? PL : P, { seed: 31 * g + 7 * k + 1 }); if (r.winner === (sw ? 1 : 0)) w++; n++; } await tick(); }
      res.push({ s: team[k].species, w: w / n }); out.textContent = `Trying leads… ${k + 1} of ${team.length}`; await tick();
    }
    res.sort((a, b) => b.w - a.w);
    out.innerHTML = `Best lead: <b>${esc(res[0].s)}</b> (${Math.round(100 * res[0].w)}% wins). ${res.slice(1).map((x) => `${esc(x.s)} ${Math.round(100 * x.w)}%`).join(', ')}. <span class="muted">(${G} games against each of the ${opps.length} sample lineups per lead; roughly ±4 points.)</span>`;
  }

  // ---------- page ----------
  function renderBusy() { const p = $('#ab-progress'); if (p && busy) p.textContent = `${busy.what}… ${busy.pct}%`; }
  const opt = (v, l, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`;
  function render() {
    const el = host(); if (!el) return;
    const a = curArch(), custom = st.arch === 'custom', mine = st.arch === 'mine', c = st.custom;
    const setsFor = (sp) => (spOf(sp) && CS.sets[spOf(sp).name] ? Object.keys(CS.sets[spOf(sp).name]).map((n) => n.replace(/^OU /, '')) : []);
    el.innerHTML = `
      <div class="col">
        <div class="card">
          <h3>Archetype</h3>
          <select id="ab-arch">${AD.archetypes.map((x) => opt(x.key, x.title, st.arch)).join('')}${opt('custom', 'Your own: a core, a style, a win condition', st.arch)}${opt('mine', 'Analyze my team (paste it)', st.arch)}</select>
          ${mine ? `<p class="small mt">Paste a Showdown team (all six):</p><textarea id="ab-pastein" rows="12" style="width:100%" placeholder="Skarmory @ Leftovers&#10;Ability: Keen Eye&#10;...">${esc(st.paste)}</textarea>
            <div class="row mt"><button id="ab-analyze">Analyze</button></div><p class="small muted" id="ab-progress">${busy ? `${busy.what}… ${busy.pct}%` : ''}</p>` : custom ? `
            <p class="small mt"><b>Core</b> (1–3 Pokémon)</p>
            ${c.core.map((x, i) => `<p class="small"><input data-core="${i}" list="pick" value="${esc(x.species)}" placeholder="${i ? 'optional' : 'e.g. Skarmory'}" style="width:10em">
              <select data-coreset="${i}">${setsFor(x.species).map((n) => opt(n, n, x.set || setsFor(x.species)[0])).join('')}</select></p>`).join('')}
            <p class="small">Style <select id="ab-style">${Object.entries(STYLES).map(([k, l]) => opt(k, l, c.style)).join('')}</select></p>
            <p class="small">Win condition <select id="ab-win">${opt('', 'none (the style decides)', c.win)}${c.core.filter((x) => spOf(x.species)).map((x) => opt(spOf(x.species).name, spOf(x.species).name, c.win)).join('')}</select></p>
            <p class="small"><label><input type="checkbox" id="ab-spikeless"${c.spikeless ? ' checked' : ''}> Spikeless (no Spikes and no spinner)</label></p>
            <div class="row"><button id="ab-plan" class="ghost">Work out the plan</button></div>
            ${plan ? `<p class="small mt"><b>The plan the engine worked out</b> (from the calcs and the role lists; ★ = must be done):</p><ul class="small">${plan.jobs.filter((j) => !j.core).map((j) => `<li>${j.need ? '★ ' : ''}${esc(jobWords(j.job))}${j.by ? ` <span class="muted">(your ${esc(j.by)})</span>` : ''} <span class="muted">— ${esc(j.why)}</span></li>`).join('')}</ul>
              <p class="small muted">Already done by your core: ${esc(plan.jobs.filter((j) => j.core).map((j) => `${jobWords(j.job)} (${j.by})`).join(', ') || 'nothing yet')}</p>` : ''}`
          : `<p class="small mt"><b>How it wins:</b> ${esc(a.wins)}</p>
            <p class="small"><b>Core:</b> ${a.core.map((m) => esc(m.species)).join(' + ')}<br><b>The article's pool:</b> ${a.pool.map(esc).join(', ')}</p>
            <p class="small"><b>The plan</b> (from the article; ★ = the plan itself):</p><ul class="small">${a.jobs.map((j) => `<li>${j.need ? '★ ' : ''}${esc(jobWords(j.job))} <span class="muted">— ${esc(j.by)}</span></li>`).join('')}</ul>`}
          ${mine ? '' : `<p class="small">Must include <input id="ab-incl" value="${esc(st.include)}" placeholder="e.g. Gengar" style="width:100%"></p>
          <p class="small">Never use <input id="ab-excl" value="${esc(st.exclude)}" placeholder="e.g. Houndoom, Slaking" style="width:100%"></p>
          <p class="small">Search <select id="ab-depth">${opt('quick', 'Quick: Pokémon with 1%+ usage (under a minute)', st.depth)}${opt('thorough', 'Thorough: every Smogon set (a few minutes)', st.depth)}</select></p>
          <div class="row mt">${!custom ? '<button id="ab-best" class="ghost">Full-search team</button>' : ''}<button id="ab-build">${custom ? 'Build from the plan' : 'Rebuild'}</button>${busy ? '<button id="ab-stop" class="ghost">Stop</button>' : ''}</div>
          <p class="small muted" id="ab-progress">${busy ? `${busy.what}… ${busy.pct}%` : ''}</p>`}
        </div>
        <div class="card small muted">Built the way the builders reason: the plan's jobs first, each by the Pokémon the article gives it to, or else the most standard Pokémon for that role (the ADV OU role list, in order) that the calcs confirm can do it; then the optional jobs; then the team's next problem. ${custom ? 'Your own archetype has no write-up: the engine works out the plan from your core and the style.' : ''}</div>
      </div>
      <div class="col" id="ab-out">${view ? '' : `<div class="card muted">${mine ? 'Paste your team and press "Analyze": it finds the closest archetype, which plan jobs your team does and misses, swaps that fill the gaps, and a game plan.' : custom ? 'Describe your core and press "Work out the plan", then "Build from the plan".' : 'Press "Full-search team" or "Rebuild".'}</div>`}</div>`;
    const on = (sel, ev, f) => { const x = $(sel, el); if (x) x.addEventListener(ev, f); };
    on('#ab-arch', 'change', (e) => { st.arch = e.target.value; view = null; plan = null; render(); });
    on('#ab-pastein', 'change', (e) => { st.paste = e.target.value; });
    on('#ab-analyze', 'click', () => { st.paste = $('#ab-pastein', el).value; const sets = window.Workbench.parsePaste(st.paste);
      const bad = sets.filter((x) => x.error); if (bad.length || !sets.length) { $('#ab-progress', el).textContent = bad.length ? bad.map((x) => x.error).join('; ') : 'Paste a team first.'; return; }
      engine(); analyzeTeam(sets.map((x) => Object.assign(fresh(x), { moves: x.moves.filter(Boolean) }))); });
    el.querySelectorAll('[data-core]').forEach((x) => x.addEventListener('change', () => { c.core[+x.dataset.core].species = x.value; c.core[+x.dataset.core].set = ''; plan = null; render(); }));
    el.querySelectorAll('[data-coreset]').forEach((x) => x.addEventListener('change', () => { c.core[+x.dataset.coreset].set = x.value; plan = null; }));
    on('#ab-style', 'change', (e) => { c.style = e.target.value; plan = null; render(); });
    on('#ab-win', 'change', (e) => { c.win = e.target.value; plan = null; render(); });
    on('#ab-spikeless', 'change', (e) => { c.spikeless = e.target.checked; plan = null; render(); });
    on('#ab-incl', 'change', (e) => { st.include = e.target.value; });
    on('#ab-excl', 'change', (e) => { st.exclude = e.target.value; });
    on('#ab-depth', 'change', (e) => { st.depth = e.target.value; });
    on('#ab-stop', 'click', () => { busy = null; render(); });
    on('#ab-best', 'click', () => showBest(a));
    on('#ab-plan', 'click', () => { const core = customCore(); if (!core.length) return; plan = R.derive(core, c.style, c.win || undefined, undefined, c.spikeless); render(); });
    on('#ab-build', 'click', () => {
      if (custom) { const core = customCore(); if (!core.length) return; plan = plan || R.derive(core, c.style, c.win || undefined, undefined, c.spikeless);
        runBuild(core, plan, customArch(), `${core.map((m) => m.species).join(' + ')} (${c.style}${c.spikeless ? ', Spikeless' : ''}${c.win ? ', wins with ' + c.win : ''})`, plan.wins, { nopicks: true, oneJob: true }); }
      else runBuild(a.core.map(fresh), a, a.key, a.title, a.wins, {});
    });
    if (view) showTeam($('#ab-out', el));
  }
  function gamePlanCard(team) {
    const g = gamePlanFor(team), L = (xs) => xs.map(esc).join(', ');
    return `<div class="card"><h3>Game plan</h3>
      <p class="small"><b>How it wins:</b> ${esc(g.wins.how)}${g.wins.by.length ? ` — ${L(g.wins.by)}` : ` — ${esc(g.wins.none)}`}</p>
      <p class="small"><b>Keep healthy:</b> ${L(g.keep)}</p>
      <p class="small"><b>Spikes:</b> ${g.spikes.lay.length ? `${L(g.spikes.lay)} lays them` : 'no Spiker'}; ${g.spikes.spin.length ? `${L(g.spikes.spin)} spins` : 'no spinner'}${g.spikes.block.length ? `; ${L(g.spikes.block)} blocks their spin` : ''}.${g.spikes.hurt.length ? ` Hurt most by their Spikes: ${L(g.spikes.hurt)}.` : ''}</p>
      ${g.removes.length ? `<p class="small"><b>Removing their Pokémon:</b> ${L(g.removes.slice(0, 8))}</p>` : ''}
      <p class="small"><b>The most used threats, and who handles them</b>${g.spikesOnMe >= 0.5 ? ` <span class="muted">(assuming about ${g.spikesOnMe >= 1.5 ? Math.round(g.spikesOnMe) + ' layers' : 'a layer'} of Spikes on your side${g.spikes.spin.length ? '' : ', since nothing spins'})</span>` : ''}:</p>
      <ul class="small">${g.threats.map((t) => `<li><b>${esc(t.name)}</b>: ${t.none ? '<span style="color:var(--bad,#b00)">nothing on the team answers it</span>' : t.by.map(esc).join('; ')}</li>`).join('')}</ul></div>`;
  }
  function showTeam(out) {
    const team = finalTeam(), paste = team.map((m) => window.Showdown.exportSet(m, D, Calc)).join('\n\n');
    const warns = team.flatMap((m) => window.Showdown.warnings(m, D, KNOWN).map((w) => `${m.species}: ${w}`));
    const pool = view.chain.pool || [];
    out.innerHTML = `<div class="card"><h3>${esc(view.title)}</h3><p class="small muted">${esc(view.note)}</p>
      <ol class="ws-team">${view.members.map((mb) => `<li><b>${esc(mb.m.species)}</b> <span class="muted">(${esc(mb.m.setName || 'core set')})</span>${mb.core ? ' <span class="muted">· core</span>' : ` <span class="muted">· ${esc(mb.tier || '')}</span>`}${pool.includes(mb.m.species) ? ' <span class="muted">· in the article\'s pool</span>' : ''}
        <ul class="ws-why">${mb.lines.map((l) => `<li>${esc(l)}</li>`).join('') || '<li class="muted">no single job; it fills the last slot</li>'}</ul></li>`).join('')}</ol>
      <p class="small"><b>The plan:</b> ${view.plan.map((p) => `${p.done ? '✅' : '❌'} ${esc(jobWords(p.job.job))}${p.by.length ? ` (${esc(p.by.join(', '))})` : ''}`).join(' · ')}</p>
      ${view.res ? '<p class="small" id="ab-play"><button id="ab-playtop" class="ghost">Play-test the top teams</button> <span class="muted">They all do the plan (thorough search keeps 5, quick keeps 2); the simulator picks the one that wins most.</span></p>' : ''}</div>
      ${view.analysis ? `<div class="card"><h3>Filling the gaps</h3>${!view.plan.some((p) => !p.done) ? '<p class="small">Every plan job is done.</p>'
        : view.fixes == null ? `<p class="small">Missing: ${view.plan.filter((p) => !p.done).map((p) => esc(jobWords(p.job.job))).join(', ')}. Looks for a Pokémon the role list has for each missing job, in place of the member your team needs least.</p><button id="ab-fixes">Find swaps</button>`
        : view.fixes.map((f) => `<p class="small"><b>${esc(jobWords(f.job.job))}</b>: ${f.swaps.length ? f.swaps.map((sw, k) => `${esc(sw.inn.species)} (${esc(sw.inn.setName)}) for ${esc(sw.out.species)}${sw.better ? '' : ' <span class="muted">(the team scores worse overall)</span>'} <button class="ghost" data-swap="${view.fixes.indexOf(f)}:${k}">Use</button>`).join(' · ') : '<span class="muted">no standard Pokémon fills it here</span>'}</p>`).join('')}</div>` : ''}
      ${gamePlanCard(team)}
      <div class="card"><h3>Set changes for this team</h3>
      ${view.edits == null ? `<p class="small">Looks for changes that fix this team's unmet needs: a move that hits a threat nothing handles (any legal move, any Hidden Power), EVs to take a threat's hit, Speed to outspeed it. Every member keeps its job.</p><p class="small muted">These are judged by the team's needs, not played: in the simulator they helped some teams and hurt one (Milotic + Celebi balance), so treat them as ideas to test.</p><button id="ab-suggest">Suggest changes</button>`
        : view.edits.length ? `<p class="small">Tick the ones you want; the paste follows. <span class="muted">Untested in play: try them before laddering.</span></p>${view.edits.map((e, k) => `<label class="small" style="display:block;margin:.3em 0"><input type="checkbox" data-edit="${k}"${view.on[k] ? ' checked' : ''}> <b>${esc(e.member)}</b>: ${esc(e.what)} <span class="muted">— for the team's need "${esc(e.need.replace(/^threat: /, '').replace(/ \(threatens the core\)/, ' threatens the core'))}": ${esc(e.why)}</span></label>`).join('')}`
        : '<p class="small muted">No change fixes one of this team\'s needs by enough; the sets stay standard.</p>'}</div>
      <div class="card"><h3>Showdown paste</h3>${warns.length ? `<p class="small" style="color:var(--bad,#b00)">Check before using: ${warns.map(esc).join('; ')}</p>` : '<p class="small muted">Legal for Gen 3 OU (EVs, IVs, moves, abilities, items, bans).</p>'}
      <textarea id="ab-paste" rows="14" style="width:100%">${esc(paste)}</textarea>
      <div class="row mt"><button id="ab-copy">Copy</button><button id="ab-save" class="ghost">Save the sets to My sets</button></div>
      <p class="small" id="ab-lead"><button id="ab-try" class="ghost">Try every lead</button></p></div>`;
    $('#ab-copy', out).addEventListener('click', () => { const t = $('#ab-paste', out); t.select(); try { navigator.clipboard.writeText(t.value).catch(() => document.execCommand("copy")); } catch (e) { document.execCommand("copy"); } });
    $('#ab-save', out).addEventListener('click', () => { for (const m of team) window.Workbench.addToLibrary(`${view.title}: ${m.species}`, window.Showdown.normalize(fresh(m), D)); });
    $('#ab-try', out).addEventListener('click', () => leadTest(team, $('#ab-lead', out)));
    const sg = $('#ab-suggest', out); if (sg) sg.addEventListener('click', suggest);
    const pt = $('#ab-playtop', out); if (pt) pt.addEventListener('click', () => playTop($('#ab-play', out)));
    const fb = $('#ab-fixes', out); if (fb) fb.addEventListener('click', findFixes);
    out.querySelectorAll('[data-swap]').forEach((x) => x.addEventListener('click', () => { const [f, k] = x.dataset.swap.split(':').map(Number); useSwap(view.fixes[f].swaps[k]); }));
    out.querySelectorAll('[data-edit]').forEach((x) => x.addEventListener('change', () => { view.on[+x.dataset.edit] = x.checked; showTeam(out); }));
  }
  window.ArchetypeBuilder = { render, state: () => st, view: () => view, showBest: (k) => showBest(AD.archetypes.find((a) => a.key === k)) };
})();
