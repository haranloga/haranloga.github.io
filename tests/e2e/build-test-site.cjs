#!/usr/bin/env node
// Builds a throwaway copy of the site with a TEST library, for the browser tests in tests/e2e/.
//
//   node tests/e2e/build-test-site.cjs [out folder]      (default: /tmp/site-test)
//
// The real locked pages need the owner's password, which no test has. So this copies the repository to a
// scratch folder, removes every real locked page there, and locks the fixtures in tests/e2e/fixtures with a
// test password that is written in tests/e2e/test-password.cjs (it protects nothing real): a notebook, a
// three-chapter book, the library, cheat sheet and search index that protect.cjs builds with them, and a
// small question bank with one full answer, and the Speaking Lab from a small copy of meganotes. Then it builds the site with blargh into <out>/html.
// Nothing here touches the repository itself.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");

const repo = path.resolve(__dirname, "..", "..");
const out = path.resolve(process.argv[2] || "/tmp/site-test");
const PASSWORD = require("./test-password.cjs");
const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: "inherit" });

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const d of ["src", "scripts", "templates", "question-bank"]) fs.cpSync(path.join(repo, d), path.join(out, d), { recursive: true });
fs.copyFileSync(path.join(repo, ".gitignore"), path.join(out, ".gitignore"));
// protect.cjs checks that private/ is git-ignored
sh("git init -q", out);

// Only test pages under /locked/
const locked = path.join(out, "src", "locked");
fs.rmSync(locked, { recursive: true, force: true });
fs.mkdirSync(locked, { recursive: true });
const priv = path.join(out, "private");
fs.mkdirSync(priv, { recursive: true });
const pwFile = path.join(priv, "test.password.txt");
fs.writeFileSync(pwFile, PASSWORD + "\n");
fs.cpSync(path.join(__dirname, "fixtures"), path.join(priv, "fixtures"), { recursive: true });

const protect = (src, slug, title) => sh(`node scripts/protect.cjs ${JSON.stringify(src)} --slug ${slug} --title ${JSON.stringify(title)} --password-file ${JSON.stringify(pwFile)}`, out);
protect("private/fixtures/notebook.md", "test-notebook", "Course review");
protect("private/fixtures/book", "test-book", "Course review");

// The question bank: the same page shell and encryption as scripts/question-bank.cjs, with a few questions
const lib = fs.readFileSync(path.join(locked, "index.html"), "utf8").match(/data-locked-payload>([^<]*)</);
const salt = Buffer.from(JSON.parse(lib[1]).s, "base64");
const key = crypto.pbkdf2Sync(Buffer.from(PASSWORD, "utf8"), salt, 1000000, 32, "sha256");
const { renderFile } = require(path.join(out, "scripts", "qb-answers.cjs"));
const answer = renderFile(path.join(priv, "fixtures", "0e2e000001.md"), out);
const q = (i, t, r, extra) => Object.assign({ i, t, r, k: "q", n: 3, co: ["Acme", "Globex", "Initech"], ro: ["Backend Engineer"], a: "2026-11", f: 3, d: "Medium", ai: 0, m: "2026-12", o: 1, p: 1, x: 0 }, extra || {});
const sections = {
    main: [
        q("0e2e000001", "Design a rate limiter for a public API.", "System Design", { o: 1, p: 1 }),
        q("0e2e000002", "Design a URL shortener that handles a billion links.", "System Design", { o: 2, p: 2 }),
        q("0e2e000003", "Two Sum", "Coding", { u: "https://leetcode.com/problems/two-sum/", d: "Easy" }),
        q("0e2e000004", "Tell me about a time you disagreed with your manager.", "Behavioral"),
    ],
    ai: [q("0e2e000005", "How would you evaluate a retrieval augmented generation system?", "AI / LLM", { ai: 1 })],
};
const ROUNDS = ["Coding", "CS Fundamentals", "System Design", "Behavioral", "AI / LLM", "Other"];
const data = { v: 1, built: "2026-12-15", month: "2026-12", source: "test", rounds: ROUNDS, aiRounds: ["AI / LLM"].concat(ROUNDS.filter((r) => r !== "AI / LLM")), sections, left: { main: {}, ai: {} }, next: { main: {}, ai: {} }, runs: [{ m: "2026-12", d: "2026-12-15", src: "test", a: { main: 4, ai: 1 } }], missing: {}, answers: { [answer.id]: answer } };
const unsafeJson = new RegExp("[<" + String.fromCharCode(0x2028, 0x2029) + "]", "g");
const jsonTag = (o) => JSON.stringify(o).replace(unsafeJson, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
const html = `<script type="application/json" data-qbank>${jsonTag(data)}</script>\n<p data-library-fallback>Loading the question bank...</p>`;
const iv = crypto.randomBytes(12);
const c = crypto.createCipheriv("aes-256-gcm", key, iv);
const ct = Buffer.concat([c.update(html, "utf8"), c.final(), c.getAuthTag()]);
const payload = JSON.stringify({ v: 1, i: 1000000, s: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64") });
const shell = fs.readFileSync(path.join(repo, "src", "locked", "questions", "index.html"), "utf8").replace(/data-locked-payload>[^<]*</, () => "data-locked-payload>" + payload + "<");
fs.mkdirSync(path.join(locked, "questions"), { recursive: true });
fs.writeFileSync(path.join(locked, "questions", "index.html"), shell);
fs.copyFileSync(path.join(repo, "src", "locked", "questions", "meta.json"), path.join(locked, "questions", "meta.json"));

// The Speaking Lab: scripts/speaking-lab.cjs on a small copy of meganotes (tests/e2e/fixtures/meganotes: one lesson, an
// English month with repeated cards and one picture), with the lab's two scripts as the repository has them
const mega = path.join(priv, "fixtures", "meganotes");
fs.mkdirSync(path.join(mega, "assets", "js"), { recursive: true });
for (const f of ["speaking-lab.js", "lang-lab.js"]) fs.copyFileSync(path.join(repo, "src", "vendor", "meganotes", f), path.join(mega, "assets", "js", f));
sh(`node scripts/speaking-lab.cjs build --from ${JSON.stringify(mega)} --password-file ${JSON.stringify(pwFile)} --test-key --out ${JSON.stringify(out)}`, out);

sh("blargh --in src --out html", out);
console.log("Test site ready: " + path.join(out, "html"));
