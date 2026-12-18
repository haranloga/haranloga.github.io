#!/usr/bin/env node
// The vault: the course and book folders of src/locked/, kept in git without their names.
//
// The repository is public. The locked pages were always encrypted, but their folder names were not
// (src/locked/<book>/<chapter>/), so anyone could read on GitHub
// what the owner studies. Now those folders are git-ignored and git holds vault/ instead:
//
//   vault/index.bin           every vaulted file's path and sha256, encrypted
//   vault/o/<2 hex>/<30 hex>.bin   one file each: name = HMAC(key, path), content = AES-256-GCM(key, file)
//
// Nothing in vault/ shows a name, a title or how the files group into books. The IV of each object comes
// from HMAC(key, path + sha256 of the content), so an unchanged file packs to the same bytes and git only
// sees the files that really changed. The path is the GCM additional data, so an object can't be moved.
//
// What is vaulted: every folder directly in src/locked/ EXCEPT the PUBLIC ones below, whose names say
// nothing (the library home, cheat sheet, question bank, Speaking Lab and the two demos). Files directly
// in src/locked/ (index.html, meta.json, search-index.bin) stay in git as before. A new book made by
// protect.cjs is vaulted automatically. .gitignore lists the same PUBLIC folders: keep both in step.
//
// The key: 32 random bytes, base64, in private/vault.key (git-ignored) or the VAULT_KEY environment
// variable (the repository secret of the same name, for the deploy and the question bank workflow).
// It is not the library password, so rotating the password changes nothing here.
//
//   node scripts/vault.cjs sync       both ways, three-way like git (the default; the git hooks run it)
//   node scripts/vault.cjs pack       src/locked -> vault only
//   node scripts/vault.cjs unpack     vault -> src/locked only (CI; --require fails without a key)
//   node scripts/vault.cjs status     what sync would do, changing nothing
//   node scripts/vault.cjs has-key    exit 0 when a key is available (the hooks use it)
//   node scripts/vault.cjs lint       fail if git tracks a vaulted path (a name would be public)
//   node scripts/vault.cjs selftest   round trip, three-way and tamper checks in a scratch folder
//   node scripts/vault.cjs keygen     make private/vault.key (refuses to overwrite)
//
// Three-way: private/vault-state.json records each file's sha256 at the last sync (the base). For each
// path: local == vault -> nothing. local == base -> take the vault (a pull brought a change). vault ==
// base -> take local (an edit here). Both changed and differ -> a conflict: reported, nothing changed for
// that file, exit 1. --prefer local|vault settles every conflict one way.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const PUBLIC = ["cheatsheet", "questions", "speaking", "sample", "demo-book"];
const OBJ_MAGIC = Buffer.from("VO1"), IDX_MAGIC = Buffer.from("VI1");

function layout(root) {
    return {
        root,
        locked: path.join(root, "src", "locked"),
        vault: path.join(root, "vault"),
        index: path.join(root, "vault", "index.bin"),
        state: path.join(root, "private", "vault-state.json"),
        keyFile: path.join(root, "private", "vault.key"),
    };
}

// "src/locked/<top>/..." with <top> not public, as a path relative to src/locked ("<top>/...")
const vaulted = (rel) => { const p = rel.split("/"); return p.length >= 2 && !PUBLIC.includes(p[0]) && p[0] !== "" && !p.includes(".."); };

function loadKey(L, opts) {
    let b64 = process.env.VAULT_KEY ? String(process.env.VAULT_KEY).trim() : "";
    if (!b64) { try { b64 = fs.readFileSync(L.keyFile, "utf8").trim(); } catch (e) { /* none */ } }
    if (!b64) return null;
    const k = Buffer.from(b64, "base64");
    if (k.length !== 32) { if (opts && opts.quietBad) return null; throw new Error("The vault key must be 32 bytes in base64 (private/vault.key or VAULT_KEY)."); }
    return k;
}

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const hmac = (key, s) => crypto.createHmac("sha256", key).update(s).digest();
const objName = (key, rel) => hmac(key, "name\0" + rel).toString("hex").slice(0, 32);
const objPath = (L, key, rel) => { const n = objName(key, rel); return path.join(L.vault, "o", n.slice(0, 2), n.slice(2) + ".bin"); };

function sealObj(key, rel, buf) {
    const iv = hmac(key, "iv\0" + rel + "\0" + sha(buf)).subarray(0, 12);
    const c = crypto.createCipheriv("aes-256-gcm", key, iv);
    c.setAAD(Buffer.from(rel));
    const ct = Buffer.concat([c.update(buf), c.final()]);
    return Buffer.concat([OBJ_MAGIC, iv, c.getAuthTag(), ct]);
}
function openObj(key, rel, blob) {
    if (!blob.subarray(0, 3).equals(OBJ_MAGIC)) throw new Error("not a vault object");
    const d = crypto.createDecipheriv("aes-256-gcm", key, blob.subarray(3, 15));
    d.setAAD(Buffer.from(rel));
    d.setAuthTag(blob.subarray(15, 31));
    return Buffer.concat([d.update(blob.subarray(31)), d.final()]);
}
function readIndex(L, key) {
    let blob;
    try { blob = fs.readFileSync(L.index); } catch (e) { return {}; }
    if (!blob.subarray(0, 3).equals(IDX_MAGIC)) throw new Error("vault/index.bin is not a vault index");
    const d = crypto.createDecipheriv("aes-256-gcm", key, blob.subarray(3, 15));
    d.setAAD(IDX_MAGIC);
    d.setAuthTag(blob.subarray(15, 31));
    let plain;
    try { plain = Buffer.concat([d.update(blob.subarray(31)), d.final()]); } catch (e) { throw new Error("vault/index.bin does not open with this key (wrong private/vault.key or VAULT_KEY?)"); }
    const j = JSON.parse(plain.toString("utf8"));
    if (j.v !== 1 || typeof j.files !== "object") throw new Error("vault/index.bin: unknown version");
    return j.files;
}
function writeIndex(L, key, files) {
    const sorted = {};
    Object.keys(files).sort().forEach((k) => { sorted[k] = files[k]; });
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv("aes-256-gcm", key, iv);
    c.setAAD(IDX_MAGIC);
    const ct = Buffer.concat([c.update(Buffer.from(JSON.stringify({ v: 1, files: sorted }))), c.final()]);
    fs.mkdirSync(L.vault, { recursive: true });
    fs.writeFileSync(L.index, Buffer.concat([IDX_MAGIC, iv, c.getAuthTag(), ct]));
}

function readState(L, key) {
    try {
        const s = JSON.parse(fs.readFileSync(L.state, "utf8"));
        // A state from another key says nothing about this vault
        if (s && s.kf === sha(key).slice(0, 16) && s.files) return s;
    } catch (e) { /* none yet */ }
    return { kf: sha(key).slice(0, 16), files: {} };
}
function writeState(L, st) {
    fs.mkdirSync(path.dirname(L.state), { recursive: true });
    const sorted = {};
    Object.keys(st.files).sort().forEach((k) => { sorted[k] = st.files[k]; });
    fs.writeFileSync(L.state, JSON.stringify({ kf: st.kf, files: sorted }) + "\n");
}

// Local vaulted files: rel -> { h, m, s }. The hash is reused from the state while size and mtime match.
function scanLocal(L, st) {
    const out = {};
    const walk = (dir, rel) => {
        let ents;
        try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
        for (const e of ents) {
            const r = rel ? rel + "/" + e.name : e.name, f = path.join(dir, e.name);
            if (e.isDirectory()) { if (rel || !PUBLIC.includes(e.name)) walk(f, r); }
            else if (e.isFile() && vaulted(r)) {
                const s = fs.statSync(f), was = st.files[r];
                out[r] = was && was.s === s.size && was.m === s.mtimeMs ? { h: was.h, m: was.m, s: was.s } : { h: sha(fs.readFileSync(f)), m: s.mtimeMs, s: s.size };
            }
        }
    };
    walk(L.locked, "");
    return out;
}

function pruneEmpty(dir, stop) {
    while (dir.startsWith(stop) && dir !== stop) {
        try { if (fs.readdirSync(dir).length) return; fs.rmdirSync(dir); } catch (e) { return; }
        dir = path.dirname(dir);
    }
}

// The three-way sync. mode: "sync" | "pack" | "unpack" | "status"
function run(L, key, mode, opt) {
    opt = opt || {};
    const log = opt.quiet ? () => {} : (m) => console.log(m);
    const st = readState(L, key);
    const idx = readIndex(L, key);
    const loc = scanLocal(L, st);
    const all = new Set([...Object.keys(idx), ...Object.keys(loc), ...Object.keys(st.files)]);
    const plan = { pack: [], unpack: [], delVault: [], delLocal: [], conflicts: [] };
    for (const r of [...all].sort()) {
        const v = idx[r] || null, l = loc[r] ? loc[r].h : null, b = st.files[r] ? st.files[r].h : null;
        if (v === l) continue;
        if (l === b) { if (v) plan.unpack.push(r); else plan.delLocal.push(r); }
        else if (v === b) { if (l) plan.pack.push(r); else plan.delVault.push(r); }
        else if (opt.prefer === "local") { if (l) plan.pack.push(r); else plan.delVault.push(r); }
        else if (opt.prefer === "vault") { if (v) plan.unpack.push(r); else plan.delLocal.push(r); }
        else plan.conflicts.push(r);
    }
    const doPack = mode === "sync" || mode === "pack", doUnpack = mode === "sync" || mode === "unpack";
    if (mode === "status") {
        log(`vault: ${Object.keys(idx).length} files. To pack: ${plan.pack.length + plan.delVault.length}. To unpack: ${plan.unpack.length + plan.delLocal.length}. Conflicts: ${plan.conflicts.length}.`);
        plan.conflicts.forEach((r) => log("  conflict: src/locked/" + r));
        return plan;
    }
    if (plan.conflicts.length) {
        console.error(`vault: ${plan.conflicts.length} file(s) changed both here and in the vault since the last sync. Nothing was done for them:`);
        plan.conflicts.slice(0, 20).forEach((r) => console.error("  src/locked/" + r));
        console.error("Keep one side with: node scripts/vault.cjs sync --prefer local   (or --prefer vault)");
    }
    const newIdx = Object.assign({}, idx);
    let packed = 0, unpacked = 0;
    if (doUnpack) {
        for (const r of plan.unpack) {
            const blob = fs.readFileSync(objPath(L, key, r));
            const buf = openObj(key, r, blob);
            if (sha(buf) !== idx[r]) throw new Error("vault object for src/locked/" + r + " does not match the index");
            const f = path.join(L.locked, ...r.split("/"));
            fs.mkdirSync(path.dirname(f), { recursive: true });
            fs.writeFileSync(f, buf);
            const s = fs.statSync(f);
            st.files[r] = { h: idx[r], m: s.mtimeMs, s: s.size };
            unpacked++;
        }
        for (const r of plan.delLocal) {
            const f = path.join(L.locked, ...r.split("/"));
            try { fs.unlinkSync(f); } catch (e) { /* already gone */ }
            pruneEmpty(path.dirname(f), L.locked);
            delete st.files[r];
            unpacked++;
        }
    }
    if (doPack) {
        for (const r of plan.pack) {
            const f = path.join(L.locked, ...r.split("/")), buf = fs.readFileSync(f), h = sha(buf);
            const o = objPath(L, key, r);
            fs.mkdirSync(path.dirname(o), { recursive: true });
            fs.writeFileSync(o, sealObj(key, r, buf));
            newIdx[r] = h;
            const s = fs.statSync(f);
            st.files[r] = { h, m: s.mtimeMs, s: s.size };
            packed++;
        }
        for (const r of plan.delVault) {
            const o = objPath(L, key, r);
            try { fs.unlinkSync(o); } catch (e) { /* already gone */ }
            pruneEmpty(path.dirname(o), path.join(L.vault, "o"));
            delete newIdx[r];
            delete st.files[r];
            packed++;
        }
        if (packed) writeIndex(L, key, newIdx);
    }
    // Files already equal on both sides become the base too (first run, or a pull that matched)
    for (const r of Object.keys(loc)) if (newIdx[r] === loc[r].h && !st.files[r]) st.files[r] = loc[r];
    for (const r of Object.keys(loc)) if (newIdx[r] === loc[r].h) st.files[r] = loc[r];
    writeState(L, st);
    if (packed || unpacked || !opt.quiet) log(`vault: ${Object.keys(newIdx).length} files. Packed ${packed}, unpacked ${unpacked}${plan.conflicts.length ? ", " + plan.conflicts.length + " conflict(s)" : ""}.`);
    return plan;
}

function lint(root) {
    let tracked;
    try { tracked = execFileSync("git", ["ls-files", "-z", "src/locked"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean); } catch (e) { tracked = []; }
    const bad = tracked.map((f) => f.slice("src/locked/".length)).filter(vaulted);
    if (bad.length) {
        console.error(`vault: git tracks ${bad.length} file(s) whose folder name would be public. They belong in the vault:`);
        bad.slice(0, 10).forEach((r) => console.error("  src/locked/" + r));
        console.error("Fix: git rm -r --cached <those folders>, then node scripts/vault.cjs sync (see CLAUDE.md, Password-protected pages).");
        return 1;
    }
    console.log("vault: no course or book folder name is tracked by git.");
    return 0;
}

// ── Guard: nothing private becomes public ─────────────────────────────────────────────────────────
// The names the vault hides, from the encrypted index: every book folder, and every chapter folder with
// at least three words ("012-how-to-do-a-thing" -> "how-to-do-a-thing", and the numbered form). Shorter
// chapter names ("introduction", "word-break") are ordinary words and would only raise false alarms. The
// three public question lists named in code (CLAUDE.md, The vault) and their chapters, which are the
// public problem and question names of those lists, are allowed.
const ALLOWED_NAMES = ["neetcode-250", "101-interview-questions", "amazon-leadership-principles"];
function hiddenNames(L, key) {
    const out = new Set();
    for (const rel of Object.keys(readIndex(L, key))) {
        const seg = rel.split("/").slice(0, -1);
        if (!seg.length || ALLOWED_NAMES.includes(seg[0])) continue;
        out.add(seg[0]);
        for (const c of seg.slice(1)) {
            const words = c.replace(/^(\d+-)+/, "");
            if (words.split("-").length >= 3 && words.length >= 12) { out.add(words); out.add(c); }
        }
    }
    return [...out];
}

// Private terms: the owner's personal details (email, phone, address, other names) that must never be
// public. Kept in vault/terms.bin, encrypted with the vault key, so the guard knows them and the public
// repository does not. Add with: node scripts/vault.cjs terms-add   (one per line on stdin, never echoed)
const TERMS_MAGIC = Buffer.from("VT1");
function termsPath(L) { return path.join(L.vault, "terms.bin"); }
function readTerms(L, key) {
    let blob;
    try { blob = fs.readFileSync(termsPath(L)); } catch (e) { return []; }
    if (!blob.subarray(0, 3).equals(TERMS_MAGIC)) throw new Error("vault/terms.bin is not a terms file");
    const d = crypto.createDecipheriv("aes-256-gcm", key, blob.subarray(3, 15));
    d.setAAD(TERMS_MAGIC);
    d.setAuthTag(blob.subarray(15, 31));
    return JSON.parse(Buffer.concat([d.update(blob.subarray(31)), d.final()]).toString("utf8"));
}
function writeTerms(L, key, terms) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv("aes-256-gcm", key, iv);
    c.setAAD(TERMS_MAGIC);
    const ct = Buffer.concat([c.update(Buffer.from(JSON.stringify([...new Set(terms)].sort()))), c.final()]);
    fs.mkdirSync(L.vault, { recursive: true });
    fs.writeFileSync(termsPath(L), Buffer.concat([TERMS_MAGIC, iv, c.getAuthTag(), ct]));
}

const noreply = (email) => /@users\.noreply\.github\.com$|^noreply@anthropic\.com$/i.test(String(email).trim());
const isBot = (email) => /github-actions\[bot\]|^noreply@github\.com$/.test(String(email).trim());
// API tokens and private keys. A private key inside a HackTheBox write-up (src/posts/*-htb-*/) belongs to
// the lab machine and is part of the write-up.
const TOKENS = /ntn_[A-Za-z0-9]{20,}|secret_[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk-ant-[A-Za-z0-9_-]{20,}|sk-(proj-)?[A-Za-z0-9]{32,}|gsk_[A-Za-z0-9]{40,}|AIza[0-9A-Za-z_-]{35}|xox[abpr]-[A-Za-z0-9-]{10,}/;
const PRIVKEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;
// Files that must never be tracked. The last group is the private guides (moved out of git on 2026-12-18,
// see CLAUDE.md "Lessons learned"): they describe the owner and the locked pages, so they stay on the owner's computer.
const FORBIDDEN = /(^|\/)private\/|(^|\/)\.env($|\.)|\.password\.txt$|(^|\/)old-passwords\/|(^|\/)vault\.key$|vault-state\.json$|\.bundle$|(^|\/)id_(rsa|ed25519|ecdsa)$|\.pem$|^(CLAUDE\.local|WRITING-GUIDE|QUESTION-BANK|ANSWER-GUIDE|SPEAKING-LAB)\.md$/i;

// guard: what a commit would publish (the git index) holds nothing private. Checks:
//   1. no forbidden file (private/, .env, password files, the vault key, bundles, ssh keys)
//   2. no API token anywhere, no private key outside a HackTheBox write-up (text files outside vault/)
//   3. no hidden book or chapter name and no private term (needs the key), also in the commit message
//      (--msg <file>) and the last commit (--head)
//   4. author (--author: the commit being made; --head: the last commit) is a no-reply address
// It prints file paths only, never the matched text, because CI logs are public.
function guard(root, L, key, opt) {
    const problems = [];
    const git = (a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 29 });
    const tracked = git(["ls-files", "--cached", "-z"]).split("\0").filter(Boolean);
    tracked.filter((f) => FORBIDDEN.test(f)).slice(0, 20).forEach((f) => problems.push(f + "  must never be in git"));
    // Text files git would publish (the index), outside vault/ and the vendored libraries
    const textFiles = tracked.filter((f) => !/^vault\/|^src\/vendor\/|^src\/locked\//.test(f) && !/\.(png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|pdf|mp3|mp4|webm|ogg|wav|wasm|bin|zip|gz)$/i.test(f));
    const blobs = new Map();
    const read = (f) => { if (!blobs.has(f)) { try { blobs.set(f, execFileSync("git", ["show", ":" + f], { cwd: root, maxBuffer: 1 << 28 }).toString("utf8")); } catch (e) { blobs.set(f, ""); } } return blobs.get(f); };
    for (const f of textFiles) {
        const s = read(f);
        if (TOKENS.test(s)) problems.push(f + "  holds something that looks like an API token");
        if (PRIVKEY.test(s) && !/^src\/posts\/[^/]*-htb-[^/]*\//.test(f)) problems.push(f + "  holds a private key");
    }
    const secret = key ? hiddenNames(L, key).map((n) => [n.toLowerCase(), "the name of a locked book or chapter"]).concat(readTerms(L, key).filter((t) => t.length >= 4).map((t) => [t.toLowerCase(), "a private term (vault/terms.bin)"])) : [];
    const hit = (text) => { const t = text.toLowerCase(); const m = secret.find(([n]) => t.includes(n)); return m ? m[1] : ""; };
    if (secret.length) {
        // src/vendor/ is served on the live site too (code copied from the owner's other repos), so names and
        // terms are checked there as well; only tokens and keys skip it, because minified libraries trip those.
        const isText = (f) => !/\.(png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|pdf|mp3|mp4|webm|ogg|wav|wasm|bin|zip|gz)$/i.test(f);
        for (const f of tracked.filter((x) => !/^vault\/|^src\/locked\//.test(x))) {
            const why = hit(f) || (textFiles.includes(f) || (/^src\/vendor\//.test(f) && isText(f)) ? hit(read(f)) : "");
            if (why) problems.push(f + "  holds " + why);
        }
        if (opt.msg) { const why = hit(fs.readFileSync(opt.msg, "utf8").replace(/^#.*$/gm, "")); if (why) problems.push("the commit message holds " + why); }
    }
    if (opt.author) {
        let who = "";
        try { who = git(["var", "GIT_AUTHOR_IDENT"]); } catch (e) { /* no ident */ }
        const email = (who.match(/<([^>]*)>/) || [])[1] || "";
        if (!noreply(email) && !isBot(email)) problems.push("the commit author is not a GitHub no-reply address. Run: git config user.email 23475900+haranloga@users.noreply.github.com");
    }
    if (opt.head) {
        const out = git(["log", "-1", "--format=%ae%n%ce%n%an%n%cn%n%B"]).split("\n");
        const [ae, ce, an, cn] = out;
        if (!noreply(ae) && !isBot(ae)) problems.push("the last commit's author is not a no-reply address");
        if (!noreply(ce) && !isBot(ce)) problems.push("the last commit's committer is not a no-reply address");
        if (secret.length) { const why = hit([an, cn].concat(out.slice(4)).join("\n")); if (why) problems.push("the last commit holds " + why); }
    }
    if (problems.length) {
        console.error("guard: refusing, this would make something private public:");
        problems.slice(0, 40).forEach((p) => console.error("  " + p));
        console.error("Fix it, never bypass it (CLAUDE.md, Security rules). Write \"a book\" or \"a chapter\" instead of a name.");
        return 1;
    }
    if (!opt.quiet) console.log(`guard: ${tracked.length} tracked files clean (forbidden files, tokens, keys${secret.length ? ", " + secret.length + " hidden names and terms" : ", no key so names and terms not checked"})${opt.msg ? ", message clean" : ""}${opt.author || opt.head ? ", author is no-reply" : ""}.`);
    return 0;
}

// guard-push: every commit a push would send (stdin of the pre-push hook: "<local ref> <local sha> <remote
// ref> <remote sha>" per line). Each commit: author and committer are no-reply (or the Actions bot), the
// message, every added line (tokens, private keys outside a HackTheBox write-up, and with the key hidden
// names and private terms) and every added file (forbidden paths, a vaulted folder of src/locked/). A push is
// public the moment it lands, so this is the last check that can stop it. File paths and commit ids only.
function guardPush(root, L, key, input) {
    const git = (a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30 });
    const ZERO = /^0+$/;
    const commits = new Set();
    for (const line of input.split(/\r?\n/).filter(Boolean)) {
        const [lref, lsha, rref, rsha] = line.split(" ");
        if (!lsha || ZERO.test(lsha)) continue; // deleting a branch sends nothing
        const range = rsha && !ZERO.test(rsha) ? [lsha, "^" + rsha] : [lsha, "--not", "--remotes"];
        git(["rev-list", ...range]).split("\n").filter(Boolean).forEach((c) => commits.add(c));
        if (/^refs\/heads\/main$/.test(rref) && rsha && !ZERO.test(rsha)) {
            try { git(["merge-base", "--is-ancestor", rsha, lsha]); } catch (e) { console.error("guard: this push rewrites main (force push). Refused: CLAUDE.md Security rules, rule 7."); return 1; }
        }
    }
    const secret = key ? hiddenNames(L, key).map((n) => n.toLowerCase()).concat(readTerms(L, key).filter((t) => t.length >= 4).map((t) => t.toLowerCase())) : [];
    const has = (t) => { t = t.toLowerCase(); return secret.some((n) => t.includes(n)); };
    const problems = [];
    for (const c of commits) {
        const id = c.slice(0, 8);
        const [ae, ce, ...msg] = git(["log", "-1", "--format=%ae%n%ce%n%an%n%cn%n%B", c]).split("\n");
        if (!noreply(ae) && !isBot(ae)) problems.push(id + "  author is not a no-reply address");
        if (!noreply(ce) && !isBot(ce)) problems.push(id + "  committer is not a no-reply address");
        if (has(msg.join("\n"))) problems.push(id + "  message or name holds a hidden name or private term");
        const files = git(["diff-tree", "--no-commit-id", "-r", "--root", "--diff-filter=AMR", "--name-only", "-z", c]).split("\0").filter(Boolean);
        for (const f of files) {
            if (FORBIDDEN.test(f)) problems.push(id + "  " + f + "  must never be in git");
            if (f.startsWith("src/locked/") && vaulted(f.slice(11))) problems.push(id + "  " + f + "  is a vaulted folder (its name would be public)");
            if (/^vault\/|^src\/locked\//.test(f)) continue;
            if (has(f)) { problems.push(id + "  " + f + "  path holds a hidden name or private term"); continue; }
            let patch = "";
            try { patch = git(["show", "--no-color", "--format=", "-U0", c, "--", f]); } catch (e) { continue; }
            const added = patch.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");
            // src/vendor/ is public code too: names and terms are checked there, tokens and keys are not (minified libraries)
            if (/^src\/vendor\//.test(f)) { if (has(added)) problems.push(id + "  " + f + "  adds a hidden name or private term"); continue; }
            if (TOKENS.test(added)) problems.push(id + "  " + f + "  adds something that looks like an API token");
            if (PRIVKEY.test(added) && !/^src\/posts\/[^/]*-htb-[^/]*\//.test(f)) problems.push(id + "  " + f + "  adds a private key");
            if (has(added)) problems.push(id + "  " + f + "  adds a hidden name or private term");
        }
    }
    if (problems.length) {
        console.error("guard: push refused, it would make something private public:");
        problems.slice(0, 40).forEach((p) => console.error("  " + p));
        console.error("Fix the commits (git commit --amend, or git rebase), never bypass (CLAUDE.md, Security rules).");
        return 1;
    }
    console.log(`guard: ${commits.size} outgoing commit(s) clean${secret.length ? "" : " (no key here: hidden names and private terms not checked)"}.`);
    return 0;
}

function selftest() {
    const os = require("os");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vault-test-"));
    const L = layout(tmp), key = crypto.randomBytes(32);
    const put = (rel, s) => { const f = path.join(L.locked, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
    const get = (rel) => { try { return fs.readFileSync(path.join(L.locked, ...rel.split("/")), "utf8"); } catch (e) { return null; } };
    const ok = (c, m) => { if (!c) { console.error("selftest FAILED: " + m); process.exit(1); } };
    const q = { quiet: true };
    try {
        put("index.html", "library"); put("questions/index.html", "qb"); put("my-secret-book/index.html", "book"); put("my-secret-book/01-ch/index.html", "ch1");
        run(L, key, "sync", q);
        const names = [];
        const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); names.push(path.relative(L.vault, f)); if (e.isDirectory()) walk(f); } };
        walk(L.vault);
        ok(Object.keys(readIndex(L, key)).length === 2, "only the two book files are vaulted");
        ok(!names.some((n) => /secret|book|ch/.test(n)), "no name shows in vault/");
        ok(!fs.readFileSync(objPath(L, key, "my-secret-book/index.html")).includes("book"), "content is encrypted");
        const before = fs.readFileSync(objPath(L, key, "my-secret-book/index.html"));
        run(L, key, "sync", q);
        ok(before.equals(fs.readFileSync(objPath(L, key, "my-secret-book/index.html"))), "unchanged file packs to the same bytes");
        // A fresh clone: no local books, no state -> unpack
        const L2 = layout(fs.mkdtempSync(path.join(os.tmpdir(), "vault-test-")));
        fs.cpSync(L.vault, L2.vault, { recursive: true });
        run(L2, key, "unpack", q);
        ok(fs.readFileSync(path.join(L2.locked, "my-secret-book", "01-ch", "index.html"), "utf8") === "ch1", "a clone unpacks");
        // Edit in clone 2, pack; pull into 1 (copy vault), sync -> 1 takes it
        fs.writeFileSync(path.join(L2.locked, "my-secret-book", "01-ch", "index.html"), "ch1 v2");
        run(L2, key, "sync", q);
        fs.rmSync(L.vault, { recursive: true }); fs.cpSync(L2.vault, L.vault, { recursive: true });
        run(L, key, "sync", q);
        ok(get("my-secret-book/01-ch/index.html") === "ch1 v2", "a pulled change is unpacked");
        // Delete here -> leaves the vault
        fs.rmSync(path.join(L.locked, "my-secret-book", "01-ch"), { recursive: true });
        run(L, key, "sync", q);
        ok(!readIndex(L, key)["my-secret-book/01-ch/index.html"], "a deleted file leaves the vault");
        ok(!fs.existsSync(objPath(L, key, "my-secret-book/01-ch/index.html")), "its object is removed");
        // Conflict: both sides change the same file
        const L3 = layout(fs.mkdtempSync(path.join(os.tmpdir(), "vault-test-")));
        fs.cpSync(L.vault, L3.vault, { recursive: true });
        run(L3, key, "unpack", q);
        put("my-secret-book/index.html", "here 2");
        fs.writeFileSync(path.join(L3.locked, "my-secret-book", "index.html"), "there 2");
        run(L3, key, "sync", q);
        fs.rmSync(L.vault, { recursive: true }); fs.cpSync(L3.vault, L.vault, { recursive: true });
        const err = console.error; console.error = () => {};
        const plan = run(L, key, "sync", q);
        console.error = err;
        ok(plan.conflicts.length === 1 && get("my-secret-book/index.html") === "here 2", "a conflict is reported and changes nothing");
        run(L, key, "sync", { quiet: true, prefer: "vault" });
        ok(get("my-secret-book/index.html") === "there 2", "--prefer vault settles it");
        // Tamper: a moved or edited object fails
        const o = objPath(L, key, "my-secret-book/index.html"), blob = fs.readFileSync(o);
        let threw = false;
        try { openObj(key, "other-book/index.html", blob); } catch (e) { threw = true; }
        ok(threw, "an object opened under another path fails");
        blob[blob.length - 1] ^= 1; threw = false;
        try { openObj(key, "my-secret-book/index.html", blob); } catch (e) { threw = true; }
        ok(threw, "an edited object fails");
        threw = false;
        try { readIndex(L, crypto.randomBytes(32)); } catch (e) { threw = true; }
        ok(threw, "a wrong key fails");
        ok(vaulted("neetcode-250/x/index.html") && !vaulted("questions/index.html") && !vaulted("index.html") && !vaulted("speaking/m/x.bin"), "the public list");
        [L2, L3].forEach((x) => fs.rmSync(x.root, { recursive: true, force: true }));
        console.log("vault selftest: all checks passed.");
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

if (require.main === module) {
    const args = process.argv.slice(2);
    const cmd = args.find((a) => !a.startsWith("--")) || "sync";
    const flag = (f) => args.includes(f);
    const pi = args.indexOf("--prefer"), prefer = pi >= 0 ? args[pi + 1] : "";
    const root = path.resolve(__dirname, "..");
    const L = layout(root);
    try {
        if (cmd === "selftest") selftest();
        else if (cmd === "lint") process.exit(lint(root));
        else if (cmd === "guard") {
            const key = loadKey(L);
            const mi = args.indexOf("--msg");
            const o = { msg: mi >= 0 ? args[mi + 1] : "", author: flag("--author"), head: flag("--head"), quiet: flag("--quiet") };
            if (!key) {
                if (flag("--require")) { console.error("vault guard: no key, so the hidden names can't be checked."); process.exit(1); }
            }
            process.exit(guard(root, L, key, o));
        } else if (cmd === "terms-add") {
            const key = loadKey(L);
            if (!key) { console.error("No vault key here."); process.exit(1); }
            const add = fs.readFileSync(0, "utf8").split(/\r?\n/).map((t) => t.trim()).filter((t) => t.length >= 4);
            const before = readTerms(L, key);
            writeTerms(L, key, before.concat(add));
            console.log("terms: " + readTerms(L, key).length + " private term(s) in vault/terms.bin (" + (readTerms(L, key).length - before.length) + " new). Commit vault/terms.bin.");
        } else if (cmd === "guard-push") {
            process.exit(guardPush(root, L, loadKey(L), fs.readFileSync(0, "utf8")));
        } else if (cmd === "terms-count") {
            const key = loadKey(L);
            console.log(key ? readTerms(L, key).length + " private term(s)" : "No vault key here.");
        }
        else if (cmd === "has-key") process.exit(loadKey(L, { quietBad: true }) ? 0 : 1);
        else if (cmd === "keygen") {
            if (fs.existsSync(L.keyFile)) { console.error("private/vault.key already exists. Not overwritten."); process.exit(1); }
            fs.mkdirSync(path.dirname(L.keyFile), { recursive: true });
            fs.writeFileSync(L.keyFile, crypto.randomBytes(32).toString("base64") + "\n", { mode: 0o600 });
            console.log("Made private/vault.key. Never commit or print it; set it as the VAULT_KEY repository secret.");
        } else if (["sync", "pack", "unpack", "status"].includes(cmd)) {
            const key = loadKey(L);
            if (!key) {
                if (flag("--require")) { console.error("vault: no key (private/vault.key or VAULT_KEY). The course and book pages can't be opened."); process.exit(1); }
                if (!flag("--quiet")) console.log("vault: no key here, so the course and book folders stay as they are.");
                process.exit(0);
            }
            if (flag("--require") && !fs.existsSync(L.index)) { console.error("vault: vault/index.bin is missing."); process.exit(1); }
            const plan = run(L, key, cmd, { quiet: flag("--quiet"), prefer: prefer === "local" || prefer === "vault" ? prefer : "" });
            if (cmd !== "status" && plan.conflicts.length) process.exit(1);
        } else { console.error("Unknown command. See the top of scripts/vault.cjs."); process.exit(2); }
    } catch (e) { console.error("vault: " + e.message); process.exit(1); }
}

module.exports = { PUBLIC, vaulted };
