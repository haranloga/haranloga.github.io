#!/usr/bin/env node
// Keeps this public repository to the blog, and private things out of it.
//
//   node scripts/guard.cjs            what is staged (or tracked): allowed files only, no tokens, no private mail,
//                                     and commits made with a GitHub no-reply address
//   node scripts/guard.cjs --head     the last commit instead of the staged files (GitHub Actions)
//   node scripts/guard.cjs push       every outgoing commit, read from git's pre-push input; also refuses a push
//                                     that rewrites main
//   node scripts/guard.cjs text       GUARD_TEXT_* environment variables (branch name, pull request text)
//   node scripts/guard.cjs selftest
//
// The list of allowed folders is short on purpose: anything new has to be added here by hand, so a folder that belongs
// somewhere else can't slip in with "git add -A".

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const git = (args, input) => execFileSync("git", args, { cwd: root, encoding: "utf8", input, maxBuffer: 512 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"] });

const ROOT_FILES = [".gitattributes", ".gitignore", ".prettierignore", "CLAUDE.md", "LICENSE", "README.md", "dev.sh", "lighthouserc.json"];
const FOLDERS = [".githooks/", ".github/workflows/", "scripts/", "tools/blargh/"];
const SRC_FILES = ["404.html", "site.js", "extras.css", "index.html", "meta.json", "pdf-viewer.js", "robots.txt", "site.css"];
const SRC_FOLDERS = ["_css", "_icons", "_partials", "about", "fonts", "img", "pdfjs", "posts", "projects", "start", "tags", "tldr"];
const FORBIDDEN = /(^|\/)private\/|(^|\/)\.env($|\.)|\.password\.txt$|(^|\/)old-passwords\/|\.key$|\.bundle$|(^|\/)id_(rsa|ed25519|ecdsa)$|\.(pem|p12|pfx|jks|ppk|kdbx|har|log)$|(^|\/)\.(npmrc|netrc|git-credentials)$|(^|\/)(node_modules|%USERPROFILE%)\/|\.local\.md$/i;
const TOKENS = /ntn_[A-Za-z0-9]{20,}|secret_[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk-ant-[A-Za-z0-9_-]{20,}|sk-(proj-)?[A-Za-z0-9]{32,}|gsk_[A-Za-z0-9]{40,}|AIza[0-9A-Za-z_-]{35}|xox[abpr]-[A-Za-z0-9-]{10,}|npm_[A-Za-z0-9]{36}|glpat-[A-Za-z0-9_-]{20,}|[sr]k_live_[A-Za-z0-9]{16,}|GOCSPX-[A-Za-z0-9_-]{20,}|ya29\.[A-Za-z0-9_-]{30,}|\bhf_[A-Za-z0-9]{34}\b/;
const PRIVKEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const MAIL = /[a-z0-9._%+-]+@(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|mac|aol|gmx|proton|protonmail|pm)\.(com|me|net|org|de|co\.uk|fr)\b/i;
// A user folder of a computer (a lab machine's folder in a post is part of the write-up)
const HOMEDIR = /\b[a-z]:(\\{1,2}|\/)users(\\{1,2}|\/)(?!public\b|administrator\b|<|\$|%|user(name)?\b|you\b|name\b)[a-z0-9._-]+/i;
const ENCRYPTED = /data-locked-payload/; // a password-protected page: none belongs on the blog
const LAB = /^src\/posts\/[^/]*-htb-[^/]*\//; // a lab machine's key or token printed in its write-up is part of the write-up
const TEXT = /\.(html|md|js|cjs|mjs|json|css|txt|yml|yaml|sh|svg|xml|py)$|(^|\/)\.[a-z]+$|^\.githooks\/|LICENSE$/i;

const okMail = (m) => /@users\.noreply\.github\.com$|^noreply@(github|anthropic)\.com$/i.test(String(m).trim());
function allowed(f) {
    if (FORBIDDEN.test(f)) return false;
    if (!f.includes("/")) return ROOT_FILES.includes(f);
    if (!f.startsWith("src/")) return FOLDERS.some((d) => f.startsWith(d));
    const rest = f.slice(4);
    return rest.includes("/") ? SRC_FOLDERS.includes(rest.split("/")[0]) : SRC_FILES.includes(rest);
}
function reads(f, s) {
    const out = [];
    if (!LAB.test(f) && TOKENS.test(s)) out.push("holds something that looks like an API token");
    if (!LAB.test(f) && PRIVKEY.test(s)) out.push("holds a private key");
    if (!LAB.test(f) && MAIL.test(s)) out.push("holds a personal mail address");
    if (!f.startsWith("src/posts/") && HOMEDIR.test(s)) out.push("holds a user folder of a computer");
    if (ENCRYPTED.test(s) && f !== "scripts/guard.cjs") out.push("is a password-protected page");
    return out;
}

// A PDF (the posts keep theirs as .bin) can name its author and hold a folder of the computer it was made on. Only its
// details are read here, not the text on its pages: read that yourself before you add one
function pdf(b) {
    if (b.subarray(0, 5).toString("latin1") !== "%PDF-") return [];
    const s = b.toString("latin1"), out = [];
    if (/\/Author\s*(\((?!\))|<(?!\s*>)[0-9a-f\s]+>)/i.test(s) || /<dc:creator>[\s\S]{0,200}?<rdf:li[^>]*>\s*[^<\s]/i.test(s)) out.push("is a PDF that names its author: clear that field");
    if (HOMEDIR.test(s)) out.push("is a PDF that holds a user folder of a computer");
    return out;
}

// Files of a tree (a commit, or the index): names first, then the text of the ones that hold text
function check(files, at) {
    const raw = (f) => execFileSync("git", ["show", at + ":" + f], { cwd: root, maxBuffer: 512 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"] }), read = (f) => raw(f).toString("utf8");
    const problems = [];
    for (const f of files) {
        if (!allowed(f)) { problems.push(f + "  is not on the list of files this repository may hold (scripts/guard.cjs)"); continue; }
        if (/\.(bin|pdf)$/i.test(f)) { for (const p of pdf(raw(f))) problems.push(f + "  " + p); continue; }
        if (!TEXT.test(f) || f.startsWith("src/pdfjs/")) continue;
        for (const p of reads(f, read(f))) problems.push(f + "  " + p);
    }
    return problems;
}
const list = (s) => s.split("\0").filter(Boolean);
function report(problems, what) {
    if (!problems.length) { if (!process.argv.includes("--quiet")) console.log("Guard: " + what + " is clean."); return 0; }
    console.error(`Guard: refused (${problems.length}):\n`);
    problems.slice(0, 40).forEach((p) => console.error("  " + p));
    console.error("\nFix the cause. Never bypass this check (CLAUDE.md, Security rules).");
    return 1;
}

function staged() {
    const files = list(git(["ls-files", "-z"]));
    const problems = check(files, "");
    const mail = (git(["var", "GIT_AUTHOR_IDENT"]).match(/<([^>]*)>/) || [])[1] || "";
    if (!okMail(mail)) problems.push("the commit author is not a GitHub no-reply address (git config user.email <id>+<name>@users.noreply.github.com)");
    return report(problems, "what would be published");
}
function commit(sha, label) {
    const problems = check(list(git(["ls-tree", "-r", "-z", "--name-only", sha])), sha);
    return problems.concat(who(sha)).map((p) => (label ? label + "  " : "") + p);
}
function who(sha) {
    const [ae, ce, ...msg] = git(["log", "-1", "--format=%ae%n%ce%n%B", sha]).split("\n"), out = [];
    if (!okMail(ae)) out.push("the author is not a no-reply address");
    if (!okMail(ce)) out.push("the committer is not a no-reply address");
    if (TOKENS.test(msg.join("\n")) || MAIL.test(msg.join("\n"))) out.push("the message holds a token or a personal mail address");
    return out;
}
function push() {
    const zero = /^0+$/, problems = [];
    for (const line of fs.readFileSync(0, "utf8").split("\n").filter(Boolean)) {
        const [, lsha, rref, rsha] = line.split(" ");
        if (zero.test(lsha)) continue; // a branch being deleted
        if (TOKENS.test(rref) || MAIL.test(rref)) problems.push("the branch name holds a token or a personal mail address");
        if (rref === "refs/heads/main" && !zero.test(rsha)) {
            try { git(["merge-base", "--is-ancestor", rsha, lsha]); } catch (e) { problems.push("this push rewrites main"); continue; }
        }
        const range = zero.test(rsha) ? [lsha, "--not", "--remotes=origin"] : [rsha + ".." + lsha];
        for (const c of git(["rev-list", ...range]).split("\n").filter(Boolean)) {
            const files = list(git(["diff-tree", "--root", "-r", "-m", "-z", "--no-commit-id", "--name-only", "--diff-filter=d", c]));
            problems.push(...check([...new Set(files)], c).concat(who(c)).map((p) => c.slice(0, 8) + "  " + p));
        }
    }
    return report(problems, "this push");
}
function text() {
    const problems = [];
    for (const [k, v] of Object.entries(process.env)) if (/^GUARD_TEXT_/.test(k) && (TOKENS.test(v) || PRIVKEY.test(v) || MAIL.test(v))) problems.push(k.slice(11).toLowerCase() + " holds a token, a key or a personal mail address");
    return report(problems, "the text");
}
function selftest() {
    const at = "@", bad = [];
    const ok = (v, what) => { if (!v) bad.push(what); };
    ok(["src/posts/a/index.md", "src/index.html", "README.md", ".github/workflows/deploy.yml", "scripts/guard.cjs", "tools/blargh/package.json"].every(allowed), "blog files are allowed");
    ok(!["src/other/index.html", "src/other.js", "notes.md", "data/x.bin", "tests/a.js", "src/posts/a/.env", "private/a", "CLAUDE.local.md", "tools/other/a.js", ".github/other/x"].some(allowed), "anything else is not");
    ok(reads("src/about/index.md", "x someone" + at + "gmail.com").length === 1 && !reads("src/about/index.md", "1+a" + at + "users.noreply.github.com").length, "personal mail");
    ok(reads("scripts/a.cjs", "gh" + "p_" + "a".repeat(36)).length === 1 && !reads("src/posts/2026-01-01-htb-x/index.md", "gh" + "p_" + "a".repeat(36)).length, "tokens, but not in a lab write-up");
    ok(reads("src/posts/a/index.html", "<script data-locked" + "-payload>").length === 1, "a password-protected page");
    ok(reads("src/about/index.md", "C:" + "\\Users\\someone").length === 1 && !reads("src/posts/a/index.md", "C:" + "\\Users\\svc_lab").length && !reads("README.md", "C:" + "\\Users\\Public").length, "a user folder");
    ok(pdf(Buffer.from("%PDF-1.7 /Author (Someone)")).length === 1 && pdf(Buffer.from("%PDF-1.7 /Author null /Author ()")).length === 0 && !pdf(Buffer.from("/Author (Someone)")).length, "a PDF's author");
    ok(okMail("1+a" + at + "users.noreply.github.com") && !okMail("a" + at + "example.com"), "no-reply addresses");
    if (bad.length) { console.error("Guard selftest failed: " + bad.join("; ")); return 1; }
    console.log("Guard selftest passed.");
    return 0;
}

module.exports = { TOKENS, allowed };
if (require.main === module) {
    const cmd = process.argv[2] || "";
    let code;
    if (cmd === "selftest") code = selftest();
    else if (cmd === "push") code = push();
    else if (cmd === "text") code = text();
    else if (process.argv.includes("--head")) code = report(commit("HEAD"), "the last commit");
    else code = staged();
    process.exit(code);
}
