#!/usr/bin/env node
// Password-protect a page. The page is encrypted here, on your computer, and
// the visitor's browser decrypts it after they type the password. Only the
// encrypted text is ever committed or deployed.
//
//   node scripts/protect.cjs private/notes.md --slug client-notes --title "Private notes" --generate
//
//   --slug           folder and URL: /locked/<slug>/   (required, lowercase-with-hyphens)
//   --title          shown on the unlock page. It is PUBLIC, so keep it generic
//   --hint           optional line under the password box (also public)
//
// Password, one of (strongest first):
//   --generate       make a random 140-bit password and save it to
//                    private/<slug>.password.txt (git-ignored). Copy it into a
//                    password manager, then delete the file.
//   --password-file  read it from a file (keep that file outside git)
//   (nothing)        type it twice, hidden, in the terminal
//   PROTECT_PASSWORD environment variable (ends up in shell history: avoid)
//
// Typed passwords must be strong: 16+ characters and about 80+ bits of
// entropy, with no names, "password", "qwerty", "123456" and so on.
//
// Keep the plain source OUTSIDE git (private/ is git-ignored). Input is
// Markdown (.md) or HTML (.html). Images must be inline (data: URIs): a file
// in media/ would be public, unencrypted.
//
// Crypto: PBKDF2-HMAC-SHA256 (1,000,000 rounds, random 16-byte salt) derives
// an AES-256-GCM key (random 12-byte IV). A wrong password fails the GCM
// check. The result is decrypted once here before it is written, so a broken
// page is never produced.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const ROUNDS = 1000000;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"; // no 0 O 1 l I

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
const input = args[0] && !args[0].startsWith("--") ? args[0] : "";
const slug = opt("slug");
const title = opt("title") || "Protected page";
const hint = opt("hint");
const pwFile = opt("password-file");

if (!input || !slug) die('Usage: node scripts/protect.cjs <file.md|file.html> --slug my-page --title "Private notes" [--generate | --password-file f] [--hint "..."]');
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 60) die("--slug must be lowercase letters, digits and hyphens (max 60), e.g. client-notes");
if (!fs.existsSync(input) || !fs.statSync(input).isFile()) die("File not found: " + input);

// The plain source must never be somewhere that gets published or committed
const absIn = path.resolve(input);
const rel = path.relative(root, absIn).replace(/\\/g, "/");
if (!rel.startsWith("..") && (rel.startsWith("src/") || rel.startsWith("html/"))) die(`${rel} is inside the site, so it would be published unencrypted. Move it to private/.`);
try {
    execSync(`git ls-files --error-unmatch "${absIn}"`, { cwd: root, stdio: "ignore" });
    die(`${rel} is tracked by git, so the plain text is already on GitHub (or will be). Move it to private/ and remove it from git.`);
} catch (e) { /* not tracked: good */ }

// HTML-escape, plus % so blargh never sees an EJS tag in the title or hint
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/%/g, "&#37;");

function render(file) {
    const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
    if (!text.trim()) die("The input file is empty.");
    if (/\.html?$/i.test(file)) return text;
    let marked;
    try {
        const bin = execSync(process.platform === "win32" ? "where blargh" : "which blargh", { encoding: "utf8" }).split(/\r?\n/)[0].trim();
        const base = path.join(path.dirname(bin), "node_modules", "@mariozechner", "blargh");
        marked = require(require.resolve("marked", { paths: [base] }));
    } catch (e) {
        die("Could not load marked from blargh's install. Use an .html input instead.");
    }
    const parse = marked.parse || (marked.marked && marked.marked.parse);
    return parse.call(marked.marked || marked, text);
}

// Images or media that are not inline would load from somewhere else: either
// a public file next to the page, or an outside server that sees the visit
function checkMedia(html) {
    const srcs = [...html.matchAll(/\s(?:src|poster|srcset)\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => m[1]);
    const local = srcs.filter((s) => !/^(data:|https?:)/i.test(s));
    if (local.length) die("These are not inline, so they would be public or broken: " + local.slice(0, 3).join(", ") + "\nEmbed images as data: URIs.");
    const remote = srcs.filter((s) => /^https?:/i.test(s));
    if (remote.length) console.warn("Note: loads from outside servers after unlocking (they see each visit): " + remote.slice(0, 3).join(", "));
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
    if (flag("generate")) {
        const pw = generate();
        const dir = path.join(root, "private");
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, slug + ".password.txt");
        fs.writeFileSync(file, pw + "\n", { mode: 0o600 });
        console.log(`New password saved to private/${slug}.password.txt (git-ignored).`);
        console.log("Copy it into your password manager, then delete that file.");
        return pw;
    }
    if (pwFile) {
        if (!fs.existsSync(pwFile)) die("Password file not found: " + pwFile);
        return fs.readFileSync(pwFile, "utf8").replace(/^\uFEFF/, "").replace(/\r?\n$/, "");
    }
    if (process.env.PROTECT_PASSWORD) return process.env.PROTECT_PASSWORD;
    if (!process.stdin.isTTY) die("No terminal to ask for a password. Use --generate or --password-file, or run this in PowerShell or Windows Terminal.");
    const a = await prompt("Password: ");
    const b = await prompt("Again:    ");
    if (a !== b) die("Passwords do not match.");
    return a;
}

(async () => {
    // Check git-ignore before anything is written to private/
    try { execSync("git check-ignore -q private/x", { cwd: root, stdio: "ignore" }); }
    catch (e) { die("private/ is not git-ignored. Add 'private/' to .gitignore first."); }

    const html = render(input);
    checkMedia(html);

    let password = (await getPassword()).normalize("NFC");
    if (!flag("generate")) {
        const problems = strength(password);
        if (problems.length) die("Password too weak. It needs: " + problems.join("; ") + ".\nTip: use --generate for a random one.");
    }

    const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
    const key = crypto.pbkdf2Sync(Buffer.from(password, "utf8"), salt, ROUNDS, 32, "sha256");
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([cipher.update(html, "utf8"), cipher.final(), cipher.getAuthTag()]); // WebCrypto expects the tag at the end

    // Self-test: decrypt what we are about to publish
    const check = crypto.createDecipheriv("aes-256-gcm", crypto.pbkdf2Sync(Buffer.from(password, "utf8"), salt, ROUNDS, 32, "sha256"), iv);
    check.setAuthTag(ct.subarray(ct.length - 16));
    const back = Buffer.concat([check.update(ct.subarray(0, ct.length - 16)), check.final()]).toString("utf8");
    if (back !== html) die("Self-test failed: the encrypted page does not decrypt back to the original. Nothing was written.");
    password = null;

    const payload = JSON.stringify({ v: 1, i: ROUNDS, s: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64") });
    const dir = path.join(root, "src", "locked", slug);
    const existed = fs.existsSync(dir);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ title: title + " - Araharan Loganayagam", description: "A password-protected page." }, null, 4) + "\n");
    const page = `<% meta("../../meta.json") %><% meta() %><% url = url + "/locked/${slug}/"; %>
<%= render("../../_partials/header.html", { title, description, url, noindex: true }) %>

<article class="locked" data-locked>
<header class="page-header">
<p class="eyebrow">Protected</p>
<h1 class="page-title">${esc(title)}</h1>
</header>
<form class="locked__form" data-locked-form autocomplete="off">
<label for="locked-pw">Password</label>
<div class="locked__row"><input id="locked-pw" type="password" required autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn btn-primary" type="submit">Unlock</button></div>${hint ? `\n<p class="locked__hint">${esc(hint)}</p>` : ""}
<p class="locked__error" data-locked-error role="alert" hidden></p>
</form>
<noscript><p>This page needs JavaScript to unlock.</p></noscript>
<div class="prose locked__content" data-locked-content tabindex="-1" hidden></div>
<p class="locked__lock" data-locked-lock hidden><button class="btn btn-ghost" type="button">Lock again</button></p>
<script type="application/json" data-locked-payload>${payload}</script>
</article>

<%= render("../../_partials/footer.html") %>
`;
    fs.writeFileSync(path.join(dir, "index.html"), page);
    console.log(`${existed ? "Replaced" : "Done"}: src/locked/${slug}/  ->  /locked/${slug}/`);
    if (existed) console.log("Old versions stay in git history and still open with the old password.");
    console.log("Rebuild, test it, then commit src/locked/ (private/ stays out of git).");
})();
