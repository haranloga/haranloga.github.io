#!/usr/bin/env node
// Refuse a commit that would publish a secret. Run by .githooks/pre-commit.
//
// Checks the STAGED changes (git diff --cached) for:
// - secrets files anywhere: .env, *.password.txt, old-passwords/, test keys
// - any current or old password from private/, or any KEY/TOKEN/SECRET value
//   from .env, appearing in an added line (compared, never printed)
// - things that look like API tokens or private keys
//
//   node scripts/check-secrets.cjs

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const fail = (msg) => { console.error("Refusing to commit: " + msg); process.exit(1); };

const names = git("diff", "--cached", "--name-only", "-z").split("\0").filter(Boolean);
const bad = names.find((n) => /(^|\/)\.env($|\.)|\.password\.txt$|(^|\/)old-passwords\/|__testkey|(^|\/)vault\.key$|vault-state\.json$|(^|\/)private\//i.test(n));
if (bad) fail("a secrets file is staged (" + bad + "). Unstage it: git restore --staged <file>");

// Values to look for: every password file in private/ (current and old) and
// KEY/TOKEN/SECRET values in .env. Short values are skipped (false alarms).
const secrets = new Set();
const addFile = (f) => { try { fs.readFileSync(f, "utf8").split(/\r?\n/).map((s) => s.trim()).filter((s) => s.length >= 12).forEach((s) => secrets.add(s)); } catch (e) { /* none */ } };
const walk = (d) => { try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/\.password\.txt$|^old-passwords$/.test(e.name) || /old-passwords/.test(d)) addFile(f); } } catch (e) { /* no private/ */ } };
walk(path.join(root, "private"));
addFile(path.join(root, "private", "vault.key")); // the vault key (scripts/vault.cjs)
try {
    for (const line of fs.readFileSync(path.join(root, ".env"), "utf8").split(/\r?\n/)) {
        const m = line.match(/^\s*(?:export\s+)?[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD)[A-Z0-9_]*\s*=\s*["']?([^"'\s#]+)/);
        if (m && m[1].length >= 12) secrets.add(m[1]);
    }
} catch (e) { /* no .env */ }

// Added lines only (what this commit would publish), and the same without HackTheBox write-ups
// (src/posts/*-htb-*/): a lab machine's private key printed there is part of the write-up, not ours
let file = "";
const addedLines = [];
for (const l of git("diff", "--cached", "-U0", "--no-color", "--no-ext-diff").split("\n")) {
    if (l.startsWith("+++ ")) { file = l.replace(/^\+\+\+ (b\/)?/, ""); continue; }
    if (l.startsWith("+")) addedLines.push([file, l]);
}
const added = addedLines.map((x) => x[1]).join("\n");
const addedNoLab = addedLines.filter((x) => !/^src\/posts\/[^/]*-htb-[^/]*\//.test(x[0])).map((x) => x[1]).join("\n");

for (const s of secrets) if (added.includes(s)) fail("a password or API key from private/ or .env appears in the staged changes. Remove it before committing.");

const TOKENS = /ntn_[A-Za-z0-9]{20,}|secret_[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{20,}|xox[abpr]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const KEYS = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;
if (TOKENS.test(added.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----/g, "")) || KEYS.test(addedNoLab)) fail("something that looks like an API token or private key is in the staged changes.");

console.log("Secrets check passed.");
