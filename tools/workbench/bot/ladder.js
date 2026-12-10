// Ladder bot: plays Gen 3 OU games on Pokémon Showdown with the workbench's player and records them for tuning the engine.
// Each game saves to games/: <battle>.log (the raw battle protocol, everything the server sent) and <battle>.jsonl (the data
// records from bot/showdown.js: the engine's prediction of each opponent choice next to what they did, damage next to the
// calc's range, set guesses next to what was revealed, the result). games/results.csv gets one line per game.
// Usage:
//   node bot/ladder.js --user NAME --team bot/teams/gyarados.txt [--games 10] [--format gen3ou] [--replays] [--out games] [--no-ab] [--no-look]
// A/B test (default): games alternate between two ways of predicting the opponent, both with the v4 fixes: 'human' (fitted to
// real players' choices: switches less likely, a wider spread, repeats more likely) and 'engine' (the simulator's own
// prediction, which is right against itself). Each game records which it used; bot/review.js compares them.
// The password comes from the PS_PASS environment variable, or is asked for on start. Stop any time with Ctrl+C: the game in
// progress is forfeited, finished games are already saved. Needs Node 22 or newer (built-in WebSocket and fetch).
'use strict';
const fs = require('fs'), path = require('path'), readline = require('readline');
const B = require('./showdown.js');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const USER = opt('user'), TEAM = opt('team'), GAMES = +opt('games', 10), FORMAT = opt('format', 'gen3ou'), OUT = opt('out', path.join(__dirname, '..', 'games'));
const SERVER = opt('server', 'wss://sim3.psim.us/showdown/websocket'), LOGIN = 'https://play.pokemonshowdown.com/api/login';
if (!USER || !TEAM) { console.log('Usage: node bot/ladder.js --user NAME --team bot/teams/gyarados.txt [--games 10] [--replays]'); process.exit(1); }
if (typeof WebSocket === 'undefined') { console.log('This needs Node 22 or newer (built-in WebSocket). Your Node is ' + process.version); process.exit(1); }
const id = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

async function password() {
  if (process.env.PS_PASS) return process.env.PS_PASS;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const ask = (q) => new Promise((r) => { rl.stdoutMuted = true; rl.question(q, (a) => { rl.close(); process.stdout.write('\n'); r(a); }); rl._writeToOutput = (s) => { if (!rl.stdoutMuted || s.startsWith(q)) process.stdout.write(s); }; });
  return ask(`Password for ${USER}: `);
}

(async () => {
  const pass = await password();
  // refresh the set priors from the tournaments and every game played so far, so each run learns from the last
  try { console.log(require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'make_prior.js'), OUT], { encoding: 'utf8' }).split('\n')[0]); } catch (e) { console.log('Set priors not refreshed:', e.message.split('\n')[0]); }
  console.log('Loading the engine...');
  const LOOK = args.includes('--no-look') ? { look: false } : {};
  const ctx = B.makeContext(path.join(__dirname, '..'), LOOK);
  const ctxEngine = args.includes('--no-ab') ? null : B.makeContext(path.join(__dirname, '..'), { ...LOOK, playerOpts: { switchPen: 0, repeat: 0, temp: 15, eps: 0.15, window: 25, replies: 6, mix: 0.7 } });
  const sets = B.loadTeam(ctx, TEAM);
  const packed = B.packTeam(sets);
  fs.mkdirSync(OUT, { recursive: true });
  const csv = path.join(OUT, 'results.csv');
  if (!fs.existsSync(csv)) fs.writeFileSync(csv, 'time,battle,team,opponent,result,turns,ours_left,theirs_left,rating,settings\n');
  console.log(`Team: ${sets.map((s) => s.species).join(' / ')} (lead: ${sets[0].species})`);

  let played = 0, wins = 0, searching = false, stopping = false;
  const battles = new Map();
  const ws = new WebSocket(SERVER);
  const send = (s) => ws.send(s);
  const search = () => { if (stopping || played >= GAMES || searching || battles.size) return; searching = true; send(`|/utm ${packed}`); send(`|/search ${FORMAT}`); console.log(`Searching for a ${FORMAT} game (${played + 1} of ${GAMES})...`); };
  process.on('SIGINT', () => { stopping = true; console.log('\nStopping: forfeiting any game in progress.'); send('|/cancelsearch'); for (const room of battles.keys()) send(`${room}|/forfeit`); setTimeout(() => process.exit(0), 1500); });

  ws.addEventListener('open', () => console.log('Connected to Showdown.'));
  ws.addEventListener('close', () => { console.log(`Disconnected. Played ${played}, won ${wins}.`); process.exit(0); });
  ws.addEventListener('error', (e) => console.log('Connection error:', e.message || e));
  ws.addEventListener('message', async (ev) => {
    const msg = String(ev.data);
    let room = '', lines = msg.split('\n');
    if (lines[0].startsWith('>')) { room = lines[0].slice(1).trim(); lines = lines.slice(1); }
    // ---- lobby / global ----
    if (!room.startsWith('battle-')) {
      for (const l of lines) {
        const a = l.split('|');
        if (a[1] === 'challstr') {
          const challstr = a.slice(2).join('|');
          const res = await fetch(LOGIN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ name: USER, pass, challstr }).toString() });
          const txt = await res.text(); let data = {}; try { data = JSON.parse(txt.replace(/^\]/, '')); } catch (e) { /* below */ }
          if (!data.assertion || data.assertion.startsWith(';;')) { console.log('Login failed:', data.assertion ? data.assertion.slice(2) : txt.slice(0, 200)); process.exit(1); }
          send(`|/trn ${USER},0,${data.assertion}`);
        } else if (a[1] === 'updateuser') {
          if (id(a[2]) === id(USER) && a[3] === '1') { console.log(`Logged in as ${USER}.`); setTimeout(search, 1000); }
        } else if (a[1] === 'popup') { console.log('Server:', a.slice(2).join('|').replace(/\|\|/g, '\n')); searching = false; }
        else if (a[1] === 'nametaken') { console.log('Name taken / login problem:', a.slice(2).join(' ')); process.exit(1); }
      }
      return;
    }
    // ---- a battle room ----
    let b = battles.get(room);
    if (!b) {
      if (!lines.some((l) => l.startsWith('|init|battle'))) return;
      searching = false;
      const file = path.join(OUT, room);
      fs.writeFileSync(file + '.log', ''); fs.writeFileSync(file + '.jsonl', '');
      const settings = ctxEngine && played % 2 === 1 ? 'engine' : 'human';
      b = new B.Battle(settings === 'engine' ? ctxEngine : ctx, sets, (s) => send(`${room}|${s}`), (s) => { fs.appendFileSync(file + '.log', '# ' + s + '\n'); if (s.startsWith('!')) console.log(`  ${s}`); });
      b.username = USER; b.file = file; b.rating = ''; b.settings = settings;
      b.rec = (o) => fs.appendFileSync(file + '.jsonl', JSON.stringify(o) + '\n');
      battles.set(room, b);
      console.log(`Game started: ${room} (prediction: ${settings})`);
    }
    fs.appendFileSync(b.file + '.log', lines.join('\n') + '\n');
    for (const l of lines) {
      if (l.startsWith('|error|')) b.refused(l);
      if (l.startsWith('|player|') && id(l.split('|')[3]) !== id(USER)) b.foe = l.split('|')[3];
      const r = l.match(/^\|raw\|(.*?)'s rating: (\d+)[^<]*?<strong>(\d+)<\/strong>/); if (r && id(r[1]) === id(USER)) b.rating = r[3];
    }
    const wasOver = b.over;
    b.receive(lines.join('\n'));
    if (b.over && !wasOver) {
      played++; const won = id(b.winner) === id(USER); if (won) wins++;
      const S = b.sides, left = [S[0].team.filter((p) => !p.fainted).length, 6 - S[1].team.filter((p) => p.fainted).length];
      console.log(`  ${won ? 'WON' : 'lost'} vs ${b.foe || '?'} in ${b.turn} turns (${played} played, ${wins} won)`);
      if (args.includes('--replays')) send(`${room}|/savereplay`);
      setTimeout(() => {
        fs.appendFileSync(csv, [new Date().toISOString(), room, path.basename(TEAM), b.foe || '', won ? 'win' : 'loss', b.turn, left[0], left[1], b.rating, b.settings].join(',') + '\n');
        send(`|/leave ${room}`); battles.delete(room);
        if (played >= GAMES) { console.log(`Done: won ${wins} of ${played}. Games are in ${OUT}`); setTimeout(() => process.exit(0), 1000); } else setTimeout(search, 3000);
      }, 2500);
    }
  });
})();
