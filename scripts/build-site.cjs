#!/usr/bin/env node
// Builds the site with blargh without listing every file in the log, then takes the private titles out
// of the locked pages it built.
//
// blargh prints one "src > html" line per file. In a GitHub Actions log of this public repository that
// list would show the folder names of every course and book in src/locked/, which the vault keeps out of
// git on purpose. So this runs blargh, keeps its output to itself, and prints only a summary, plus any
// line that is not a plain "src > html" line (errors, warnings), with the path under /locked/ hidden
// for every folder that is not public.
//
// Then, in every course or book folder of the output's locked/ (every folder but PUBLIC), the page's
// own title (the h1 the unlock page shows) becomes "Protected page" and the copied meta.json files are
// removed, so the name of a book or chapter can't be read on the live site without the password.
// study.js shows the real title from the decrypted page once it is unlocked (window.__realTitle).
//
// Usage: node scripts/build-site.cjs [blargh args...]   (default: --in src --out html)
//        <command> 2>&1 | node scripts/build-site.cjs --mask   (masks the hidden paths in any output)
// Exits with blargh's own exit code.

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { PUBLIC } = require("./vault.cjs");

// locked/<folder>/<rest>: keep it only when <folder> is a public one
function mask(line) {
    return line.replace(/locked\/([^\/\s'"`)>\]]+)((?:\/[^\s'"`)>\]]*)?)/g, (m, top, rest) =>
        PUBLIC.includes(top) ? m : "locked/<hidden>" + (rest ? "/..." : ""));
}

// --mask: copy stdin to stdout with the hidden paths masked (for the other checks' output in CI)
if (process.argv[2] === "--mask") {
    let buf = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (d) => {
        buf += d;
        const i = buf.lastIndexOf("\n");
        if (i >= 0) { process.stdout.write(buf.slice(0, i + 1).split("\n").map(mask).join("\n")); buf = buf.slice(i + 1); }
    });
    process.stdin.on("end", () => { if (buf) process.stdout.write(mask(buf) + "\n"); });
    return;
}

const args = process.argv.slice(2);
const r = spawnSync("blargh", args.length ? args : ["--in", "src", "--out", "html"], {
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 512,
});
if (r.error) {
    console.error("Could not run blargh: " + r.error.message);
    process.exit(1);
}

const lines = ((r.stdout || "") + "\n" + (r.stderr || "")).split(/\r?\n/);
let files = 0;
let last = "";
const other = [];
for (const l of lines) {
    if (!l.trim()) continue;
    if (/^\S+ > \S+$/.test(l)) { files++; last = l; continue; }
    if (/^Took \d+ms/.test(l)) { other.push(l); continue; }
    // An error belongs to the file printed just before it: show which one, masked
    if (last) { other.push("While building: " + mask(last)); last = ""; }
    other.push(mask(l));
}

console.log(`blargh: ${files} files built (file list not printed, see scripts/build-site.cjs)`);
for (const l of other) console.log(l);

// The output folder: the value after --out (blargh's own default is not used by this site)
const oi = (args.length ? args : ["--out", "html"]).indexOf("--out");
const outDir = oi >= 0 ? (args.length ? args : ["--out", "html"])[oi + 1] : "html";
const scrubbed = scrubLocked(path.join(outDir, "locked"));
if (scrubbed.pages || scrubbed.meta) console.log(`Locked pages: ${scrubbed.pages} titles hidden, ${scrubbed.meta} meta.json removed.`);
process.exit(r.status == null ? 1 : r.status);

function scrubLocked(dir) {
    const n = { pages: 0, meta: 0 };
    if (!fs.existsSync(dir)) return n;
    const walk = (d) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const f = path.join(d, e.name);
            if (e.isDirectory()) walk(f);
            else if (e.name === "meta.json") { fs.rmSync(f); n.meta++; }
            else if (e.name === "index.html") {
                const html = fs.readFileSync(f, "utf8");
                const out = html.replace(/(<h1 class="page-title">)[^<]*(<\/h1>)/, "$1Protected page$2");
                if (out !== html) { fs.writeFileSync(f, out); n.pages++; }
            }
        }
    };
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory() && !PUBLIC.includes(e.name)) walk(path.join(dir, e.name));
    return n;
}
