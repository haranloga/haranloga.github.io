#!/usr/bin/env node
// Rewrites the % of every "<" + "%" and "%" + ">" inside a vendored script's string
// literals as \x25, which is the same character to JavaScript but not a template mark
// to blargh (it runs every .js file as a template, and one that fails to compile drops
// the rest of src/vendor/ from the site). Refuses if a mark sits outside a plain string.
//
//   node scripts/vendor-unmark.cjs src/vendor/codemirror/cm.js
//
// Needs acorn: npm install acorn (it is not a dependency of the site).
const fs = require("fs");
let acorn;
try { acorn = require("acorn"); } catch (e) { console.error("Needs acorn: npm install acorn"); process.exit(1); }
const file = process.argv[2];
if (!file) { console.error("Usage: node scripts/vendor-unmark.cjs <file.js>"); process.exit(1); }
const src = fs.readFileSync(file, "utf8");
const strings = [];
for (const t of acorn.tokenizer(src, { ecmaVersion: "latest" })) if (t.type.label === "string") strings.push([t.start, t.end]);
const at = [];
const re = /<%|%>/g;
let m;
while ((m = re.exec(src))) {
    const p = m[0] === "<%" ? m.index + 1 : m.index;
    if (!strings.some(([s, e]) => s <= p && p < e) || src[p - 1] === "\\") {
        console.error(`A mark at ${p} is not inside a plain string; fix it by hand.`);
        process.exit(1);
    }
    at.push(p);
    re.lastIndex = m.index + 1;
}
let out = src;
for (const p of [...new Set(at)].sort((a, b) => b - a)) out = out.slice(0, p) + "\\x25" + out.slice(p + 1);
fs.writeFileSync(file, out);
console.log(`${file}: ${new Set(at).size} marks rewritten.`);
