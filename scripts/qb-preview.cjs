#!/usr/bin/env node
// Preview the diagrams of one full answer, to check them before pushing (QUESTION-BANK.md "Diagrams").
//
//   node scripts/qb-preview.cjs <answer.md> [out folder]
//
// Writes <out>/<id>-1.svg, -2.svg ... (light colours, standalone) and <out>/<id>.html showing them all.
// Open the HTML in a browser, or turn an SVG into a PNG (for example with rsvg-convert or cairosvg) to look at it.
// The default out folder is private/question-bank/preview/ (git-ignored): the labels are answer text.

const fs = require("fs");
const path = require("path");
const { render } = require("./qb-diagram.cjs");

const [file, outArg] = process.argv.slice(2);
if (!file) { console.error("Usage: node scripts/qb-preview.cjs <answer.md> [out folder]"); process.exit(1); }
const text = fs.readFileSync(file, "utf8");
const id = path.basename(file, ".md");
const out = path.resolve(outArg || path.join(__dirname, "..", "private", "question-bank", "preview"));
fs.mkdirSync(out, { recursive: true });

const C = { blue: "#2563eb", green: "#16a34a", orange: "#ea580c", purple: "#7c3aed", red: "#dc2626", teal: "#0d9488", gray: "#64748b", pink: "#db2777", amber: "#d97706", indigo: "#4f46e5" };
const mix = (hex, p) => { const n = parseInt(hex.slice(1), 16); const f = (c) => Math.round(c * p + 255 * (1 - p)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
let css = ".qd-l{fill:#111;font:600 13.5px sans-serif}.qd-s{fill:#555;font:11.5px sans-serif}.qd-ep{fill:none;stroke:#888;stroke-width:1.6}.qd-ah{fill:#888}.qd-e--dash .qd-ep{stroke-dasharray:5 4}.qd-elb{fill:#fff;stroke:#ddd}.qd-et{fill:#555;font:11.5px sans-serif}.qd-glb{fill:#fff}.qd-note{fill:#777;font:italic 11.5px sans-serif}.qd-ig *{fill:none;stroke:#fff;stroke-width:1.9}.qd-t{font:700 14px sans-serif}";
for (const [k, v] of Object.entries(C)) {
    css += `.qd-c-${k} .qd-box{fill:${mix(v, 0.09)};stroke:${mix(v, 0.55)};stroke-width:1.4}.qd-c-${k} .qd-ic{fill:${v}}.qd-c-${k} .qd-ep{stroke:${v}}.qd-c-${k} .qd-ah{fill:${v}}.qd-c-${k} .qd-gl{fill:${v};font:700 11px sans-serif}`;
    css += `.qd-grp.qd-c-${k} > rect:not(.qd-glb){fill:${mix(v, 0.04)};stroke:${mix(v, 0.7)};stroke-width:1.3;stroke-dasharray:6 5}`;
}

const re = /```diagram\n([\s\S]*?)```/g;
const svgs = [];
let m;
while ((m = re.exec(text))) {
    const svg = render(m[1], id + "-" + (svgs.length + 1)).svg.replace(/^<svg([^>]*)>/, (a, attrs) => `<svg${attrs}><rect width="100%" height="100%" fill="#fff"/><style>${css}</style>`);
    const f = path.join(out, `${id}-${svgs.length + 1}.svg`);
    fs.writeFileSync(f, svg);
    svgs.push(f);
}
fs.writeFileSync(path.join(out, id + ".html"), `<!doctype html><meta charset="utf-8"><title>${id} diagrams</title><body style="background:#eee;font:14px sans-serif">${svgs.map((f) => `<p>${path.basename(f)}</p><img src="${path.basename(f)}" style="max-width:100%;background:#fff">`).join("")}</body>`);
console.log(svgs.length ? `${svgs.length} diagram(s) -> ${out}` : "No diagram blocks in " + file);
svgs.forEach((f) => console.log("  " + f));
