#!/usr/bin/env node
// Rotate the password of a group of locked pages (for example every 30 days).
//
//   node scripts/rotate-password.cjs                 (private/courses.password.txt)
//   node scripts/rotate-password.cjs --password-file private/other.password.txt
//   node scripts/rotate-password.cjs --status        (when is the next rotation due?)
//   node scripts/rotate-password.cjs --dry-run       (check everything, write nothing)
//
// What it does, all on this computer:
// 1. Reads the current password from the file and finds every locked page it
//    opens (library, cheat sheet, notebooks, book homes and chapters).
// 2. Makes a new random 140-bit password and a new salt, and re-encrypts each of
//    those pages with it. The page contents are not rebuilt: the same plaintext
//    goes back in, so nothing else changes. Pages under other passwords are
//    left alone.
// 3. Saves the old password to private/old-passwords/ and the new one in its
//    place. Neither is ever printed.
//
// Then: copy the new password into your password manager, share it with your
// readers, rebuild, test, commit src/locked/ and vault/ and push. Devices that were kept
// unlocked are asked for the new password on their next visit; their
// highlights carry over once they unlock.
//
// Old versions of the pages stay in git history and still open with the OLD
// password: rotating protects everything published from now on.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const lockedDir = path.join(root, "src", "locked");
const ROUNDS = 1000000;
const DAYS = 30;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"; // same as protect.cjs
const LOG = path.join(root, "private", "rotation.json");

const die = (msg) => { console.error(msg); process.exit(1); };
const args = process.argv.slice(2);
const flag = (n) => args.includes("--" + n);
const i = args.indexOf("--password-file");
const pwFile = path.resolve(root, i >= 0 && args[i + 1] ? args[i + 1] : "private/courses.password.txt");
const rel = path.relative(root, pwFile).replace(/\\/g, "/");
if (!rel.startsWith("private/")) die("The password file must be in private/ (git-ignored), not " + rel);

const readLog = () => { try { return JSON.parse(fs.readFileSync(LOG, "utf8")); } catch (e) { return {}; } };
const day = (t) => new Date(t).toISOString().slice(0, 10);

if (flag("status")) {
    const last = readLog()[rel];
    if (!last) { console.log(`${rel}: never rotated with this script. Run it to start the ${DAYS}-day cycle.`); process.exit(0); }
    const due = Date.parse(last) + DAYS * 864e5;
    const left = Math.ceil((due - Date.now()) / 864e5);
    console.log(`${rel}: last rotated ${day(last)}, next due ${day(due)} (${left > 0 ? left + " day(s) left" : "due now"}).`);
    process.exit(left > 0 ? 0 : 2);
}

if (!fs.existsSync(pwFile)) die("Password file not found: " + rel);
// A <file>.new left behind means an earlier rotation stopped halfway: some
// pages may already use the new password. Never rotate on top of that.
const pending = pwFile + ".new";
if (fs.existsSync(pending)) die(`${rel}.new exists: an earlier rotation stopped halfway.\nTo undo it: git checkout -- src/locked   (puts back the pages under the current password)\nthen delete ${rel}.new and run this again. Nothing was changed now.`);
const oldPw = fs.readFileSync(pwFile, "utf8").normalize("NFC").trim(); // same rules as the browser
if (!oldPw) die(rel + " is empty.");

const deriveKey = (pw, salt) => crypto.pbkdf2Sync(Buffer.from(pw, "utf8"), salt, ROUNDS, 32, "sha256");
const PAYLOAD_RE = /(<script type="application\/json" data-locked-payload>)([^<]*)(<\/script>)/;
function decrypt(p, key) {
    const ct = Buffer.from(p.ct, "base64");
    const dc = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(p.iv, "base64"));
    dc.setAuthTag(ct.subarray(ct.length - 16));
    return Buffer.concat([dc.update(ct.subarray(0, ct.length - 16)), dc.final()]);
}
function encrypt(plain, key, salt) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
    const p = { v: 1, i: ROUNDS, s: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64") };
    if (!decrypt(p, key).equals(plain)) die("Self-test failed. Nothing was written.");
    return p;
}

// Every locked page, at any depth (book chapters live one level down)
function pages(dir, out = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) pages(f, out);
        else if (e.name === "index.html") out.push(f);
    }
    return out;
}
const found = [];
const keys = new Map(); // salt -> old key, or null when the password does not open it
for (const file of pages(lockedDir)) {
    const html = fs.readFileSync(file, "utf8");
    const m = html.match(PAYLOAD_RE);
    if (!m) continue;
    let p;
    try { p = JSON.parse(m[2]); } catch (e) { continue; }
    if (!p || p.i !== ROUNDS || !p.s || !p.iv || !p.ct) continue;
    if (!keys.has(p.s)) {
        const k = deriveKey(oldPw, Buffer.from(p.s, "base64"));
        let ok = true;
        try { decrypt(p, k); } catch (e) { ok = false; }
        keys.set(p.s, ok ? k : null);
    }
    const k = keys.get(p.s);
    if (!k) continue; // another password
    found.push({ file, html, plain: decrypt(p, k) });
}
if (!found.length) die(`No locked page opens with the password in ${rel}. Nothing to rotate.`);

const newPw = (() => {
    let s = "";
    for (let n = 0; n < 24; n++) s += ALPHABET[crypto.randomInt(ALPHABET.length)];
    return s.match(/.{6}/g).join("-"); // about 140 bits
})();
const salt = crypto.randomBytes(16); // one salt: the whole group still opens with one unlock
const key = deriveKey(newPw, salt);
const updated = found.map((f) => ({ file: f.file, html: f.html.replace(PAYLOAD_RE, (_, a, _b, c) => a + JSON.stringify(encrypt(f.plain, key, salt)) + c) }));

// The search index (src/locked/search-index.bin, gzipped JSON) names the library payload it belongs to ("lib", that
// payload's iv). Re-encrypt it with the new key and point it at the new library, so search keeps working at once.
const SEARCH = path.join(lockedDir, "search-index.bin");
let search = null;
const libFile = path.join(lockedDir, "index.html");
const libNew = updated.find((u) => u.file === libFile);
if (fs.existsSync(SEARCH)) {
    try {
        const p = JSON.parse(fs.readFileSync(SEARCH, "utf8"));
        const k = keys.get(p.s);
        if (k && p.z === "gzip" && libNew) {
            const j = JSON.parse(zlib.gunzipSync(decrypt(p, k)).toString("utf8"));
            j.lib = JSON.parse(libNew.html.match(PAYLOAD_RE)[2]).iv;
            search = JSON.stringify(Object.assign(encrypt(zlib.gzipSync(Buffer.from(JSON.stringify(j), "utf8"), { level: 9 }), key, salt), { z: "gzip" }));
        }
    } catch (e) { search = null; }
    if (!search) console.log("Note: search-index.bin could not be carried over, so it is removed. Browsers build their own until protect.cjs --library runs again.");
}

// Locked media (src/locked/**/*.bin other than the search index, e.g. the Speaking Lab's pictures and sounds from
// scripts/speaking-lab.cjs): [salt 16][iv 12][ciphertext + tag]. Each one that opens with the old password is locked
// again with the new key, or the pages would open and their pictures and sounds would not.
const binFiles = (dir, out = []) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) binFiles(f, out); else if (e.name.endsWith(".bin") && f !== SEARCH) out.push(f); } return out; };
const media = [];
for (const f of binFiles(lockedDir)) {
    const b = fs.readFileSync(f);
    if (b.length < 44) continue;
    const s64 = b.subarray(0, 16).toString("base64");
    if (!keys.has(s64)) continue; // not a salt of these pages: another password, left as it is
    const k = keys.get(s64);
    if (!k) continue;
    try {
        const d = crypto.createDecipheriv("aes-256-gcm", k, b.subarray(16, 28));
        d.setAuthTag(b.subarray(b.length - 16));
        const plain = Buffer.concat([d.update(b.subarray(28, b.length - 16)), d.final()]);
        const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv);
        media.push({ file: f, bytes: Buffer.concat([salt, iv, c.update(plain), c.final(), c.getAuthTag()]) });
    } catch (e) { /* does not open with the old password: left as it is */ }
}
if (media.length) console.log(`${media.length} locked media file(s) will be locked again too.`);

const list = updated.map((u) => "  /" + path.relative(path.join(root, "src"), path.dirname(u.file)).replace(/\\/g, "/") + "/").join("\n");
console.log(`${found.length} page(s) open with ${rel}:\n${list}`);
if (flag("dry-run")) { console.log("--dry-run: nothing written."); process.exit(0); }

// Order matters, so no password is ever lost if this stops halfway:
// 1. the old password to old-passwords/, 2. the NEW password to <file>.new,
// 3. the pages, 4. <file>.new renamed over <file>.
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const backup = path.join(root, "private", "old-passwords", path.basename(pwFile, ".txt") + "." + stamp + ".txt");
fs.mkdirSync(path.dirname(backup), { recursive: true });
fs.writeFileSync(backup, oldPw + "\n", { mode: 0o600 });
fs.writeFileSync(pending, newPw + "\n", { mode: 0o600 });
for (const u of updated) fs.writeFileSync(u.file, u.html);
for (const m of media) fs.writeFileSync(m.file, m.bytes);
if (search) fs.writeFileSync(SEARCH, search);
else if (fs.existsSync(SEARCH)) fs.unlinkSync(SEARCH); // encrypted under the old password: never leave it behind
fs.renameSync(pending, pwFile);
const log = readLog();
log[rel] = new Date().toISOString();
fs.writeFileSync(LOG, JSON.stringify(log, null, 2) + "\n");

console.log(`\nRotated. The new password is in ${rel} (not printed); the old one is in ${path.relative(root, backup).replace(/\\/g, "/")}.`);
console.log(`Next rotation due ${day(Date.now() + DAYS * 864e5)}.`);
console.log("Next: copy the new password into your password manager and share it, rebuild, test, then commit src/locked/ and vault/ (the pre-commit hook packs the vault) and push.");
console.log("Old versions in git history still open with the old password; everything published from now on needs the new one.");
