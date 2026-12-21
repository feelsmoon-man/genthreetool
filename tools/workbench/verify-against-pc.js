// Compares this repo's copies with the bot folder on the PC (Documents\gen3-bot), file by file.
// The repo copies were retyped from the claude.ai project, so this tells you which ones match what the bot actually runs.
// Usage (from tools/workbench in the repo):  node verify-against-pc.js "C:\Users\Andy\Documents\gen3-bot"
// Compares bot/, src/, data/ and test/ files that exist in both places (line endings ignored).
// Prints SAME / DIFFERENT / ONLY-ON-PC / ONLY-IN-REPO per file, then a summary. Exit code 1 if anything is DIFFERENT.
'use strict';
const fs = require('fs'), path = require('path');
const pc = process.argv[2];
if (!pc || !fs.existsSync(pc)) { console.log('Usage: node verify-against-pc.js <path to the gen3-bot folder>'); process.exit(2); }
const repo = __dirname;
const walk = (d, base = d, out = []) => { if (!fs.existsSync(d)) return out; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name === 'games' || e.name === 'node_modules') continue; walk(p, base, out); } else out.push(path.relative(base, p).split(path.sep).join('/')); } return out; };
const norm = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const sections = ['bot', 'src', 'data', 'test'];
const n = { same: 0, diff: 0, pcOnly: 0, repoOnly: 0 };
for (const s of sections) {
  const a = new Set(walk(path.join(pc, s), pc)), b = new Set(walk(path.join(repo, s), repo));
  for (const f of [...new Set([...a, ...b])].sort()) {
    if (a.has(f) && b.has(f)) {
      let same; try { same = norm(path.join(pc, f)) === norm(path.join(repo, f)); } catch (e) { same = false; }
      if (same) n.same++; else { n.diff++; console.log('DIFFERENT      ' + f); }
    } else if (a.has(f)) { n.pcOnly++; console.log('ONLY-ON-PC     ' + f); } else { n.repoOnly++; }
  }
}
console.log(`\nSame: ${n.same}  Different: ${n.diff}  Only on PC: ${n.pcOnly}  Only in repo (not on PC, nothing to compare): ${n.repoOnly}`);
process.exit(n.diff ? 1 : 0);
