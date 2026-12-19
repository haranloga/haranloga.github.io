#!/usr/bin/env node
// Password-protect a page. The page is encrypted here, on your computer, and
// the visitor's browser decrypts it after they type the password. Only the
// encrypted text is ever committed or deployed.
//
//   node scripts/protect.cjs private/notes.md --slug client-notes --title "Private notes" --generate
//   node scripts/protect.cjs --library --password-file private/courses.password.txt
//
//   --slug           folder and URL: /locked/<slug>/   (required, lowercase-with-hyphens)
//   --title          shown on the unlock page. It is PUBLIC, so keep it generic
//   --hint           optional line under the password box (also public)
//   --library        only rebuild the library dashboard at /locked/
//
// A FOLDER as input is a book: book.md (front matter + overview) and one file
// per chapter (01-intro.md, 02-recon.md, ... in name order). Each chapter is
// its own locked page at /locked/<slug>/<chapter>/, the book home at
// /locked/<slug>/, and the book is one entry in the library.
//
// Password, one of (strongest first):
//   --generate       make a random 140-bit password and save it to
//                    private/<slug>.password.txt (git-ignored). With
//                    --password-file private/x.password.txt it is created once
//                    there and reused after that.
//   --password-file  read it from a file (keep that file outside git)
//   (nothing)        type it twice, hidden, in the terminal
//   PROTECT_PASSWORD environment variable (ends up in shell history: avoid)
//
// Typed passwords must be strong: 16+ characters and about 80+ bits of
// entropy, with no names, "password", "qwerty", "123456" and so on.
//
// Keep the plain source OUTSIDE git (private/ is git-ignored). Input is
// Markdown (.md) or HTML (.html). Local images next to it (for example
// private/course-images/shot.png) are embedded and encrypted with the page.
// Code is highlighted like posts, including ```terminal blocks.
//
// Groups: pages locked with the same password share a key, so one unlock (and
// "Keep unlocked" for 7 or 30 days) covers them all. --separate opts a page out.
//
// Library: a Markdown source that starts with front matter is a notebook.
// It is listed on the library dashboard (/locked/, locked with the same
// password), which is rebuilt after every lock. The front matter is encrypted
// with the page, so none of it is public:
//
//   ---
//   title: Linux Privilege Escalation
//   shelf: Offensive Security
//   tags: linux, privesc
//   status: in-progress          (planned | in-progress | done | paused)
//   summary: One or two sentences for the card.
//   source: https://www.notion.so/...
//   date: 2026-12-08             (finished or started)
//   ---
//
// Crypto: PBKDF2-HMAC-SHA256 (1,000,000 rounds, random 16-byte salt) derives
// an AES-256-GCM key (random 12-byte IV). A wrong password fails the GCM
// check. The result is decrypted once here before it is written, so a broken
// page is never produced.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const { execSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const lockedDir = path.join(root, "src", "locked");
const ROUNDS = 1000000;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"; // no 0 O 1 l I
const STATUSES = ["planned", "in-progress", "done", "paused"];

const die = (msg) => { console.error(msg); process.exit(1); };
const args = process.argv.slice(2);
const flag = (name) => args.includes("--" + name);
function opt(name) {
    const i = args.indexOf("--" + name);
    if (i < 0) return "";
    const v = args[i + 1];
    if (v === undefined || v.startsWith("--")) die(`--${name} needs a value`);
    return v;
}
const libraryOnly = flag("library");
const input = args[0] && !args[0].startsWith("--") ? args[0] : "";
const slug = libraryOnly ? "library" : opt("slug");
const title = opt("title") || "Protected page";
// The unlock page's title (h1, <title>, og:title, meta.json) is public. A slug
// that the vault seals (every slug but its PUBLIC folders) always shows the
// generic title, so the live page never says what is behind it. The real title
// is inside the encrypted page and shows once it is unlocked.
const shellTitle = !require("./vault.cjs").PUBLIC.includes(slug) ? "Protected page" : title;
const hint = opt("hint");
const pwFile = opt("password-file");

if (!libraryOnly) {
    if (!input || !slug) die('Usage: node scripts/protect.cjs <file.md|file.html> --slug my-page --title "Private notes" [--generate | --password-file f] [--hint "..."]\n       node scripts/protect.cjs --library --password-file f');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 60) die("--slug must be lowercase letters, digits and hyphens (max 60), e.g. client-notes");
    if (slug === "cheatsheet") die("--slug cheatsheet is reserved for the cheat sheet the library builds. Pick another slug.");
    if (slug === "questions") die("--slug questions is reserved for the question bank (scripts/question-bank.cjs). Pick another slug.");
    if (title.length > 120) die("--title is too long (max 120 characters).");
    if (shellTitle !== title) console.log("--title stays inside the encrypted page; the public unlock page shows \"Protected page\".");
    if (hint && shellTitle !== title) console.log("Note: --hint is shown on the public unlock page. Keep it generic.");
    if (hint.length > 300) die("--hint is too long (max 300 characters).");
    if (!fs.existsSync(input)) die("Not found: " + input);

    // The plain source must never be somewhere that gets published or committed
    const absIn = path.resolve(input);
    const rel = path.relative(root, absIn).replace(/\\/g, "/");
    if (!rel.startsWith("..") && (rel.startsWith("src/") || rel.startsWith("html/"))) die(`${rel} is inside the site, so it would be published unencrypted. Move it to private/.`);
    let tracked = "";
    try { tracked = execSync(`git ls-files "${absIn}"`, { cwd: root, encoding: "utf8" }).trim(); } catch (e) { tracked = ""; }
    if (tracked) {
        die(`${rel} is tracked by git, so the plain text is already on GitHub (or will be). Move it to private/ and remove it from git.`);
    }
}
const isBook = !libraryOnly && fs.statSync(input).isDirectory();

// HTML-escape, plus % so blargh never sees an EJS tag in the title or hint
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/%/g, "&#37;");
// JSON that is safe inside <script type="application/json">
const unsafeJson = new RegExp("[<" + String.fromCharCode(0x2028, 0x2029) + "]", "g");
const jsonTag = (o) => JSON.stringify(o).replace(unsafeJson, (c) => String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

// Front matter: "key: value" lines between --- at the very top
function frontMatter(raw) {
    const m = raw.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
    if (!m) return { meta: null, body: raw };
    const meta = {};
    m[1].split(/\r?\n/).forEach((line, n) => {
        if (!line.trim() || line.trim().startsWith("#")) return;
        const kv = line.match(/^([a-z]+):\s*(.*?)\s*$/);
        if (!kv) die(`Front matter line ${n + 2} is not "key: value": ${line}`);
        const [, k, v0] = kv;
        const v = v0.replace(/^(["'])(.*)\1$/, "$2");
        if (!["title", "shelf", "tags", "status", "summary", "source", "date", "section", "math"].includes(k)) die(`Unknown front matter key "${k}". Use title, shelf, tags, status, summary, source, date, section, math.`);
        meta[k] = v;
    });
    const cap = (k, n) => { if (meta[k] && meta[k].length > n) die(`Front matter ${k} is too long (max ${n} characters).`); };
    cap("title", 120); cap("shelf", 40); cap("section", 40); cap("summary", 400); cap("source", 500);
    if (meta.status && !STATUSES.includes(meta.status)) die(`Front matter status must be one of: ${STATUSES.join(", ")}.`);
    if (meta.source && !/^https:\/\/[^\s<>"]+$/.test(meta.source)) die("Front matter source must be an https:// link.");
    if (meta.date && !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) die("Front matter date must look like 2026-12-08.");
    const tags = (meta.tags || "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
    if (tags.length > 12 || tags.some((t) => t.length > 30)) die("Front matter tags: at most 12, each up to 30 characters.");
    return {
        meta: { title: meta.title || "", shelf: meta.shelf || "Unsorted", tags: [...new Set(tags)], status: meta.status || "in-progress", summary: meta.summary || "", source: meta.source || "", date: meta.date || "", section: meta.section || "", math: meta.math || "" },
        body: raw.slice(m[0].length),
    };
}

// Local images next to the source (e.g. private/course-images/shot.png) are
// embedded as data: URIs, so they are encrypted with the page and never public
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif" };
let inlinedBytes = 0;
function inlineImages(text, baseDir) {
    const toData = (src) => {
        if (/^(data:|https?:|\/\/)/i.test(src)) return null;
        const file = path.resolve(baseDir, decodeURIComponent(src.split(/[?#]/)[0]));
        const ext = path.extname(file).slice(1).toLowerCase();
        if (!MIME[ext]) return null;
        if (!fs.existsSync(file)) die(`Image not found: ${src} (looked for ${path.relative(root, file)})`);
        const buf = fs.readFileSync(file);
        inlinedBytes += buf.length;
        return `data:${MIME[ext]};base64,${buf.toString("base64")}`;
    };
    // Markdown ![alt](path "title") and HTML <img src="path">
    text = text.replace(/(!\[[^\]]*\]\()\s*<?([^)\s>]+)>?((?:\s+"[^"]*")?\))/g, (m, a, src, b) => { const d = toData(src); return d ? a + d + b : m; });
    return text.replace(/(<img\b[^>]*?\ssrc\s*=\s*["'])([^"']+)(["'])/gi, (m, a, src, b) => { const d = toData(src); return d ? a + d + b : m; });
}

// The same Markdown setup as blargh: marked with highlight.js, plus the
// site's "terminal" language, so code here looks like code in posts
// Maths: $...$ inline and $...$ on their own lines become KaTeX, but only in a notebook or book whose
// front matter says "math: true" (a book's book.md turns it on for every chapter), so "$USER" and "${IP}"
// in other notes stay as they are. Code spans and code blocks are never touched; "\\$" is a plain dollar.
let bookMath = false;
const mathOn = (meta) => bookMath || !!(meta && /^(true|yes|1)$/i.test(String(meta.math || "")));
function renderMath(text, katex) {
    const out = [], keep = [];
    const hold = (h) => "KXMATHQ" + (keep.push(h) - 1) + "QX"; // plain letters: marked keeps them as they are
    // fenced code blocks and inline code are set aside first
    const parts = text.split(/(^```[\s\S]*?^```[ \t]*$|`[^`\n]+`)/m);
    for (let i = 0; i < parts.length; i++) {
        let p = parts[i];
        if (i % 2) { out.push(p); continue; }
        p = p.replace(/\\\$/g, () => hold("$"));
        p = p.replace(/\$\$([\s\S]+?)\$\$/g, (m, tex) => hold(katex.renderToString(tex.trim(), { displayMode: true, throwOnError: false, output: "htmlAndMathml" })));
        p = p.replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g, (m, tex) => hold(katex.renderToString(tex, { displayMode: false, throwOnError: false, output: "htmlAndMathml" })));
        out.push(p);
    }
    return { text: out.join(""), put: (html) => html.replace(/<p>KXMATHQ(\d+)QX<\/p>/g, (m, n) => keep[+n]).replace(/KXMATHQ(\d+)QX/g, (m, n) => keep[+n]) };
}

function render(file) {
    inlinedBytes = 0; // the image limit is per page
    const raw0 = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
    const isHtml = /\.html?$/i.test(file);
    const { meta, body: raw } = isHtml ? { meta: null, body: raw0 } : frontMatter(raw0);
    if (!raw.trim()) die("The input file is empty.");
    const text = inlineImages(raw, path.dirname(path.resolve(file)));
    if (inlinedBytes > 8 * 1024 * 1024) die(`Images add up to ${(inlinedBytes / 1048576).toFixed(1)} MB. Keep them under 8 MB (resize or use .webp).`);
    if (inlinedBytes > 2 * 1024 * 1024) console.warn(`Note: ${(inlinedBytes / 1048576).toFixed(1)} MB of images. The page will be slow on phones; consider .webp.`);
    if (isHtml) return { html: text, meta };
    let Marked, markedHighlight, hljs;
    try {
        const bin = execSync(process.platform === "win32" ? "where blargh" : "which blargh", { encoding: "utf8" }).split(/\r?\n/)[0].trim();
        // Windows keeps global packages next to the command; Linux and macOS under ../lib/node_modules
        const bases = [path.join(path.dirname(bin), "node_modules", "@mariozechner", "blargh"), path.join(path.dirname(bin), "..", "lib", "node_modules", "@mariozechner", "blargh")];
        const from = (m) => require(require.resolve(m, { paths: bases }));
        ({ Marked } = from("marked"));
        ({ markedHighlight } = from("marked-highlight"));
        hljs = from("highlight.js");
        hljs = hljs.default || hljs;
    } catch (e) {
        die("Could not load marked and highlight.js from blargh's install. Use an .html input instead.");
    }
    try { require(path.join(root, "src", "_partials", "hljs-hcl.js")); } catch (e) { console.warn("Note: Terraform highlighting unavailable: " + e.message); }
    try { require(path.join(root, "src", "_partials", "hljs-terminal.js")); } catch (e) { console.warn("Note: terminal highlighting unavailable: " + e.message); }
    const md = new Marked(markedHighlight({
        langPrefix: "hljs language-",
        highlight(code, lang) {
            if (lang === "markmap" || lang === "playground" || lang === "diagram") return code.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); // drawn in the browser (a mind map, or an interactive playground), or a diagram (drawn below)
            return hljs.highlight(code, { language: hljs.getLanguage(lang) ? lang : "plaintext" }).value;
        },
    }));
    if (!mathOn(meta)) return { html: diagrams(md.parse(text), file), meta };
    let katex;
    try { katex = (() => { const bin = execSync(process.platform === "win32" ? "where blargh" : "which blargh", { encoding: "utf8" }).split(/\r?\n/)[0].trim(); const bases = [path.join(path.dirname(bin), "node_modules", "@mariozechner", "blargh"), path.join(path.dirname(bin), "..", "lib", "node_modules", "@mariozechner", "blargh")]; return require(require.resolve("katex", { paths: bases })); })(); }
    catch (e) { die("math: true needs KaTeX from blargh's install: " + e.message); }
    const m = renderMath(text, katex);
    return { html: diagrams(m.put(md.parse(m.text)), file), meta };
}

// A ```diagram block becomes an inline SVG figure, drawn here with the same engine as the question bank's answers
// (scripts/qb-diagram.cjs): it follows the light and dark themes, needs no image file, and the page adds full screen,
// zoom and a top to bottom layout on narrow screens (src/components.js, diagrams). A mistake stops the lock with the
// file and the diagram's number.
function diagrams(html, file) {
    let n = 0, qd = null;
    const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
    return html.replace(/<pre><code class="hljs language-diagram">([\s\S]*?)<\/code><\/pre>/g, (all, code) => {
        n++;
        qd = qd || require("./qb-diagram.cjs");
        try { return qd.figure(unesc(code), path.basename(file) + ", diagram " + n); }
        catch (e) { die(e.message); }
    });
}

// Images or media that are not inline would load from somewhere else: either
// a public file next to the page, or an outside server that sees the visit
function checkMedia(html) {
    const srcs = [...html.matchAll(/\s(?:src|poster|srcset)\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => m[1]);
    const local = srcs.filter((s) => !/^(data:|https?:)/i.test(s));
    if (local.length) die("These are not inline, so they would be public or broken: " + local.slice(0, 3).join(", ") + "\nEmbed images as data: URIs.");
    // Locked pages have a Content Security Policy that only allows this site
    // (see src/_partials/header.html), so outside media would be blocked, and
    // the outside server would see every visit anyway
    const remote = srcs.filter((s) => /^https?:/i.test(s));
    if (remote.length) die("Locked pages can't load images, video or frames from other sites (blocked by the page's security policy, and the other site would see every visit): " + remote.slice(0, 3).join(", ") + "\nDownload the file next to the source in private/ so it is embedded and encrypted with the page. Plain links (<a href>) are fine.");
}

function strength(pw) {
    const problems = [];
    if (pw !== pw.trim()) problems.push("no spaces at the start or end");
    if (pw.length < 16) problems.push("at least 16 characters");
    let pool = 0;
    if (/[a-z]/.test(pw)) pool += 26;
    if (/[A-Z]/.test(pw)) pool += 26;
    if (/[0-9]/.test(pw)) pool += 10;
    if (/[^A-Za-z0-9]/.test(pw)) pool += 33;
    const bits = Math.round(pw.length * Math.log2(Math.max(pool, 2)));
    if (bits < 80) problems.push(`more variety or length (about ${bits} bits now, need 80+)`);
    if (new Set(pw).size < 8) problems.push("at least 8 different characters");
    const low = pw.toLowerCase();
    const banned = ["password", "passw0rd", "qwerty", "123456", "654321", "abcdef", "letmein", "welcome", "admin", "iloveyou", "monkey", "dragon", "haran", "araharan", "loganayagam"].concat(slug.replace(/-/g, "").length >= 4 ? [slug.replace(/-/g, "")] : []);
    const hit = banned.find((b) => b && low.replace(/[^a-z0-9]/g, "").includes(b));
    if (hit) problems.push(`nothing guessable like "${hit}"`);
    if (/(.)\1{3,}/.test(pw)) problems.push("no character repeated 4+ times in a row");
    return problems;
}

function generate() {
    let s = "";
    for (let i = 0; i < 24; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)];
    return s.match(/.{6}/g).join("-"); // 24 random characters = about 140 bits
}

function prompt(label) {
    return new Promise((resolve) => {
        process.stdout.write(label);
        let pw = "";
        process.stdin.setRawMode(true);
        process.stdin.resume();
        process.stdin.setEncoding("utf8");
        const done = () => { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.removeListener("data", on); process.stdout.write("\n"); resolve(pw); };
        // A paste arrives as one chunk, so go character by character
        function on(chunk) {
            for (const ch of chunk) {
                if (ch === "\r" || ch === "\n") return done();
                if (ch === "\u0003") { process.stdin.setRawMode(false); process.stdout.write("\n"); process.exit(1); }
                if (ch === "\u007f" || ch === "\b") pw = pw.slice(0, -1);
                else if (ch >= " ") pw += ch;
            }
        }
        process.stdin.on("data", on);
    });
}

async function getPassword() {
    // --generate with --password-file: create that file once, then reuse it
    // (one password, and one unlock, for a whole group of pages)
    if (flag("generate") && !libraryOnly && !(pwFile && fs.existsSync(pwFile))) {
        const pw = generate();
        const file = pwFile ? path.resolve(pwFile) : path.join(root, "private", slug + ".password.txt");
        const rel = path.relative(root, file).replace(/\\/g, "/");
        if (!rel.startsWith("private/")) die("Keep the password file in private/ (git-ignored), not " + rel);
        // Never replace a password silently: the old one would stop working
        if (fs.existsSync(file)) die(`${rel} already exists. To keep that password: --password-file ${rel}. For a new one, delete the file first.`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, pw + "\n", { mode: 0o600 });
        console.log(`New password saved to ${rel} (git-ignored).`);
        console.log("Copy it into your password manager. Keep the file if you will lock more pages with it.");
        return pw;
    }
    if (pwFile) {
        if (!fs.existsSync(pwFile)) die("Password file not found: " + pwFile);
        return fs.readFileSync(pwFile, "utf8").replace(/^\uFEFF/, "").replace(/\r?\n$/, "");
    }
    if (process.env.PROTECT_PASSWORD) return process.env.PROTECT_PASSWORD;
    if (!process.stdin.isTTY) die("No terminal to ask for a password. Use --generate or --password-file, or run this in PowerShell or Windows Terminal.");
    const a = await prompt("Password: ");
    if (libraryOnly) return a;
    const b = await prompt("Again:    ");
    if (a !== b) die("Passwords do not match.");
    return a;
}

// ── Encrypted pages on disk ────────────────────────────────────────────────

const LIBRARY_FILE = path.join(lockedDir, "index.html");
const CHEAT_SLUG = "cheatsheet"; // built with the library; not a notebook
// Every locked page: the library dashboard (src/locked/index.html) and one
// folder per page
function lockedPages() {
    const out = [];
    if (fs.existsSync(LIBRARY_FILE)) out.push({ slug: "", file: LIBRARY_FILE });
    if (fs.existsSync(lockedDir)) {
        for (const d of fs.readdirSync(lockedDir)) {
            const f = path.join(lockedDir, d, "index.html");
            if (fs.existsSync(f)) out.push({ slug: d, file: f });
        }
    }
    return out;
}
function readPayload(file) {
    const m = fs.readFileSync(file, "utf8").match(/data-locked-payload>([^<]*)</);
    try { const p = m && JSON.parse(m[1]); return p && p.i === ROUNDS && p.s && p.iv && p.ct ? p : null; } catch (e) { return null; }
}
const deriveKey = (password, salt) => crypto.pbkdf2Sync(Buffer.from(password, "utf8"), salt, ROUNDS, 32, "sha256");
function decrypt(p, key) {
    const ct = Buffer.from(p.ct, "base64");
    const dc = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(p.iv, "base64"));
    dc.setAuthTag(ct.subarray(ct.length - 16));
    return Buffer.concat([dc.update(ct.subarray(0, ct.length - 16)), dc.final()]).toString("utf8"); // throws on a wrong key
}
function encrypt(html, key, salt) {
    const iv = crypto.randomBytes(12); // always fresh: never reused with the same key
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([cipher.update(html, "utf8"), cipher.final(), cipher.getAuthTag()]); // WebCrypto expects the tag at the end
    const p = { v: 1, i: ROUNDS, s: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64") };
    // Self-test: decrypt what we are about to publish
    if (decrypt(p, key) !== html) die("Self-test failed: the encrypted page does not decrypt back to the original. Nothing was written.");
    return JSON.stringify(p);
}

// The public shell around the encrypted text. depth: how far below src/
function pageHtml({ depth, urlPath, pageTitle, pageHint, payload, wide }) {
    const up = "../".repeat(depth);
    return `<% meta("${up}meta.json") %><% meta() %><% url = url + "${urlPath}"; %>
<%= render("${up}_partials/header.html", { title, description, url, noindex: true, extras: true, locked: true }) %>

<article class="locked${wide ? " locked--wide" : ""}" data-locked>
<header class="page-header">
<p class="eyebrow">Protected</p>
<h1 class="page-title">${esc(pageTitle)}</h1>
</header>
<form class="locked__form" data-locked-form autocomplete="off">
<label for="locked-pw">Password</label>
<div class="locked__row"><input id="locked-pw" type="password" required autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn btn-primary" type="submit">Unlock</button></div>${pageHint ? `\n<p class="locked__hint">${esc(pageHint)}</p>` : ""}
<p class="locked__error" data-locked-error role="alert" hidden></p>
</form>
<noscript><p>This page needs JavaScript to unlock.</p></noscript>
<div class="prose locked__content" data-locked-content tabindex="-1" hidden></div>
<p class="locked__lock" data-locked-lock hidden><button class="btn btn-ghost" type="button">Lock again</button></p>
<script type="application/json" data-locked-payload>${payload}</script>
</article>

<%= render("${up}_partials/footer.html", { locked: true }) %>
`;
}

// ── Library: notebook stats, read back from the decrypted pages ────────────

const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|#39|apos|nbsp);/gi, (m, e) => {
    const l = e.toLowerCase();
    if (l[0] === "#") return String.fromCodePoint(l[1] === "x" ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10));
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }[l];
});
const plain = (h) => decode(h.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
// Same id rule as the browser (components.js, enhance), so #links match
const idOf = (t, i) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "section-" + i;

// Stats for one page of HTML: topics (h2 sections with the browser's ids),
// to-dos, questions, links to other locked pages, words
function pageStats(html, selfSlug) {
    let body = html;
    let nodes = 0, done = 0, total = 0;
    const todos = []; // { text, done, sec } for exam mode
    // Links to other locked pages: /locked/<slug>/[<chapter>/]#id or ../<slug>/#id
    const links = [];
    const linkTo = (href, from) => {
        const m2 = String(href).match(/^(?:https:\/\/haranloga\.github\.io)?\/locked\/([a-z0-9-]+)\/(?:([a-z0-9-]+)\/)?(?:#([^"\s]*))?$/) || String(href).match(/^\.\.\/([a-z0-9-]+)\/(?:([a-z0-9-]+)\/)?(?:#([^"\s]*))?$/);
        if (!m2 || m2[1] === selfSlug || links.length >= 200) return;
        let id = "";
        try { id = decodeURIComponent(m2[3] || ""); } catch (e) { id = ""; }
        const l = { from, to: m2[1], ch: m2[2] || "", id: id.slice(0, 80) };
        if (!links.some((x) => x.from === l.from && x.to === l.to && x.ch === l.ch && x.id === l.id)) links.push(l);
    };
    // Mind map sources: count nodes and to-dos, keep out of the search text
    body = body.replace(/<pre><code class="hljs language-markmap">([\s\S]*?)<\/code><\/pre>/g, (x, code) => {
        for (const a of decode(code).matchAll(/\]\(\s*<?([^)\s>]+)>?/g)) linkTo(a[1], "");
        let sec = "";
        decode(code).split(/\r?\n/).forEach((l) => {
            if (/^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s)/.test(l)) nodes++;
            const hd = l.match(/^\s*#{1,6}\s.*\]\(#([^)\s]+)\)/);
            if (hd) sec = hd[1].slice(0, 80);
            const t = l.match(/^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s*(.*)$/);
            if (t) {
                total++; if (t[1] !== " ") done++;
                const text = t[2].replace(/<!--[\s\S]*?-->/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*_]/g, "").trim().slice(0, 200);
                if (text && todos.length < 300) todos.push({ text, done: t[1] !== " ", sec });
            }
        });
        return " ";
    });
    body = body.replace(/<script\b[\s\S]*?<\/script>/g, " ").replace(/<img\b[^>]*>/g, " ");
    // Headings, with the ids the browser gives them
    const used = new Set();
    const heads = [];
    let i = 0;
    for (const h of body.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/g)) {
        const text = plain(h[2]);
        let id = idOf(text, i);
        while (used.has(id)) id += "-" + i;
        used.add(id);
        heads.push({ level: +h[1], text, id, at: h.index, end: h.index + h[0].length });
        i++;
    }
    const h2 = heads.filter((h) => h.level === 2);
    const secAt = (at) => { const s = h2.filter((h) => h.at < at).pop(); return s ? s.id : ""; };
    // Task lists in the sections
    for (const c of body.matchAll(/<li\b[^>]*>\s*(?:<p>\s*)?(<input\b[^>]*type="checkbox"[^>]*>)([\s\S]*?)(?=<\/li>|<ul|<ol)/g)) {
        const d = /\schecked/.test(c[1]);
        total++; if (d) done++;
        const text = plain(c[2]).slice(0, 200);
        if (text && todos.length < 300) todos.push({ text, done: d, sec: secAt(c.index) });
    }
    // Code blocks, for the cheat sheet
    const code = [];
    // Any language name (Bash, PowerShell...), or none at all
    for (const c of body.matchAll(/<pre><code(?: class="(?:hljs )?language-([^"]{1,40})")?>([\s\S]*?)<\/code><\/pre>/g)) {
        if (code.length >= 200) break;
        const lang = (c[1] || "text").toLowerCase().replace(/[^a-z0-9_+-]/g, "") || "text";
        if (lang === "markmap" || lang === "mermaid" || lang === "playground") continue;
        const text = decode(c[2].replace(/<[^>]+>/g, "")).replace(/\s+$/, "");
        // What it is: the paragraph (or heading) right above the block, back to the previous block
        const prevEnd = body.lastIndexOf("</pre>", c.index);
        const above = body.slice(prevEnd < 0 ? 0 : prevEnd, c.index);
        const paras = [...above.matchAll(/<(p|h[2-6])\b[^>]*>([\s\S]*?)<\/\1>/g)];
        const lead = paras.length ? plain(paras[paras.length - 1][2]).replace(/\s+/g, " ").trim().slice(0, 300) : "";
        if (text) code.push({ lang, text: text.slice(0, 4000), sec: secAt(c.index), d: lead });
    }
    const topics = h2.slice(0, 60).map((h, n) => {
        const next = h2[n + 1] ? h2[n + 1].at : body.length;
        return { id: h.id, title: h.text.slice(0, 120), text: plain(body.slice(h.end, next)).slice(0, 1500) };
    });
    for (const a of body.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
        const sec = h2.filter((h) => h.at < a.index).pop();
        linkTo(decode(a[1]), sec && topics.some((t) => t.id === sec.id) ? sec.id : "");
    }
    const h1 = heads.find((h) => h.level === 1);
    const intro = plain(body.slice(h1 ? h1.end : 0, h2[0] ? h2[0].at : body.length)).slice(0, 400);
    const words = plain(body.replace(/<figure class="qd-fig"[\s\S]*?<\/figure>/g, " ")).split(" ").filter(Boolean).length; // a diagram's labels are not reading time
    return { h1: h1 ? h1.text : "", intro, topics, questions: (body.match(/<details\b/g) || []).length, tasks: { done, total }, nodes, links, words, minutes: Math.max(1, Math.round(words / 220)), code, todos };
}

function readJsonTag(html, attr) {
    const m = html.match(new RegExp('<script type="application/json" ' + attr + ">([^<]*)</script>"));
    if (!m) return null;
    try { return { data: JSON.parse(m[1]), tag: m[0] }; } catch (e) { return null; }
}

function libraryEntry(slugName, meta, extra) {
    return Object.assign({
        slug: slugName,
        title: meta.title || slugName,
        shelf: meta.shelf || "Unsorted",
        tags: meta.tags || [],
        status: meta.status || "in-progress",
        summary: meta.summary || "",
        source: meta.source || "",
        date: meta.date || "",
        updated: meta.updated || "",
    }, extra);
}

function notebookStats(slugName, html) {
    const nb = readJsonTag(html, "data-notebook");
    if (!nb) return null;
    const s = pageStats(html.replace(nb.tag, ""), slugName);
    const meta = Object.assign({}, nb.data, { title: nb.data.title || s.h1, summary: nb.data.summary || s.intro.slice(0, 220) });
    return libraryEntry(slugName, meta, { kind: "notebook", topics: s.topics, questions: s.questions, tasks: s.tasks, nodes: s.nodes, links: s.links, words: s.words, minutes: s.minutes,
        _cheat: { code: s.code, todos: s.todos, secs: s.topics.map((t) => ({ id: t.id, title: t.title })) } });
}

// A book: its home page lists the chapters; each chapter page is decrypted
// for its topics, so search and the graph reach inside every chapter
function bookStats(slugName, html, key) {
    const bk = readJsonTag(html, "data-book");
    if (!bk) return null;
    const book = bk.data;
    const topics = [], links = [], code = [], todos = [], secs = [];
    let questions = 0, done = 0, total = 0, nodes = 0, words = 0;
    const chapters = [];
    for (const c of book.chapters || []) {
        const file = path.join(lockedDir, slugName, c.slug, "index.html");
        const p = fs.existsSync(file) ? readPayload(file) : null;
        let ch = null;
        try { ch = p && decrypt(p, key); } catch (e) { ch = null; }
        if (!ch) { console.warn(`Note: src/locked/${slugName}/${c.slug} is missing or did not decrypt; left out.`); continue; }
        const tag = readJsonTag(ch, "data-chapter");
        const s = pageStats(tag ? ch.replace(tag.tag, "") : ch, slugName);
        chapters.push({ slug: c.slug, n: c.n, title: c.title, minutes: s.minutes });
        s.topics.forEach((t) => topics.push(Object.assign({ ch: c.slug }, t)));
        s.links.forEach((l) => links.push(l));
        s.code.forEach((x) => code.push(Object.assign({ ch: c.slug }, x)));
        s.todos.forEach((x) => todos.push(Object.assign({ ch: c.slug }, x)));
        s.topics.forEach((t) => secs.push({ ch: c.slug, id: t.id, title: t.title }));
        questions += s.questions; done += s.tasks.done; total += s.tasks.total; nodes += s.nodes; words += s.words;
    }
    return libraryEntry(slugName, book, { kind: "book", chapters, topics: topics.slice(0, 400), questions, tasks: { done, total }, nodes, links: links.slice(0, 300), words, minutes: Math.max(1, Math.round(words / 220)),
        _cheat: { code: code.slice(0, 1000), todos: todos.slice(0, 600), secs } });
}

// ── Cheat sheet: every command, snippet and to-do, from every page ─────────

const SHELL_LANGS = ["bash", "sh", "zsh", "shell", "powershell", "ps1", "pwsh", "cmd", "bat", "fish"];
const PROMPT_LANGS = ["terminal", "console", "shell-session", "shellsession"];
// The tool a command line runs: skip sudo, env assignments, time, nohup
function toolOf(cmd) {
    const words = cmd.trim().split(/\s+/);
    let i = 0;
    while (i < words.length && (/^(sudo|doas|time|nohup|exec|env|proxychains4?|rlwrap|stdbuf)$/.test(words[i]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i]) || (i > 0 && /^-/.test(words[i]) && /^(sudo|doas|env|stdbuf)$/.test(words[i - 1])))) {
        if (words[i] === "sudo" && /^-[ug]$/.test(words[i + 1] || "")) i += 2; // sudo -u <user>
        i++;
    }
    if (i > 0 && (!words[i] || words[i].startsWith("-"))) i = 0; // "sudo -l": the tool is sudo
    const w = (words[i] || "").replace(/^["'(]+|["';)]+$/g, "");
    const base = w.split(/[\\/]/).pop().toLowerCase().replace(/\.(exe|ps1|py|sh)$/, (m) => (m === ".exe" ? "" : m));
    return /^[a-z0-9][a-z0-9._+-]{0,39}$/.test(base) ? base : "other";
}
// Words that start output lines in shell blocks, not commands
const OUTPUT_WORDS = /^(the|no|plain|last|internet|search|private|public|connection|installation|non-authoritative|html|ecdsa|rtt|name|address|usage|error|warning|note|output|result|total|inet|packets|round-trip|real|sys)$/i;
const OUTPUT_MARK = /^#\s*(example |sample |expected |typical )?(output|result|results|response)\b/i;
// Returns [{ c: command, d: what it does }]. The explanation is the # comment
// lines right above the command, or a trailing "# comment" on the same line.
function commandsOf(lang, text) {
    const out = [];
    const lines = text.split(/\r?\n/);
    if (PROMPT_LANGS.includes(lang)) {
        for (const l of lines) {
            const m = l.match(/^\s*(?:❯|\$|PS(?: [^>]{0,200})?>|[a-z0-9_.-]+@[a-z0-9_.-]+(?::[^$#]*)?[$#])\s+(.+)$/i);
            if (m) out.push({ c: m[1].trim(), d: "" });
        }
    } else if (SHELL_LANGS.includes(lang)) {
        let cur = "", note = [], skipping = false;
        for (const l of lines) {
            const t = l.trim();
            if (!t) { skipping = false; note = []; if (!cur) continue; }
            if (!cur && (t.startsWith("#") || t.startsWith("REM ") || t.startsWith("::"))) {
                const txt = t.replace(/^(#+|REM|::)\s*/, "");
                if (OUTPUT_MARK.test(t)) { skipping = true; note = []; } else if (!skipping && txt) note.push(txt);
                continue;
            }
            if (skipping) continue;
            if (/(\\|`)$/.test(t) && !/\\\\$/.test(t)) { cur += t.slice(0, -1) + " "; continue; }
            let c = (cur + t).trim();
            cur = "";
            let d = note.join(" ");
            note = [];
            const tc = c.match(/^([^"'`]*?\S)\s+#\s+(.+)$/); // trailing comment, only when the line has no quotes
            if (tc) { c = tc[1]; d = d ? d + " " + tc[2] : tc[2]; }
            // Output pasted into the block: numbers, JSON, tables, prose
            if (/^[\d"'{}\[\]|+=_*─│├└<-]/.test(c) && !/^(\.\/|-\w)/.test(c)) continue;
            if (OUTPUT_WORDS.test(c.split(/\s+/)[0])) continue;
            if (/^[A-Za-z][\w ]*:\s/.test(c) && !/^(PS|cd|set|echo|export|git|ssh|scp|curl|aws|docker|kubectl|az|gcloud)\b/.test(c)) continue;
            out.push({ c, d: d.slice(0, 300) });
        }
        if (cur.trim()) out.push({ c: cur.trim(), d: "" });
    }
    return out.filter((x) => x.c && x.c.length <= 600);
}
const shortId = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 10);

function buildCheatsheet(entries, key, salt) {
    const items = entries.map((n) => {
        const ch = n._cheat || { code: [], todos: [], secs: [] };
        const stOf = (c, id) => { const s = ch.secs.find((x) => x.id === id && (x.ch || "") === (c || "")); return s ? s.title : ""; };
        const cmds = [], snippets = [], seen = new Set();
        for (const b of ch.code) {
            if (b.lang === "markmap" || b.lang === "mermaid" || b.lang === "playground") continue;
            const list = commandsOf(b.lang, b.text);
            if (list.length) {
                for (const { c, d } of list) {
                    const k = (b.ch || "") + "\n" + c;
                    if (seen.has(k) || cmds.length >= 1500) continue;
                    seen.add(k);
                    cmds.push({ c, d, t: toolOf(c), ch: b.ch || "", id: b.sec, st: stOf(b.ch, b.sec) });
                }
            } else if (!PROMPT_LANGS.includes(b.lang) && !SHELL_LANGS.includes(b.lang) && snippets.length < 300) {
                snippets.push({ lang: b.lang, code: b.text, d: b.d || "", ch: b.ch || "", id: b.sec, st: stOf(b.ch, b.sec) });
            }
        }
        const used = {};
        const todos = ch.todos.map((t) => {
            const base = (t.ch || "") + "\n" + t.text;
            used[base] = (used[base] || 0) + 1;
            return { id: shortId(base + "\n" + used[base]), text: t.text, ch: t.ch || "", sec: t.sec, st: stOf(t.ch, t.sec), done: t.done };
        });
        return { slug: n.slug, title: n.title, kind: n.kind, shelf: n.shelf, chapters: (n.chapters || []).map((c) => ({ slug: c.slug, n: c.n, title: c.title })), todos, cmds, snippets };
    });
    const data = { v: 1, built: new Date().toISOString(), items };
    const html = `<script type="application/json" data-cheatsheet>${jsonTag(data)}</script>\n<p data-library-fallback>Loading the cheat sheet...</p>`;
    const dir = path.join(lockedDir, CHEAT_SLUG);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ title: "Cheat sheet - Araharan Loganayagam", description: "A password-protected page." }, null, 4) + "\n");
    fs.writeFileSync(path.join(dir, "index.html"), pageHtml({ depth: 2, urlPath: `/locked/${CHEAT_SLUG}/`, pageTitle: "Cheat sheet", pageHint: "", payload: encrypt(html, key, salt), wide: true }));
    const nc = items.reduce((a, x) => a + x.cmds.length, 0), ns = items.reduce((a, x) => a + x.snippets.length, 0), nt = items.reduce((a, x) => a + x.todos.length, 0);
    console.log(`Cheat sheet: ${nc} command(s), ${ns} snippet(s), ${nt} to-do(s) -> /locked/${CHEAT_SLUG}/`);
}

// ── Search index: the text of every listed page, for "Search everything" ──
// One file, src/locked/search-index.bin: the sections of every notebook and chapter as [url, title, where, text],
// gzipped and then encrypted with the library key (as private as the pages). "lib" is the library payload's iv: the
// browser uses the index only while it matches the library it opened, so a stale index is never searched.
const SEARCH_FILE = path.join(lockedDir, "search-index.bin");
function sectionsOf(html, url, where) {
    const clean = html.replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ").replace(/<svg\b[\s\S]*?<\/svg>/gi, " ").replace(/<pre><code class="[^"]*language-playground">[\s\S]*?<\/code><\/pre>/gi, " ").replace(/<(img|video|template)\b[\s\S]*?>/gi, " ");
    // Headings get the ids the browser gives them (h1 to h4 counted, the same rule as pageStats)
    const used = new Set(), cuts = [];
    let i = 0;
    for (const h of clean.matchAll(/<h([1-4])\b([^>]*)>([\s\S]*?)<\/h\1>/gi)) {
        const text = plain(h[3]), own = (h[2].match(/\bid="([^"]+)"/) || [])[1];
        let id = own ? decode(own) : idOf(text, i);
        while (used.has(id)) id += "-" + i;
        used.add(id);
        i++;
        if (+h[1] <= 3) cuts.push({ at: h.index, end: h.index + h[0].length, id, text });
    }
    const out = [];
    const add = (u, t, from, to) => { const x = plain(clean.slice(from, to)); if (x || t !== where) out.push([u, t || where, where, x.slice(0, 40000)]); };
    add(url, where, 0, cuts.length ? cuts[0].at : clean.length);
    cuts.forEach((c, k) => add(url + "#" + encodeURIComponent(c.id), c.text, c.end, k + 1 < cuts.length ? cuts[k + 1].at : clean.length));
    return out;
}
function encryptBytes(bytes, key, salt) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([c.update(bytes), c.final(), c.getAuthTag()]);
    const p = { v: 1, i: ROUNDS, s: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64"), z: "gzip" };
    const dc = crypto.createDecipheriv("aes-256-gcm", key, iv);
    dc.setAuthTag(ct.subarray(ct.length - 16));
    if (!Buffer.concat([dc.update(ct.subarray(0, ct.length - 16)), dc.final()]).equals(bytes)) die("Self-test failed for the search index. Nothing was written.");
    return p;
}
function buildSearch(notebooks, key, salt, libIv) {
    const docs = [];
    const open = (rel) => { const f = path.join(lockedDir, rel, "index.html"); const p = fs.existsSync(f) ? readPayload(f) : null; try { return p && p.s === salt.toString("base64") ? decrypt(p, key) : null; } catch (e) { return null; } };
    for (const n of notebooks) {
        const home = open(n.slug);
        if (home) sectionsOf(home.replace(/<script type="application\/json" data-(book|notebook)>[\s\S]*?<\/script>/, ""), "/locked/" + n.slug + "/", n.title).forEach((d) => docs.push(d));
        for (const c of n.kind === "book" ? n.chapters || [] : []) {
            const ch = open(path.join(n.slug, c.slug));
            if (ch) sectionsOf(ch.replace(/<script type="application\/json" data-chapter>[\s\S]*?<\/script>/, ""), "/locked/" + n.slug + "/" + c.slug + "/", n.title + " \u203a " + c.title).forEach((d) => docs.push(d));
        }
    }
    const json = Buffer.from(JSON.stringify({ v: 1, lib: libIv, built: new Date().toISOString(), docs }), "utf8");
    const p = encryptBytes(zlib.gzipSync(json, { level: 9 }), key, salt);
    fs.writeFileSync(SEARCH_FILE, JSON.stringify(p));
    const size = fs.statSync(SEARCH_FILE).size;
    console.log(`Search index: ${docs.length} section(s), ${(json.length / 1048576).toFixed(1)} MB of text, ${(size / 1048576).toFixed(1)} MB on disk -> /locked/search-index.bin`);
}

function buildLibrary(key, salt) {
    const s64 = salt.toString("base64");
    const notebooks = [];
    for (const pg of lockedPages()) {
        if (!pg.slug || pg.slug === CHEAT_SLUG) continue;
        const p = readPayload(pg.file);
        if (!p || p.s !== s64) continue; // another password: not in this library
        let html;
        try { html = decrypt(p, key); } catch (e) { console.warn(`Note: src/locked/${pg.slug} has this salt but did not decrypt; left out.`); continue; }
        const nb = bookStats(pg.slug, html, key) || notebookStats(pg.slug, html);
        if (nb) notebooks.push(nb);
    }
    buildCheatsheet(notebooks, key, salt);
    notebooks.forEach((n) => delete n._cheat);
    const data = { v: 1, built: new Date().toISOString(), notebooks };
    const html = `<script type="application/json" data-library>${jsonTag(data)}</script>\n<p data-library-fallback>Loading the library...</p>`;
    const payload = encrypt(html, key, salt);
    buildSearch(notebooks, key, salt, JSON.parse(payload).iv);
    fs.mkdirSync(lockedDir, { recursive: true });
    fs.writeFileSync(path.join(lockedDir, "meta.json"), JSON.stringify({ title: "Library - Araharan Loganayagam", description: "A password-protected page." }, null, 4) + "\n");
    fs.writeFileSync(LIBRARY_FILE, pageHtml({ depth: 1, urlPath: "/locked/", pageTitle: "Library", pageHint: "", payload, wide: true }));
    console.log(`Library: ${notebooks.length} item(s) -> /locked/${notebooks.length ? "  (" + notebooks.map((n) => n.slug + (n.kind === "book" ? " [book, " + n.chapters.length + " ch]" : "")).join(", ") + ")" : ""}`);
}

// Which existing group does this password open? (the salt of the first page
// it decrypts). One PBKDF2 per distinct salt.
function findGroup(password) {
    const pages = lockedPages();
    const tried = new Set();
    if (pages.length) process.stdout.write(`Checking ${pages.length} locked page(s) for the same password... `);
    for (const pg of pages) {
        const p = readPayload(pg.file);
        if (!p || tried.has(p.s)) continue;
        tried.add(p.s);
        const salt = Buffer.from(p.s, "base64");
        const key = deriveKey(password, salt);
        try { decrypt(p, key); } catch (e) { continue; }
        const group = pages.filter((x) => x.slug && x.slug !== slug && x.slug !== CHEAT_SLUG && (readPayload(x.file) || {}).s === p.s).map((x) => x.slug);
        console.log(`same password as ${group.length ? group.join(", ") : pg.slug || "the library"}: one unlock opens them all.`);
        return { salt, key };
    }
    if (pages.length) console.log("none match.");
    return null;
}

// A book folder: book.md (front matter + overview) and one file per chapter,
// in file-name order (01-intro.md, 02-recon.md, ...)
function readBook(dir) {
    const bookFile = ["book.md", "index.md"].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
    if (!bookFile) die(`A book folder needs book.md (front matter and an overview). Not found in ${path.relative(root, dir)}.`);
    bookMath = false;
    const bookMeta = frontMatter(fs.readFileSync(bookFile, "utf8").replace(/^\uFEFF/, "")).meta;
    bookMath = mathOn(bookMeta);
    const home = render(bookFile);
    checkMedia(home.html);
    if (!home.meta) die("book.md needs front matter (title, shelf, tags, status, summary, source).");
    const files = fs.readdirSync(dir).filter((f) => /\.(md|html?)$/i.test(f) && path.join(dir, f) !== bookFile && fs.statSync(path.join(dir, f)).isFile())
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (!files.length) die("The book has no chapters. Add files like 01-introduction.md next to book.md.");
    if (files.length > 300) die("A book can have at most 300 chapters.");
    const seen = new Set();
    const chapters = files.map((f, i) => {
        const r = render(path.join(dir, f));
        checkMedia(r.html);
        const cslug = f.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
        if (!cslug) die(`Chapter file name ${f} has no letters or digits.`);
        if (seen.has(cslug)) die(`Two chapters would share the folder ${cslug}. Rename one of them.`);
        seen.add(cslug);
        const s = pageStats(r.html, slug);
        const t = (r.meta && r.meta.title) || s.h1 || cslug;
        return { slug: cslug, n: i + 1, title: t.slice(0, 120), sub: ((r.meta && r.meta.summary) || "").slice(0, 200), group: ((r.meta && r.meta.section) || "").slice(0, 40), minutes: s.minutes, sections: s.topics.map((x) => ({ id: x.id, title: x.title })), html: r.html };
    });
    const h1 = (home.html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/) || [])[1];
    const meta = Object.assign({}, home.meta, { title: home.meta.title || (h1 ? plain(h1) : slug), updated: new Date().toISOString() });
    return { meta, overview: home.html, chapters };
}

(async () => {
    // Check git-ignore before anything is written to private/
    try { execSync("git check-ignore -q private/x", { cwd: root, stdio: "ignore" }); }
    catch (e) { die("private/ is not git-ignored. Add 'private/' to .gitignore first."); }

    let rendered = null, book = null;
    if (!libraryOnly) {
        if (isBook) book = readBook(path.resolve(input));
        else {
            rendered = render(input);
            checkMedia(rendered.html);
        }
    }

    let password = (await getPassword()).normalize("NFC");
    const generated = /^[A-HJ-NP-Za-km-z2-9]{6}(-[A-HJ-NP-Za-km-z2-9]{6}){3}$/.test(password);
    if (!generated && !libraryOnly) {
        const problems = strength(password);
        if (problems.length) die("Password too weak. It needs: " + problems.join("; ") + ".\nTip: use --generate for a random one.");
    }

    if (libraryOnly) {
        const g = findGroup(password);
        password = null;
        if (!g) die("No locked page opens with this password, so there is no library to build.");
        buildLibrary(g.key, g.salt);
        console.log("Rebuild, test it, then commit (the pre-commit hook seals course and book folders into vault/, see scripts/vault.cjs).");
        return;
    }

    // Pages locked with the same password share one key (the same salt), so
    // unlocking any of them unlocks all of them in that browser, and "Keep
    // unlocked" for 7 or 30 days covers the group. --separate gives this page its own key.
    const g = flag("separate") ? null : findGroup(password);
    if (flag("separate")) console.log("--separate: this page gets its own key.");
    else if (!g) console.log("This page gets its own key.");
    const salt = g ? g.salt : crypto.randomBytes(16);
    const key = g ? g.key : deriveKey(password, salt);
    password = null;

    const dir = path.join(lockedDir, slug);
    const existed = fs.existsSync(dir);
    fs.mkdirSync(dir, { recursive: true });
    const writeMeta = (d) => fs.writeFileSync(path.join(d, "meta.json"), JSON.stringify({ title: shellTitle + " - Araharan Loganayagam", description: "A password-protected page." }, null, 4) + "\n");
    writeMeta(dir);

    if (book) {
        // Book home: the chapter list (with section titles, for the book map)
        // and the overview. Chapters: their own page each, same key
        const info = { slug, title: book.meta.title, shelf: book.meta.shelf, status: book.meta.status, source: book.meta.source };
        const list = book.chapters.map((c) => ({ slug: c.slug, n: c.n, title: c.title, sub: c.sub, group: c.group, minutes: c.minutes }));
        const home = `<script type="application/json" data-book>${jsonTag(Object.assign({}, book.meta, { slug, chapters: book.chapters.map((c) => ({ slug: c.slug, n: c.n, title: c.title, sub: c.sub, group: c.group, minutes: c.minutes, sections: c.sections })) }))}</script>\n` + book.overview;
        fs.writeFileSync(path.join(dir, "index.html"), pageHtml({ depth: 2, urlPath: `/locked/${slug}/`, pageTitle: shellTitle, pageHint: hint, payload: encrypt(home, key, salt), wide: false }));
        // Chapters that are no longer in the book are removed
        for (const d of fs.readdirSync(dir)) {
            const full = path.join(dir, d);
            if (fs.statSync(full).isDirectory() && !book.chapters.some((c) => c.slug === d) && fs.existsSync(path.join(full, "index.html"))) {
                fs.rmSync(full, { recursive: true, force: true });
                console.log(`Removed old chapter: src/locked/${slug}/${d}/`);
            }
        }
        for (const c of book.chapters) {
            const cdir = path.join(dir, c.slug);
            fs.mkdirSync(cdir, { recursive: true });
            writeMeta(cdir);
            const html = `<script type="application/json" data-chapter>${jsonTag({ book: info, chapters: list, current: c.slug })}</script>\n` + c.html;
            fs.writeFileSync(path.join(cdir, "index.html"), pageHtml({ depth: 3, urlPath: `/locked/${slug}/${c.slug}/`, pageTitle: shellTitle, pageHint: hint, payload: encrypt(html, key, salt), wide: true }));
        }
        console.log(`${existed ? "Replaced" : "Done"}: book src/locked/${slug}/ with ${book.chapters.length} chapter(s)  ->  /locked/${slug}/`);
    } else {
        // Remove chapter folders if this slug used to be a book
        for (const d of fs.readdirSync(dir)) if (fs.statSync(path.join(dir, d)).isDirectory()) fs.rmSync(path.join(dir, d), { recursive: true, force: true });
        let html = rendered.html;
        if (rendered.meta) {
            // Notebook details, encrypted with the page; read back by --library
            const nb = Object.assign({}, rendered.meta, { updated: new Date().toISOString() });
            html = `<script type="application/json" data-notebook>${jsonTag(nb)}</script>\n` + html;
        } else if (shellTitle !== title) {
            // The real title, shown once the page is unlocked
            html = `<script type="application/json" data-page-title>${jsonTag(title)}</script>\n` + html;
        }
        fs.writeFileSync(path.join(dir, "index.html"), pageHtml({ depth: 2, urlPath: `/locked/${slug}/`, pageTitle: shellTitle, pageHint: hint, payload: encrypt(html, key, salt), wide: false }));
        console.log(`${existed ? "Replaced" : "Done"}: src/locked/${slug}/  ->  /locked/${slug}/`);
    }
    if (existed) console.log("Old versions stay in git history and still open with the old password.");

    // Keep the library in step: rebuild it when this page shares its key, or
    // start one with the first notebook or book
    const listed = book || rendered.meta;
    const lib = fs.existsSync(LIBRARY_FILE) ? readPayload(LIBRARY_FILE) : null;
    if (lib && lib.s === salt.toString("base64")) buildLibrary(key, salt);
    else if (!lib && listed) buildLibrary(key, salt);
    else if (listed) console.log("Note: the library at /locked/ uses another password, so this is not listed there. Lock it with the library's password to list it.");
    console.log("Rebuild, test it, then commit: git add src/locked vault, then git commit (the pre-commit hook seals course and book folders into vault/; private/ stays out of git).");
})();
