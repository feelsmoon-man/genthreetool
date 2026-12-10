// Builds games-tab.js (the page's "My games" mode, v1.0) from src/player_reads.js, bot/showdown.js, the set priors and
// page/games_ui.js. The two engine files are Node modules: each runs inside a function that gives it the require and
// module it expects (fs and path are never used in the page; './player.js' is the page's own makePlayer).
// Usage: node page/games_build.js [out file, default page/games-tab.js]
'use strict';
const fs = require('fs'), path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const wrap = (src, expose) => `(function (require, module) {\n${src}\n${expose}\n})(window.__wbRequire, { exports: {} });\n`;
const prior = fs.existsSync(path.join(__dirname, '../data/set-prior-gen3.json')) ? R('data/set-prior-gen3.json') : '{}';
const out = `// ADV Workbench "My games" (built by page/games_build.js from src/player_reads.js, bot/showdown.js, data/set-prior-gen3.json and page/games_ui.js)
window.__wbRequire = (n) => { if (n === 'fs') return {}; if (n === 'path') return { join: (...a) => a.join('/') }; if (/player\\.js$/.test(n)) return { makePlayer: window.makePlayer }; throw new Error('not in the page: ' + n); };
window.SET_PRIOR = ${prior.trim()};
${wrap(R('src/player_reads.js'), 'window.makeReadsPlayer = module.exports.makeReadsPlayer;')}
${wrap(R('bot/showdown.js'), 'window.ShowdownTools = module.exports;')}
${R('page/games_ui.js')}
`;
const file = process.argv[2] || path.join(__dirname, 'games-tab.js');
fs.writeFileSync(file, out);
console.log(`${file}: ${(out.length / 1024).toFixed(0)} KB`);
