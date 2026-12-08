#!/usr/bin/env node
// Password-protect a page. The page is encrypted here, in your terminal, and
// the browser decrypts it after the visitor types the password. Only the
// encrypted text is ever committed or deployed.
//
//   node scripts/protect.cjs private/notes.md --slug client-notes --title "Private notes"
//
//   --slug   folder and URL: /locked/<slug>/   (required, lowercase-with-hyphens)
//   --title  shown on the unlock page; it is PUBLIC, so keep it generic
//   --hint   optional line under the password box (also public)
//
// The password is asked for in the terminal (hidden), or taken from the
// PROTECT_PASSWORD environment variable. It is never written to any file.
//
// Keep the plain source OUTSIDE git (private/ is git-ignored). The input is
// Markdown (.md) or HTML (.html). Images must be inline (data: URIs), because
// a normal media file next to the page would be public.
//
// Crypto: PBKDF2-SHA256 (600,000 rounds) derives an AES-256-GCM key.
// A wrong password fails the GCM check, so the browser can tell.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const ROUNDS = 600000;

function arg(name) {
    const i = process.argv.indexOf("--" + name);
    return i > 0 ? process.argv[i + 1] : "";
}
const input = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "";
const slug = arg("slug");
const title = arg("title") || "Protected page";
const hint = arg("hint");

if (!input || !slug) {
    console.error('Usage: node scripts/protect.cjs <file.md|file.html> --slug my-page --title "Private notes" [--hint "..."]');
    process.exit(1);
}
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) { console.error("--slug must be lowercase letters, digits and hyphens, e.g. client-notes"); process.exit(1); }
if (!fs.existsSync(input)) { console.error("File not found: " + input); process.exit(1); }

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Markdown to HTML with the same marked that blargh uses
function render(file) {
    const text = fs.readFileSync(file, "utf8");
    if (/\.html?$/i.test(file)) return text;
    let marked;
    try {
        const bin = execSync(process.platform === "win32" ? "where blargh" : "which blargh", { encoding: "utf8" }).split(/\r?\n/)[0].trim();
        const base = path.join(path.dirname(bin), "node_modules", "@mariozechner", "blargh");
        marked = require(require.resolve("marked", { paths: [base] }));
    } catch (e) {
        console.error("Could not load marked from blargh's install. Use an .html input instead.");
        process.exit(1);
    }
    const parse = marked.parse || (marked.marked && marked.marked.parse);
    return parse.call(marked.marked || marked, text);
}

function askPassword() {
    if (process.env.PROTECT_PASSWORD) return Promise.resolve(process.env.PROTECT_PASSWORD);
    if (!process.stdin.isTTY) { console.error("No terminal to ask for a password. Set PROTECT_PASSWORD, or run this in a terminal."); process.exit(1); }
    return new Promise((resolve) => {
        const ask = (label) => new Promise((res) => {
            process.stdout.write(label);
            let pw = "";
            process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding("utf8");
            const on = (ch) => {
                if (ch === "\r" || ch === "\n") { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.removeListener("data", on); process.stdout.write("\n"); res(pw); }
                else if (ch === "\u0003") process.exit(1);
                else if (ch === "\u007f" || ch === "\b") pw = pw.slice(0, -1);
                else pw += ch;
            };
            process.stdin.on("data", on);
        });
        (async () => { const a = await ask("Password: "); const b = await ask("Again:    "); if (a !== b) { console.error("Passwords do not match."); process.exit(1); } resolve(a); })();
    });
}

(async () => {
    const password = await askPassword();
    if (password.length < 12) { console.error("Use at least 12 characters. The encrypted file is public, so a weak password can be guessed offline."); process.exit(1); }

    const html = render(input);
    const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
    const key = crypto.pbkdf2Sync(password, salt, ROUNDS, 32, "sha256");
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([cipher.update(html, "utf8"), cipher.final(), cipher.getAuthTag()]); // WebCrypto expects the tag at the end
    const payload = JSON.stringify({ v: 1, i: ROUNDS, s: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64") });

    const dir = path.join(root, "src", "locked", slug);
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
<div class="locked__row"><input id="locked-pw" type="password" required autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn btn-primary" type="submit">Unlock</button></div>${hint ? `\n<p class="locked__hint">${esc(hint)}</p>` : ""}
<p class="locked__error" data-locked-error role="alert" hidden></p>
</form>
<noscript><p>This page needs JavaScript to unlock.</p></noscript>
<div class="prose locked__content" data-locked-content hidden></div>
<p class="locked__lock" data-locked-lock hidden><button class="btn btn-ghost" type="button">Lock again</button></p>
<script type="application/json" data-locked-payload>${payload}</script>
</article>

<%= render("../../_partials/footer.html") %>
`;
    fs.writeFileSync(path.join(dir, "index.html"), page);
    console.log(`Done: src/locked/${slug}/  ->  /locked/${slug}/`);
    console.log("Rebuild, check it, then commit src/locked/ (the plain source in private/ stays out of git).");
})();
