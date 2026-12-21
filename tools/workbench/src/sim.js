// A simplified Gen 3 (ADV) singles battle simulator, so tempo, momentum, Spikes damage and attrition come out of play
// instead of hand-written rules. Damage comes from the same Smogon calc the rest of the workbench uses (via vapi's hit()).
// Both sides are played by the same heuristic player (makePlayer below): one turn of lookahead from the calcs.
//
// Modeled: switching (and Pursuit on a switch), speed and priority order, accuracy, damage rolls and crits, Choice Band
// lock, Spikes (1–3 layers), Rapid Spin (not through a Ghost), sand from Sand Stream, Leftovers, poison/Toxic/burn/
// paralysis/sleep (Sleep Clause)/freeze, Natural Cure, Intimidate, Arena Trap / Magnet Pull / Shadow Tag / Mean Look,
// Roar/Whirlwind, Haze, boosting moves, recovery moves, Rest, Sleep Talk, Wish, Protect, Substitute, Baton Pass, Taunt,
// Leech Seed, Explosion/Self-Destruct, Focus Punch (fails if hit first), Refresh/Aromatherapy/Heal Bell, Endeavor,
// recoil and drain, secondary status / flinch / stat drops (Serene Grace doubles them).
// Truant (loafs every other turn) is modeled. Also modeled (2026-12-04): Perish Song, Destiny Bond, Encore, Trick, Counter, Mirror Coat. Rain and sun (2026-12-04): Rain Dance / Sunny Day for 5 turns, Drizzle / Drought, Swift Swim / Chlorophyll speed, the
// Water/Fire damage change (in the calc), Thunder always hits in rain and 50% in sun, Sand Stream replacing them. Not modeled: Sandstorm the move, item use beyond
// Leftovers/Choice Band/pinch berries, abilities beyond those listed and the ones the calc handles.
'use strict';

function makeSim(V, D) {
  const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const spc = (n) => D.species[id(n)];
  const mdCache = new Map();
  const md = (n) => { let m = mdCache.get(n); if (!m) { m = D.moves[id(String(n).replace(/^Hidden Power.*/, 'Hidden Power'))] || {}; mdCache.set(n, m); } return m; };
  const BOOSTS = { 'Dragon Dance': { atk: 1, spe: 1 }, 'Calm Mind': { spa: 1, spd: 1 }, 'Swords Dance': { atk: 2 }, 'Agility': { spe: 2 },
    'Curse': { atk: 1, def: 1, spe: -1 }, 'Bulk Up': { atk: 1, def: 1 }, 'Growth': { spa: 1 }, 'Tail Glow': { spa: 2 }, 'Belly Drum': { atk: 6 },
    'Acid Armor': { def: 2 }, 'Iron Defense': { def: 2 }, 'Amnesia': { spd: 2 }, 'Barrier': { def: 2 }, 'Cosmic Power': { def: 1, spd: 1 } };
  const STATUS = { 'Will-O-Wisp': 'brn', 'Toxic': 'tox', 'Thunder Wave': 'par', 'Stun Spore': 'par', 'Glare': 'par',
    'Sleep Powder': 'slp', 'Spore': 'slp', 'Hypnosis': 'slp', 'Lovely Kiss': 'slp', 'Sing': 'slp', 'Grass Whistle': 'slp', 'Poison Powder': 'psn' };
  const HEAL = ['Recover', 'Soft-Boiled', 'Milk Drink', 'Slack Off', 'Moonlight', 'Synthesis', 'Morning Sun'];
  const PHAZE = ['Roar', 'Whirlwind'];
  const SELF_KO = ['Explosion', 'Self-Destruct'];
  // Gen 3: physical or special by type (for Counter / Mirror Coat); Hidden Power counts as special (most ADV Hidden Powers are)
  const SPEC_T = ['Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Psychic', 'Dragon', 'Dark'];
  const PINCH = { 'Salac Berry': 'spe', 'Liechi Berry': 'atk', 'Petaya Berry': 'spa', 'Ganlon Berry': 'def', 'Apicot Berry': 'spd' };

  const types = (p) => spc(p.set.species).types;
  const ab = (p) => p.traced || p.set.ability;
  const grounded = (p) => !types(p).includes('Flying') && ab(p) !== 'Levitate';
  function maxHP(set) {
    const b = spc(set.species).baseStats.hp, iv = (set.ivs && set.ivs.hp != null) ? set.ivs.hp : 31, ev = (set.evs && set.evs.hp) || 0, L = set.level || 100;
    return Math.floor(((2 * b + iv + Math.floor(ev / 4)) * L) / 100) + L + 10;
  }
  // a view of the live Pokémon for the calc: current boosts and status
  const view = (p) => Object.assign({}, p.set, { ability: p.traced || p.set.ability, boosts: p.boosts, status: p.status === 'frz' ? '' : (p.status || '') });
  // fast caches: a small numeric id per set object, damage keyed by ids + the stages and status that matter
  const setIds = new WeakMap(); let nextId = 1;
  const sid = (set) => { let x = setIds.get(set); if (!x) { x = nextId++; setIds.set(set, x); } return x; };
  const dmgCache = new Map(), spdCache = new Map();
  // the weather the calc sees: 'Rain' | 'Sun' | null, set by the battle in progress (synced before every choice and move) and
  // by a player trying out a weather move. Passed to the calc in the field, and applied to speed (Swift Swim / Chlorophyll) here.
  let WX = null; const weather = () => WX, setWeather = (w) => { WX = w || null; };
  const b = (p, k) => p.boosts[k] || 0;
  // HP-based moves (2026-12-19, bot/ladder-2.md: a Kabutops at 11% after Swords Dance swept two ladder games with Flail the
  // engine valued at ~10%). The calc sees every Pokémon at full HP, so Flail and Reversal come out at their weakest power (20).
  // Gen 3 power from p = floor(48 × HP / max HP): 200 (p ≤ 1), 150 (≤ 4), 100 (≤ 9), 80 (≤ 16), 40 (≤ 32), 20. The damage at
  // power 20 is scaled up by power / 20 (slightly high, a few % of max HP at the top powers: the formula's +2 gets scaled too).
  // Endeavor: the target's HP above the user's. sim.setHpMoves(false) turns both off (the old behaviour, for comparisons).
  const FLAIL_BP = (p) => { const x = Math.floor((48 * p.hp) / p.max); return x <= 1 ? 200 : x <= 4 ? 150 : x <= 9 ? 100 : x <= 16 ? 80 : x <= 32 ? 40 : 20; };
  let HPMOVES = true; const setHpMoves = (on) => { HPMOVES = on !== false; };
  function dmg(att, def, mv, fieldOpts) {
    if (HPMOVES && mv === 'Endeavor') {
      if (types(def).includes('Ghost')) return null;
      const x = Math.max(0, def.hp - att.hp) / def.max * 100;
      return x > 0 ? { lo: x, hi: x, avg: x, critAvg: x } : null;
    }
    if (HPMOVES && (mv === 'Flail' || mv === 'Reversal')) {
      const h = dmg0(att, def, mv, fieldOpts); if (!h) return h;
      const k = FLAIL_BP(att) / 20; if (k === 1) return h;
      return Object.assign({}, h, { lo: h.lo * k, hi: h.hi * k, avg: h.avg * k, critAvg: (h.critAvg != null ? h.critAvg : h.avg) * k });
    }
    return dmg0(att, def, mv, fieldOpts);
  }
  function dmg0(att, def, mv, fieldOpts) {
    const st = att.status === 'frz' ? '' : (att.status || '');
    const key = `${sid(att.set)}${att.traced ? '+' + att.traced : ''}|${sid(def.set)}${def.traced ? '+' + def.traced : ''}|${mv}|${b(att, 'atk')},${b(att, 'spa')}|${b(def, 'def')},${b(def, 'spd')}|${st}|${fieldOpts ? 1 : 0}|${WX || ''}`;
    let h = dmgCache.get(key);
    if (h === undefined) {
      // bounded memory: long runs (hundreds of thousands of games) would otherwise grow both caches without limit
      if (dmgCache.size > 200000) dmgCache.clear();
      if (V.cacheSize && V.cacheSize() > 50000) V.clearCache();
      h = V.hit(view(att), view(def), mv, null, WX ? Object.assign({ weather: WX }, fieldOpts || {}) : fieldOpts) || null; dmgCache.set(key, h);
    }
    return h;
  }
  const speed = (p) => { const key = `${sid(p.set)}|${b(p, 'spe')}|${p.status === 'par' ? 1 : 0}|${WX || ''}`; let v = spdCache.get(key); if (v === undefined) { if (spdCache.size > 50000) spdCache.clear(); v = V.speedOf(view(p)); const ab0 = p.traced || p.set.ability; if ((ab0 === 'Swift Swim' && WX === 'Rain') || (ab0 === 'Chlorophyll' && WX === 'Sun')) v *= 2; spdCache.set(key, v); } return v; };

  function newMon(set) {
    const mx = maxHP(set);
    return { set, max: mx, hp: mx, status: null, toxN: 0, slp: 0, boosts: {}, lock: null, taunt: 0, seeded: false, sub: 0,
      protectN: 0, trapped: false, fainted: false, berryUsed: false, lastDmgTaken: 0, perish: 0, dbond: false, encore: null, lastMove: null, lastHit: null };
  }
  function newSide(sets) { return { team: sets.map(newMon), active: 0, spikes: 0, wish: null, sleepCaused: false }; }

  // ---- the battle ----
  function battle(setsA, setsB, playerA, playerB, opts = {}) {
    let seed = opts.seed >>> 0 || 1;
    const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    // opts.resume: continue from a copied state (cloneState) instead of a new battle; opts.turns: play at most this many
    // turns; opts.firstChoices: [choice for side 0, choice for side 1] forced on the first turn played (for lookahead)
    const R0 = opts.resume || null;
    const S = R0 ? R0.S : [newSide(setsA), newSide(setsB)], P = [playerA, playerB];
    const st = { S, turn: R0 ? R0.turn : 0, sand: R0 ? R0.sand : false, rain: R0 ? R0.rain || 0 : 0, sun: R0 ? R0.sun || 0 : 0, log: opts.log ? [] : null, rnd };
    // weather: sand (Sand Stream, lasts while nothing replaces it), rain / sun (turns left; Infinity from Drizzle / Drought).
    // The calc sees it through WX (above), so it's synced before every choice and every move, and restored when the battle ends
    // (rollouts run battles inside a player's choice)
    const wxOuter = WX;
    const syncWx = () => { WX = st.rain ? 'Rain' : st.sun ? 'Sun' : null; }; // sand: chip is the simulator's; Gen 3 sand changes no damage
    const setWx = (w, turns) => { st.sand = w === 'sand'; st.rain = w === 'rain' ? turns : 0; st.sun = w === 'sun' ? turns : 0; syncWx(); };
    const log = (s) => { if (st.log) st.log.push(`T${st.turn}: ${s}`); };
    // optional per-member record of what each Pokémon did (opts.stats: { side: [ { species: {...} } ] } filled in place)
    const REC = opts.stats || null;
    const rec = (i, p, key, sub, n = 1) => { if (!REC) return; const side = REC[i] || (REC[i] = {}); const r = side[p.set.species] || (side[p.set.species] = {}); if (sub == null) r[key] = (r[key] || 0) + n; else { const o = r[key] || (r[key] = {}); o[sub] = (o[sub] || 0) + n; } };
    const act = (i) => S[i].team[S[i].active];
    const foe = (i) => 1 - i;
    const alive = (i) => S[i].team.filter((p) => !p.fainted);
    const bench = (i) => S[i].team.map((p, k) => ({ p, k })).filter((x) => !x.p.fainted && x.k !== S[i].active);
    st.act = act; st.bench = bench; st.alive = alive;

    function damage(i, p, amt, why) {
      if (p.fainted || amt <= 0) return 0;
      const d = Math.min(p.hp, Math.round(amt));
      p.hp -= d; p.lastDmgTaken += d;
      if (why) log(`${p.set.species} loses ${Math.round((100 * d) / p.max)}% (${why})`);
      if (p.hp <= 0) { p.hp = 0; p.fainted = true; log(`${p.set.species} faints`); }
      else if (PINCH[p.set.item] && !p.berryUsed && p.hp <= p.max / 4) { p.berryUsed = true; const k = PINCH[p.set.item]; p.boosts[k] = Math.min(6, (p.boosts[k] || 0) + 1); }
      return d;
    }
    const heal = (p, amt) => { if (!p.fainted) p.hp = Math.min(p.max, p.hp + Math.round(amt)); };
    function canSwitch(i) {
      const me = act(i), f = act(foe(i));
      if (me.fainted) return true;
      if (me.trapped) return false;
      if (f.fainted) return true;
      const fab = ab(f);
      if (fab === 'Shadow Tag') return false;
      if (fab === 'Arena Trap' && grounded(me)) return false;
      if (fab === 'Magnet Pull' && types(me).includes('Steel')) return false;
      return true;
    }
    st.canSwitch = canSwitch;
    function canSwitchFor(j, a) {
      const me = act(j); if (me.fainted) return true; if (me.trapped) return false;
      const aab = ab(a);
      if (aab === 'Shadow Tag') return false;
      if (aab === 'Arena Trap' && grounded(me)) return false;
      if (aab === 'Magnet Pull' && types(me).includes('Steel')) return false;
      return true;
    }
    function switchIn(i, k, passBoosts) {
      const side = S[i], out = act(i);
      if (!out.fainted) {
        if (ab(out) === 'Natural Cure') out.status = null;
        if (out.status === 'tox') out.toxN = 0;
      }
      const keep = passBoosts ? { boosts: out.boosts, sub: out.sub } : null;
      out.traced = null; out.loaf = false; out.cameInOn = null; out.boosts = {}; out.lock = null; out.taunt = 0; out.seeded = false; out.sub = 0; out.protectN = 0; out.trapped = false; out.perish = 0; out.dbond = false; out.encore = null; out.lastMove = null;
      side.active = k; side.team[k].outSince = st.turn;
      const p = act(i);
      if (keep) { p.boosts = Object.assign({}, keep.boosts); p.sub = keep.sub; }
      log(`side ${i} sends ${p.set.species}`);
      if (side.spikes && grounded(p)) { const x = damage(i, p, (p.max * [0, 1 / 8, 1 / 6, 1 / 4][side.spikes]), 'Spikes'); if (REC) { const o = REC.team || (REC.team = [{}, {}]); o[foe(i)].spikesDamage = (o[foe(i)].spikesDamage || 0) + (100 * x) / p.max; } }
      if (p.fainted) return;
      const f = act(foe(i));
      if (p.set.ability === 'Trace' && !f.fainted && ab(f) !== 'Trace') { p.traced = ab(f); log(`${p.set.species} traces ${p.traced}`); }
      if (ab(p) === 'Sand Stream') setWx('sand'); else if (ab(p) === 'Drizzle') setWx('rain', Infinity); else if (ab(p) === 'Drought') setWx('sun', Infinity);
      if (ab(p) === 'Intimidate' && !f.fainted && !['Clear Body', 'Hyper Cutter', 'White Smoke'].includes(ab(f))) f.boosts.atk = Math.max(-6, (f.boosts.atk || 0) - 1);
    }

    function hitFor(att, def, mv, fieldOpts) { return dmg(att, def, mv, fieldOpts); }
    function doHit(i, mv, fieldOpts) {
      const a = act(i), d = act(foe(i)), m = md(mv);
      if (d.fainted) return 0;
      if (mv === 'Endeavor') { if (d.hp > a.hp) { const dmg = d.hp - a.hp; return applyDamage(i, d, dmg, mv); } return 0; }
      const h = hitFor(a, d, mv, fieldOpts);
      if (!h) { log(`${a.set.species}'s ${mv} has no effect`); return 0; }
      const acc = mv === 'Thunder' && st.rain ? 100 : mv === 'Thunder' && st.sun ? 50 : m.accuracy === true ? 100 : m.accuracy || 100;
      if (rnd() * 100 >= acc) { log(`${a.set.species}'s ${mv} misses`); if (['High Jump Kick', 'Jump Kick', 'Hi Jump Kick'].includes(mv)) damage(i, a, Math.min(d.hp, (h.avg / 100) * d.max) / 2, 'crash'); return 0; }
      let pct = h.lo + rnd() * (h.hi - h.lo);
      const fixed = ['Seismic Toss', 'Night Shade'].includes(mv);
      if (!fixed && rnd() < 1 / 16) pct *= 2;
      return applyDamage(i, d, (pct / 100) * d.max, mv);
    }
    function applyDamage(i, d, amt, mv) {
      const a = act(i);
      if (d.sub > 0 && mv !== 'Endeavor') { const x = Math.min(d.sub, Math.round(amt)); d.sub -= x; if (d.sub <= 0) { d.sub = 0; log(`${d.set.species}'s Substitute breaks`); } return 0; }
      const trappedBy = REC && !canSwitchFor(foe(i), a) ? ab(a) : null;
      const dealt = damage(foe(i), d, amt, `${a.set.species}'s ${mv}`);
      if (REC) { rec(i, a, 'damage', null, (100 * dealt) / d.max); if (d.cameInOn && d.cameInOn !== a && dealt > 0) rec(i, d.cameInOn, 'lureDamage', d.set.species, (100 * dealt) / d.max); if (d.fainted) { const o = REC.team || (REC.team = [{}, {}]); o[i].lastKO = a.set.species; (o[i].koLog || (o[i].koLog = [])).push([a.set.species, d.set.species]); rec(i, a, 'KOs', d.set.species); if (trappedBy) rec(i, a, 'trapKOs', d.set.species); if (SELF_KO.includes(mv)) rec(i, a, 'explosionKOs', d.set.species); if (d.cameInOn && d.cameInOn !== a) rec(i, d.cameInOn, 'assists', d.set.species); } }
      const m = md(mv);
      if (m.recoil) damage(i, a, (dealt * m.recoil[0]) / m.recoil[1], 'recoil');
      if (m.drain) heal(a, (dealt * m.drain[0]) / m.drain[1]);
      return dealt;
    }
    function secondary(i, mv, dealt, moveFirst) {
      const a = act(i), d = act(foe(i)), m = md(mv);
      if (!dealt || d.fainted || !m.secondary) return;
      const sec = m.secondary, mult = ab(a) === 'Serene Grace' ? 2 : 1;
      if (rnd() * 100 >= sec.chance * mult) return;
      if (sec.status) inflict(foe(i), d, sec.status, null);
      if (sec.volatileStatus === 'flinch' && moveFirst) d.flinch = true;
      if (sec.boosts && ab(d) !== 'Clear Body') for (const [k, v] of Object.entries(sec.boosts)) d.boosts[k] = Math.max(-6, Math.min(6, (d.boosts[k] || 0) + v));
    }
    function inflict(j, p, s, mv) {
      if (p.fainted || p.status) return false;
      if (p.sub > 0 && mv) return false;
      if (mv && s !== 'psn' && V.statusCheck(view(p), s, mv).immune) return false;
      const ty = types(p);
      if ((s === 'tox' || s === 'psn') && (ty.includes('Poison') || ty.includes('Steel') || ab(p) === 'Immunity')) return false;
      if (s === 'brn' && (ty.includes('Fire') || ab(p) === 'Water Veil')) return false;
      if (s === 'par' && (ab(p) === 'Limber' || (mv === 'Thunder Wave' && ty.includes('Ground')))) return false;
      if (s === 'slp' && ['Insomnia', 'Vital Spirit'].includes(ab(p))) return false;
      if (s === 'frz' && ty.includes('Ice')) return false;
      if (s === 'slp') { if (S[j].sleepCaused && S[j].team.some((x) => x.status === 'slp' && !x.rest && !x.fainted)) return false; p.slp = 1 + Math.floor(rnd() * 4); p.rest = false; S[j].sleepCaused = true; }
      if (s === 'tox') p.toxN = 0;
      p.status = s;
      if (p.set.item === 'Lum Berry' && !p.berryUsed) { p.berryUsed = true; p.status = null; return false; }
      log(`${p.set.species} gets ${s}`);
      return true;
    }

    // run one move; returns nothing. `first`: whether the user moves before the target this turn
    function useMove(i, mv, first, ctx) {
      const a = act(i), dI = foe(i), d = act(dI), m = md(mv);
      if (a.fainted) return;
      syncWx();
      // can it move?
      if (a.status === 'frz') { if (rnd() < 0.2) { a.status = null; } else { log(`${a.set.species} is frozen`); return; } }
      // sleep: slp = turns it still can't act; it wakes and acts on the turn the counter is already 0 (Rest: 2 turns)
      if (a.status === 'slp') {
        if (a.slp > 0) {
          a.slp--;
          if (mv !== 'Sleep Talk') { log(`${a.set.species} is asleep`); return; }
        } else { a.status = null; a.rest = false; if (mv === 'Sleep Talk') return; }
      } else if (mv === 'Sleep Talk') return;
      // Truant: after it acts, it loafs around the next turn (reset when it switches in)
      if (ab(a) === 'Truant') { if (a.loaf) { a.loaf = false; log(`${a.set.species} is loafing around`); return; } a.loaf = true; }
      if (a.flinch) { a.flinch = false; log(`${a.set.species} flinches`); return; }
      if (a.status === 'par' && rnd() < 0.25) { log(`${a.set.species} is fully paralyzed`); return; }
      if (a.encore && a.encore.turns > 0 && a.set.moves.includes(a.encore.move)) mv = a.encore.move; // Encore
      if (a.lock && a.set.moves.includes(a.lock) && mv !== a.lock && mv !== 'Sleep Talk') mv = a.lock; // Choice lock
      if (mv !== 'Destiny Bond') a.dbond = false;
      if (mv === 'Sleep Talk') { const opts2 = a.set.moves.filter((x) => !['Sleep Talk', 'Rest', 'Focus Punch'].includes(x)); if (!opts2.length) return; mv = opts2[Math.floor(rnd() * opts2.length)]; }
      const mm = md(mv);
      if (mv === 'Fake Out' && a.outSince !== st.turn - 1) { log(`${a.set.species}'s Fake Out fails`); return; }
      if (a.taunt > 0 && mm.category === 'Status') { log(`${a.set.species} can't use ${mv} (Taunt)`); return; }
      if (mv === 'Focus Punch' && ctx.hitThisTurn[i]) { log(`${a.set.species} loses focus`); return; }
      if (['Choice Band', 'Choice Specs'].includes(a.set.item)) a.lock = mv;
      if (mv !== 'Protect' && mv !== 'Detect') a.protectN = 0;
      log(`${a.set.species} uses ${mv}`); a.lastMove = mv;
      // protection
      const targetsFoe = mm.target === 'normal' || mm.target === 'allAdjacent' || mm.target === 'allAdjacentFoes' || mm.target === 'any';
      if (targetsFoe && ctx.protected[dI] && [].concat(md(mv).flags || []).includes('protect') && !d.fainted) { log(`${d.set.species} protects itself`); if (SELF_KO.includes(mv)) damage(i, a, a.hp); return; }
      if (mm.category !== 'Status') {
        if (mv === 'Rapid Spin' && types(d).includes('Ghost')) { log('Rapid Spin fails (Ghost)'); if (S[i].spikes) rec(dI, d, 'spinBlocks'); return; }
        if (mv === 'Counter' || mv === 'Mirror Coat') { // twice the physical / special damage taken from the foe this turn
          const want = mv === 'Counter' ? 'Physical' : 'Special', h = a.lastHit;
          if (!h || h.turn !== st.turn || h.cat !== want || d.fainted) { log(`${mv} fails`); return; }
          damage(dI, d, 2 * h.dmg, mv); if (d.fainted && d.dbond && !a.fainted) damage(i, a, a.hp, 'Destiny Bond'); return;
        }
        const fo = ctx.pursuitOnSwitch ? { defenderSide: { isSwitching: 'out' } } : undefined;
        const dealt = doHit(i, mv, fo);
        if (dealt > 0) d.lastHit = { turn: st.turn, cat: /^Hidden Power/.test(mv) || SPEC_T.includes(mm.type) ? 'Special' : 'Physical', dmg: dealt };
        if (d.fainted && d.dbond && !a.fainted) { log(`${d.set.species} took its attacker down with it`); damage(i, a, a.hp, 'Destiny Bond'); }
        if (dealt > 0) ctx.hitThisTurn[dI] = true;
        if (SELF_KO.includes(mv)) damage(i, a, a.hp, 'Explosion');
        if (mv === 'Rapid Spin' && !a.fainted) { if (S[i].spikes) rec(i, a, 'spikesSpun', null, S[i].spikes); S[i].spikes = 0; a.seeded = false; a.trapped = false; }
        if (mm.self && mm.self.boosts && dealt > 0 && !a.fainted) for (const [k, v] of Object.entries(mm.self.boosts)) a.boosts[k] = Math.max(-6, Math.min(6, (a.boosts[k] || 0) + v));
        secondary(i, mv, dealt, first);
        return;
      }
      // status moves
      if (mv === 'Protect' || mv === 'Detect') { const ok = rnd() < 1 / Math.pow(2, a.protectN); a.protectN++; if (ok) ctx.protected[i] = true; return; }
      if (BOOSTS[mv]) { for (const [k, v] of Object.entries(BOOSTS[mv])) a.boosts[k] = Math.max(-6, Math.min(6, (a.boosts[k] || 0) + v)); if (mv === 'Belly Drum') damage(i, a, a.max / 2); return; }
      if (HEAL.includes(mv)) { heal(a, a.max / 2); return; }
      if (mv === 'Rest') { if (a.hp < a.max) { a.hp = a.max; a.status = 'slp'; a.slp = 2; a.rest = true; a.toxN = 0; } return; }
      if (mv === 'Wish') { if (!S[i].wish) S[i].wish = { turns: 2, amt: a.max / 2, by: a }; return; }
      if (mv === 'Rain Dance' || mv === 'Sunny Day') { const w = mv === 'Rain Dance' ? 'rain' : 'sun'; if (st[w]) { log(`${mv} fails`); return; } setWx(w, 5); rec(i, a, 'weather'); return; }
      if (mv === 'Spikes') { if (S[dI].spikes < 3) { S[dI].spikes++; rec(i, a, 'spikesLaid'); } return; }
      if (mv === 'Substitute') { if (a.sub === 0 && a.hp > a.max / 4) { damage(i, a, a.max / 4); a.sub = Math.floor(a.max / 4) + 1; } return; }
      if (mv === 'Haze') { a.boosts = {}; d.boosts = {}; return; }
      if (['Refresh'].includes(mv)) { if (['brn', 'par', 'psn', 'tox'].includes(a.status)) a.status = null; return; }
      if (['Aromatherapy', 'Heal Bell'].includes(mv)) { for (const p of S[i].team) if (!p.fainted) p.status = null; return; }
      if (mv === 'Baton Pass') { ctx.batonPass[i] = true; return; }
      if (mv === 'Destiny Bond') { a.dbond = true; return; }
      if (mv === 'Perish Song') { let any = false; for (const p of [a, d]) if (!p.fainted && !p.perish && ab(p) !== 'Soundproof') { p.perish = 4; any = true; } if (!any) log('Perish Song fails'); return; }
      if (d.fainted) return;
      const acc = mm.accuracy === true ? 100 : mm.accuracy || 100;
      if (rnd() * 100 >= acc) { log(`${mv} misses`); return; }
      if (PHAZE.includes(mv)) { const b = bench(dI); if (b.length && !(ab(d) === 'Suction Cups')) { const pick = b[Math.floor(rnd() * b.length)]; switchIn(dI, pick.k, false); ctx.phazed[dI] = true; rec(i, a, 'phazes'); } return; }
      if (mv === 'Taunt') { if (!d.taunt) d.taunt = 2 + (first ? 0 : 1); return; }
      if (mv === 'Leech Seed') { if (!types(d).includes('Grass') && d.sub === 0) d.seeded = true; return; }
      if (['Mean Look', 'Block', 'Spider Web'].includes(mv)) { d.trapped = true; return; }
      if (mv === 'Encore') { const lm = d.lastMove; if (!lm || d.encore || ['Encore', 'Struggle', 'Transform', 'Mimic', 'Mirror Move'].includes(lm) || !d.set.moves.includes(lm)) { log('Encore fails'); return; } d.encore = { move: lm, turns: 2 + Math.floor(rnd() * 5) }; return; }
      if (mv === 'Trick') { // swap held items (each Pokémon gets its own copy of its set, so other battles are untouched)
        if (ab(d) === 'Sticky Hold' || (!a.set.item && !d.set.item)) { log('Trick fails'); return; }
        const ai = a.set.item, di = d.set.item; a.set = Object.assign({}, a.set, { item: di }); d.set = Object.assign({}, d.set, { item: ai }); a.lock = null;
        if (['Choice Band', 'Choice Specs'].includes(ai) && d.lastMove && d.set.moves.includes(d.lastMove)) d.lock = d.lastMove; return; }
      if (STATUS[mv]) { if (inflict(dI, d, STATUS[mv], mv)) rec(i, a, 'status', STATUS[mv]); return; }
    }

    function endOfTurn() {
      for (const i of [0, 1]) {
        const side = S[i];
        if (side.wish) { side.wish.turns--; if (side.wish.turns <= 0) { const t = act(i), before = t.hp; heal(t, side.wish.amt); if (REC && side.wish.by) rec(i, side.wish.by, 'wishHealed', null, (100 * (t.hp - before)) / t.max); side.wish = null; } }
      }
      for (const i of [0, 1]) {
        const p = act(i); if (p.fainted) continue;
        if (st.sand && !types(p).some((t) => ['Rock', 'Ground', 'Steel'].includes(t))) { damage(i, p, p.max / 16, 'sand'); if (REC) { const o = REC.team || (REC.team = [{}, {}]); for (const k of [0, 1]) if (S[k].team.some((x) => x.set.ability === 'Sand Stream')) o[k].sandDamageDealt = (o[k].sandDamageDealt || 0) + (k !== i ? 100 / 16 : 0); } }
        if (p.fainted) continue;
        if (p.set.item === 'Leftovers') heal(p, p.max / 16);
        if (p.seeded) { const f = act(foe(i)); const x = damage(i, p, p.max / 8, 'Leech Seed'); if (!f.fainted) heal(f, x); }
        if (p.fainted) continue;
        if (p.status === 'psn') damage(i, p, p.max / 8, 'poison');
        if (p.status === 'tox') { p.toxN = Math.min(15, p.toxN + 1); damage(i, p, (p.max * p.toxN) / 16, 'Toxic'); }
        if (p.status === 'brn') damage(i, p, p.max / 8, 'burn');
        if (p.taunt > 0) p.taunt--;
        if (p.encore) { p.encore.turns--; if (p.encore.turns <= 0) p.encore = null; }
      }
      if (st.rain && st.rain !== Infinity && --st.rain === 0) { log('the rain stops'); syncWx(); }
      if (st.sun && st.sun !== Infinity && --st.sun === 0) { log('the sunlight fades'); syncWx(); }
      for (const i of [0, 1]) { const p = act(i); if (p.fainted || !p.perish) continue; p.perish--; if (p.perish === 0) damage(i, p, p.hp, 'Perish Song'); }
    }

    // ---- main loop ----
    // leads: the player picks (first in the list by default)
    syncWx();
    if (!R0) {
    for (const i of [0, 1]) { const k = P[i].lead ? P[i].lead(st, i) : 0; S[i].active = k; S[i].team[k].outSince = 0; }
    // both leads come out together; Intimidate and Sand Stream apply once both are on the field
    for (const i of [0, 1]) { const p = act(i); log(`side ${i} leads ${p.set.species}`); rec(i, p, 'leads'); if (ab(p) === 'Sand Stream') setWx('sand'); else if (ab(p) === 'Drizzle') setWx('rain', Infinity); else if (ab(p) === 'Drought') setWx('sun', Infinity); }
    for (const i of [0, 1]) { const p = act(i), f = act(foe(i)); if (p.set.ability === 'Trace' && ab(f) !== 'Trace') p.traced = f.set.ability; if (p.traced === 'Sand Stream') setWx('sand'); }
    for (const i of [0, 1]) { const p = act(i), f = act(foe(i)); if (ab(p) === 'Intimidate' && !['Clear Body', 'Hyper Cutter', 'White Smoke'].includes(ab(f))) f.boosts.atk = Math.max(-6, (f.boosts.atk || 0) - 1); }
    }
    const MAXT = opts.turns ? st.turn + opts.turns : opts.maxTurns || 300, startTurn = st.turn;
    while (st.turn < MAXT && alive(0).length && alive(1).length) {
      st.turn++;
      for (const i of [0, 1]) for (const p of S[i].team) p.lastDmgTaken = 0;
      syncWx();
      const choice = opts.firstChoices && st.turn === startTurn + 1 ? opts.firstChoices.slice() : [0, 1].map((i) => P[i].choose(st, i));
      syncWx(); // a player's rollouts may have changed it
      // the engine enforces the rules whatever a player asks for: no switching while trapped, only living bench targets
      for (const i of [0, 1]) if (choice[i].type === 'switch' && (!canSwitch(i) || !bench(i).some((x) => x.k === choice[i].to))) choice[i] = { type: 'move', move: act(i).lock || act(i).set.moves[0] };
      const ctx = { protected: [false, false], hitThisTurn: [false, false], batonPass: [false, false], phazed: [false, false], pursuitOnSwitch: false };
      // switches first (faster first); a Pursuit user hits the Pokémon switching out
      const swOrder = [0, 1].filter((i) => choice[i].type === 'switch').sort((x, y) => speed(act(y)) - speed(act(x)));
      for (const i of swOrder) {
        const j = foe(i);
        if (choice[j].type === 'move' && choice[j].move === 'Pursuit' && !act(j).fainted) { ctx.pursuitOnSwitch = true; useMove(j, 'Pursuit', true, ctx); ctx.pursuitOnSwitch = false; choice[j] = { type: 'done' }; }
        if (!act(i).fainted) { switchIn(i, choice[i].to, false); const f = act(foe(i)); if (!act(i).fainted && !f.fainted) { act(i).cameInOn = f; rec(foe(i), f, 'drewIn', act(i).set.species); } } // voluntary switch-in: remember whom it came in on (for assists)
      }
      // moves: priority, then speed (ties random)
      const movers = [0, 1].filter((i) => choice[i].type === 'move');
      const pri = (i) => (md(choice[i].move).priority || 0);
      movers.sort((x, y) => pri(y) - pri(x) || speed(act(y)) - speed(act(x)) || (rnd() < 0.5 ? -1 : 1));
      for (let n = 0; n < movers.length; n++) {
        const i = movers[n];
        if (ctx.phazed[i]) continue; // phazed out before moving
        const before = act(i);
        if (before.fainted) continue;
        useMove(i, choice[i].move, n === 0, ctx);
        if (ctx.batonPass[i] && !act(i).fainted) { const b = bench(i); if (b.length) { const k = P[i].replace(st, i, true); switchIn(i, k, true); } }
      }
      for (const i of [0, 1]) act(i).flinch = false;
      endOfTurn();
      // replace fainted Pokémon (free switches)
      for (const i of [0, 1]) if (act(i).fainted && alive(i).length) { const k = P[i].replace(st, i, false); switchIn(i, k, false); }
      // a replacement can faint to Spikes on entry: keep replacing
      for (let guard = 0; guard < 6; guard++) for (const i of [0, 1]) if (act(i).fainted && alive(i).length) { const k = P[i].replace(st, i, false); switchIn(i, k, false); }
    }
    WX = wxOuter;
    const score = (i) => S[i].team.reduce((t, p) => t + p.hp / p.max, 0);
    const winner = !alive(1).length && alive(0).length ? 0 : !alive(0).length && alive(1).length ? 1 : score(0) > score(1) ? 0 : score(1) > score(0) ? 1 : -1;
    return { winner, turns: st.turn, left: [alive(0).length, alive(1).length], log: st.log, timeout: !opts.turns && st.turn >= MAXT, state: st };
  }

  // a copy of a battle state that a rollout can change freely (sets are shared; everything that changes is copied, Encore's
  // counter included: it's an object, so sharing it let a rollout shorten the real battle's Encore)
  function cloneState(st) {
    const S = st.S.map((side) => {
      const team = side.team.map((p) => Object.assign({}, p, { boosts: Object.assign({}, p.boosts), encore: p.encore ? Object.assign({}, p.encore) : null }));
      return Object.assign({}, side, { team, wish: side.wish ? Object.assign({}, side.wish, { by: null }) : null });
    });
    return { S, turn: st.turn, sand: st.sand, rain: st.rain, sun: st.sun };
  }
  return { battle, cloneState, maxHP, view, speed, dmg, grounded, md, BOOSTS, STATUS, HEAL, PHAZE, SELF_KO, weather, setWeather, setHpMoves };
}

if (typeof module !== 'undefined') module.exports = { makeSim }; else window.makeSim = makeSim;
