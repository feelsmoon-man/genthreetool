;
// Derive an archetype's reasoning chain (the jobs) from just its core, a style (offense / balance / stall) and an optional
// win condition — no write-up. The patterns are the ones the 14 articles follow:
//   1. win condition: remove what checks it (its top checks on the threats-and-checks list; else whoever walls it in the calcs)
//   2. offense: break (or trap) the walls that stop the core's attackers (then the most used), a special wall only if it
//      keeps momentum, and a cleaner to finish
//   3. balance: a special wall and a physical wall if the core lacks them; without a win condition, break the top wall left
//   4. stall: Spikes, phazing, a spinner and both walls; remove the most used attacker the core can't answer
//   5. any style: the most used threats nothing in the core checks become optional checks
// Jobs the core already does are given to it (by = that member), as the articles do.
// Usage (module): makeDeriver({ V, D, fills, ROLES }).derive(core, style, winSpecies?) → { title, wins, jobs, derived: true }
function makeDeriver({ V, D, fills, ROLES }) {
  const byUse = [...V.field].sort((a, b) => b.usage - a.usage);
  const WALLS = ['Skarmory', 'Blissey', 'Swampert', 'Snorlax', 'Celebi', 'Milotic', 'Suicune'].filter((w) => V.fieldBy[w]).sort((a, b) => V.fieldBy[b].usage - V.fieldBy[a].usage);
  const SETUP = ['Dragon Dance', 'Calm Mind', 'Curse', 'Swords Dance', 'Bulk Up', 'Agility'];
  // spikeless: the archetype plays without Spikes on either side (no Spikes, spinner or spinblocker jobs)
  function derive(core, style, winSp, want, spikeless, dopts) {
    const names = core.map((m) => m.species), jobs = [], have = (job) => core.find((m) => fills(core, m, job));
    const add = (job, need, why) => { if (jobs.some((j) => j.job === job) || (spikeless && ['spikes', 'spin', 'spinblock'].includes(job))) return; const m = have(job); jobs.push(Object.assign({ job, why }, need ? { need: true } : {}, m ? { by: m.species } : {})); };
    // the win condition: given, else a core setup sweeper
    const W = winSp ? core.find((m) => m.species === winSp) : core.find((m) => m.moves.some((mv) => SETUP.includes(mv)) && V.sweepers(core).list.some((s) => s.by === m.species));
    // what the core already does (the jobs an article would give its core members): traps, Pursuit and Explosion targets among
    // the most used Pokémon, and the support jobs. A wall counts as removed only if the core traps, Pursuits or explodes it.
    const TOP = byUse.slice(0, 20).map((f) => f.set.species).filter((x) => !names.includes(x));
    for (const x of TOP) for (const k of ['trap', 'pursuit']) { const m = have(`${k} ${x}`); if (m) jobs.push({ job: `${k} ${x}`, by: m.species, why: `the core's ${m.species} does it`, core: true }); }
    // Explosion removes one Pokémon a game: each core member that can explode takes out the most used wall it OHKOs-ish
    for (const m of core) { const x = WALLS.find((w) => !names.includes(w) && fills(core, m, `explode ${w}`)); if (x && !jobs.some((j) => j.job === `explode ${x}`)) jobs.push({ job: `explode ${x}`, by: m.species, why: `the core's ${m.species} explodes on it`, core: true }); }
    for (const k of ['spikes', 'spin', 'spinblock', 'sand', 'phaze']) { const m = have(k); if (m) jobs.push({ job: k, by: m.species, why: `the core's ${m.species} does it`, core: true }); }
    const removed = (x) => names.includes(x) || jobs.some((j) => j.core && /^(trap|pursuit|explode) /.test(j.job) && j.job.endsWith(' ' + x));
    if (W) {
      add(W.moves.includes('Calm Mind') && style !== 'offense' ? 'win cm' : 'win', true, `${W.species} is the win condition`);
      const listed = ROLES && ROLES._checks && ROLES._checks[W.species] ? ROLES._checks[W.species].main.filter((x) => V.fieldBy[x] && x !== W.species) : [];
      const calc = byUse.filter((f) => f.set.species !== W.species && V.best(W, f.set).avg < 40).map((f) => f.set.species);
      for (const x of (listed.length ? listed : calc).filter((x) => !removed(x)).slice(0, 2)) add(`remove ${x}`, true, `${x} checks ${W.species}, the win condition`);
    }
    // walls that stop the core's own attackers (none of them hits it hard) come first; if the core has no attackers,
    // most used first. The articles remove the walls that wall their attackers (Magneton Offense: Skarmory walls the
    // physical attackers), not just the most common ones.
    // a weather core (2026-12-09): a core that sets Rain Dance and has a Swift Swim sweeper attacks in rain (Sunny Day and
    // Chlorophyll in sun), so its attackers and the walls that stop them are judged in that weather. Without it the rain
    // archetype got "remove Skarmory" (Skarmory takes under 45% from Kingdra's Surf, but not from a rain-boosted one).
    const wxCore = (mv, ab) => core.some((m) => m.moves.includes(mv)) && core.some((m) => m.ability === ab);
    const WX = dopts && dopts.weather === false ? null : wxCore('Rain Dance', 'Swift Swim') ? { weather: 'Rain' } : wxCore('Sunny Day', 'Chlorophyll') ? { weather: 'Sun' } : null;
    const hitBest = (m, set) => (WX ? V.best(m, set, null, WX) : V.best(m, set));
    const attackers = core.filter((m) => byUse.filter((f) => hitBest(m, f.set).avg >= 45).length >= 5);
    const stops = (w) => attackers.length > 0 && attackers.every((m) => hitBest(m, V.fieldBy[w].set).avg < 45);
    const wallOrder = () => [...WALLS.filter((w) => !removed(w) && stops(w)), ...WALLS.filter((w) => !removed(w) && !stops(w))];
    // dopts.stopOnly (2026-12-09, off by default): when the core has attackers, only walls that stop them become "remove"
    // jobs. Against the write-ups it drops one unlisted job each from Spikes Offense (Skarmory) and Bulky Offense with Spikes
    // Control (Suicune), but also Spikeless Offense's Blissey, which its write-up does break, so it stays an option
    const STOP_ONLY = !!(dopts && dopts.stopOnly);
    if (style === 'offense') {
      const left = STOP_ONLY && attackers.length ? WALLS.filter((w) => !removed(w) && stops(w)) : wallOrder();
      left.slice(0, 3).forEach((w, i) => add(`remove ${w}`, i < 2, `${w} is ${i === 0 ? 'the most used' : 'a common'} wall the core doesn't remove`));
      add('clean', true, 'offense finishes with a fast cleaner');
      add('specialwall active', false, 'a special wall that keeps momentum (it attacks too)');
      // no spinner job on offense: the articles' offense teams rarely ask for one (and it put Claydol on most derived teams)
    }
    if (style === 'balance' || style === 'stall') {
      add('specialwall', true, `${style} needs a special wall`);
      add('physicalwall', true, `${style} needs a physical wall`);
    }
    if (style === 'balance') {
      if (!W) (STOP_ONLY && attackers.length ? WALLS.filter((w) => !removed(w) && stops(w)) : wallOrder()).slice(0, 2).forEach((w, i) => add(`remove ${w}`, i === 0, `${w} walls the team's attackers`));
      if (!W) add('clean', false, 'a cleaner to finish once the walls are broken');
      add('spin', false, 'keep Spikes off the team');
      add('spikes', false, 'chip from Spikes');
    }
    if (style === 'stall') {
      add('spikes', true, 'stall wins by Spikes chip');
      add('phaze', true, 'phazing racks up Spikes damage');
      add('spin', true, 'keep Spikes off the walls');
    }
    // threats nothing in the core answers, most used first: stall must remove the top one; everyone checks the next ones
    const threats = byUse.slice(0, 15).filter((f) => !names.includes(f.set.species) && !V.checkThreat(core, f.set, f.set.moves.some((mv) => SETUP.includes(mv))).by.some((e) => e.ways.some((w) => /^(walls it|answers|switches in)/.test(w)))).map((f) => f.set.species);
    if (style === 'stall' && threats[0]) add(`remove ${threats[0]}`, true, `${threats[0]} beats the core's walls`);
    threats.filter((x) => !jobs.some((j) => j.job.endsWith(' ' + x))).slice(0, 2).forEach((x) => add(`check ${x}`, false, `${x} threatens the core and nothing in it answers it`));
    for (const w of want || []) jobs.push({ job: w, need: true, why: 'the archetype\'s idea' });
    return { title: `${names.join(' + ')} (${style}${spikeless ? ', Spikeless' : ''}${W ? ', wins with ' + W.species : ''})`, wins: W ? `${W.species} wins once its checks are removed` : `${style}`, jobs, derived: true };
  }
  return { derive };
}
// What a person would say about each of the 14 archetypes without a write-up: its core (the core file), a style, and a
// win condition when there is one. 'want' is for an archetype whose idea is a kind of job (Calm Mind Spam: several bulky
// Calm Mind users).
const DERIVE_IN = { curselax: { style: 'balance', win: 'Snorlax' }, balance: { style: 'balance' }, stall: { style: 'stall' }, tss: { style: 'stall' },
  spikeless: { style: 'offense', spikeless: true }, magoff: { style: 'offense' }, p2off: { style: 'offense' }, cmspam: { style: 'balance', want: ['win cm bulky', 'win cm bulky'] },
  ptar: { style: 'balance' }, spikesoff: { style: 'offense' }, dugstall: { style: 'stall' }, bulkysetup: { style: 'balance', win: 'Snorlax' },
  threatbal: { style: 'balance' }, magdol: { style: 'offense' } };
if (typeof module !== 'undefined') module.exports = { makeDeriver, DERIVE_IN }; else Object.assign(window, { makeDeriver, DERIVE_IN });
