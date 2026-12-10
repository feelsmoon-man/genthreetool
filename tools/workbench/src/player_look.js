// Look-ahead player (2026-12-09): the reads player (src/player_reads.js) chooses from a shortlist, and each option on it is
// played out a few turns with the simulator against the opponent's likely replies, so consequences beyond the next turn
// count: a sweeper's boosts, Toxic and Leech Seed adding up, Rest's sleep turns, a Pokémon kept healthy for a later threat.
// The bot lost its long games to stronger players because the reads player only looks one turn ahead (bot/ladder-1.md).
//   shortlist   the reads player's top `options` (default 4), plus its best switch if none is on it;
//   replies     the reads player's prediction of the opponent, its top `replies` (default 4), renormalized;
//   rollout     for each option × reply: copy the battle, play that turn with the real mechanics, then `depth` more turns
//               (default 1) with the base player on both sides, `rollouts` times (default 3) with different damage rolls;
//   judgment    the end position, by the long-game evaluation in src/player_strong.js (HP, Pokémon alive, status, Spikes,
//               boosts, win condition and its stoppers), × 100, plus `blend` (default 0.3) × the reads player's own value.
// Cost: options × replies × rollouts × (1 + depth) simulated turns per decision (4 × 4 × 3 × 2 = 96 by default); ~20 ms.
// Tests (2026-12-09), against the same bot without look-ahead, sides swapped, 360 games each:
//   own simulator, full knowledge of both teams (test duel, 24 tournament teams): depth 1 77.7%, depth 3 73.4%, depth 5 70.1%
//   Showdown's simulator (bot/local_test.js, gyarados / regirock / ludicolo teams, guessed foe sets as on the ladder):
//     depth 0 47.5%, depth 1 54.4%, depth 1 + blend 1.5 51.1%, depth 1 × 3 rollouts 57.5%, × 6 56.7%, depth 2 × 3 52.8%
'use strict';

function makeLookPlayer(V, sim, opts = {}) {
  const { makeReadsPlayer } = require('./player_reads.js');
  const { makePlayer } = require('./player.js');
  const { makeStrongPlayer } = require('./player_strong.js');
  const reads = opts.reads || makeReadsPlayer(V, sim, opts);
  const fast = makePlayer(V, sim, Object.assign({}, opts, { noise: 0 }));
  const judge = makeStrongPlayer(V, sim, fast, { D: opts.D, position: 0 });
  const K = opts.options || 4, R = opts.replies2 || 4, DEPTH = opts.depth == null ? 1 : opts.depth, ROLL = opts.rollouts || 3;
  const BLEND = opts.blend == null ? 0.3 : opts.blend;
  let seedCounter = 7;
  // the battle state the simulator resumes from: the live state's sides and weather (the bot's state carries extra helpers)
  const resumable = (st) => sim.cloneState({ S: st.S, turn: st.turn || 0, sand: st.sand, rain: st.rain, sun: st.sun });

  function rank(st, i) {
    const j = 1 - i, me = st.act(i), f = st.act(j);
    const cands = reads.rank(st, i);
    if (f.fainted || cands.length <= 1 || opts.look === false) return cands;
    const short = cands.slice(0, K);
    const sw = cands.find((c) => c.type === 'switch'); if (sw && !short.includes(sw)) short.push(sw);
    const reps = reads.replies(st, j).slice(0, R), pt = reps.reduce((t, r) => t + r.p, 0) || 1;
    const lockedFoe = f.lock && f.set.moves.includes(f.lock);
    for (const c of short) {
      let v = 0;
      for (const r of reps) {
        // a reply the simulator can't play (a move outside its set: set.extra) is played as its best known attack
        const rr = r.type === 'move' && !f.set.moves.includes(r.move) ? { type: 'move', move: lockedFoe ? f.lock : (fast.bestHit(f, me).mv || f.set.moves[0]) } : { type: r.type, move: r.move, to: r.to };
        let acc = 0;
        for (let k = 0; k < ROLL; k++) {
          const first = i === 0 ? [{ type: c.type, move: c.move, to: c.to }, rr] : [rr, { type: c.type, move: c.move, to: c.to }];
          const res = sim.battle(null, null, fast, fast, { resume: resumable(st), turns: 1 + DEPTH, firstChoices: first, seed: (seedCounter++ * 2654435761) >>> 0 });
          acc += judge.evaluate(res.state, i);
        }
        v += (r.p / pt) * acc / ROLL;
      }
      c.look = v; c.v = 100 * v + BLEND * c.v; if (opts.count) opts.count.n++;
    }
    // options off the shortlist keep their place below it
    const rest = cands.filter((c) => !short.includes(c)), lo = Math.min(...short.map((c) => c.v));
    for (const c of rest) c.v = Math.min(c.v, lo - 1);
    return short.sort((a, b) => b.v - a.v).concat(rest.sort((a, b) => b.v - a.v));
  }
  function choose(st, i) { const r = rank(st, i); return r[0] || reads.choose(st, i); }
  return Object.assign({}, reads, { choose, rank, replies: reads.replies, reads });
}

if (typeof module !== 'undefined') module.exports = { makeLookPlayer };
