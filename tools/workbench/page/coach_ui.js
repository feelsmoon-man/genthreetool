// ADV Workbench: Coach (v1.1, 2026-12-09). An assistant that runs entirely inside the page: no AI calls, no network, no
// tokens. It reads a question for Pokémon names (and common nicknames), set names, archetype names and a few patterns,
// answers with the page's own engine (damage calc, simulator, team analyzer, archetype data, saved niche results), and
// otherwise searches the project's notes (window.COACH_KB, built by page/coach_build.js).
//   two Pokémon            damage both ways, speed, and a simulated 1v1
//   "checks / counters X"  the field Pokémon that handle X best (switching in, and in a straight race)
//   "sets for X"           its OU sets, how common it is, the roles it fills
//   "speed X" / "faster"   speed tiers
//   archetype name         how it wins, its jobs, core, pool and best team
//   "who can spin" etc.    the role lists
//   a pasted team          archetype match, plan jobs done and missing, quick play-test against the 15 sample lineups
//   "build around X"       the saved Niche → team results and the project's notes
// v1.2 (2026-12-09): conversational. Follow-ups use the conversation so far ("what about vs Blissey?", "and CB?", "what
// checks it?"), names are matched with typos allowed, more ways of asking are understood, small talk gets a short
// reply, and every answer starts with a plain-English sentence before its tables.
(function () {
  'use strict';
  const D = window.DATA, CS = window.CALCSETS, AD = window.ARCHDATA, NI = window.NICHE_DATA || {}, KB = window.COACH_KB || [];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const pct = (x) => Math.round(x) + '%';
  const tick = () => new Promise((r) => setTimeout(r, 0));

  // ---- engine (built on first use) ----
  let E = null;
  function engine() {
    if (E) return E;
    const V = Vapi.create({ SC: window.SmogonCalc, D, Calc, FIELD: window.FIELD, CALCSETS: CS });
    const sim = window.makeSim(V, D);
    const po = { D, lead: 'smart', leadField: window.SIM_LEADS.leadField(V, CS), noise: 4 };
    const P = window.makePlayer(V, sim, po), P0 = window.makePlayer(V, sim, Object.assign({}, po, { noise: 0 }));
    const spOf = (n) => D.species[id(n)];
    const N = window.makeNeeds(V, D, spOf), J = window.makeJobs(V, D, { roles: true });
    const B = window.makeJobBuilder({ V, D, N, CALCSETS: CS, FIELD: window.FIELD, ROLES: AD.roles, fills: J.fills, quality: J.quality });
    const R = window.makeDeriver({ V, D, fills: J.fills, ROLES: AD.roles });
    const A = window.makeAnalyzer({ V, D, N, fills: J.fills, ROLES: AD.roles, ARCHS: AD.archetypes, B, R });
    E = { V, sim, P, P0, A };
    return E;
  }
  const mon = (set) => { const mx = E.sim.maxHP(set); return { set, max: mx, hp: mx, boosts: {}, status: null, lock: null, sub: 0 }; };
  const ouSets = (sp) => Object.keys((CS.sets || {})[sp] || {}).filter((n) => n.startsWith('OU ')).map((n) => n.slice(3));
  const setOf = (sp, name) => Object.assign(E.V.fromCalc(sp, CS.sets[sp]['OU ' + name]), { setName: name });
  // the set to use for a Pokémon: one named in the question, else the most used one in the ladder field, else its first OU set
  // texts: the question, then earlier ones in the conversation; the first that names a set for this Pokémon wins
  function pickSet(sp, text) {
    const texts = [].concat(text);
    // an earlier question's set name counts only if that question named this Pokémon ("CB" said about Metagross isn't Tyranitar's)
    for (const [i, x] of texts.entries()) { if (i > 0 && !mentions(x).includes(sp)) continue; const s = namedSet(sp, x); if (s) return s; }
    return defaultSet(sp);
  }
  function namedSet(sp, text) {
    const names = ouSets(sp); if (!names.length || !text) return null;
    const t = ' ' + text.toLowerCase() + ' ';
    const ABBR = { cb: 'choice band', dd: 'dragon dance', cm: 'calm mind', sd: 'swords dance', rt: 'resttalk', sub: 'substitute' };
    let hit = names.find((n) => t.includes(' ' + n.toLowerCase() + ' ') || t.includes(n.toLowerCase()));
    if (!hit) for (const [a, full] of Object.entries(ABBR)) if (new RegExp(`\\b${a}\\b`).test(t)) { hit = names.find((n) => n.toLowerCase().includes(full)); if (hit) break; }
    return hit ? setOf(sp, hit) : null;
  }
  function defaultSet(sp) {
    const names = ouSets(sp); if (!names.length) return null;
    const f = E.V.fieldBy && E.V.fieldBy[sp];
    if (f && f.set) return Object.assign({}, f.set, { setName: fieldName(f.set) });
    return setOf(sp, names[0]);
  }
  // a ladder-field set's name: the OU set it shares most moves with ("ladder" if none shares three)
  function fieldName(set) {
    const norm = (m) => String(m).replace(/^Hidden Power.*/, 'Hidden Power');
    let best = null, k = 0;
    for (const n of ouSets(set.species)) { const o = CS.sets[set.species]['OU ' + n].moves.filter((m) => set.moves.map(norm).includes(norm(m))).length; if (o > k) { k = o; best = n; } }
    return k >= 3 ? best : 'ladder set';
  }

  // ---- reading the question ----
  const NICK = { lax: 'Snorlax', ttar: 'Tyranitar', tar: 'Tyranitar', mence: 'Salamence', pert: 'Swampert', skarm: 'Skarmory', zap: 'Zapdos', zappy: 'Zapdos',
    gross: 'Metagross', meta: 'Metagross', dug: 'Dugtrio', trio: 'Dugtrio', mag: 'Magneton', magnet: 'Magneton', bliss: 'Blissey', cune: 'Suicune', chi: 'Jirachi', jira: 'Jirachi',
    forry: 'Forretress', forre: 'Forretress', gar: 'Gengar', aero: 'Aerodactyl', dol: 'Claydol', clay: 'Claydol', celi: 'Celebi', bebi: 'Celebi', rai: 'Raikou', star: 'Starmie',
    gyara: 'Gyarados', gyarados: 'Gyarados', cham: 'Medicham', hera: 'Heracross', zard: 'Charizard', molt: 'Moltres', milo: 'Milotic', p2: 'Porygon2', regi: null, jolt: 'Jolteon',
    loom: 'Breloom', dra: null, kdra: 'Kingdra', vap: 'Vaporeon', vape: 'Vaporeon', lud: 'Ludicolo', colo: 'Ludicolo', smear: 'Smeargle' };
  const OU = Object.keys(CS.sets || {}).filter((sp) => Object.keys(CS.sets[sp]).some((n) => n.startsWith('OU ')));
  const COMMON = new Set('about after again against answer around beats better build check checks counter counters could faster first going handle having really right should slower speed switch their there these thing think those which while would'.split(' '));
  function lev(a, b) { const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; } return prev[n]; }
  const ALL = Object.values(D.species).filter((s) => s.num > 0 && s.num <= 386).map((s) => s.name).sort((a, b) => b.length - a.length);
  function mentions(text) {
    const t = text.toLowerCase(), out = [];
    for (const n of ALL) { const k = n.toLowerCase(); let i = t.indexOf(k); while (i >= 0) { const before = t[i - 1], after = t[i + k.length]; if ((!before || !/[a-z0-9]/.test(before)) && (!after || !/[a-z0-9]/.test(after))) { out.push({ sp: n, at: i }); break; } i = t.indexOf(k, i + 1); } }
    for (const [nk, sp] of Object.entries(NICK)) { if (!sp) continue; const m = t.match(new RegExp(`(^|[^a-z0-9])${nk}([^a-z0-9]|$)`)); if (m && !out.some((o) => o.sp === sp)) out.push({ sp, at: m.index }); }
    // typos: a word of 5+ letters within one edit (two for 8+ letters) of a Pokémon with OU sets
    const re = /[a-z0-9]+/g; let w;
    while ((w = re.exec(t))) {
      const word = w[0]; if (word.length < 5 || COMMON.has(word)) continue;
      if (out.some((o) => o.at <= w.index && w.index < o.at + o.sp.length + 1)) continue;
      let best = null, bd = 9;
      for (const n of OU) { const k = n.toLowerCase(); if (Math.abs(k.length - word.length) > 2) continue; const d = lev(word, k); if (d < bd) { bd = d; best = n; } }
      if (best && bd <= (word.length >= 8 ? 2 : 1) && !out.some((o) => o.sp === best)) out.push({ sp: best, at: w.index, fuzzy: word });
    }
    // drop names inside longer names (Porygon in Porygon2) and keep the order they were written in
    return out.filter((o) => !out.some((p) => p !== o && p.sp.length > o.sp.length && p.sp.toLowerCase().includes(o.sp.toLowerCase()) && Math.abs(p.at - o.at) < p.sp.length)).sort((a, b) => a.at - b.at).map((o) => o.sp)
      .filter((v, i, a) => a.indexOf(v) === i);
  }
  const isPaste = (t) => /(^|\n)\s*-\s+\S/.test(t) && /(Ability:|EVs:|Nature|@)/.test(t);
  const has = (t, re) => re.test(t.toLowerCase());

  // ---- answers (each returns HTML) ----
  const card = (title, body, say) => `<div class="co-card">${say ? `<p class="co-say">${say}</p>` : ''}<div class="co-title">${title}</div>${body}</div>`;
  const list3 = (xs) => xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  const tbl = (head, rows) => `<div style="overflow-x:auto"><table class="co-tbl"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const setLine = (s) => `${esc(s.species)} <span class="muted">(${esc(s.setName || '')}${s.item ? ' @ ' + esc(s.item) : ''}: ${s.moves.map(esc).join(', ')})</span>`;
  function hits(a, d, n = 2) {
    const out = [];
    for (const mv of a.moves) { const h = E.V.hit(a, d, mv); if (h && h.cat !== 'Status' && h.hi > 0) out.push(h); }
    return out.sort((x, y) => y.avg - x.avg).slice(0, n);
  }
  const rng = (h) => (h.lo.toFixed(0) === h.hi.toFixed(0) ? `${h.lo.toFixed(0)}%` : `${h.lo.toFixed(0)}–${h.hi.toFixed(0)}%`);
  const hitText = (h) => `${esc(h.base)} ${rng(h)}${h.acc < 100 ? ` <span class="muted">(${h.acc}% acc)</span>` : ''}`;
  const rngOf = rng;

  async function matchupAns(spA, spB, text) {
    const a = pickSet(spA, text), b = pickSet(spB, text);
    if (!a || !b) return card('Matchup', `<p>${esc(!a ? spA : spB)} has no OU set in the data, so I can't calc it.</p>`);
    const sa = E.V.speedOf(a), sb = E.V.speedOf(b);
    const ha = hits(a, b), hb = hits(b, a);
    // a simulated 1v1, both sides played by the simulator's player
    let w = 0, l = 0, tr = 0; const G = 30;
    for (let g = 0; g < G; g++) { const r = E.sim.battle([a], [b], E.P, E.P, { seed: 101 + g }); if (r.winner === 0) w++; else if (r.winner === 1) l++; else tr++; if (g % 10 === 9) await tick(); }
    const who = w > l ? spA : l > w ? spB : null;
    const mA = E.P0.matchup(mon(a), mon(b)), mB = E.P0.matchup(mon(b), mon(a));
    let body = `<p>${setLine(a)}<br>vs ${setLine(b)}</p>`;
    body += tbl(['', esc(spA), esc(spB)], [
      ['Speed', `${sa}${sa > sb ? ' <b>first</b>' : ''}`, `${sb}${sb > sa ? ' <b>first</b>' : ''}`],
      ['Best hits', ha.map(hitText).join('<br>') || '—', hb.map(hitText).join('<br>') || '—'],
      ['1v1 (simulated, 30 games)', `${w} wins`, `${l} wins`],
    ].concat(tr ? [['Both fainted (Explosion, Destiny Bond…)', `${tr} of 30`, '']] : []));
    body += `<p>${who ? `<b>${esc(who)}</b> usually wins the 1v1` : 'An even 1v1'} (engine's race score ${mA.toFixed(2)} vs ${mB.toFixed(2)}: positive is good for that side). ${sa === sb ? 'Speed tie.' : ''}</p>`;
    body += `<p class="muted small">Sets: named in your question, else the most used set. Ask "what about CB?" or "with Curse" to change one.</p>`;
    const first = sa > sb ? spA : sb > sa ? spB : null;
    const dealt = (h, who, to) => h ? `${esc(who)}'s ${esc(h.base)} does ${rngOf(h)} to ${esc(to)}` : `${esc(who)} can't really hurt ${esc(to)}`;
    let say;
    if (tr > w + l) say = `Mostly a trade: ${tr} of ${G} simulated games end with both fainting${w + l ? ` (otherwise ${w}–${l})` : ''}.`;
    else if (!who) say = `It's close: they split the simulated 1v1s ${w}–${l}${tr ? ` (${tr} trades)` : ''}.`;
    else say = `<b>${esc(who)}</b> usually wins this one (${Math.max(w, l)} of ${G} simulated games).`;
    say += ` ${dealt(ha[0], spA, spB)}; ${dealt(hb[0], spB, spA)}.`;
    say += first ? ` ${esc(first)} moves first.` : ' They tie on speed.';
    if (tr > G / 3 && tr <= w + l) say += ` Many games end in a trade (Explosion or Destiny Bond).`;
    return card(`${esc(spA)} vs ${esc(spB)}`, body, say);
  }

  async function checksAns(sp, text) {
    const x = pickSet(sp, text); if (!x) return card('Checks', `<p>${esc(sp)} has no OU set in the data.</p>`);
    const X = mon(x), rows = [];
    const field = [...E.V.field].sort((a, b) => b.usage - a.usage).filter((f) => f.set.species !== sp).slice(0, 40);
    for (const f of field) {
      if (!f.set.setName || f.set.setName === f.set.species) f.set = Object.assign({}, f.set, { setName: fieldName(f.set) });
      const c = mon(f.set), entry = E.P0.matchupX(c, X, { entry: true }), race = E.P0.matchup(c, X);
      const out = hits(f.set, x, 1)[0], inn = hits(x, f.set, 1)[0];
      rows.push({ f, s: entry.s, race, why: entry.why, out, inn });
    }
    rows.sort((a, b) => b.s - a.s);
    const top = rows.slice(0, 10);
    let body = `<p>Against ${setLine(x)}. Ranked by how well each switches in and wins (it takes ${esc(sp)}'s best hit first).</p>`;
    body += tbl(['', 'Switch-in', 'Takes', 'Deals', 'How'], top.map((r) => [setLine(r.f.set), r.s.toFixed(2), r.inn ? hitText(r.inn) : '—', r.out ? hitText(r.out) : '—', esc(r.why)]));
    const races = rows.filter((r) => !top.includes(r) && r.race > 0.3).sort((a, b) => b.race - a.race).slice(0, 5);
    if (races.length) body += `<p class="small">Also beat it once in, but can't switch in safely: ${races.map((r) => esc(r.f.set.species)).join(', ')}.</p>`;
    const good = top.filter((r) => r.s > 0.3).slice(0, 3);
    const say = good.length ? `The best answers to ${esc(x.setName || '')} ${esc(sp)} are ${list3(good.map((r) => `<b>${esc(r.f.set.species)}</b>`))}${good[0].inn ? `: ${esc(good[0].f.set.species)} takes ${rngOf(good[0].inn)} from ${esc(good[0].inn.base)}${good[0].out ? ` and hits back with ${esc(good[0].out.base)} for ${rngOf(good[0].out)}` : ''}` : ''}.`
      : `Nothing among the common Pokémon switches into ${esc(sp)} comfortably; the closest are ${list3(top.slice(0, 3).map((r) => esc(r.f.set.species)))}. Revenge-killing or wearing it down is the plan.`;
    return card(`What checks ${esc(sp)}`, body, say);
  }

  function setsAns(sp) {
    const names = ouSets(sp);
    const f = E.V.fieldBy && E.V.fieldBy[sp];
    const roles = Object.entries(NI.roles || {}).filter(([, v]) => (v.main || []).includes(sp) || (v.niche || []).includes(sp)).map(([k, v]) => (v.main || []).includes(sp) ? esc(k) : `<span class="muted">${esc(k)} (niche)</span>`);
    let body = names.length ? names.map((n) => { const s = setOf(sp, n); return `<p><b>${esc(n)}</b> @ ${esc(s.item)} · ${esc(s.ability)} · ${esc(s.nature)}<br>${s.moves.map(esc).join(' / ')}</p>`; }).join('') : `<p>No OU sets in the data.</p>`;
    if (f) body += `<p class="small">Ladder usage (Oct 2026): ${f.usage.toFixed(1)}%.</p>`;
    if (roles.length) body += `<p class="small">Roles (community list): ${roles.join(', ')}.</p>`;
    body += `<p class="small"><a href="#" data-open="${esc(sp)}">Open ${esc(sp)} in the Set Lab</a></p>`;
    const mainRoles = Object.entries(NI.roles || {}).filter(([, v]) => (v.main || []).includes(sp)).map(([k]) => esc(k));
    const say = names.length ? `${esc(sp)} has ${names.length} OU set${names.length > 1 ? 's' : ''} (${list3(names.map((n) => esc(n)))})${f ? `, and ${f.usage.toFixed(1)}% of ladder teams use it` : ', and it\'s rare on the ladder'}.${mainRoles.length ? ` It's a standard pick for ${list3(mainRoles.slice(0, 3))}.` : ''}` : `${esc(sp)} has no OU sets in the data.`;
    return card(`${esc(sp)}: sets`, body, say);
  }

  function speedAns(list, text) {
    if (list.length >= 2) {
      const rows = list.map((sp) => { const s = pickSet(sp, text); return s ? [setLine(s), E.V.speedOf(s)] : [esc(sp), '—']; }).sort((a, b) => (b[1] === '—' ? -1 : b[1]) - (a[1] === '—' ? -1 : a[1]));
      const ok = rows.filter((r) => r[1] !== '—');
      const say = ok.length >= 2 ? (ok[0][1] === ok[1][1] ? `They tie at ${ok[0][1]} Speed.` : `${ok[0][0].replace(/ <span.*$/, '')} is faster: ${ok[0][1]} to ${ok[1][1]}.`) : '';
      return card('Speed', tbl(['', 'Speed'], rows), say);
    }
    const sp = list[0], s = pickSet(sp, text), v = E.V.speedOf(s);
    const near = [...E.V.field].sort((a, b) => b.usage - a.usage).slice(0, 40).map((f) => ({ n: f.set.species, v: E.V.speedOf(f.set) })).filter((x) => x.n !== sp);
    const faster = near.filter((x) => x.v > v).sort((a, b) => a.v - b.v).slice(0, 6), slower = near.filter((x) => x.v < v).sort((a, b) => b.v - a.v).slice(0, 6), tie = near.filter((x) => x.v === v);
    const say = `${esc(sp)} has ${v} Speed${s.setName ? ` (${esc(s.setName)})` : ''}. ${faster.length ? `Just ahead of it: ${esc(faster[0].n)} (${faster[0].v}).` : 'Nothing common is faster.'} ${slower.length ? `Just behind: ${esc(slower[0].n)} (${slower[0].v}).` : ''}`;
    return card(`${esc(sp)}: speed ${v}`, `<p>${setLine(s)}</p><p>Just faster: ${faster.map((x) => `${esc(x.n)} ${x.v}`).join(', ') || '—'}<br>Ties: ${tie.map((x) => esc(x.n)).join(', ') || '—'}<br>Just slower: ${slower.map((x) => `${esc(x.n)} ${x.v}`).join(', ') || '—'}</p><p class="muted small">Field sets: the most used set of each of the 40 most used Pokémon.</p>`, say);
  }

  function findArch(text) {
    const t = text.toLowerCase();
    // the rain archetypes first ("rain spike stack" isn't Spikes Offense); "rain" as a whole word only
    if (/\brain\b/.test(t)) return AD.archetypes.find((a) => a.key === (/\b(spike|spikes|omastar)\b/.test(t) ? 'rainspikes' : 'rainspec')) || null;
    const KEYS = { curselax: ['curselax', 'curse lax', 'curse snorlax'], balance: ['offensive balance', 'milotic celebi balance'], stall: ['spikes stall', 'milotic stall', 'celebi stall'],
      tss: ['tss', 'skarmbliss', 'skarm bliss', 'big 5'], spikeless: ['spikeless', 'mixed offense'], magoff: ['magneton offense'], p2off: ['porygon2 offense', 'p2 offense', 'offensive porygon2'],
      cmspam: ['cm spam', 'calm mind spam'], ptar: ['pursuit tyranitar', 'pursuit ttar'], spikesoff: ['spikes offense', 'spike stack', 'spikes stack'], dugstall: ['dugtrio stall', 'dug stall'],
      bulkysetup: ['bulky setup'], threatbal: ['immediate offensive threat', 'threat balance'], magdol: ['spikes control', 'bulky offense'], superman: ['superman'], smeargle: ['smeargle offense'],
      bpass: ['baton pass team', 'baton pass archetype', 'bpass'], beatdown: ['beatdown'], quadband: ['quad band'] };
    for (const [k, words] of Object.entries(KEYS)) if (words.some((w) => t.includes(w))) return AD.archetypes.find((a) => a.key === k);
    if (/\b(archetype|style)\b/.test(t)) for (const a of AD.archetypes) if (t.includes(a.key)) return a;
    return null;
  }
  function archAns(a) {
    const jobs = a.jobs.map((j) => `${j.need ? '★ ' : ''}${esc(j.job)}${j.by ? ` <span class="muted">(${esc(j.by)})</span>` : ''}`).join('<br>');
    const best = a.best && a.best.picks ? a.core.map((m) => m.species).concat(a.best.picks.map((p) => `${p.species} (${p.setName})`)) : null;
    let body = `<p><b>How it wins:</b> ${esc(a.wins)}</p><p><b>Core:</b> ${a.core.map((m) => esc(m.species)).join(', ')}${a.pool ? `<br><b>Pool:</b> ${a.pool.map(esc).join(', ')}` : ''}</p><p><b>Jobs</b> (★ = the plan needs it):<br>${jobs}</p>`;
    if (best) body += `<p><b>The builder's team:</b> ${best.map(esc).join(' / ')}</p>`;
    body += `<p class="small">Build or tweak it in the Archetype Builder.</p>`;
    return card(esc(a.title), body, `${esc(a.title.replace(/ \(.*\)$/, ''))} wins like this: ${esc(a.wins)}.`);
  }

  const ROLEWORDS = { spin: 'Rapid Spin', spinner: 'Rapid Spin', spikes: 'Spikes', spiker: 'Spikes', spinblock: 'Spinblocker', trap: ['Arena trap', 'Magnet Pull', 'Trace', 'Pursuit', 'Mean Look'],
    phaze: 'Roar, Whirlwind', phazer: 'Roar, Whirlwind', roar: 'Roar, Whirlwind', wish: 'Wish', heal: 'Reliable Recovery', recovery: 'Reliable Recovery', sleep: 'Sleep', paralyze: 'Paralysis', burn: 'Burn',
    explode: 'Explosion / Self-Destruct', explosion: 'Explosion / Self-Destruct', boom: 'Explosion / Self-Destruct', cleric: 'Heal Bell', 'heal bell': 'Heal Bell', 'baton pass': 'Baton Pass', pass: 'Baton Pass',
    'special wall': 'Special Wall', 'physical wall': 'Physical Wall', revenge: 'Fast Revenge Killers', wallbreaker: 'Choice Band / Physical Wallbreaker', sand: 'Sandstream', taunt: 'Taunt', haze: 'Haze', pursuit: 'Pursuit' };
  function roleAns(text) {
    const t = text.toLowerCase();
    const keys = Object.keys(ROLEWORDS).sort((a, b) => b.length - a.length).filter((k) => new RegExp(`\\b${k}`).test(t));
    if (!keys.length) return null;
    const roles = [].concat(ROLEWORDS[keys[0]]);
    const main = roles.flatMap((r) => ((NI.roles || {})[r] || {}).main || []);
    const say = main.length ? `The usual picks: ${list3([...new Set(main)].slice(0, 4).map(esc))}.` : '';
    return card(`Who can: ${esc(keys[0])}`, roles.map((r) => { const v = (NI.roles || {})[r]; if (!v) return ''; return `<p><b>${esc(r)}</b>: ${(v.main || []).map(esc).join(', ') || '—'}${(v.niche || []).length ? `<br><span class="muted">niche: ${v.niche.map(esc).join(', ')}</span>` : ''}</p>`; }).join('') + `<p class="muted small">The community role list, most standard first.</p>`, say);
  }

  async function teamAns(text) {
    const T = window.ShowdownTools; if (!T) return card('Team', '<p>The paste reader isn\'t loaded.</p>');
    const team = T.parseExport(text, D).filter((s) => D.species[id(s.species)]);
    if (!team.length) return card('Team', '<p>I couldn\'t read that paste.</p>');
    const r = E.A.analyze(team);
    const done = r.jobs.filter((x) => x.by.length), miss = r.jobs.filter((x) => !x.by.length);
    let body = `<p>${team.map((s) => esc(s.species)).join(' / ')}</p><p><b>Closest archetype:</b> ${esc(r.title)}${r.derived ? ' (no close match, so the plan is derived from your team)' : ''}<br><b>How it wins:</b> ${esc(r.how || '')}</p>`;
    body += `<p><b>Plan jobs done:</b> ${done.map((x) => `${x.j.need ? '★' : ''}${esc(x.j.job)} <span class="muted">(${x.by.map(esc).join(', ')})</span>`).join(', ') || '—'}</p>`;
    body += `<p><b>Not done:</b> ${miss.map((x) => `${x.j.need ? '<b>★' : ''}${esc(x.j.job)}${x.j.need ? '</b>' : ''}`).join(', ') || 'nothing'}</p>`;
    // quick play-test against the 15 sample lineups (4 games each, sides swapped)
    const opps = (AD.lineups || []).map((l) => ({ name: l.name, sets: l.picks.map(([s, n]) => CS.sets[s] && CS.sets[s]['OU ' + n] ? setOf(s, n) : null).filter(Boolean) })).filter((o) => o.sets.length);
    const sets = team.map((s) => Object.assign({ boosts: {}, status: '' }, s));
    let w = 0, n = 0; const per = [];
    for (const o of opps) { let ww = 0; for (let g = 0; g < 4; g++) { const sw = g % 2; const res = E.sim.battle(sw ? o.sets : sets, sw ? sets : o.sets, E.P, E.P, { seed: 31 * g + 7 }); if (res.winner === (sw ? 1 : 0)) ww++; } w += ww; n += 4; per.push([o.name, ww]); await tick(); }
    body += `<p><b>Quick play-test:</b> won ${w} of ${n} (${pct(100 * w / n)}) against the ${opps.length} sample lineups (about ±7 points).<br><span class="small">Worst: ${per.sort((a, b) => a[1] - b[1]).slice(0, 3).map(([nm, x]) => `${esc(nm)} ${x}/4`).join(', ')}</span></p>`;
    body += `<p class="small">For the full treatment (set changes, leads, paste checks), use Analyze my team in the Team Workshop.</p>`;
    const say = `This looks closest to <b>${esc(r.title)}</b>. ${miss.filter((x) => x.j.need).length ? `It's missing ${list3(miss.filter((x) => x.j.need).map((x) => esc(x.j.job)))}, which the plan needs.` : 'It covers every job the plan needs.'} In a quick play-test it won ${pct(100 * w / n)} of games.`;
    return card('Your team', body, say);
  }

  function nicheAns(sp, text) {
    const r = (NI.results || {})[sp];
    let body = '';
    if (r) {
      body += `<p>Saved Niche Finder run: ${esc(sp)} (${esc(r.starSet)}) against its closest popular alternatives, on the same teams.</p>`;
      body += tbl(['Alternative', `${esc(sp)}`, 'Alternative', 'Games'], r.alts.map((a) => [esc(a.alt), pct(100 * a.overall.star), pct(100 * a.overall.alt), a.overall.n]));
      const bestArch = r.alts.flatMap((a) => a.byArchetype.filter((x) => x.d > 2 * x.se).map((x) => `${esc(x.opp)} (+${Math.round(100 * x.d)} vs ${esc(a.alt)})`));
      if (bestArch.length) body += `<p class="small">Where it beats the alternative clearly: ${bestArch.join(', ')}.</p>`;
    }
    const notes = search(`${sp} ${text || ''} niche`, 3, sp, true);
    if (notes.length) body += notes.map(kbHtml).join('');
    if (!body) body = `<p>No saved results for ${esc(sp)} yet. The Niche tab in the Set Lab compares it with its closest popular alternatives; the project's <b>test/niche_build.js</b> builds a team around it.</p>`;
    let say = `Here's what the project has on building around ${esc(sp)}.`;
    if (r) { const b = r.alts.slice().sort((x, y) => (y.overall.star - y.overall.alt) - (x.overall.star - x.overall.alt))[0]; say = `In the saved runs, ${esc(sp)} ${b.overall.star >= b.overall.alt ? 'beat' : 'trailed'} ${esc(b.alt)} on the same teams (${pct(100 * b.overall.star)} vs ${pct(100 * b.overall.alt)}).`; }
    else if (!notes.length) say = '';
    return card(`Building around ${esc(sp)}`, body, say);
  }

  // ---- the project's notes ----
  const STOP = new Set('the and for with what how does did can that this are was its into from have has you your which who why when where than then them they their our out not but all any one two more most best good bad about over vs versus team'.split(' '));
  const toks = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
  let IDX = null;
  function index() {
    if (IDX) return IDX;
    const df = new Map(), docs = KB.map((c) => { const tf = new Map(); for (const w of toks(c.title + ' ' + c.title + ' ' + c.text)) tf.set(w, (tf.get(w) || 0) + 1); for (const w of tf.keys()) df.set(w, (df.get(w) || 0) + 1); return { c, tf, len: [...tf.values()].reduce((a, b) => a + b, 0) }; });
    const avg = docs.reduce((t, d) => t + d.len, 0) / Math.max(1, docs.length);
    IDX = { docs, df, avg }; return IDX;
  }
  function search(q, n = 3, must, strict) {
    const { docs, df, avg } = index(), qs = toks(q), N = docs.length;
    const scored = docs.map((d) => {
      let s = 0;
      const mw = must ? must.toLowerCase() : null;
      for (const w of qs) { const f = d.tf.get(w); if (!f) continue; const idf = Math.log(1 + (N - df.get(w) + 0.5) / (df.get(w) + 0.5)); s += (w === mw ? 3 : 1) * idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.len / avg)); }
      if (must && !d.c.text.includes(must) && !d.c.title.includes(must)) s *= strict ? 0 : 0.2;
      return { c: d.c, s };
    }).filter((x) => x.s > 0.5).sort((a, b) => b.s - a.s);
    return scored.slice(0, n).map((x) => x.c);
  }
  function kbHtml(c) {
    const text = c.text.length > 1400 ? c.text.slice(0, 1400).replace(/\s+\S*$/, '') + ' …' : c.text;
    return `<div class="co-note"><div class="small muted">${esc(c.doc)} · ${esc(c.title)}</div><div class="co-notetext">${esc(text).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')}</div></div>`;
  }

  // ---- routing ----
  // the conversation so far: the last answer's kind and Pokémon, and the questions asked, so follow-ups can lean on them
  const convo = { intent: null, list: [], texts: [] };
  const remember = (intent, list, t) => { convo.intent = intent; convo.list = list.slice(); convo.texts.unshift(t); convo.texts.length = Math.min(convo.texts.length, 4); };
  const W = {
    matchup: /\b(vs\.?|versus|against|beat|beats|win|wins|1v1|calc|ohko|2hko|3hko|kill|kills|ko|kos|survive|survives|take|takes|tank|tanks|handle|handles|switch into|how much|damage|does .* do to|outdamage)\b/,
    checks: /\b(check|checks|counter|counters|answer|answers|stop|stops|handle|handles|switch in|switch-in|switches into|threat|deal with|lose to|loses to|weak to|beat it|beats it|wall|walls|how do i beat|what beats|scared of|afraid of)\b/,
    niche: /\b(build|around|niche|use|using|underused|good|viable|worth|team for|teammates|partners|pair with)\b/,
    sets: /\b(set|sets|moveset|movesets|run|runs|item|items|ev|evs|spread|spreads|moves|nature|tell me about|what is|who is|info)\b/,
    speed: /\b(speed|faster|slower|outspeed|outspeeds|outrun|speed tier|who moves first|moves first)\b/,
  };
  const SMALL = [[/^(hi|hey|hello|yo|sup)\b/, 'Hey! Ask me about a matchup, a Pokémon, an archetype, or paste a team.'], [/^(thanks|thank you|thx|ty|cool|nice|great|awesome|ok|okay)\b/, 'Anytime. What else?'], [/^(who are you|what are you)\b/, 'I\'m the workbench\'s Coach: I answer with the engine\'s calcs, the simulator and the project\'s notes, all inside this page.']];
  async function answer(text) {
    engine();
    const t = text.trim(), low = t.toLowerCase();
    if (!t || /^(help|\?|what can you do|what can i ask)/.test(low)) return helpHtml();
    for (const [re, msg] of SMALL) if (re.test(low) && low.split(/\s+/).length <= 4) return `<div class="co-card"><p class="co-say">${msg}</p></div>`;
    if (isPaste(t)) { remember('team', [], t); return teamAns(t); }
    let list = mentions(t);
    const arch = findArch(t);
    if (arch && list.length <= 1 && !has(t, /\b(vs|versus|check|counter|set)\b/)) { remember('arch', [], t); return archAns(arch); }
    if (!list.length && /\b(who|which|anyone|something)\b/.test(low)) { const r = roleAns(t); if (r) { remember('role', [], t); return r; } }
    // follow-ups: "what about X", "and vs X", "what checks it", "what about CB?" lean on the last answer
    const followUp = /^(what about|how about|and|also|now|ok and|then|vs\.?|versus|against|with|what if|same for|same but)\b/.test(low) || /\b(it|that|that one|him|them|this one)\b/.test(low) || list.length === 0;
    const texts = followUp ? [t].concat(convo.texts) : [t];
    let intent = W.speed.test(low) && (list.length || convo.list.length) ? 'speed'
      : list.length >= 2 && (W.matchup.test(low) || list.length === 2) ? 'matchup'
      : W.checks.test(low) ? 'checks'
      : W.niche.test(low) && !W.matchup.test(low) ? 'niche'
      : W.sets.test(low) ? 'sets'
      : W.matchup.test(low) && list.length === 1 ? 'matchup' : null;
    if (followUp && convo.intent && convo.list.length) {
      if (!intent) intent = convo.intent;
      if ((intent === 'speed' || intent === 'matchup') && list.length === 1 && /\b(it|that|him|this one|that one)\b/.test(low) && convo.list[0] !== list[0]) list = [convo.list[0], list[0]];
      else if (intent === 'matchup' && list.length === 1) list = /\b(vs\.?|versus|against|into|on)\b/.test(low) || convo.list.length < 2 ? [convo.list[0], list[0]] : [list[0], convo.list[1]];
      else if (intent === 'matchup' && !list.length) list = convo.list.slice(0, 2);
      else if (!list.length) list = convo.list.slice(0, intent === 'speed' ? 2 : 1);
    }
    if (intent === 'speed' && list.length) { remember('speed', list, t); return speedAns(list, texts); }
    if (intent === 'matchup' && list.length >= 2) { remember('matchup', list, t); return matchupAns(list[0], list[1], texts); }
    if (intent === 'checks' && list.length) { remember('checks', list, t); return checksAns(list[0], texts); }
    if (intent === 'niche' && list.length) { remember('niche', list, t); return nicheAns(list[0], t); }
    if (intent === 'sets' && list.length) { remember('sets', list, t); return setsAns(list[0]); }
    if (!list.length) { const r = roleAns(t); if (r && has(t, /\b(who|which|what|best|good|need)\b/)) { remember('role', [], t); return r; } }
    const notes = search(t, 3);
    if (list.length === 1) { remember('sets', list, t); const parts = [setsAns(list[0])]; if (notes.length) parts.push(card('From the project\'s notes', notes.map(kbHtml).join(''))); return parts.join(''); }
    if (notes.length) { remember('notes', [], t); return card('From the project\'s notes', notes.map(kbHtml).join(''), `Here's what the project's notes say about that.`); }
    return `<div class="co-card"><p class="co-say">I'm not sure what you mean. I work best with Pokémon names and questions like these:</p>${helpHtml(true)}</div>`;
  }
  const EXAMPLES = ['Gyarados vs Skarmory', 'What about vs Blissey?', 'How do I beat DD Salamence?', 'Tell me about Vaporeon', 'Is Zapdos faster than Raikou?', 'How does CurseLax win?', 'Who can spin?', 'Build around Regirock', 'What did the ladder games teach us?', 'Why is Smeargle good now?'];
  function helpHtml(short) {
    return (short ? '' : card('What I can answer', `<p>I run on the workbench's own engine and the project's notes: no AI, nothing leaves the page. Ask about:</p><p class="small">• two Pokémon: damage both ways, speed, a simulated 1v1 ("Gyarados vs Skarmory", add a set: "CB Metagross")<br>• what checks or counters a Pokémon<br>• a Pokémon's sets, roles and usage<br>• speed ("is Zapdos faster than Raikou")<br>• an archetype ("how does TSS win")<br>• who can do a job ("who can spin", "who can trap")<br>• building around a Pokémon (saved niche results)<br>• paste a team (Showdown export): archetype match, missing jobs, a quick play-test<br>• anything else: I search the project's notes (summary, metagame, niche scans, ladder findings, this week's results)<br>• follow-ups work: "what about vs Blissey?", "and with CB?", "what checks it?"; small typos are fine</p>`))
      + `<div class="co-ex">${EXAMPLES.map((e) => `<button class="ghost co-chip">${esc(e)}</button>`).join('')}</div>`;
  }

  // ---- UI ----
  function render(root) {
    root.innerHTML = `<style>
#coach .co-wrap{max-width:900px;margin:0 auto;display:flex;flex-direction:column;gap:10px;padding:12px}
#coach .co-log{display:flex;flex-direction:column;gap:10px}
#coach .co-q{align-self:flex-end;background:var(--accent);color:var(--card);padding:6px 10px;border-radius:10px;max-width:80%;white-space:pre-wrap}
#coach .co-card{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 12px}
#coach .co-title{font-weight:700;margin-bottom:6px}
#coach .co-say{font-size:15px;margin:0 0 8px}
#coach .co-tbl{border-collapse:collapse;font-size:12px;width:100%}#coach .co-tbl td,#coach .co-tbl th{border-top:1px solid var(--line);padding:4px 6px;text-align:left;vertical-align:top}
#coach .co-note{border-left:3px solid var(--line);padding:4px 8px;margin:6px 0}#coach .co-notetext{white-space:pre-wrap;font-size:13px}
#coach .co-ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}#coach .co-chip{font-size:12px;padding:3px 8px}
#coach .co-in{display:flex;gap:6px;position:sticky;bottom:0;background:var(--bg);padding:8px 0}#coach .co-in textarea{flex:1;min-height:40px;resize:vertical}
</style><div class="co-wrap"><div class="co-log" id="co-log"></div>
<div class="co-in"><textarea id="co-q" rows="2" placeholder="Ask about a matchup, a Pokémon, an archetype… or paste a team"></textarea><button id="co-go">Ask</button></div>
<p class="small muted">Runs on this page only: the engine's calcs and simulator plus the project's notes. No AI calls, no tokens, works offline.</p></div>`;
    const log = root.querySelector('#co-log'), q = root.querySelector('#co-q');
    const push = (html, cls) => { const d = document.createElement('div'); if (cls) { d.className = cls; d.textContent = html; } else d.innerHTML = html; log.appendChild(d); d.scrollIntoView({ block: 'nearest' }); return d; };
    async function ask(text) {
      if (!text.trim()) return;
      push(text, 'co-q'); q.value = '';
      const wait = push('<div class="co-card muted">Working it out…</div>');
      await tick();
      try { wait.innerHTML = await answer(text); } catch (e) { console.error(e); wait.innerHTML = card('Something went wrong', `<p>${esc(e.message)}</p>`); }
      wait.scrollIntoView({ block: 'nearest' });
    }
    root.querySelector('#co-go').addEventListener('click', () => ask(q.value));
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !isPaste(q.value)) { e.preventDefault(); ask(q.value); } });
    log.addEventListener('click', (e) => {
      const chip = e.target.closest('.co-chip'); if (chip) { ask(chip.textContent); return; }
      const a = e.target.closest('a[data-open]'); if (a) { e.preventDefault(); const sp = a.dataset.open, n = ouSets(sp)[0]; if (n && window.Workbench) { window.Workbench.open(setOf(sp, n)); document.querySelector('button[data-mode=lab]').click(); } }
    });
    push(helpHtml());
  }
  function install() {
    const modes = document.querySelector('header .modes'); if (!modes || document.getElementById('coach')) return;
    const btn = document.createElement('button'); btn.className = 'tab'; btn.dataset.mode = 'coach'; btn.textContent = 'Coach';
    modes.appendChild(btn);
    const main = document.createElement('main'); main.id = 'coach'; main.hidden = true;
    const after = document.getElementById('games') || document.getElementById('archetype') || document.getElementById('workshop');
    after.parentNode.insertBefore(main, after.nextSibling);
    let built = false;
    btn.addEventListener('click', () => {
      ['lab-main', 'workshop', 'archetype', 'games'].forEach((k) => { const e = document.getElementById(k); if (e) e.hidden = true; });
      document.querySelectorAll('.lab-only').forEach((x) => { x.hidden = true; });
      document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b === btn));
      main.hidden = false; if (!built) { render(main); built = true; }
    });
    modes.querySelectorAll('[data-mode]').forEach((b) => { if (b !== btn) b.addEventListener('click', () => { main.hidden = true; }); });
  }
  window.Coach = { answer, search, mentions };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
})();
