// The heuristic player for the battle simulator (src/sim.js). The same player plays both sides, so results compare teams,
// not players. Each turn it scores every legal option with one turn of lookahead from the calcs:
//   attacks      expected damage to the target's remaining HP, a bonus for a likely KO, discounted if it will likely faint
//                before moving;
//   support      Spikes by grounded opponents left and layers already down; Rapid Spin by layers on its side; status by
//                what it does to that target; boosts if it can afford the turn; recovery by missing HP; phazing by the
//                opponent's boosts and the Spikes on its side; Wish, Protect, Taunt, Substitute, Haze, Baton Pass, cleric moves;
//   switching    how much better a teammate's matchup is after it takes the predicted hit (a Choice-locked opponent's
//                locked move) and Spikes on entry, minus the tempo cost of switching.
// A small random term keeps games from being identical.
'use strict';

function makePlayer(V, sim, opts = {}) {
  const { view, speed, dmg, grounded, md, BOOSTS, STATUS, HEAL, PHAZE, SELF_KO } = sim;
  const NOISE = opts.noise == null ? 4 : opts.noise;
  // opts.v4 (2026-12-05, from the first ladder games, bot/ladder-1.md): a Pokémon that can't act this turn (asleep without
  // Sleep Talk, frozen) values its moves at nothing; Explosion is weighed as real players use it (cheaper, so it's predicted);
  // switching out of residual damage (Toxic's counter, Leech Seed) is credited; a teammate assigned to a foe by the team's
  // plan (set.jobs, from the builder) is preferred against it.
  // Later the same day (the bot's Blissey, chunked early, never healed and was sacked to a rain Kingdra): a needed Pokémon's
  // HP (importance, healChance below), recovery valued like damage, and healers winning long races (matchup). Together
  // 56.8% vs v4 without them in same-team duels (55.4% / 55.9% for each part alone); opts.importance / opts.healerRace /
  // opts.healV2 === false turn them off.
  const V4 = opts.v4 !== false; // on by default since 2026-12-05 (57% vs the old player in same-team simulator duels)
  const cantAct = (p, mv) => (p.status === 'slp' && p.slp > 0 && mv !== 'Sleep Talk') || p.status === 'frz';
  // what leaving clears: Leech Seed (1/8 a turn) and a Toxic counter, over about 1.5 turns, in % of max HP
  const relief = (p) => (p.seeded ? 1.5 * 12.5 : 0) + (p.status === 'tox' ? 1.5 * 6.25 * Math.max(1, (p.toxN || 0) + 1) : 0);
  const assigned = (c, f) => !!(c.set.jobs && f && f.set && c.set.jobs.includes(f.set.species));
  // how much the team needs p (v4): the living foes it is the team's best answer to, at full HP (a positive matchup and the
  // best of the living team, or the one the plan assigns). A needed Pokémon's HP is worth more than its matchup this turn
  // says: it heals sooner, comes in to heal when it can, and isn't sacked (bot/ladder-1.md: Blissey chunked, never healed,
  // then sacked to the Kingdra it was there for)
  const full = (p) => ({ set: p.set, max: p.max, hp: p.max, boosts: {}, status: null, lock: null, sub: 0 });
  function importance(st, i, p) {
    if (!V4 || opts.importance === false || p.fainted) return 0;
    const mine = st.alive(i), j = 1 - i; let n = 0;
    for (const f of st.alive(j)) {
      if (assigned(p, f)) { n++; continue; }
      const mp = matchup(full(p), f); if (mp <= 0) continue;
      if (mine.every((q) => q === p || matchup(full(q), f) < mp)) n++;
    }
    return n;
  }
  const HEALS = (p) => p.set.moves.some((m) => HEAL.includes(m));
  // a needed Pokémon below 60% with a recovery move, coming in on a foe that can't hurt it much: a chance to heal
  function healChance(st, i, c, f) {
    if (!V4 || opts.importance === false || !HEALS(c) || c.hp / c.max >= 0.6 || !f || f.fainted) return 0;
    if (bestHit(f, c).pct >= 30) return 0;
    return 50 * (0.6 - c.hp / c.max) * (1 + 0.3 * importance(st, i, c));
  }
  // 2026-12-09 (week goal: Baton Pass and Smeargle were undervalued, test/pass_diag.js): opts.passV2 (Baton Pass goes to
  // the teammate that can use what it passes; passing is valued by that teammate's boosted matchup; switching out throws
  // away boosts this Pokémon can use), opts.dbV2 (Destiny Bond works when this Pokémon moves first: a slower one faints
  // before it goes up), opts.leadV2 (a support lead is judged by what it gets done before it faints, and stays in while it
  // still has that job: supportLead below). All on unless === false. test/pass_test.js checks each; test/week-2026-12-09.md.
  const PASS2 = opts.passV2 !== false, DB2 = opts.dbV2 !== false, LEAD2 = opts.leadV2 !== false;
  // the boosts in b that c can use: Attack with a physical attack, Special Attack with a special one (Hidden Power counts
  // as special), Speed with any attack; Defense and Special Defense count half
  const SPECIAL_T = ['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark'];
  const catOf = (mv) => { const m = md(mv); if (!m || m.category === 'Status') return null; return /^Hidden Power/.test(mv) || SPECIAL_T.includes(m.type) ? 'spa' : 'atk'; };
  function usable(c, b) {
    if (!b) return 0; const cats = new Set(c.set.moves.map(catOf).filter(Boolean)); let n = 0;
    for (const k of ['atk', 'spa']) if ((b[k] || 0) > 0 && cats.has(k)) n += b[k];
    if ((b.spe || 0) > 0 && cats.size) n += 0.5 * b.spe;
    for (const k of ['def', 'spd']) if ((b[k] || 0) > 0) n += 0.5 * b[k];
    return n;
  }
  const boosted = (c, from) => Object.assign({}, c, { boosts: Object.assign({}, from.boosts), sub: from.sub || 0 });
  // the teammate a Baton Pass should go to, and how much better it does than the passer: { k, g } (g in matchup points)
  function passTarget(st, i) {
    const me = st.act(i), f = st.act(1 - i); let best = null;
    for (const { p: c, k } of st.bench(i)) {
      const hp = c.hp - entryCost(st.S[i], c); if (hp <= 0) continue;
      const g = (f && !f.fainted ? matchup(boosted(c, me), f, hp) : c.hp / c.max) + 0.3 * usable(c, me.boosts);
      if (!best || g > best.g) best = { k, g };
    }
    return best;
  }
  const spTypes = (p) => p.set._types || (p.set._types = (opts.D.species[String(p.set.species).toLowerCase().replace(/[^a-z0-9]/g, '')] || { types: [] }).types);

  const dmgPct = (a, d, mv) => { const h = dmg(a, d, mv); return h ? h.avg : 0; }; // % of d's max HP, expected
  // best damaging option of a against d: { mv, pct } (a lock restricts it; Focus Punch only behind a Substitute)
  const bk = (x) => `${x.atk || 0},${x.def || 0},${x.spa || 0},${x.spd || 0},${x.spe || 0}`;
  let memo = new Map(); let st_winCons = null;
  const pid = new WeakMap(); let pn = 1; const sidOf = (set) => { let x = pid.get(set); if (!x) { x = pn++; pid.set(set, x); } return x; };
  // Flail / Reversal / Endeavor depend on HP (src/sim.js dmg, 2026-12-19): their user's HP band (and Endeavor's target's) go in the key
  const HPM = ['Flail', 'Reversal', 'Endeavor'];
  const hpKey = (a, d) => (a.set.moves.some((m) => HPM.includes(m)) ? `|${Math.floor((48 * a.hp) / a.max)},${a.set.moves.includes('Endeavor') ? Math.round((50 * d.hp) / d.max) : ''}` : '');
  function bestHit(a, d) {
    const mk = sidOf(a.set) + '|' + sidOf(d.set) + '|' + (a.lock || '') + '|' + (a.sub ? 1 : 0) + '|' + bk(a.boosts) + '|' + bk(d.boosts) + (a.status || '') + (d.status || '') + '|' + (sim.weather ? sim.weather() || '' : '') + hpKey(a, d);
    const hit = memo.get(mk); if (hit) return hit;
    const r = bestHit0(a, d); memo.set(mk, r); return r;
  }
  function bestHit0(a, d) {
    let b = { mv: null, pct: 0 };
    const moves = a.lock ? [a.lock] : a.set.moves;
    for (const mv of moves) {
      const m = md(mv); if (!m || m.category === 'Status' || SELF_KO.includes(mv)) continue;
      if (mv === 'Focus Punch' && !a.sub) continue;
      const pct = dmgPct(a, d, mv);
      if (pct > b.pct) b = { mv, pct };
    }
    return b;
  }
  const frac = (d, pct) => (pct / 100) * d.max / Math.max(1, d.hp); // share of current HP
  const entryCost = (side, p) => (side.spikes && grounded(p) ? [0, 1 / 8, 1 / 6, 1 / 4][side.spikes] * p.max : 0);
  // how a stays in against d: positive is good for a
  function matchup(a, d, aHP) {
    const hp = aHP == null ? a.hp : aHP; if (hp <= 0) return -2;
    const out = Math.min(1.5, frac(d, bestHit(a, d).pct));
    const inn = Math.min(1.5, ((bestHit(d, a).pct / 100) * a.max) / hp);
    const tkOut = out > 0 ? Math.ceil(1 / out) : 99, tkIn = inn > 0 ? Math.ceil(1 / inn) : 99;
    const first = speed(a) > speed(d);
    const wins = tkOut < tkIn || (tkOut === tkIn && first);
    let s = out - inn + (wins ? 0.5 : -0.5);
    // a wall that heals more than it takes holds indefinitely
    if (inn < 0.35 && a.set.moves.some((m) => HEAL.includes(m) || m === 'Rest' || m === 'Wish')) s += 0.3;
    // v4: with a 50% recovery move it outlasts anything that takes under 45% a turn and that it can hurt at all (heal one
    // turn, attack the next): the race above counts it as losing to a faster foe with the same number of hits (Blissey vs
    // rain Kingdra, 28% a turn, was −0.17)
    if (V4 && opts.healerRace !== false && out > 0 && inn < 0.45 && a.set.moves.some((m) => HEAL.includes(m)) && !wins) s += 1 - 2 * inn;
    return s;
  }
  // ---- win conditions (opts.winCon !== false) ----
  // a win condition: the member the team's plan relies on to win (it must have a boosting move to set up with).
  // its stoppers: living opponents that, after the win condition boosts (Curse/Bulk Up/CM/DD x2, SD x1), it can't 2HKO,
  // or that 2HKO it anyway, or that phaze/Haze it before it OHKOs them.
  const WC = opts.winCon !== false;
  // declared by the team (set.winCon = true), from its archetype's plan: CurseLax names Snorlax; offense and stall name none
  const isWinCon = (p) => WC && p.set.winCon === true;
  function boostedView(p) {
    const b = {};
    for (const mv of p.set.moves) if (BOOSTS[mv]) { const times = mv === 'Swords Dance' || mv === 'Agility' || mv === 'Tail Glow' ? 1 : 2; for (const [k, v] of Object.entries(BOOSTS[mv])) b[k] = Math.max(-6, Math.min(6, (b[k] || 0) + v * times)); }
    return { set: p.set, boosts: b, status: p.status, max: p.max, hp: p.max, lock: null, sub: 0 };
  }
  const stopCache = new WeakMap();
  function stops(w, f) {
    let m = stopCache.get(w.set); if (!m) { m = new Map(); stopCache.set(w.set, m); }
    if (m.has(f.set)) return m.get(f.set);
    const bw = boostedView(w), fv = { set: f.set, boosts: {}, status: null, max: f.max, hp: f.max, lock: null, sub: 0 };
    const out = bestHit0(bw, fv).pct, inn = bestHit0(fv, bw).pct;
    const phazes = f.set.moves.some((x) => ['Roar', 'Whirlwind', 'Haze'].includes(x));
    const r = out < 50 || inn >= 50 || (phazes && out < 100);
    m.set(f.set, r); return r;
  }
  const stoppersLeft = (st, i, w) => st.alive(1 - i).filter((f) => stops(w, f)).length;
  st_winCons = (st, i) => st.alive(i).filter(isWinCon);
  // Extended matchup for team building: the plain damage race (matchup above) plus the five things Smogon's checks and
  // counters lean on that a race leaves out (test/cc-check.md). flags turns each on: status, phaze, boom, trap, spin.
  // Returns the best of the plain race and each extra route to beating d; positive = a beats d.
  const ACC = (mv) => { const m = md(mv); return m.accuracy === true ? 1 : (m.accuracy || 100) / 100; };
  function race(out, inn, first, extraTurnsA = 0) {
    const tkOut = out > 0 ? Math.ceil(1 / out) + extraTurnsA : 99, tkIn = inn > 0 ? Math.ceil(1 / inn) : 99;
    const wins = tkOut < tkIn || (tkOut === tkIn && first);
    return out - inn + (wins ? 0.5 : -0.5);
  }
  function matchupX(a, d, flags = {}) {
    const F = Object.assign({ status: true, phaze: true, boom: false, trap: true, spin: true, entry: false, tight: true, intim: true, pursuit: true, taunt: true, spikes: false }, flags); // boom and spikes off by default: they add more unlisted wins than Smogon checks (test/cc-effects.md)
    // entry: a has to switch in, taking d's best hit first (a counter / switch-in check), unless a is faster and KOs first
    if (F.entry && !flags._entered) { const hit = (bestHit(d, a).pct / 100) * a.max; a = Object.assign({}, a, { hp: Math.max(0, a.hp - hit) }); if (a.hp <= 0) return { s: -2, why: 'KOed on the switch' }; flags = Object.assign({}, flags, { _entered: true }); }
    let s = matchup(a, d), why = 'race';
    const out = Math.min(1.5, frac(d, bestHit(a, d).pct)), inn = Math.min(1.5, ((bestHit(d, a).pct / 100) * a.max) / Math.max(1, a.hp));
    const first = speed(a) > speed(d), heals = (p) => p.set.moves.some((m) => HEAL.includes(m) || m === 'Rest' || m === 'Wish');
    const better = (v, w) => { if (v > s) { s = v; why = w; } };
    if (F.status && !d.status && !d.sub && (!F.tight || inn < 0.5)) {
      for (const mv of a.set.moves) {
        const st = STATUS[mv]; if (!st && mv !== 'Leech Seed') continue;
        if (st && V.statusCheck(view(d), st, mv).immune) continue;
        if (mv === 'Leech Seed' && spTypes(d).includes('Grass')) continue;
        const acc = ACC(mv); let o = out, n = inn, f = first;
        if (st === 'slp') o = out * (1 + acc * 2.5 / Math.max(1, Math.ceil(1 / Math.max(out, 0.01)))); // ~2.5 free turns
        else if (st === 'tox') o = out + acc * (heals(d) ? 0.06 : 0.12);
        else if (st === 'brn') { if (physicalish(d)) n = inn * (1 - 0.5 * acc); o = out + acc * 0.125; }
        else if (st === 'par') { n = inn * (1 - 0.25 * acc); if (!first && speed(d) / 4 < speed(a)) f = acc > 0.8; }
        else if (mv === 'Leech Seed') { o = out + acc * 0.125; n = Math.max(0, inn - acc * 0.125 * d.max / a.max); }
        else continue;
        better(race(o, n, f, 1) + (inn < 0.35 && heals(a) ? 0.3 : 0), `status (${mv})`);
      }
    }
    if (F.phaze && a.set.moves.some((m) => PHAZE.includes(m)) && inn < (F.tight ? 0.34 : 0.5)) better(0.2, 'phazes it out');
    const setsUp = d.set.moves.some((m) => BOOSTS[m] || m === 'Rest');
    if (F.boom && (!F.tight || setsUp)) for (const mv of a.set.moves) if (SELF_KO.includes(mv)) { const e = frac(d, dmgPct(a, d, mv)); if (e >= 0.9 && (first || inn < 1)) better(0.1, `${mv} trade`); }
    if (F.trap) {
      const ab0 = a.traced || a.set.ability, traps = ab0 === 'Shadow Tag' || (ab0 === 'Arena Trap' && grounded(d)) || (ab0 === 'Magnet Pull' && spTypes(d).includes('Steel'));
      if (traps) { const worn = Object.assign({}, d, { hp: Math.round(d.max * 0.6) }); better(matchup(a, worn), 'traps it once worn down'); }
    }
    // Intimidate: a physical attacker does a third less
    if (F.intim && (a.traced || a.set.ability) === 'Intimidate' && physicalish(d) && !['Clear Body', 'Hyper Cutter', 'White Smoke'].includes(d.set.ability)) better(race(out, inn * 2 / 3, first), 'Intimidate');
    // Pursuit: a Ghost or Psychic that has to flee takes double
    if (F.pursuit && a.set.moves.includes('Pursuit') && (spTypes(d).includes('Ghost') || spTypes(d).includes('Psychic'))) {
      const h = dmg(a, d, 'Pursuit', { defenderSide: { isSwitching: 'out' } }); const e = h ? frac(d, h.avg) : 0;
      if (e > 0) better(race(Math.max(out, e), inn, first) + (e >= 0.5 ? 0.2 : 0), 'Pursuit on the switch');
    }
    // Taunt: a target that only threatens with status and recovery is shut down
    if (F.taunt && a.set.moves.includes('Taunt') && inn < 0.4 && d.set.moves.filter((m) => md(m).category === 'Status').length >= 2) better(0.1, 'Taunt');
    // laying Spikes on a wall that can't 2HKO the Spiker
    if (F.spikes && a.set.moves.includes('Spikes') && inn < 0.5 && !d.set.moves.includes('Rapid Spin')) better(0.1, 'lays Spikes on it');
    if (F.spin && d.set.moves.includes('Spikes') && a.set.moves.includes('Rapid Spin') && !spTypes(d).includes('Ghost') && inn < 0.5) better(0.1, 'spins its Spikes away');
    return { s, why };
  }
  function physicalish(p) { const b = opts.D.species[String(p.set.species).toLowerCase().replace(/[^a-z0-9]/g, '')].baseStats; return b.atk >= b.spa; }

  // Spikes are only worth what survives: a side that can spin (a living Rapid Spin user, and no living Ghost on the other side
  // to block it) will clear new layers, and a side with a living Spiker will lay cleared layers again. Without this both
  // players lay and spin the same layers forever (spin wars).
  const SW = opts.spinWar !== false;
  const canClear = (st, k) => st.alive(k).some((p) => p.set.moves.includes('Rapid Spin')) && !st.alive(1 - k).some((p) => spTypes(p).includes('Ghost'));
  const canRelay = (st, k) => st.alive(k).some((p) => p.set.moves.includes('Spikes'));
  // what spinning side i's Spikes away is worth: the entry damage it removes for each grounded teammate, ~1.5 entries each,
  // halved if the other side has a Spiker left to lay them again
  const spinValue = (st, i) => { const L = st.S[i].spikes; if (!L) return 0;
    return (opts.spikesV2 === false ? 10 * L : 1.5 * [0, 12.5, 16.67, 25][L]) * st.alive(i).filter((p) => grounded(p)).length * (SW && canRelay(st, 1 - i) ? 0.5 : 1); };
  // the spin a switch-in can still make: it needs Rapid Spin, a foe that isn't a Ghost, and to live through the turn it comes
  // in and the turn it spins (hpLeft after coming in, minus the foe's best hit). opts.spinIn === false turns it off.
  const spinOnEntry = (st, i, c, f, hpLeft) => { if (opts.spinIn === false || !c.set.moves.includes('Rapid Spin') || !st.S[i].spikes || f.fainted || spTypes(f).includes('Ghost')) return 0;
    return hpLeft - (bestHit(f, c).pct / 100) * c.max > 0 ? spinValue(st, i) : 0; };
  // the same for status: what the target can cure itself next turn (Refresh), what a teammate's Heal Bell / Aromatherapy
  // removes, or what Natural Cure drops on the next switch is worth less (else Toxic / Refresh loops never end)
  function cureFactor(st, k, p, s) {
    if (s !== 'slp' && p.set.moves.includes('Refresh')) return 0.3;
    if (st.alive(k).some((x) => x.set.moves.includes('Heal Bell') || x.set.moves.includes('Aromatherapy'))) return 0.6;
    if ((p.traced || p.set.ability) === 'Natural Cure') return 0.6;
    return 1;
  }
  function scoreMove(st, i, mv, target) {
    const me = st.act(i), j = 1 - i, f = target || st.act(j), mySide = st.S[i], foeSide = st.S[j];
    const m = md(mv); if (!m) return -1;
    if (V4 && cantAct(me, mv)) return 0;
    const pred = bestHit(f, me), predIn = (pred.pct / 100) * me.max;
    const iMoveFirst = (m.priority || 0) > 0 || ((m.priority || 0) === 0 && speed(me) > speed(f));
    const diesFirst = !iMoveFirst && predIn >= me.hp;
    const missing = 1 - me.hp / me.max;
    const foeBench = st.bench(j);
    let v = 0;
    if (m.category !== 'Status') {
      if (mv === 'Focus Punch' && !me.sub) return 0;
      if (mv === 'Rapid Spin' && spTypes(f).includes('Ghost')) return 0;
      const pct = dmgPct(me, f, mv), e = frac(f, pct);
      v = 100 * Math.min(1, e) + (e >= 1 ? 40 : 0);
      if (SELF_KO.includes(mv)) v = V4 ? v - 60 * (me.hp / me.max) - 10 : v - 100 * (me.hp / me.max) - 25;
      // Rapid Spin: the entry damage it removes for each grounded teammate, ~1.5 entries each, less if they can lay it again
      if (mv === 'Rapid Spin' && mySide.spikes) v += spinValue(st, i);
      if (mv === 'Endeavor') v = me.hp < f.hp ? (100 * (f.hp - me.hp)) / f.hp * 0.9 : 0;
      if (mv === 'Pursuit') v += 0; // its bonus comes on a switch, which this player doesn't predict
      return diesFirst ? v * 0.1 : v;
    }
    if (me.taunt > 0) return -1;
    if (diesFirst && !['Protect', 'Detect'].includes(mv)) return 0;
    // Spikes: what the next layer adds to each grounded opponent's entry damage (1/8, then +1/24, then +1/12 of its HP), times
    // the grounded opponents left, times ~1.5 entries each over the rest of a game; discounted if they can spin it away.
    // (opts.spikesV2 === false: the old flat 12 per grounded opponent, ×0.35 against a spinner, which laid ~0.3 Spikes a game)
    if (mv === 'Spikes') { if (foeSide.spikes >= 3) return 0; const g = st.alive(j).filter((p) => grounded(p)).length;
      if (opts.spikesV2 === false) return 12 * g * [1, 0.7, 0.5][foeSide.spikes] * (SW && canClear(st, j) ? 0.35 : 1);
      return 1.5 * g * [12.5, 4.17, 8.33][foeSide.spikes] * (SW && canClear(st, j) ? 0.6 : 1); }
    if (PHAZE.includes(mv)) { if (!foeBench.length) return 0; const boosts = Object.values(f.boosts).filter((x) => x > 0).reduce((t, x) => t + x, 0); return 25 * boosts + (foeSide.spikes ? 5 * foeSide.spikes * foeBench.filter((x) => grounded(x.p)).length : 0); }
    if (STATUS[mv]) {
      const s = STATUS[mv];
      if (f.status || f.sub > 0) return 0;
      if (V.statusCheck(view(f), s, mv).immune) return 0;
      if (s === 'slp') { if (foeSide.sleepCaused && st.S[j].team.some((x) => x.status === 'slp' && !x.rest && !x.fainted)) return 0; return 70; }
      const k = SW ? cureFactor(st, j, f, s) : 1;
      if (s === 'par') return k * (30 + (st.alive(i).some((p) => speed(p) < speed(f)) ? 15 : 0));
      if (s === 'tox') return k * (30 + (f.set.moves.some((x) => HEAL.includes(x) || x === 'Rest' || x === 'Wish') ? 0 : 10));
      if (s === 'brn') return k * (physicalish(f) ? 45 : 10);
      return 15 * k;
    }
    // Rain Dance / Sunny Day: how much the weather turns this side's matchups against the Pokémon in front of it, summed over
    // the living team (Swift Swim / Chlorophyll speed, boosted Water / Fire, the other side's weakened Fire / Water), less what
    // it does for the opponent's living team against our active. Same units as a boost: one matchup point ≈ 25.
    if (mv === 'Rain Dance' || mv === 'Sunny Day') {
      const w = mv === 'Rain Dance' ? 'rain' : 'sun';
      if (st[w] || !sim.setWeather) return 0;
      const now = sim.weather(), sum = (k, d) => st.alive(k).reduce((t, p) => t + matchup(p, d, p.hp), 0);
      const a0 = sum(i, f), b0 = sum(j, me);
      sim.setWeather(w === 'rain' ? 'Rain' : 'Sun');
      const a1 = sum(i, f), b1 = sum(j, me);
      sim.setWeather(now);
      return Math.max(0, 25 * ((a1 - a0) - (b1 - b0)));
    }
    if (mv === 'Leech Seed') return f.seeded || spTypes(f).includes('Grass') || f.sub ? 0 : 22;
    if (BOOSTS[mv]) {
      // a win condition whose stoppers are all gone sets up (unless it would be KOed before it can)
      if (isWinCon(me) && mv !== 'Belly Drum' && stoppersLeft(st, i, me) === 0) { const b = BOOSTS[mv]; const cur = Math.max(...Object.keys(b).filter((k) => b[k] > 0).map((k) => me.boosts[k] || 0), 0); if (cur < 4 && predIn < me.hp) return 85 - 10 * cur; }
      if (predIn * 2 >= me.hp) return 0;
      const b = BOOSTS[mv];
      const cur = Math.max(...Object.keys(b).filter((k) => b[k] > 0).map((k) => me.boosts[k] || 0), 0);
      if (cur >= 4) return 0;
      return (cur >= 2 ? 12 : 32) * (mv === 'Belly Drum' ? (me.hp > me.max * 0.6 ? 1.5 : 0) : 1);
    }
    // recovery: v4 values the HP restored like damage dealt (a wall's HP is what it plays with), more below half; the old
    // 75 × missing undervalued it (the bot's Blissey never used Soft-Boiled on the ladder, bot/ladder-1.md)
    if (HEAL.includes(mv)) { if (missing < 0.25) return 0; const net = me.max / 2 - predIn; if (net <= 0) return 10 * missing;
      return V4 && opts.healV2 !== false ? (100 * Math.min(missing, 0.5) + (me.hp < me.max / 2 ? 20 : 0)) * Math.min(1.9, 1 + 0.3 * importance(st, i, me)) : 75 * missing; }
    if (mv === 'Rest') { if (missing < 0.45 && !me.status) return 0; return 60 * missing + (me.status && me.status !== 'slp' ? 25 : 0); }
    if (mv === 'Sleep Talk') return me.status === 'slp' && me.slp > 0 ? 70 : -1;
    if (mv === 'Wish') { if (mySide.wish) return 0; const low = st.alive(i).some((p) => p.hp < p.max * 0.6); return low || missing > 0.3 ? 28 : 6; }
    if (mv === 'Protect' || mv === 'Detect') { if (me.protectN > 0) return 0; return (f.status === 'tox' || f.status === 'psn' || f.status === 'brn' || f.seeded || mySide.wish) ? 22 : 2; }
    if (mv === 'Taunt') { if (f.taunt) return 0; return f.set.moves.some((x) => md(x).category === 'Status') ? 26 : 0; }
    if (mv === 'Substitute') { if (me.sub || me.hp <= me.max / 2) return 0; return predIn < me.max / 4 ? 28 : 5; }
    if (mv === 'Haze') return 20 * Object.values(f.boosts).filter((x) => x > 0).reduce((t, x) => t + x, 0);
    if (mv === 'Refresh') return ['brn', 'par', 'psn', 'tox'].includes(me.status) ? 45 : 0;
    if (mv === 'Aromatherapy' || mv === 'Heal Bell') return 20 * st.alive(i).filter((p) => p.status && p.status !== 'slp' || (p.status === 'slp' && !p.rest)).length;
    if (mv === 'Baton Pass') { if (!st.bench(i).length) return 0; const b = Object.values(me.boosts).filter((x) => x > 0).reduce((t, x) => t + x, 0);
      if (!PASS2 || !b) return b ? 18 * b : 0;
      // the boosted teammate's matchup (with what it can use of the boosts) against the passer's own, boosts counted alike
      const t = passTarget(st, i); if (!t) return 0;
      return Math.max(0, 45 * (t.g - matchup(me, f) - 0.3 * usable(me, me.boosts))); } // only when the teammate does better with them
    // trap, then Perish Song, then switch out (the switch is valued in choose): Perish Song on a trapped foe is a sure KO
    if (mv === 'Mean Look' || mv === 'Block' || mv === 'Spider Web') { if (f.trapped) return 0; return me.set.moves.includes('Perish Song') && st.bench(i).length && !f.perish ? 100 : 8; }
    if (mv === 'Perish Song') { if (f.perish || me.perish) return 0; const out = st.bench(i).length > 0; return f.trapped && out ? 95 : out ? 12 : 0; }
    // Destiny Bond when it moves first and the foe is about to KO it: a one-for-one trade (dbV2; before, a faster foe)
    if (mv === 'Destiny Bond') { if (me.dbond) return 0; return (DB2 ? speed(me) > speed(f) : speed(f) > speed(me)) && predIn >= (V4 ? 0.85 : 1) * me.hp ? 80 : 0; }
    // Encore a foe that just used a non-attacking move (setup, recovery, Spikes, status) for a free turn or more
    if (mv === 'Encore') { const lm = f.lastMove; if (!lm || f.encore || !f.set.moves.includes(lm)) return 0; return md(lm).category === 'Status' ? 55 : 0; }
    // Trick a Choice item onto a Pokémon that relies on setup, recovery or status
    if (mv === 'Trick') { if (!['Choice Band', 'Choice Specs'].includes(me.set.item) || ['Choice Band', 'Choice Specs'].includes(f.set.item)) return 0; return f.set.moves.filter((x) => md(x).category === 'Status').length >= 2 ? 45 : 8; }
    // Counter / Mirror Coat: a faster foe's hit of the right kind that it survives, returned double
    if (mv === 'Counter' || mv === 'Mirror Coat') { const h = bestHit(f, me); if (!h.mv || speed(f) <= speed(me)) return 0; const cat = /^Hidden Power/.test(h.mv) || ['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark'].includes(md(h.mv).type) ? 'Special' : 'Physical';
      if (cat !== (mv === 'Counter' ? 'Physical' : 'Special') || h.pct >= 100 * me.hp / me.max) return 0; return 100 * Math.min(1, (2 * h.pct / 100 * me.max) / Math.max(1, f.hp)); }
    return 0;
  }

  // depth 0: the real decision; it first predicts the opponent's choice with the same scoring (depth 1, no noise, no
  // further prediction). If the opponent is predicted to switch, options are valued half against the current Pokémon and
  // half against the predicted switch-in; Pursuit gets its doubled hit on the fleeing Pokémon.
  function choose(st, i, depth = 0, all = false) {
    if (memo.size > 20000) memo = new Map();
    const me = st.act(i), j = 1 - i, f = st.act(j);
    const noise = depth ? 0 : NOISE;
    let incoming = null;
    if (depth === 0 && opts.predict !== false && !f.fainted) {
      const oc = choose(st, j, 1);
      if (oc.type === 'switch') incoming = st.S[j].team[oc.to];
    }
    const PW = 0.5; // weight on the predicted switch
    const cands = [];
    const moves = me.lock && me.set.moves.includes(me.lock) ? [me.lock] : me.set.moves;
    // staying in costs the hit the opponent is predicted to throw this turn (as a share of current HP, same scale as damage
    // dealt), unless this move KOs first or protects; this puts staying and switching in one currency
    const predIn = bestHit(f, me).pct;
    const guard = isWinCon(me) && stoppersLeft(st, i, me) > 0 ? 1.6 : 1; // keep the win condition healthy until its stoppers are gone
    const stayCost = opts.stayCost === false || f.fainted ? 0 : guard * 100 * Math.min(1, ((predIn / 100) * me.max) / Math.max(1, me.hp));
    const firstKO = (mv) => { const m = md(mv); if (!m || m.category === 'Status') return false; const fast = (m.priority || 0) > 0 || speed(me) > speed(f); return fast && frac(f, dmgPct(me, f, mv)) >= 1; };
    for (const mv of moves) {
      // Protect only saves the hit if it works: a repeat Protect fails half the time (or more), so it pays that share of the cost
      // trapped, Protect doesn't save the hit, it only puts it off a turn (it can't switch out afterwards): it pays the full
      // cost, so a trapped Spiker lays Spikes instead of stalling with Protect
      const trappedNow = !st.canSwitch(i) && !f.fainted && opts.trappedProtect !== false;
      const protFail = ['Protect', 'Detect'].includes(mv) ? (trappedNow ? 1 : opts.v3 ? 0 : 1 - 1 / Math.pow(2, me.protectN || 0)) : 1;
      let v = scoreMove(st, i, mv) - (firstKO(mv) ? 0 : stayCost * protFail);
      if (incoming) {
        let vin = scoreMove(st, i, mv, incoming);
        if (mv === 'Pursuit') { const h = dmg(me, f, 'Pursuit', { defenderSide: { isSwitching: 'out' } }); const e = h ? frac(f, h.avg) : 0; vin = 100 * Math.min(1, e) + (e >= 1 ? 40 : 0); }
        v = (1 - PW) * v + PW * vin;
      }
      cands.push({ type: 'move', move: mv, v: v + st.rnd() * noise });
    }
    // moves it may have that haven't been seen (set.extra: { move: share of this Pokémon that show it }, from the bot's set
    // priors): valued like its own moves, only when predicting it (depth > 0), and marked so the prediction can weigh them by
    // how likely it is to have them (src/player_reads.js, opts.extraWeight). The threat estimates (bestHit) don't use them.
    if (depth > 0 && me.set.extra && !me.lock) for (const [mv, share] of Object.entries(me.set.extra)) {
      if (me.set.moves.includes(mv) || !md(mv)) continue;
      const v = scoreMove(st, i, mv) - (firstKO(mv) ? 0 : stayCost);
      cands.push({ type: 'move', move: mv, v, extra: share });
    }
    if (st.canSwitch(i)) {
      const pred = bestHit(f, me);
      let stay = incoming ? (1 - PW) * matchup(me, f) + PW * matchup(me, incoming) : matchup(me, f);
      // a support Pokémon (sleep move or Spikes) that still has its job to do here isn't judged by a damage race alone
      if (LEAD2 && !f.fainted && me.set.moves.some((m) => STATUS[m] === 'slp' || m === 'Spikes')) stay = Math.max(stay, supportLead(me, f, st, i) + 0.5);
      for (const { p: c, k } of st.bench(i)) {
        // the switch-in takes the move the opponent picked against the current Pokémon (its lock if Choice-locked);
        // if the opponent is predicted to switch too, it takes nothing and faces the incoming Pokémon instead
        const taken = pred.mv ? (dmgPct(f, c, pred.mv) / 100) * c.max : 0;
        const hpStay = c.hp - taken - entryCost(st.S[i], c), hpSwap = c.hp - entryCost(st.S[i], c);
        if (hpStay <= 0 && !(opts.v3 && incoming)) continue; // never switch into a hit that KOs the switch-in
        const g = incoming ? (1 - PW) * (hpStay > 0 ? matchup(c, f, hpStay) : -2) + PW * matchup(c, incoming, hpSwap) : matchup(c, f, hpStay);
        let v = 45 * (g - stay) - 18 - (opts.stayCost === false ? 0 : 100 * Math.min(1, taken / Math.max(1, c.hp)) * (incoming ? 1 - PW : 1));
        if (isWinCon(c) && stoppersLeft(st, i, c) === 0 && hpStay > c.max / 2) v += 45; // bring the win condition in once its stoppers are gone
        v += spinOnEntry(st, i, c, incoming || f, incoming ? hpSwap : hpStay); // a spinner coming in to clear its side
        if (me.status && me.set.ability === 'Natural Cure') v += 10;
        if (me.status === 'slp' && !me.set.moves.includes('Sleep Talk')) v += 25;
        if (me.perish && me.perish <= 2) v += 150; // Perish Song: get out before the count runs out
        if (V4) { v += relief(me); if (assigned(c, incoming || f)) v += 25; v += healChance(st, i, c, incoming || f); }
        if (PASS2) v -= 12 * usable(me, me.boosts); // switching out throws its boosts away
        cands.push({ type: 'switch', to: k, v: v + st.rnd() * noise });
      }
    }
    cands.sort((a, b) => b.v - a.v);
    if (all) return cands;
    return cands[0] || { type: 'move', move: me.set.moves[0] };
  }

  function replace(st, i, pass) {
    if (pass && PASS2 && !st.act(i).fainted) { const t = passTarget(st, i); if (t) return t.k; } // Baton Pass: the sim's pass call
    const f = st.act(1 - i);
    let best = null, bv = -1e9;
    for (const { p: c, k } of st.bench(i)) {
      const hpAfter = c.hp - entryCost(st.S[i], c);
      let v = f.fainted ? c.hp / c.max : matchup(c, f, hpAfter) + st.rnd() * 0.05;
      if (isWinCon(c)) v += stoppersLeft(st, i, c) === 0 ? 1.5 : -0.4;
      if (!f.fainted && assigned(c, f)) v += 0.5; // the teammate the plan assigns to this foe
      if (!f.fainted) v += spinOnEntry(st, i, c, f, hpAfter) / 45;
      if (v > bv) { bv = v; best = k; }
    }
    return best;
  }
  // leads: the member with the best expected turn-1 matchup against the opposing lead distribution (UD's lead table,
  // src/leads.js), plus credit for what leads are for: an early Spike (+0.3, with grounded leads in the field) and early sand
  // (+0.15). A little randomness among near-equal leads.
  const fresh = (set) => ({ set, max: sim.maxHP(set), hp: sim.maxHP(set), boosts: {}, status: null, lock: null, sub: 0 });
  // a support lead (opts.leadV2): what it gets done against lead o before it faints, in matchup points. It acts every turn
  // it lives if it's faster, one turn fewer if slower: a sleep move first (1.2 × accuracy, unless o can't sleep or has
  // Sleep Talk), then Spikes layers (0.25 each, against a grounded lead), then Destiny Bond if it moves first (0.5). A
  // damage race calls Smeargle's lead a loss to everything (−1.58 against the usual leads), though Spore + Spikes is its job.
  // In a battle (st, i given) the same reckoning tells whether a support Pokémon should stay in: its HP left, Spikes
  // already down, the Sleep Clause and the foe's status count, and the Spikes are worth it against any grounded foe left.
  function supportLead(me, o, st, i) {
    const hit = bestHit(o, me).pct, tk = hit > 0 ? Math.ceil((100 * me.hp / me.max) / hit) : 6, first = speed(me) > speed(o);
    let acts = Math.min(6, first ? tk : tk - 1), u = 0;
    const slp = me.set.moves.find((m) => STATUS[m] === 'slp');
    const clause = st && st.S[1 - i].sleepCaused && st.S[1 - i].team.some((x) => x.status === 'slp' && !x.rest && !x.fainted);
    if (slp && acts > 0 && !clause && !o.status && !(o.sub > 0) && !V.statusCheck(view(o), 'slp', slp).immune && !o.set.moves.includes('Sleep Talk')) { u += 1.2 * (md(slp).accuracy === true ? 1 : (md(slp).accuracy || 100) / 100); acts--; }
    const layers = st ? 3 - st.S[1 - i].spikes : 3, groundedFoes = st ? st.alive(1 - i).some((x) => grounded(x)) : grounded(o);
    if (me.set.moves.includes('Spikes') && groundedFoes && !(me.taunt > 0)) { const n = Math.min(layers, acts); u += 0.25 * n; acts -= n; }
    if (me.set.moves.includes('Destiny Bond') && first) u += 0.5;
    return u - 0.5; // it still goes down
  }
  function lead(st, i) {
    if (opts.lead === 'random' || !opts.leadField) return Math.floor(st.rnd() * st.S[i].team.length);
    if (opts.lead === 'first') return 0;
    let best = 0, bv = -1e9;
    st.S[i].team.forEach((p, k) => {
      const me = fresh(p.set);
      let v = 0;
      for (const { set, w } of opts.leadField) { const o = fresh(set); const m = matchup(me, o) + (p.set.moves.includes('Spikes') && grounded(o) ? 0.3 : 0); v += w * (LEAD2 ? Math.max(m, supportLead(me, o)) : m); }
      if (p.set.ability === 'Sand Stream') v += 0.15;
      v += st.rnd() * 0.1;
      if (v > bv) { bv = v; best = k; }
    });
    return best;
  }

  return { choose, replace, lead, matchup, matchupX, bestHit, importance, healChance, rank: (st, i) => choose(st, i, 1, true), isWinCon, stoppersLeft, stops, canClear: (st, k) => SW && canClear(st, k), cureFactor: (st, k, p, s) => (SW ? cureFactor(st, k, p, s) : 1) };
}

if (typeof module !== 'undefined') module.exports = { makePlayer }; else window.makePlayer = makePlayer;
