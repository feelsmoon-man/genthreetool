// ADV Workbench: Set Lab (M1). Runs on DATA (Gen 3 game data), FIELD (ladder field) and Calc only.
'use strict';
(() => {
  const D = window.DATA, F = window.FIELD;
  const STATS = Calc.STATS;
  const STAT_LABEL = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
  const TYPES = Object.keys(D.typechart);
  const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pctTrunc = (x) => (Math.floor(x * 10) / 10).toFixed(1);
  const SAVE_VERSION = 1;
  const APP_VERSION = window.APP_VERSION || 'dev';

  // ---------- species / move helpers ----------
  const speciesList = Object.values(D.species).filter((s) => !s.battleOnly).sort((a, b) => a.name.localeCompare(b.name));
  const byName = (name) => D.species[id(name)];
  const moveByName = (name) => D.moves[id(String(name).replace(/^Hidden Power.*/i, 'Hidden Power'))];
  const itemNames = Object.values(D.items).filter((i) => !i.isNonstandard).map((i) => i.name).sort();
  const fieldByName = Object.fromEntries(F.mons.map((m) => [m.name, m]));
  const totalUsage = F.mons.reduce((s, m) => s + m.usage, 0);

  function blankIVs() { return { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }; }
  function evArr(a) { return { hp: a[0], atk: a[1], def: a[2], spa: a[3], spd: a[4], spe: a[5] }; }
  function ivsForHP(type) { return Object.assign(blankIVs(), D.hpIVs[type] || {}); }

  function fieldSet(fm) {
    const hpMove = fm.moves.find((m) => /^Hidden Power /.test(m));
    const set = {
      species: fm.name, item: fm.item, ability: fm.ability, nature: fm.nature, level: 100,
      evs: evArr(fm.evs), ivs: hpMove ? ivsForHP(hpMove.replace('Hidden Power ', '')) : blankIVs(),
      moves: fm.moves.map((m) => (/^Hidden Power /.test(m) ? 'Hidden Power' : m)),
      boosts: {}, status: '', hpPct: 100,
    };
    return set;
  }
  function defaultSet(sp) {
    const fm = fieldByName[sp.name];
    if (fm) return fieldSet(fm);
    const physical = sp.baseStats.atk >= sp.baseStats.spa;
    return {
      species: sp.name, item: 'Leftovers', ability: Object.values(sp.abilities)[0] || '', level: 100,
      nature: physical ? 'Adamant' : 'Modest',
      evs: physical ? evArr([4, 252, 0, 0, 0, 252]) : evArr([4, 0, 0, 252, 0, 252]),
      ivs: blankIVs(), moves: ['', '', '', ''], boosts: {}, status: '', hpPct: 100,
    };
  }

  // ---------- state & persistence ----------
  let state = { current: null, library: [], notes: {}, options: { weather: '', spikes: 0, reflect: false, lightScreen: false, crit: false, switching: false, intimidate: true } };
  const LS_KEY = 'adv-workbench-autosave';
  function autosave() { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable; the save file is the real store */ } }
  function autoload() { try { const s = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (s && s.current) state = Object.assign(state, s); } catch (e) { /* ignore */ } }

  // ---------- Showdown import / export ----------
  function exportSet(set) {
    const sp = byName(set.species);
    const lines = [`${sp.name}${set.item ? ' @ ' + set.item : ''}`, `Ability: ${set.ability}`];
    if (set.level !== 100) lines.push(`Level: ${set.level}`);
    const evs = STATS.filter((s) => set.evs[s]).map((s) => `${set.evs[s]} ${STAT_LABEL[s]}`);
    if (evs.length) lines.push(`EVs: ${evs.join(' / ')}`);
    lines.push(`${set.nature} Nature`);
    const ivs = STATS.filter((s) => set.ivs[s] !== 31).map((s) => `${set.ivs[s]} ${STAT_LABEL[s]}`);
    if (ivs.length) lines.push(`IVs: ${ivs.join(' / ')}`);
    const hp = Calc.hiddenPower(set.ivs);
    for (const m of set.moves) if (m) lines.push(`- ${m === 'Hidden Power' ? `Hidden Power [${hp.type}]` : m}`);
    return lines.join('\n');
  }
  function parsePaste(text) {
    const sets = [];
    for (const block of String(text).replace(/\r/g, '').split(/\n\s*\n/)) {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (!lines.length) continue;
      let [head, item] = lines[0].split(' @ ');
      head = head.replace(/\s*\((M|F)\)\s*$/, '');
      const m = /\(([^()]+)\)\s*$/.exec(head);
      const spName = m && byName(m[1]) ? m[1] : head.trim();
      const sp = byName(spName);
      if (!sp) { sets.push({ error: `Unknown Pokémon: ${spName}` }); continue; }
      const set = defaultSet(sp);
      Object.assign(set, { item: (item || '').trim(), evs: evArr([0, 0, 0, 0, 0, 0]), ivs: blankIVs(), moves: [], nature: 'Serious' });
      let hpType = null;
      for (const l of lines.slice(1)) {
        let mm;
        if ((mm = /^Ability:\s*(.+)$/i.exec(l))) set.ability = mm[1].trim();
        else if ((mm = /^Level:\s*(\d+)/i.exec(l))) set.level = Math.max(1, Math.min(100, +mm[1]));
        else if ((mm = /^EVs:\s*(.+)$/i.exec(l)) || (mm = /^IVs:\s*(.+)$/i.exec(l))) {
          const target = /^EVs/i.test(l) ? set.evs : set.ivs;
          for (const part of mm[1].split('/')) {
            const p = /(\d+)\s*(HP|Atk|Def|SpA|SpD|Spe)/i.exec(part);
            if (p) target[Object.keys(STAT_LABEL).find((k) => STAT_LABEL[k].toLowerCase() === p[2].toLowerCase())] = +p[1];
          }
        } else if ((mm = /^(\w+) Nature/i.exec(l))) set.nature = mm[1][0].toUpperCase() + mm[1].slice(1).toLowerCase();
        else if ((mm = /^-\s*(.+)$/.exec(l))) {
          let mv = mm[1].trim();
          const hp = /^Hidden Power\s*\[?\s*(\w+)\s*\]?/i.exec(mv);
          if (hp) { hpType = hp[1][0].toUpperCase() + hp[1].slice(1).toLowerCase(); mv = 'Hidden Power'; }
          const md = moveByName(mv);
          set.moves.push(md ? md.name : mv);
        }
      }
      if (hpType && Calc.hiddenPower(set.ivs).type !== hpType && D.hpIVs[hpType]) set.ivs = Object.assign(set.ivs, D.hpIVs[hpType]);
      while (set.moves.length < 4) set.moves.push('');
      set.moves = set.moves.slice(0, 4);
      if (!Object.values(sp.abilities).includes(set.ability)) set.ability = Object.values(sp.abilities)[0] || '';
      sets.push(set);
    }
    return sets;
  }

  // ---------- legality notes (light) ----------
  function sourceText(src) {
    const [code, from] = src.split('@');
    const kind = code[1], rest = code.slice(2);
    const base = kind === 'M' ? 'TM/HM' : kind === 'T' ? 'Tutor' : kind === 'L' ? `Lv ${rest}` : kind === 'E' ? 'Egg' : kind === 'S' ? 'Event' : kind === 'V' ? 'Transfer' : code;
    return from ? `${base} (as ${byName(from) ? byName(from).name : from})` : base;
  }
  function setWarnings(set) {
    const sp = byName(set.species), ls = D.learnsets[id(set.species)] || {};
    const w = [];
    const total = STATS.reduce((s, k) => s + (+set.evs[k] || 0), 0);
    if (total > 510) w.push(`EVs total ${total} (max 510)`);
    STATS.forEach((k) => { if (set.evs[k] > 252) w.push(`${STAT_LABEL[k]} EVs over 252`); });
    const chosen = set.moves.filter(Boolean);
    for (const m of chosen) if (!ls[id(m)]) w.push(`${sp.name} can't learn ${m} in Gen 3`);
    if (new Set(chosen).size !== chosen.length) w.push('Duplicate move');
    const eggOnly = chosen.filter((m) => { const s = ls[id(m)]; return s && s.every((x) => x[1] === 'E'); });
    if (eggOnly.length > 1) w.push(`Several egg-only moves (${eggOnly.join(', ')}): check they can be bred together`);
    const eventOnly = chosen.filter((m) => { const s = ls[id(m)]; return s && s.every((x) => x[1] === 'S'); });
    if (eventOnly.length && chosen.length > eventOnly.length) w.push(`Event-only move(s) ${eventOnly.join(', ')}: the other moves must fit that event`);
    if (sp.tier === 'Uber') w.push(`${sp.name} is banned from OU (Uber)`);
    if (set.ability === 'Sand Veil' || set.ability === 'Soundproof') w.push(`${set.ability} is banned in Gen 3 OU`);
    if (set.item === 'Quick Claw') w.push('Quick Claw is banned in Gen 3 OU');
    if (chosen.includes('Swagger') || chosen.includes('Assist')) w.push('Swagger and Assist are banned in Gen 3 OU');
    if (['Double Team', 'Minimize'].some((m) => chosen.includes(m))) w.push('Evasion moves are banned');
    if (['Fissure', 'Guillotine', 'Horn Drill', 'Sheer Cold'].some((m) => chosen.includes(m))) w.push('OHKO moves are banned');
    if (['Bright Powder', 'Lax Incense'].includes(set.item)) w.push('Evasion items are banned');
    return w;
  }

  // ---------- type matchups ----------
  function defensiveTable(sp, ability) {
    const out = {};
    for (const atk of TYPES) {
      let m = sp.types.reduce((x, t) => x * D.typechart[t][atk], 1);
      if ((ability === 'Levitate' && atk === 'Ground') || (ability === 'Flash Fire' && atk === 'Fire') ||
          (ability === 'Volt Absorb' && atk === 'Electric') || (ability === 'Water Absorb' && atk === 'Water')) m = 0;
      if (ability === 'Thick Fat' && (atk === 'Fire' || atk === 'Ice')) m *= 0.5;
      if (ability === 'Wonder Guard' && m <= 1) m = 0;
      out[atk] = m;
    }
    return out;
  }

  // ---------- rendering ----------
  const app = $('#app');
  function typeBadge(t) { return `<span class="type t-${t.toLowerCase()}">${t}</span>`; }

  function render() {
    const set = state.current;
    const sp = byName(set.species);
    const st = Calc.allStats(D.natures, sp, set);
    const hp = Calc.hiddenPower(set.ivs);
    const warnings = setWarnings(set);
    const fm = fieldByName[sp.name];
    $('#title-mon').textContent = sp.name;
    app.innerHTML = `
      <section class="col col-left">
        <div class="card">
          <div class="row between"><h2>${esc(sp.name)}</h2><span class="muted">#${sp.num} · ${esc(sp.tier || '')}</span></div>
          <div>${sp.types.map(typeBadge).join(' ')}</div>
          <div class="grid2 mt">
            <label>Item <input list="items" data-k="item" value="${esc(set.item)}"></label>
            <label>Ability <select data-k="ability">${Object.values(sp.abilities).map((a) => `<option ${a === set.ability ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>
            <label>Nature <select data-k="nature">${Object.entries(D.natures).map(([n, v]) => `<option value="${n}" ${n === set.nature ? 'selected' : ''}>${n}${v.plus && v.plus !== v.minus ? ` (+${STAT_LABEL[v.plus]} −${STAT_LABEL[v.minus]})` : ''}</option>`).join('')}</select></label>
            <label>Level <input type="number" min="1" max="100" data-k="level" value="${set.level}"></label>
          </div>
          <p class="small muted">${esc((D.abilities[id(set.ability)] || {}).shortDesc || '')}</p>
        </div>
        <div class="card">
          <h3>Stats</h3>
          <table class="stats">
            <tr><th></th><th>Base</th><th>EVs</th><th>IVs</th><th>Boost</th><th>Stat</th></tr>
            ${STATS.map((s) => `<tr>
              <td>${STAT_LABEL[s]}${natureMark(set.nature, s)}</td>
              <td><div class="bar"><i style="width:${Math.min(100, sp.baseStats[s] / 1.6)}%"></i><span>${sp.baseStats[s]}</span></div></td>
              <td><input type="number" min="0" max="252" step="4" data-ev="${s}" value="${set.evs[s]}"></td>
              <td><input type="number" min="0" max="31" data-iv="${s}" value="${set.ivs[s]}"></td>
              <td>${s === 'hp' ? '' : `<select data-boost="${s}">${[-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((b) => `<option ${((set.boosts || {})[s] || 0) === b ? 'selected' : ''} value="${b}">${b > 0 ? '+' + b : b}</option>`).join('')}</select>`}</td>
              <td class="num"><b>${s === 'hp' ? st.hp : Calc.boosted(st[s], (set.boosts || {})[s] || 0)}</b></td></tr>`).join('')}
          </table>
          <div class="row between small"><span>EVs: ${STATS.reduce((a, s) => a + (+set.evs[s] || 0), 0)} / 510</span>
            <span>Hidden Power: ${typeBadge(hp.type)} ${hp.power} BP
              <select id="hp-type" title="Set IVs for a Hidden Power type"><option value="">set type…</option>${Calc.HP_TYPES.map((t) => `<option>${t}</option>`).join('')}</select></span></div>
          <div class="grid2 mt">
            <label>Status <select data-k="status">${[['', 'Healthy'], ['par', 'Paralyzed'], ['brn', 'Burned'], ['psn', 'Poisoned'], ['tox', 'Badly poisoned'], ['slp', 'Asleep'], ['frz', 'Frozen']].map(([v, t]) => `<option value="${v}" ${set.status === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label>Current HP % <input type="number" min="1" max="100" data-k="hpPct" value="${set.hpPct == null ? 100 : set.hpPct}"></label>
          </div>
        </div>
        <div class="card">
          <h3>Moves</h3>
          ${[0, 1, 2, 3].map((i) => moveRow(set, i, hp)).join('')}
          ${warnings.length ? `<ul class="warn">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : '<p class="small ok">No problems found (light check: EVs, learnset, bans).</p>'}
        </div>
        <div class="card">
          <h3>Type matchups</h3>
          ${matchupHtml(defensiveTable(sp, set.ability))}
        </div>
        ${fm ? `<div class="card">
          <h3>What opponents expect</h3>
          <p class="small">${esc(sp.name)} is on ${fm.usage.toFixed(1)}% of high-ladder teams. Most-used pieces:</p>
          <pre class="paste small">${esc(exportSet(fieldSet(fm)))}</pre>
          ${fm.note ? `<p class="small muted">${esc(fm.note)}</p>` : ''}
          ${F.teammates[sp.name] ? `<p class="small">Usual teammates: ${F.teammates[sp.name].map(([n, p]) => `${esc(n)} ${p}%`).join(', ')}</p>` : ''}
          ${F.counters[sp.name] ? `<p class="small">Listed checks: ${F.counters[sp.name].join(', ')}</p>` : ''}
          <button data-act="load-standard">Load this set</button>
        </div>` : ''}
        <div class="card">
          <h3>My notes on ${esc(sp.name)}</h3>
          <textarea id="notes" rows="5" placeholder="How games with ${esc(sp.name)} actually go…">${esc(state.notes[sp.name] || '')}</textarea>
        </div>
      </section>
      <section class="col col-right">
        <div class="card">
          <div class="row between"><h3>Against the field</h3>${optionsHtml()}</div>
          <div class="tabs"><button class="tab ${view.tab === 'out' ? 'on' : ''}" data-tab="out">My moves → field</button><button class="tab ${view.tab === 'in' ? 'on' : ''}" data-tab="in">Field → me</button><button class="tab ${view.tab === 'speed' ? 'on' : ''}" data-tab="speed">Speed tiers</button><button class="tab ${view.tab === 'learn' ? 'on' : ''}" data-tab="learn">Learnset</button></div>
          <div id="tabbody">${view.tab === 'out' ? outgoingHtml(set) : view.tab === 'in' ? incomingHtml(set) : view.tab === 'speed' ? speedHtml(set) : learnsetHtml(set)}</div>
        </div>
      </section>`;
    bind();
    autosave();
  }
  const view = { tab: 'out', learnSort: 'bp' };
  function natureMark(n, s) { const v = D.natures[n]; if (!v || v.plus === v.minus) return ''; return v.plus === s ? '<span class="plus">+</span>' : v.minus === s ? '<span class="minus">−</span>' : ''; }

  function moveRow(set, i, hp) {
    const m = set.moves[i];
    const md = m && moveByName(m);
    const type = md ? (md.name === 'Hidden Power' ? hp.type : md.type) : '';
    const cat = md ? (md.category === 'Status' ? 'Status' : ['Normal', 'Fighting', 'Poison', 'Ground', 'Flying', 'Bug', 'Rock', 'Ghost', 'Steel'].includes(type) ? 'Physical' : 'Special') : '';
    const bp = md ? (md.name === 'Hidden Power' ? hp.power : md.basePower) : '';
    return `<div class="move">
      <input list="learn" data-move="${i}" value="${esc(m || '')}" placeholder="Move ${i + 1}">
      <span class="small">${type ? typeBadge(type) : ''} ${cat ? `<span class="cat">${cat}</span>` : ''} ${bp ? bp + ' BP' : ''} ${md && md.accuracy !== true && md ? md.accuracy + '%' : ''}</span>
      ${md ? `<div class="small muted">${esc(md.shortDesc || '')}</div>` : ''}</div>`;
  }
  function matchupHtml(tbl) {
    const groups = [[4, '4×'], [2, '2×'], [0.5, '½'], [0.25, '¼'], [0, 'Immune']];
    return groups.map(([v, label]) => {
      const ts = TYPES.filter((t) => tbl[t] === v);
      return ts.length ? `<div class="mrow"><span class="mlabel">${label}</span>${ts.map(typeBadge).join(' ')}</div>` : '';
    }).join('');
  }
  function optionsHtml() {
    const o = state.options;
    return `<div class="opts small">
      <label>Weather <select data-opt="weather">${['', 'Sand', 'Rain', 'Sun', 'Hail'].map((w) => `<option value="${w}" ${o.weather === w ? 'selected' : ''}>${w || 'None'}</option>`).join('')}</select></label>
      <label title="Spikes layers on the defending Pokémon's side (counted in KO chances)">Spikes <select data-opt="spikes">${[0, 1, 2, 3].map((n) => `<option value="${n}" ${+o.spikes === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label><input type="checkbox" data-opt="reflect" ${o.reflect ? 'checked' : ''}> Reflect</label>
      <label><input type="checkbox" data-opt="lightScreen" ${o.lightScreen ? 'checked' : ''}> Light Screen</label>
      <label><input type="checkbox" data-opt="crit" ${o.crit ? 'checked' : ''}> Crit</label>
      <label title="Pursuit hits twice as hard on a Pokémon that is switching out"><input type="checkbox" data-opt="switching" ${o.switching ? 'checked' : ''}> Target switching</label>
      <label title="Intimidate has gone off: an Intimidate user lowers the other side's Attack"><input type="checkbox" data-opt="intimidate" ${o.intimidate ? 'checked' : ''}> Intimidate</label>
    </div>`;
  }
  function heat(maxPct) { return maxPct >= 100 ? 'h4' : maxPct >= 50 ? 'h3' : maxPct >= 33.4 ? 'h2' : maxPct >= 20 ? 'h1' : ''; }

  // ---------- damage: Smogon's damage calculator (@smogon/calc), bundled into this file ----------
  const SC = window.SmogonCalc;
  const GEN = SC.Generations.get(3);
  function scMon(set) {
    const st = Calc.allStats(D.natures, byName(set.species), set);
    const curHP = set.hpPct == null || set.hpPct >= 100 ? undefined : Math.max(1, Math.floor((st.hp * set.hpPct) / 100));
    const boosts = {}; for (const [k, v] of Object.entries(set.boosts || {})) if (v) boosts[k] = v;
    return new SC.Pokemon(GEN, byName(set.species).name, {
      level: set.level, item: set.item || undefined, ability: set.ability || undefined, nature: set.nature,
      evs: Object.assign({}, set.evs), ivs: Object.assign({}, set.ivs), boosts, status: set.status || '',
      curHP, abilityOn: !!state.options.intimidate,
    });
  }
  function scMove(set, name) {
    if (!name) return null;
    const md = moveByName(name);
    if (!md) return null;
    if (md.name === 'Hidden Power') {
      const hp = Calc.hiddenPower(set.ivs);
      return new SC.Move(GEN, `Hidden Power ${hp.type}`, { isCrit: !!state.options.crit, overrides: { bp: hp.power } });
    }
    return new SC.Move(GEN, md.name, { isCrit: !!state.options.crit });
  }
  function scField() {
    const o = state.options;
    return new SC.Field({
      gameType: 'Singles', weather: o.weather || undefined,
      defenderSide: { isReflect: !!o.reflect, isLightScreen: !!o.lightScreen, isSwitching: o.switching ? 'out' : undefined, spikes: +o.spikes || 0 },
      attackerSide: {},
    });
  }
  function damage(attSet, defSet, moveName) {
    const move = scMove(attSet, moveName);
    if (!move) return null;
    try { return SC.calculate(GEN, scMon(attSet), scMon(defSet), move, scField()); }
    catch (e) { return { error: e.message }; }
  }
  function cell(r) {
    if (!r) return '<td></td>';
    if (r.error) return `<td class="na" title="${esc(r.error)}">?</td>`;
    if (r.move.category === 'Status') return '<td class="na">—</td>';
    const [lo, hi] = r.range();
    const max = r.defender.maxHP();
    if (!hi) return `<td class="na" title="${esc(r.rawDesc && r.rawDesc.defenderAbility ? 'immune (' + r.rawDesc.defenderAbility + ')' : 'no effect')}">immune</td>`;
    let ko = '', full = '';
    try { ko = r.kochance().text || ''; } catch (e) { ko = ''; }
    try { full = r.fullDesc(); } catch (e) { full = `${lo}–${hi} of ${max} HP`; }
    const short = ko.replace(/ chance to /, ' ').replace(/ after (.*)$/, (m, x) => ' · ' + x.replace(/ recovery| damage/g, '').replace(/Leftovers/g, 'Lefties').replace(/sandstorm/g, 'sand'));
    return `<td class="${heat((100 * hi) / max)}" title="${esc(full)}">${pctTrunc((100 * lo) / max)}–${pctTrunc((100 * hi) / max)}%<br><span class="ko">${esc(short)}</span></td>`;
  }
  function fieldOrder() { return F.mons.slice().sort((a, b) => b.usage - a.usage); }
  function outgoingHtml(set) {
    if (!set.moves.some((m) => m && moveByName(m))) return '<p class="muted">Pick some moves to see their damage.</p>';
    const rows = fieldOrder().map((fm) => {
      const def = fieldSet(fm);
      return `<tr><th>${esc(fm.name)} <span class="muted small">${fm.usage.toFixed(1)}%</span><div class="small muted">${esc(fm.nature)} ${fm.evs.join('/')}</div></th>
        ${set.moves.map((m) => cell(damage(set, def, m))).join('')}</tr>`;
    }).join('');
    return `<p class="small muted">Against each top-30 Pokémon's standard set, from full HP. KO chances include Leftovers, the chosen weather and Spikes on switch-in, as Smogon's calculator counts them. Hover a cell for the full calc.</p>
      <div class="scroll"><table class="dmg"><tr><th>Field (usage)</th>${set.moves.map((m) => `<th>${esc(m || '—')}</th>`).join('')}</tr>${rows}</table></div>`;
  }
  function incomingHtml(set) {
    const rows = fieldOrder().map((fm) => {
      const att = fieldSet(fm);
      const cells = fm.moves.map((mn) => ({ mn, r: damage(att, set, mn.replace(/^Hidden Power .*/, 'Hidden Power')) }));
      return `<tr><th>${esc(fm.name)} <span class="muted small">${fm.usage.toFixed(1)}%</span></th>${cells.map(({ mn, r }) => `<td class="mvname small">${esc(mn.replace('Hidden Power', 'HP'))}</td>${cell(r)}`).join('')}</tr>`;
    }).join('');
    return `<p class="small muted">Each field Pokémon's standard moves against your set (your EVs, nature, boosts, status and current HP).</p>
      <div class="scroll"><table class="dmg in">${rows}</table></div>`;
  }
  function speedHtml(set) {
    const o = state.options;
    const meSpe = Calc.speed(D.natures, byName(set.species), set, { weather: o.weather });
    const entries = fieldOrder().map((fm) => {
      const s = fieldSet(fm);
      const sp = byName(fm.name);
      return { name: fm.name, usage: fm.usage, spe: Calc.speed(D.natures, sp, s, { weather: o.weather }), label: `${fm.nature} ${fm.evs[5]} Spe` };
    });
    // common speed boosters at +1
    const boosters = { Tyranitar: 1, Salamence: 1, Gyarados: 1, Metagross: 2 };
    for (const [n, st] of Object.entries(boosters)) {
      const fm = fieldByName[n]; const s = fieldSet(fm); s.boosts = { spe: st };
      entries.push({ name: n, usage: fm.usage, spe: Calc.speed(D.natures, byName(n), s, { weather: o.weather }), label: `${st === 2 ? '+2 (Agility)' : '+1 (Dragon Dance)'}`, boosted: true });
    }
    entries.push({ name: `${set.species} (you)`, spe: meSpe, me: true, label: `${set.nature} ${set.evs.spe} Spe${(set.boosts || {}).spe ? `, ${set.boosts.spe > 0 ? '+' : ''}${set.boosts.spe}` : ''}${set.status === 'par' ? ', paralyzed' : ''}` });
    entries.sort((a, b) => b.spe - a.spe);
    const plain = entries.filter((e) => !e.me && !e.boosted);
    const faster = plain.filter((e) => e.spe < meSpe), ties = plain.filter((e) => e.spe === meSpe);
    const wFaster = faster.reduce((s, e) => s + e.usage, 0);
    return `<p>Your speed: <b>${meSpe}</b>. You outspeed <b>${faster.length}</b> of the top 30 standard sets (${((100 * wFaster) / totalUsage).toFixed(0)}% by usage)${ties.length ? `, and tie with ${ties.map((e) => esc(e.name)).join(', ')}` : ''}.</p>
      <div class="scroll"><table class="speed">${entries.map((e) => `<tr class="${e.me ? 'me' : e.boosted ? 'boost' : ''}"><td class="num">${e.spe}</td><td>${esc(e.name)}</td><td class="small muted">${esc(e.label)}</td></tr>`).join('')}</table></div>
      <p class="small muted">Field speeds use each Pokémon's most-used spread; real opponents vary.</p>`;
  }
  function learnsetHtml(set) {
    const ls = D.learnsets[id(set.species)] || {};
    const hp = Calc.hiddenPower(set.ivs);
    const fm = fieldByName[set.species];
    const std = new Set(fm ? fm.moves.map((m) => id(m.replace(/^Hidden Power.*/, 'Hidden Power'))) : []);
    let rows = Object.entries(ls).map(([mid, srcs]) => ({ md: D.moves[mid], srcs })).filter((r) => r.md);
    const key = view.learnSort;
    rows.sort((a, b) => key === 'name' ? a.md.name.localeCompare(b.md.name) : key === 'type' ? a.md.type.localeCompare(b.md.type) || b.md.basePower - a.md.basePower : (b.md.basePower || 0) - (a.md.basePower || 0) || a.md.name.localeCompare(b.md.name));
    return `<p class="small muted">${rows.length} moves. ★ = in the standard set opponents expect. Sort: <a href="#" data-sort="bp">power</a> · <a href="#" data-sort="type">type</a> · <a href="#" data-sort="name">name</a>. Click a move to put it in the first empty slot.</p>
      <div class="scroll"><table class="learn">${rows.map(({ md, srcs }) => {
        const type = md.name === 'Hidden Power' ? hp.type : md.type;
        const cat = md.category === 'Status' ? 'Status' : ['Normal', 'Fighting', 'Poison', 'Ground', 'Flying', 'Bug', 'Rock', 'Ghost', 'Steel'].includes(type) ? 'Phys' : 'Spec';
        return `<tr data-addmove="${esc(md.name)}"><td>${std.has(id(md.name)) ? '★' : ''}</td><td>${esc(md.name)}</td><td>${typeBadge(type)}</td><td class="small">${cat}</td><td class="num">${md.name === 'Hidden Power' ? hp.power : md.basePower || '—'}</td><td class="num small">${md.accuracy === true ? '—' : md.accuracy}</td><td class="small muted">${esc([...new Set(srcs.map(sourceText))].join(', '))}</td><td class="small muted">${esc(md.shortDesc || '')}</td></tr>`;
      }).join('')}</table></div>`;
  }

  // ---------- events ----------
  function bind() {
    const set = state.current;
    app.querySelectorAll('[data-k]').forEach((el) => el.addEventListener('change', () => {
      const k = el.dataset.k; let v = el.value;
      if (k === 'level' || k === 'hpPct') v = Math.max(1, Math.min(100, +v || 100));
      set[k] = v; render();
    }));
    app.querySelectorAll('[data-ev]').forEach((el) => el.addEventListener('change', () => { set.evs[el.dataset.ev] = Math.max(0, Math.min(252, +el.value || 0)); render(); }));
    app.querySelectorAll('[data-iv]').forEach((el) => el.addEventListener('change', () => { set.ivs[el.dataset.iv] = Math.max(0, Math.min(31, +el.value || 0)); render(); }));
    app.querySelectorAll('[data-boost]').forEach((el) => el.addEventListener('change', () => { set.boosts = Object.assign({}, set.boosts, { [el.dataset.boost]: +el.value }); render(); }));
    app.querySelectorAll('[data-move]').forEach((el) => el.addEventListener('change', () => {
      const md = moveByName(el.value);
      set.moves[+el.dataset.move] = el.value.trim() === '' ? '' : (md ? md.name : el.value.trim());
      render();
    }));
    app.querySelectorAll('[data-opt]').forEach((el) => el.addEventListener('change', () => {
      state.options[el.dataset.opt] = el.type === 'checkbox' ? el.checked : el.value; render();
    }));
    app.querySelectorAll('[data-tab]').forEach((el) => el.addEventListener('click', () => { view.tab = el.dataset.tab; render(); }));
    app.querySelectorAll('[data-sort]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); view.learnSort = el.dataset.sort; render(); }));
    app.querySelectorAll('[data-addmove]').forEach((el) => el.addEventListener('click', () => {
      const i = set.moves.findIndex((m) => !m);
      if (i === -1) { flash('All four move slots are full. Clear one first.'); return; }
      set.moves[i] = el.dataset.addmove; render();
    }));
    const hpSel = $('#hp-type');
    if (hpSel) hpSel.addEventListener('change', () => { if (hpSel.value) { set.ivs = ivsForHP(hpSel.value); render(); } });
    const notes = $('#notes');
    if (notes) notes.addEventListener('input', () => { state.notes[set.species] = notes.value; autosave(); });
    const ls = app.querySelector('[data-act="load-standard"]');
    if (ls) ls.addEventListener('click', () => { state.current = fieldSet(fieldByName[set.species]); render(); });
    // move suggestions = this Pokémon's learnset
    const dl = $('#learn');
    dl.innerHTML = Object.keys(D.learnsets[id(set.species)] || {}).map((m) => D.moves[m]).filter(Boolean).map((m) => `<option value="${esc(m.name)}">`).join('');
  }
  function flash(msg) { const f = $('#flash'); f.textContent = msg; f.classList.add('show'); setTimeout(() => f.classList.remove('show'), 2600); }

  // ---------- top bar ----------
  function renderLibrary() {
    const el = $('#library');
    el.innerHTML = state.library.length ? state.library.map((s, i) => `<li><a href="#" data-open="${i}">${esc(s.label || s.species)}</a> <button class="x" data-del="${i}" title="Delete">×</button></li>`).join('') : '<li class="muted small">No saved sets yet.</li>';
    el.querySelectorAll('[data-open]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); state.current = JSON.parse(JSON.stringify(state.library[+a.dataset.open].set)); render(); }));
    // two clicks to delete (confirm() is blocked when the page is hosted as an artifact)
    el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.armed) { state.library.splice(+b.dataset.del, 1); renderLibrary(); autosave(); } else { b.dataset.armed = '1'; b.textContent = 'Delete?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = '×'; } }, 3000); } }));
  }
  function setupTopbar() {
    $('#pick').innerHTML = speciesList.map((s) => `<option value="${esc(s.name)}">`).join('');
    $('#items').innerHTML = itemNames.map((n) => `<option value="${esc(n)}">`).join('');
    const picker = $('#picker');
    picker.addEventListener('change', () => {
      const sp = byName(picker.value);
      if (!sp) { flash(`No Gen 3 Pokémon called "${picker.value}"`); return; }
      state.current = defaultSet(sp); picker.value = ''; render();
    });
    $('#btn-save-set').addEventListener('click', () => {
      // no prompt() (blocked when hosted): the set is named by its species and moves
      const label = `${state.current.species} – ${state.current.moves.filter(Boolean).join(' / ')}`;
      state.library.push({ label, set: JSON.parse(JSON.stringify(state.current)), saved: new Date().toISOString() });
      renderLibrary(); autosave(); flash('Set saved to your library (remember to download the save file).');
    });
    $('#btn-export').addEventListener('click', () => {
      const text = exportSet(state.current);
      $('#io-text').value = text; $('#io').showModal();
      try { navigator.clipboard.writeText(text).then(() => flash("Copied to the clipboard"), () => {}); } catch (e) { /* ignore */ }
    });
    $('#btn-import').addEventListener('click', () => { $('#io-text').value = ''; $('#io').showModal(); });
    $('#io-load').addEventListener('click', (e) => {
      e.preventDefault();
      // a save file pasted in (downloads are blocked when hosted, so the save can travel as copied text)
      const raw = $('#io-text').value.trim();
      if (raw.startsWith('{')) { try { const data = JSON.parse(raw); if (data.app === 'adv-workbench') { loadSave(data); $('#io').close(); return; } } catch (err) { flash(`Couldn't read that save: ${err.message}`); return; } }
      const sets = parsePaste($('#io-text').value);
      const good = sets.filter((s) => !s.error);
      sets.filter((s) => s.error).forEach((s) => flash(s.error));
      if (!good.length) return;
      if (good.length > 1) {
        for (const s of good) state.library.push({ label: `${s.species} (imported)`, set: s, saved: new Date().toISOString() });
        renderLibrary(); flash(`${good.length} sets added to your library`);
      }
      state.current = good[0]; $('#io').close(); render();
    });
    $('#io-close').addEventListener('click', (e) => { e.preventDefault(); $('#io').close(); });
    $('#btn-download').addEventListener('click', () => {
      const data = { app: 'adv-workbench', saveVersion: SAVE_VERSION, appVersion: APP_VERSION, savedAt: new Date().toISOString(), library: state.library, notes: state.notes, current: state.current, options: state.options, workshop: window.Workshop ? window.Workshop.save() : undefined };
      const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `adv-workbench-save-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      // where the download is blocked (the hosted page), show the save as text to copy; paste it back with Import
      const text = JSON.stringify(data); $('#io-text').value = text; $('#io').showModal();
      try { navigator.clipboard.writeText(text).then(() => flash('Save copied: keep it in a note, and paste it into Import to restore'), () => {}); } catch (e) { /* ignore */ }
    });
    $('#btn-upload').addEventListener('click', () => $('#file').click());
    $('#file').addEventListener('change', async () => {
      const f = $('#file').files[0]; if (!f) return;
      try { loadSave(JSON.parse(await f.text())); } catch (e) { flash(`Couldn't load that file: ${e.message}`); }
      $('#file').value = '';
    });
  }

  function loadSave(data) {
    if (data.app !== 'adv-workbench') throw new Error('not a workbench save file');
    state.library = data.library || []; state.notes = data.notes || {};
    if (data.current && byName(data.current.species)) state.current = data.current;
    if (data.options) state.options = Object.assign(state.options, data.options);
    if (data.workshop && window.Workshop) window.Workshop.load(data.workshop);
    renderLibrary(); render(); autosave(); flash(`Loaded ${state.library.length} saved sets`);
  }
  autoload();
  if (!state.current || !byName(state.current.species)) state.current = defaultSet(byName('Metagross'));
  setupTopbar(); renderLibrary(); render();
  window.Workbench = { exportSet, parsePaste, state: () => state,
    open: (set) => { state.current = set; render(); window.scrollTo(0, 0); },
    addToLibrary: (label, set) => { state.library.push({ label, set, saved: new Date().toISOString() }); renderLibrary(); autosave(); flash('Saved to My sets (remember to download the save file).'); } };
})();
