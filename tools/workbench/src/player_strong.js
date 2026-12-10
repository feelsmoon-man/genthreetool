// A stronger, slower player: it plays each option out with the simulator instead of scoring it by rules.
// For every legal option (moves, switches) against the opponent's most likely replies (ranked by the fast player in
// src/player.js), it copies the battle, plays that turn with the real mechanics (speed order, accuracy, damage rolls,
// secondary effects, faints and replacements) plus `depth` more turns with the fast player on both sides, and judges the
// resulting position with a state evaluation built for long games:
//   each living Pokémon: its HP share + 0.25 for being alive;
//   status: Toxic −0.25 (−0.12 with recovery), burn −0.10 (−0.25 on a physical attacker), paralysis −0.12, sleep −0.20
//           (not Rest), Leech Seed −0.08;
//   Spikes on your side: per layer, 1/8 · 1/6 · 1/4 of each grounded living Pokémon's HP, expecting ~1.5 more switch-ins each;
//   boosts on the active Pokémon: +0.05 per positive stage (capped), −0.05 per negative;
//   score = mine − theirs.
// Leads and replacements after a faint come from the fast player. Cost: (options × replies × rollouts) short simulations.
'use strict';

function makeStrongPlayer(V, sim, fast, opts = {}) {
  const D = opts.D;
  const REPLIES = opts.replies || 2, ROLL = opts.rollouts || 1, DEPTH = opts.depth == null ? 0 : opts.depth;
  const W = opts.replyWeights || [0.65, 0.35];
  const HEAL = sim.HEAL;
  const physical = (set) => { const b = D.species[String(set.species).toLowerCase().replace(/[^a-z0-9]/g, '')].baseStats; return b.atk >= b.spa; };
  const healer = (set) => set.moves.some((m) => HEAL.includes(m) || m === 'Rest' || m === 'Wish');
  const layerFrac = [0, 1 / 8, 1 / 6, 1 / 4];
  function sideValue(st, k) {
    const side = st.S[k];
    let v = 0;
    // layers this side can spin away are worth less (see canClear in src/player.js)
    const clearable = opts.spinWar !== false && fast.canClear ? fast.canClear(st, k) : false;
    for (const p of side.team) {
      if (p.fainted) continue;
      v += p.hp / p.max + 0.25;
      const cf = p.status && fast.cureFactor && opts.spinWar !== false ? fast.cureFactor(st, k, p, p.status) : 1; // curable status costs less
      if (p.status === 'tox') v -= cf * (healer(p.set) ? 0.12 : 0.25);
      else if (p.status === 'brn') v -= cf * (physical(p.set) ? 0.25 : 0.1);
      else if (p.status === 'par') v -= cf * 0.12;
      else if (p.status === 'slp' && !p.rest) v -= 0.2;
      if (p.seeded) v -= 0.08;
      if (side.spikes && sim.grounded(p)) v -= 1.5 * layerFrac[side.spikes] * (clearable ? 0.4 : 1);
    }
    // win conditions: credit for its health and for each of its stoppers already gone
    if (fast.isWinCon && opts.winCon !== false) for (const p of side.team) {
      if (p.fainted || !fast.isWinCon(p)) continue;
      const foes = st.S[1 - k].team.filter((f) => !f.fainted), left = foes.filter((f) => fast.stops ? fast.stops(p, f) : false).length;
      v += 0.3 * (p.hp / p.max) + (foes.length ? 0.6 * (1 - left / Math.max(1, foes.length)) : 0.6);
      // with its stoppers gone, the win condition in play and boosted is close to a won game
      if (left === 0 && p === side.team[side.active]) { v += 0.2; for (const [s2, x] of Object.entries(p.boosts)) if (x > 0 && s2 !== 'spe') v += 0.25 * Math.min(x, 4); }
    }
    const a = side.team[side.active];
    // an active sleeper (Rest included) gives the opponent free turns: charge the hits it will take before it can act
    if (a && !a.fainted && a.status === 'slp' && opts.sleepCost !== false) {
      const f = st.S[1 - k].team[st.S[1 - k].active];
      if (f && !f.fainted && fast.bestHit) { const turns = Math.max(0, a.slp || 0); v -= Math.min(a.hp / a.max, turns * fast.bestHit(f, a).pct / 100); }
    }
    if (a && !a.fainted) for (const x of Object.values(a.boosts)) v += x > 0 ? 0.05 * Math.min(x, 4) : 0.05 * x;
    return v;
  }
  // position: who has the better matchup on the field right now (src/player.js matchup, roughly -2..2 each way). Without it
  // a one-turn rollout sees only HP and status, so it rarely switches to a better matchup or lures a wall in.
  const POS = opts.position == null ? 0 : opts.position; // off: 0.05 / 0.15 / 0.40 lost 47% / 44% / 26% of same-team duels
  function position(st, i) {
    const a = st.S[i].team[st.S[i].active], f = st.S[1 - i].team[st.S[1 - i].active];
    if (!POS || !a || !f || a.fainted || f.fainted || !fast.matchup) return 0;
    return POS * Math.max(-2, Math.min(2, fast.matchup(a, f) - fast.matchup(f, a))) / 2;
  }
  const evaluate = (st, i) => sideValue(st, i) - sideValue(st, 1 - i) + position(st, i);

  function legal(st, i) {
    const me = st.act(i), out = [];
    const moves = me.lock && me.set.moves.includes(me.lock) ? [me.lock] : me.set.moves;
    for (const mv of moves) out.push({ type: 'move', move: mv });
    if (st.canSwitch(i)) for (const { k } of st.bench(i)) out.push({ type: 'switch', to: k });
    return out;
  }
  let seedCounter = 1;
  // two-turn lookahead (opts.two = number of own follow-ups tried): after the first turn, try my best few options
  // (by the fast player's ranking, always including my best switch) against the opponent's two likeliest replies, and
  // keep the best follow-up. This is what finds lines like "Zapdos in, they bring Blissey in, I go to Heracross".
  const TWO = opts.two || 0, W2 = [0.55, 0.3, 0.15], ROLL2 = opts.roll2 || 1;
  function second(st1, i) {
    const j = 1 - i;
    if (!st1.alive(0).length || !st1.alive(1).length) return evaluate(st1, i);
    const rk = fast.rank(st1, i); const mine2 = rk.slice(0, TWO);
    const sw = rk.find((x) => x.type === 'switch'); if (sw && !mine2.includes(sw)) mine2.push(sw);
    const opp2 = fast.rank(st1, j).slice(0, 2), w = W.slice(0, opp2.length), wt = w.reduce((a, b) => a + b, 0) || 1;
    if (!mine2.length) return evaluate(st1, i);
    let best = -1e9;
    for (const a2 of mine2) {
      let v = 0;
      if (!opp2.length) { const r = sim.battle(null, null, fast, fast, { resume: sim.cloneState(st1), turns: 1, firstChoices: i === 0 ? [a2, { type: 'move', move: st1.act(j).set.moves[0] }] : [{ type: 'move', move: st1.act(j).set.moves[0] }, a2], seed: (seedCounter++ * 2654435761) >>> 0 }); v = evaluate(r.state, i); }
      opp2.forEach((b2, n) => {
        for (let s = 0; s < ROLL2; s++) {
          const r = sim.battle(null, null, fast, fast, { resume: sim.cloneState(st1), turns: 1, firstChoices: i === 0 ? [a2, b2] : [b2, a2], seed: (seedCounter++ * 2654435761) >>> 0 });
          v += (w[n] / wt) * evaluate(r.state, i) / ROLL2;
        }
      });
      if (v > best) best = v;
    }
    return best;
  }
  function choose(st, i) {
    const j = 1 - i;
    const mine = legal(st, i);
    if (mine.length === 1) return mine[0];
    const ranked = fast.rank(st, j);
    const replies = ranked.slice(0, REPLIES);
    // two-turn mode: also consider the opponent's best switch (the move that brings a wall in on a lure)
    if (TWO && opts.twoOppSwitch !== false) { const sw = ranked.find((x) => x.type === 'switch'); if (sw && !replies.includes(sw)) replies.push(sw); }
    const ws = (TWO ? W2 : W).slice(0, replies.length), wt = ws.reduce((a, b) => a + b, 0);
    let best = mine[0], bv = -1e9;
    for (const a of mine) {
      let v = 0;
      replies.forEach((b, n) => {
        let acc = 0;
        for (let r = 0; r < ROLL; r++) {
          const state = sim.cloneState(st);
          const first = i === 0 ? [a, b] : [b, a];
          const res = sim.battle(null, null, fast, fast, { resume: state, turns: 1 + DEPTH, firstChoices: first, seed: (seedCounter++ * 2654435761) >>> 0 });
          acc += TWO ? second(res.state, i) : evaluate(res.state, i);
        }
        v += (ws[n] / wt) * (acc / ROLL);
      });
      if (v > bv) { bv = v; best = a; }
    }
    return best;
  }
  return { choose, replace: fast.replace, lead: fast.lead, rank: fast.rank, evaluate };
}

if (typeof module !== 'undefined') module.exports = { makeStrongPlayer }; else window.makeStrongPlayer = makeStrongPlayer;
