// A player that makes reads. It wraps the heuristic player (src/player.js) and changes one thing about how it decides:
// instead of valuing each option against a single guess of the opponent's choice, it values each option against the
// opponent's likely replies, each weighted by how likely it is (see level and mix below), and picks the best expected
// value. Valued per reply:
//   attacks    damage to whoever will be in front of it (the current Pokémon, or the one switching in), minus the hit it
//              takes if the opponent attacks; Focus Punch lands only when the opponent switches or uses a non-damaging
//              move; Pursuit doubles on a switch; recoil costs HP unless the user is going down this turn anyway;
//   switches   the newcomer takes the opponent's actual reply (a hit, a status move it may be immune to, or nothing if the
//              opponent switches too) and faces whoever is in front of it; a trapper (Arena Trap, Magnet Pull, Shadow Tag)
//              gets credit for catching what it beats; a doomed low-HP Pokémon can be sacked when its faint brings a
//              teammate in free on a target it beats (and Natural Cure clears the current Pokémon's status); a Mean Look +
//              Perish Song user that can take two of the reply's hits counts as removing it;
//   Baton Pass a free switch when the user moves after the opponent: the user takes the hit, the newcomer comes in clean;
//   boosts     judged against the reply: worth it if the opponent switches, uses a status move, or can't hurt it much;
//   Counter / Mirror Coat  twice the hit of the right kind it takes this turn, if it survives; nothing on a switch;
//   Destiny Bond           a trade when it moves first and the opponent's attack KOs it; otherwise a wasted turn;
//   Encore                 locks a non-attacking move: the one the opponent uses this turn if it moves first, else its last one;
//   others     the base player's value (Trick, Perish Song, Mean Look included), minus the reply's hit or status.
// Explosion from the opponent is weighed like any other reply (it costs them their Pokémon).
// Options: noise (default 4); temp (softmax temperature, default 15); replies (how many to weigh, default 6); eps and
// window (a 0.15 share of probability spread over the opponent's options rated within 25 points of its best); blend
// (share of the base player's own value mixed in, default 0.25); trapBonus (30); sacks (true) and sackHP (0.25: only a
// Pokémon left with at most a quarter of its HP after Spikes is sacked).
// level (default 2) and mix (0.7): the opponent's replies are predicted 70% by valuing its options the way this player
// values its own (level 2) and 30% by the base player's ranking (level 1).
// Tested 2026-12-04 (test/reads-player.md), same-team duels over the six tournament teams: wins 71% vs the base player
// (212 of 300) and 70% vs this player at level 1 (209 of 300); agreement with the 165 tagged tournament decisions 42% top-1,
// 75% top-3 (base player 44% / 72%). test/sim_test.js 27–28 check it uses Perish Song and Counter.
'use strict';

function makeReadsPlayer(V, sim, opts = {}) {
  const { makePlayer } = require('./player.js');
  const base = makePlayer(V, sim, Object.assign({}, opts, { noise: 0 }));
  const { speed, dmg, grounded, md, BOOSTS, STATUS, SELF_KO, PHAZE } = sim;
  const NOISE = opts.noise == null ? 4 : opts.noise, TEMP = opts.temp || 15, NREP = opts.replies || 6;
  const BLEND = opts.blend == null ? 0.25 : opts.blend, TRAP = opts.trapBonus == null ? 30 : opts.trapBonus;
  const SACK_HP = opts.sackHP == null ? 0.25 : opts.sackHP; // only a Pokémon left with at most this share of its HP after Spikes is sacked
  const EPS = opts.eps == null ? 0.15 : opts.eps, WIN = opts.window == null ? 25 : opts.window; // share of probability spread evenly over the opponent's plausible options
  const D = opts.D;
  const LEVEL = opts.level == null ? 2 : opts.level; // how the opponent is modeled: 1 = the base player, 2 = this player
  // opts.switchPen: added to a switch option's log-odds when predicting the opponent (real players switch about a third as
  // often as their switch options' values suggest: −1 fits the first ladder games, bot/ladder-1.md); default 0
  const SWP = opts.switchPen || 0, REP = opts.repeat || 0, EXW = opts.extraWeight == null ? 1 : opts.extraWeight;
  const SB = opts.setupBonus || 0, SBF = opts.setupFirst || 0, SBH = opts.setupHP || 0; // see replies1
  // opts.v4: the fixes from the first ladder games (see src/player.js): no move while it can't act, Destiny Bond from a faster
  // foe costs the attacker that KOs it, leaving a perish trapper before it traps, residual damage cleared by switching,
  // switching gives a boosted foe a free turn, and the plan's assigned teammate is preferred
  const V4 = opts.v4 !== false; // on by default since 2026-12-05 (57% vs the old player in same-team simulator duels)
  const cantAct = (p, mv) => (p.status === 'slp' && p.slp > 0 && mv !== 'Sleep Talk') || p.status === 'frz';
  const relief = (p) => (p.seeded ? 1.5 * 12.5 : 0) + (p.status === 'tox' ? 1.5 * 6.25 * Math.max(1, (p.toxN || 0) + 1) : 0);
  const posBoost = (p) => ['atk', 'spa', 'spe'].reduce((t, k) => t + Math.max(0, p.boosts[k] || 0), 0);
  const MIX = opts.mix == null ? 0.7 : opts.mix;
  const types = (p) => (D.species[String(p.set.species).toLowerCase().replace(/[^a-z0-9]/g, '')] || { types: [] }).types;
  const ab = (p) => p.traced || p.set.ability;
  const pct = (a, d, mv, fo) => { const h = dmg(a, d, mv, fo); return h ? h.avg : 0; }; // % of d's max HP
  const share = (d, p, hp) => (p / 100) * d.max / Math.max(1, hp == null ? d.hp : hp); // share of current HP
  const entry = (side, p) => (side.spikes && grounded(p) ? [0, 1 / 8, 1 / 6, 1 / 4][side.spikes] * p.max : 0);
  const traps = (a, d) => { const x = ab(a); return x === 'Shadow Tag' || (x === 'Arena Trap' && grounded(d)) || (x === 'Magnet Pull' && types(d).includes('Steel')); };
  // Mean Look / Block + Perish Song removes what it traps (if the user has a teammate to switch to), whatever the damage race says
  const perishTrap = (st, i, a, d) => a.set.moves.includes('Perish Song') && a.set.moves.some((m) => ['Mean Look', 'Block', 'Spider Web'].includes(m)) && !d.perish && ab(d) !== 'Soundproof' && st.alive(i).length >= 2;
  const damaging = (mv) => { const m = md(mv); return m && m.category && m.category !== 'Status'; };
  const STATUS_COST = { slp: 40, par: 15, brn: 18, tox: 15, psn: 10 };
  const SPEC_T = ['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark']; // Gen 3 special types (Hidden Power counts as special)

  // what a reply does to my Pokémon p if p is in front of it: { taken: HP lost, cost: points, lands: did it attack p }
  function replyHit(f, fm, p, protect) {
    if (!fm || !damaging(fm)) {
      const s = STATUS[fm];
      if (s && !p.status && !(p.sub > 0) && !V.statusCheck(sim.view(p), s, fm).immune) return { taken: 0, cost: STATUS_COST[s] || 10, lands: false };
      return { taken: 0, cost: 0, lands: false };
    }
    if (protect) return { taken: 0, cost: 0, lands: false };
    const taken = (pct(f, p, fm) / 100) * p.max;
    if (p.sub > 0 && taken < p.sub) return { taken: 0, cost: 0, lands: false };
    return { taken, cost: 100 * Math.min(1, taken / Math.max(1, p.hp)), lands: taken > 0 };
  }
  // the opponent's likely replies, turned into probabilities.
  // level 1: the base player's ranking of the opponent's options. Level 2: the opponent's options valued the way this player
  // values its own (each against what the opponent expects us to do: our level-1 replies), so the opponent is credited
  // with the same reads (a Substitute against a slower status user, Focus Punch on a likely switch, a sack)
  // MIX (level 2 only): the share of the prediction taken from level 2; the rest from level 1. Opponents differ: some read
  // like this player, some play straightforwardly; level 2 alone beat the base player less often than level 1 did
  function replies(st, j, level = LEVEL) {
    if (level >= 2 && MIX < 1) {
      const a = replies1(st, j, 2), b = replies1(st, j, 1), key = (x) => (x.type === 'move' ? 'm:' + x.move : 's:' + x.to), m = new Map();
      for (const x of a) m.set(key(x), Object.assign({}, x, { p: MIX * x.p }));
      for (const x of b) { const k = key(x); if (m.has(k)) m.get(k).p += (1 - MIX) * x.p; else m.set(k, Object.assign({}, x, { p: (1 - MIX) * x.p })); }
      return [...m.values()].sort((x, y) => y.p - x.p);
    }
    return replies1(st, j, level);
  }
  function replies1(st, j, level) {
    const all = level >= 2 ? evalAll(st, j, replies(st, 1 - j, 1)) : base.choose(st, j, 1, true);
    if (!all.length) return [];
    // the base player's ranking says what's likely; a share spread over every option keeps unlikely replies (a switch it
    // rates poorly, a status move) in view, since real opponents are less predictable than our own scoring
    // opts.repeat: added to the log-odds of the move it used last turn (real players repeat a move against the same Pokémon
    // 37% of the time, bot/ladder-1.md); default 0
    const last = st.act(j).lastMove;
    // opts.setupBonus / setupFirst / setupHP: added to a boosting move's log-odds (real players set up about three times as
    // often as this player's values suggest, most on a Pokémon's first turn out and at high HP: bot/setup-check.md); the
    // first-turn part when it came in this turn or last, the HP part at 75% HP or more. Defaults 0 (fitted values are set in
    // bot/showdown.js for real opponents).
    const fj = st.act(j), sbon = SB || SBF || SBH ? SB + (fj.outSince != null && fj.outSince >= (st.turn || 0) - 1 ? SBF : 0) + (fj.hp / fj.max >= 0.75 ? SBH : 0) : 0;
    // a move it may have but hasn't shown (x.extra = the share of this Pokémon that show it) counts that much less likely
    const top = all[0].v, w = all.map((x) => Math.exp((x.v - top) / TEMP + (x.type === 'switch' ? SWP : 0) + (REP && x.type === 'move' && x.move === last ? REP : 0) + (x.extra ? EXW * Math.log(x.extra) : 0) + (sbon && x.type === 'move' && BOOSTS[x.move] ? sbon : 0))), t = w.reduce((a, b) => a + b, 0);
    // the even share only goes to plausible options (rated within WIN points of its best): an opponent doesn't switch into
    // something that its own judgment says loses
    const plaus = all.filter((x) => x.v >= top - WIN).length;
    const ps = all.map((x, n) => Object.assign({}, x, { p: (1 - EPS) * w[n] / t + (x.v >= top - WIN ? EPS / plaus : 0) }));
    ps.sort((a, b) => b.p - a.p);
    const keep = ps.slice(0, NREP), kt = keep.reduce((a, b) => a + b.p, 0);
    return keep.map((x) => Object.assign(x, { p: x.p / kt }));
  }
  const curBoost = (p, mv) => { const b = BOOSTS[mv]; return Math.max(...Object.keys(b).filter((k) => b[k] > 0).map((k) => p.boosts[k] || 0), 0); };

  function valueMove(st, i, mv, r, raw) {
    const j = 1 - i, me = st.act(i), f = st.act(j), m = md(mv);
    const sw = r.type === 'switch', c = sw ? st.S[j].team[r.to] : null;
    const tgt = sw ? c : f, tgtHP = sw ? Math.max(1, c.hp - entry(st.S[j], c)) : f.hp;
    const fm = sw ? null : r.move;
    const fFirst = !sw && ((md(fm).priority || 0) > (m.priority || 0) || ((md(fm).priority || 0) === (m.priority || 0) && speed(f) > speed(me)));
    const isProtect = mv === 'Protect' || mv === 'Detect';
    const protOK = isProtect ? 1 / Math.pow(2, me.protectN || 0) : 0;
    // the hit I take this turn (none if I KO first, or the opponent switches)
    let hit = replyHit(f, fm, me, false);
    if (isProtect) { const h0 = hit; hit = { taken: h0.taken * (1 - protOK), cost: h0.cost * (1 - protOK), lands: h0.lands }; }
    if (!sw && SELF_KO.includes(fm)) hit = Object.assign({}, hit, { cost: hit.cost - 50 * (isProtect ? 1 : 0.6) }); // they lose their Pokémon
    let v;
    if (V4 && cantAct(me, mv)) return -hit.cost; // asleep or frozen: the move does nothing
    // Counter / Mirror Coat (−5 priority): twice the hit of the right kind taken this turn, if it survives; fails on a switch
    if (mv === 'Counter' || mv === 'Mirror Coat') {
      if (sw || !damaging(fm) || hit.taken <= 0 || hit.taken >= me.hp) return -hit.cost;
      const fcat = /^Hidden Power/.test(fm) || SPEC_T.includes(md(fm).type) ? 'Special' : 'Physical';
      if (fcat !== (mv === 'Counter' ? 'Physical' : 'Special')) return -hit.cost;
      const e = (2 * hit.taken) / Math.max(1, f.hp);
      return 100 * Math.min(1, e) + (e >= 1 ? 40 : 0) - hit.cost;
    }
    // Destiny Bond: worth it when the opponent is about to KO it (both go down); otherwise a wasted turn
    if (mv === 'Destiny Bond') {
      // it goes up only if this Pokémon moves first (opts.dbV2, 2026-12-09; before, the check was the wrong way round)
      if (!sw && damaging(fm) && (opts.dbV2 !== false ? !fFirst : fFirst) && hit.taken >= me.hp && !SELF_KO.includes(fm)) return 60;
      return -hit.cost;
    }
    // Encore: locks in the opponent's last move, including the one it uses this turn if it moves first; worth it when
    // that move is a non-attacking one (a Substitute, setup, recovery, status), so the lock gives free turns
    if (mv === 'Encore') {
      if (sw || f.encore) return -hit.cost;
      const lm = fFirst ? fm : f.lastMove;
      if (!lm || !f.set.moves.includes(lm) || ['Encore', 'Struggle'].includes(lm)) return -hit.cost;
      return (damaging(lm) ? 0 : 55) - hit.cost;
    }
    if (damaging(mv)) {
      if (mv === 'Rapid Spin' && types(tgt).includes('Ghost')) v = 0;
      else {
        let p = pct(me, tgt, mv);
        if (mv === 'Pursuit' && sw) p = pct(me, f, 'Pursuit', { defenderSide: { isSwitching: 'out' } });
        const tg = mv === 'Pursuit' && sw ? f : tgt, e = mv === 'Pursuit' && sw ? share(f, p) : share(tg, p, tgtHP);
        if (mv === 'Focus Punch' && !(me.sub > 0) && hit.lands) v = 0; // loses focus
        else if (mv === 'Endeavor') v = me.hp < tgtHP ? (100 * (tgtHP - me.hp)) / tgtHP * 0.9 : 0;
        else v = 100 * Math.min(1, e) + (e >= 1 ? 40 : 0);
        const koFirst = !sw && !fFirst && e >= 1;
        if (koFirst && !SELF_KO.includes(fm)) hit = { taken: 0, cost: 0, lands: false };
        if (fFirst && hit.taken >= me.hp) v *= 0.1; // faints before moving
        // Destiny Bond from a foe that moves first: KOing it takes this Pokémon down too
        if (V4 && fm === 'Destiny Bond' && fFirst && !sw && e >= 0.85) v -= 100 * (me.hp / me.max) + 25; // a likely KO counts
        // their Protect blocks the hit (a repeated Protect only works half the time, or less)
        if (V4 && !sw && (fm === 'Protect' || fm === 'Detect') && [].concat(m.flags || []).includes('protect')) v *= 1 - 1 / Math.pow(2, f.protectN || 0);
        // a Substitute takes the hit: one it already has, or one it puts up first this turn; breaking it is worth little
        if (V4 && mv !== 'Endeavor' && tgt.sub > 0) v = Math.min(v, 20);
        else if (V4 && !sw && fm === 'Substitute' && fFirst && f.hp > f.max / 4) v = Math.min(v, 20);
        if (SELF_KO.includes(mv)) v = v - 100 * (me.hp / me.max) - 25;
        if (m.recoil && v > 0) { // recoil: what it costs, unless this Pokémon is going down this turn anyway
          const dealt = Math.min(1, e) * (tg === f ? f.hp : tgtHP), rec = (dealt * m.recoil[0]) / m.recoil[1];
          const doomed = hit.taken >= me.hp - 1 ? 1 : 0;
          v -= (1 - doomed) * 60 * Math.min(1, rec / Math.max(1, me.hp - hit.taken));
        }
        if (mv === 'Rapid Spin' && st.S[i].spikes) v += 1.5 * [0, 12.5, 16.67, 25][st.S[i].spikes] * st.alive(i).filter((p) => grounded(p)).length * 0.75;
      }
      return v - hit.cost;
    }
    // non-damaging moves
    if (BOOSTS[mv]) {
      const cur = curBoost(me, mv); if (cur >= 4) return -hit.cost;
      if (hit.taken * 2 >= me.hp) return -hit.cost;
      return (cur >= 2 ? 12 : 32) - hit.cost;
    }
    if (mv === 'Baton Pass') {
      const bench = st.bench(i); if (!bench.length) return -100;
      if (fFirst && hit.taken >= me.hp) return -100; // never gets to pass
      const boosts = Object.values(me.boosts).filter((x) => x > 0).reduce((t, x) => t + x, 0);
      let best = -1e9;
      for (const { p: s } of bench) {
        const hpS = s.hp - entry(st.S[i], s);
        // moving after the hit, the newcomer comes in clean; moving first, it takes the hit like a switch
        const sh = fFirst || sw ? { taken: 0, cost: 0 } : replyHit(f, fm, s, false);
        const hp2 = hpS - sh.taken; if (hp2 <= 0) continue;
        let g = 45 * (base.matchup(s, tgt, hp2) - base.matchup(me, tgt)) - 12 - sh.cost;
        if (traps(s, tgt) && base.matchup(s, tgt, hp2) > 0) g += TRAP;
        if (g > best) best = g;
      }
      return (best > -1e9 ? best : -100) + 18 * boosts - (fFirst || sw ? hit.cost : 0);
    }
    // status, hazards, recovery, phazing, Protect, Sub...: the base player's own value (against the current Pokémon),
    // a status move aimed at a switch-in it can't affect is wasted
    let vr = raw;
    if (sw && STATUS[mv] && (c.status || V.statusCheck(sim.view(c), STATUS[mv], mv).immune)) vr = 0;
    if (sw && PHAZE.includes(mv)) vr = Math.min(vr, 10 * st.S[j].spikes);
    if (mv === 'Substitute' && !sw && STATUS[fm]) vr += 20; // blocks the status move
    return vr - hit.cost;
  }

  function valueSwitch(st, i, k, r) {
    const j = 1 - i, me = st.act(i), f = st.act(j), s = st.S[i].team[k];
    const sw = r.type === 'switch', c = sw ? st.S[j].team[r.to] : null, tgt = sw ? c : f;
    const hpS = s.hp - entry(st.S[i], s);
    const h = sw ? { taken: 0, cost: 0 } : replyHit(f, r.move, s, false);
    let curePts = 0;
    if (me.status && ab(me) === 'Natural Cure') curePts = me.status === 'tox' ? 25 : 12;
    if (me.status === 'slp' && !me.set.moves.includes('Sleep Talk')) curePts += 25;
    if (me.perish && me.perish <= 2) curePts += 150; // Perish Song: get out before the count runs out
    if (V4) { curePts += relief(me); if (s.set.jobs && s.set.jobs.includes(tgt.set.species)) curePts += 25; curePts -= 10 * posBoost(f); curePts += base.healChance(st, i, s, tgt); }
    const stay = base.matchup(me, tgt);
    if (!sw && SELF_KO.includes(r.move)) h.cost -= 50; // they lose their Pokémon on the switch-in
    if (hpS - h.taken > 0) {
      let v = 45 * (base.matchup(s, tgt, hpS - h.taken) - stay) - 18 - h.cost + curePts;
      if (traps(s, tgt) && base.matchup(s, tgt, hpS - h.taken) > 0) v += TRAP;
      // a Perish trapper that survives two of this reply's hits (Mean Look, Perish Song, then out): a removal, not a damage race
      if (perishTrap(st, i, s, tgt) && 2 * h.taken < hpS) v += Math.max(0, 45 * (0.5 - base.matchup(s, tgt, hpS - h.taken))) + TRAP;
      return v;
    }
    // the newcomer faints: a sack. Worth it only for a low Pokémon whose faint brings a teammate in free on a target it beats
    if (hpS / s.max > SACK_HP) return -120; // HP left after Spikes
    let best = -1e9;
    for (const { p: b } of st.bench(i)) {
      if (b === s) continue;
      const hb = b.hp - entry(st.S[i], b); if (hb <= 0) continue;
      let g = 45 * (base.matchup(b, tgt, hb) - stay);
      if (traps(b, tgt) && base.matchup(b, tgt, hb) > 0) g += TRAP;
      if (g > best) best = g;
    }
    if (best <= -1e9) return -120;
    const boom = !sw && SELF_KO.includes(r.move) ? 50 : 0; // they lose their Pokémon too
    // v4: a Pokémon the team still needs (the best answer to foes still alive) isn't given away
    const need = V4 ? 30 * base.importance(st, i, s) : 0;
    return best + curePts + boom - 18 - (60 * (s.hp / s.max) + 25) - need;
  }

  // every option of side i valued against the given replies of the other side (sorted, best first; v without noise)
  function evalAll(st, i, reps) {
    const me = st.act(i), j = 1 - i, f = st.act(j);
    if (me.fainted || f.fainted) return base.choose(st, i, 1, true);
    const baseC = base.choose(st, i, 1, true); // the base player's own values (no prediction, no noise)
    const predIn = base.bestHit(f, me).pct;
    const stayCost = 100 * Math.min(1, ((predIn / 100) * me.max) / Math.max(1, me.hp));
    const cands = [];
    for (const bc of baseC) {
      let e = 0;
      if (bc.type === 'move') {
        const mv = bc.move, isP = mv === 'Protect' || mv === 'Detect';
        const raw = bc.v + (damaging(mv) ? 0 : stayCost * (isP ? 1 - 1 / Math.pow(2, me.protectN || 0) : 1));
        for (const r of reps) e += r.p * valueMove(st, i, mv, r, raw);
      } else {
        for (const r of reps) e += r.p * valueSwitch(st, i, bc.to, r);
        // the win condition doesn't come in on a Pokémon that may explode on it (its item and spread are guesses: a margin)
        const wc = st.S[i].team[bc.to];
        if (V4 && base.isWinCon(wc)) { const boom = Math.max(0, ...f.set.moves.filter((m) => SELF_KO.includes(m)).map((m) => 1.3 * pct(f, wc, m))); if ((boom / 100) * wc.max >= 0.7 * wc.hp) e -= 80; }
        // a perish trapper in front that it can't KO in two hits: leave before Mean Look lands
        if (V4 && !me.trapped && perishTrap(st, j, f, me) && 2 * base.bestHit(me, f).pct < (100 * f.hp) / f.max) e += 80;
      }
      cands.push(Object.assign({}, bc, { v: (1 - BLEND) * e + BLEND * bc.v, ev: e }));
    }
    // sacks: switches the base player never lists (the newcomer would faint), for a low teammate
    if (st.canSwitch(i) && opts.sacks !== false) for (const { p: s, k } of st.bench(i)) {
      if (cands.some((x) => x.type === 'switch' && x.to === k) || (s.hp - entry(st.S[i], s)) / s.max > SACK_HP) continue;
      let e = 0; for (const r of reps) e += r.p * valueSwitch(st, i, k, r);
      cands.push({ type: 'switch', to: k, v: e, ev: e, sack: true });
    }
    return cands.sort((a, b) => b.v - a.v);
  }

  function choose(st, i, depth = 0, all = false) {
    const me = st.act(i), j = 1 - i, f = st.act(j);
    if (depth > 0 || f.fainted) return base.choose(st, i, depth, all);
    const cands = evalAll(st, i, replies(st, j));
    if (!all && NOISE) { for (const c of cands) c.v += st.rnd() * NOISE; cands.sort((a, b) => b.v - a.v); }
    if (all) return cands;
    return cands[0] || { type: 'move', move: me.set.moves[0] };
  }
  return Object.assign({}, base, { choose, rank: (st, i) => choose(st, i, 0, true), base, replies });
}

if (typeof module !== 'undefined') module.exports = { makeReadsPlayer };
