#!/usr/bin/env node
// Checks every post's fenced code blocks so they can't silently render
// without highlighting. Runs before each deploy (.github/workflows/deploy.yml)
// and each commit (.githooks/pre-commit). Exits 1 and lists every problem.
//
//   node scripts/check-code-blocks.cjs
//
// Rules:
//   1. Every fence names a language. A bare ``` renders as plain text.
//   2. A ```terminal block has at least one prompt the highlighter knows.
//      Pure output goes in ```text; code goes in its own language.
//   3. In a ```terminal block, a line that looks like a prompt must be a
//      known one. Otherwise it renders as muted output. Add new prompt
//      styles to src/_partials/terminal-prompts.js.
//   4. A ```bash / ```powershell block with prompt lines should be
//      ```terminal, or the prompts render as part of the command.
//   5. A post with ```terminal blocks loads _partials/hljs-terminal.js in
//      its header, or every terminal block renders as plain text.
//   6. Every <img> on every page has width and height, so the page doesn't jump while
//      it loads. Fix with: node scripts/add-image-sizes.cjs
//   7. A published weekly TL;DR (src/tldr/) is in its Monday's YYYY-MM-DD folder,
//      has valid meta.json, no placeholder text left from scripts/new-tldr.cjs,
//      at least one item, only https:// or /site links, and no link twice.
//   8. Every post on the Start here page (src/start/meta.json) exists and is published.
//   10. No file in src/vendor/ holds the template marks "<" + "%" or "%" + ">". blargh runs
//       every .js, .css, .html and .md file as a template, so one such file fails to compile
//       and the rest of src/vendor/ is silently left out of the site. Write the % in a
//       string as \x25 (scripts/vendor-unmark.cjs does it).
// Rules 1 to 5 apply to TL;DR weeks too.

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const { ANY: KNOWN_PROMPT } = require(path.join(root, "src/_partials/terminal-prompts.js"));

// Prompt-shaped: a short first word or path, then $ # > or », a space, a
// command. Output lines rarely look like this, and known prompts are
// checked first.
const PROMPT_LIKE = /^(?:[*\w.@:~\\\/\[\] -]{1,60}?[$#>»%]) +\S/;
// Output from these tools that happens to look prompt-shaped
const NOT_A_PROMPT = [
    /^[\w\\.-]+\s+:\s/,  // "name : value" listings (not "[Agent : ..] »")
    /^#/,                 // comments and root shells without a prefix
    /^\[[*+!-]\] /,       // impacket / netexec status lines
    /^-+>/,               // arrows in output
];

const SHELL_LANGS = new Set(["bash", "sh", "shell", "zsh", "powershell", "ps1", "cmd", "console"]);

const problems = [];
const postsDir = path.join(root, "src/posts");

// Rule 6 covers every page source, not only posts (partials and vendored code excluded)
function* pages(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith("_") || entry.name === "pdfjs" || entry.name === "media") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) yield* pages(full);
        else if (/\.(md|html)$/.test(entry.name)) yield full;
    }
}
for (const file of pages(path.join(root, "src"))) {
    const rel = path.relative(root, file).replace(/\\/g, "/");
    for (const tag of fs.readFileSync(file, "utf8").match(/<img\b[^>]*>/g) || []) {
        if (/\swidth=/.test(tag) && /\sheight=/.test(tag)) continue;
        if (/\ssrc="[^"]*<%/.test(tag)) continue; // templated src: sized by its partial
        problems.push(`${rel}  image without width/height, run: node scripts/add-image-sizes.cjs  > ${tag.slice(0, 70)}`);
    }
}

// Posts and weekly TL;DRs are both Markdown with code blocks
const tldrDir = path.join(root, "src/tldr");
const mdFiles = [postsDir, tldrDir]
    .filter((d) => fs.existsSync(d))
    .flatMap((d) => fs.readdirSync(d).map((dir) => path.join(d, dir, "index.md")));

// 7. A published weekly TL;DR has its own date folder, and no text left
//    over from scripts/new-tldr.cjs's template
const TEMPLATE_LEFTOVERS = [/example\.com/i, /^### \[(Another )?[Aa]rticle title\]/m, /One sentence: the theme of this week/, /One or two sentences on what stood out this week\./];
if (fs.existsSync(tldrDir)) {
    for (const dir of fs.readdirSync(tldrDir)) {
        const metaFile = path.join(tldrDir, dir, "meta.json");
        if (!fs.existsSync(metaFile)) continue;
        const rel = path.relative(root, path.join(tldrDir, dir)).replace(/\\/g, "/");
        let meta;
        try { meta = JSON.parse(fs.readFileSync(metaFile, "utf8")); } catch (e) { problems.push(`${rel}/meta.json  is not valid JSON (it breaks the whole build): ${e.message}`); continue; }
        if (meta.published !== true) continue;
        const day = new Date(dir + "T00:00:00Z");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dir) || isNaN(day) || day.toISOString().slice(0, 10) !== dir) problems.push(`${rel}  a published week's folder must be its Monday's date, YYYY-MM-DD`);
        else if (day.getUTCDay() !== 1) problems.push(`${rel}  is not a Monday; rename the folder to src/tldr/${new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10)}`);
        const md = fs.existsSync(path.join(tldrDir, dir, "index.md")) ? fs.readFileSync(path.join(tldrDir, dir, "index.md"), "utf8") : "";
        const all = JSON.stringify(meta) + "\n" + md;
        for (const re of TEMPLATE_LEFTOVERS) if (re.test(all)) problems.push(`${rel}  published, but still has template text: ${re.source}`);
        if (meta.title !== undefined && typeof meta.title !== "string") problems.push(`${rel}/meta.json  "title" must be a string`);
        // Items are "### [Title](link)" headings outside code blocks
        const body = md.replace(/<%[\s\S]*?%>/g, "").replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, "");
        const items = [...body.matchAll(/^###\s+\[([^\]]*)\]\((\S+?)\)\s*$/gm)];
        if (!/^###\s+\S/m.test(body)) problems.push(`${rel}  published, but has no items: add at least one "### [Title](https://link)"`);
        const seen = new Map();
        for (const [, title, href] of items) {
            if (!/^(https?:\/\/|\/(?!\/))/i.test(href)) problems.push(`${rel}  item "${title}" links to ${href}; use an https:// link or a /site/path`);
            if (seen.has(href)) problems.push(`${rel}  "${title}" and "${seen.get(href)}" both link to ${href}`);
            else seen.set(href, title);
        }
    }
}

for (const file of mdFiles) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    const lines = text.split(/\r?\n/);
    const rel = path.relative(root, file).replace(/\\/g, "/");

    if (/^`{3,}terminal\b/m.test(text) && !text.includes("_partials/hljs-terminal.js")) {
        problems.push(`${rel}  has terminal blocks but doesn't load the highlighter; add to the header: require(path.resolve(path.dirname(inputPath), "../../_partials/hljs-terminal.js"));`);
    }

    for (let i = 0; i < lines.length; i++) {
        const open = lines[i].match(/^(`{3,})(.*)$/);
        if (!open) continue;
        const fence = open[1];
        const lang = open[2].trim().split(/\s+/)[0].toLowerCase();
        const start = i + 1;
        let end = start;
        while (end < lines.length && !lines[end].startsWith(fence)) end++;
        const body = lines.slice(start, end);
        const at = `${rel}:${i + 1}`;
        const first = (body.find((l) => l.trim()) || "").slice(0, 70);

        if (!lang) {
            problems.push(`${at}  code block has no language (use terminal, text, python, ...)  > ${first}`);
        } else if (lang === "terminal") {
            if (!body.some((l) => KNOWN_PROMPT.test(l))) {
                problems.push(`${at}  terminal block has no known prompt; use text for pure output, or the code's language  > ${first}`);
            }
            body.forEach((l, j) => {
                if (KNOWN_PROMPT.test(l) || !PROMPT_LIKE.test(l) || NOT_A_PROMPT.some((re) => re.test(l))) return;
                problems.push(`${rel}:${start + j + 1}  unrecognised prompt, add it to src/_partials/terminal-prompts.js  > ${l.slice(0, 70)}`);
            });
        } else if (SHELL_LANGS.has(lang) && body.some((l) => KNOWN_PROMPT.test(l))) {
            problems.push(`${at}  ${lang} block contains prompts; use terminal  > ${first}`);
        }
        i = end;
    }
}

// 8. Every post listed on the Start here page (src/start/meta.json) exists
//    and is published, so a typo doesn't silently drop it from the page
const startMeta = path.join(root, "src/start/meta.json");
if (fs.existsSync(startMeta)) {
    let start = null;
    try { start = JSON.parse(fs.readFileSync(startMeta, "utf8")); } catch (e) { problems.push(`src/start/meta.json  is not valid JSON (it breaks the whole build): ${e.message}`); }
    for (const section of (start && Array.isArray(start.sections) ? start.sections : [])) {
        for (const entry of (Array.isArray(section.posts) ? section.posts : [])) {
            const slug = entry && entry.slug;
            const metaFile = slug ? path.join(postsDir, slug, "meta.json") : "";
            let meta = null;
            try { meta = JSON.parse(fs.readFileSync(metaFile, "utf8")); } catch (e) { meta = null; }
            if (!meta) problems.push(`src/start/meta.json  "${section.name}" lists "${slug}", which isn't a post folder in src/posts/`);
            else if (meta.published !== true || meta.listed === false) problems.push(`src/start/meta.json  "${section.name}" lists "${slug}", which isn't published and listed, so it won't show`);
        }
    }
}

// 9. Password-protected pages (src/locked/, made by scripts/protect.cjs) hold
//    only encrypted text, and nothing from private/ is in git
const lockedDir = path.join(root, "src/locked");
if (fs.existsSync(lockedDir)) {
    // Every page: the library (src/locked/index.html), notebooks and books
    // (src/locked/<slug>/), and book chapters (src/locked/<slug>/<chapter>/)
    const checkPage = (rel, full) => {
        const page = path.join(full, "index.html");
        const html = fs.existsSync(page) ? fs.readFileSync(page, "utf8") : "";
        const m = html.match(/<script type="application\/json" data-locked-payload>([^<]*)<\/script>/);
        let p = null;
        try { p = m && JSON.parse(m[1]); } catch (e) { p = null; }
        if (!p || p.v !== 1 || !(p.i >= 600000) || ![p.s, p.iv, p.ct].every((x) => typeof x === "string" && /^[A-Za-z0-9+/]+=*$/.test(x))) {
            problems.push(`${rel}  is not a valid encrypted page. Re-create it with scripts/protect.cjs`);
            return;
        }
        // Everything outside the payload is the template: no prose may sit there
        const outside = html.replace(m[0], "").replace(/<h1 class="page-title">[^<]*<\/h1>/, "").replace(/<p class="locked__hint">[^<]*<\/p>/, "").replace(/<%[\s\S]*?%>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        if (outside.length > 200) problems.push(`${rel}  has readable text outside the encrypted part. Re-create it with scripts/protect.cjs`);
    };
    // The Speaking Lab's pictures and sounds (scripts/speaking-lab.cjs, SPEAKING-LAB.md): only
    // src/locked/speaking/m/<track>/<16 hex>.bin, each [salt][iv][ciphertext + tag] under the library's salt
    const MEDIA = path.join(lockedDir, "speaking", "m");
    const checkMedia = () => {
        let salt = null;
        try { salt = Buffer.from(JSON.parse(fs.readFileSync(path.join(lockedDir, "index.html"), "utf8").match(/data-locked-payload>([^<]*)</)[1]).s, "base64"); } catch (e) { salt = null; }
        for (const t of fs.readdirSync(MEDIA)) {
            const td = path.join(MEDIA, t), rel = "src/locked/speaking/m/" + t;
            if (!/^[a-z]{2,20}$/.test(t) || !fs.statSync(td).isDirectory()) { problems.push(`${rel}  does not belong here. Only scripts/speaking-lab.cjs output belongs in src/locked/speaking/m/`); continue; }
            for (const f of fs.readdirSync(td)) {
                const b = /^[a-f0-9]{16}\.bin$/.test(f) ? fs.readFileSync(path.join(td, f)) : null;
                if (!b) problems.push(`${rel}/${f}  does not belong here. Only scripts/speaking-lab.cjs output belongs in src/locked/speaking/m/`);
                else if (b.length < 44 || !salt || !b.subarray(0, 16).equals(salt)) problems.push(`${rel}/${f}  is not locked with the library key. Re-run scripts/speaking-lab.cjs build`);
            }
        }
    };
    // depth 0: src/locked, 1: a page or book, 2: a chapter (no deeper)
    const walk = (rel, full, depth) => {
        for (const f of fs.readdirSync(full)) {
            const sub = path.join(full, f);
            if (sub === MEDIA) { if (fs.statSync(sub).isDirectory()) checkMedia(); else problems.push(`${rel}/${f}  does not belong here`); continue; }
            if (fs.statSync(sub).isDirectory()) {
                if (depth >= 2) problems.push(`${rel}/${f}  is nested too deep. Only scripts/protect.cjs output belongs in src/locked/`);
                else walk(`${rel}/${f}`, sub, depth + 1);
            } else if (f !== "index.html" && f !== "meta.json") {
                problems.push(`${rel}/${f}  would be public and unencrypted. Only folders made by scripts/protect.cjs belong in src/locked/ (inline images and re-run it)`);
            }
        }
        if (fs.existsSync(path.join(full, "index.html"))) checkPage(rel, full);
        else if (depth > 0) problems.push(`${rel}  has no index.html. Re-create it with scripts/protect.cjs`);
    };
    walk("src/locked", lockedDir, 0);
}
// 10. Vendored files must not contain template marks (see the rules at the top)
(function vendorMarks(dir) {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, f.name);
        if (f.isDirectory()) { vendorMarks(full); continue; }
        if (!/\.(js|css|html|md)$/.test(f.name)) continue;
        const text = fs.readFileSync(full, "utf8");
        if (text.includes("<" + "%") || text.includes("%" + ">")) problems.push(`${path.relative(root, full)}  holds a template mark, so blargh drops src/vendor/ from the site. Fix: node scripts/vendor-unmark.cjs ${path.relative(root, full)}`);
    }
})(path.join(root, "src/vendor"));

try {
    const tracked = require("child_process").execSync("git ls-files private", { cwd: root, encoding: "utf8" }).trim();
    if (tracked) problems.push(`private/ files are in git (their plain text is public): ${tracked.split("\n").slice(0, 3).join(", ")}. Run: git rm --cached -r private`);
} catch (e) { /* no git (e.g. a plain download): nothing to check */ }

if (problems.length) {
    console.error(`Code block check failed (${problems.length}):\n`);
    for (const p of problems) console.error("  " + p);
    console.error("\nSee the rules at the top of scripts/check-code-blocks.cjs.");
    process.exit(1);
}
console.log("Code block check passed.");
