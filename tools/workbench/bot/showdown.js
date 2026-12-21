// Playing real Showdown battles with the workbench's player (src/player_reads.js on top of src/player.js).
// The player decides from a simulator state (src/sim.js); this file keeps one up to date from the Showdown battle protocol:
//   your side   exact, from the server's requests (HP, status, items) and the battle log (boosts, Substitute, locks);
//   their side  what has been revealed: each Pokémon gets the Smogon OU set that best fits its revealed moves, item and
//               ability (revealed moves swapped in), and its HP from the percentage the server shows. Pokémon not yet
//               seen aren't in the state (Gen 3 has no team preview).
// Exports: parseExport (Showdown export text → sets), packTeam (sets → packed team for /utm), makeContext (loads the calc,
// data, simulator and players once), Battle (one battle: feed it the room's messages; it calls send(choice) when it decides),
// analyzeLog (2026-12-09: a finished game's log, e.g. a Showdown replay, reviewed turn by turn: both sides' sets guessed from
// what they reveal, what the engine would have done next to what you did, its read of the opponent, damage vs the calc).
// Runs in Node and in the workbench page (page/games_build.js bundles it).
'use strict';
const fs = require('fs'), path = require('path');
const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const SL = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };

// ---- teams ----
function parseExport(text, D) {
  const sets = [];
  for (const block of String(text).replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    let [head, item] = lines[0].split(' @ ');
    head = head.replace(/ \([MF]\)$/, '');
    const m = head.match(/^(.*) \((.*)\)$/); // Nickname (Species)
    const set = { name: m ? m[1] : head, species: m ? m[2] : head, item: (item || '').trim(), ability: '', nature: 'Serious', level: 100,
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, moves: [], boosts: {}, status: '' };
    let hpType = null, ivsGiven = false;
    for (const l of lines.slice(1)) {
      if (l.startsWith('Ability:')) set.ability = l.slice(8).trim();
      else if (l.startsWith('Level:')) set.level = +l.slice(6).trim();
      else if (/ Nature$/.test(l)) set.nature = l.replace(/ Nature$/, '').trim();
      else if (l.startsWith('EVs:') || l.startsWith('IVs:')) {
        const o = l.startsWith('EVs:') ? set.evs : set.ivs; if (l.startsWith('IVs:')) ivsGiven = true;
        for (const part of l.slice(4).split('/')) { const [n, s] = part.trim().split(/\s+/); const k = Object.keys(SL).find((x) => SL[x] === s); if (k) o[k] = +n; }
      } else if (l.startsWith('- ')) {
        let mv = l.slice(2).trim(); const hp = mv.match(/^Hidden Power \[?([A-Za-z]+)\]?$/);
        if (hp) { hpType = hp[1][0].toUpperCase() + hp[1].slice(1).toLowerCase(); mv = 'Hidden Power'; }
        set.moves.push(mv);
      }
    }
    // Hidden Power's type comes from the IVs in Gen 3: if the export names a type but gives no IVs, use the standard spread
    if (hpType && !ivsGiven && D && D.hpIVs && D.hpIVs[hpType]) Object.assign(set.ivs, D.hpIVs[hpType]);
    set.hpType = hpType;
    sets.push(set);
  }
  return sets;
}
// Showdown's packed format: NICK|SPECIES|ITEM|ABILITY|MOVES|NATURE|EVS|GENDER|IVS|SHINY|LEVEL|HAPPINESS, one per Pokémon, joined by ]
function packTeam(sets) {
  return sets.map((s) => {
    const ev = STATS.map((k) => (s.evs[k] ? String(s.evs[k]) : '')).join(',');
    const iv = STATS.map((k) => (s.ivs[k] == null || s.ivs[k] === 31 ? '' : String(s.ivs[k]))).join(',');
    const moves = s.moves.map((m) => (m === 'Hidden Power' && s.hpType ? 'hiddenpower' + id(s.hpType) : id(m))).join(',');
    return [s.name || s.species, s.name && s.name !== s.species ? s.species : '', id(s.item), id(s.ability), moves, s.nature, ev.replace(/^,+$/, ''), '', iv.replace(/^,+$/, ''), '', s.level !== 100 ? String(s.level) : '', ''].join('|');
  }).join(']');
}

// ---- the workbench, loaded once ----
function makeContext(root = path.join(__dirname, '..'), opts = {}) {
  global.window = global.window || {};
  if (!window.SmogonCalc) new Function('window', fs.readFileSync(path.join(root, 'vendor/smogon-calc.bundle.js'), 'utf8'))(window);
  const D = require(path.join(root, 'data/gen3-data.json')), CALCSETS = require(path.join(root, 'data/calc-sets-gen3.json'));
  const V = require(path.join(root, 'src/vapi.js')).create({ SC: window.SmogonCalc, D, Calc: require(path.join(root, 'src/calc.js')), FIELD: require(path.join(root, 'src/field.js')), CALCSETS });
  const sim = require(path.join(root, 'src/sim.js')).makeSim(V, D);
  // the player's settings for real opponents (bot/ladder-1.md): the v4 fixes, switches predicted less often, a wider spread
  // over their options, more of them kept. opts.legacy: the settings the first ladder games were played with.
  // setupFirst / setupHP (2026-12-19, bot/setup-check.md): real players set up ~3× as often as predicted, most on a Pokémon's
  // first turn out and at high HP; fitted by log-likelihood on 1,228 recorded choices (−2.069 → −2.044, top-1 37.9% → 39.3%;
  // predicted share of setup on setup turns 11.7% → 19.0%, real 23.0%)
  const tuned = opts.legacy ? { v4: false } : { v4: true, switchPen: -1, repeat: 1, temp: 60, eps: 0.1, window: 40, replies: 10, mix: 0.5, extraWeight: 0.5, setupFirst: 1, setupHP: 0.5 };
  const po = Object.assign({ D, lead: 'smart', leadField: require(path.join(root, 'src/leads.js')).leadField(V, CALCSETS), predict: true, stayCost: true, spinIn: true, noise: opts.noise == null ? 2 : opts.noise }, tuned, opts.playerOpts || {});
  const base = require(path.join(root, 'src/player.js')).makePlayer(V, sim, po);
  // look-ahead (2026-12-09, src/player_look.js): the reads player's shortlist played out one more turn in the simulator;
  // on unless opts.legacy or opts.look === false (bot/ladder.js --no-look)
  const reads = require(path.join(root, 'src/player_reads.js')).makeReadsPlayer(V, sim, po);
  const useLook = !opts.legacy && opts.look !== false && opts.player !== 'base';
  const player = opts.player === 'base' ? base : useLook ? require(path.join(root, 'src/player_look.js')).makeLookPlayer(V, sim, Object.assign({ reads, depth: 1, rollouts: 3 }, po, opts.lookOpts || {})) : reads;
  // set priors (bot/make_prior.js): how often each Pokémon runs each Smogon set and each move, from tournaments and the ladder
  const pf = path.join(root, 'data/set-prior-gen3.json');
  const PRIOR = !opts.legacy && fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')) : {};
  return { V, D, sim, CALCSETS, base, player, reads, look: useLook, root, PRIOR, legacy: !!opts.legacy, extraMin: opts.legacy ? 1 : opts.extraMin };
}

// the battle-ready set for one of your own (the simulator's set shape)
const simSet = (s) => Object.assign({ species: s.species, item: s.item, ability: s.ability, nature: s.nature, level: s.level, evs: Object.assign({}, s.evs), ivs: Object.assign({}, s.ivs), moves: s.moves.slice(), boosts: {}, status: '' },
  s.winCon ? { winCon: true } : {}, s.jobs ? { jobs: s.jobs.slice() } : {});

// a team file (Showdown export) with its plan beside it (same name, .plan.json: { winCon, jobs: { ours: [their species] } }),
// lead first
function loadTeam(ctx, file) {
  const sets = parseExport(fs.readFileSync(file, 'utf8'), ctx.D);
  const pf = file.replace(/\.txt$/, '') + '.plan.json';
  if (fs.existsSync(pf)) {
    const plan = JSON.parse(fs.readFileSync(pf, 'utf8'));
    for (const s of sets) { if (plan.winCon && id(plan.winCon) === id(s.species)) s.winCon = true; const j = plan.jobs && plan.jobs[s.species]; if (j) s.jobs = j.slice(); }
  }
  return orderLead(ctx, sets);
}

// put the lead the player picks first (Gen 3 leads with the first Pokémon in the team)
function orderLead(ctx, sets) {
  const team = sets.map((s) => mon(ctx, simSet(s)));
  const k = ctx.base.lead({ S: [{ team }], rnd: Math.random }, 0);
  return [sets[k], ...sets.filter((_, i) => i !== k)];
}

function mon(ctx, set) {
  const mx = ctx.sim.maxHP(set);
  return { set, max: mx, hp: mx, status: null, toxN: 0, slp: 0, boosts: {}, lock: null, taunt: 0, seeded: false, sub: 0,
    protectN: 0, trapped: false, fainted: false, berryUsed: false, lastDmgTaken: 0, perish: 0, dbond: false, encore: null, lastMove: null, lastHit: null };
}

// ---- one battle ----
class Battle {
  // mySets: your team as parsed sets (in the order sent); send(text): sends "/choose ..." for this battle; log(line): optional
  constructor(ctx, mySets, send, log) {
    this.ctx = ctx; this.send = send; this.log = log || (() => {});
    this.me = null; this.foeId = null; this.req = null; this.pending = false; this.turn = 0; this.over = false; this.winner = null;
    // mySets null: analysis of a recorded game (analyzeLog): your side is guessed from what it reveals, like theirs
    this.guessBoth = !mySets;
    this.sides = [{ team: (mySets || []).map((s) => mon(ctx, simSet(s))), active: mySets ? 0 : -1, spikes: 0, wish: null, sleepCaused: false },
      { team: [], active: -1, spikes: 0, wish: null, sleepCaused: false }];
    this.seen = [{}, {}]; // nickname → team index
    this.opp = []; // their revealed info per team index: { species, moves:Set, item, ability }
    this.mine = []; // the same for your side, in analysis (guessBoth)
    this.wx = { sand: false, rain: 0, sun: 0 };
    this.noSwitch = false; this.timer = null; this.decisions = [];
    this.rec = () => {}; // data sink: rec(obj) for each record (see the data section below)
    this.cur = null; // the turn being recorded: our decision, the prediction of theirs, then what they actually did
    this.hit = null; // the last move used, to pair it with the damage it does
  }
  sideOf(tag) { return tag.slice(0, 2) === this.me ? 0 : 1; }
  // "p2a: Nick" → { i, p }
  who(ident) {
    if (!ident || !this.me) return null;
    const i = this.sideOf(ident), nick = ident.replace(/^p\d[a-z]?: */, '');
    const k = this.seen[i][nick]; if (k == null) return null;
    return { i, k, p: this.sides[i].team[k] };
  }
  // ---- their sets: the OU set that fits what they've shown ----
  info(i) { return i === 1 ? this.opp : this.mine; }
  guess(info, own) {
    const { V, D, CALCSETS } = this.ctx, sp = info.species;
    const norm = (m) => (/^hiddenpower/.test(id(m)) ? 'Hidden Power' : m);
    const seen = [...info.moves].map(norm);
    const all = Object.entries((CALCSETS.sets || {})[sp] || {});
    const cands = all.filter(([n]) => n.startsWith('OU ')).length ? all.filter(([n]) => n.startsWith('OU ')) : all;
    let set;
    if (cands.length) {
      let best = cands[0], k = -1;
      const pr = (this.ctx.PRIOR || {})[sp];
      for (const c of cands) {
        // revealed moves first, then item and ability, then how often it runs that set (tournaments and the ladder)
        const s = c[1].moves.filter((m) => seen.includes(norm(m))).length * 10 + (info.item && id(c[1].item) === id(info.item) ? 3 : 0) + (info.ability && id(c[1].ability) === id(info.ability) ? 2 : 0)
          + (pr && pr.n ? 4 * ((pr.sets[c[0].slice(3)] || 0) / pr.n) : 0);
        if (s > k) { k = s; best = c; }
      }
      set = V.fromCalc(sp, best[1]); set.setName = best[0];
      const missing = seen.filter((m) => !set.moves.map(norm).includes(m));
      if (missing.length) { const moves = set.moves.slice(); for (const m of missing) for (let j = moves.length - 1; j >= 0; j--) if (!seen.includes(norm(moves[j]))) { moves[j] = m; break; } set.moves = moves; }
    } else {
      // no Smogon set: a plain one from its stats, with the moves it showed and its best STAB attacks
      const spc = D.species[id(sp)] || { types: ['Normal'], baseStats: { atk: 80, spa: 80 }, abilities: {} }, phys = spc.baseStats.atk >= spc.baseStats.spa;
      const learn = Object.keys(D.learnsets[id(sp)] || {}).map((k) => D.moves[k]).filter((m) => m && m.category !== 'Status' && spc.types.includes(m.type) && m.basePower >= 60 && m.basePower <= 120).sort((a, b) => b.basePower - a.basePower);
      const moves = seen.slice(0, 4); for (const m of learn) { if (moves.length >= 4) break; if (!moves.includes(m.name)) moves.push(m.name); }
      set = { species: sp, item: 'Leftovers', ability: Object.values(spc.abilities || {})[0] || '', nature: phys ? 'Adamant' : 'Modest', level: 100,
        evs: { hp: 252, atk: phys ? 252 : 0, def: 0, spa: phys ? 0 : 252, spd: 4, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, moves: moves.length ? moves : ['Tackle'], boosts: {}, status: '', setName: 'guess' };
    }
    if (info.item !== undefined && info.item !== null) set.item = info.item;
    // a Choice Band holder can't use a Protect or a Substitute: the guessed Band goes once it shows a non-attacking move
    else if (set.item === 'Choice Band' && seen.some((m) => (D.moves[id(m)] || {}).category === 'Status')) set.item = 'Leftovers';
    if (info.ability) set.ability = info.ability;
    if (own) return set; // your own side (analysis): only what it showed, no surprise moves
    // moves that turn a game when they come as a surprise (Explosion, Destiny Bond, Counter, Perish Song...): until all four
    // of its moves are known, one that 15% or more of this Pokémon have shown is kept in view as a possible extra move
    const pr = (this.ctx.PRIOR || {})[sp];
    if (pr && pr.n >= 3 && seen.length < 4) for (const mv of THREATS) {
      if (set.moves.includes(mv) || (pr.moves[mv] || 0) / pr.n < 0.15 || !(D.learnsets[id(sp)] || {})[id(mv)]) continue;
      set.moves = set.moves.concat(mv);
    }
    // other moves it may have (opts.extraMin of this Pokémon or more show them), until all four are known: the prediction
    // of its choice considers them, weighed by that share (src/player.js set.extra); 28% of real opponents' choices were
    // moves the guessed set didn't have (bot/ladder-1.md)
    const XMIN = this.ctx.extraMin == null ? 0.1 : this.ctx.extraMin;
    if (pr && pr.n >= 3 && seen.length < 4 && XMIN < 1) {
      const ex = Object.entries(pr.moves).map(([m, c]) => [m, c / pr.n]).filter(([m, sh]) => sh >= XMIN && !set.moves.map(norm).includes(m) && (D.learnsets[id(sp)] || {})[id(m)])
        .sort((a, b) => b[1] - a[1]).slice(0, 6);
      if (ex.length) set.extra = Object.fromEntries(ex);
    }
    return set;
  }
  reguess(k, i = 1) {
    const p = this.sides[i].team[k], info = this.info(i)[k], pct = p.hp / p.max;
    const set = this.guess(info, i === 0), key = JSON.stringify([set.moves, set.item, set.ability, set.setName]);
    if (key === info.key) return; info.key = key;
    p.set = set; p.max = this.ctx.sim.maxHP(set); p.hp = Math.round(pct * p.max);
  }
  // ---- protocol ----
  receive(chunk) {
    let decided = false;
    let lines = String(chunk).split('\n');
    // |split|pN: the next line is that side's private version (exact HP), the one after it the public one (percentages)
    if (lines.some((l) => l.startsWith('|split|'))) {
      const out = [];
      for (let n = 0; n < lines.length; n++) { if (lines[n].startsWith('|split|')) { const mine = this.me && lines[n].slice(7) === this.me; out.push(mine ? lines[n + 1] : lines[n + 2]); n += 2; } else out.push(lines[n]); }
      lines = out;
    }
    // which side is yours comes from the first request (or the |player| line with your name): hold battle lines until then
    if (!this.me && !lines.some((l) => l.startsWith('|request|') || (this.username && l.startsWith('|player|') && id(l.split('|')[3]) === id(this.username)))) { (this.early || (this.early = [])).push(...lines); return false; }
    if (this.early) { const req = lines.filter((l) => l.startsWith('|request|') || l.startsWith('|player|')); lines.splice(0, lines.length, ...req, ...this.early, ...lines.filter((l) => !req.includes(l))); this.early = null; }
    for (const line of lines) {
      if (!line.startsWith('|')) continue;
      const a = line.slice(1).split('|');
      try { if (this.line(a, line)) decided = true; } catch (e) { this.log(`! ${e.message} on ${line}`); }
    }
    // Showdown sends a turn's log first, then the request for the next choice: decide as soon as the request is in
    if (this.pending && !this.over) this.decide();
    return decided;
  }
  line(a, raw) {
    const cmd = a[0], S = this.sides;
    const reveal = (x, field, v) => { if (x && (x.i === 1 || this.guessBoth)) { this.info(x.i)[x.k][field] = v; this.reguess(x.k, x.i); } };
    const kw = (key) => { const t = a.find((s) => s.startsWith(key)); return t ? t.slice(key.length).trim() : null; };
    switch (cmd) {
      case 'request': {
        if (!a[1]) return;
        this.req = JSON.parse(a.slice(1).join('|'));
        if (!this.me) this.me = this.req.side.id;
        this.syncMine();
        this.noSwitch = false;
        this.pending = !this.req.wait;
        return;
      }
      case 'player': if (a[1] && a[2] && this.me && a[1] !== this.me) this.foeName = a[2]; if (a[1] && a[2] && this.username && id(a[2]) === id(this.username)) this.me = a[1]; return;
      case 'turn': this.closeTurn(); this.futileTurn(); this.turn = +a[1]; if (this.analysis) this.position(); return;
      case 'win': this.closeTurn(); this.over = true; this.winner = a[1]; clearTimeout(this.timer); this.finish(); return;
      case 'tie': this.over = true; this.winner = null; clearTimeout(this.timer); return;
      case 'switch': case 'drag': case 'replace': {
        const i = this.sideOf(a[1]), nick = a[1].replace(/^p\d[a-z]?: */, ''), sp0 = a[2].split(',')[0].trim(), D = this.ctx.D;
        const sp = D.species[id(sp0)] ? D.species[id(sp0)].name || sp0 : D.species[id(sp0.split('-')[0])] ? D.species[id(sp0.split('-')[0])].name || sp0.split('-')[0] : sp0;
        if (!D.species[id(sp)]) return;
        const side = S[i];
        let k = this.seen[i][nick];
        if (k == null) {
          k = side.team.findIndex((p) => id(p.set.species) === id(sp));
          if ((i === 1 || this.guessBoth) && k < 0) { const info = { species: sp, moves: new Set(), item: null, ability: null }; this.info(i).push(info); const g = this.guess(info, i === 0); info.first = { set: g.setName || '', moves: g.moves.slice(), item: g.item }; side.team.push(mon(this.ctx, g)); k = side.team.length - 1; }
          if (k < 0) { // a forme name the team lists differently: match on the base species
            k = side.team.findIndex((p) => id(p.set.species).startsWith(id(sp).slice(0, 5)));
            if (k < 0) return;
          }
          this.seen[i][nick] = k;
        }
        // the Pokémon leaving: volatile effects end (as in the simulator's switchIn)
        const out = side.active >= 0 ? side.team[side.active] : null;
        let keep = null;
        if (out && out !== side.team[k]) {
          if (out.status === 'tox') out.toxN = 0;
          if (out.lastMove === 'Baton Pass' && cmd === 'switch') keep = { boosts: Object.assign({}, out.boosts), sub: out.sub };
          Object.assign(out, { traced: null, boosts: {}, lock: null, taunt: 0, seeded: false, sub: 0, protectN: 0, trapped: false, perish: 0, dbond: false, encore: null, lastMove: null });
          if (out.set.ability === 'Natural Cure' && !out.fainted) out.status = null;
        }
        if (i === 0 && cmd === 'switch' && this.cur && !this.cur.mine && !this.cur.fainted[0]) this.cur.mine = { type: 'switch', to: side.team[k].set.species };
        if (i === 1 && cmd === 'switch' && this.cur && !this.cur.theirs && !this.cur.fainted[1]) this.cur.theirs = { type: 'switch', to: side.team[k].set.species, known: this.cur.oppSeen.includes(side.team[k].set.species) };
        side.active = k; side.team[k].outSince = this.turn;
        if (keep) Object.assign(side.team[k], keep);
        this.hp(i, side.team[k], a[3]);
        return;
      }
      case '-damage': case '-heal': case '-sethp': {
        const x = this.who(a[1]); if (!x) return;
        const from = kw('[from]');
        const before = x.p.hp / x.p.max;
        this.hp(x.i, x.p, a[2]);
        if (cmd === '-damage' && !from && this.hit && !this.hit.done && this.hit.def.p === x.p) { this.damageRecord(this.hit, before - x.p.hp / x.p.max); this.hit.done = true; }
        if (cmd === '-damage' && from === 'psn' && x.p.status === 'tox') x.p.toxN++;
        if (cmd === '-heal' && from && /item: (.*)/.test(from)) reveal(x, 'item', from.match(/item: (.*)/)[1]);
        if (cmd === '-heal' && from === 'move: Wish') S[x.i].wish = null;
        if (cmd === '-damage' && from && /item: (.*)/.test(from)) reveal(this.who(kw('[of]')) || x, 'item', from.match(/item: (.*)/)[1]);
        return;
      }
      case 'faint': { const x = this.who(a[1]); if (x) { x.p.hp = 0; x.p.fainted = true; if (this.cur) this.cur.fainted[x.i] = true; } return; }
      case '-crit': if (this.hit) this.hit.crit = true; return;
      case '-miss': if (this.hit) this.hit.done = true; return;
      case 'move': {
        const x = this.who(a[1]); if (!x) return;
        const mv = a[2], from = kw('[from]');
        if ((x.i === 1 || this.guessBoth) && from !== 'lockedmove') { this.info(x.i)[x.k].moves.add(mv); this.reguess(x.k, x.i); }
        if (x.i === 0 && this.cur && !this.cur.mine && !from) this.cur.mine = { type: 'move', move: mv };
        if (x.i === 1 && this.cur && !this.cur.theirs && !from) this.cur.theirs = { type: 'move', move: mv };
        if (x.i === 0 && !from) this.ours = { mv, me: x.p.set.species, foe: S[1].active >= 0 ? S[1].team[S[1].active].set.species : '', absorbed: false, hpBefore: x.p.hp / x.p.max };
        const tgt = this.who(a[3]);
        this.hit = tgt && tgt.i !== x.i && !a.includes('[miss]') ? { att: x, def: tgt, mv, before: tgt.p.hp / tgt.p.max, sub: tgt.p.sub > 0, boostsA: Object.assign({}, x.p.boosts), boostsD: Object.assign({}, tgt.p.boosts), crit: false } : null;
        if (from === 'Sleep Talk' || from === 'move: Sleep Talk') return;
        x.p.lastMove = mv;
        x.p.protectN = ['Protect', 'Detect', 'Endure'].includes(mv) ? x.p.protectN + 1 : 0;
        if (x.p.set.item === 'Choice Band' && !from) x.p.lock = mv;
        if (mv === 'Wish') S[x.i].wish = { turns: 2, amt: x.p.max / 2, by: null };
        if (mv === 'Rapid Spin') { /* the side end message clears Spikes */ }
        return;
      }
      case 'cant': { const x = this.who(a[1]); if (x && a[2] === 'slp' && x.p.slp > 0) x.p.slp--; return; }
      case '-status': {
        const x = this.who(a[1]); if (!x) return;
        x.p.status = a[2]; if (a[2] === 'tox') x.p.toxN = 0;
        if (a[2] === 'slp') { const rest = /Rest/.test(kw('[from]') || ''); x.p.slp = 2; x.p.rest = rest; if (!rest) S[x.i].sleepCaused = true; }
        return;
      }
      case '-curestatus': { const x = this.who(a[1]); if (x) { x.p.status = null; x.p.slp = 0; x.p.rest = false; } return; }
      case '-cureteam': { const x = this.who(a[1]); if (x) for (const p of S[x.i].team) { p.status = null; p.slp = 0; } return; }
      case '-boost': case '-unboost': {
        const x = this.who(a[1]); if (!x || !(a[2] in SL)) return;
        const d = (cmd === '-boost' ? 1 : -1) * (+a[3] || 0); x.p.boosts[a[2]] = Math.max(-6, Math.min(6, (x.p.boosts[a[2]] || 0) + d));
        return;
      }
      case '-setboost': { const x = this.who(a[1]); if (x) x.p.boosts[a[2]] = +a[3]; return; }
      case '-clearallboost': for (const s of S) for (const p of s.team) p.boosts = {}; return;
      case '-clearboost': case '-clearnegativeboost': { const x = this.who(a[1]); if (x) x.p.boosts = cmd === '-clearboost' ? {} : Object.fromEntries(Object.entries(x.p.boosts).filter(([, v]) => v > 0)); return; }
      case '-sidestart': case '-sideend': {
        const i = this.sideOf(a[1]);
        if (/Spikes/.test(a[2])) S[i].spikes = cmd === '-sidestart' ? Math.min(3, S[i].spikes + 1) : 0;
        return;
      }
      case '-weather': {
        const w = a[1], up = a.includes('[upkeep]');
        if (w === 'none') { this.wx = { sand: false, rain: 0, sun: 0 }; return; }
        const perm = /ability/.test(kw('[from]') || '');
        if (w === 'Sandstorm') this.wx = { sand: true, rain: 0, sun: 0 };
        else if (w === 'RainDance') this.wx = { sand: false, rain: up ? Math.max(1, this.wx.rain - 1) : perm ? Infinity : 5, sun: 0 };
        else if (w === 'SunnyDay') this.wx = { sand: false, sun: up ? Math.max(1, this.wx.sun - 1) : perm ? Infinity : 5, rain: 0 };
        if (perm) reveal(this.who(kw('[of]')), 'ability', kw('[from]').replace('ability: ', ''));
        return;
      }
      case '-start': case '-end': {
        const x = this.who(a[1]); if (!x) return;
        const eff = a[2].replace(/^move: /, ''), on = cmd === '-start';
        if (eff === 'Substitute') { x.p.sub = on ? Math.floor(x.p.max / 4) + 1 : 0; if (!on && x.i === 1 && this.ours) this.ours.absorbed = true; }
        else if (eff === 'Leech Seed') x.p.seeded = on;
        else if (eff === 'Taunt') x.p.taunt = on ? 2 : 0;
        else if (eff === 'Encore') x.p.encore = on ? { move: x.p.lastMove, turns: 3 } : null;
        else if (/^perish(\d)/.test(eff)) x.p.perish = on ? +eff.slice(6) : 0;
        return;
      }
      case '-activate': {
        const x = this.who(a[1]); if (!x) return;
        if (x.i === 1 && this.ours && /Protect|Detect|Substitute/.test(a[2])) this.ours.absorbed = true;
        if (/trapped/.test(a[2])) x.p.trapped = true;
        if (/Substitute/.test(a[2]) && x.p.sub > 0) x.p.sub = Math.max(1, x.p.sub - Math.round(x.p.max / 8));
        return;
      }
      case '-item': { const x = this.who(a[1]); if (!x) return; x.p.set = Object.assign({}, x.p.set, { item: a[2] }); reveal(x, 'item', a[2]); if (x.i === 1) x.p.set.item = a[2]; return; }
      case '-enditem': {
        const x = this.who(a[1]); if (!x) return;
        if (a.includes('[eat]') || /Berry/.test(a[2])) x.p.berryUsed = true;
        if (x.i === 1) { reveal(x, 'item', ''); x.p.set.item = ''; } else x.p.set = Object.assign({}, x.p.set, { item: '' });
        return;
      }
      case '-ability': {
        const x = this.who(a[1]); if (!x) return;
        const from = kw('[from]');
        if (from === 'ability: Trace') x.p.traced = a[2];
        else reveal(x, 'ability', a[2]);
        return;
      }
    }
  }
  // "123/353 par", "45/100", "0 fnt"
  hp(i, p, cond) {
    if (!cond) return;
    const [hp, st] = cond.split(' ');
    if (hp === '0' || st === 'fnt') { p.hp = 0; p.fainted = true; return; }
    const [x, y] = hp.split('/').map(Number);
    if (i === 0 && y > 100) { p.max = y; p.hp = x; } else p.hp = Math.max(1, Math.round((x / y) * p.max));
    p.fainted = false;
    const s = st || null; if (s !== p.status) { if (s === 'slp' && p.status !== 'slp') p.slp = 2; if (s === 'tox' && p.status !== 'tox') p.toxN = 0; p.status = s; }
  }
  // your side from the request: exact HP, status and items
  syncMine() {
    const side = this.sides[0];
    for (const r of this.req.side.pokemon) {
      const sp = r.details.split(',')[0].trim(), nick = r.ident.replace(/^p\d[a-z]?: */, '');
      let k = this.seen[0][nick]; if (k == null) { k = side.team.findIndex((p) => id(p.set.species) === id(sp)); if (k < 0) continue; this.seen[0][nick] = k; }
      const p = side.team[k];
      const [hp, st] = r.condition.split(' ');
      if (hp === '0' || st === 'fnt') { p.hp = 0; p.fainted = true; } else { const [x, y] = hp.split('/').map(Number); p.max = y; p.hp = x; p.fainted = false; }
      if (st !== 'fnt') { const s = st || null; if (s !== p.status) { if (s === 'slp' && p.status !== 'slp') p.slp = 2; p.status = s; } }
      if (r.item !== undefined && id(r.item) !== id(p.set.item)) { const it = this.ctx.D.items && this.ctx.D.items[id(r.item)]; p.set = Object.assign({}, p.set, { item: it ? it.name : r.item }); }
      if (r.active) side.active = k;
    }
  }
  // the simulator state the player reads
  state() {
    const S = this.sides, me = this;
    const act = (i) => S[i].team[S[i].active];
    const bench = (i) => S[i].team.map((p, k) => ({ p, k })).filter((x) => !x.p.fainted && x.k !== S[i].active);
    const alive = (i) => S[i].team.filter((p) => !p.fainted);
    const grounded = this.ctx.sim.grounded;
    const canSwitch = (i) => {
      if (i === 0) {
        const r = this.req && this.req.active && this.req.active[0]; if (me.noSwitch || (r && r.trapped) || !bench(0).length) return false;
        // "maybe trapped": the server won't say before the ability is shown; judge it from their Pokémon's ability
        if (r && r.maybeTrapped) { const p = act(0), f = act(1); const ab = f && (f.traced || f.set.ability); if (ab === 'Shadow Tag' || (ab === 'Arena Trap' && grounded(p)) || (ab === 'Magnet Pull' && (this.ctx.D.species[id(p.set.species)] || { types: [] }).types.includes('Steel'))) return false; }
        return true;
      }
      const p = act(1), f = act(0); if (!p || p.fainted) return true; if (p.trapped) return false; if (!f || f.fainted) return true;
      const ab = f.traced || f.set.ability;
      if (ab === 'Shadow Tag' || (ab === 'Arena Trap' && grounded(p)) || (ab === 'Magnet Pull' && (this.ctx.D.species[id(p.set.species)] || { types: [] }).types.includes('Steel'))) return false;
      return true;
    };
    return { S, turn: this.turn, sand: this.wx.sand, rain: this.wx.rain, sun: this.wx.sun, rnd: Math.random, act, bench, alive, canSwitch };
  }
  // ---- decisions ----
  decide() {
    clearTimeout(this.timer);
    if (!this.pending || !this.req || this.over) return;
    this.pending = false;
    const req = this.req, rq = req.rqid;
    let choice;
    try { choice = this.choose(req); } catch (e) { this.log(`! decision failed: ${e.stack || e}`); choice = 'default'; }
    this.send(`/choose ${choice}${rq != null ? '|' + rq : ''}`);
  }
  slotOf(k) { // team index → position in the request's list (1-based)
    const sp = id(this.sides[0].team[k].set.species);
    return this.req.side.pokemon.findIndex((r) => id(r.details.split(',')[0]) === sp) + 1;
  }
  choose(req) {
    const { player, sim } = this.ctx, st = this.state();
    const W = st.rain ? 'Rain' : st.sun ? 'Sun' : null; sim.setWeather(W);
    const me = st.act(0), f = st.act(1);
    const legalSwitch = (k) => { const n = this.slotOf(k); if (n < 1) return false; const r = req.side.pokemon[n - 1]; return !r.active && !/ fnt$/.test(r.condition) && r.condition !== '0 fnt'; };
    if (req.forceSwitch && req.forceSwitch[0]) {
      let k = st.bench(0).length ? player.replace(st, 0, false) : null;
      if (k == null || !legalSwitch(k)) k = st.bench(0).map((x) => x.k).find(legalSwitch);
      this.note(`T${this.turn}: replace → ${k != null ? this.sides[0].team[k].set.species : 'default'}`);
      return k != null ? `switch ${this.slotOf(k)}` : 'default';
    }
    const ra = req.active && req.active[0]; if (!ra) return 'default';
    const usable = ra.moves.map((m, n) => ({ m, n: n + 1 })).filter((x) => !x.m.disabled && (x.m.pp == null || x.m.pp > 0));
    if (usable.length === 1 && ['struggle', 'recharge'].includes(id(usable[0].m.id || usable[0].m.move))) return 'move 1';
    if (!f || f.fainted) { const x = usable[0]; return x ? `move ${x.n}` : 'default'; }
    const moveSlot = (mv) => { const want = /^hiddenpower/.test(id(mv)) ? 'hiddenpower' : id(mv); const x = usable.find((u) => { const g = id(u.m.id || u.m.move); return (/^hiddenpower/.test(g) ? 'hiddenpower' : g) === want; }); return x ? x.n : 0; };
    const ranked = (player.rank ? player.rank(st, 0) : [player.choose(st, 0)]).slice();
    if (!ranked.length) ranked.push(player.choose(st, 0));
    if (!this.ctx.legacy && this.futile && this.futile.key === `${me.set.species}|${f.set.species}`) {
      // every attack is held back by the stall so far (its Substitute or Protect takes any of them), the most-absorbed one more
      const tot = Object.values(this.futile.n).reduce((t, x) => t + x, 0), dmgMove = (mv) => (this.ctx.D.moves[id(mv.replace(/^Hidden Power.*/, 'Hidden Power'))] || {}).category !== 'Status';
      for (const c of ranked) if (c.type === 'move' && dmgMove(c.move)) c.v -= 20 * tot + 10 * (this.futile.n[c.move] || 0);
      ranked.sort((x, y) => y.v - x.v);
    }
    this.openTurn(st, ranked);
    for (const c of ranked) {
      if (c.type === 'move') { const n = moveSlot(c.move); if (n) { this.note(`T${this.turn}: ${me.set.species} (${pctOf(me)}) vs ${f.set.species} (${pctOf(f)}, ${f.set.setName || '?'}) → ${c.move}  [${top3(ranked, this.sides[0])}]`); return `move ${n}`; } }
      else if (c.type === 'switch' && !ra.trapped && !this.noSwitch && legalSwitch(c.to)) { this.note(`T${this.turn}: ${me.set.species} (${pctOf(me)}) vs ${f.set.species} (${pctOf(f)}, ${f.set.setName || '?'}) → switch to ${this.sides[0].team[c.to].set.species}  [${top3(ranked, this.sides[0])}]`); return `switch ${this.slotOf(c.to)}`; }
    }
    return usable.length ? `move ${usable[0].n}` : 'default';
  }
  // the server refused a choice (e.g. a switch while trapped by an ability it hadn't shown): decide again without switching
  refused(msg) {
    this.log(`! refused: ${msg}`);
    if (/switch|trapped/i.test(msg)) this.noSwitch = true;
    // an unavailable choice brings a new request (which says it's trapped); anything else: the server's default after a moment
    if (/Unavailable choice/.test(msg)) return;
    const rq = this.req; clearTimeout(this.retry);
    this.retry = setTimeout(() => { if (this.req === rq && !this.over) this.send(`/choose default${rq && rq.rqid != null ? '|' + rq.rqid : ''}`); }, 1000);
  }
  note(s) { this.decisions.push(s); this.log(s); }
  // analysis: the position at the start of a turn, as the engine sees it, and what it would choose (no request: the moves
  // and switches are the ones your side has shown so far)
  position() {
    const { player, sim } = this.ctx, st = this.state(), me = st.act(0), f = st.act(1);
    if (!me || !f || me.fainted || f.fainted) return;
    sim.setWeather(st.rain ? 'Rain' : st.sun ? 'Sun' : null);
    let ranked = [];
    try { ranked = (player.rank ? player.rank(st, 0) : [player.choose(st, 0)]).slice(); } catch (e) { this.log(`! analysis: ${e.message}`); return; }
    this.openTurn(st, ranked);
  }
  // a move their Substitute or Protect absorbed, against the same Pokémon, again and again (a Substitute/Protect stall):
  // counted per move while the matchup stays, and held against that move when choosing (bot/ladder-1.md, egal1986 game)
  futileTurn() {
    const o = this.ours; this.ours = null;
    const S = this.sides, me = S[0].team[S[0].active], f = S[1].active >= 0 ? S[1].team[S[1].active] : null;
    const key = me && f ? me.set.species + '|' + f.set.species : '';
    if (!this.futile || this.futile.key !== key) this.futile = { key, n: {} };
    if (o && o.me === (me && me.set.species) && o.foe === (f && f.set.species)) this.futile.n[o.mv] = o.absorbed ? (this.futile.n[o.mv] || 0) + 1 : 0;
  }
  // ---- data: what the engine believed and predicted, next to what happened ----
  // records (one JSON object each): 'turn' (the position as the engine saw it, our ranked options, its prediction of their
  // choice with each option's probability and the base player's value, and what they actually did), 'hit' (a move's damage
  // next to the calc's range for the sets as guessed), 'sets' (at the end: what each of their Pokémon revealed, and the set
  // it was guessed to have), 'result'.
  openTurn(st, ranked) {
    this.closeTurn();
    const { player, base } = this.ctx, name = (c, side) => (c.type === 'move' ? c.move : '>' + side.team[c.to].set.species);
    const S = this.sides, me = st.act(0), f = st.act(1);
    let pred = [], opts1 = [];
    try {
      if (player.replies) pred = player.replies(st, 1).map((c) => ({ o: name(c, S[1]), p: +c.p.toFixed(4) }));
      opts1 = base.choose(st, 1, 1, true).map((c) => ({ o: name(c, S[1]), v: +c.v.toFixed(1) }));
    } catch (e) { this.log(`! prediction: ${e.message}`); }
    const mon2 = (p) => ({ sp: p.set.species, hp: +(p.hp / p.max).toFixed(3), st: p.status || '', b: p.boosts, sub: p.sub > 0 || undefined, lock: p.lock || undefined });
    this.cur = { t: 'turn', turn: this.turn, me: mon2(me), foe: Object.assign(mon2(f), { set: f.set.setName || '', moves: f.set.moves, item: f.set.item }),
      myBench: st.bench(0).map((x) => `${x.p.set.species} ${Math.round(100 * x.p.hp / x.p.max)}%`), foeBench: st.bench(1).map((x) => `${x.p.set.species} ${Math.round(100 * x.p.hp / x.p.max)}%`),
      foeUnseen: 6 - S[1].team.length, spikes: [S[0].spikes, S[1].spikes], wx: st.rain ? 'rain' : st.sun ? 'sun' : st.sand ? 'sand' : '',
      ours: ranked.slice(0, 6).map((c) => ({ o: name(c, S[0]), v: +c.v.toFixed(1) })), pred, opts1, oppSeen: S[1].team.map((p) => p.set.species), fainted: [false, false], theirs: null };
  }
  closeTurn() {
    if (!this.cur) return;
    const c = this.cur; this.cur = null;
    if (c.theirs) c.theirs.o = c.theirs.type === 'move' ? c.theirs.move : '>' + c.theirs.to;
    if (c.mine) c.mine.o = c.mine.type === 'move' ? c.mine.move : '>' + c.mine.to;
    delete c.oppSeen; delete c.fainted;
    this.rec(c);
  }
  damageRecord(h, obs) {
    if (h.sub || obs <= 0) return;
    const { sim } = this.ctx, a = Object.assign({}, h.att.p, { boosts: h.boostsA }), d = Object.assign({}, h.def.p, { boosts: h.boostsD });
    const W = this.wx.rain ? 'Rain' : this.wx.sun ? 'Sun' : null; sim.setWeather(W);
    let r = null; try { r = sim.dmg(a, d, h.mv); } catch (e) { /* a move the calc doesn't know */ }
    const fainted = h.def.p.hp <= 0;
    this.rec({ t: 'hit', turn: this.turn, by: h.att.i === 0 ? 'us' : 'them', att: h.att.p.set.species, def: h.def.p.set.species, mv: h.mv, obs: +(100 * obs).toFixed(1), lo: r ? +r.lo.toFixed(1) : null, hi: r ? +r.hi.toFixed(1) : null,
      crit: h.crit || undefined, ko: fainted || undefined, guess: h.att.i === 1 ? h.att.p.set.setName || '' : h.def.p.set.setName || '' });
  }
  finish() {
    const S = this.sides;
    this.rec({ t: 'sets', foe: this.opp.map((o, k) => ({ sp: o.species, moves: [...o.moves], item: o.item, ability: o.ability, guess: S[1].team[k].set.setName || '', guessMoves: S[1].team[k].set.moves, guessItem: S[1].team[k].set.item, first: o.first })) });
    this.rec({ t: 'result', settings: this.settings || null, win: this.username ? id(this.winner) === id(this.username) : null, winner: this.winner, turns: this.turn, left: [S[0].team.filter((p) => !p.fainted).length, 6 - S[1].team.filter((p) => p.fainted).length] });
  }
}
// a finished game's log (a Showdown replay's log, or a bot/ladder.js .log): user = your name in it (default: player 1);
// mySets (optional): your team as parsed sets (parseExport). Without it your side is guessed from what it showed, and
// switches only go to Pokémon already seen.
// Returns { me, foe, winner, turns: [turn records], hits: [damage records], sets, summary }
function analyzeLog(ctx, text, user, mySets) {
  const b = new Battle(ctx, mySets && mySets.length ? mySets : null, () => {}, () => {});
  b.analysis = true;
  const recs = [];
  b.rec = (o) => recs.push(o);
  const lines = String(text).replace(/\r/g, '').split('\n').filter((l) => l.startsWith('|') && !l.startsWith('|request|'));
  const players = lines.filter((l) => l.startsWith('|player|')).map((l) => l.split('|')).filter((a) => a[3]);
  const mine = user ? players.find((a) => id(a[3]) === id(user)) : players.find((a) => a[2] === 'p1');
  b.me = mine ? mine[2] : 'p1'; b.username = mine ? mine[3] : null;
  const foe = players.find((a) => a[2] !== b.me);
  b.receive(lines.join('\n')); b.closeTurn();
  const turns = recs.filter((r) => r.t === 'turn' && r.mine);
  const agree = turns.filter((t) => t.ours.length && t.ours[0].o === t.mine.o).length;
  const top3 = turns.filter((t) => t.ours.slice(0, 3).some((x) => x.o === t.mine.o)).length;
  const known = recs.filter((r) => r.t === 'turn' && r.theirs && r.pred && r.pred.length && !(r.theirs.type === 'switch' && !r.theirs.known));
  const read = known.filter((t) => t.pred[0].o === t.theirs.o).length;
  const hits = recs.filter((r) => r.t === 'hit');
  // a KO shows only the HP that was left: it fits the calc if that's no more than the top roll
  const fits = (h) => (h.ko ? h.obs <= h.hi + 1 : h.obs >= h.lo - 1 && h.obs <= h.hi + 1);
  const inRange = hits.filter((h) => h.lo != null && !h.crit && fits(h)).length, ranged = hits.filter((h) => h.lo != null && !h.crit).length;
  return { me: b.username || b.me, foe: foe ? foe[3] : '', winner: b.winner, turns: recs.filter((r) => r.t === 'turn'), hits, sets: (recs.find((r) => r.t === 'sets') || {}).foe || [],
    summary: { decisions: turns.length, agree, top3, reads: known.length, read, hits: ranged, inRange } };
}

const THREATS = ['Explosion', 'Self-Destruct', 'Destiny Bond', 'Counter', 'Mirror Coat', 'Perish Song', 'Mean Look'];
const pctOf = (p) => `${Math.round((100 * p.hp) / p.max)}%`;
const top3 = (ranked, side) => ranked.slice(0, 3).map((c) => `${c.type === 'move' ? c.move : '→' + side.team[c.to].set.species} ${Math.round(c.v)}`).join(', ');

if (typeof module !== 'undefined') module.exports = { parseExport, packTeam, makeContext, orderLead, loadTeam, Battle, simSet, analyzeLog };
