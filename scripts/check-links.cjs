#!/usr/bin/env node
// Checks the built site for broken internal links: every href, src and
// srcset on every page must point at a file in html/. Runs after the build
// in .github/workflows/deploy.yml and in .githooks/pre-commit.
//
//   npx blargh --in src --out html && node scripts/check-links.cjs
//   node scripts/check-links.cjs --external   # also HEAD-check outside links (warnings only)
//
// External links are skipped by default: other sites go down or rate-limit
// for reasons that have nothing to do with this blog, and that shouldn't
// block a deploy. Fragments (#section) are skipped too: heading ids are
// added in the browser by components.js.

const fs = require("fs");
const path = require("path");

const site = path.resolve(__dirname, "../html");
const checkExternal = process.argv.includes("--external");

if (!fs.existsSync(site)) {
    console.error("No html/ folder. Build first: npx blargh --in src --out html");
    process.exit(1);
}

function* htmlFiles(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) yield* htmlFiles(full);
        else if (entry.name.endsWith(".html")) yield full;
    }
}

// Resolve a URL used on `page` to a file in html/, or null if it's not internal
function target(page, url) {
    if (/^(https?:)?\/\//i.test(url) || /^(mailto|tel|data|javascript):/i.test(url)) return null;
    const clean = decodeURIComponent(url.split("#")[0].split("?")[0]);
    if (!clean) return null;
    let file = clean.startsWith("/") ? path.join(site, clean) : path.join(path.dirname(page), clean);
    if (clean.endsWith("/")) file = path.join(file, "index.html");
    return file;
}

const problems = [];
const external = new Map();

for (const page of htmlFiles(site)) {
    // Skip vendored viewers that ship their own internal references
    const rel = path.relative(site, page).replace(/\\/g, "/");
    if (rel.startsWith("pdfjs/")) continue;
    const html = fs.readFileSync(page, "utf8")
        // Code blocks can contain href="..." as text; only real markup counts
        .replace(/<pre[\s\S]*?<\/pre>/g, "")
        .replace(/<script\b(?![^>]*\bsrc=)[\s\S]*?<\/script>/g, "");

    const urls = [];
    for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) urls.push(m[1]);
    for (const m of html.matchAll(/\ssrcset="([^"]+)"/g)) {
        for (const part of m[1].split(",")) urls.push(part.trim().split(/\s+/)[0]);
    }

    for (const url of urls) {
        if (url.includes("<%") || url.startsWith("#")) continue;
        const file = target(page, url);
        if (file === null) {
            if (/^https?:\/\//i.test(url)) {
                if (!external.has(url)) external.set(url, new Set());
                external.get(url).add(rel);
            }
            continue;
        }
        if (!fs.existsSync(file) || (fs.statSync(file).isDirectory() && !fs.existsSync(path.join(file, "index.html")))) {
            problems.push(`${rel}  broken link > ${url}`);
        }
    }
}

async function checkExternals() {
    const warnings = [];
    for (const [url, pages] of external) {
        try {
            let res = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(10000) });
            if (res.status === 405 || res.status === 403) res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(10000) });
            // 999 is LinkedIn refusing automated requests, not a dead page
            if (res.status >= 400 && res.status !== 999) warnings.push(`${res.status}  ${url}  (on ${[...pages].join(", ")})`);
        } catch (e) {
            warnings.push(`ERR  ${url}  (${e.name}; on ${[...pages].join(", ")})`);
        }
    }
    if (warnings.length) {
        console.warn(`External links that look broken (${warnings.length}), not blocking:\n`);
        for (const w of warnings) console.warn("  " + w);
    } else {
        console.log(`All ${external.size} external links answered.`);
    }
}

(async () => {
    if (checkExternal) await checkExternals();
    if (problems.length) {
        console.error(`Link check failed (${problems.length}):\n`);
        for (const p of [...new Set(problems)]) console.error("  " + p);
        process.exit(1);
    }
    console.log("Link check passed.");
})();
