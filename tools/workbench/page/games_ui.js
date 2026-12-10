// ADV Workbench: My games (v1.0, 2026-12-09). Paste a Showdown replay's log (or a replay link) and, optionally, your team;
// the game is reviewed turn by turn with the bot's battle tracker (bot/showdown.js analyzeLog): what the engine would have
// done next to what you did, its read of your opponent next to what they did, and damage next to the calc's range.
// Runs on the page's own engine (Vapi, makeSim, makePlayer, the reads player bundled with this file).
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (x) => Math.round(100 * x) + '%';
  let ctx = null;
  function context() {
    if (ctx) return ctx;
    const D = window.DATA, CS = window.CALCSETS;
    const V = Vapi.create({ SC: window.SmogonCalc, D, Calc, FIELD: window.FIELD, CALCSETS: CS });
    const sim = window.makeSim(V, D);
    // the bot's settings for real opponents (bot/ladder-1.md): v4 fixes, a human-fitted read of the opponent
    const po = { D, lead: 'smart', leadField: window.SIM_LEADS.leadField(V, CS), predict: true, stayCost: true, spinIn: true, noise: 0,
      v4: true, switchPen: -1, repeat: 1, temp: 60, eps: 0.1, window: 40, replies: 10, mix: 0.5, extraWeight: 0.5 };
    const base = window.makePlayer(V, sim, po), player = window.makeReadsPlayer(V, sim, po);
    ctx = { V, D, sim, CALCSETS: CS, base, player, PRIOR: window.SET_PRIOR || {}, legacy: false, extraMin: 0.1 };
    return ctx;
  }
  const name = (o) => (o ? (o[0] === '>' ? '→ ' + o.slice(1) : o) : '—');
  const opts = (xs, k) => xs.slice(0, 3).map((x) => `${esc(name(x.o))} <span class="muted">${k === 'p' ? pct(x.p) : Math.round(x.v)}</span>`).join('<br>');

  function render(root) {
    root.innerHTML = `
<aside class="col">
  <div class="card"><h3>Analyze my games</h3>
    <p class="small muted">Paste a Showdown replay's log. On a replay page, add <b>.log</b> to the end of its address and copy everything, or paste the replay link (the page tries to fetch it). Bot games: the <b>.log</b> files in <b>games</b>.</p>
    <textarea id="g-log" rows="7" placeholder="|j|☆you&#10;|player|p1|you|...&#10;|turn|1 ..." style="width:100%"></textarea>
    <label class="small">Your Showdown name <input id="g-user" placeholder="player 1 if empty" style="width:100%"></label>
    <details class="mt"><summary class="small">Your team (optional, makes it exact)</summary>
      <p class="small muted">Showdown export. Without it your side is guessed from what it showed, and switches only go to Pokémon already seen.</p>
      <textarea id="g-team" rows="6" style="width:100%"></textarea></details>
    <div class="row mt"><button id="g-go">Analyze</button><button id="g-clear" class="ghost">Clear</button></div>
    <p id="g-msg" class="small muted"></p>
  </div>
  <div class="card small muted"><h3>How to read it</h3>
    <p><b>Engine</b>: its top three options and their scores, from the bot's player (the reads player with the ladder fixes). <b>Its read</b>: its top three guesses for your opponent's choice. Turns where you and the engine differ are marked; they're the ones worth a second look, not mistakes by definition.</p>
    <p><b>Damage</b>: each hit next to the calc's range for the sets as guessed. A hit far outside the range usually means a different item or spread.</p></div>
</aside>
<section class="col" id="g-out"><div class="card"><p class="muted">Paste a game to start.</p></div></section>`;
    const $ = (s) => root.querySelector(s);
    $('#g-clear').addEventListener('click', () => { $('#g-log').value = ''; $('#g-out').innerHTML = '<div class="card"><p class="muted">Paste a game to start.</p></div>'; $('#g-msg').textContent = ''; });
    $('#g-go').addEventListener('click', async () => {
      const msg = $('#g-msg'); let text = $('#g-log').value.trim();
      if (!text) { msg.textContent = 'Paste a log first.'; return; }
      if (/^https?:\/\/\S+$/.test(text)) {
        msg.textContent = 'Fetching the replay…';
        try { const r = await fetch(text.replace(/\.(log|json)$/, '').replace(/\?.*$/, '') + '.log'); if (!r.ok) throw new Error(r.status); text = await r.text(); }
        catch (e) { msg.textContent = 'Couldn\'t fetch that link from here. Open it, add .log to the address, and paste the text instead.'; return; }
      }
      if (!/\|turn\|/.test(text)) { msg.textContent = 'That doesn\'t look like a battle log (no |turn| lines).'; return; }
      msg.textContent = 'Analyzing…';
      await new Promise((r) => setTimeout(r, 20));
      try {
        const c = context(), T = window.ShowdownTools;
        const team = $('#g-team').value.trim() ? T.parseExport($('#g-team').value, c.D) : null;
        const t0 = performance.now();
        const res = T.analyzeLog(c, text, $('#g-user').value.trim(), team);
        msg.textContent = `Done in ${((performance.now() - t0) / 1000).toFixed(1)} s.`;
        show($('#g-out'), res, !!team);
      } catch (e) { msg.textContent = 'Something went wrong: ' + e.message; console.error(e); }
    });
  }

  function show(out, res, exact) {
    const s = res.summary, turns = res.turns.filter((t) => t.mine);
    const won = res.winner ? (res.winner === res.me ? 'you won' : `${esc(res.winner)} won`) : 'no result';
    let h = `<div class="card"><h3>${esc(res.me)} vs ${esc(res.foe || '?')} <span class="muted small">(${won}, ${turns.length} decisions)</span></h3>
<p>The engine picked what you did on <b>${s.agree} of ${s.decisions}</b> turns (${s.decisions ? pct(s.agree / s.decisions) : '—'}); your choice was in its top three on ${s.top3}.
Its first guess of your opponent's choice was right <b>${s.read} of ${s.reads}</b> times. ${s.hits ? `<b>${s.inRange} of ${s.hits}</b> hits landed in the calc's range.` : ''}
${exact ? '' : '<br><span class="small muted">Your team wasn\'t given, so your sets are guesses from what they showed.</span>'}</p>
<label class="small" style="flex-direction:row;gap:6px;align-items:center;color:var(--ink)"><input type="checkbox" id="g-diff" style="width:auto;margin:0"> only turns where you and the engine differ</label></div>
<div class="card" style="overflow-x:auto"><table class="small g-table" style="width:100%;border-collapse:collapse">
<thead><tr><th>Turn</th><th>Position</th><th>You</th><th>Engine</th><th>Its read of them</th><th>They</th></tr></thead><tbody>`;
    for (const t of res.turns) {
      if (!t.mine) continue;
      const same = t.ours.length && t.ours[0].o === t.mine.o, readOk = t.theirs && t.pred.length && t.pred[0].o === t.theirs.o;
      h += `<tr class="${same ? 'g-same' : 'g-diff'}" style="border-top:1px solid var(--line)${same ? '' : ';background:color-mix(in srgb, var(--warn) 10%, transparent)'}">
<td>${t.turn}</td><td>${esc(t.me.sp)} ${pct(t.me.hp)}${t.me.st ? ' ' + esc(t.me.st) : ''}<br><span class="muted">vs ${esc(t.foe.sp)} ${pct(t.foe.hp)}${t.foe.st ? ' ' + esc(t.foe.st) : ''}</span></td>
<td><b>${esc(name(t.mine.o))}</b>${same ? '' : ' <span class="plus">≠</span>'}</td><td>${opts(t.ours, 'v')}</td><td>${opts(t.pred, 'p')}</td>
<td>${t.theirs ? esc(name(t.theirs.o)) + (readOk ? ' <span class="small" style="color:var(--ok)">✓</span>' : '') : '—'}</td></tr>`;
    }
    h += '</tbody></table></div>';
    // a KO shows only the HP that was left, so it's outside the range only if it's above the top roll
    const odd = res.hits.filter((x) => x.lo != null && !x.crit && (x.ko ? x.obs > x.hi + 1 : x.obs < x.lo - 1 || x.obs > x.hi + 1));
    if (odd.length) {
      h += `<div class="card"><h3>Damage outside the calc's range</h3><p class="small muted">The sets are guesses: a hit outside the range often shows a different item, nature or EV spread.</p><ul class="small">`;
      for (const x of odd.slice(0, 30)) h += `<li>T${x.turn}: ${esc(x.att)}'s ${esc(x.mv)} on ${esc(x.def)}: ${x.obs}% (calc ${x.lo}–${x.hi}%${x.guess ? ', guessed ' + esc(x.guess) : ''})</li>`;
      h += '</ul></div>';
    }
    if (res.sets.length) {
      h += `<div class="card"><h3>Their team as revealed</h3><ul class="small">`;
      for (const p of res.sets) h += `<li><b>${esc(p.sp)}</b>${p.item ? ' @ ' + esc(p.item) : ''}: ${p.moves.map(esc).join(', ') || '—'} <span class="muted">(guessed ${esc(p.guess || '?')})</span></li>`;
      h += '</ul></div>';
    }
    out.innerHTML = h;
    const cb = out.querySelector('#g-diff');
    cb.addEventListener('change', () => out.querySelectorAll('tr.g-same').forEach((r) => { r.hidden = cb.checked; }));
  }

  function install() {
    const modes = document.querySelector('header .modes'); if (!modes || document.getElementById('games')) return;
    const btn = document.createElement('button'); btn.className = 'tab'; btn.dataset.mode = 'games'; btn.textContent = 'My games';
    modes.appendChild(btn);
    const main = document.createElement('main'); main.id = 'games'; main.className = 'ws'; main.hidden = true;
    const after = document.getElementById('archetype') || document.getElementById('workshop');
    after.parentNode.insertBefore(main, after.nextSibling);
    let built = false;
    btn.addEventListener('click', () => {
      ['lab-main', 'workshop', 'archetype'].forEach((k) => { const e = document.getElementById(k); if (e) e.hidden = true; });
      document.querySelectorAll('.lab-only').forEach((x) => { x.hidden = true; });
      document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b === btn));
      main.hidden = false; if (!built) { render(main); built = true; }
    });
    // the other modes hide this one
    modes.querySelectorAll('[data-mode]').forEach((b) => { if (b !== btn) b.addEventListener('click', () => { main.hidden = true; }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
})();
