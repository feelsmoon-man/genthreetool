// Packs a compiled (CommonJS) @smogon/calc into one browser script that defines window.SmogonCalc.
// Usage: node pack-calc.js <compiled-dir> <out.js> <version-label>
// Only reads and concatenates files; nothing from the package is executed here.
'use strict';
const fs = require('fs');
const path = require('path');
const [, , dir, out, label] = process.argv;
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (f.endsWith('.js')) files.push(path.relative(dir, p).split(path.sep).join('/'));
  }
})(dir);
let js = `/* @smogon/calc ${label} — MIT License, (c) 2013-2025 Honko and other contributors. https://github.com/smogon/damage-calc */\n`;
js += '(function () {\n"use strict";\nvar defs = {}, cache = {};\n';
js += 'function resolve(from, req) { var parts = from.split("/"); parts.pop(); req.split("/").forEach(function (s) { if (s === "..") parts.pop(); else if (s !== ".") parts.push(s); }); var p = parts.join("/"); return defs[p + ".js"] ? p + ".js" : p + "/index.js"; }\n';
js += 'function load(name) { if (cache[name]) return cache[name].exports; var m = cache[name] = { exports: {} }; defs[name](m, m.exports, function (r) { return load(resolve(name, r)); }); return m.exports; }\n';
for (const f of files.sort()) {
  let src = fs.readFileSync(path.join(dir, f), 'utf8');
  // index.js saves exports.calculate for script-tag loading; with real modules that is index's own calculate,
  // which then calls itself forever. Point it at adaptable.calculate as intended. (Only change made to their code.)
  if (f === 'index.js') {
    const before = src;
    src = src.replace('const Acalculate = exports.calculate;', 'const Acalculate = undefined; /* patched by pack-calc.js */');
    if (src === before) throw new Error('index.js patch point not found; check the calc version');
  }
  js += `defs[${JSON.stringify(f)}] = function (module, exports, require) {\n${src}\n};\n`;
}
js += 'window.SmogonCalc = load("index.js");\n})();\n';
fs.writeFileSync(out, js);
console.log(`${out}: ${files.length} modules, ${(js.length / 1024).toFixed(0)} KB`);
