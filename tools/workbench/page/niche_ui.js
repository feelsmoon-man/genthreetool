// Set Lab "Niche" tab (v0.8): what this Pokémon does that its closest popular alternative doesn't.
// Calc side live (src/niche.js against the archetype lineups and the tournament field); simulation results saved from
// test/niche.js (window.NICHE_DATA.results). Uses the page's globals: DATA, SmogonCalc, Calc, FIELD, CALCSETS, Vapi.
(function () {
  const ND = window.NICHE_DATA;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const id = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const norm = (m) => String(m).replace(/^Hidden Power.*/, 'Hidden Power');
  let V = null, N = null, field = null, usage = null;
  // built on first use: the calc engine, the archetype lineups and the tournament teams as sets (test/tour_field.js's rule:
  // the OU set sharing the most moves the replay showed, revealed moves swapped in)
  function init() {
    if (N) return;
    const D = window.DATA, CS = window.CALCSETS;
    V = Vapi.create({ SC: window.SmogonCalc, D, Calc, FIELD: window.FIELD, CALCSETS: CS });
    N = makeNiche({ V, D, SC: window.SmogonCalc, ROLES: ND.roles, Calc });
    const named = (s, n) => Object.assign(V.fromCalc(s, CS.sets[s]['OU ' + n]), { setName: n });
    const legal = (sp, mv) => sp === 'Smeargle' || !!(D.learnsets[id(sp)] || {})[id(norm(mv))];
    function guess(sp, seen) {
      const cands = Object.entries(CS.sets[sp] || {}).filter(([n]) => n.startsWith('OU ')); if (!cands.length) return null;
      let best = cands[0], k = -1;
      for (const c of cands) { const n = c[1].moves.filter((m) => seen.includes(norm(m))).length; if (n > k) { k = n; best = c; } }
      const set = Object.assign(V.fromCalc(sp, best[1]), { setName: best[0].slice(3) });
      const missing = seen.filter((m) => !set.moves.map(norm).includes(norm(m)) && legal(sp, m));
      if (missing.length) { const mv = set.moves.slice(); for (const m of missing) for (let j = mv.length - 1; j >= 0; j--) if (!seen.includes(norm(mv[j]))) { mv[j] = norm(m); break; } set.moves = mv; set.setName += ' (revealed moves)'; }
      return set;
    }
    field = ND.archs.map(([an, p]) => ({ label: an, kind: 'archetype', sets: p.map(([s, n]) => named(s, n)) }));
    const seenKeys = new Set();
    for (const g of ND.tour) for (const side of [0, 1]) {
      const sets = Object.entries(g.team[side]).map(([sp, mv]) => guess(sp, mv.map(norm))).filter(Boolean);
      if (sets.length < 4) continue;
      const key = sets.map((s) => s.species + ':' + s.moves.slice().sort().join(',')).sort().join('|'); if (seenKeys.has(key)) continue; seenKeys.add(key);
      field.push({ label: sets.map((s) => s.species).join(' / '), kind: 'tournament', sets });
    }
    usage = {}; for (const t of field) for (const s of new Set(t.sets.map((x) => x.species))) usage[s] = (usage[s] || 0) + 100 / field.length;
  }
  const fieldSet = (s) => { for (const t of field) { const x = t.sets.find((m) => m.species === s); if (x) return x; } const n = Object.keys(window.CALCSETS.sets[s] || {}).find((k) => k.startsWith('OU ')); return n ? Object.assign(V.fromCalc(s, window.CALCSETS.sets[s][n]), { setName: n.slice(3) }) : null; };
  const clean = (set) => Object.assign({}, set, { moves: (set.moves || []).filter(Boolean).map(norm), boosts: {}, status: '' });

  const view = { species: null, alt: null };
  const pct = (x) => (100 * x).toFixed(1) + '%', pts = (x) => (x >= 0 ? '+' : '−') + Math.abs(100 * x).toFixed(1);
  const r0 = Math.round, short = (m) => String(m).replace(/^Hidden Power /, 'HP ');

  function simHtml(species, alt, set) {
    const R = ND.results[species];
    if (!R) return `<p class="small muted">No simulation saved for ${esc(species)} yet. In the workbench folder: <code>node test/niche.js ${esc(species)}</code> (2–4 minutes).</p>`;
    const a = R.alts.find((x) => x.alt === alt);
    if (!a) return `<p class="small muted">Simulated against ${R.alts.map((x) => esc(x.alt)).join(', ')} only. For ${esc(alt)}: <code>node test/niche.js ${esc(species)} --alts ${esc(alt)}</code>.</p>`;
    const same = set.moves.slice().sort().join() === R.moves.slice().sort().join();
    const d = a.overall.star - a.overall.alt, se = 2 * Math.sqrt(0.5 / a.overall.n);
    const sub = (x, what) => (x ? `<li>${what}: ${pct(x.star)} vs ${pct(x.alt)} (<b>${pts(x.star - x.alt)}</b>)</li>` : `<li class="muted">${what}: none in the field</li>`);
    const maxAbs = Math.max(0.2, ...a.byArchetype.map((x) => Math.abs(x.d)));
    const bar = (x) => { const w = r0((50 * Math.abs(x.d)) / maxAbs); const sig = Math.abs(x.d) >= 2 * x.se;
      return `<tr><td class="small">${esc(x.opp.replace(/^\d /, ''))}</td><td style="width:55%"><div style="display:flex;height:14px"><div style="width:50%;display:flex;justify-content:flex-end">${x.d < 0 ? `<i style="width:${2 * w}%;background:var(--h4);opacity:${sig ? 1 : 0.45}"></i>` : ''}</div><div style="width:50%;border-left:1px solid var(--line)">${x.d > 0 ? `<i style="display:block;height:100%;width:${2 * w}%;background:var(--ok);opacity:${sig ? 1 : 0.45}"></i>` : ''}</div></div></td><td class="num small">${pts(x.d)}${sig ? '' : ' <span class="muted">±' + (200 * x.se).toFixed(0) + '</span>'}</td></tr>`; };
    return `<p><b>${pct(a.overall.star)} with ${esc(species)} vs ${pct(a.overall.alt)} with ${esc(alt)}</b> (${pts(d)} points, ±${(100 * se).toFixed(1)}; ${a.overall.n} games each)</p>
      <ul class="small">${sub(a.onAlt, `On teams built around ${esc(alt)}`)}${sub(a.onOwn, `On teams built around ${esc(species)}`)}</ul>
      <p class="small muted">${esc(species)}'s set in the simulation: ${esc(R.starSet)} (${R.moves.map(esc).join(', ')})${same ? '' : ' <b>— not the set loaded here</b>'}. Base player; ${esc(R.note)}.</p>
      <table>${a.byArchetype.slice().sort((x, y) => y.d - x.d).map(bar).join('')}</table>
      <p class="small muted">Points for ${esc(species)} against each archetype; faded = within 2 standard errors.</p>
      <details class="small"><summary>Host teams</summary><table>${a.hosts.map((h) => `<tr><td>${esc(h.host)}</td><td class="muted">built for ${esc(h.built === 'alt' ? alt : species)}</td><td class="num">${pct(h.with)} → ${pct(h.swapped)}</td></tr>`).join('')}</table></details>`;
  }

  function profileHtml(set, alt) {
    const P = N.profile(set, alt, field.flatMap((t) => t.sets.map((s) => ({ set: s, w: 1 }))));
    const a = set.species, b = alt.species;
    const yes = (x) => (x ? '✓' : '');
    return `<ul class="small">
        <li>Speed ${P.speed.mine} vs ${P.speed.alt}: outspeeds ${r0(P.speed.outspeedsMine)}% of field Pokémon vs ${r0(P.speed.outspeedsAlt)}%${P.speed.onlyMine.length ? `; only ${esc(a)} outspeeds ${P.speed.onlyMine.map(esc).join(', ')}` : ''}${P.speed.onlyAlt.length ? `; only ${esc(b)} outspeeds ${P.speed.onlyAlt.map(esc).join(', ')}` : ''}</li>
        <li>Takes less from ${P.types.better.map(esc).join(', ') || 'nothing'}; more from ${P.types.worse.map(esc).join(', ') || 'nothing'}</li>
        <li>Ability ${esc(P.ability.mine)} vs ${esc(P.ability.alt)}; moves only ${esc(a)} has: ${P.moves.onlyMine.map(esc).join(', ') || 'none'}; only ${esc(b)}: ${P.moves.onlyAlt.map(esc).join(', ') || 'none'}</li></ul>
      <div class="scroll"><table class="dmg"><tr><th>Field Pokémon</th><th>Teams</th><th>${esc(a)} deals</th><th>${esc(b)} deals</th><th>${esc(a)} takes</th><th>${esc(b)} takes</th><th>${esc(a)} faster</th><th>${esc(b)} faster</th><th>Better</th></tr>
      ${P.rows.slice(0, 14).map((r) => `<tr><td style="text-align:left">${esc(r.foe)} <span class="muted small">${esc(r.set)}</span></td><td>${r.w}</td>
        <td>${esc(short(r.dealt[0].move))} ${r0(r.dealt[0].avg)}%</td><td>${esc(short(r.dealt[1].move))} ${r0(r.dealt[1].avg)}%</td>
        <td>${r0(r.taken[0].avg)}%</td><td>${r0(r.taken[1].avg)}%</td><td>${yes(r.first[0])}</td><td>${yes(r.first[1])}</td>
        <td class="${r.swing >= 0 ? 'ok' : 'warn'}" style="text-align:left">${esc(r.swing >= 0 ? a : b)}</td></tr>`).join('')}</table></div>
      <p class="small muted">Expected damage (% of max HP) with each one's best move, the field Pokémon's best move back, and who moves first. Sorted by how much the swap changes the matchup, times how many field teams carry it.</p>`;
  }

  function fill(set0) {
    const el = document.getElementById('niche-root'); if (!el) return;
    try {
      init();
      // a Pokémon picked fresh has no moves yet: judge the set it ran in the field (or its first analysis set) and say so
      let set = clean(set0), stand = '';
      if (set.moves.length < 2) { const f = fieldSet(set.species); if (f) { set = clean(f); stand = `No moves loaded yet, so this uses ${esc(f.setName || 'its analysis set')}: ${f.moves.map(esc).join(', ')}. Load or build a set to judge your own. `; } }
      if (view.species !== set.species) { view.species = set.species; view.alt = null; }
      const alts = N.alternatives(set, usage, 3);
      if (!view.alt) view.alt = alts.length ? alts[0].species : null;
      const others = Object.keys(usage).filter((s) => s !== set.species && Object.keys(window.CALCSETS.sets[s] || {}).some((k) => k.startsWith('OU '))).sort();
      const altSet = view.alt ? fieldSet(view.alt) : null;
      el.innerHTML = `${stand ? `<p class="small muted">${stand}</p>` : ''}<p class="small">${esc(set.species)} is on ${r0(usage[set.species] || 0)}% of the ${field.length} field teams (${ND.archs.length} archetype lineups + ${field.length - ND.archs.length} tournament teams). Roles this set plays: ${N.setRoles(set).map(esc).join(', ') || 'none in the role list'}. Main job: ${N.primaryRoles(set).map(esc).join(', ') || '?'}.</p>
        <div class="row" style="flex-wrap:wrap;gap:6px;margin:6px 0"><span class="small muted">Compare with:</span>
          ${alts.map((x) => `<button class="tab ${x.species === view.alt ? 'on' : ''}" data-niche-alt="${esc(x.species)}" title="Shared: ${esc(x.shared.join(', '))}">${esc(x.species)} <span class="small">${r0(x.usage)}%</span></button>`).join('')}
          <select data-niche-pick><option value="">another…</option>${others.map((s) => `<option ${s === view.alt && !alts.some((x) => x.species === s) ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
        ${!altSet ? `<p class="small muted">No more-used Pokémon shares this set's main job in the role list. Pick one to compare with.</p>` : `
          <p class="small muted">${esc(view.alt)}'s set: ${esc(altSet.setName || '')} (${altSet.moves.map(esc).join(', ')})${alts.find((x) => x.species === view.alt) ? `; shared: ${esc(alts.find((x) => x.species === view.alt).shared.join(', '))}` : ''}</p>
          <h3 class="mt">Simulation: swapped into real teams</h3>${simHtml(set.species, view.alt, set)}
          <h3 class="mt">Calcs against the field</h3>${profileHtml(set, altSet)}`}`;
    } catch (e) { el.innerHTML = `<p class="warn">Niche Finder error: ${esc(e.message)}</p>`; }
  }

  // the tab body: a placeholder, filled right after the Set Lab renders it (calcs take a moment)
  let last = null;
  function html(set) { last = set; setTimeout(() => fill(last), 0); return '<div id="niche-root"><p class="small muted">Working out alternatives and calcs…</p></div>'; }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-niche-alt]'); if (b && last) { view.alt = b.dataset.nicheAlt; fill(last); } });
  document.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('[data-niche-pick]') && e.target.value && last) { view.alt = e.target.value; fill(last); } });
  window.NicheTab = { html, fill };
})();
