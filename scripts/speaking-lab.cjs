#!/usr/bin/env node
// Speaking Lab on the site (/locked/speaking/): copies meganotes' Speaking Lab and language journeys here and locks them.
// Read SPEAKING-LAB.md first: it explains every step and what to do when something changes.
//
//   node scripts/speaking-lab.cjs check                                         what changed in meganotes since the last build
//   node scripts/speaking-lab.cjs build --password-file private/courses.password.txt
//   node scripts/speaking-lab.cjs dupes                                         list the repeated cards in the lessons, change nothing
//
// Options: --from <meganotes folder> (default: MEGANOTES_DIR, else the path in private/meganotes-dir.txt, which is
//          git-ignored so the computer's folder layout never goes public)
//          --out <folder> (a test site; with --test-key only)   --no-code (do not copy the two scripts; for the test site)
//
// What build does, all on this computer:
//  1. Copies meganotes' assets/js/speaking-lab.js and lang-lab.js unchanged to src/vendor/meganotes/ (public code, no data).
//  2. Reads the lesson pages (content/speaking-lab/*.md, *.json), the language lessons meganotes made from the Anki decks
//     (data/lang/index.json, data/lang/<track>/m<N>.json) and the AI instructions in its server.js and
//     tools/transcribe_speech.py.
//  3. Merges repeated cards: a word that is already a card earlier in the same language (any month) is not a second card;
//     its meaning, if different, is added to the first card. Nothing in meganotes is changed.
//  4. Locks every picture and sound the lessons use with the library key: src/locked/speaking/m/<track>/<id>.bin.
//     A file whose content and key did not change is left as it is (no new commit for it).
//  5. Locks the page (lessons, language lessons, instructions) into src/locked/speaking/index.html.
//  6. Writes speaking-lab/source.json: what was copied (hashes only), so `check` can tell what changed next time.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith("--") ? args[0] : "help";
const flag = (n) => args.includes("--" + n);
const opt = (n) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : null; };
const die = (m) => { console.error(m); process.exit(1); };
const ROUNDS = 1000000;
const localFrom = () => { try { return fs.readFileSync(path.join(root, "private", "meganotes-dir.txt"), "utf8").trim(); } catch (e) { return ""; } };
const FROM = path.resolve(opt("from") || process.env.MEGANOTES_DIR || localFrom() || die("Where is meganotes? Pass --from <folder>, set MEGANOTES_DIR, or put the folder in private/meganotes-dir.txt."));
const OUT_ROOT = opt("out") ? path.resolve(opt("out")) : root; // a test site's copy of the repository
const lockedDir = path.join(OUT_ROOT, "src", "locked");
const PAGE_DIR = path.join(lockedDir, "speaking");
const MEDIA_DIR = path.join(PAGE_DIR, "m");
const VENDOR = path.join(OUT_ROOT, "src", "vendor", "meganotes");
const SOURCE_FILE = path.join(OUT_ROOT, "speaking-lab", "source.json");
const CODE = ["speaking-lab.js", "lang-lab.js"];
const MEDIA_EXT = ["mp3", "ogg", "wav", "m4a", "jpg", "jpeg", "png", "gif", "webp"];
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const rd = (f) => fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "");

// ── Reading meganotes ─────────────────────────────────────────────────────────
function need(f) { if (!fs.existsSync(f)) die(`Not found: ${f}\nIs --from the meganotes folder? (now ${FROM})`); return f; }
function readContent() {
    const dir = need(path.join(FROM, "content", "speaking-lab"));
    const md = {};
    for (const f of fs.readdirSync(dir).sort()) if (/^[a-z0-9._-]+\.(md|json)$/.test(f)) md[f] = rd(path.join(dir, f));
    if (!md["journey.json"]) console.warn("Note: content/speaking-lab/journey.json is missing: the lab will show Month 1 pages only.");
    return md;
}
// The instructions meganotes' server gives the AI (server.js) and the speech recogniser (transcribe_speech.py)
function readPrompts() {
    const server = rd(need(path.join(FROM, "server.js")));
    const tl = (name) => {
        const m = new RegExp("const " + name + " = `([\\s\\S]*?)`;").exec(server);
        if (!m || /\$\{/.test(m[1])) die(`server.js: ${name} was not found as a plain \`...\` text. meganotes changed how it is written: update readPrompts() in scripts/speaking-lab.cjs (SPEAKING-LAB.md "When meganotes changes").`);
        return m[1];
    };
    const py = rd(need(path.join(FROM, "tools", "transcribe_speech.py")));
    const f = /^PROMPT = "([^"]+)"/m.exec(py);
    if (!f) die('tools/transcribe_speech.py: PROMPT = "..." was not found. Update readPrompts() in scripts/speaking-lab.cjs.');
    // The routes of the lab in server.js, from its first comment to the next section: if they change, src/speaking.js
    // (which answers them in the browser) may need the same change
    const a = server.indexOf("/* Speaking Lab (Interview Prep"), b = server.indexOf("/* Files section", a);
    const routes = a >= 0 && b > a ? server.slice(a, b) : "";
    const lang = (() => { const x = server.indexOf("/* Language journeys"), y = server.indexOf("/* Natural voice", x); return x >= 0 && y > x ? server.slice(x, y) : ""; })();
    return { prompts: { coach: tl("SPEAK_COACH_SYSTEM"), rp: tl("SPEAK_RP_SYSTEM"), rpFeedback: tl("SPEAK_RP_FEEDBACK"), filler: f[1] }, routesSha: sha(routes + "\n" + lang), routesFound: !!routes && !!lang };
}
function readLang() {
    const dir = path.join(FROM, "data", "lang");
    if (!fs.existsSync(path.join(dir, "index.json"))) { console.warn("Note: data/lang/index.json is missing in meganotes: no language lessons yet."); return { index: { tracks: {} }, packs: {} }; }
    const index = JSON.parse(rd(path.join(dir, "index.json")));
    const packs = {};
    for (const track of Object.keys(index.tracks || {})) {
        if (!/^[a-z]{2,20}$/.test(track)) die(`data/lang/index.json: odd track name "${track}".`);
        packs[track] = {};
        for (const m of Object.keys((index.tracks[track] || {}).months || {}).sort((x, y) => x - y)) {
            const f = path.join(dir, track, "m" + m + ".json");
            if (!fs.existsSync(f)) die(`${f} is listed in index.json but missing. Import that month again in meganotes.`);
            packs[track][m] = JSON.parse(rd(f));
        }
    }
    return { index, packs };
}

// ── Repeated cards ──────────────────────────────────────────────────────────
// The same word can come from two decks (a word deck and a phrase deck can both have "Monday"; one deck can list a
// word twice). The key is the card's front: lower case, spaces collapsed, end punctuation dropped (a zero-width
// joiner is kept: in some scripts it changes the letters). The first card (month, week, day order) stays; a later one is dropped, and
// its meaning goes onto the first card when it says something new. Grammar cards (a gap with choices) are never merged,
// and a day made only of repeats keeps them, so no lesson is left empty.
const frontKey = (c) => String(c.front || "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").replace(/[\s.,!?;:\u3002\uff01\uff1f]+$/, "").trim();
const sameMeaning = (a, b) => { const n = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(); return n(a) === n(b) || n(a).includes(n(b)) || n(b).includes(n(a)); };
function dedupe(lang) {
    const report = {};
    for (const track of Object.keys(lang.packs)) {
        const seen = new Map(), dropped = [];
        for (const m of Object.keys(lang.packs[track]).sort((x, y) => x - y)) {
            for (const w of lang.packs[track][m].weeks || []) for (const d of w.days || []) {
                if (!Array.isArray(d.cards)) continue;
                // A day made only of repeats keeps them (a day with no cards would be an empty lesson)
                const fresh = d.cards.filter((c) => { const k = frontKey(c); return !k || c.kind === "grammar" || !seen.has(k); });
                if (!fresh.length && d.cards.length) { d.cards.forEach((c) => { const k = frontKey(c); if (k && !seen.has(k)) seen.set(k, c); }); continue; }
                d.cards = d.cards.filter((c) => {
                    const k = frontKey(c);
                    if (!k || c.kind === "grammar") return true;
                    const first = seen.get(k);
                    if (!first) { seen.set(k, c); return true; }
                    if (c.back && !sameMeaning(first.back, c.back)) first.back = String(first.back || "").trim() + "; " + String(c.back).trim();
                    for (const f of ["audio", "img", "sub", "ex", "exAudio"]) if (!first[f] && c[f]) first[f] = c[f];
                    dropped.push({ front: c.front, month: +m, week: w.w, day: d.d, kept: first.id, dropped: c.id });
                    return false;
                });
                // the journey map shows each day's card count
                const im = lang.index.tracks[track] && lang.index.tracks[track].months && lang.index.tracks[track].months[m];
                const iw = im && (im.weeks || []).find((x) => x.w === w.w), id = iw && (iw.days || []).find((x) => x.d === d.d);
                if (id && typeof id.n === "number") id.n = d.cards.length;
            }
        }
        report[track] = dropped;
    }
    return report;
}

// ── Media ─────────────────────────────────────────────────────────────────────
function mediaUsed(lang) {
    const used = {};
    const walk = (o, track) => {
        if (Array.isArray(o)) { o.forEach((x) => walk(x, track)); return; }
        if (!o || typeof o !== "object") return;
        for (const f of ["img", "audio", "exAudio"]) if (typeof o[f] === "string" && /^[a-f0-9]{16}$/.test(o[f])) used[track].add(o[f]);
        Object.values(o).forEach((v) => { if (v && typeof v === "object") walk(v, track); });
    };
    for (const t of Object.keys(lang.packs)) { used[t] = new Set(); walk(lang.packs[t], t); }
    return used;
}
function mediaFile(track, id) {
    const dir = path.join(FROM, "data", "lang", "media", track);
    for (const x of MEDIA_EXT) { const f = path.join(dir, id + "." + x); if (fs.existsSync(f)) return { f, ext: x }; }
    return null;
}
// [salt 16][iv 12][ciphertext + tag 16]: the browser reads it with window.__lockedBytes (study.js)
function lockBytes(bytes, key, salt) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv("aes-256-gcm", key, iv);
    const out = Buffer.concat([salt, iv, c.update(bytes), c.final(), c.getAuthTag()]);
    if (!openBytes(out, key).equals(bytes)) die("Self-test failed for a media file. Nothing more was written.");
    return out;
}
function openBytes(buf, key) {
    const iv = buf.subarray(16, 28), body = buf.subarray(28, buf.length - 16), tag = buf.subarray(buf.length - 16);
    const d = crypto.createDecipheriv("aes-256-gcm", key, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(body), d.final()]);
}

// ── Keys and the page shell (the same as scripts/question-bank.cjs; keep them in step) ─────────────────
const deriveKey = (password, salt) => crypto.pbkdf2Sync(Buffer.from(password, "utf8"), salt, ROUNDS, 32, "sha256");
function decrypt(p, key) {
    const ct = Buffer.from(p.ct, "base64");
    const dc = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(p.iv, "base64"));
    dc.setAuthTag(ct.subarray(ct.length - 16));
    return Buffer.concat([dc.update(ct.subarray(0, ct.length - 16)), dc.final()]).toString("utf8");
}
function encrypt(html, key, salt) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([cipher.update(html, "utf8"), cipher.final(), cipher.getAuthTag()]);
    const p = { v: 1, i: ROUNDS, s: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64") };
    if (decrypt(p, key) !== html) die("Self-test failed: the encrypted page does not decrypt back. Nothing was written.");
    return JSON.stringify(p);
}
const unsafeJson = new RegExp("[<" + String.fromCharCode(0x2028, 0x2029) + "]", "g");
const jsonTag = (o) => JSON.stringify(o).replace(unsafeJson, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
function pageHtml(payload) {
    return `<% meta("../../meta.json") %><% meta() %><% url = url + "/locked/speaking/"; %>
<%= render("../../_partials/header.html", { title, description, url, noindex: true, extras: true, locked: true }) %>

<article class="locked locked--wide" data-locked>
<header class="page-header">
<p class="eyebrow">Protected</p>
<h1 class="page-title">Speaking Lab</h1>
</header>
<form class="locked__form" data-locked-form autocomplete="off">
<label for="locked-pw">Password</label>
<div class="locked__row"><input id="locked-pw" type="password" required autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn btn-primary" type="submit">Unlock</button></div>
<p class="locked__error" data-locked-error role="alert" hidden></p>
</form>
<noscript><p>This page needs JavaScript to unlock.</p></noscript>
<div class="prose locked__content" data-locked-content tabindex="-1" hidden></div>
<p class="locked__lock" data-locked-lock hidden><button class="btn btn-ghost" type="button">Lock again</button></p>
<script type="application/json" data-locked-payload>${payload}</script>
</article>

<%= render("../../_partials/footer.html", { locked: true }) %>
`;
}
function libraryKey(password) {
    const lib = path.join(lockedDir, "index.html");
    const m = fs.existsSync(lib) && fs.readFileSync(lib, "utf8").match(/data-locked-payload>([^<]*)</);
    let p = null;
    try { p = m && JSON.parse(m[1]); } catch (e) { p = null; }
    if (!p || !p.s) die("No library page at src/locked/index.html to take the key from.");
    const salt = Buffer.from(p.s, "base64");
    for (const pw of [password].concat(password.trim() !== password ? [password.trim()] : [])) {
        const key = deriveKey(pw, salt);
        try { decrypt(p, key); return { key, salt }; } catch (e) { /* try the next */ }
    }
    die("That password does not open the library. Use the library's password file (private/courses.password.txt).");
}

// ── What changed in meganotes ───────────────────────────────────────────────
function codeShas() { const o = {}; for (const f of CODE) o[f] = sha(fs.readFileSync(need(path.join(FROM, "assets", "js", f)))); return o; }
function meganotesCommit() { try { return execSync("git rev-parse --short HEAD", { cwd: FROM, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { return ""; } }
function readSource() { try { return JSON.parse(fs.readFileSync(SOURCE_FILE, "utf8")); } catch (e) { return null; } }
function changes(src, now) {
    const out = [];
    if (!src) return ["Never built here before."];
    for (const f of CODE) if (src.code[f] !== now.code[f]) out.push(`assets/js/${f} changed: it is copied as it is (new lab features come with it).`);
    if (src.routes !== now.routes) out.push("server.js: the Speaking Lab or language routes changed. Compare them with src/speaking.js (answer()) and port the change by hand; SPEAKING-LAB.md \"When meganotes changes\".");
    if (src.content !== now.content) out.push("content/speaking-lab changed (lesson pages, journey).");
    if (src.lang !== now.lang) out.push("data/lang changed (a month imported from Anki, or re-imported).");
    if (src.prompts !== now.prompts) out.push("The AI instructions in server.js or transcribe_speech.py changed: they are copied as they are.");
    return out;
}
function snapshot() {
    const md = readContent(), pr = readPrompts(), lang = readLang();
    return { md, pr, lang, now: { code: codeShas(), routes: pr.routesSha, content: sha(JSON.stringify(md)), lang: sha(JSON.stringify(lang)), prompts: sha(JSON.stringify(pr.prompts)) } };
}

// ── Commands ──────────────────────────────────────────────────────────────────
if (cmd === "check") {
    const s = snapshot(), list = changes(readSource(), s.now);
    if (!s.pr.routesFound) console.warn("Note: the Speaking Lab routes were not found in server.js by their comments. Look for them by hand.");
    console.log(list.length ? "Changed since the last build:\n- " + list.join("\n- ") + "\nRun build to bring them in." : "Nothing changed in meganotes since the last build.");
} else if (cmd === "dupes") {
    const lang = readLang(), rep = dedupe(lang);
    for (const t of Object.keys(rep)) { console.log(`${t}: ${rep[t].length} repeated card(s)`); rep[t].forEach((d) => console.log(`  month ${d.month} week ${d.week} day ${d.day}: "${d.front}" (already card ${d.kept})`)); }
} else if (cmd === "build") {
    const pwFile = opt("password-file");
    if (!pwFile) die("Usage: build --password-file private/courses.password.txt");
    if (!fs.existsSync(pwFile)) die("Password file not found: " + pwFile);
    if (flag("test-key") !== !!opt("out")) die("--out (a test site) and --test-key go together.");
    let password = rd(pwFile).replace(/\r?\n$/, "").normalize("NFC");
    const { key, salt } = libraryKey(password);
    password = null;
    const s = snapshot(), before = readSource();
    const list = changes(before, s.now);
    if (before && list.some((x) => x.startsWith("server.js")) && !flag("routes-reviewed")) die(list.join("\n") + "\n\nStopped: port the route change into src/speaking.js first, then run build again with --routes-reviewed.");

    // 1. the two scripts, as they are
    if (!flag("no-code")) { fs.mkdirSync(VENDOR, { recursive: true }); for (const f of CODE) fs.copyFileSync(path.join(FROM, "assets", "js", f), path.join(VENDOR, f)); }
    // 2-3. lessons, merged repeats
    const rep = dedupe(s.lang);
    // 4. media
    const used = mediaUsed(s.lang), media = {};
    let wrote = 0, kept = 0, missing = 0, removed = 0;
    for (const track of Object.keys(used)) {
        media[track] = {};
        const dir = path.join(MEDIA_DIR, track);
        fs.mkdirSync(dir, { recursive: true });
        for (const id of [...used[track]].sort()) {
            const src = mediaFile(track, id);
            if (!src) { missing++; continue; }
            media[track][id] = src.ext;
            const bytes = fs.readFileSync(src.f), dest = path.join(dir, id + ".bin");
            if (fs.existsSync(dest)) {
                const old = fs.readFileSync(dest);
                let same = false;
                try { same = old.subarray(0, 16).equals(salt) && openBytes(old, key).equals(bytes); } catch (e) { same = false; }
                if (same) { kept++; continue; }
            }
            fs.writeFileSync(dest, lockBytes(bytes, key, salt));
            wrote++;
        }
        for (const f of fs.readdirSync(dir)) if (f.endsWith(".bin") && !media[track][f.slice(0, -4)]) { fs.unlinkSync(path.join(dir, f)); removed++; }
    }
    // 5. the page
    const data = { v: 1, built: new Date().toISOString().slice(0, 10), md: s.md, lang: s.lang, media, prompts: s.pr.prompts };
    const html = `<script type="application/json" data-speaking>${jsonTag(data)}</script>\n<p data-library-fallback>Loading the Speaking Lab...</p>`;
    fs.mkdirSync(PAGE_DIR, { recursive: true });
    fs.writeFileSync(path.join(PAGE_DIR, "meta.json"), JSON.stringify({ title: "Speaking Lab - Araharan Loganayagam", description: "A password-protected page." }, null, 4) + "\n");
    // The same content under the same key keeps its file (a new IV would be a change in git with nothing new in it)
    const pageFile = path.join(PAGE_DIR, "index.html");
    let samePage = false;
    try { const m = fs.readFileSync(pageFile, "utf8").match(/data-locked-payload>([^<]*)</); const p = JSON.parse(m[1]); samePage = p.s === salt.toString("base64") && decrypt(p, key).replace(/"built":"[^"]*"/, "") === html.replace(/"built":"[^"]*"/, ""); } catch (e) { samePage = false; }
    if (!samePage) fs.writeFileSync(pageFile, pageHtml(encrypt(html, key, salt)));
    // 6. the record (hashes and counts only)
    const counts = {};
    for (const t of Object.keys(s.lang.packs)) counts[t] = { months: Object.keys(s.lang.packs[t]).length, merged: rep[t].length, media: Object.keys(media[t] || {}).length };
    fs.mkdirSync(path.dirname(SOURCE_FILE), { recursive: true });
    const rec = Object.assign({ built: data.built, meganotes: meganotesCommit(), counts }, s.now);
    if (!(before && samePage && JSON.stringify(Object.assign({}, before, { built: "", meganotes: "" })) === JSON.stringify(Object.assign({}, rec, { built: "", meganotes: "" })))) fs.writeFileSync(SOURCE_FILE, JSON.stringify(rec, null, 2) + "\n");

    console.log(list.length ? "Brought in:\n- " + list.join("\n- ") : "No change in meganotes since the last build: nothing was rewritten.");
    for (const t of Object.keys(counts)) console.log(`${t}: ${counts[t].months} month(s), ${counts[t].merged} repeated card(s) merged, ${counts[t].media} media file(s)`);
    console.log(`Media: ${wrote} locked, ${kept} unchanged, ${removed} removed${missing ? `, ${missing} MISSING in meganotes (import that month again there)` : ""}.`);
    console.log("Next: check the page on a test build, then commit src/locked/speaking/, src/vendor/meganotes/ and speaking-lab/source.json.");
} else {
    console.log(fs.readFileSync(__filename, "utf8").split("\n").slice(1, 22).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
}
