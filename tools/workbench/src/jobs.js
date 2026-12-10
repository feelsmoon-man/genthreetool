// The job checkers for the builders' reasoning chains (data/chains-gen3.json): does member m do this job on this team,
// by the engine's own calcs? Shared by chain_audit.js (audit) and job_build.js (job-driven building).
// Jobs: trap X, pursuit X, explode X, break X, wall X, check X, paralyze X, sleep, spikes, spin, spinblock, phaze, sand,
// wish, clean, win, specialwall, physicalwall.
function makeJobs(V, D, opts) {
  // opts.roles: the role list decides who is standard for stay-in jobs (job_build.js ROLES=1; the page always uses it)
  const useRoles = opts ? !!opts.roles : (typeof process !== 'undefined' && process.env && process.env.ROLES === '1');
  const id = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const fset = (x) => (V.fieldBy[x] ? V.fieldBy[x].set : null);
  const SPW = ['Zapdos', 'Magneton', 'Starmie', 'Gengar', 'Jolteon', 'Suicune'], PHW = ['Metagross', 'Salamence', 'Tyranitar', 'Heracross', 'Aerodactyl', 'Snorlax'];
  const SETUP = ['Dragon Dance', 'Calm Mind', 'Curse', 'Swords Dance', 'Bulk Up', 'Agility'];
  const TRAPPERS = ['Arena Trap', 'Magnet Pull', 'Shadow Tag'];
  const handles = (team, m, x, strict) => { const s = fset(x); if (!s) return false; const boosted = s.moves.some((mv) => SETUP.includes(mv)); const c = V.checkThreat(team, s, boosted); const e = c.by.find((z) => z.by === m.species); return !!e && (!strict || e.ways.some((w) => /^(walls it|answers|switches in)/.test(w))); };
  const totU = V.field.reduce((t, f) => t + f.usage, 0);
  const share = (pred) => V.field.reduce((t, f) => t + (pred(f) ? f.usage : 0), 0) / totU;
  const cache = new Map(), key = (m) => `${m.species}|${m.moves.join(',')}|${m.item}|${m.nature}|${JSON.stringify(m.evs || {})}`;
  // cleaner (articles: Starmie, Moltres, Aerodactyl, DD Salamence, CM Jirachi, Jolteon): fast without setting up (outspeeds 65%
  // of the field) and hits 40% of it hard (≥45% average), so it can finish a weakened team late. Trappers don't count: the
  // articles use Dugtrio and Magneton to remove one Pokémon, not to clean. Slow setup sweepers (Rest Gyarados, Defensive
  // Suicune) are win conditions, not cleaners.
  const fastCleaner = (m) => { const k = 'c|' + key(m); if (cache.has(k)) return cache.get(k);
    const v = !TRAPPERS.includes(m.ability) && share((f) => V.speedOf(m) > V.speedOf(f.set)) >= 0.65 && share((f) => V.best(m, f.set).avg >= 45) >= 0.4; cache.set(k, v); return v; };
  // wallbreaker: hits at least three of the standard walls hard (≥45% average); the articles' breakers (CB Heracross, CB
  // Metagross, CB Tyranitar, Mixmence, CB Flygon) all do, and that is why they're picked over a Pokémon that only hits one.
  const WALLS = ['Skarmory', 'Blissey', 'Swampert', 'Snorlax', 'Milotic', 'Celebi', 'Suicune'];
  const breaker = (m) => { const k = 'b|' + key(m); if (cache.has(k)) return cache.get(k); const v = WALLS.filter((w) => fset(w) && V.best(m, fset(w)).avg >= 45).length >= 3; cache.set(k, v); return v; };
  const grounded = (m) => !D.species[id(m.species)].types.includes('Flying') && m.ability !== 'Levitate';
  // special wall (articles: Celebi, Blissey, Snorlax): takes little from the six main special attackers (average best hit
  // ≤ 28%), or ≤ 40% with recovery (a recovery move, Rest or Wish) to keep doing it. Muk and Claydol take more, with no recovery.
  const recovers = (m) => V.recovery(m).r > 0;
  const spTaken = (m) => { const k = 's|' + key(m); if (cache.has(k)) return cache.get(k); const v = SPW.reduce((t, x) => t + V.best(fset(x), m).avg, 0) / SPW.length; cache.set(k, v); return v; };
  const taken = (m) => { const k = 't|' + key(m); if (cache.has(k)) return cache.get(k); const v = V.field.reduce((t, f) => t + f.usage * Math.min(100, V.best(f.set, m).avg), 0) / totU; cache.set(k, v); return v; };
  const specialHitter = (m) => { const k = 'sp|' + key(m); if (cache.has(k)) return cache.get(k);
    const v = share((f) => { const b = V.best(m, f.set); return b.avg >= 45 && b.cat === 'Special'; }) >= 0.35; cache.set(k, v); return v; };
  function fills(team, m, job) {
    const [kind, x, mod] = job.split(' ');
    switch (kind) {
      case 'trap': return !!fset(x) && V.removers([m], x, team).some((r) => /traps|Traces/.test(r));
      case 'pursuit': return !!fset(x) && V.removers([m], x, team).some((r) => /Pursuit/.test(r));
      case 'explode': { const s = fset(x), b = s && V.boom(m, s); return !!b && b.avg >= 70; }
      // break X [grounded]: hits X hard and is a real wallbreaker; 'grounded' (Offensive Porygon2: the hitters Porygon2 keeps safe
      // from Dugtrio) also needs it to be grounded
      case 'break': { const s = fset(x); return !!s && V.best(m, s).avg >= 45 && breaker(m) && (mod !== 'grounded' || grounded(m)); }
      // remove X (derived chains): any way the articles take a Pokémon out: trap, Pursuit, Explosion or break it
      case 'remove': return fills(team, m, `trap ${x}`) || fills(team, m, `pursuit ${x}`) || fills(team, m, `explode ${x}`) || fills(team, m, `break ${x}`);
      case 'wall': return handles(team, m, x, true);
      case 'check': return handles(team, m, x, false);
      case 'paralyze': { const s = fset(x); return !!s && m.moves.some((mv) => ['Thunder Wave', 'Stun Spore', 'Glare'].includes(mv) && !V.statusCheck(s, 'par', mv).immune); }
      case 'sleep': return m.moves.some((mv) => ['Spore', 'Sleep Powder', 'Hypnosis', 'Lovely Kiss', 'Sing', 'Grass Whistle'].includes(mv));
      // pass (Baton Pass teams): passes a boost on, so it needs Baton Pass and a boosting move
      case 'pass': return m.moves.includes('Baton Pass') && m.moves.some((mv) => ['Swords Dance', 'Calm Mind', 'Agility', 'Dragon Dance', 'Bulk Up', 'Curse', 'Substitute'].includes(mv));
      case 'spikes': return m.moves.includes('Spikes');
      case 'spin': return m.moves.includes('Rapid Spin');
      case 'spinblock': return D.species[id(m.species)].types.includes('Ghost');
      case 'phaze': return m.moves.some((mv) => ['Roar', 'Whirlwind'].includes(mv));
      case 'sand': return m.ability === 'Sand Stream';
      case 'wish': return m.moves.includes('Wish') || m.moves.includes('Leech Seed');
      // win [cm]: a setup win condition on this team; 'cm' (Calm Mind Spam) needs it to use Calm Mind
      // bulky (Calm Mind Spam: 'CM spam candidates don't have the immediate speed, or power'): takes under 50% on average from the field
      case 'win': return (x !== 'cm' || m.moves.includes('Calm Mind')) && (mod !== 'bulky' || taken(m) < 50) && V.sweepers(team).list.some((s) => s.by === m.species);
      // special [grounded]: a special attacker that hits 35% of the field hard (Offensive Porygon2's grounded special attackers)
      case 'special': return (x !== 'grounded' || grounded(m)) && specialHitter(m);
      case 'clean': return fastCleaner(m);
      // specialwall active (offense): the special wall must keep momentum, so it has to hit 40% of the field hard (Calm Mind Blissey, 38%, doesn't; Curse Snorlax, 49–82%, does)
      // (articles: Snorlax is Magneton Offense's special wall; a passive Blissey loses momentum)
      case 'specialwall': { const t = spTaken(m); return (t <= 28 || (t <= 40 && recovers(m))) && (x !== 'active' || share((f) => V.best(m, f.set).avg >= 45) >= 0.4); }
      case 'physicalwall': return PHW.filter((y) => handles(team, m, y, true)).length >= 2;
    }
    return false;
  }
  // how WELL m does the job (higher is better), for choosing among the Pokémon that can do it, the way the articles do:
  // the fastest, hardest-hitting cleaner; the wallbreaker that breaks the most walls; the special wall that takes the least;
  // and for jobs done by staying in (Spikes, spin, phazing, Wish, Spinblocking, physical wall), the Pokémon that takes the
  // least from the field (usage-weighted average of the best hit it takes). Jobs that are done or not (traps, Pursuit,
  // Explosion, sleep, sand, paralysis, win, checks) score 1 for everyone who does them.
  function quality(m, job) {
    const [kind, x] = job.split(' ');
    switch (kind) {
      case 'clean': return share((f) => V.speedOf(m) > V.speedOf(f.set)) * share((f) => V.best(m, f.set).avg >= 45);
      case 'break': return WALLS.filter((w) => fset(w) && V.best(m, fset(w)).avg >= 45).length / WALLS.length;
      case 'specialwall': return 1 - spTaken(m) / 100 + (recovers(m) ? 0.1 : 0);
      // stay-in jobs (Spikes, spin, phazing, Wish, physical wall): with ROLES the role list decides who's standard; bulk alone
      // misranks them (it puts Blastoise over Claydol as a spinner), so it's only used without the role list
      case 'spikes': case 'spin': case 'phaze': case 'wish': case 'spinblock': case 'physicalwall': return useRoles ? 1 : 1 - taken(m) / 100;
    }
    return 1;
  }
  return { fills, fset, quality, taken };
}
if (typeof module !== 'undefined') module.exports = { makeJobs }; else Object.assign(window, { makeJobs });
