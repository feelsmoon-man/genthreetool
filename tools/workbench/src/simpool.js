// Run simulated games on every CPU core (Node worker_threads). Each worker loads the calc, the engine, the simulator and
// the player once, then plays batches: { a: sets, b: sets, seeds: [...] } → { wins, losses, draws }. Sides alternate by seed
// parity so neither team always plays side 0.
// Usage: const pool = makePool({ workers }); await pool.play(a, b, seeds); pool.close();
// Player (opts.player or PLAYER): 'old', 'nopredict', 'v2', default 'new' (src/player.js with smart leads and prediction),
// or 'reads' (src/player_reads.js on top of the default: options valued against the opponent's likely replies).
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os'), fs = require('fs'), path = require('path');

if (!isMainThread) {
  global.window = {}; new Function('window', fs.readFileSync(path.join(__dirname, '../vendor/smogon-calc.bundle.js'), 'utf8'))(window);
  const SC = window.SmogonCalc, Calc = require('./calc.js'), FIELD = require('./field.js'), D = require(workerData.dataPath), CALCSETS = require('../data/calc-sets-gen3.json');
  const V = require('./vapi.js').create({ SC, D, Calc, FIELD, CALCSETS });
  const sim = require('./sim.js').makeSim(V, D);
  // player options: 'old' = the first player (random leads, no prediction); default = smart leads + switch prediction
  const po = workerData.player === 'old' ? { D, lead: 'random', predict: false } : { D, lead: 'smart', leadField: require('./leads.js').leadField(V, CALCSETS), predict: workerData.player !== 'nopredict', stayCost: workerData.player !== 'v2' };
  const P = require('./player.js').makePlayer(V, sim, po);
  // the reads player (src/player_reads.js): same leads and options, decisions valued against the opponent's likely replies
  const PR = workerData.player === 'reads' ? require('./player_reads.js').makeReadsPlayer(V, sim, po) : null;
  // the strong player (src/player_strong.js): plays each option out for a turn (2 samples) and judges the position
  const PS = require('./player_strong.js').makeStrongPlayer(V, sim, P, { D, depth: 0, rollouts: 2, two: +process.env.TWO || 0, roll2: +process.env.ROLL2 || 2 });
  // plan wins, by the team's stated plan:
  //   'Species'            that member scored 2+ KOs or the final KO (CurseLax: Snorlax sweeps)
  //   { spikes: pct }      your Spikes dealt at least pct% of a Pokémon's HP in total (Spikes stall); sand: true adds sand;
  //                        control: true also needs their Spikes not to have dealt more than yours (TSS: "keep more layers on their side")
  //   { breakers: n, core } members outside the core scored at least n KOs (offensive balance: the attackers broke the team)
  let wallsOf = null, cur = null;
  const kosOf = (x) => Object.values((x && x.KOs) || {}).reduce((t, v) => t + v, 0);
  function planWin(wb, stats, me) {
    const mine = stats[me] || {}, team = (stats.team && stats.team[me]) || {};
    if (typeof wb === 'string') return kosOf(mine[wb]) >= 2 || team.lastKO === wb;
    // { spikes, sand: true }: Spikes and sand together (TSS); control: true adds the article's "keep more layers on their side
    // than yours": you didn't lose the Spikes war (their Spikes didn't deal more damage than yours; 0 vs 0 passes)
    if (wb.spikes != null) {
      const theirs = (stats.team && stats.team[1 - me]) || {};
      if (wb.control && (team.spikesDamage || 0) < (theirs.spikesDamage || 0)) return false;
      return (team.spikesDamage || 0) + (wb.sand ? team.sandDamageDealt || 0 : 0) >= wb.spikes;
    }
    // { enable: n, core }: offensive balance's plan. The opponent's walls are its members that at least half of your
    // attackers (members outside the core) can't hit for 40% of their HP. A plan win: every such wall present is gone, and your
    // attackers then score at least n KOs after the last wall fell (removing the wall enabled the break)
    if (wb.enable != null) {
      const walls = new Set(wallsOf(wb, me)), log = team.koLog || [];
      if (!walls.size) return false;
      let last = -1; for (let n = 0; n < log.length; n++) if (walls.has(log[n][1])) { last = n; walls.delete(log[n][1]); }
      if (walls.size) return false;
      return log.slice(last + 1).filter(([by]) => !wb.core.includes(by)).length >= wb.enable;
    }
    if (wb.breakers != null) return Object.entries(mine).filter(([s]) => !wb.core.includes(s)).reduce((t, [, x]) => t + kosOf(x), 0) >= wb.breakers;
    return false;
  }
  parentPort.on('message', ({ jid, a, b, seeds, strong, winBy, leadA }) => {
    const PP = strong ? PS : (PR || P);
    // winBy: also count "plan wins": wins in which that member scored 2+ KOs or the final KO
    let wins = 0, losses = 0, draws = 0, planWins = 0;
    const fresh = (set) => ({ set, max: sim.maxHP(set), hp: sim.maxHP(set), boosts: {}, status: null, lock: null, sub: 0 });
    const wallCache = new Map();
    wallsOf = (wb, me) => { const mine = me === 0 ? cur[0] : cur[1], theirs = me === 0 ? cur[1] : cur[0];
      const key = mine.map((s) => s.species).join() + '|' + theirs.map((s) => s.species).join(); if (wallCache.has(key)) return wallCache.get(key);
      const atk = mine.filter((s) => !wb.core.includes(s.species)).map(fresh);
      const w = theirs.filter((f) => { const fv = fresh(f); return 2 * atk.filter((a) => P.bestHit(a, fv).pct < 40).length >= atk.length; }).map((f) => f.species);
      wallCache.set(key, w); return w; };
    for (const seed of seeds) {
      const swap = seed % 2 === 1, stats = winBy ? {} : null;
      cur = swap ? [b, a] : [a, b];
      // leadA: force team a's lead (index into a)
      const PA = leadA == null ? PP : Object.assign({}, PP, { lead: () => leadA });
      const r = sim.battle(swap ? b : a, swap ? a : b, swap ? PP : PA, swap ? PA : PP, { seed, stats });
      const me = swap ? 1 : 0;
      if (r.winner === -1) draws++; else if (r.winner === me) { wins++; if (winBy && !r.timeout && planWin(winBy, stats, me)) planWins++; /* a win on HP at the turn cap is no plan win */ } else losses++;
    }
    parentPort.postMessage({ jid, wins, losses, draws, planWins });
  });
}

function makePool(opts = {}) {
  const n = opts.workers || os.cpus().length;
  const dataPath = opts.dataPath || '/home/claude/out/gen3-data.json';
  const workers = [], idle = [], queue = [], pending = new Map(); let jid = 0;
  for (let k = 0; k < n; k++) {
    const w = new Worker(__filename, { workerData: { dataPath, player: opts.player || process.env.PLAYER || 'new' } });
    w.on('message', (m) => { const p = pending.get(m.jid); pending.delete(m.jid); p.resolve(m); idle.push(w); pump(); });
    w.on('error', (e) => { for (const p of pending.values()) p.reject(e); });
    workers.push(w); idle.push(w);
  }
  function pump() { while (idle.length && queue.length) { const w = idle.pop(), job = queue.shift(); w.postMessage(job.msg); } }
  // split the seeds into chunks so all workers stay busy
  function play(a, b, seeds, chunk = 10, strong = false, winBy = null, leadA = null) {
    const parts = [];
    for (let k = 0; k < seeds.length; k += chunk) {
      const msg = { jid: ++jid, a, b, seeds: seeds.slice(k, k + chunk), strong, winBy, leadA };
      parts.push(new Promise((resolve, reject) => { pending.set(msg.jid, { resolve, reject }); queue.push({ msg }); }));
    }
    pump();
    return Promise.all(parts).then((rs) => rs.reduce((t, r) => ({ wins: t.wins + r.wins, losses: t.losses + r.losses, draws: t.draws + r.draws, planWins: t.planWins + (r.planWins || 0) }), { wins: 0, losses: 0, draws: 0, planWins: 0 }));
  }
  function close() { for (const w of workers) w.terminate(); }
  return { play, close, size: n };
}

module.exports = { makePool };
