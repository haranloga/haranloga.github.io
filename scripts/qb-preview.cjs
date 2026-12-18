#!/usr/bin/env node
// Preview the diagrams of one full answer, to check them before pushing (QUESTION-BANK.md "Diagrams").
//
//   node scripts/qb-preview.cjs <answer.md> [out folder]
//   node scripts/qb-preview.cjs --gallery [out folder]     every icon and logo on one sheet (gallery-1.svg)
//   node scripts/qb-preview.cjs --list                     the icon and logo names, one line each (cheap to read)
//
// Writes <out>/<id>-1.svg, -2.svg ... (light colours, standalone) and <out>/<id>.html showing them all.
// A wide diagram that gets a top to bottom layout on narrow screens (qb-diagram.cjs tallOf) also writes
// <out>/<id>-<n>-tall.svg: check it for overlaps too.
// Open the HTML in a browser, or turn an SVG into a PNG (for example with rsvg-convert or cairosvg) to look at it.
// The default out folder is private/question-bank/preview/ (git-ignored): the labels are answer text.

const fs = require("fs");
const path = require("path");
const { render, tallOf } = require("./qb-diagram.cjs");

const [file, outArg] = process.argv.slice(2);
if (!file) { console.error("Usage: node scripts/qb-preview.cjs <answer.md> [out folder]   or   --gallery [out folder]"); process.exit(1); }
let text, id;
if (file === "--list") {
    const { ILL, ICONS, LOGOS } = require("./qb-diagram.cjs");
    console.log("icons: " + [...new Set(Object.keys(ILL).concat(Object.keys(ICONS)))].sort().join(" "));
    console.log("logos: " + Object.keys(LOGOS).sort().join(" "));
    console.log("colours: blue green orange purple red teal gray pink amber indigo");
    process.exit(0);
}
if (file === "--gallery") {
    // A diagram of every icon (aliases included), then every logo, nine to a row
    const { ILL, ICONS, LOGOS } = require("./qb-diagram.cjs");
    // the illustrated icons, plus the line icons that have no illustration (drawn on a coloured tile)
    const names = [...new Set(Object.keys(ILL).concat(Object.keys(ICONS)))].sort(), logos = Object.keys(LOGOS).sort();
    const rows = Math.ceil(names.length / 9);
    const line = (n, i, row0, how) => `node n${row0}_${i} ${i % 9},${row0 + Math.floor(i / 9)} "${n}" ${how}=${n}`;
    text = "```diagram\nstyle icons\ntitle Every icon and logo\ngrid 150 130\n" + names.map((n, i) => line(n, i, 0, "icon")).join("\n") + "\n" + logos.map((n, i) => line(n, i, rows, "logo")).join("\n") + "\n```\n";
    id = "gallery";
} else {
    text = fs.readFileSync(file, "utf8");
    id = path.basename(file, ".md");
}
const out = path.resolve(outArg || path.join(__dirname, "..", "private", "question-bank", "preview"));
fs.mkdirSync(out, { recursive: true });

const C = { blue: "#2563eb", green: "#16a34a", orange: "#ea580c", purple: "#7c3aed", red: "#dc2626", teal: "#0d9488", gray: "#64748b", pink: "#db2777", amber: "#d97706", indigo: "#4f46e5" };
const mix = (hex, p) => { const n = parseInt(hex.slice(1), 16); const f = (c) => Math.round(c * p + 255 * (1 - p)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
let css = ".qd-l{fill:#111;font:600 13.5px sans-serif}.qd-s{fill:#555;font:11.5px sans-serif}.qd-ep{fill:none;stroke:#888;stroke-width:1.6}.qd-ah{fill:#888}.qd-e--dash .qd-ep{stroke-dasharray:5 4}.qd-elb{fill:#fff;stroke:#ddd}.qd-et{fill:#555;font:11.5px sans-serif}.qd-glb{fill:#fff}.qd-note{fill:#777;font:italic 11.5px sans-serif}.qd-ig *{fill:none;stroke:#fff;stroke-width:1.9}.qd-t{font:700 14px sans-serif}" +
    ".qd-ia .qc{fill:#fff}.qd-ia .qv{fill:#fff}.qd-ia .qn{fill:#3d4555}.qd-ia .qw{fill:none;stroke:#fff;stroke-linecap:round}.qd-ia .qg{fill:#22c55e}.qd-ia .qk{fill:none}.qd-ia .qt *{fill:none;stroke:#fff;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}.qd-lt{fill:#fff;stroke:#d6dbe3;stroke-width:1.2}";
const dark = (hex) => { const n = parseInt(hex.slice(1), 16); const f = (c) => Math.round(c * 0.7); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
for (const [k, v] of Object.entries(C)) {
    css += `.qd-c-${k} .qd-box{fill:${mix(v, 0.09)};stroke:${mix(v, 0.55)};stroke-width:1.4}.qd-c-${k} .qd-ic{fill:${v}}.qd-c-${k} .qd-ep{stroke:${v}}.qd-c-${k} .qd-ah{fill:${v}}.qd-c-${k} .qd-gl{fill:${v};font:700 11px sans-serif}`;
    css += `.qd-grp.qd-c-${k} > rect:not(.qd-glb){fill:${mix(v, 0.04)};stroke:${mix(v, 0.7)};stroke-width:1.3;stroke-dasharray:6 5}`;
    css += `.qd-c-${k} .qd-ia .qa{fill:${v}}.qd-c-${k} .qd-ia .qb{fill:${dark(v)}}.qd-c-${k} .qd-ia .qk{stroke:${v}}.qd--icons .qd-grp.qd-c-${k} > rect:not(.qd-glb){fill:${mix(v, 0.06)};stroke:${v};stroke-width:1.6;stroke-dasharray:7 5}`;
}

const re = /```diagram\n([\s\S]*?)```/g;
const svgs = [];
let m, k = 0;
const solid = (svg) => svg.replace(/^<svg([^>]*)>/, (a, attrs) => { const vb = (/viewBox="([^"]+)"/.exec(attrs) || [, "0 0 100% 100%"])[1].split(" "); return `<svg${attrs}><rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="#fff"/><style>${css}</style>`; });
while ((m = re.exec(text))) {
    const where = id + "-" + ++k, d = render(m[1], where);
    const f = path.join(out, `${id}-${k}.svg`);
    fs.writeFileSync(f, solid(d.svg));
    svgs.push(f);
    // A wide diagram that narrow screens show top to bottom (qb-diagram.cjs figure): its tall layout too, to check it
    const t = tallOf(m[1], where, d);
    if (t) { const ft = f.replace(/\.svg$/, "-tall.svg"); fs.writeFileSync(ft, solid(t.svg)); svgs.push(ft); }
}
fs.writeFileSync(path.join(out, id + ".html"), `<!doctype html><meta charset="utf-8"><title>${id} diagrams</title><body style="background:#eee;font:14px sans-serif">${svgs.map((f) => `<p>${path.basename(f)}</p><img src="${path.basename(f)}" style="max-width:100%;background:#fff">`).join("")}</body>`);
console.log(svgs.length ? `${k} diagram(s)${svgs.length > k ? ", " + (svgs.length - k) + " with a top to bottom layout" : ""} -> ${out}` : "No diagram blocks in " + file);
svgs.forEach((f) => console.log("  " + f));
