// Needs and jobs: judge a team by the needs its core and key pieces create, and how reliably the team fills them,
// instead of counting checks. Every rule is general (no Pokémon names); each comes from a reason in vapicuno/UD's
// archetype analysis (see tools/workbench/test/milocebi-pool-reasons.md).
//
//   threat    Threats to the team, weighted toward the core: answer them (removal 1, answer 0.8, revenge-kill after chip 0.7,
//             outspeed-and-2HKO or survive-a-hit-and-OHKO from a free switch 0.6, survive and KO after chip 0.5, Choice-lock switch-in 0.6,
//             wall/phaze/status 0.5; a wall that relies on Recover against freeze/flinch/paralysis chances 0.3).
//             One member's removals share its HP: past ~2 expected targets per opposing team, each counts for less.
//   enable    Common switch-ins that wall one of your attackers: remove them (1; wear down then trap 0.8) or break them (0.5).
//   win       What stops each setup sweeper (the win condition): remove or break it.
//   spikes    Spikes bait: grounded members that heal back what they lose and switch in a lot pay for every layer on your side.
//   spikesOut A Spikes team's win condition: layers that stay on their side (opposing spinners handled).
//   protect   Opposing trappers that can trap and KO a key piece (core, Spiker, setup sweeper): someone removes the trapper.
//   breaking  An offensive team needs a breaker that hits its real target hard, with teammates that switch into its punishers.
//   glue      Attack types that hit two or more members super effectively and that nobody resists: a resist.
//   speed     Opposing Pokémon faster than your attackers that they'd break once it's paralyzed: a member that switches in and paralyzes it.
//   sustain   Members that switch in a lot with no recovery of their own: Wish from a teammate.
//   lock      Choice Band momentum: opposing Pokémon that switch in safely on a Choice member's likely locks and threaten the team.
//   (protect) The only member providing the win condition (the only Spiker, the only setup sweeper) is a single point of failure:
//             trappers that can remove it count at the scale of the win condition.
// Unmet need = sum over needs of archetype weight × need weight × (1 − how well it's filled). Lower is better.
'use strict';

function makeNeeds(V, D, sp) {
  const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const md = (n) => D.moves[id(String(n).replace(/^Hidden Power.*/, 'Hidden Power'))] || {};
  // archetype weights: which needs matter (from how each archetype wins); stall doesn't win by breaking, and Spikes rack up
  // over a long stall game
  const ARCH = {
    offense: { winBy: 'breaking', coreUse: 1, lock: 1, attrition: 0, threat: 1, enable: 1, win: 0, spikes: 1, spikesOut: 0, protect: 1, breaking: 1, glue: 1, speed: 1, sustain: 0.5 },
    curselax: { winBy: 'setup', coreUse: 1, lock: 1, attrition: 0, threat: 1, enable: 1, win: 1, spikes: 1, spikesOut: 0, protect: 1, breaking: 0.5, glue: 1, speed: 1, sustain: 0.5 },
    // balance (a defensive core that holds, with breakers that clean up): between offense and stall on every axis it differs
    // Milotic/Celebi offensive balance (article #1): "the playstyle involves trapping counters to one's offenses", so enabling
    // counts as on offense (1); and it plays at offense's pace, where Spikes don't rack up the way they do over a long stall
    // game ("Magneton is more commonly found in offensive variants"; "defensive variants would prefer Claydol ... because
    // Spikes damage really racks up over a large number of turns in stall builds"): Spikes 1, as on offense
    balance: { trade: 0.75, coreUse: 1, lock: 1, attrition: 0.5, winBy: 'breaking', threat: 1, enable: 1, win: 0, spikes: 1, spikesOut: 0, protect: 1, breaking: 0.5, glue: 1, speed: 0.5, sustain: 0.75 },
    stall: { trade: 0.5, coreUse: 1, lock: 1, attrition: 1, winBy: 'spikes', threat: 1, enable: 0, win: 0, spikes: 2, spikesOut: 1, protect: 1, breaking: 0, glue: 1, speed: 0, sustain: 1 },
  };
  // archetype identities, from what each article says the archetype is (set by the user's choice, 2026-12-02):
  //   physical   its breakers are physical (the attackers Skarmory and Forretress would wall): Magneton Offense, Milotic/Celebi balance
  //   sand       sand is part of the plan (Tyranitar forces switches into Spikes and sand): SkarmBliss TSS
  //   spikeless  no Spikes; every member hits Skarmory hard or disables it; about five members hit Blissey: Spikeless Offense
  ARCH.balance.physical = 1; ARCH.balance.identity = 1;
  // Magneton Offense (article #2): "wallbreaking with Magneton, softening checks in the midgame with four on the team, and
  // using fast physical cleaners in the endgame". Magneton is the breaker (the physical rule doesn't apply to the core),
  // and the second half of the plan is a fast physical cleaner (Dragon Dance, Swords Dance, Agility, a Salac pinch) whose
  // stoppers the team removes or breaks, in place of a second breaker
  // and it's "an archetype of physical offense": four on the team soften checks in the midgame, so about four members are
  // physical attackers (Snorlax is the usual special wall: "Celebi/Blissey lose momentum")
  // Spikes count for half on both fast offenses: Magneton Offense plays too fast for them to rack up ("HP Grass Magneton is
  // more common than HP Fire, which is seen mostly on slower teams that want to avoid spikes at all costs"), and Spikeless
  // Offense keeps the Spiker from laying them by pressure instead of spinning ("preventing the opponent from spiking without
  // taking heavy damage"; its identity needs make every member hit Skarmory hard)
  ARCH.magoff = Object.assign({}, ARCH.offense, { physical: 1, identity: 1, cleaner: 1, win: 1, physOffense: 1, spikes: 0.5 });
  ARCH.tss = Object.assign({}, ARCH.stall, { sand: 1, identity: 1 });
  // Spikeless Offense plays by trades (article #4: "its success highly depends on making the trades on the right glues";
  // "CB Metagross' Explosion has a high chance to 1hko Skarmory"; it "frequently falls behind in numbers ... but relies on a
  // comeback with a cleaner"): an Explosion that removes a wall counts as removing it for the breakers, and members aren't
  // expected to heal back up (no sustain need)
  ARCH.spikeless = Object.assign({}, ARCH.offense, { spikeless: 1, identity: 1, trades: 1, sustain: 0, spikes: 0.5 });
  // curselax, balance and stall here are the Milotic + Celebi archetypes (article #1), not stall or balance in general.
  // Reasons the article gives for Milotic/Celebi teams go behind this flag, so they never leak into TSS (built from stall).
  ARCH.curselax.milocebi = 1; ARCH.balance.milocebi = 1; ARCH.stall.milocebi = 1;
  // Porygon2 archetypes (article #5): "Porygon2 traps Dugtrio, which otherwise kills several key offensive threats and glues"
  // (Heracross, Superachi/Superbi, Raikou; Defensive Jirachi, Celebi, Metagross, Tyranitar "also appreciate Dugtrio gone").
  // Identity: the team is built of grounded members that Dugtrio would trap and KO, so Porygon2's Trace trap is put to use
  // (dugBait: about three of them).
  //   p2off   offensive Porygon2: "a bunch of grounded hard hitters ... in conjunction with grounded special offenses", breaking
  //   cmspam  Calm Mind Spam: Calm Mind sweepers win once the special walls are baited or broken (a setup win condition)
  ARCH.p2off = Object.assign({}, ARCH.offense, { identity: 1, dugBait: 1 });
  ARCH.cmspam = Object.assign({}, ARCH.curselax, { identity: 1, dugBait: 1, milocebi: 0, cmWin: 1 });
  // ---- generated archetypes (test/gen_screen.js): a plan built from the same building blocks, named 'gen:<base>+<mod>+...'
  //   bases: offense (two breakers), balance (a defensive core with breakers; the generic weights, before any article's
  //          tuning), stall (Spikes + phazing), setup (a setup sweeper whose stoppers are removed)
  //   mods:  sand (a Sand Stream user), spikeless (no Spikes, everyone hits Skarmory, five hit Blissey, plays by trades),
  //          physical (Magneton-Offense style: about four physical attackers, a fast physical cleaner, momentum),
  //          dugBait (grounded members Dugtrio would trap: a Porygon2-style plan), cm (several bulky Calm Mind users)
  const GEN_BASE = {
    offense: ARCH.offense,
    balance: { trade: 0.75, coreUse: 1, lock: 1, attrition: 0.5, winBy: 'breaking', threat: 1, enable: 0.5, win: 0, spikes: 1.5, spikesOut: 0, protect: 1, breaking: 0.5, glue: 1, speed: 0.5, sustain: 0.75 },
    stall: { trade: 0.5, coreUse: 1, lock: 1, attrition: 1, winBy: 'spikes', threat: 1, enable: 0, win: 0, spikes: 2, spikesOut: 1, protect: 1, breaking: 0, glue: 1, speed: 0, sustain: 1 },
    setup: { winBy: 'setup', coreUse: 1, lock: 1, attrition: 0, threat: 1, enable: 1, win: 1, spikes: 1, spikesOut: 0, protect: 1, breaking: 0.5, glue: 1, speed: 1, sustain: 0.5 },
  };
  const GEN_MOD = {
    sand: { sand: 1, identity: 1 },
    spikeless: { spikeless: 1, identity: 1, trades: 1, sustain: 0, spikes: 0.5 },
    physical: { physical: 1, identity: 1, cleaner: 1, win: 1, physOffense: 1, spikes: 0.5 },
    dugBait: { identity: 1, dugBait: 1 },
    cm: { identity: 1, cmWin: 1 },
  };
  // Archetypes #6–#9 (article, added 2026-12-03). Start from the generic bases; article rules are added as they're needed.
  //   ptar       #6 Pursuit Tyranitar: the glue between threatening offense and sturdy defense (balance)
  //   spikesoff  #7 Special Spikes Offense: fast special attackers force switches into Spikes; one strong physical attacker
  //              for Blissey (UD) — Spikes on their side are part of its plan, and its identity is special offense
  //   dugstall   #8 Dugtrio Stall: Spikes, healing loops, Dugtrio trapping grounded threats (stall)
  //   bulkysetup #9 Bulky Setup Balance: Rest Suicune and Curse Snorlax come in at full HP for the endgame, so Spikes
  //              on your side count double (setup, spikes 2)
  //   threatbal  #9 Balance with an Immediate Offensive Threat (balance)
  //   magdol     #9 Bulky Offense with Spikes Control: Magneton + Claydol keep Spikes off; the win condition is one of
  //              several setup sweepers (setup, spikes 1.5)
  // Pursuit Tyranitar: "many mons that appreciate Gengar and the other birds gone ... Double-trapping Gengar, the birds, and
  // Skarmory ... enables especially Aerodactyl, Flygon and Gyarados": its removals must open the way for teammates
  // (the core-use need), and enabling counts fully
  ARCH.ptar = Object.assign({}, GEN_BASE.balance, { coreUseOn: 1, enable: 1 });
  // Special Spikes Offense doesn't win by breaking walls ("fast sweepers ... force many opposing mons out ... to rack up spikes
  // damage, either breaking the wall directly or enabling an alternate endgame"): its win condition is Spikes plus phazing
  // and fast attackers forcing switches, like stall's, and its attackers aren't expected to heal (fast pace)
  ARCH.spikesoff = Object.assign({}, ARCH.offense, { winBy: 'spikes', spikesOut: 1, breaking: 0, sustain: 0, identity: 1, specialOff: 1 });
  // Dugtrio Stall: "Dugtrio is really versatile enabler" — Tyranitar, Magneton, Heracross, Metagross, Celebi gone free
  // Rest Suicune, Rest Zapdos and CM Jirachi: its removals must open the way for teammates (core use)
  ARCH.dugstall = Object.assign({}, GEN_BASE.stall, { coreUseOn: 1 });
  // and "Pursuit Tyranitar does not synergize well with this archetype due to sand": no Sand Stream on your side
  ARCH.bulkysetup = Object.assign({}, GEN_BASE.setup, { spikes: 2, identity: 1, noSand: 1 });
  // Balance with an Immediate Threat: "relying more on keeping threats healthy as they hammer away at walls ... some form of
  // recovery, such as Wish support from Blissey or Jirachi, or Leech Seed from Celebi is greatly appreciated"; "the choice
  // of special wall" (Blissey or Celebi) sets its pace: Wish or Leech Seed support, and a special wall
  ARCH.threatbal = Object.assign({}, GEN_BASE.balance, { identity: 1, threatSupport: 1 });
  // "decides from several options what the win condition is, and uses all other five mons to remove threats": two or more
  // setup win conditions, a stopper counting for the share of them it stops
  ARCH.magdol = Object.assign({}, GEN_BASE.setup, { spikes: 1.5, identity: 1, multiWin: 1 });
  // Archetypes from Smogon's ADV OU Sample Teams thread (added 2026-12-04), on the generic bases:
  //   superman   Superman TSS: TSS where Flygon and Jirachi don't take Spikes damage and Jirachi's Wish keeps it healthy
  //   smeargle   Smeargle Offense: a suicide lead lays Spikes or spreads sleep, then fast breakers and a late cleaner
  //   bpass      Swords Dance / Calm Mind Baton Pass: a passer hands boosts to breakers and a cleaner (setup)
  //   beatdown   Skarmory Beatdown: Spikeless, lures and chips Skarmory, spins away the opponent's Spikes
  //   quadband   Quad Band: four Choice Band users overwhelm early, a trapper removes the last wall, a fast cleaner finishes
  ARCH.superman = Object.assign({}, ARCH.tss);
  ARCH.smeargle = Object.assign({}, ARCH.offense, { spikes: 1.5, identity: 1 });
  ARCH.bpass = Object.assign({}, GEN_BASE.setup, { identity: 1 });
  ARCH.beatdown = Object.assign({}, ARCH.spikeless);
  ARCH.quadband = Object.assign({}, ARCH.offense, GEN_MOD.physical);
  const genCache = {};
  function genProfile(name) {
    if (genCache[name]) return genCache[name];
    const m = /^gen:(\w+)((?:\+\w+)*)$/.exec(name || ''); if (!m || !GEN_BASE[m[1]]) throw new Error(`unknown archetype ${name}`);
    const W = Object.assign({}, GEN_BASE[m[1]]); for (const mod of m[2].split('+').filter(Boolean)) Object.assign(W, GEN_MOD[mod]);
    return (genCache[name] = W);
  }
  // reliability of a removal line from removers(): wear down then trap 0.8; a lock-dependent Trace trap: share of locks beaten
  // Explosion removes one Pokémon a game: its credit is spread over the targets you can expect on one opposing team
  let boomCap = {};
  // how surely a removal takes the target out. Trapping, Pursuit, Explosion and Choice-lock KOs can't be avoided. A faster OHKO
  // can: the wall just switches out and comes back later, so it lands only on a free switch or a surprise (like the other
  // free-switch exchanges, 0.6). Either way, times the move's accuracy.
  // a trap or Pursuit removal needs the trapper in front of its target. If the target hits it hard (over half its HP with
  // Spikes), it can only get in after a KO or on a read (a double switch): opts.trapRead scales that case (default 1, as
  // before). Fitted with test/fit.js.
  let trapRead = 1, teamNow = [], envNow = null;
  // Global weights fitted to the builders' choices across all 14 archetype tests (test/fit.js, test/fit-1.md, 2026-12-03):
  // one multiplier per need kind on top of each archetype's own profile, and the read reliability of a trap or Pursuit
  // removal the trapper can't safely switch in for. Choice-lock punishment was capped at ×2 (uncapped the fit wanted ×4.3).
  // opts.globalWeights === true turns them on (off by default since the confirming searches, 2026-12-03).
  const FIT_G = {"threat": 0.438, "enable": 0.911, "win": 0.25, "spikes": 0.37, "spikesOut": 0.799, "protect": 0.727, "breaking": 0.245, "glue": 0.963, "speed": 0.455, "sustain": 0.37, "lock": 2, "attrition": 0.592, "coreUse": 0.963};
  const FIT_TRAPREAD = 0.3;
  const readRel = (by, fset) => { if (trapRead === 1 || !fset) return 1; const m = teamNow.find((x) => x.species === by); if (!m) return 1; return V.best(fset, m, V.intim(fset, m)).hi + V.spikesCost(m, envNow ? envNow.spikesOnMe : 0) <= 50 ? 1 : trapRead; };
  const remRel = (x, fset) => {
    if (fset && typeof fset === 'object' && /\((traps and KOs|Pursuit as it switches out|Traces)/.test(x)) return remRel0(x) * readRel(x.split(' (')[0], fset);
    return remRel0(x);
  };
  const remRel0 = (x) => {
    const acc = (/\[(\d+)% acc/.exec(x) || [0, 100])[1] / 100;
    const m = / (\d+) of (\d+) locks\)$/.exec(x); if (m) return +m[1] / +m[2];
    if (/Explosion/.test(x)) return boomCap[x.split(' (')[0]] || 1;
    if (/\(outspeeds and OHKOs/.test(x)) return 0.6 * acc;
    return (/worn it down/.test(x) ? 0.8 : 1) * acc;
  };
  const REMOVAL = /^(outspeeds and OHKOs|priority|traps and KOs|revenge-kills it after chip)/;
  const haxy = (set) => set && set.moves.some((m) => { const s = md(m).secondary; return s && s.chance >= 10 && (s.status === 'frz' || s.status === 'par' || s.volatileStatus === 'flinch'); });
  // checks that need a teammate to faint first (revenge kills, free switches, beating a Choice lock after a KO). A stall team
  // plans to keep its Pokémon and win slowly, so it checks by walling, phazing, status or trapping; trades count for less.
  const TRADE = /^(Explosion trade|revenge-kills|outspeeds and 2HKOs it from a free switch|survives a hit and|beats it on the Choice lock after|outspeeds and OHKOs|priority)/;
  let tradeW = 1;
  function wayRel(w, tset) { return (TRADE.test(w) ? tradeW : 1) * wayRel0(w, tset); }
  function wayRel0(w, tset) {
    if (/once worn down/.test(w)) return 0.8;  // trapping a worn-down target (same weight as removers' "worn it down")
    if (/^Explosion trade/.test(w)) return 0.6;  // costs the user too
    if (/^spins its Spikes away|^Taunt shuts it down/.test(w)) return 0.5;
    if (/^revenge-kills it after chip/.test(w)) return 0.7;  // needs the chip to have landed first
    if (/^outspeeds and 2HKOs it from a free switch/.test(w)) return 0.6;
    if (/^survives a hit and OHKOs it from a free switch/.test(w)) return 0.6;
    if (/^survives a hit and KOs it after chip/.test(w)) return 0.5;
    if (REMOVAL.test(w)) return 1;
    if (/^answers/.test(w)) return 0.8;
    if (/^switches in on the Choice lock/.test(w)) return 0.6;
    if (/^beats it on the Choice lock after it KOs/.test(w)) return 0.6;
    if (/^walls it/.test(w)) return haxy(tset) ? 0.3 : 0.5;
    if (/wears it down while it boosts/.test(w)) return 0.5;
    if (/^sets up on it and beats it/.test(w)) return 0.6;
    if (/^punishes it after one boost/.test(w)) return 0.6;
    return 0.5; // phazing, status
  }
  const setOf = Object.fromEntries(V.threatSets.map((t) => [t.name, t.set]));
  const baseName = (n) => n.replace(/ \(.*\)$/, '');
  const grounded = (s) => !sp(s.species).types.includes('Flying') && s.ability !== 'Levitate';
  const union = (levels) => 1 - levels.reduce((p, x) => p * (1 - x), 1);
  // type effectiveness of an attacking type on a set (abilities included)
  function eff(set, T) {
    let m = sp(set.species).types.reduce((x, t) => x * D.typechart[t][T], 1);
    const ab = set.ability;
    if ((ab === 'Levitate' && T === 'Ground') || (ab === 'Flash Fire' && T === 'Fire') || (ab === 'Volt Absorb' && T === 'Electric') || (ab === 'Water Absorb' && T === 'Water')) m = 0;
    if (ab === 'Thick Fat' && (T === 'Fire' || T === 'Ice')) m *= 0.5;
    return m;
  }
  // share of the field (by usage) whose expected set attacks with each type
  const typeShare = (() => {
    const out = {}, tot = V.field.reduce((t, f) => t + f.usage, 0);
    for (const f of V.field) {
      const types = new Set(f.set.moves.map((m) => { const d = md(m); return d.category && d.category !== 'Status' ? (d.name === 'Hidden Power' ? null : d.type) : null; }).filter(Boolean));
      for (const T of types) out[T] = (out[T] || 0) + f.usage / tot;
    }
    return out;
  })();
  // a trapper that traps and KOs this member
  function trapKO(fset, k) {
    const trapsIt = (fset.ability === 'Arena Trap' && grounded(k)) || (fset.ability === 'Magnet Pull' && sp(k.species).types.includes('Steel')) || fset.ability === 'Shadow Tag';
    if (!trapsIt) return false;
    const o = V.best(fset, k), inc = V.best(k, fset), faster = V.speedOf(fset) > V.speedOf(k);
    // faster: it wins with an OHKO, or a 2HKO the target can't answer with an OHKO; slower: it must survive the return hits
    return faster ? V.isOHKO(o) || (V.likely2HKO(o) && !V.isOHKO(inc)) : (V.isOHKO(o) && inc.hi < 100) || (V.likely2HKO(o) && 2 * inc.hi < 100);
  }

  // opts: { core: [species], arch: 'offense'|'curselax'|'stall' }
  // the archetype's way to win: with none at all the team can't win games, so that hole outranks any single threat
  // (a threat's severity is at most ~4.5: it 2HKOs the whole team and nothing checks it)
  const WIN = 500;
  let ddTarSet = null; const ddTar = () => { if (ddTarSet === null) { const cs = V.threatSets.find((t) => t.name === 'Tyranitar (Fast Dragon Dance)'); ddTarSet = cs ? cs.set : false; } return ddTarSet || null; };
  function evaluate(team, opts = {}) {
    const W = ARCH[opts.arch || 'offense'] || genProfile(opts.arch), core = new Set(opts.core || []);
    tradeW = W.trade || 1; trapRead = opts.trapRead != null ? opts.trapRead : opts.globalWeights === true ? FIT_TRAPREAD : 1; teamNow = team;
    V.setEnv(team);
    const a = V.analyzeLight(team), env = a.env; envNow = env;
    // chance an opposing Pokémon is on the team you face: its usage on the ladder; certain against one known team
    const present = (u) => (V.opp ? 1 : u / 100);
    boomCap = {};
    for (const m of team) if (m.moves.some((x) => x === 'Explosion' || x === 'Self-Destruct')) {
      const exp = V.field.reduce((t, f) => { const b = V.boom(m, f.set); return t + (b && b.avg >= 70 ? present(f.usage) : 0); }, 0);
      boomCap[m.species] = exp > 1 ? 1 / exp : 1;
    }
    const needs = [];
    const GW = opts.globalWeights === true ? FIT_G : {}; // off by default: the confirming searches got worse (test/fit-1.md)
    const add = (kind, label, w, filled, by, at = {}) => { if (w > 0 && W[kind]) needs.push({ kind, label, w: w * W[kind] * (GW[kind] == null ? 1 : GW[kind]), filled: Math.max(0, Math.min(1, filled)), by: by || [], opp: at.opp || null, p: at.p || 1 }); };

    // threats: one need per opposing Pokémon (its standard set, second sets by share, analysis sets 0.35 each), weighted toward
    // the core; each member's removal jobs share its HP (past 3 Pokémon, each counts for less)
    const groups = new Map();
    for (const t of a.threats) {
      const base = baseName(t.foe), g = groups.get(base) || { base, usage: 0, coreHit: 0, otherHit: 0, sets: [] };
      const coreHit = team.filter((m) => core.has(m.species) && t.threatens.some((x) => x.startsWith(`${m.species} (`))).length;
      g.coreHit = Math.max(g.coreHit, coreHit); g.otherHit = Math.max(g.otherHit, t.threatens.length - coreHit);
      if (!t.calc && t.foe === base) g.usage = t.usage;
      const share = t.calc ? 0.35 : t.foe === base ? 1 : Math.max(0.1, t.usage / ((V.fieldBy[base] || { usage: t.usage }).usage || 1));
      g.sets.push({ t, share, lv: t.by.map((x) => ({ by: x.by, rel: Math.max(...x.ways.map((w2) => wayRel(w2, setOf[t.foe]) * (/^traps/.test(w2) ? readRel(x.by, setOf[t.foe]) : 1))), removal: x.ways.some((w2) => REMOVAL.test(w2)) })) });
      groups.set(base, g);
    }
    // a member's removal jobs share its HP: what matters is how many of its targets show up on one opposing team
    // (sum of their usage / 100), against about 2 removals per game
    const load = {};
    for (const g of groups.values()) { const who = new Set(); for (const st of g.sets) for (const x of st.lv) if (x.removal) who.add(x.by); const u = present(g.usage || Math.max(...g.sets.map((x) => x.t.usage))); for (const b of who) load[b] = (load[b] || 0) + u; }
    const cap = (b) => (load[b] > 2 ? 2 / load[b] : 1);
    for (const g of groups.values()) {
      const usage = g.usage || Math.max(...g.sets.map((x) => x.t.usage));
      const tot = g.sets.reduce((t, x) => t + x.share, 0);
      const filled = g.sets.reduce((t, x) => t + x.share * union(x.lv.map((y) => y.rel * (y.removal ? cap(y.by) : 1))), 0) / tot;
      const by = [...new Set(g.sets.flatMap((x) => x.lv.map((y) => y.by)))];
      add('threat', `${g.base}${g.coreHit ? ' (threatens the core)' : ''}`, usage * (0.5 + g.coreHit), filled, by, { opp: g.base, p: usage / 100 });
    }
    // attrition (how stall wins besides Spikes: outlasting): for each opposing Pokémon, a check the team can use again and again
    // without losing a member. Walling, phazing, status, wearing it down and trapping it count fully (a hax-prone threat
    // walled: 0.6); answering it counts 0.8 if the answerer heals (Recover, Wish, Rest...), 0.4 if not (it can only do it a
    // few times); trades (revenge kills, free-switch KOs, Choice-lock exchanges) and Explosion cost a member: 0.
    const memberBy = Object.fromEntries(team.map((m) => [m.species, m]));
    const repRel = (w, by, tset) => {
      if (/Explosion|Self-Destruct/.test(w) || TRADE.test(w)) return 0;
      if (/^answers/.test(w)) return memberBy[by] && V.recovery(memberBy[by]).r > 0 ? 0.8 : 0.4;
      if (/^walls it/.test(w)) return haxy(tset) ? 0.6 : 1;
      return 1;
    };
    for (const g of groups.values()) {
      const usage = g.usage || Math.max(...g.sets.map((x) => x.t.usage));
      const tot = g.sets.reduce((t, x) => t + x.share, 0);
      let rep = 0; const who = new Set();
      for (const st of g.sets) {
        let best = 0;
        for (const x of st.t.by) for (const w2 of x.ways) { const r = repRel(w2, x.by, setOf[st.t.foe]); if (r > best) best = r; if (r > 0) who.add(x.by); }
        rep += st.share * best;
      }
      add('attrition', `outlasting ${g.base} (a repeatable check)`, usage, rep / tot, [...who], { opp: g.base, p: usage / 100 });
    }
    // enabling: each common switch-in that walls one of your attackers is one need: can the team get past it?
    // (removed 1, worn down then trapped 0.8, broken through its recovery 0.6, chipped 0.3)
    const walled = new Map(), attackers = a.enable.filter((e) => !e.support).length || 1;
    for (const e of a.enable) if (!e.support) for (const w of e.walls || []) { const x = walled.get(w.foe) || { usage: w.usage, who: [] }; x.who.push(e.by); walled.set(w.foe, x); }
    for (const [foe, x] of walled) {
      const f = V.fieldBy[foe]; if (!f) continue;
      const rem = V.removers(team, foe, team);
      let rel = rem.length ? (Math.max(...rem.map((x) => remRel(x, f.set)))) : 0;
      const by = rem.map((r) => r.split(' (')[0]);
      const rec = V.recovery(f.set);
      for (const m of team) { const h = V.best(m, f.set); if (h.avg >= V.T.breakAvg) { const v = !rec.r || h.avg >= rec.total ? 0.6 : 0.3; if (v > rel) rel = v; if (v >= 0.6) by.push(m.species); } }
      add('enable', `${foe} walls ${x.who.join(', ')}`, x.usage * (0.5 + 0.5 * x.who.length / attackers), rel, [...new Set(by)], { opp: foe, p: x.usage / 100 });
    }
    // core use: a core member chosen for removing opposing Pokémon (trapping, Pursuit, fast or priority KOs; Explosion is once a
    // game and doesn't count) is only worth it if those Pokémon are walls for your attackers. Need: its targets' usage; filled by
    // the share of them that wall one of your other attackers (vapicuno: build so the rest of the team exploits the core).
    const gByName = {}; const heldBack = (sp0, foe) => { const m = team.find((x) => x.species === sp0); if (!m) return false; const g = gByName[sp0] || (gByName[sp0] = V.goldilocks(m)); return !g.support && g.switchIns.some((c2) => c2.foe !== foe && c2.usage >= 5 && c2.actual.avg >= V.T.breakAvg); };
    if (opts.coreUse === true || (W.coreUseOn && opts.coreUse !== false)) for (const c of team.filter((m) => core.has(m.species))) { // off by default: it can't tell a Magneton physical offense from a Magneton balance that also uses the removal
      let tot = 0, used = 0; const targets = [];
      for (const f of V.field) {
        if (f.usage < 3) continue;
        const rem = V.removers([c], f.name, team).filter((x) => !/Explosion|Self-Destruct/.test(x));
        if (!rem.length) continue;
        tot += f.usage; targets.push(f.name);
        // only attackers held back by it count: ones that hit at least one other common switch-in hard (45%+)
        const w = walled.get(f.name); if (w && w.who.some((x) => x !== c.species && heldBack(x, f.name))) used += f.usage;
      }
      if (tot > 0) add('coreUse', `${c.species}'s removals (${targets.slice(0, 5).join(', ')}) open the way for teammates`, 0.5 * tot, used / tot, [c.species]);
    }
    // identity needs (archetypes that have them): judged against the opposing Skarmory / Blissey actually in the field
    if (W.identity && opts.identity !== false) {
      if (W.sand) add('identity', 'sand on your side (a Sand Stream user)', 0.5 * WIN, team.some((m) => m.ability === 'Sand Stream') ? 1 : 0, team.filter((m) => m.ability === 'Sand Stream').map((m) => m.species));
      if (W.spikeless) {
        add('identity', 'no Spikes (Spikeless Offense)', 0.5 * WIN, team.some((m) => m.moves.includes('Spikes')) ? 0 : 1);
        const sk = V.fieldBy.Skarmory, bl = V.fieldBy.Blissey;
        if (sk) { const ok = team.filter((m) => V.best(m, sk.set).avg >= 35 || m.moves.includes('Taunt') || m.ability === 'Magnet Pull' || (V.boom(m, sk.set) || { avg: 0 }).avg >= 70); add('identity', 'every member hits Skarmory hard or disables it', 0.5 * WIN, ok.length / team.length, ok.map((m) => m.species)); }
        if (bl) { const ok = team.filter((m) => V.best(m, bl.set).avg >= 25); add('identity', 'about five members hit Blissey', 0.3 * WIN, Math.min(1, ok.length / 5), ok.map((m) => m.species)); }
        // "a move on every mon that tries to stop Tyranitar from using Dragon Dance twice, so that a sweep can be prevented by
        // surviving the +1 attack and KO-ing back, perhaps maneuvering with Intimidate": against Fast Dragon Dance Tyranitar at +1,
        // the member survives its best hit (Intimidate counted) and hits back for 70%+, or outspeeds it at +1 and does 70%+
        if (opts.ddTar === true) { const tt = ddTar(); // off by default: it scored both the article team and the engine's pick the same (no help)
          if (tt) { const T1 = Object.assign({}, tt, { boosts: { atk: 1, spe: 1 } });
          const ok = team.filter((m) => { const back = V.best(m, T1).avg, inn = V.best(T1, m, V.intim(T1, m)).hi; return back >= 70 && (inn < 100 || V.speedOf(m) > V.speedOf(T1)); });
          add('identity', 'every member stops a +1 Dragon Dance Tyranitar (survives and hits back)', 0.3 * WIN, ok.length / team.length, ok.map((m) => m.species)); } }
      }
    }
    if (W.identity && W.physOffense && opts.identity !== false) {
      const phys = team.filter((m) => { const atk = m.moves.map(md).filter((d) => d.category && d.category !== 'Status' && d.name !== 'Hidden Power'); return atk.length >= 2 && atk.filter((d) => d.category === 'Physical').length * 2 > atk.length; });
      add('identity', 'about four physical attackers (physical offense)', 0.5 * WIN, Math.min(1, phys.length / 4), phys.map((m) => m.species));
      // momentum: "Snorlax is frequently the special wall of choice, as Celebi/Blissey lose momentum". Passive members (no
      // attacks, or their best hit on the Pokémon that switches into them does under 25%) hand the opponent free turns:
      // one special wall at most
      if (opts.momentum !== false) { const BOOSTM = ['Dragon Dance', 'Swords Dance', 'Agility', 'Calm Mind', 'Bulk Up', 'Curse', 'Belly Drum', 'Tail Glow'];
        // a setup sweeper hits its switch-ins after it boosts, so it isn't passive even if its unboosted hit is small
        const passive = team.filter((m) => !core.has(m.species) && !m.moves.some((x) => BOOSTM.includes(x)) && (() => { const g = V.goldilocks(m); return g.support || !g.realTarget || g.realTarget.actual.avg < 25; })());
        add('identity', 'one passive wall at most (momentum)', 0.3 * WIN, passive.length <= 1 ? 1 : Math.max(0, 1 - 0.5 * (passive.length - 1)), team.filter((m) => !passive.includes(m)).map((m) => m.species)); }
    }
    if (W.identity && W.dugBait && opts.identity !== false) {
      const dug = V.fieldBy.Dugtrio;
      if (dug) { const bait = team.filter((m) => m.species !== 'Porygon2' && trapKO(dug.set, m)); add('identity', 'grounded members that Dugtrio would trap and KO (Porygon2 keeps them safe)', 0.3 * WIN, Math.min(1, bait.length / 3), bait.map((m) => m.species)); }
    }
    // Calm Mind *Spam*: several Calm Mind users, so the special walls can't stop them all ("bulldoze through Blissey with 101 HP
    // Substitutes, CM Baton Pass Celebi or Rest Suicune"): about three
    if (W.identity && W.cmWin && opts.identity !== false) { const top12 = V.field.slice().sort((x, y) => y.usage - x.usage).slice(0, 12), tot12 = top12.reduce((t, f) => t + f.usage, 0); const cm = team.filter((m) => m.moves.includes('Calm Mind') && top12.reduce((t, f) => t + f.usage * V.best(f.set, m).avg, 0) / tot12 < 50); add('identity', 'about three bulky Calm Mind users (Calm Mind Spam)', 0.5 * WIN, Math.min(1, cm.length / 3), cm.map((m) => m.species)); }
    // Special Spikes Offense: "fast special sweepers that have good coverage" (about three special attackers), and "at least
    // one strong physical attacker is still needed ... to at least threaten the Blissey with a double switch" (UD)
    if (W.identity && W.specialOff && opts.identity !== false) {
      const kind = (m) => { const atk = m.moves.map(md).filter((d) => d.category && d.category !== 'Status' && d.name !== 'Hidden Power'); const ph = atk.filter((d) => d.category === 'Physical').length; return atk.length < 1 ? null : ph * 2 > atk.length ? 'phys' : ph * 2 < atk.length ? 'spec' : null; };
      // fast: it outspeeds most of the field (60%+ of opposing Pokémon by usage), so it forces switches instead of trading hits
      const fieldU = V.field.reduce((t, f) => t + f.usage, 0), fast = (m) => V.field.reduce((t, f) => t + (V.speedOf(m) > V.speedOf(f.set) ? f.usage : 0), 0) / fieldU >= 0.6;
      const spec = team.filter((m) => kind(m) === 'spec' && fast(m)); add('identity', 'about three fast special attackers', 0.5 * WIN, Math.min(1, spec.length / 3), spec.map((m) => m.species));
      // and it stays a special offense: the physical attackers are the one or two that threaten Blissey and the chipped
      // physical walls ("bulky physicals overpowering chipped physical walls"), not the bulk of the team
      const phys = team.filter((m) => kind(m) === 'phys'); add('identity', 'mostly special: two physical attackers at most', 0.3 * WIN, phys.length <= 2 ? 1 : Math.max(0, 1 - 0.5 * (phys.length - 2)), team.filter((m) => kind(m) !== 'phys').map((m) => m.species));
      const bl = V.fieldBy.Blissey; if (bl) { const ph = team.filter((m) => kind(m) === 'phys' && V.best(m, bl.set).avg >= 35); add('identity', 'a strong physical attacker that threatens Blissey', 0.3 * WIN, ph.length ? 1 : 0, ph.map((m) => m.species)); }
    }
    if (W.identity && opts.identity !== false) {
      if (W.noSand) add('identity', 'no Sand Stream on your side (sand wears down the win conditions)', 0.3 * WIN, team.some((m) => m.ability === 'Sand Stream') ? 0 : 1);
      if (W.threatSupport) {
        const sup = team.filter((m) => m.moves.includes('Wish') || m.moves.includes('Leech Seed'));
        add('identity', 'Wish or Leech Seed support to keep the threats healthy', 0.3 * WIN, sup.length ? 1 : 0, sup.map((m) => m.species));
        const zap = V.fieldBy.Zapdos, sw = zap ? team.filter((m) => V.recovery(m).r > 0 && V.best(zap.set, m).avg < 30) : [];
        add('identity', 'a special wall (Blissey or Celebi style)', 0.3 * WIN, sw.length ? 1 : 0, sw.map((m) => m.species));
      }
      if (W.multiWin) { const n = a.sweepers.list.length; add('identity', 'several setup win conditions to choose from', 0.4 * WIN, Math.min(1, n / 2), a.sweepers.list.map((s) => s.by)); }
    }
    // win condition, set by the archetype (it's a need of the plan, so a team without one leaves it unmet):
    //   setup: a setup sweeper whose stoppers the team removes or breaks; spikes: layers that stay on their side; offense: breakers
    const winKind = W.winBy;
    const FASTB = ['Dragon Dance', 'Swords Dance', 'Agility'];
    const isCleaner = (s) => { const m = team.find((x) => x.species === s.by); if (!m) return false; const atk = m.moves.map(md).filter((d) => d.category && d.category !== 'Status' && d.name !== 'Hidden Power'); return (m.moves.some((x) => FASTB.includes(x)) || m.item === 'Salac Berry') && atk.filter((d) => d.category === 'Physical').length * 2 > atk.length; };
    const cleanerMode = W.cleaner && opts.cleaner !== false;
    // Calm Mind Spam wins with its Calm Mind users; a Pokémon that stops one of several of them counts for that share, since
    // the others still get through ("bulldoze through Blissey with 101 HP Substitutes, CM Baton Pass Celebi or
    // Rest Suicune"): only Calm Mind sweepers are its win condition
    const cmOnly = W.cmWin && opts.cmWin !== false;
    // and they're bulky: "CM spam candidates don't have the immediate speed, or power" — they set up while taking hits, so
    // each survives two average hits from the common field (usage-weighted, the 12 most used Pokémon)
    const bulkyCM = (m) => { if (!m || !m.moves.includes('Calm Mind')) return false; const top = V.field.slice().sort((x, y) => y.usage - x.usage).slice(0, 12); const tot = top.reduce((t, f) => t + f.usage, 0); return top.reduce((t, f) => t + f.usage * V.best(f.set, m).avg, 0) / tot < 50; };
    const sweeps = winKind === 'setup' ? a.sweepers.list.filter((s) => !cmOnly || bulkyCM(team.find((x) => x.species === s.by))) : cleanerMode ? a.sweepers.list.filter(isCleaner) : [];
    const winScale = cleanerMode && winKind !== 'setup' ? 0.4 : 1; // the cleaner takes the second breaker's place (0.4 of the win scale)
    if (winKind === 'setup' && !sweeps.length) add('win', 'no setup sweeper to win with', WIN, 0);
    if (cleanerMode && winKind !== 'setup' && !sweeps.length) add('win', 'no fast physical cleaner for the endgame', winScale * WIN, 0);
    for (const s of sweeps) for (const r0 of s.stoppers) {
      // a variant's usage is a share of its species' usage: the main set counts only what the variants don't take
      const e = V.entryBy[r0.foe], r = Object.assign({}, r0, { usage: e && e.own != null ? e.own : r0.usage });
      if (r.usage < 3) continue;
      const f = V.fieldBy[baseName(r.foe)]; if (!f) continue;
      const mates = team.filter((m) => m.species !== s.by);
      const fset = setOf[r.foe] || f.set; // the exact set that stops it (second sets and analysis sets included)
      const rem = V.removers(mates, f.name, team, fset);
      const brk = mates.filter((m) => { const h = V.best(m, fset), rec = V.recovery(fset); return h.avg >= V.T.breakAvg && (!rec.r || h.avg >= rec.total); });
      const rel = rem.length ? Math.max(...rem.map((x) => remRel(x, fset))) : brk.length ? 0.5 : 0;
      // a stopper left standing blocks the win condition in every game it appears in: it counts at the win condition's scale
      add('win', `${r.foe} stops ${s.by}`, winScale * r.usage * WIN / 100 / ((cleanerMode && winKind !== 'setup') || cmOnly || W.multiWin ? sweeps.length : 1), rel, [...rem.map((x) => x.split(' (')[0]), ...brk.map((m) => m.species)], { opp: baseName(r.foe), p: r.usage / 100 });
    }
    // Spikes bait: grounded members that the team switches in a lot (pivot into 3+ field Pokémon). Recovery doesn't exempt
    // them: it only buys the HP back with a turn, and a member without it keeps the damage for good.
    const pivotCount = {};
    for (const p of a.pivots) for (const x of p.pivots) pivotCount[x.by] = (pivotCount[x.by] || 0) + 1;
    const bait = team.filter((m) => grounded(m) && (pivotCount[m.species] || 0) >= 3);
    // each expected layer costs a bait member ~1/8 per switch; ~4 switches a game ≈ half its HP; worth 100 per member per layer
    add('spikes', `Spikes on your side (${env.spikesOnMe.toFixed(1)} layers) hurt ${bait.map((m) => m.species).join(', ') || 'no bait'}`, 100 * 0.5 * bait.length * Math.min(1, env.spikesOnMe), 0);
    // Spikes on their side (a Spikes team's win condition)
    // Spikes only hurt when the opponent switches: a Spikes team racks up the damage by forcing switches with phazing
    // (vapicuno: stall wins by "chip damage from Spikes, Roar/Whirlwind and Leech Seed"; TSS forces switches into them).
    // Without a phazer the layers only hurt the opponent's own switches: about half the damage.
    const phazers = team.filter((m) => m.moves.some((x) => ['Roar', 'Whirlwind'].includes(x))).map((m) => m.species);
    const phz = opts.phazing === false || phazers.length ? 1 : 0.5;
    // a Spikes offense: layers on their side are half its plan (the other half is its attackers forcing the switches)
    if (winKind !== 'spikes' && W.spikesPlan) add('spikesOut', `Spikes stay on their side (${env.spikesOnThem.toFixed(1)} layers) for the attackers to force switches into`, 0.5 * WIN, Math.min(1, env.spikesOnThem), team.filter((m) => m.moves.includes('Spikes')).map((m) => m.species));
    if (winKind === 'spikes') add('spikesOut', `Spikes stay on their side (${env.spikesOnThem.toFixed(1)} layers)${phazers.length ? `, phazed into by ${phazers.join(', ')}` : ', no phazer to force switches into them'}`, WIN, Math.min(1, env.spikesOnThem) * phz, phazers);
    // protect key pieces from opposing trappers
    const key = team.filter((m) => core.has(m.species) || m.moves.includes('Spikes') || a.sweepers.list.some((s) => s.by === m.species));
    // single point of failure: the only member that provides the archetype's win condition (the only Spiker on a Spikes team,
    // the only setup sweeper on a setup team). Losing it loses the win condition, so threats to it are worth the win condition.
    const winners = winKind === 'spikes' ? team.filter((m) => m.moves.includes('Spikes')) : winKind === 'setup' ? team.filter((m) => a.sweepers.list.some((s) => s.by === m.species)) : [];
    const solo = winners.length === 1 ? winners[0].species : null;
    for (const f of V.field) {
      if (!['Arena Trap', 'Magnet Pull', 'Shadow Tag'].includes(f.set.ability)) continue;
      const prey = key.filter((k) => trapKO(f.set, k));
      if (!prey.length) continue;
      const rem = V.removers(team, f.name, team).filter((x) => !prey.some((k) => x.startsWith(`${k.species} `)));
      // a lock-dependent removal counts for the key pieces whose lock it beats
      const relFor = (x) => { const m = /comes in after it KOs ([^,]+?), (?:Traces|traps it)/.exec(x); return m ? prey.filter((k) => m[1].split('/').includes(k.species)).length / prey.length : remRel(x, f.set); };
      add('protect', `${f.name} traps and KOs ${prey.map((k) => `${k.species}${k.species === solo ? ' (your only win condition)' : ''}`).join(', ')}`, f.usage * prey.reduce((t, k) => t + (k.species === solo ? WIN / 100 : 1), 0), rem.length ? Math.max(...rem.map(relFor)) : 0, rem.map((x) => x.split(' (')[0]), { opp: f.name, p: f.usage / 100 });
    }
    // breaking: offense overloads walls with two or more breakers. A breaker's power = its damage to its least-hurt common
    // switch-in (5%+) that a teammate doesn't remove and that isn't overloaded (it must also come in on 2+ of your attackers
    // that chip it 20%+, 70%+ combined: vapicuno's overloading); discounted when its punishers have no switch-in (momentum)
    const gold = team.map((m) => V.goldilocks(m));
    const facing = new Map();
    // a hit only wears a wall down if it does more than the wall heals in a turn (Recover / Soft-Boiled / Rest / Wish + Leftovers):
    // chip that the wall heals straight back doesn't overload it
    const healOf = (foe) => { const f = V.fieldBy[foe]; return f && opts.overloadHeal !== false ? V.recovery(f.set).total : 0; };
    team.forEach((m, i) => { if (!gold[i].support) for (const c of gold[i].switchIns) if (c.actual.avg >= 20 && c.actual.avg > healOf(c.foe)) { const x = facing.get(c.foe) || { n: 0, sum: 0 }; x.n++; x.sum += c.actual.avg; facing.set(c.foe, x); } });
    const overloaded = new Set([...facing].filter(([, x]) => x.n >= 2 && x.sum >= 70).map(([f]) => f));
    const bv = [];
    team.forEach((m, i) => {
      const g = gold[i]; if (g.support) return;
      const e = a.enable.find((x) => x.by === m.species) || { walls: [], punishers: [] };
      // Explosion happens once a game: a wall only a teammate's Explosion can remove still stands for the rest of the game
      const removed = new Set((e.walls || []).filter((w) => w.removed.some((x) => opts.boomRemoves || (W.trades && opts.trades !== false) || !/Explosion|Self-Destruct/.test(x))).map((w) => w.foe));
      // a setup breaker boosts once on a switch-in that can't punish it (its strongest hit ≤ 50%), then breaks it
      const ONE = { 'Swords Dance': { atk: 2 }, 'Dragon Dance': { atk: 1, spe: 1 }, 'Calm Mind': { spa: 1, spd: 1 }, 'Bulk Up': { atk: 1, def: 1 }, 'Curse': { atk: 1, def: 1, spe: -1 }, 'Growth': { spa: 1 }, 'Tail Glow': { spa: 2 } };
      // on a setup team the win condition is the breaker once it has set up: slow boosters (Curse, Calm Mind, Bulk Up) twice,
      // as the threat check judges setup sweepers; other breakers still boost once on a switch-in that can't punish them
      const wc = winKind === 'setup' && opts.setupBreaker !== false && a.sweepers.list.some((s) => s.by === m.species);
      const SLOWB = ['Curse', 'Calm Mind', 'Bulk Up', 'Growth'];
      const boost = m.moves.filter((x) => ONE[x]).reduce((b, x) => { const n = wc && SLOWB.includes(x) ? 2 : 1; for (const [k, v] of Object.entries(ONE[x])) b[k] = (b[k] || 0) + v * n; return b; }, {});
      const dmg = (c) => { if (!Object.keys(boost).length) return c.actual.avg; const f = V.fieldBy[c.foe]; if (!f || V.best(f.set, m).hi > 50) return c.actual.avg; return Math.max(c.actual.avg, V.best(m, f.set, boost).avg); };
      g.switchIns.forEach((c) => { c.breakDmg = dmg(c); });
      const left = g.switchIns.filter((c) => c.usage >= 5 && !removed.has(c.foe) && !overloaded.has(c.foe));
      // if every common switch-in is removed or overloaded, its power is what it actually does to them (a wall that chips
      // 20% isn't a breaker just because its teammates do the work)
      const own = g.switchIns.filter((c) => c.usage >= 5 && !removed.has(c.foe));
      // and if teammates remove every one of them, still what it does to them (removal by teammates doesn't make it a breaker)
      const all = g.switchIns.filter((c) => c.usage >= 5);
      const avgOf = (xs) => xs.reduce((t, c) => t + c.breakDmg, 0) / xs.length;
      const power = left.length ? Math.min(...left.map((c) => c.breakDmg)) : own.length ? avgOf(own) : all.length ? avgOf(all) : 0;
      if (typeof process !== 'undefined' && process.env.BVDEBUG) console.log('BV', m.species, 'power', power.toFixed(0), 'left', left.map((c) => `${c.foe} ${c.breakDmg.toFixed(0)}`).join(','), '| removed', [...removed].join(','), '| overloaded', g.switchIns.filter((c) => overloaded.has(c.foe)).map((c) => c.foe).join(','), '| boost', JSON.stringify(boost));
      if (power < V.T.breakAvg) return;
      // physical archetypes: a breaker counts only if most of its attacks are physical (Gen 3 split by type)
      if (W.physical && opts.identity !== false && !(W.cleaner && core.has(m.species))) { const atk = m.moves.map(md).filter((d) => d.category && d.category !== 'Status' && d.name !== 'Hidden Power'); if (atk.filter((d) => d.category === 'Physical').length * 2 <= atk.length) return; }
      const pun = e.punishers || [];
      const covered = pun.filter((p) => { const pv = a.pivots.find((x) => x.foe === p.foe); return pv && pv.pivots.some((x) => x.by !== m.species); });
      const support = pun.length ? covered.reduce((t, p) => t + p.usage, 0) / pun.reduce((t, p) => t + p.usage, 0) : 1;
      bv.push({ by: m.species, v: Math.min(1, power / 100) * (0.5 + 0.5 * support) });
    });
    bv.sort((x, y) => y.v - x.v);
    add('breaking', 'a first breaker that hits its real target hard', 0.6 * WIN, bv[0] ? bv[0].v : 0, bv[0] ? [bv[0].by] : []);
    // overloading with two breakers is how offense wins; a setup team wins with its sweeper once the stoppers are removed
    if ((winKind !== 'setup' && !cleanerMode) || opts.setupBreaker === false) add('breaking', 'a second breaker (overloading the same walls)', 0.4 * WIN, bv[1] ? bv[1].v : 0, bv[1] ? [bv[1].by] : []);
    // lock punishers (Choice Band momentum): a Choice user picks its move before the opponent switches and stays locked, so
    // every hit hands the opponent a free switch. For each Choice member, the moves it is likely locked into (each weighted
    // by how often it is its best choice against the field); an opposing Pokémon punishes the lock if it takes a safe
    // amount from those locks (≤ the safe-switch threshold, expected over the locks) and then likely 2HKOs a member. Cost:
    // its usage × the share of locks it switches into, unless the team can remove it.
    for (const m of team) {
      if (!['Choice Band', 'Choice Specs'].includes(m.item)) continue;
      const lk = {}; let tot = 0;
      for (const f of V.field) { let bm = null, bv = -1; for (const mv of m.moves) { const h = V.hit(m, f.set, mv, V.intim(m, f.set)); if (h && h.avg > bv) { bv = h.avg; bm = mv; } } if (bm) { lk[bm] = (lk[bm] || 0) + f.usage; tot += f.usage; } }
      const locks = Object.entries(lk).map(([mv, u]) => [mv, u / tot]);
      // a trapper comes in against its prey, which can't switch out: a lock that ends in a trap-and-KO hands the opponent
      // nothing extra (its replacement after a KO comes in free anyway). Only the share of the field it doesn't trap and KO counts.
      const trapsWorn = (k) => { const trapsIt = (m.ability === 'Arena Trap' && grounded(k)) || (m.ability === 'Magnet Pull' && sp(k.species).types.includes('Steel')) || m.ability === 'Shadow Tag'; if (!trapsIt) return false; const o = V.best(m, k), inc = V.best(k, m); return V.speedOf(m) > V.speedOf(k) ? o.avg >= 60 : o.avg >= 60 && inc.hi < 100; };
      const preyU = V.field.reduce((t2, f) => t2 + (trapKO(m, f.set) || trapsWorn(f.set) ? f.usage : 0), 0), fieldU = V.field.reduce((t2, f) => t2 + f.usage, 0);
      const lockScale = opts.lockTrap === false ? 1 : 1 - Math.min(1, preyU / fieldU);
      for (const f of V.field) {
        let safeShare = 0;
        for (const [mv, w] of locks) { const h = V.hit(m, f.set, mv, V.intim(m, f.set)); if (!h || h.hi <= V.T.safeSwitchMax) safeShare += w; }
        if (safeShare <= 0) continue;
        const prey = team.filter((k) => V.likely2HKO(V.best(f.set, k, V.intim(f.set, k))));
        if (!prey.length) continue;
        const rem = V.removers(team.filter((x) => x !== m), f.name, team);
        add('lock', `${f.name} switches into ${m.species}'s lock (${Math.round(100 * safeShare)}% of its locks) and threatens ${prey.map((k) => k.species).join(', ')}${lockScale < 1 ? ` (×${lockScale.toFixed(2)}: it traps and KOs the rest, worn down if needed)` : ''}`, f.usage * safeShare * lockScale, rem.length ? Math.max(...rem.map((x) => remRel(x, f.set))) : 0, rem.map((x) => x.split(' (')[0]), { opp: f.name, p: f.usage / 100 });
      }
    }
    // speed control: an opposing Pokémon faster than your attackers that they would outspeed and break once it is paralyzed;
    // filled by a member that can switch into it (its strongest hit ≤50%) and paralyze it (not immune; Lum/Sub/cures noted)
    // who needs to outspeed: the breakers on offense (power from the breaking need), the setup sweepers on a setup team
    const attackersT = winKind === 'setup' ? team.filter((m) => a.sweepers.list.some((x) => x.by === m.species)) : team.filter((m) => bv.some((x) => x.by === m.species));
    const PAR = ['Thunder Wave', 'Stun Spore', 'Glare'];
    for (const f of V.field) {
      const fs = f.set, slowed = V.withStatus(fs, 'par');
      const gain = attackersT.filter((m) => V.speedOf(m) <= V.speedOf(fs) && V.speedOf(m) > V.speedOf(slowed) && V.best(m, fs).avg >= V.T.breakAvg);
      if (!gain.length) continue;
      const by = team.filter((m) => m.moves.some((mv) => PAR.includes(mv) && !V.statusCheck(fs, 'par', mv).immune) && V.best(fs, m).hi <= V.T.safeSwitchMax);
      const blunted = by.length && by.every((m) => { const mv = m.moves.find((x) => PAR.includes(x)); return V.statusCheck(fs, 'par', mv).notes.some((n) => ['Lum Berry', 'Substitute', 'Natural Cure', 'Rest/Refresh'].includes(n)); });
      add('speed', `${f.name} outspeeds ${gain.map((m) => m.species).join(', ')} (they break it once it's paralyzed)`, f.usage * 0.5, by.length ? (blunted ? 0.5 : 1) : 0, by.map((m) => m.species), { opp: f.name, p: f.usage / 100 });
    }
    // sustain: members the team relies on to take hits (they switch in to answer, wall, phaze or status 3+ opposing Pokémon)
    // with no recovery of their own wear down over a game (an answer that OHKOs is a removal, not a hit taken again and again);
    // filled by Wish from a teammate (heals 50% of the receiver) or a cleric for status
    const wishers = team.filter((m) => m.moves.includes('Wish')).map((m) => m.species);
    for (const m of team) {
      // breakers hit and get traded; healing them back up isn't their plan
      const takesHits = new Set(a.threats.filter((t) => t.by.some((x) => x.by === m.species && x.ways.some((w) => /^(walls it|switches in on the Choice lock|phazes|Thunder Wave|Stun Spore|Glare|Will-O-Wisp|Toxic|Leech Seed|Sleep|Spore|Hypnosis)/.test(w) || (/^answers/.test(w) && !(+((/ (\d+)%\)/.exec(w) || [])[1]) >= 100))))).map((t) => baseName(t.foe))).size;
      // a Choice Band holder is an attacker too, even when it doesn't count as a breaker: it hits, loses momentum and gets
      // traded (vapicuno: Heracross and CB Flygon "hit really hard but lose momentum immediately after the first hit", and
      // Milotic/Celebi soak that up); it isn't the one staying in to take hits
      if (V.recovery(m).r > 0 || takesHits < 3 || bv.some((x) => x.by === m.species) || (opts.choiceSustain !== false && ['Choice Band', 'Choice Specs'].includes(m.item)) || (cleanerMode && sweeps.some((x) => x.by === m.species))) continue;
      const by = wishers.filter((w) => w !== m.species);
      // passive healing (Leftovers, doubled by Protect): a hit it heals back before the next one doesn't wear it down, so the
      // need is filled by how much of each hit it heals back per hit taken (heal ÷ expected hit, capped at 1), averaged over the
      // Pokémon it takes hits from
      const heal = V.recovery(m).total, hitters = a.threats.filter((t) => t.by.some((x) => x.by === m.species && x.ways.some((w) => /^(walls it|switches in on the Choice lock|phazes|Thunder Wave|Stun Spore|Glare|Will-O-Wisp|Toxic|Leech Seed|Sleep|Spore|Hypnosis)/.test(w) || /^answers/.test(w))));
      const healed = opts.passiveHeal === false || heal <= 0 ? 0 : hitters.reduce((t2, t) => { const fs0 = setOf[t.foe], d = fs0 ? V.best(fs0, m).avg : 100; return t2 + Math.min(1, heal / Math.max(1, d)); }, 0) / (hitters.length || 1);
      if (typeof process !== 'undefined' && process.env.SUSDEBUG) console.log('SUS', m.species, 'heal', heal, hitters.map((t) => `${t.foe} ${setOf[t.foe] ? V.best(setOf[t.foe], m).avg.toFixed(0) : '?'} [${t.by.filter((x) => x.by === m.species).flatMap((x) => x.ways).join('; ').slice(0, 60)}]`).join(' | '));
      add('sustain', `${m.species} takes hits for the team (${takesHits} opposing Pokémon) with no recovery move${heal > 0 ? ` (Leftovers${m.moves.includes('Protect') ? ' + Protect' : ''} heals back ${Math.round(100 * healed)}% of what it takes)` : ''}`, 50, by.length ? 1 : healed, by);
    }
    // glue: shared weaknesses nobody resists
    for (const [T, share] of Object.entries(typeShare)) {
      const weak = team.filter((m) => eff(m, T) >= 2), resist = team.filter((m) => eff(m, T) <= 0.5);
      if (weak.length >= 2) add('glue', `${T} hits ${weak.map((m) => m.species).join(', ')}`, 100 * share * (weak.length - 1) * 0.5, resist.length ? 1 : 0, resist.map((m) => m.species), { p: share });
    }
    const sum = needs.reduce((t, n) => t + n.w * (1 - n.filled), 0);
    // holes: a game is decided by the biggest problems the opposing team actually brings. Each opposing Pokémon is one hole
    // (all its unmet needs together), present with probability = its usage; team-wide problems (Spikes, breakers, the win
    // condition) are always present; a shared weakness is present as often as that attack type is. Score = expected size of
    // the biggest hole + half the second biggest, on a random opposing team (independent draws).
    const holes = new Map();
    for (const n of needs) {
      const sev = (n.w / (100 * n.p)) * (1 - n.filled); if (sev <= 0) continue;
      const k = n.opp || `${n.kind}: ${n.label}`;
      const h = holes.get(k) || { key: k, p: n.p, s: 0, parts: [] }; h.s += sev; h.parts.push(n); holes.set(k, h);
    }
    const hs = [...holes.values()].sort((x, y) => y.s - x.s);
    let none = 1, one = 0, e1 = 0, e2 = 0;
    for (const h of hs) {
      const p = Math.min(1, h.p);
      e1 += h.s * p * none;    // biggest present: this one present, none bigger present
      e2 += h.s * p * one;     // second biggest: this one present, exactly one bigger present
      one = one * (1 - p) + none * p; none *= 1 - p;
    }
    const unmet = 100 * (e1 + 0.5 * e2);
    // Two views instead of one score (roadmap: no single team score):
    //   plan = what goes wrong with the team's own plan in an average game: Spikes balance, its win condition and the stoppers
    //          of it, enabling its breakers, speed control, sustain, protecting its key pieces. These add up every game, so
    //          they're summed (expected loss per game, in the same severity units).
    //   risk = the threats it gives up: expected size of the biggest threat hole on a random opposing team + half the second.
    const PLAN = new Set(['spikes', 'spikesOut', 'breaking', 'enable', 'win', 'speed', 'sustain', 'protect', 'attrition', 'lock', 'coreUse', 'identity']);
    const plan = needs.filter((n) => PLAN.has(n.kind)).reduce((t, n) => t + n.w * (1 - n.filled), 0);
    const rh = new Map();
    for (const n of needs) {
      if (PLAN.has(n.kind)) continue;
      const sev = (n.w / (100 * n.p)) * (1 - n.filled); if (sev <= 0) continue;
      const k = n.opp || `${n.kind}: ${n.label}`;
      const h = rh.get(k) || { p: n.p, s: 0 }; h.s += sev; rh.set(k, h);
    }
    let rn = 1, r1 = 0, q1 = 0, q2 = 0;
    for (const h of [...rh.values()].sort((x, y) => y.s - x.s)) { const p = Math.min(1, h.p); q1 += h.s * p * rn; q2 += h.s * p * r1; r1 = r1 * (1 - p) + rn * p; rn *= 1 - p; }
    const risk = 100 * (q1 + 0.5 * q2);
    return { unmet, sum, plan, risk, holes: hs, needs, env };
  }
  return { evaluate, ARCH, genProfile, GEN_BASE, GEN_MOD };
}
if (typeof module !== 'undefined') module.exports = { makeNeeds }; else window.makeNeeds = makeNeeds;
