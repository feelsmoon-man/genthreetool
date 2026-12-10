// ADV Workbench: Team Workshop. vapicuno's step-by-step method (method.js) driven by the reasoning engine (vapi.js).
// Start from a core, pick an archetype plan, and at each step take the engine's pick or any of its top 5;
// pin a choice so it survives re-planning, reject a Pokémon so it is never suggested, and re-plan the rest.
'use strict';
(() => {
  const D = window.DATA, F = window.FIELD, CS = window.CALCSETS;
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const sp = (n) => D.species[id(n)];
  const LS_KEY = 'adv-workbench-workshop';
  const USAGE = Object.fromEntries([...F.mons.map((m) => [m.name, m.usage]), ...(F.more || [])]);

  const PLANS = {
    offense: { label: 'Offensive balance', note: 'Overload what the core hurts, beat what walls it, then repeat with the two new members.',
      steps: [{ kind: 'B', focus: 'core' }, { kind: 'C', focus: 'core' }, { kind: 'B', focus: 'lastTwo' }, { kind: 'C', focus: 'lastTwo' }] },
    curselax: { label: 'CurseLax setup', note: 'Curse Snorlax is the endgame; beat its stoppers twice (divide and conquer), then cover weaknesses.',
      steps: [{ kind: 'concept', what: 'Curse Snorlax', test: 'curselax' }, { kind: 'C', focus: 'concept' }, { kind: 'C', focus: 'concept' }, { kind: 'refine' }] },
    balance: { label: 'Balance from a defensive core', note: 'For a core that walls rather than breaks: answer what threatens the core, then remove what walls the team\'s attackers, and repeat.',
      steps: [{ kind: 'T' }, { kind: 'E' }, { kind: 'T' }, { kind: 'E' }] },
    stall: { label: 'Spikes stall', note: 'A Spiker is the concept; beat what undoes it (spinners, its trappers), then cover weaknesses.',
      steps: [{ kind: 'concept', what: 'a Spiker', test: 'spiker' }, { kind: 'C', focus: 'concept' }, { kind: 'refine' }, { kind: 'refine' }] },
  };
  const TESTS = { curselax: (s) => s.species === 'Snorlax' && s.moves.includes('Curse'), spiker: (s) => s.moves.includes('Spikes') };

  // ---------- engine and candidate sets (built on first use) ----------
  let V = null, M = null, CALC = [], byKey = {};
  const keyOf = (s) => `${s.species}|${s.setName}`;
  const nm = (s) => `${s.species} (${s.setName})`;
  function engine() {
    if (V) return;
    V = Vapi.create({ SC: window.SmogonCalc, D, Calc, FIELD: F, CALCSETS: CS });
    M = window.makeMethod(V, sp, F);
    CALC = Object.entries(CS.sets).flatMap(([species, ss]) => (sp(species) ? Object.entries(ss).map(([n, cs]) => Object.assign(V.fromCalc(species, cs), { setName: n.replace(/^OU /, ''), usage: USAGE[species] || 0 })) : []));
  }
  function mySets() {
    const lib = window.Workbench ? window.Workbench.state().library : [];
    return lib.filter((e) => sp(e.set.species)).map((e) => Object.assign(JSON.parse(JSON.stringify(e.set)), { setName: `My set: ${e.label || e.set.species}`, usage: USAGE[e.set.species] || 0, mine: true }));
  }
  function allSets() { const a = CALC.concat(mySets()); byKey = Object.fromEntries(a.map((s) => [keyOf(s), s])); return a; }
  function candidates() { return allSets().filter((s) => (s.mine ? ws.useMine : s.usage >= ws.minUsage) && !ws.rejected.includes(s.species)); }

  // ---------- state ----------
  let ws = { core: ['Milotic|Standard', 'Celebi|Utility'], plan: 'offense', pins: {}, rejected: [], useMine: false, minUsage: 1 };
  let results = [];       // per step: { label, kind, X, Y, top, chosen, skipped? }
  let running = null;     // { token, step, done, total }
  let mode = 'lab';
  function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(ws)); } catch (e) { /* the save file is the real store */ } }
  function load() { try { const s = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (s && s.core) ws = Object.assign(ws, s); } catch (e) { /* ignore */ } }
  function planSteps() {
    const n = Math.max(0, 6 - ws.core.length), base = PLANS[ws.plan].steps.map((s) => Object.assign({}, s));
    while (base.length < n) base.push({ kind: 'refine' });
    return base.slice(0, n);
  }
  const coreSets = () => ws.core.map((k) => byKey[k]).filter(Boolean);

  // ---------- planning (a few candidates per tick so the page stays responsive) ----------
  const tick = () => new Promise((r) => setTimeout(r, 0));
  async function replan(from = 0) {
    engine(); allSets();
    const token = {}; running = { token, step: from, done: 0, total: 0 };
    results = results.slice(0, from);
    const core = coreSets(), steps = planSteps(), cands = candidates();
    const picked = results.map((r) => r.chosen && r.chosen.c).filter(Boolean);
    render();
    for (let i = from; i < steps.length; i++) {
      const st = Object.assign({}, steps[i]);
      if (st.test) st.filter = TESTS[st.test];
      // a concept already in the core: that member is the concept, the slot becomes a normal pick
      const conceptInCore = core.find((m) => (TESTS[(steps.find((s) => s.test) || {}).test] || (() => false))(m));
      if (st.kind === 'concept' && conceptInCore) { st.kind = 'refine'; delete st.filter; }
      const spec = M.stepSpec(core, picked, st, cands, null, conceptInCore || null);
      const pin = ws.pins[i] && byKey[ws.pins[i]];
      const pool = spec.pool.slice();
      if (pin && !pool.some((c) => keyOf(c) === ws.pins[i]) && !core.concat(picked).some((m) => m.species === pin.species)) pool.push(pin);
      running.step = i; running.done = 0; running.total = pool.length; render(true);
      const rows = [];
      for (let j = 0; j < pool.length; j++) {
        rows.push(Object.assign({ c: pool[j] }, spec.scorer(pool[j])));
        if (j % 3 === 2) { running.done = j + 1; renderProgress(); await tick(); if (running.token !== token) return; }
      }
      if (!rows.length) { results.push({ label: spec.label, kind: spec.kind, X: spec.X, Y: spec.Y, top: [], chosen: null, empty: true }); continue; }
      const r = M.rank(spec.label, rows);
      const pinned = pin && r.all.find((x) => keyOf(x.c) === ws.pins[i]);
      if (pinned) { r.chosen = pinned; r.pinned = true; if (!r.top.includes(pinned)) r.top = r.top.concat([pinned]); }
      else if (ws.pins[i]) delete ws.pins[i]; // the pinned Pokémon is no longer available (now in the core, or rejected)
      results.push(Object.assign(r, { kind: spec.kind, X: spec.X, Y: spec.Y, TT: spec.TT }));
      picked.push(r.chosen.c);
      render();
      await tick(); if (running.token !== token) return;
    }
    running = null; save(); render();
  }

  // ---------- rendering ----------
  const host = () => $('#workshop');
  function teamSets() { return coreSets().concat(results.map((r) => r.chosen && r.chosen.c).filter(Boolean)); }
  function renderProgress() {
    const el = $('#ws-progress'); if (!el || !running) return;
    el.textContent = `Working on step ${running.step + 1} of ${planSteps().length}: scored ${running.done} of ${running.total} candidates…`;
  }
  // "Step 6: beat what …" -> heading "Beat what …" plus the guide step it follows
  function heading(label) { const m = /^Step (\w+): (.*?)( \((?:X|Y|unchecked): .*)?$/.exec(label) || [null, '', label]; const t = m[2].replace(/ \((Curse Snorlax|a Spiker)\)$/, ' ($1)'); return { t: t.charAt(0).toUpperCase() + t.slice(1), g: m[1] }; }
  function stepCard(r, i) {
    const isRunning = running && running.step === i;
    if (!r) return `<div class="card ws-step pending"><h3>Step ${i + 1}</h3><p class="muted small">${isRunning ? '<span id="ws-progress"></span>' : 'Waiting for the steps before it.'}</p></div>`;
    if (r.empty) return `<div class="card ws-step"><h3>${i + 1}. ${esc(heading(r.label).t)}</h3><p class="warn">No candidate fits this step (everything that could is already on the team or rejected).</p></div>`;
    const xy = r.kind === 'T' ? [...r.TT.entries()].sort((x, y) => y[1].w - x[1].w).map(([f, e]) => `${f}${e.hit.length ? ` (threatens ${e.hit.join(', ')})` : ''}`) : r.kind === 'B' ? [...r.X.entries()].map(([f, e]) => `${f} (${e.chips.map((c) => `${c.by} ${Math.round(c.avg)}%`).join(', ')})`) : r.kind === 'C' || r.kind === 'E' ? [...r.Y.entries()].map(([f, e]) => `${f} (${e.why.join(', ')})`) : [];
    const ch = r.chosen;
    const rows = r.top.map((x, k) => {
      const on = x === ch, key = keyOf(x.c);
      return `<tr class="${on ? 'on' : ''}"><td class="num">${k + 1}</td><td><b>${esc(nm(x.c))}</b>${x.c.mine ? ' <span class="pill">mine</span>' : ''}<details><summary class="small muted">${esc((x.why[0] || 'no specific reason').slice(0, 110))}</summary><ul class="small">${x.why.map((w) => `<li>${esc(w)}</li>`).join('')}${x.next ? `<li>Its own next target: ${esc(x.next)}</li>` : ''}</ul></details></td>
        <td class="num">${x.score.toFixed(1)}</td>
        <td class="nowrap">${on ? (r.pinned ? `<button class="ghost small" data-unpin="${i}" title="Let the engine choose this step again">Unpin</button>` : `<button class="ghost small" data-pin="${i}" data-key="${esc(key)}" title="Keep this choice when earlier steps change">Pin</button>`) : `<button class="small" data-pin="${i}" data-key="${esc(key)}" title="Use this one and re-plan the steps after it">Use</button>`}
        <button class="x" data-reject="${esc(x.c.species)}" data-step="${i}" title="Never suggest ${esc(x.c.species)}">✕</button></td></tr>`;
    }).join('');
    return `<div class="card ws-step">
      <div class="row between"><h3>${i + 1}. ${esc(heading(r.label).t)} <span class="small muted" style="text-transform:none">· ${{ T: 'threats to the core', E: 'enabling' }[heading(r.label).g] || `guide step ${heading(r.label).g}`}</span></h3>${r.pinned ? '<span class="pill">pinned</span>' : ''}</div>
      ${xy.length ? `<p class="small muted">${r.kind === 'B' ? 'Switch-ins it hurts but does not break (X)' : r.kind === 'T' ? 'Threats nothing on the team checks yet' : r.kind === 'E' ? 'Common switch-ins that wall your attackers and nobody removes (Y)' : 'What it cannot touch (Y)'}: ${esc(xy.join('; '))}</p>` : ''}
      <p><b>${esc(nm(ch.c))}</b> <span class="muted small">score ${ch.score.toFixed(1)}</span></p>
      <ul class="small ws-why">${ch.why.slice(0, 6).map((w) => `<li>${esc(w)}</li>`).join('')}${ch.next ? `<li>Its own next target: ${esc(ch.next)}</li>` : ''}</ul>
      <table class="ws-top"><tr><th>#</th><th>Top 5</th><th class="num">Score</th><th></th></tr>${rows}</table>
    </div>`;
  }
  function reportCard() {
    const team = teamSets();
    if (running || team.length < 6) return '';
    engine();
    const w = M.weaknesses(team);
    return `<div class="card"><h3>Team report</h3>
      <ol class="ws-team">${team.map((s, k) => `<li><a href="#" data-open="${k}">${esc(nm(s))}</a></li>`).join('')}</ol>
      <p><b>Threats nothing checks:</b> ${esc(w.unchecked.join(', ') || 'none')}</p>
      <p><b>No answer, wall or trap:</b> ${esc(w.noAnswer.join(', ') || 'none')}</p>
      <p><b>Spikes on your side:</b> ${w.spikesOnMe.toFixed(1)} expected layers${w.detail && w.detail.unhandledSpikers.length ? ` (Spikers not handled: ${esc([...new Set(w.detail.unhandledSpikers)].join(', '))})` : ''}</p>
      <div class="row mt"><button id="ws-export">Export team</button><button id="ws-savesets" class="ghost">Save sets to My sets</button></div>
    </div>`;
  }
  function render(keepScroll) {
    const el = host(); if (!el || mode !== 'workshop') return;
    engine(); const sets = allSets();
    const opts = sets.slice().sort((a, b) => a.species.localeCompare(b.species) || a.setName.localeCompare(b.setName)).map((s) => `<option value="${esc(keyOf(s))}">${esc(nm(s))}</option>`).join('');
    const steps = planSteps();
    el.innerHTML = `
      <section class="col">
        <div class="card"><h3>Core</h3>
          ${ws.core.map((k, i) => `<div class="row mrow"><select data-core="${i}">${opts.replace(`value="${esc(k)}"`, `value="${esc(k)}" selected`)}</select><button class="x" data-uncore="${i}" title="Remove">×</button></div>`).join('')}
          ${ws.core.length < 3 ? '<button class="ghost small" id="ws-addcore">Add a core member</button>' : ''}
          <h3 class="mt">Archetype</h3>
          <select id="ws-plan">${Object.entries(PLANS).map(([k, p]) => `<option value="${k}" ${k === ws.plan ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select>
          <p class="small muted">${esc(PLANS[ws.plan].note)}</p>
          <h3 class="mt">Candidates</h3>
          <div class="opts"><label>Minimum usage <select id="ws-minusage">${[0, 1, 2, 5].map((u) => `<option ${u === ws.minUsage ? 'selected' : ''} value="${u}">${u ? `${u}%` : 'any'}</option>`).join('')}</select></label>
          <label><input type="checkbox" id="ws-mine" ${ws.useMine ? 'checked' : ''}> include My sets</label></div>
          ${ws.rejected.length ? `<p class="small">Rejected: ${ws.rejected.map((r) => `<button class="ghost small" data-unreject="${esc(r)}" title="Allow again">${esc(r)} ↺</button>`).join(' ')}</p>` : ''}
          <div class="row mt"><button id="ws-run">${results.length ? 'Re-plan from the start' : 'Plan the team'}</button>${running ? '<button class="ghost" id="ws-stop">Stop</button>' : ''}</div>
          <p class="small muted">The engine scores every Smogon analysis set at each step (${candidates().length} candidates). Pick any of the top 5 with "Use"; it is pinned, and the steps after it are re-planned around it. ✕ rejects a Pokémon everywhere.</p>
        </div>
        ${reportCard()}
      </section>
      <section class="col ws-steps">${steps.map((s, i) => stepCard(results[i], i)).join('')}</section>`;
    renderProgress();
    bind();
  }
  function bind() {
    const el = host();
    el.querySelectorAll('[data-core]').forEach((s) => s.addEventListener('change', () => { ws.core[+s.dataset.core] = s.value; ws.pins = {}; results = []; save(); render(); }));
    el.querySelectorAll('[data-uncore]').forEach((b) => b.addEventListener('click', () => { ws.core.splice(+b.dataset.uncore, 1); ws.pins = {}; results = []; save(); render(); }));
    const add = $('#ws-addcore'); if (add) add.addEventListener('click', () => { ws.core.push(keyOf(CALC.find((s) => s.species === 'Skarmory') || CALC[0])); ws.pins = {}; results = []; save(); render(); });
    $('#ws-plan').addEventListener('change', (e) => { ws.plan = e.target.value; ws.pins = {}; results = []; save(); render(); });
    $('#ws-minusage').addEventListener('change', (e) => { ws.minUsage = +e.target.value; save(); render(); });
    $('#ws-mine').addEventListener('change', (e) => { ws.useMine = e.target.checked; save(); render(); });
    $('#ws-run').addEventListener('click', () => replan(0));
    const stop = $('#ws-stop'); if (stop) stop.addEventListener('click', () => { running = null; render(); });
    el.querySelectorAll('[data-pin]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.pin; ws.pins[i] = b.dataset.key; save(); if (results[i] && results[i].chosen && keyOf(results[i].chosen.c) === b.dataset.key) { results[i].pinned = true; render(); } else replan(i); }));
    el.querySelectorAll('[data-unpin]').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.unpin; delete ws.pins[i]; save(); replan(i); }));
    el.querySelectorAll('[data-reject]').forEach((b) => b.addEventListener('click', () => {
      const s = b.dataset.reject; if (!ws.rejected.includes(s)) ws.rejected.push(s);
      for (const [i, k] of Object.entries(ws.pins)) if (k.split('|')[0] === s) delete ws.pins[i];
      // re-plan from the first step that picked it (or this step, if it was only in a top 5)
      const first = results.findIndex((r) => r.chosen && r.chosen.c.species === s);
      save(); replan(first >= 0 ? Math.min(first, +b.dataset.step) : +b.dataset.step);
    }));
    el.querySelectorAll('[data-unreject]').forEach((b) => b.addEventListener('click', () => { ws.rejected = ws.rejected.filter((r) => r !== b.dataset.unreject); save(); render(); }));
    el.querySelectorAll('[data-open]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); const s = teamSets()[+a.dataset.open]; window.Workbench.open(clean(s)); setMode('lab'); }));
    const ex = $('#ws-export'); if (ex) ex.addEventListener('click', () => {
      const text = teamSets().map((s) => window.Workbench.exportSet(clean(s))).join('\n\n');
      $('#io-text').value = text; $('#io').showModal();
      try { navigator.clipboard.writeText(text).catch(() => {}); } catch (e) { /* ignore */ }
    });
    const sv = $('#ws-savesets'); if (sv) sv.addEventListener('click', () => {
      for (const s of teamSets()) window.Workbench.addToLibrary(`${s.species} – ${s.setName} (workshop)`, clean(s));
    });
  }
  function clean(s) { const c = JSON.parse(JSON.stringify(s)); delete c.setName; delete c.usage; delete c.mine; c.boosts = c.boosts || {}; c.status = c.status || ''; c.hpPct = c.hpPct || 100; return c; }

  function setMode(m) {
    mode = m;
    $('#lab-main').hidden = m !== 'lab'; host().hidden = m !== 'workshop'; const ab = $('#archetype'); if (ab) ab.hidden = m !== 'archetype';
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    document.querySelectorAll('.lab-only').forEach((x) => { x.hidden = m !== 'lab'; });
    if (m === 'workshop') render();
    if (m === 'archetype' && window.ArchetypeBuilder) window.ArchetypeBuilder.render();
  }
  load();
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  window.Workshop = { save: () => JSON.parse(JSON.stringify(ws)), load: (s) => { if (s && s.core) { ws = Object.assign(ws, s); results = []; save(); render(); } }, setMode, replan, results: () => results, state: () => ws, teamSets };
})();
