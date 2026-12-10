// Builds coach-tab.js (the page's Coach mode, v1.1): the project's notes split into searchable sections
// (window.COACH_KB) plus page/coach_ui.js. Notes are read from the project folder (default /mnt/project, flattened names)
// and from this repo's plan/ and test/ copies; a missing file is skipped.
// Usage: node page/coach_build.js [out file, default page/coach-tab.js] [--project /mnt/project]
'use strict';
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const PROJ = opt('project', '/mnt/project'), ROOT = path.join(__dirname, '..');
// [doc label, project file name, local fallback]
const DOCS = [
  ['Project summary', 'plan_summary.md', 'plan/summary.md'],
  ['This week (2026-12-09)', null, 'test/week-2026-12-09.md'],
  ['Ladder findings', 'tools_workbench_bot_ladder-1.md', 'bot/ladder-1.md'],
  ['Niche scan', 'tools_workbench_test_niche-scan.md', 'test/niche-scan.md'],
  ['Archetypes and cores', 'metagame_archetypes-and-cores.md', null],
  ['ADV OU metagame (Oct 2026)', 'metagame_adv-ou-2026-10.md', null],
  ['Leads', 'metagame_leads.md', null],
  ['Viability rankings', 'metagame_viability-rankings.md', null],
  ['Speed and benchmarks', 'reference_speed-and-benchmarks.md', null],
  ['Release notes v1.0', null, 'CHANGELOG-v1.0.md'],
  ['Release notes v0.9', null, 'CHANGELOG-v0.9.md'],
];
const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } };
const chunks = [];
for (const [doc, pf, lf] of DOCS) {
  const text = (lf && read(path.join(ROOT, lf))) || (pf && read(path.join(PROJ, pf)));
  if (!text) { console.log(`skipped: ${doc}`); continue; }
  // sections by heading; code blocks (team pastes) dropped; long sections split by paragraph at ~1,800 characters
  const body = text.replace(/```[\s\S]*?```/g, '').replace(/\r/g, '');
  let title = doc, buf = [];
  const flush = () => {
    const t = buf.join('\n').trim(); buf = []; if (t.length < 40) return;
    let part = '';
    for (const para of t.split(/\n\s*\n/)) { if (part && part.length + para.length > 1800) { chunks.push({ doc, title, text: part.trim() }); part = ''; } part += para + '\n\n'; }
    if (part.trim()) chunks.push({ doc, title, text: part.trim() });
  };
  for (const line of body.split('\n')) { const h = line.match(/^#{1,4}\s+(.*)/); if (h) { flush(); title = h[1].trim(); } else buf.push(line); }
  flush();
}
const kb = JSON.stringify(chunks).replace(/</g, '\\u003c');
const out = `// ADV Workbench Coach (built by page/coach_build.js from the project's notes and page/coach_ui.js)\nwindow.COACH_KB = ${kb};\n${fs.readFileSync(path.join(__dirname, 'coach_ui.js'), 'utf8')}`;
const file = opt('out', args[0] && !args[0].startsWith('--') ? args[0] : path.join(__dirname, 'coach-tab.js'));
fs.writeFileSync(file, out);
console.log(`${file}: ${chunks.length} note sections, ${(out.length / 1024).toFixed(0)} KB`);
