// "Think like vapicuno": team reasoning built from his named teambuilding moves (see reference/vapicuno-offense-guide.md).
// Everything is computed from the sets, the Gen 3 data, Smogon's damage calculator and the ladder field. No guessing.
// Usage: const V = Vapi.create({ SC, D, Calc, FIELD }); const a = V.analyze(teamSets); V.report(a)
'use strict';
const Vapi = (() => {
  // ---- tunable thresholds (all in % of the target's max HP) ----
  const DEFAULTS = {
    safeSwitchMax: 50,  // a switch-in is "safe" if the strongest expected hit does at most this (max roll)
    wallAvg: 15,        // below this average, you're walled
    breakAvg: 45,       // at or above this average, you're breaking it
    pivotMax: 35,       // you can pivot into a threat if its strongest hit does at most this (max roll)
    overloadChip: 20,   // a teammate counts toward overloading a wall if it does at least this per hit
    overloadSum: 70,    // combined chip that cracks a wall facing several of your threats
    overloadMinUsage: 5,
    sandUsage: 50,      // on the ladder, assume sand is up if Tyranitar is on at least this % of teams
    spikesUsage: 40,    // on the ladder, assume one layer of Spikes on your side if Spikes users add up to this % of teams
    expectedPct: 60,    // opponents plan around moves carried by at least this % of a Pokémon's sets
  };
  const BOOSTS = {
    'Dragon Dance': { atk: 1, spe: 1 }, 'Calm Mind': { spa: 1, spd: 1 }, 'Swords Dance': { atk: 2 }, 'Agility': { spe: 2 },
    'Curse': { atk: 1, def: 1, spe: -1 }, 'Bulk Up': { atk: 1, def: 1 }, 'Growth': { spa: 1 }, 'Tail Glow': { spa: 2 }, 'Belly Drum': { atk: 6 },
  };
  const SLOW = ['Calm Mind', 'Curse', 'Bulk Up', 'Growth']; // judged after two uses; fast boosters after one
  const SLEEP = ['Sleep Powder', 'Spore', 'Hypnosis', 'Lovely Kiss', 'Sing', 'Grass Whistle', 'Yawn'];
  const RECOVERY = ['Recover', 'Soft-Boiled', 'Rest', 'Milk Drink', 'Slack Off', 'Moonlight', 'Synthesis', 'Morning Sun', 'Wish'];
  const PHAZE = ['Roar', 'Whirlwind', 'Haze'];
  const SELF_KO = ['Explosion', 'Self-Destruct'];
  const DISRUPT = {
    Sleep: (s) => s.moves.some((m) => SLEEP.includes(m)),
    Explosion: (s) => s.moves.some((m) => [...SELF_KO, 'Destiny Bond', 'Memento'].includes(m)),
    Taunt: (s) => s.moves.includes('Taunt'),
    Toxic: (s) => s.moves.includes('Toxic'),
    Paralysis: (s) => s.moves.some((m) => ['Thunder Wave', 'Stun Spore', 'Glare', 'Body Slam'].includes(m)),
    Burn: (s) => s.moves.includes('Will-O-Wisp'),
    Phazing: (s) => s.moves.some((m) => PHAZE.includes(m)),
    Spikes: (s) => s.moves.includes('Spikes'),
    'Rapid Spin': (s) => s.moves.includes('Rapid Spin'),
    Trapping: (s) => ['Magnet Pull', 'Arena Trap', 'Shadow Tag'].includes(s.ability) || s.moves.some((m) => ['Mean Look', 'Block', 'Spider Web'].includes(m)),
    Wish: (s) => s.moves.includes('Wish'),
    'Heal Bell / Aromatherapy': (s) => s.moves.some((m) => ['Aromatherapy', 'Heal Bell'].includes(m)),
    Intimidate: (s) => s.ability === 'Intimidate',
    Priority: (s) => s.moves.some((m) => ['Mach Punch', 'Extreme Speed', 'Quick Attack', 'Fake Out'].includes(m)),
    'Leech Seed': (s) => s.moves.includes('Leech Seed'),
    'Baton Pass': (s) => s.moves.includes('Baton Pass'),
    Substitute: (s) => s.moves.includes('Substitute'),
    Setup: (s) => s.moves.some((m) => BOOSTS[m]),
  };
  const BACKBONES = [
    { name: 'SkarmPert (TSS)', members: ['Skarmory', 'Swampert', 'Tyranitar'], note: 'weak to Fire/Grass, Toxic, offensive Waters' },
    { name: 'Mono-Water / MiloDugDol', members: ['Milotic', 'Suicune', 'Starmie', 'Claydol', 'Dugtrio'], note: 'weak to hard STAB, Ice/Electric, CM, Snorlax; Explosion; often no Ice Beam' },
    { name: 'Blissey', members: ['Blissey', 'Skarmory'], note: 'weak to Fighting and bulky physicals, RestTalk Suicune, offensive Pert' },
    { name: 'Distributed special walls', members: ['Zapdos', 'Celebi', 'Jirachi'], note: 'weak to Fire/Ice, offensive CM, offensive Starmie/Suicune, DD Mence' },
    { name: 'Physical walls (TTar / Meta / Lax / Blissey)', members: ['Tyranitar', 'Metagross', 'Snorlax', 'Blissey'], note: 'what DD and CM users both get stopped by' },
    { name: 'Hoverers', members: ['Salamence', 'Gengar', 'Gyarados', 'Zapdos', 'Moltres', 'Claydol', 'Flygon', 'Aerodactyl'], note: 'easy to chip, hard to remove; Pursuit-able; weak to Starmie' },
  ];
  const WISHERS = ['Jirachi', 'Blissey', 'Salamence'];
  // status moves and what they inflict (Body Slam / secondary effects are not counted)
  const STATUS = { 'Will-O-Wisp': 'brn', 'Toxic': 'tox', 'Thunder Wave': 'par', 'Stun Spore': 'par', 'Glare': 'par', 'Leech Seed': 'seed' };
  for (const m of SLEEP) STATUS[m] = 'slp';
  const ST_NAME = { brn: 'burn', par: 'paralysis', tox: 'Toxic', slp: 'sleep', seed: 'Leech Seed' };
  // reliable recovery heals about half (Rest heals all but costs two turns, so it's treated the same)
  const RECOVER_HALF = ['Recover', 'Soft-Boiled', 'Milk Drink', 'Slack Off', 'Moonlight', 'Synthesis', 'Morning Sun', 'Wish', 'Rest'];
  const CURES = ['Natural Cure', 'Shed Skin'];

  function create({ SC, D, Calc, FIELD, OPP, CALCSETS }, opts = {}) {
    const T = Object.assign({}, DEFAULTS, opts);
    const GEN = SC.Generations.get(3);
    const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const sp = (name) => D.species[id(name)];
    const blankIVs = () => ({ hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 });
    const evArr = (a) => ({ hp: a[0], atk: a[1], def: a[2], spa: a[3], spd: a[4], spe: a[5] });
    const mkSet = (fm) => {
      const hp = fm.moves.find((m) => /^Hidden Power /.test(m));
      return { species: fm.name, item: fm.item, ability: fm.ability, nature: fm.nature, level: 100, evs: evArr(fm.evs),
        ivs: hp ? Object.assign(blankIVs(), D.hpIVs[hp.replace('Hidden Power ', '')] || {}) : blankIVs(),
        moves: fm.moves.map((m) => (/^Hidden Power /.test(m) ? 'Hidden Power' : m)), boosts: {}, status: '' };
    };
    // primary field = the set opponents expect; variants = common second sets (for threats and stoppers)
    const isAttack = (m) => { const md = D.moves[id(m.replace(/^Hidden Power.*/, 'Hidden Power'))]; return md && md.category !== 'Status'; };
    function expectedSet(fm) {
      const set = mkSet(fm), pct = (FIELD.movePct || {})[fm.name];
      if (!pct) return set;
      const attacks = fm.moves.map((m, i) => ({ m: set.moves[i], pct: pct[i] })).filter((x) => isAttack(x.m)).sort((a, b) => b.pct - a.pct);
      let sure = attacks.filter((x) => x.pct >= T.expectedPct);
      if (!sure.length) sure = attacks.slice(0, 1);
      return Object.assign({}, set, { moves: sure.map((x) => x.m) });
    }
    // the ladder decides what opponents EXPECT from you; the field is who you face (the ladder, or one opposing team)
    const ladder = FIELD.mons.map((fm) => ({ name: fm.name, usage: fm.usage, primary: true, set: mkSet(fm), expected: expectedSet(fm) }));
    const expectedBy = Object.fromEntries(ladder.map((f) => [f.name, f.expected]));
    const field = OPP ? OPP.map((s) => ({ name: s.species, usage: 100 / OPP.length, primary: true, set: s, expected: s })) : ladder;
    const fieldBy = Object.fromEntries(field.map((f) => [f.name, f]));
    const variants = (OPP ? [] : FIELD.variants || []).filter((v) => fieldBy[v.name]).map((v) => ({
      name: `${v.name} (${v.label})`, usage: fieldBy[v.name].usage * v.share, primary: false, set: mkSet(v) }));
    const fieldAll = field.concat(variants);
    // a variant's usage is a share of its species' usage, not extra: the main entry keeps what the variants don't take
    for (const f of fieldAll) f.own = f.primary ? Math.max(0, f.usage - variants.filter((v) => v.name.startsWith(f.name + ' (')).reduce((t, v) => t + v.usage, 0)) : f.usage;
    const entryBy = Object.fromEntries(fieldAll.map((f) => [f.name, f]));
    // extra threat sets: Smogon's analysis sets (from the damage calc) for every Pokémon in the field, minus ones already covered.
    // Used only by the threat check (not usage-weighted: they are sets worth preparing for, not frequencies).
    const STATK = { hp: 'hp', at: 'atk', df: 'def', sa: 'spa', sd: 'spd', sp: 'spe' };
    const fromCalc = (species, cs) => {
      const evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ivs = blankIVs();
      for (const [k, v] of Object.entries(cs.evs || {})) evs[STATK[k]] = v;
      for (const [k, v] of Object.entries(cs.ivs || {})) ivs[STATK[k]] = v;
      const hpm = cs.moves.find((m) => /^Hidden Power /.test(m));
      if (hpm && !cs.ivs) Object.assign(ivs, D.hpIVs[hpm.replace('Hidden Power ', '')] || {});
      return { species, item: cs.item || '', ability: cs.ability || '', nature: cs.nature || 'Serious', level: cs.level || 100, evs, ivs,
        moves: cs.moves.map((m) => (/^Hidden Power /.test(m) ? 'Hidden Power' : m)), boosts: {}, status: '' };
    };
    const sameMoves = (a, b) => a.moves.slice().sort().join() === b.moves.slice().sort().join();
    const calcThreats = OPP || !CALCSETS ? [] : field.flatMap((f) => Object.entries((CALCSETS.sets || {})[f.name] || {})
      .map(([n, cs]) => ({ name: `${f.name} (${n.replace(/^OU /, '')})`, usage: f.usage, primary: false, calc: true, set: fromCalc(f.name, cs) }))
      .filter((t) => !fieldAll.some((x) => x.set.species === t.set.species && sameMoves(x.set, t.set))));
    const threatSets = fieldAll.concat(calcThreats);
    const totalUsage = field.reduce((s, f) => s + f.usage, 0);
    let party = []; // the team being analyzed (Gen 3 Beat Up uses it)

    function mon(set, boosts) {
      const b = Object.assign({}, set.boosts || {}, boosts || {});
      for (const k of Object.keys(b)) if (!b[k]) delete b[k];
      return new SC.Pokemon(GEN, sp(set.species).name, {
        level: set.level || 100, item: set.item || undefined, ability: set.ability || undefined, nature: set.nature,
        evs: Object.assign({}, set.evs), ivs: Object.assign({}, set.ivs), boosts: b, status: set.status || '',
      });
    }
    function move(set, name, extra = {}) {
      if (name === 'Hidden Power') { const hp = Calc.hiddenPower(set.ivs); return new SC.Move(GEN, `Hidden Power ${hp.type}`, Object.assign({ overrides: { bp: hp.power } }, extra)); }
      return new SC.Move(GEN, name, extra);
    }
    // Gen 3 Beat Up: one typeless 10 BP hit per healthy party member, using that member's BASE Attack and the target's BASE Defense
    // (pokeemerald: baseAtk * 10 * (2*level/5 + 2) / baseDef / 50 + 2, then the 85–100% roll). Smogon's calc models it as one hit.
    function beatUp(att, def) {
      const members = party.length ? party : [att];
      const bDef = sp(def.species).baseStats.def;
      let lo = 0, hi = 0;
      for (const m of members) {
        const L = m.level || 100;
        const base = Math.floor(Math.floor((sp(m.species).baseStats.atk * 10 * (Math.floor((2 * L) / 5) + 2)) / bDef) / 50) + 2;
        lo += Math.floor((base * 85) / 100); hi += base;
      }
      const max = mon(def).maxHP();
      const avg = (50 * (lo + hi)) / max;
      const n = Math.ceil(max / ((lo + hi) / 2));
      return { move: 'Beat Up', lo: (100 * lo) / max, hi: (100 * hi) / max, avg, ko: { n, chance: 0, text: `about a ${n}HKO (Gen 3 Beat Up, ${members.length} hits)` }, note: 'gen3 beat up' };
    }
    // battle environment, set per analysis: sand (1/16 a turn to non-Rock/Ground/Steel) and Spikes layers on each side
    const env = { weather: null, spikesOnThem: 0, spikesOnMe: 0 };
    const SPIKE_PCT = [0, 12.5, 100 / 6, 25];
    const grounded = (set) => !sp(set.species).types.includes('Flying') && set.ability !== 'Levitate';
    // layers can be fractional (expected layers): interpolate 0 → 1/8 → 1/6 → 1/4
    const spikesCost = (set, layers) => { if (!layers || !grounded(set)) return 0; const L = Math.min(3, layers), i = Math.floor(L); return i >= 3 ? 25 : SPIKE_PCT[i] + (SPIKE_PCT[i + 1] - SPIKE_PCT[i]) * (L - i); };
    const sandChip = (set) => (env.weather === 'Sand' && !sp(set.species).types.some((t) => ['Rock', 'Ground', 'Steel'].includes(t)) ? 6.25 : 0);
    const likely2HKO = (h) => h && (h.ko.n === 1 || (h.ko.n === 2 && h.ko.chance >= 0.5));
    const isOHKO = (h) => h && h.ko.n === 1 && h.ko.chance >= 0.5;
    const accOf = (name) => { const md = D.moves[id(name)]; return !md || md.accuracy === true ? 100 : md.accuracy; };
    const moveData = (name) => D.moves[id(String(name).replace(/^Hidden Power.*/, 'Hidden Power'))] || {};
    const priorityOf = (name) => moveData(name).priority || 0;
    const ppOf = (name) => Math.floor((moveData(name).pp || 0) * 8 / 5); // with PP Ups
    // contact punishers (Gen 3 chances)
    const CONTACT_AB = { Static: '33% par', 'Flame Body': '33% brn', 'Poison Point': '33% psn', 'Effect Spore': '10% slp/par/psn', 'Rough Skin': '1/16 recoil' };
    // secondary effects worth a label; Serene Grace doubles the chance
    function secondaryTag(att, name) {
      const sec = moveData(name).secondary; if (!sec || !sec.chance) return null;
      const ch = Math.min(100, sec.chance * (att.ability === 'Serene Grace' ? 2 : 1));
      if (sec.status) return { text: `${ch}% ${sec.status}`, status: sec.status, chance: ch };
      if (sec.volatileStatus === 'flinch') return { text: `${ch}% flinch`, chance: ch };
      if (sec.boosts) return { text: `${ch}% ${Object.keys(sec.boosts).map((k) => `${k.toUpperCase()} ${sec.boosts[k] > 0 ? '+' : '−'}`).join(' ')}`, chance: ch };
      if (sec.self && sec.self.boosts) return { text: `${ch}% own ${Object.keys(sec.self.boosts).map((k) => `${k.toUpperCase()} +`).join(' ')}`, chance: ch };
      return null;
    }
    const calcCache = new Map();
    // one attack. avg = EXPECTED damage per attempt: average roll, plus crits (1/16, ×2, ignoring the defender's boosts),
    // × accuracy, × 3/4 if the attacker is paralyzed. lo/hi are raw non-crit rolls; ko is Smogon's (with sand/Leftovers).
    function hit(att, def, moveName, attBoosts, fieldOpts) {
      if (moveName === 'Beat Up') return beatUp(att, def);
      const key = JSON.stringify([att, def, moveName, attBoosts || null, fieldOpts || null, env.weather]);
      if (calcCache.has(key)) return calcCache.get(key);
      let out = null;
      try {
        const mv = move(att, moveName);
        if (mv.category !== 'Status') {
          const r = SC.calculate(GEN, mon(att, attBoosts), mon(def), mv, new SC.Field(Object.assign({ gameType: 'Singles' }, env.weather ? { weather: env.weather } : {}, fieldOpts || {})));
          const [lo, hi] = r.range(), max = r.defender.maxHP();
          let ko = { n: 0, chance: 0, text: '' };
          try { const k = r.kochance(); ko = { n: k.n || 0, chance: k.chance || 0, text: k.text || '' }; } catch (e) { /* no damage */ }
          const acc = accOf(moveName), name = moveName === 'Hidden Power' ? mv.name : moveName;
          let critAvg = (lo + hi) / 2;
          try { const rc = SC.calculate(GEN, mon(att, attBoosts), mon(def), move(att, moveName, { isCrit: true }), new SC.Field(Object.assign({ gameType: 'Singles' }, env.weather ? { weather: env.weather } : {}, fieldOpts || {}))); const [cl, ch] = rc.range(); critAvg = (cl + ch) / 2; } catch (e) { /* keep */ }
          const rollAvg = (15 / 16) * ((lo + hi) / 2) + (1 / 16) * critAvg;
          // Truant (Slaking): it loafs around every other turn, so per turn spent it lands half its hits
          const para = (att.status === 'par' ? 0.75 : 1) * (att.ability === 'Truant' ? 0.5 : 1);
          const tags = [];
          if (acc < 100) tags.push(`${acc}% acc`);
          const sec = secondaryTag(att, moveName); if (sec) tags.push(sec.text);
          const md = moveData(moveName);
          if (md.flags && md.flags.includes('contact') && CONTACT_AB[def.ability]) tags.push(`contact: ${def.ability} ${CONTACT_AB[def.ability]}`);
          // Counter answers physical moves and Hidden Power; Mirror Coat answers special moves except Hidden Power (Gen 3)
          const isHP = moveName === 'Hidden Power';
          const counterable = (def.moves.includes('Counter') && (mv.category === 'Physical' || isHP)) || (def.moves.includes('Mirror Coat') && mv.category === 'Special' && !isHP);
          const back = counterable ? (200 * Math.min((lo + hi) / 2, max)) / mon(att, attBoosts).maxHP() : 0;
          out = { move: tags.length ? `${name} [${tags.join(', ')}]` : name, base: name, acc, cat: mv.category, lo: (100 * lo) / max, hi: (100 * hi) / max,
            avg: para * (acc / 100) * (100 * rollAvg) / max, ko, counterBack: back, counterBy: counterable ? (mv.category === 'Physical' || isHP ? 'Counter' : 'Mirror Coat') : null };
        }
      } catch (e) { out = null; }
      calcCache.set(key, out);
      return out;
    }
    // strongest repeatable hit (Explosion is a one-time removal tool, scored separately in boom())
    // Focus Punch (−3 priority) fails if the user is hit first: it only counts on a predicted switch (onSwitch) or behind a Substitute
    // the target can't break in one hit
    function best(att, def, attBoosts, fieldOpts, opts = {}) {
      let b = null;
      for (const m of att.moves) {
        if (!m || SELF_KO.includes(m)) continue;
        if (m === 'Focus Punch' && (opts.noSub || (!opts.onSwitch && !att.moves.includes('Substitute')))) continue;
        // behind a Substitute only if the target can't break it (25% of max HP) in one hit
        if (m === 'Focus Punch' && !opts.onSwitch && best(def, att, null, fieldOpts, { noSub: true }).hi >= 25) continue;
        const h = hit(att, def, m, attBoosts, fieldOpts); if (h && (!b || h.avg > b.avg)) b = h;
      }
      return b || { move: '-', lo: 0, hi: 0, avg: 0, ko: { n: 0, chance: 0, text: '' } };
    }
    // name of the move best() would pick (for Choice lock reasoning)
    // A Choice attacker that just KOed one of your Pokémon is locked into the move it KOed with. Your free switch-in m faces
    // that move: it beats the lock if it KOs the attacker before the locked hits KO it (it pays Spikes coming in). Returns the
    // teammates it would have KOed (prey) and whether m beats every one of those locks.
    // preyFilter (optional) narrows the prey, e.g. to what a trapper actually traps and KOs.
    function beatsLock(team, m, cset, boosts, preyFilter) {
      if (cset.item !== 'Choice Band') return null;
      const C = boosts ? Object.assign({}, cset, { boosts }) : cset;
      const prey = team.filter((k) => k !== m && k.species !== m.species && likely2HKO(best(C, k, intim(C, k))) && (!preyFilter || preyFilter(k)));
      if (!prey.length) return null;
      const o = best(m, C, null, null, { noSub: true }), n = o.ko.n === 1 && o.ko.chance >= 0.5 ? 1 : likely2HKO(o) ? 2 : 0;
      if (!n) return { prey, ok: false };
      const taken = speedOf(m) > speedOf(C) ? n - 1 : n, entry = spikesCost(m, env.spikesOnMe);
      const beat = (mv) => { const h = hit(C, m, mv, intim(C, m)); return !h || taken * h.hi + entry < 100; };
      const byPrey = prey.map((k) => ({ k, mv: bestMoveName(C, k, intim(C, k)) })).map((x) => Object.assign(x, { ok: !x.mv || beat(x.mv) }));
      const locks = [...new Set(byPrey.map((x) => x.mv).filter(Boolean))];
      return { prey, ok: byPrey.every((x) => x.ok), share: byPrey.filter((x) => x.ok).length / byPrey.length, byPrey, locks, n, o };
    }
    function bestMoveName(att, def, attBoosts) {
      let b = null, name = null;
      for (const m of att.moves) {
        if (!m || SELF_KO.includes(m) || (m === 'Focus Punch' && !att.moves.includes('Substitute'))) continue;
        const h = hit(att, def, m, attBoosts); if (h && (!b || h.avg > b.avg)) { b = h; name = m; }
      }
      return name;
    }
    function boom(att, def) { const m = att.moves.find((x) => SELF_KO.includes(x)); return m ? hit(att, def, m) : null; }
    const speedOf = (set, boosts) => Calc.speed(D.natures, sp(set.species), Object.assign({}, set, { boosts: Object.assign({}, set.boosts || {}, boosts || {}) }));
    // pinch berries boost at ≤25% HP, at the END of the turn (Gen 3); counted when the set can get there on purpose (Substitute/Endure)
    const PINCH = { 'Salac Berry': 'spe', 'Liechi Berry': 'atk', 'Petaya Berry': 'spa', 'Ganlon Berry': 'def', 'Apicot Berry': 'spd' };
    const pinch = (set) => (PINCH[set.item] && set.moves.some((m) => ['Substitute', 'Endure'].includes(m)) ? PINCH[set.item] : null);
    const addPinch = (set, b) => { const st = pinch(set); if (st) b[st] = Math.min(6, (b[st] || 0) + 1); return b; };
    const boostsOf = (set, extra = 0) => {
      const b = {};
      for (const m of set.moves) if (BOOSTS[m]) {
        const n = (SLOW.includes(m) ? 2 : 1) + extra;
        for (const [k, v] of Object.entries(BOOSTS[m])) b[k] = Math.max(-6, Math.min(6, (b[k] || 0) + v * n));
      }
      return addPinch(set, b);
    };
    const boostsN = (set, k) => { const b = {}; for (const m of set.moves) if (BOOSTS[m]) for (const [s2, v] of Object.entries(BOOSTS[m])) b[s2] = Math.max(-6, Math.min(6, (b[s2] || 0) + v * k)); return b; };
    const setupUses = (set, extra = 0) => [...set.moves.filter((m) => BOOSTS[m]).map((m) => `${m} ×${(SLOW.includes(m) ? 2 : 1) + extra}`), ...(pinch(set) ? [`${set.item} (at ≤25% HP, end of turn)`] : [])].join(', ');
    // Intimidate: −1 Atk on whoever is in when it switches in (Clear Body / Hyper Cutter / White Smoke block it; it also fails into a Substitute)
    const intim = (attSet, intimidator) => (intimidator.ability === 'Intimidate' && !['Clear Body', 'Hyper Cutter', 'White Smoke'].includes(attSet.ability) ? { atk: -1 } : null);
    // strongest priority hit (+1: Mach Punch, Extreme Speed, Quick Attack; Fake Out only on the turn it comes in)
    function priorityHit(att, def) {
      let b = null;
      for (const m of att.moves) if (priorityOf(m) > 0 && priorityOf(m) < 3) { const h = hit(att, def, m); if (h && (!b || h.avg > b.avg)) b = h; }
      return b;
    }
    const short = (n) => n.replace(/^Hidden Power /, 'HP ');
    const passive = (f) => f.set.moves.some((m) => RECOVERY.includes(m) || PHAZE.includes(m));

    // ---- status helpers ----
    function statusCheck(set, st, moveName) {
      const types = sp(set.species).types, ab = set.ability, notes = [];
      let immune = false;
      if (st === 'brn') immune = types.includes('Fire') || ab === 'Water Veil';
      if (st === 'par') immune = ab === 'Limber' || (moveName === 'Thunder Wave' && types.includes('Ground')) || (moveName === 'Glare' && types.includes('Ghost'));
      if (st === 'tox') immune = types.includes('Poison') || types.includes('Steel') || ab === 'Immunity';
      if (st === 'slp') immune = ab === 'Insomnia' || ab === 'Vital Spirit';
      if (st === 'seed') immune = types.includes('Grass');
      if (!immune) {
        if (set.item === 'Lum Berry' && st !== 'seed') notes.push('Lum Berry');
        if (set.moves.includes('Substitute')) notes.push('Substitute');
        if (CURES.includes(ab) && st !== 'seed') notes.push(ab);
        if (st !== 'seed' && set.moves.some((m) => ['Rest', 'Refresh'].includes(m))) notes.push('Rest/Refresh');
        if (['brn', 'par', 'tox'].includes(st) && ab === 'Guts') notes.push('Guts: status powers it up');
        if (['brn', 'par', 'tox'].includes(st) && ab === 'Marvel Scale') notes.push('Marvel Scale: +50% Def');
        if (['brn', 'par', 'tox'].includes(st) && ab === 'Synchronize') notes.push('Synchronize: passes it back');
      }
      return { immune, notes };
    }
    const withStatus = (set, st) => Object.assign({}, set, { status: st });
    // net healing per turn: recovery move + Leftovers − sand
    // Rest without Sleep Talk sleeps exactly 2 turns (Gen 3), giving the attacker two free hits
    const recovery = (set) => { const instant = set.moves.some((m) => RECOVER_HALF.includes(m) && m !== 'Wish'); const wish = set.moves.includes('Wish');
      // Wish heals a turn later: with Protect it covers the hit it blocks (≈50 per hit taken), without Protect ≈25 a turn
      const r = instant ? 50 : wish ? (set.moves.includes('Protect') || set.moves.includes('Detect') ? 50 : 25) : 0; const onlyRest = r && !set.moves.some((m) => RECOVER_HALF.includes(m) && m !== 'Rest') && !set.moves.includes('Sleep Talk'); // Protect with Leftovers: every Protect turn is a free Leftovers turn, so per hit taken it heals twice as much (the same
      // "per hit taken" view as Wish + Protect above)
      const lefties = set.item === 'Leftovers' ? (set.moves.includes('Protect') || set.moves.includes('Detect') ? 12.5 : 6.25) : 0;
      return { r, total: r + lefties - sandChip(set), onlyRest }; };
    // residual % per turn on a wall. own = the attacker inflicted it itself and the wall stays in:
    //   Toxic escalates (≈1/8 averaged over four turns), burn 1/8, Leech Seed 1/8.
    // From a teammate the wall has switched since: Toxic restarts at 1/16, Leech Seed is gone, burn stays.
    // Natural Cure cures Toxic/burn on switching, so Toxic mostly just forces those out.
    function residualFrom(m, foeSet, own = true) {
      const can = (mv, st) => m.moves.includes(mv) && !statusCheck(foeSet, st, mv).immune && accOf(mv) > 0;
      const nc = foeSet.ability === 'Natural Cure';
      const tox = can('Toxic', 'tox') ? (own ? 12.5 : nc ? 0 : 6.25) * accOf('Toxic') / 100 : 0;
      const brn = can('Will-O-Wisp', 'brn') ? (own || !nc ? 12.5 : 0) * accOf('Will-O-Wisp') / 100 : 0;
      const seed = own && can('Leech Seed', 'seed') ? 12.5 * accOf('Leech Seed') / 100 : 0;
      return Math.max(tox, brn) + seed;
    }
    // how much burning this set cuts its damage to the given targets (0..1)
    function burnDrop(set, targets) {
      if (set.ability === 'Guts') return 0;
      let a = 0, b = 0;
      for (const t of targets) { a += best(set, t).avg; b += best(withStatus(set, 'brn'), t).avg; }
      return a ? 1 - b / a : 0;
    }
    // members who are slower than this set normally, but outspeed and break it once it's paralyzed
    const parGain = (set, team) => team.filter((m) => speedOf(m) <= speedOf(set) && speedOf(m) > speedOf(withStatus(set, 'par')) && best(m, set).avg >= T.breakAvg).map((m) => m.species);
    const outspeedCount = (set) => field.filter((f) => speedOf(set) > speedOf(f.set)).length;

    // ---- 1. matchup facts in both directions ----
    function matrix(team) {
      return team.map((m) => ({ set: m, rows: field.map((f) => ({ foe: f.name, usage: f.usage, out: best(m, f.set), in: best(f.set, m),
        faster: speedOf(m) > speedOf(f.set) ? 'you' : speedOf(m) < speedOf(f.set) ? 'them' : 'tie' })) }));
    }

    // ---- 2. Goldilocks: switch-ins judged on the EXPECTED set, damage from your ACTUAL set ----
    const attacks = (m) => m.moves.some((x) => x && isAttack(x) && !SELF_KO.includes(x));
    function goldilocks(m) {
      if (!attacks(m)) return { support: true, usesExpected: false, switchIns: [], walls: [], realTarget: null, lured: [] };
      const expected = expectedBy[m.species] || m;
      const cands = field.filter((f) => f.name !== m.species).map((f) => {
        const exp = best(expected, f.set, intim(expected, f.set), null, { onSwitch: true }), act = best(m, f.set, intim(m, f.set), null, { onSwitch: true });
        const entry = spikesCost(f.set, env.spikesOnThem);
        return { foe: f.name, usage: f.usage, expectedHi: exp.hi, entry, actual: act, safe: exp.hi + entry <= T.safeSwitchMax };
      });
      const switchIns = cands.filter((c) => c.safe).sort((a, b) => a.actual.avg - b.actual.avg || b.usage - a.usage);
      const walls = switchIns.filter((c) => c.actual.avg < T.wallAvg);
      const hurt = switchIns.filter((c) => c.actual.avg >= T.wallAvg);
      const lured = switchIns.filter((c) => c.actual.avg >= T.breakAvg);
      return { usesExpected: !!expectedBy[m.species], switchIns, walls, realTarget: hurt[0] || null, lured };
    }

    // ---- 3. overloading ----
    function overload(team, gold) {
      const out = [];
      for (const f of field) {
        const facing = [];
        team.forEach((m, i) => { const si = gold[i].switchIns.find((c) => c.foe === f.name); if (si) facing.push({ by: m.species, avg: si.actual.avg, move: si.actual.move }); });
        const chippers = facing.filter((x) => x.avg >= T.overloadChip);
        const entry = spikesCost(f.set, env.spikesOnThem);
        const sum = chippers.reduce((s, x) => s + x.avg, 0) + entry * facing.length;
        const overloaded = chippers.length >= 2 && sum >= T.overloadSum && f.usage >= T.overloadMinUsage;
        if (facing.length >= 2) out.push({ wall: f.name, usage: f.usage, facing, chippers, entry, sum, overloaded, pressure: f.usage * Math.min(sum, 150) });
      }
      return out.sort((a, b) => b.overloaded - a.overloaded || b.pressure - a.pressure);
    }

    // ---- 4. next-target chains ----
    // how far the rest of the team can wear a target down before the trap: the best hit a teammate lands, one turn of
    // its Toxic/Seed/burn, and sand; capped at 60% (a plan, not a whole game of chip)
    // survivorsOnly: count only teammates that survive the target's hit (with Spikes), so they actually get their hit in
    function wornChip(context, m, fset, survivorsOnly) {
      const mates = context.filter((x) => x !== m && x.species !== m.species && (!survivorsOnly || best(fset, x, intim(fset, x)).hi + spikesCost(x, env.spikesOnMe) < 100));
      let hb = 0; for (const x of mates) hb = Math.max(hb, best(x, fset).avg);
      const resid = mates.reduce((t, x) => Math.max(t, residualFrom(x, fset, true)), 0);
      return Math.min(60, hb + resid + sandChip(fset));
    }
    // context (optional): the whole team, so a trapper can finish a target the others have worn down first
    // setOverride (optional): judge removal against that exact set (e.g. a second set or an analysis set) instead of the standard one
    function removers(team, foeName, context, setOverride) {
      const f = setOverride ? { name: foeName, set: setOverride } : fieldBy[foeName]; if (!f) return [];
      const r = [];
      for (const m of team) {
        const bm = boom(m, f.set);
        if (bm && bm.lo >= 100) r.push(`${m.species} (Explosion OHKOs)`); else if (bm && bm.avg >= 70) r.push(`${m.species} (Explosion, ${Math.round(bm.avg)}%)`);
        // a trap only removes it if the trapper then KOs it (faster and 2HKOs, OHKOs and survives, or survives two hits and 2HKOs)
        if ((m.ability === 'Magnet Pull' && sp(foeName).types.includes('Steel')) || (m.ability === 'Arena Trap' && !sp(foeName).types.includes('Flying') && f.set.ability !== 'Levitate')) {
          const o = best(m, f.set), inc = best(f.set, m), entry = spikesCost(m, env.spikesOnMe), faster = speedOf(m) > speedOf(f.set);
          if ((faster && (isOHKO(o) || (likely2HKO(o) && !isOHKO(inc)))) || (o.ko.n === 1 && o.ko.chance >= 0.5 && inc.hi + entry < 100) || (2 * inc.hi + entry < 100 && likely2HKO(o))) r.push(`${m.species} (traps and KOs)`);
          else if (context && context.length > 1) {
            // wear down, then trap: KO what's left, allowing one recovery in between if it needs two hits
            const W = wornChip(context, m, f.set), left = 100 - W, rec = recovery(f.set).total;
            const one = o.avg >= left, two = 2 * o.avg - rec >= left;
            const ok = faster ? (one || (two && inc.hi + entry < 100)) : (inc.hi + entry < 100 && (one || (two && 2 * inc.hi + entry < 100)));
            if (ok && W >= 15) r.push(`${m.species} (traps and KOs once the team has worn it down ~${Math.round(W)}%)`);
          }
        }
        // Trace copies the foe's trapping ability on switch-in (Gen 3): the trapper is trapped by its own ability
        if (m.ability === 'Trace' && ((f.set.ability === 'Arena Trap' && grounded(f.set)) || (f.set.ability === 'Magnet Pull' && sp(foeName).types.includes('Steel')))) {
          const o = best(m, f.set), inc = best(f.set, m), entry = spikesCost(m, env.spikesOnMe), faster = speedOf(m) > speedOf(f.set);
          if ((faster && (isOHKO(o) || (likely2HKO(o) && !isOHKO(inc)))) || (o.ko.n === 1 && o.ko.chance >= 0.5 && inc.hi + entry < 100) || (2 * inc.hi + entry < 100 && likely2HKO(o))) r.push(`${m.species} (Traces ${f.set.ability}, traps and KOs)`);
        }
        // a Choice-locked target that just KOed one of yours: your own trapper comes in on the locked move, traps it and KOs it
        // (credit = the share of its likely victims whose lock the trapper beats)
        if (context && f.set.item === 'Choice Band' && ((m.ability === 'Magnet Pull' && sp(foeName).types.includes('Steel')) || (m.ability === 'Arena Trap' && grounded(f.set))) && !r.some((x) => x.startsWith(`${m.species} (traps and KOs`) && !/worn it down/.test(x))) {
          const bl = beatsLock(context, m, f.set);
          if (bl && bl.share > 0) {
            const good = bl.byPrey.filter((x) => x.ok), bad = bl.byPrey.filter((x) => !x.ok);
            r.push(`${m.species} (comes in after it KOs ${good.map((x) => x.k.species).join('/')}, traps it (${m.ability}) and KOs it through the locked ${[...new Set(good.map((x) => short(x.mv)))].join('/')}${bad.length ? `; not after it KOs ${bad.map((x) => `${x.k.species} (${short(x.mv)})`).join('/')}: ${good.length} of ${bl.byPrey.length} locks` : ''})`);
          }
        }
        // a Choice-locked trapper that just KOed one of yours: your free switch-in Traces its ability (so it can't leave) and KOs it
        // through the locked move
        if (m.ability === 'Trace' && context && ((f.set.ability === 'Arena Trap' && grounded(f.set)) || (f.set.ability === 'Magnet Pull' && sp(foeName).types.includes('Steel')))) {
          // its prey: what it traps and KOs (it's faster and 2HKOs, or OHKOs and survives)
          const preys = (k) => { const trapsK = f.set.ability === 'Arena Trap' ? grounded(k) : sp(k.species).types.includes('Steel'); if (!trapsK) return false; const o2 = best(f.set, k), back = best(k, f.set); return speedOf(f.set) > speedOf(k) ? isOHKO(o2) || (likely2HKO(o2) && !isOHKO(back)) : (isOHKO(o2) && back.hi < 100) || (likely2HKO(o2) && 2 * back.hi < 100); };
          const bl = beatsLock(context, m, f.set, null, preys);
          if (bl && bl.share > 0) {
            const good = bl.byPrey.filter((x) => x.ok), bad = bl.byPrey.filter((x) => !x.ok);
            r.push(`${m.species} (comes in after it KOs ${good.map((x) => x.k.species).join('/')}, Traces ${f.set.ability} and KOs it through the locked ${[...new Set(good.map((x) => short(x.mv)))].join('/')}${bad.length ? `; not after it KOs ${bad.map((x) => `${x.k.species} (${short(x.mv)})`).join('/')}: ${good.length} of ${bl.byPrey.length} locks` : ''})`);
          }
        }
        if (m.moves.includes('Pursuit')) { const pu = hit(m, f.set, 'Pursuit', null, { defenderSide: { isSwitching: 'out' } }); if (pu && pu.avg >= T.breakAvg) r.push(`${m.species} (Pursuit as it switches out, ${Math.round(pu.avg)}%)`); }
        const b = best(m, f.set);
        if (b.ko.n === 1 && b.ko.chance >= 0.5 && speedOf(m) > speedOf(f.set)) r.push(`${m.species} (outspeeds and OHKOs with ${short(b.move)})`);
        const pr = priorityHit(m, f.set);
        if (pr && pr.ko.n === 1 && pr.ko.chance >= 0.5) r.push(`${m.species} (priority ${short(pr.base)} OHKOs)`);
      }
      return [...new Set(r)];
    }
    function chains(team, gold) {
      return team.map((m, i) => ({ by: m.species, order: gold[i].switchIns.slice(0, 4).map((c) => ({ foe: c.foe, avg: c.actual.avg, move: c.actual.move, removers: removers(team.filter((x) => x !== m), c.foe) })) }));
    }

    // ---- 5. divide and conquer over backbones ----
    function backbones(team) {
      return BACKBONES.map((bb) => {
        const members = bb.members.filter((n) => fieldBy[n]).map((n) => {
          const f = fieldBy[n];
          // against reliable recovery, chip (plus the attacker's own Toxic/Seed/burn) must beat what it heals each turn
          const rec = recovery(f.set);
          const beats = (m, h) => h.avg >= T.breakAvg && (!rec.r || h.avg + residualFrom(m, f.set) >= rec.total || (rec.onlyRest && likely2HKO(h)));
          const outhealed = [];
          const sortOut = (list) => list.filter((x) => {
            if (x.h.avg < T.breakAvg) return false;
            if (beats(x.m, x.h)) return true;
            const help = team.filter((t) => t !== x.m && x.h.avg + residualFrom(t, f.set, false) >= rec.total).map((t) => t.species);
            if (!outhealed.some((o) => o.by === x.by)) outhealed.push(Object.assign(x, { help })); return false;
          });
          // Counter / Mirror Coat: a hit that doesn't OHKO comes back doubled; if that would KO the attacker it isn't a safe breaker
          const countered = [];
          const noCounterKO = (list) => list.filter((x) => { if (x.h.counterBack >= 100 && !(x.h.ko.n === 1 && x.h.ko.chance >= 0.5)) { countered.push(x); return false; } return true; });
          const breakers = noCounterKO(sortOut(team.map((m) => ({ m, by: m.species, h: best(m, f.set) })))).sort((a, b) => b.h.avg - a.h.avg);
          const boostedBreakers = sortOut(team.filter((m) => Object.keys(boostsOf(m)).length && !breakers.some((x) => x.by === m.species))
            .map((m) => ({ m, by: m.species, h: best(m, f.set, boostsOf(m)), uses: setupUses(m) })));
          const tauntBreakers = team.filter((m) => m.moves.includes('Taunt') && Object.keys(boostsOf(m)).length && passive(f)
            && !breakers.some((x) => x.by === m.species) && !boostedBreakers.some((x) => x.by === m.species))
            .map((m) => ({ by: m.species, h: best(m, f.set, boostsOf(m, 1)), back: best(f.set, m), uses: setupUses(m, 1) }))
            .filter((x) => likely2HKO(x.h) && x.back.hi < 50); // Gen 3 Taunt lasts 2 turns: it has to 2HKO while recovery is blocked
          const boomers = team.map((m) => ({ by: m.species, h: boom(m, f.set) })).filter((x) => x.h && x.h.avg >= 70);
          const pursuers = team.filter((m) => m.moves.includes('Pursuit')).map((m) => ({ by: m.species, h: hit(m, f.set, 'Pursuit', null, { defenderSide: { isSwitching: 'out' } }) })).filter((x) => x.h && x.h.avg >= T.breakAvg);
          const pivots = team.map((m) => ({ by: m.species, h: best(f.set, m) })).filter((x) => x.h.hi <= T.pivotMax).sort((a, b) => a.h.hi - b.h.hi);
          const pressure = f.set.ability === 'Pressure';
          for (const x of [...breakers, ...outhealed]) { const pp = ppOf(x.h.base || x.h.move); const eff = pressure ? Math.floor(pp / 2) : pp; x.pp = pp && eff <= 8 ? eff : null; /* only when it can realistically run out */ }
          return { name: n, usage: f.usage, rec: rec.total, onlyRest: rec.onlyRest, pressure, countered, pursuers, breakers, boostedBreakers, tauntBreakers, outhealed: outhealed.filter((x) => ![...breakers, ...boostedBreakers, ...tauntBreakers].some((t) => t.by === x.by)), boomers, pivots };
        });
        const unbroken = members.filter((x) => !x.breakers.length && !x.boostedBreakers.length && !x.tauntBreakers.length).map((x) => x.name);
        return { name: bb.name, note: bb.note, members, unbroken };
      });
    }

    // ---- 6. setup sweepers (variants included as stoppers) ----
    function sweepers(team) {
      const list = team.filter((m) => Object.keys(boostsOf(m)).length && m.moves.some((x) => { const md = D.moves[id(x)]; return md && md.category !== 'Status' && !SELF_KO.includes(md.name); }));
      const res = list.map((m) => {
        const b = boostsOf(m), mySpe = speedOf(m, b), taunt = m.moves.includes('Taunt');
        const rows = fieldAll.map((f) => {
          const h = best(m, f.set, b), back = best(f.set, m, null);
          const outspeeds = mySpe > speedOf(f.set);
          // a pinch-berry sweeper is at ≤25% HP once boosted, so any 25% hit stops it
          const lowHP = pinch(m) && !m.moves.some((x) => BOOSTS[x]);
          const counterKO = h.counterBack >= 100 && !(h.ko.n === 1 && h.ko.chance >= 0.5);
          return { foe: f.name, usage: f.usage, h, back, outspeeds, kos: h.ko.n === 1 && h.ko.chance >= 0.5, twoHKO: h.ko.n && h.ko.n <= 2, threatensBack: back.hi >= (lowHP ? 25 : 50) || counterKO, counterKO, passive: passive(f) };
        });
        const swept = rows.filter((r) => r.outspeeds && r.kos);
        let stoppers = rows.filter((r) => !r.twoHKO || (!r.outspeeds && r.threatensBack));
        // Taunt: a passive wall (recovery / phazing) that can't hurt you back gets worn down after one more boost
        const tauntBeats = [];
        if (taunt) {
          const b2 = boostsOf(m, 1);
          stoppers = stoppers.filter((r) => {
            if (r.passive && !r.threatensBack) { const h2 = best(m, entryBy[r.foe].set, b2); if (likely2HKO(h2)) { tauntBeats.push({ foe: r.foe, h: h2 }); return false; } }
            return true;
          });
        }
        // slow sweepers: set up k times while taking hits (average rolls, Leftovers counted), then OHKO while moving second
        const tanks = [];
        const maxK = m.moves.some((x) => SLOW.includes(x)) ? 3 : 2;
        for (const r of rows) {
          if (r.outspeeds) continue;
          const fs = entryBy[r.foe].set;
          let taken = 0;
          for (let k = 1; k <= maxK; k++) {
            const prev = Object.assign({}, m, { boosts: boostsN(m, k - 1) }), now = Object.assign({}, m, { boosts: boostsN(m, k) });
            taken += best(fs, prev).avg - (m.item === 'Leftovers' ? 6.25 : 0) + sandChip(m);
            const h = best(m, fs, boostsN(m, k));
            if (h.ko.n === 1 && h.ko.chance >= 0.5) {
              if (speedOf(m, boostsN(m, k)) <= speedOf(fs)) taken += best(fs, now).avg;
              if (taken < 100) tanks.push({ foe: r.foe, k, taken, h });
              break;
            }
          }
        }
        stoppers = stoppers.filter((r) => !tanks.some((t) => t.foe === r.foe));
        const phazers = stoppers.filter((r) => !r.threatensBack && entryBy[r.foe].set.moves.some((x) => PHAZE.includes(x))).map((r) => r.foe);
        // status that stops the sweep: the foe moves first (or survives a boosted hit) and lands a status the sweeper isn't immune to
        const physical = burnDrop(m, field.slice(0, 10).map((f) => f.set)) >= 0.35;
        const statusStop = [];
        for (const r of rows) {
          if (r.kos && r.outspeeds) continue;
          const fs = entryBy[r.foe].set;
          for (const mv of fs.moves) {
            const st = STATUS[mv];
            if (!st || st === 'tox' || st === 'seed' || (st === 'brn' && !physical)) continue;
            const c = statusCheck(m, st, mv);
            if (!c.immune) statusStop.push({ foe: r.foe, move: mv, notes: c.notes });
          }
        }
        // priority revenge-killers ignore the speed boost; Intimidate users weaken physical sweepers on the switch
        const revenge = fieldAll.map((f) => ({ foe: f.name, h: priorityHit(f.set, m) })).filter((x) => x.h && x.h.hi >= (pinch(m) ? 25 : 50));
        const intimidators = physical ? fieldAll.filter((f) => intim(m, f.set)).map((f) => f.name) : [];
        return { by: m.species, boosts: b, uses: setupUses(m), speed: mySpe, swept, stoppers, tauntBeats, phazers, tanks, statusStop, revenge, intimidators, countered: rows.filter((r) => r.counterKO).map((r) => r.foe) };
      });
      const pairs = [];
      for (const A of res) for (const B of res) if (A !== B) {
        const bset = team.find((m) => m.species === B.by), bb = boostsOf(bset);
        const helped = A.stoppers.filter((s) => best(bset, entryBy[s.foe].set, bb).avg >= T.breakAvg).map((s) => s.foe);
        if (helped.length) pairs.push({ a: A.by, b: B.by, helped });
      }
      return { list: res, pairs };
    }

    // ---- 7. Baton Pass speed: what each teammate does with a passed Speed boost ----
    function passTargets(team) {
      const passer = team.find((m) => m.moves.includes('Baton Pass') && m.moves.some((x) => BOOSTS[x] && BOOSTS[x].spe > 0));
      if (!passer) return null;
      const spe = passer.moves.reduce((s, x) => s + ((BOOSTS[x] && BOOSTS[x].spe) || 0), 0);
      const rows = team.filter((m) => m !== passer).map((m) => {
        const mySpe = speedOf(m, { spe });
        const swept = field.filter((f) => mySpe > speedOf(f.set) && (() => { const h = best(m, f.set); return h.ko.n === 1 && h.ko.chance >= 0.5; })()).map((f) => f.name);
        const twoHKO = field.filter((f) => mySpe > speedOf(f.set) && (() => { const h = best(m, f.set); return h.ko.n === 2; })()).map((f) => f.name);
        return { by: m.species, speed: mySpe, swept, twoHKO };
      });
      return { passer: passer.species, spe, rows, illegal: true };
    }

    // ---- 8. defence: who can pivot into each threat (variants included) ----
    // answers = pivots that also break it back; Will-O-Wisp or Thunder Wave on the threat can take an answer away
    // ---- how your team handles one threat set (boosted = after its own setup) ----
    // answer: switches in (strongest hit + Spikes ≤ 50%) and 2HKOs it back without being 2HKOed first
    // walls:  switches in and heals more per turn than the threat's expected damage (recovery + Leftovers − sand); vs a setup
    //         sweeper, even after two more boosts
    // traps:  Arena Trap / Magnet Pull user that comes in and KOs it before it can get away
    // also, vs setup sweepers: outspeeds and OHKOs, priority OHKO, phazes it (Roar/Whirlwind/Haze), or cripples it with status
    const TRAPS = (m, t) => (m.ability === 'Arena Trap' && grounded(t)) || (m.ability === 'Magnet Pull' && sp(t.species).types.includes('Steel'))
      || (m.ability === 'Trace' && ((t.ability === 'Arena Trap' && grounded(t)) || (t.ability === 'Magnet Pull' && sp(t.species).types.includes('Steel')))); // Trace copies the trapper's ability
    // oneBoost: judge a slow booster (Curse, Calm Mind, Bulk Up) after a single use instead of two
    function checkThreat(team, tset, boosted, oneBoost) {
      const b = boosted ? (oneBoost ? addPinch(tset, boostsN(tset, 1)) : boostsOf(tset)) : {};
      const T0 = Object.assign({}, tset, { boosts: b });
      const Tmore = boosted ? Object.assign({}, tset, { boosts: boostsOf(tset, 2) }) : T0;
      const tSpe = speedOf(T0);
      const by = [];
      const worst = [];
      for (const m of team) {
        const inc = best(T0, m, intim(T0, m)), entry = spikesCost(m, env.spikesOnMe);
        const out = best(m, T0), faster = speedOf(m) > tSpe;
        worst.push({ by: m.species, h: inc });
        const ways = [];
        // chip it has taken before the revenge: from teammates' hits only if it's an attacker that switches around; a setup
        // sweeper picks when it comes in (it sets up on something it beats), so against it only Spikes and sand count
        const chipFor = (mm) => (boosted ? Math.min(60, spikesCost(tset, env.spikesOnThem) + sandChip(tset)) : wornChip(team, mm, T0, true));
        // (a revenge-killer comes in after a KO with no Substitute up, so Focus Punch doesn't count)
        const outFree = best(m, T0, null, null, { noSub: true });
        if (faster && outFree.ko.n === 1 && outFree.ko.chance >= 0.5) ways.push(`outspeeds and OHKOs (${short(outFree.base || outFree.move)})`);
        // how offense checks: a faster member that comes in after a KO (free switch, still paying Spikes) and either finishes it
        // once teammates and sand have worn it down, or hits it hard enough to 2HKO while surviving its hit
        else if (faster && team.length > 1) {
          const out = outFree;
          const W = chipFor(m), entry0 = spikesCost(m, env.spikesOnMe);
          if (W >= 15 && out.avg >= 100 - W) ways.push(`revenge-kills it after chip (~${Math.round(W)}% from teammates and sand, then ${short(out.base || out.move)} ${Math.round(out.avg)}%)`);
          else if (likely2HKO(out) && inc.hi + entry0 < 100) ways.push(`outspeeds and 2HKOs it from a free switch (${short(out.base || out.move)} ${Math.round(out.avg)}%, takes ≤${Math.round(inc.hi)}%)`);
        }
        // a slower member that comes in after a KO, survives one hit (with Spikes) and KOs it back
        else if (!faster && team.length > 1) {
          const out = outFree, entry0 = spikesCost(m, env.spikesOnMe);
          if (out.ko.n === 1 && out.ko.chance >= 0.5 && inc.hi + entry0 < 100) ways.push(`survives a hit and OHKOs it from a free switch (takes ≤${Math.round(inc.hi + entry0)}% with Spikes, ${short(out.base || out.move)} ${Math.round(out.avg)}%)`);
          else { const W = chipFor(m); if (W >= 15 && out.avg >= 100 - W && inc.hi + entry0 < 100) ways.push(`survives a hit and KOs it after chip (~${Math.round(W)}% from teammates and sand, takes ≤${Math.round(inc.hi + entry0)}%)`); }
        }
        const pr = priorityHit(m, T0); if (pr && pr.ko.n === 1 && pr.ko.chance >= 0.5) ways.push(`priority ${short(pr.base)} OHKOs`);
        const canIn = inc.hi + entry <= T.safeSwitchMax;
        // Taunt (2 turns in Gen 3) blocks Recover, Roar and status moves: the wall/phazer must survive those turns as well
        const taunt = T0.moves.includes('Taunt');
        const hitsBeforeMove = faster ? 1 : 2; // switch-in hit, plus one more if it moves first
        if (canIn) {
          if (likely2HKO(out) && (faster || 2 * inc.hi + entry < 100)) ways.push(`answers (${short(out.base || out.move)} ${Math.round(out.avg)}%)`);
          const rec = recovery(m), more = best(Tmore, m, intim(Tmore, m));
          const holds = (rec.onlyRest ? 2 * more.avg < 90 : more.avg < rec.total) && (!taunt || 3 * more.avg + entry < 100);
          if (rec.r && holds) ways.push(`walls it (takes ~${Math.round(more.avg)}%/turn${boosted ? ' even after two more boosts' : ''}, heals ${Math.round(rec.total)}%)`);
          // Roar/Whirlwind move last (−6): the phazer takes the switch-in hit and one more first
          if (boosted && m.moves.some((x) => PHAZE.includes(x)) && (taunt ? 4 : 2) * inc.hi + entry < 100) ways.push(`phazes it (${m.moves.find((x) => PHAZE.includes(x))})`);
          if (boosted) for (const mv of m.moves) {
            const st = STATUS[mv]; if (!st || st === 'tox' || st === 'seed') continue;
            const c = statusCheck(T0, st, mv);
            const useful = st === 'slp' || (st === 'par' && tSpe > speedOf(withStatus(T0, 'par'))) || (st === 'brn' && burnDrop(T0, team) >= 0.35);
            if (!c.immune && useful && !c.notes.some((n) => ['Lum Berry', 'Substitute'].includes(n)) && (hitsBeforeMove + (taunt ? 2 : 0)) * inc.hi + entry < 100) { ways.push(`${mv}`); break; }
          }
          // Toxic / Leech Seed against a slow, bulky booster (Calm Mind, Curse, Bulk Up): it can't stay in boosting while the
          // damage ramps, if the inflicter can sit in front of it for about three turns even after two more boosts
          if (boosted && tset.moves.some((x) => SLOW.includes(x))) for (const mv of ['Toxic', 'Leech Seed']) {
            if (!m.moves.includes(mv)) continue;
            const st = STATUS[mv], c = statusCheck(T0, st, mv);
            if (c.immune || c.notes.some((n) => ['Lum Berry', 'Substitute', 'Natural Cure', 'Shed Skin', 'Rest/Refresh'].includes(n))) continue;
            if (3 * more.hi + entry < 100 + (rec.r ? rec.total : 0)) { ways.push(`${mv} wears it down while it boosts (takes ≤${Math.round(more.hi)}%/turn even after two more boosts)`); break; }
          }
        }
        // Choice Band: the threat is locked into whatever it picked against your other Pokémon; a member that takes
        // ≤50% (with Spikes) from every one of those locked moves can switch in on the lock and force it out
        if (tset.item === 'Choice Band' && !boosted) {
          const locks = [...new Set(team.filter((o) => o !== m).map((o) => bestMoveName(T0, o, intim(T0, o))).filter(Boolean))];
          const lockHits = locks.map((mv) => ({ mv, h: hit(T0, m, mv, intim(T0, m)) })).filter((x) => x.h);
          const own = bestMoveName(T0, m, intim(T0, m));
          if (lockHits.length && lockHits.every((x) => x.h.hi + entry <= T.safeSwitchMax) && !lockHits.every((x) => x.mv === own))
            ways.push(`switches in on the Choice lock (≤${Math.round(Math.max(...lockHits.map((x) => x.h.hi)))}% from ${lockHits.map((x) => short(x.h.base)).join('/')}; a predicted ${short(inc.base || inc.move)} does ${Math.round(inc.lo)}–${Math.round(inc.hi)}%)`);
        }
        if (tset.item === 'Choice Band' && !boosted) {
          const bl = beatsLock(team, m, tset);
          if (bl && bl.ok) ways.push(`beats it on the Choice lock after it KOs a teammate (locked into ${bl.locks.map(short).join('/')}; ${short(bl.o.base || bl.o.move)} ${Math.round(bl.o.avg)}%)`);
        }
        // a defensive booster (Curse, Bulk Up, Calm Mind, ...) that switches in, boosts while taking its hits, then beats it:
        // the threat check otherwise judges every member unboosted, so a CurseLax never got credit for what it walls once boosted
        // (not against a phazer: Roar/Whirlwind/Haze undo the boosts)
        if (canIn && !tset.moves.some((x) => PHAZE.includes(x)) && m.moves.some((x) => BOOSTS[x] && ((BOOSTS[x].def || 0) > 0 || (BOOSTS[x].spd || 0) > 0))) {
          const Ti = boosted ? Tmore : T0, maxK = m.moves.some((x) => SLOW.includes(x)) ? 3 : 2;
          const heal = (m.item === 'Leftovers' ? 6.25 : 0) - sandChip(m);
          let hp = 100 - inc.avg - entry;
          for (let k = 1; k <= maxK && hp > 0; k++) {
            const mk = Object.assign({}, m, { boosts: boostsN(m, k) });
            hp += heal - best(Ti, mk, intim(Ti, mk)).avg; // the turn it boosts
            if (hp <= 0) break;
            const o = best(mk, Ti, null, null, { noSub: true });
            const n = !o.ko.n ? 0 : o.ko.chance >= 0.5 ? o.ko.n : o.ko.n + 1;
            if (!n || n > 3) continue;
            const back = best(Ti, mk, intim(Ti, mk)), first = speedOf(mk) > speedOf(Ti);
            if ((first ? n - 1 : n) * back.hi - (n - 1) * heal < hp) { ways.push(`sets up on it and beats it (${setupUses(m).split(',')[0].replace(/×\d+/, `×${k}`)}, then ${short(o.base || o.move)} ${Math.round(o.avg)}%; takes ~${Math.round(100 - hp)}% before attacking)`); break; }
          }
        }
        // ways added from Smogon's checks and counters (test/cc-effects.md; off with env.ccWays === false)
        const CC = Object.assign({ trap: true, status: false, spin: true, taunt: true, boom: true }, env.cc || {}); // status off: +1 Smogon check for +9 unlisted (test/cc-needs.md)
        if (env.ccWays !== false) {
          const healsT = tset.moves.some((x) => ['Recover', 'Soft-Boiled', 'Milk Drink', 'Slack Off', 'Moonlight', 'Synthesis', 'Morning Sun', 'Rest', 'Wish'].includes(x));
          // trapping a target worn down to ~60% (Spikes, sand, earlier hits): the trapper finishes it before it can get away
          if (CC.trap && TRAPS(m, tset) && !ways.some((w) => /^traps/.test(w))) {
            const o2 = best(m, T0); const two = faster ? o2.avg >= 60 / 2 + 1 : o2.avg >= 60 && inc.hi + entry < 100;
            if ((faster && o2.avg >= 60) || two) ways.push(`traps and KOs it once worn down (${m.ability})`);
          }
          // status / Leech Seed on a threat that isn't setting up: the inflicter switches in and stays two turns
          if (CC.status && !boosted && canIn && 2 * inc.hi + entry < 100) for (const mv of m.moves) {
            const st = STATUS[mv]; if (!st) continue;
            const c = statusCheck(T0, st, mv);
            if (c.immune || c.notes.some((n) => ['Lum Berry', 'Substitute', 'Natural Cure', 'Shed Skin', 'Rest/Refresh'].includes(n))) continue;
            const useful = st === 'seed' || (st === 'tox' && !healsT) || (st === 'par' && tSpe > speedOf(m)) || (st === 'brn' && burnDrop(T0, team) >= 0.35);
            if (useful) { ways.push(`${mv} wears it down (takes ≤${Math.round(inc.hi)}%/turn)`); break; }
          }
          // spinning away a Spiker's Spikes
          if (CC.spin && canIn && tset.moves.includes('Spikes') && m.moves.includes('Rapid Spin') && !sp(tset.species).types.includes('Ghost') && 2 * inc.hi + entry < 100) ways.push('spins its Spikes away');
          // Taunt on a Pokémon that only threatens with status and recovery
          if (CC.taunt && canIn && m.moves.includes('Taunt') && inc.hi < 40 && tset.moves.filter((x) => (D.moves[x.toLowerCase().replace(/[^a-z0-9]/g, '')] || {}).category === 'Status').length >= 2) ways.push('Taunt shuts it down');
          // Explosion on a setup sweeper or a Rest user: it takes a hit if slower, then trades
          if (CC.boom && (boosted || healsT || tset.moves.some((x) => SLOW.includes(x))) && !ways.some((w) => /Explosion/.test(w))) {
            const bm = boom(m, T0); if (bm && bm.avg >= 90 && (faster || inc.hi + entry < 100)) ways.push(`Explosion trade (${Math.round(bm.avg)}%)`);
          }
        }
        if (TRAPS(m, tset) && ((faster && (isOHKO(out) || (likely2HKO(out) && !isOHKO(inc)))) || (out.ko.n === 1 && out.ko.chance >= 0.5 && inc.hi + entry < 100) || (2 * inc.hi + entry < 100 && likely2HKO(out)))) ways.push(`traps and KOs it (${m.ability})`);
        if (ways.length) by.push({ by: m.species, ways });
      }
      // members it 2HKOs (with sand, Leftovers) once in: who it actually threatens
      const threatens = worst.filter((x) => likely2HKO(x.h)).map((x) => `${x.by} (${short(x.h.base || x.h.move)} ${Math.round(x.h.lo)}–${Math.round(x.h.hi)}%)`);
      return { by, threatens, boosts: b };
    }
    // ---- 11. threat check: every threat set (field, second sets, analysis sets), setup sweepers judged after setting up ----
    function threatCheck(team) {
      return threatSets.map((t) => {
        const boosted = Object.keys(boostsOf(t.set)).length > 0 && t.set.moves.some((x) => isAttack(x));
        const c = checkThreat(team, t.set, boosted);
        // pressure: a slow booster needs two free turns to reach +2. A member that beats it at +1 (switches in and answers it,
        // outspeeds and OHKOs, or survives a hit and OHKOs) takes the second free turn away
        if (boosted && t.set.moves.some((x) => SLOW.includes(x))) {
          const c1 = checkThreat(team, t.set, true, true);
          for (const x of c1.by) {
            const w = x.ways.filter((y) => /^(answers|outspeeds and OHKOs|survives a hit and OHKOs|priority|traps and KOs)/.test(y));
            if (!w.length) continue;
            const e = c.by.find((z) => z.by === x.by) || (c.by.push({ by: x.by, ways: [] }), c.by[c.by.length - 1]);
            e.ways.push(`punishes it after one boost, so it can't boost twice (${w[0].replace(/ \(.*$/, '')} at +1)`);
          }
        }
        return { foe: t.name, usage: t.usage, calc: !!t.calc, boosted, choice: t.set.item === 'Choice Band', uses: boosted ? setupUses(t.set) : '', by: c.by, threatens: c.threatens };
      });
    }
    function pivots(team) {
      return fieldAll.map((f) => {
        // a pivot with Intimidate cuts the threat's Attack by one stage as it comes in
        const pv = team.map((m) => ({ by: m.species, m, h: best(f.set, m, intim(f.set, m)), entry: spikesCost(m, env.spikesOnMe), intim: !!intim(f.set, m) && best(f.set, m).cat === 'Physical' })).filter((x) => x.h.hi <= T.pivotMax).sort((a, b) => a.h.hi - b.h.hi);
        // with your own Reflect / Light Screen up (5 turns; Brick Break shatters them)
        const scr = { isReflect: team.some((m) => m.moves.includes('Reflect')), isLightScreen: team.some((m) => m.moves.includes('Light Screen')) };
        const screenPivots = scr.isReflect || scr.isLightScreen ? team.filter((m) => !pv.some((x) => x.m === m) && best(f.set, m, intim(f.set, m), { defenderSide: scr }).hi <= T.pivotMax).map((m) => m.species) : [];
        const breaksScreens = f.set.moves.includes('Brick Break');
        const wow = f.set.moves.includes('Will-O-Wisp'), twave = f.set.moves.some((x) => STATUS[x] === 'par');
        const answers = [], lost = [];
        for (const x of pv) {
          const twoHKO = likely2HKO;
          if (!twoHKO(best(x.m, f.set))) continue;
          if (wow && !statusCheck(x.m, 'brn').immune && !twoHKO(best(withStatus(x.m, 'brn'), f.set))) { lost.push(`${x.by} (burned)`); continue; }
          answers.push(x.by);
        }
        // walls and traps also count as answers (stall answers by outhealing; trappers remove)
        const chk = checkThreat(team, f.set, false);
        const walls = chk.by.filter((x) => x.ways.some((w) => w.startsWith('walls'))).map((x) => x.by);
        const traps = chk.by.filter((x) => x.ways.some((w) => w.startsWith('traps'))).map((x) => x.by);
        const onLock = chk.by.filter((x) => x.ways.some((w) => w.startsWith('switches in on the Choice lock'))).map((x) => x.by);
        return { foe: f.name, usage: f.usage, primary: f.primary, pivots: pv, answers, walls, traps, onLock, lost, twave, screenPivots, breaksScreens };
      });
    }
    // ---- 9. status you inflict: who it's for, and who shrugs it off ----
    function statusOffense(team) {
      const out = [];
      for (const m of team) for (const mv of [...new Set(m.moves)]) {
        const sec = !STATUS[mv] && isAttack(mv) ? secondaryTag(m, mv) : null;
        const secSt = sec && sec.status && sec.chance >= 30 && ['par', 'brn', 'psn'].includes(sec.status) ? (sec.status === 'psn' ? 'tox' : sec.status) : null;
        const st = STATUS[mv] || secSt; if (!st) continue;
        const row = { by: m.species, move: mv, st, chance: secSt ? sec.chance : null, immune: [], crippled: [], turned: [], worn: [], targets: [] };
        for (const f of field) {
          const c = statusCheck(f.set, st, mv);
          if (c.immune) { row.immune.push(f.name); continue; }
          const safe = best(f.set, m, intim(f.set, m)).hi <= T.safeSwitchMax;
          if (!safe) { row.risky = (row.risky || 0) + 1; continue; }
          const e = { foe: f.name, usage: f.usage, safe, notes: c.notes };
          const threat = team.filter((t) => best(f.set, t).hi >= 50).length >= 2;
          if (st === 'brn') { const d = burnDrop(f.set, team); if (d >= 0.35 && threat) row.crippled.push(Object.assign(e, { drop: d })); }
          if (st === 'par') { const g = parGain(f.set, team); if (g.length && threat) row.turned.push(Object.assign(e, { who: g })); }
          if (st === 'tox' || st === 'seed') { const rec = recovery(f.set); if (rec.r || passive(f)) row.worn.push(Object.assign(e, { rec: rec.total })); }
          if (st === 'slp' && safe) row.targets.push(e);
        }
        out.push(row);
      }
      return out;
    }
    // ---- 10. status used against you: which members it cripples, and who can take it for the team ----
    function statusDefense(team) {
      const cleanse = team.filter((m) => m.moves.some((x) => ['Aromatherapy', 'Heal Bell'].includes(x))).map((m) => m.species);
      const physical = Object.fromEntries(team.map((m) => [m.species, burnDrop(m, field.slice(0, 10).map((f) => f.set))]));
      const out = [];
      for (const f of fieldAll) for (const mv of [...new Set(f.set.moves)]) {
        const st = STATUS[mv]; if (!st || st === 'seed') continue;
        const hurt = [], absorb = [];
        for (const m of team) {
          const c = statusCheck(m, st, mv), pivot = best(f.set, m, intim(f.set, m)).hi <= T.pivotMax;
          const cures = c.notes.filter((n) => CURES.includes(n) || n === 'Lum Berry' || n === 'Rest/Refresh' || /^Guts/.test(n));
          if ((c.immune || cures.length) && pivot) { absorb.push(`${m.species} (${c.immune ? 'immune' : cures.join(', ')})`); continue; }
          if (c.immune) continue;
          if (st === 'brn' && physical[m.species] >= 0.35) hurt.push(m.species);
          if (st === 'par' && outspeedCount(m) - outspeedCount(withStatus(m, 'par')) >= 5) hurt.push(m.species);
          if (st === 'slp') hurt.push(m.species);
        }
        if (hurt.length >= 2 || (hurt.length && !absorb.length)) out.push({ foe: f.name, usage: f.usage, primary: f.primary, move: mv, st, hurt, absorb });
      }
      return { list: out.sort((a, b) => b.usage * b.hurt.length - a.usage * a.hurt.length), cleanse };
    }
    function disruption(team) { const out = {}; for (const [k, fn] of Object.entries(DISRUPT)) { const who = team.filter(fn).map((m) => m.species); if (who.length) out[k] = who; } return out; }

    // ---- environment: sand, and the Spikes economy ----
    // Spikes on your side: opposing Spikers you can't remove or answer, at ~40% usage per expected layer (ladder) or one layer
    // per Spiker (one opposing team). Your Rapid Spin clears most of it (×0.4), unless an opposing Ghost (Gengar) blocks
    // the spin and you can't remove or answer it. Spikes on their side: your Spikers, minus the share of opposing spinners
    // you can't remove or answer; a Ghost on your team blocks their spin.
    const GHOSTS_SB = (set) => sp(set.species).types.includes('Ghost');
    function handledBy(team, entry) { return handledShare(team, entry, false) >= 1; }
    // how far a team stops an opposing Spiker / spinner / spinblocker (0..1). Answering or removing it: 1. A Spiker that is
    // only KOed later (revenge after chip, survive-and-KO after chip) has already laid its layer: 0. A spinner or spinblocker
    // does its job every time it comes in, so KOing it at any point ends that job; it gets about one spin/block in first: 0.5.
    function handledShare(team, entry, ongoing) {
      if (!team.length) return 0;
      // Explosion is spent once; it doesn't keep a Spiker, spinner or spinblocker handled for the whole game
      if (fieldBy[entry.name] && removers(team, entry.name).some((x) => !/Explosion/.test(x))) return 1;
      const c = checkThreat(team, entry.set, false);
      if (c.by.some((x) => x.ways.some((w) => /^(answers|traps|outspeeds and OHKOs|priority)/.test(w)))) return 1;
      if (ongoing && c.by.some((x) => x.ways.some((w) => /^(revenge-kills it after chip|survives a hit and KOs it after chip|survives a hit and OHKOs|outspeeds and 2HKOs)/.test(w)))) return 0.5;
      return 0;
    }
    function setEnv(team) {
      party = team;
      const ttarOnLadder = (ladder.find((f) => f.name === 'Tyranitar') || { usage: 0 }).usage;
      env.weather = team.some((x) => x.ability === 'Sand Stream') || (OPP ? OPP.some((x) => x.ability === 'Sand Stream') : ttarOnLadder >= T.sandUsage) ? 'Sand' : null;
      env.spikesOnMe = 1; env.spikesOnThem = 0; // first pass, for the handled-by checks
      const foeSpikers = fieldAll.filter((f) => f.set.moves.includes('Spikes'));
      const unhandledSpikers = foeSpikers.filter((f) => !handledBy(team, f));
      const ghosts = fieldAll.filter((f) => GHOSTS_SB(f.set));
      const spinner = team.some((m) => m.moves.includes('Rapid Spin'));
      const blockShare = new Map(ghosts.map((f) => [f, 1 - handledShare(team, f, true)]));
      const blockers = ghosts.filter((f) => blockShare.get(f) > 0);
      const blockUse = Math.min(1, blockers.reduce((t, f) => t + (OPP ? f.usage : f.own) * blockShare.get(f), 0) / 100);
      const spinFactor = spinner ? 0.4 + 0.6 * blockUse : 1;
      // a Spiker you remove usually gets a layer down first, and those layers stay until spun away (only Rapid Spin clears
      // them): handled Spikers still count half
      const handledSpikers = foeSpikers.filter((f) => !unhandledSpikers.includes(f));
      const rawOnMe = OPP ? unhandledSpikers.length + 0.5 * handledSpikers.length
        : (unhandledSpikers.reduce((t, f) => t + f.own, 0) + 0.5 * handledSpikers.reduce((t, f) => t + f.own, 0)) / 40;
      const foeSpinners = fieldAll.filter((f) => f.set.moves.includes('Rapid Spin'));
      const spinShare = new Map(foeSpinners.map((f) => [f, team.some((m) => GHOSTS_SB(m)) ? 0 : 1 - handledShare(team, f, true)]));
      const unhandledSpinners = foeSpinners.filter((f) => spinShare.get(f) > 0);
      const spinUse = Math.min(1, unhandledSpinners.reduce((t, f) => t + (OPP ? f.usage : f.own) * spinShare.get(f), 0) / (OPP ? 16.7 : 100));
      const mySpikers = team.filter((m) => m.moves.includes('Spikes')).length;
      env.spikesOnMe = Math.min(3, rawOnMe * spinFactor);
      env.spikesOnThem = Math.min(3, mySpikers * (1 - spinUse));
      env.detail = { unhandledSpikers: unhandledSpikers.map((f) => f.name), spinner, blockers: blockers.map((f) => f.name), unhandledSpinners: unhandledSpinners.map((f) => f.name) };
    }
    // ---- enabling: for each attacker, the switch-ins it can't break, and whether a teammate reliably removes them ----
    // reliable = trap and KO, Pursuit as it flees, Explosion, fast or priority OHKO (the removers); chip = a teammate breaks it (45%+)
    function enabling(team, gold) {
      return team.map((m, i) => {
        const g = gold[i]; if (g.support) return { by: m.species, support: true, walls: [] };
        const walls = g.switchIns.filter((c) => c.actual.avg < T.breakAvg && c.usage >= 5).map((c) => {
          const mates = team.filter((x) => x !== m);
          const rel = fieldBy[c.foe] ? removers(mates, c.foe, team) : [];
          const chip = mates.filter((x) => best(x, fieldBy[c.foe].set).avg >= T.breakAvg).map((x) => x.species);
          return { foe: c.foe, usage: c.usage, removed: rel, chipped: chip };
        });
        const open = walls.filter((w) => !w.removed.length);
        // breaking power (Goldilocks): damage to the least-hurt common switch-in once teammates have reliably removed its walls
        const removed = new Set(walls.filter((w) => w.removed.length).map((w) => w.foe));
        const rest = g.switchIns.filter((c) => c.usage >= 5 && !removed.has(c.foe));
        // if every common switch-in is "removed", don't count it as unanswerable: fall back to its plain Goldilocks target
        const pool = rest.length ? rest : g.switchIns.filter((c) => c.usage >= 5);
        const target = pool.length ? pool.reduce((x, y) => (y.actual.avg < x.actual.avg ? y : x)) : null;
        // punishers: likely switch-ins that hit it for 50%+ (it has to leave; someone must come in on them)
        const punishers = g.switchIns.filter((c) => c.usage >= 5 && best(fieldBy[c.foe].set, m, intim(fieldBy[c.foe].set, m)).hi >= 50).map((c) => ({ foe: c.foe, usage: c.usage }));
        return { by: m.species, walls, open, cost: open.reduce((t, w) => t + w.usage * (w.chipped.length ? 0.5 : 1), 0),
          power: target ? Math.min(100, target.actual.avg) : 100, target: target ? target.foe : null, punishers };
      });
    }
    // expected Spikes damage to the opponent per game (% of max HP, summed over a usage-weighted team of six):
    // each opposing Pokémon enters once, once more for every one of your threats it switches in to, and ~once per phazer
    function spikesDealt(team, gold) {
      if (!env.spikesOnThem) return 0;
      const phazers = team.filter((m) => m.moves.some((x) => PHAZE.includes(x))).length;
      let total = 0;
      for (const f of field) {
        const facing = gold.filter((g) => !g.support && g.switchIns.some((c) => c.foe === f.name)).length;
        total += (f.usage / 100) * spikesCost(f.set, env.spikesOnThem) * (1 + facing + phazers);
      }
      return total;
    }
    // light: only what the team builder scores
    function analyzeLight(team) {
      setEnv(team);
      const gold = team.map(goldilocks);
      return { team: team.map((m) => m.species), env: Object.assign({}, env), backbones: backbones(team), sweepers: sweepers(team), pivots: pivots(team), threats: threatCheck(team), enable: enabling(team, gold), spikesDealt: spikesDealt(team, gold) };
    }
    function analyze(team) {
      setEnv(team);
      if (calcCache.size > 400000) calcCache.clear(); // the cache key includes the weather, so it is safe to keep between teams
      const gold = team.map(goldilocks);
      const wishSets = fieldAll.filter((f) => WISHERS.includes(f.set.species) && (f.primary || f.set.moves.includes('Wish')));
      return {
        thresholds: T, team: team.map((m) => m.species),
        matrix: matrix(team), goldilocks: team.map((m, i) => ({ by: m.species, ...gold[i] })),
        overload: overload(team, gold), chains: chains(team, gold), backbones: backbones(team),
        sweepers: sweepers(team), pass: passTargets(team), pivots: pivots(team), disruption: disruption(team), threats: threatCheck(team),
        statusOff: statusOffense(team), statusDef: statusDefense(team), opp: !!OPP, env: Object.assign({}, env), enable: enabling(team, gold),
        myWish: team.filter((m) => m.moves.includes('Wish')).map((m) => m.species),
        theirScreens: OPP && OPP.some((x) => x.moves.includes('Reflect') || x.moves.includes('Light Screen')) ? team.map((m) => ({ by: m.species, brick: m.moves.includes('Brick Break'),
          rows: field.map((f) => ({ foe: f.name, h: best(m, f.set, null, { defenderSide: { isReflect: OPP.some((x) => x.moves.includes('Reflect')), isLightScreen: OPP.some((x) => x.moves.includes('Light Screen')) } }) })) })) : null,
        wishers: wishSets.map((f) => ({ foe: f.name, best: team.map((m) => ({ by: m.species, h: best(m, f.set) })).sort((a, b) => b.h.avg - a.h.avg).slice(0, 3) })),
        totalUsage,
      };
    }

    // ---- plain-language report ----
    function report(a) {
      const p = (x) => `${Math.round(x)}%`;
      const L = [];
      L.push(`# Team reasoning: ${a.team.join(' / ')}`, '');
      L.push(`**Conditions assumed:** ${a.env.weather ? 'sandstorm up (1/16 a turn to non-Rock/Ground/Steel; Leftovers holders net zero)' : 'no weather'}; Spikes (expected layers): ${a.env.spikesOnThem.toFixed(1)} on their side, ${a.env.spikesOnMe.toFixed(1)} on yours. ${a.env.detail.unhandledSpikers.length ? `Opposing Spikers you can't remove or answer: ${[...new Set(a.env.detail.unhandledSpikers)].join(', ')}. ` : 'You can remove or answer every opposing Spiker. '}${a.env.detail.spinner ? `Your Rapid Spin clears most of it${a.env.detail.blockers.length ? `, but ${[...new Set(a.env.detail.blockers)].join(', ')} can block the spin and you can't remove or answer it` : ''}. ` : 'No Rapid Spin on your team. '}${a.env.spikesOnThem ? (a.env.detail.unhandledSpinners.length ? `Opposing spinners you can't remove or answer: ${[...new Set(a.env.detail.unhandledSpinners)].join(', ')}. ` : 'Every opposing spinner is removed, answered or spinblocked. ') : ''} Damage figures are *expected* damage (average roll × accuracy); moves under 100% accuracy are marked. Expected damage also includes crits (1/16, ×2, ignoring the defender's boosts) and paralysis (lose 1 turn in 4). Focus Punch only counts against a Pokémon switching in, or behind a Substitute. Taunt lasts 2 turns; Rest sleeps exactly 2; other sleep 1–4 turns (Sleep Clause: one at a time). Intimidate lowers the Attack of whatever it switches in on (not through Clear Body/Hyper Cutter). Move labels show accuracy, side effects (Serene Grace doubles them) and contact abilities.`, '');
      if (a.opp) L.push(`**Against one opposing team:** ${field.map((f) => f.name).join(' / ')}. Opponents still *expect* the ladder's standard sets from you.`, '');
      L.push('## Goldilocks: who switches in, and who you really hit', `Switch-ins are the field Pokémon that can safely take the attacks opponents *expect* (moves on ${T.expectedPct}%+ of that Pokémon's sets, or its most common attack; for off-meta Pokémon, your real set), counting Spikes on the way in. Sorted by how little your actual set does to them.`, '');
      for (const g of a.goldilocks) {
        if (g.support) { L.push(`**${g.by}**: support (no attacking moves); see Defence for its role`, ''); continue; }
        const exp = g.usesExpected ? expectedBy[g.by].moves.map(short).join(', ') : '';
        L.push(`**${g.by}**${g.usesExpected ? ` (opponents expect: ${exp})` : ' (off-meta: opponents judge your real set)'}`);
        if (g.walls.length) L.push(`- Walls you: ${g.walls.map((c) => `${c.foe} (${short(c.actual.move)} ${p(c.actual.avg)})`).join(', ')}`);
        if (!g.switchIns.length) { L.push('- **No safe switch-in:** everything here takes 50%+ from the set it expects, so it has to be revenge-killed or outlasted', ''); continue; }
        L.push(g.realTarget ? `- **Real target:** ${g.realTarget.foe}: ${short(g.realTarget.actual.move)} ${p(g.realTarget.actual.avg)} (${g.realTarget.actual.ko.text || 'n/a'})` : '- Real target: none of the safe switch-ins take meaningful damage');
        const next = g.switchIns.filter((c) => c !== g.realTarget && c.actual.avg >= T.wallAvg).slice(0, 3);
        if (next.length) L.push(`- Then: ${next.map((c) => `${c.foe} ${p(c.actual.avg)}`).join(', ')}`);
        const likely = g.switchIns.slice().sort((x, y) => y.usage - x.usage)[0];
        if (likely && likely !== g.realTarget) L.push(`- Most likely switch-in: ${likely.foe} (on ${likely.usage.toFixed(0)}% of teams): ${short(likely.actual.move)} ${p(likely.actual.avg)}`);
        if (g.lured.length) L.push(`- **Lured** (come in expecting the standard set, get broken): ${g.lured.map((c) => `${c.foe} (${short(c.actual.move)} ${p(c.actual.avg)})`).join(', ')}`);
        L.push('');
      }
      L.push('## Overloading: walls facing several of your threats', `A wall is overloaded when it is the safe switch-in for two or more of your Pokémon that each chip it for ${T.overloadChip}%+ (combined ${T.overloadSum}%+), and it's on ${T.overloadMinUsage}%+ of teams.`, '');
      for (const o of a.overload.filter((x) => x.overloaded)) L.push(`- **${o.wall}** (${o.usage.toFixed(0)}%) must answer ${o.facing.map((x) => x.by).join(', ')}; chip per hit: ${o.chippers.map((x) => `${x.by} ${short(x.move)} ${p(x.avg)}`).join(', ')}${o.entry ? ` + Spikes ${p(o.entry)} × ${o.facing.length} entries` : ''} = ${p(o.sum)} combined`);
      const near = a.overload.filter((x) => !x.overloaded && x.chippers.length && x.usage >= T.overloadMinUsage).slice(0, 4);
      if (near.length) L.push(`- Not quite: ${near.map((o) => `${o.wall} (${o.chippers.map((x) => `${x.by} ${p(x.avg)}`).join(', ')})`).join('; ')}`);
      const sleepers = a.disruption.Sleep || [];
      L.push('', '## Next-target chains', `Each threat's answers in order; "removed by" lists teammates that can take that answer out (Explosion, trapping, a fast OHKO, a priority OHKO, Pursuit as it flees; Pursuit fails if its user is asleep or frozen). On a double switch the faster Pokémon switches first.${sleepers.length ? ` Sleep from ${sleepers.join(', ')} can also disable any one of them.` : ''}`, '');
      for (const c of a.chains) if (c.order.length) L.push(`- **${c.by}**: ${c.order.map((o) => `${o.foe} (${p(o.avg)})${o.removers.length ? ` [removed by ${o.removers.join('; ')}]` : ''}`).join(' → ')}`);
      L.push('', '## Enabling: who removes each attacker\'s walls', 'For each attacker, the common switch-ins (5%+) it doesn\'t break, and which teammates remove them reliably (trap, Pursuit, Explosion, fast/priority OHKO) or only chip them (45%+).', '');
      for (const e of a.enable) if (!e.support && e.walls.length) L.push(`- **${e.by}**: ${e.walls.map((w) => `${w.foe} → ${w.removed.length ? w.removed.join('; ') : w.chipped.length ? `chipped by ${w.chipped.join('/')}` : '**nobody**'}`).join(' | ')}`);
      L.push('', '## Divide and conquer: backbones', '');
      for (const b of a.backbones) {
        L.push(`**${b.name}** (${b.note})`);
        for (const m of b.members) {
          const parts = [...m.breakers.map((x) => `${x.by} (${short(x.h.move)} ${p(x.h.avg)})`), ...m.boostedBreakers.map((x) => `${x.by} after ${x.uses} (${short(x.h.move)} ${p(x.h.avg)})`), ...m.tauntBreakers.map((x) => `${x.by} with Taunt after ${x.uses} (${short(x.h.move)} ${p(x.h.avg)}: 2HKOs inside Taunt's 2 turns)`)];
          const oh = m.outhealed.length ? `; chips but it outheals (${p(m.rec)}/turn): ${m.outhealed.map((x) => `${x.by} ${short(x.h.move)} ${p(x.h.avg)}${x.help.length ? ` (enough with ${x.help.join('/')}'s Toxic/Seed/burn)` : ''}`).join(', ')}` : '';
          const ppTag = (x) => (x.pp ? ` (${x.pp} PP${m.pressure ? ' vs Pressure' : ''})` : '');
          const extra = [m.onlyRest ? 'it Rests without Sleep Talk: asleep 2 turns, so a likely 2HKO breaks it' : '', m.countered.length ? `Counter/Mirror Coat would KO: ${m.countered.map((x) => `${x.by} (takes ~${p(x.h.counterBack)} back from ${short(x.h.base)})`).join(', ')}` : '', [...m.breakers, ...m.outhealed].some((x) => x.pp) ? `PP: ${[...m.breakers, ...m.outhealed].filter((x) => x.pp).map((x) => `${x.by}${ppTag(x)}`).join(', ')}` : ''].filter(Boolean);
          L.push(`- ${m.name}: broken by ${parts.length ? parts.join(', ') : '**nobody**'}${oh}${extra.length ? `; ${extra.join('; ')}` : ''}${m.boomers.length ? `; Explosion removes it: ${m.boomers.map((x) => `${x.by} ${p(x.h.avg)}`).join(', ')}` : ''}${m.pursuers.length ? `; Pursuit punishes it switching out: ${m.pursuers.map((x) => `${x.by} ${p(x.h.avg)}`).join(', ')}` : ''}; pivots into it: ${m.pivots.length ? m.pivots.map((x) => `${x.by} (takes ≤${p(x.h.hi)})`).join(', ') : 'none'}`);
        }
        L.push('');
      }
      L.push('## Setup sweepers', 'Stoppers include common second sets (e.g. CB Metagross, Toxic/Protect Skarmory).', '');
      for (const s of a.sweepers.list) {
        L.push(`**${s.by}** after ${s.uses} (${Object.entries(s.boosts).map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${k}`).join(', ')}; speed ${s.speed})`);
        L.push(`- Outspeeds and OHKOs: ${s.swept.length ? s.swept.map((r) => r.foe).join(', ') : 'none'}`);
        if (s.tauntBeats.length) L.push(`- Beats with Taunt (one more boost, then 2HKOs inside Taunt's 2 turns): ${s.tauntBeats.map((r) => `${r.foe} ${p(r.h.avg)}/hit`).join(', ')}`);
        if (s.tanks.length) L.push(`- Moves second but sets up and OHKOs (average damage taken meanwhile): ${s.tanks.map((t) => `${t.foe} (after ${t.k} use${t.k > 1 ? 's' : ''}, takes ~${p(t.taken)})`).join(', ')}`);
        L.push(`- Stopped by: ${s.stoppers.map((r) => r.foe).join(', ') || 'none'}`);
        if (s.statusStop.length) L.push(`- Status that can stop it: ${s.statusStop.map((x) => `${x.foe} (${x.move}${x.notes.length ? `; ${x.notes.join(', ')}` : ''})`).join(', ')}`);
        if (s.phazers.length) L.push(`- Of those, phazers that can't hurt it (Roar/Whirlwind/Haze): ${s.phazers.join(', ')}`);
        if (s.countered.length) L.push(`- Counter/Mirror Coat would KO it before it KOs them: ${s.countered.join(', ')}`);
        if (s.revenge.length) L.push(`- Priority can revenge-kill it regardless of speed: ${s.revenge.map((x) => `${x.foe} (${short(x.h.base)} ${p(x.h.lo)}–${p(x.h.hi)})`).join(', ')}`);
        if (s.intimidators.length) L.push(`- Intimidate cuts its Attack when these switch in: ${[...new Set(s.intimidators.map((x) => x.replace(/ \(.*\)$/, '')))].join(', ')}`);
      }
      if (a.sweepers.pairs.length) { L.push('', 'Sweepers breaking each other\'s stoppers:'); for (const pr of a.sweepers.pairs) L.push(`- ${pr.b} breaks ${pr.a}'s stoppers: ${pr.helped.join(', ')}`); }
      if (a.pass) {
        L.push('', `## Baton Pass speed (from ${a.pass.passer}, +${a.pass.spe} Spe)`, '**Note: Speed Pass Clause makes this illegal in today\'s Gen 3 OU.**', '');
        for (const r of a.pass.rows) L.push(`- ${r.by} (${r.speed} Spe): outspeeds and OHKOs ${r.swept.join(', ') || 'none'}; outspeeds and 2HKOs ${r.twoHKO.join(', ') || 'none'}`);
      }
      L.push('', '## Defence: who can pivot into each threat', `Second sets shown in brackets after the standard set.${a.env.spikesOnMe ? ` Each switch-in also loses Spikes damage (${a.env.spikesOnMe.toFixed(1)} expected layers: ${p(spikesCost({ species: 'Snorlax', ability: '' }, a.env.spikesOnMe))}; Flying/Levitate immune), shown as +x%.` : ''}`, '');
      L.push(`"Answers" pivot into it *and* 2HKO it back; "walls" switch in (≤50% with Spikes) and heal more per turn than it does; "traps" = Arena Trap/Magnet Pull users that catch and KO it; a burn from its Will-O-Wisp can take a physical answer away. (Int) = Intimidate cut its physical hit.${a.myWish.length ? ` Wish from ${a.myWish.join('/')} heals the Pokémon that receives it 50% of *its own* max HP at the end of the next turn (Gen 3), so pivots can be topped up.` : ''}`, '');
      for (const t of a.pivots) L.push(`- ${t.primary ? '' : '  '}${t.foe} (${t.usage.toFixed(0)}%): ${t.pivots.length ? t.pivots.map((x) => `${x.by} ≤${p(x.h.hi)}${x.intim ? ' (Int)' : ''}${x.entry ? ` +${p(x.entry)}` : ''}`).join(', ') : '**no pivot**'}; answers: ${t.answers.join(', ') || '**none**'}${t.walls.length ? `; walls: ${t.walls.join(', ')}` : ''}${t.traps.length ? `; traps: ${t.traps.join(', ')}` : ''}${t.onLock.length ? `; on its Choice lock: ${t.onLock.join(', ')}` : ''}${t.lost.length ? ` (lost to burn: ${t.lost.join(', ')})` : ''}${t.screenPivots.length ? `; with your screens up also: ${t.screenPivots.join(', ')}${t.breaksScreens ? ' (but its Brick Break shatters them)' : ''}` : ''}`);
      const thin = a.pivots.filter((x) => x.pivots.length <= 1 && x.usage >= 5);
      L.push('', `Thin spots on 5%+ of teams (0–1 pivots): ${thin.map((x) => `${x.foe}${x.pivots.length ? ` (${x.pivots[0].by} only)` : ' (none)'}`).join(', ')}`);
      const noAns = a.pivots.filter((x) => !x.answers.length && !x.walls.length && !x.traps.length && !x.onLock.length && x.usage >= 10);
      L.push('', `No answer, wall or trap on 10%+ of teams: ${noAns.map((x) => `${x.foe}${x.lost.length ? ' (burns its answers)' : ''}`).join(', ') || 'none'}`);
      L.push('', '## Threat check', 'Every threat set: the field, its second sets, and Smogon\'s analysis sets for those Pokémon (marked *analysis*). Setup sweepers are judged **after** setting up (DD/SD/Agility once, CM/Curse/Bulk Up twice). Stopped by: outspeeds and OHKOs, priority OHKO, answers (switches in at ≤50% with Spikes and 2HKOs back), walls it (heals more per turn, vs setup sweepers even after two more boosts), phazes it, cripples it with status, or traps and KOs it. "Threatens" = members it likely 2HKOs.', '');
      const unchecked = a.threats.filter((t) => !t.by.length).sort((x, y) => y.usage - x.usage);
      const checkedSetup = a.threats.filter((t) => t.by.length && t.boosted).sort((x, y) => y.usage - x.usage);
      L.push(`**Unchecked (${unchecked.length}):**`);
      for (const t of unchecked) L.push(`- **${t.foe}**${t.calc ? ' *analysis*' : ''}${t.boosted ? ` after ${t.uses}` : ''}: threatens ${t.threatens.join(', ') || 'no one outright'}`);
      L.push('', '**Setup sweepers and what stops them:**');
      for (const t of checkedSetup) L.push(`- ${t.foe}${t.calc ? ' *analysis*' : ''} after ${t.uses}: ${t.by.map((x) => `${x.by} (${x.ways.join('; ')})`).join(', ')}${t.threatens.length ? `. Threatens ${t.threatens.join(', ')}` : ''}`);
      const choice = a.threats.filter((t) => t.choice && t.by.length).sort((x, y) => y.usage - x.usage);
      if (choice.length) {
        L.push('', '**Choice Band threats and what stops them** (locked into the move it picked against your other Pokémon):');
        for (const t of choice) L.push(`- ${t.foe}${t.calc ? ' *analysis*' : ''}: ${t.by.map((x) => `${x.by} (${x.ways.join('; ')})`).join(', ')}`);
      }
      L.push('', '## Status you inflict', 'Targets the user can switch into (their strongest hit does ≤50%). Burn: threats (50%+ to two of your team) whose damage drops 35%+. Paralysis: threats your team then outspeeds and breaks. Toxic/Leech Seed: recovering or passive walls (Toxic restarts at 1/16 when the target switches, Leech Seed ends, and Natural Cure cures, so against those it mainly forces a switch). Plus who is immune and what blunts it.', '');
      const nm = (e) => `${e.foe}${e.notes.length ? ` [${e.notes.join(', ')}]` : ''}`;
      for (const r of a.statusOff) {
        const parts = [];
        if (r.crippled.length) parts.push(`cripples ${r.crippled.map((e) => `${nm(e)} −${p(100 * e.drop)}`).join(', ')}`);
        if (r.turned.length) parts.push(`turns ${r.turned.map((e) => `${nm(e)} → ${e.who.join('/')}`).join(', ')}`);
        if (r.worn.length) parts.push(`wears down ${r.worn.map((e) => `${nm(e)}${e.rec ? ` (heals ${p(e.rec)})` : ''}`).join(', ')}`);
        if (r.targets.length) parts.push(`safe sleep targets: ${r.targets.map((e) => e.foe).join(', ')}`);
        L.push(`- **${r.by}** ${r.move}${r.chance ? ` (${r.chance}% chance per hit)` : accOf(r.move) < 100 ? ` (${accOf(r.move)}% acc)` : ''}${r.st === 'par' ? ' [paralysis: Speed ÷4 and 1 turn in 4 lost]' : r.st === 'slp' ? ' [1–4 turns; Sleep Clause]' : ''}: ${parts.join('; ') || 'no clear target it can switch into'}${r.immune.length ? `. Immune: ${r.immune.join(', ')}` : ''}${r.risky ? `. Too risky to switch into ${r.risky} others` : ''}`);
      }
      L.push('', '## Status used against you', `Opposing status moves that cripple two or more of your Pokémon (burn: physical attackers; paralysis: members that lose 5+ speed matchups; sleep: anyone), and who can take it for the team (immune or self-curing, and able to switch in).${a.statusDef.cleanse.length ? ` Team cure: Aromatherapy/Heal Bell on ${a.statusDef.cleanse.join(', ')}.` : ' No Aromatherapy/Heal Bell on the team.'}`, '');
      for (const x of a.statusDef.list.slice(0, 12)) L.push(`- ${x.foe} (${x.usage.toFixed(0)}%) ${x.move}: hurts ${x.hurt.join(', ')}; absorbed by ${x.absorb.join(', ') || '**nobody**'}`);
      if (a.theirScreens) {
        L.push('', '## Under their screens', 'They carry Reflect/Light Screen: your best hits while screens are up (5 turns). Brick Break shatters them first.', '');
        for (const t of a.theirScreens) L.push(`- **${t.by}**${t.brick ? ' (has Brick Break)' : ''}: ${t.rows.map((r) => `${r.foe} ${p(r.h.avg)}`).join(', ')}`);
      }
      L.push('', '## Wish users', '');
      for (const w of a.wishers) L.push(`- ${w.foe}: ${w.best.map((x) => `${x.by} ${short(x.h.move)} ${p(x.h.avg)}`).join(', ')}`);
      L.push('', '## Disruption inventory', '');
      for (const [k, v] of Object.entries(a.disruption)) L.push(`- ${k}: ${v.join(', ')}`);
      return L.join('\n');
    }

    return { setCC: (o) => { env.cc = o; }, clearCache: () => calcCache.clear(), cacheSize: () => calcCache.size, opp: !!OPP, checkThreat, handledBy, statusCheck, withStatus, isOHKO, analyze, analyzeLight, removers, goldilocks, spikesCost: (set, l) => spikesCost(set, l), likely2HKO, intim, sweepers, setEnv, recovery, report, hit, best, boom, speedOf, field, fieldAll, fieldBy, entryBy, threatSets, fromCalc, T, setParty: (t) => { party = t; } };
  }
  return { create, DEFAULTS, BACKBONES };
})();
if (typeof module !== 'undefined') module.exports = Vapi;
