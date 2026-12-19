#!/usr/bin/env node
// Checks a notebook (one .md file) or a book (a folder with book.md and one .md file per chapter) against the
// notes standard before it is locked with protect.cjs. It checks what a script can check: front matter, one title,
// heading levels, the mind map's links, code fences and their comments, diagrams and playgrounds that would not draw,
// pictures, tables, long paragraphs, revise questions, dashes and leftover template text. It prints line numbers and
// short excerpts to the terminal only; nothing is written.
//
//   node scripts/check-notes.cjs <file.md | book folder> [...]   exit 1 on any FAIL
//   node scripts/check-notes.cjs --template <...>                 template text (placeholders) is allowed
//
// FAIL: the page would break or read wrong; fix it. WARN: below the standard; fix it, or say why it stays.
"use strict";

const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const TEMPLATE = args.includes("--template");
const inputs = args.filter((a) => !a.startsWith("--"));
if (!inputs.length) {
    console.log("Usage: node scripts/check-notes.cjs <notebook.md | book folder> [...] [--template]");
    process.exit(2);
}

const COMMAND_LANGS = new Set(["bash", "sh", "shell", "zsh", "powershell", "ps1", "pwsh", "cmd", "bat"]);
const SKIP_SENTENCE = new Set(["markmap", "diagram", "playground", "text", "terminal", "console", "output", "plaintext"]);
const PLACEHOLDERS = [/\bBook or course name\b/, /\bChapter title\b/, /\bSection one\b/, /\bSection two\b/, /\bOne or two sentences on what it covers\b/, /\bnotion-page-link\b/, /\bYYYY-MM-DD\b/, /\btag-one\b/];
const LEFTOVER = /\b(TODO|TBD|FIXME|lorem ipsum)\b/i;
const MIN_REVISE = 8; // revise questions per chapter or notebook
const LONG_PARA = 120; // words
const WIDE_TABLE = 5; // columns that still read on a phone
const PICTURE_WORDS = 600; // a section of prose this long wants a diagram, table or figure

let diagram = null;
try { diagram = require("./qb-diagram.cjs"); } catch (e) { diagram = null; }

// The heading id rule the locked pages use (src/study.js): lower case, runs of other characters become one hyphen
const slug = (t) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const plain = (t) => t.replace(/`([^`]*)`/g, "$1").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_~]/g, "").replace(/<[^>]+>/g, "");
const words = (t) => (plain(t).match(/[A-Za-z0-9][\w'.-]*/g) || []).length;
const clip = (t) => { t = String(t).replace(/\s+/g, " ").trim(); return t.length > 70 ? t.slice(0, 67) + "..." : t; };

function frontMatter(raw) {
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
    if (!m) return { meta: null, body: raw, offset: 0 };
    const meta = {};
    m[1].split(/\r?\n/).forEach((l) => { const kv = l.match(/^([A-Za-z_][\w-]*):\s*(.*)$/); if (kv) meta[kv[1]] = kv[2].trim(); });
    return { meta, body: raw.slice(m[0].length), offset: m[0].split(/\n/).length - 1 };
}

// kind: "notebook", "book" (book.md: front matter and an overview) or "chapter"
function checkFile(file, kind) {
    const out = [];
    const fail = (line, msg) => out.push({ lvl: "FAIL", line, msg });
    const warn = (line, msg) => out.push({ lvl: "WARN", line, msg });
    const raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
    const fm = frontMatter(raw), meta = fm.meta, offset = fm.offset;
    // HTML comments (notes to the writer, a mind map's fold marks) are blanked, keeping the line numbers
    const body = fm.body.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "));

    // Front matter
    if (kind === "notebook" || kind === "book") {
        if (!meta) fail(1, "no front matter (title, shelf, tags, status, summary, date between --- lines)");
        else {
            for (const k of ["title", "summary"]) if (!meta[k]) fail(1, `front matter has no ${k}`);
            for (const k of ["shelf", "status", "date"]) if (!meta[k]) warn(1, `front matter has no ${k}`);
            if (meta.date && !TEMPLATE && !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) warn(1, `date "${meta.date}" is not YYYY-MM-DD`);
            if (meta.status && !/^(in-progress|done|planned|paused)$/.test(meta.status)) warn(1, `status "${meta.status}" is not one of in-progress, done, planned, paused`);
            if (meta.summary && meta.summary.length > 220) warn(1, "summary is over 220 characters: the library card cuts it");
        }
    } else if (!meta || !meta.summary) warn(1, "no summary in the front matter: the chapter list shows an empty line under the title");

    // Walk the lines, keeping code fences apart
    const lines = body.split(/\r?\n/);
    const L = (i) => i + 1 + offset;
    const headings = [], fences = [], paras = [], tables = [];
    let inFence = null, para = null, table = null, inDetails = 0;
    for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        const f = l.match(/^(\s*)(`{3,}|~{3,})\s*([^\s`]*)/);
        if (inFence) {
            if (f && f[2][0] === inFence.mark[0] && f[2].length >= inFence.mark.length && !f[3]) { inFence.end = i; fences.push(inFence); inFence = null; }
            else inFence.lines.push(l);
            continue;
        }
        if (f) {
            if (para) { paras.push(para); para = null; }
            if (table) { tables.push(table); table = null; }
            // the last prose line before the fence (blank lines between are fine)
            let k = i - 1; while (k >= 0 && !lines[k].trim()) k--;
            inFence = { start: i, mark: f[2], lang: f[3].toLowerCase(), lines: [], before: k >= 0 ? lines[k] : "" };
            continue;
        }
        if (/<details\b/i.test(l)) inDetails++;
        if (/<\/details>/i.test(l)) inDetails = Math.max(0, inDetails - 1);
        const h = l.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
        if (h) {
            if (para) { paras.push(para); para = null; }
            if (table) { tables.push(table); table = null; }
            headings.push({ i, level: h[1].length, text: h[2] });
            continue;
        }
        if (/^\s*\|.*\|\s*$/.test(l)) {
            if (para) { paras.push(para); para = null; }
            if (!table) table = { i, rows: [] };
            table.rows.push(l);
            continue;
        }
        if (table) { tables.push(table); table = null; }
        if (!l.trim() || /^\s*([-*+]|\d+[.)])\s/.test(l) || /^\s*</.test(l) || /^\s*>/.test(l)) {
            if (para) { paras.push(para); para = null; }
            continue;
        }
        if (!para) para = { i, text: "" };
        para.text += " " + l;
    }
    if (inFence) fail(L(inFence.start), "a code fence is never closed: everything after it shows as code");
    if (para) paras.push(para);
    if (table) tables.push(table);

    // One title, then headings that step down one level at a time
    const h1 = headings.filter((h) => h.level === 1);
    if (h1.length === 0) fail(1, "no # title");
    if (h1.length > 1) fail(L(h1[1].i), "more than one # title: use ## for sections");
    let prev = 0;
    for (const h of headings) {
        if (prev && h.level > prev + 1) warn(L(h.i), `heading jumps from level ${prev} to ${h.level}: "${clip(h.text)}"`);
        prev = h.level;
    }
    headings.forEach((h, n) => {
        const next = headings[n + 1];
        if (!next || next.level > h.level) return;
        const between = lines.slice(h.i + 1, next.i).join("\n").trim();
        if (!between) warn(L(h.i), `section "${clip(h.text)}" is empty`);
    });
    const ids = new Set(headings.map((h) => slug(plain(h.text))));

    // Code fences
    let pictures = 0;
    for (const c of fences) {
        const at = L(c.start);
        if (!c.lang) { fail(at, "a code fence has no language (```bash, ```python, ```text ...): it would show without colours"); continue; }
        if (c.lang === "markmap") {
            for (const ln of c.lines) for (const m of ln.matchAll(/\]\(#([^)\s]+)\)/g)) if (!ids.has(m[1])) fail(at, `the mind map links to #${m[1]}, but no heading has that id`);
            continue;
        }
        if (c.lang === "diagram") {
            pictures++;
            if (!diagram) { warn(at, "qb-diagram.cjs could not be loaded: the diagram was not checked"); continue; }
            try {
                const d = diagram.render(c.lines.join("\n"), "the diagram at line " + at);
                if (!d.title) warn(at, "the diagram has no title line: the caption under it says only Diagram");
                if (d.overlaps) warn(at, `the diagram has ${d.overlaps} label(s) touching a line or another label: move nodes or shorten labels (node scripts/qb-preview.cjs)`);
            } catch (e) { fail(at, String(e.message).replace(/^the diagram at line \d+, /, "diagram ")); }
            if (!c.before.trim() || /^#/.test(c.before)) warn(at, "no sentence above the diagram saying what it shows");
            continue;
        }
        if (c.lang === "playground") {
            pictures++;
            try { JSON.parse(c.lines.join("\n")); } catch (e) { fail(at, "the playground block is not valid JSON: " + e.message); }
            continue;
        }
        if (COMMAND_LANGS.has(c.lang)) {
            const cmds = c.lines.filter((x) => x.trim() && !/^\s*#/.test(x) && !/^\s*(REM|::)\s/i.test(x));
            const notes = c.lines.filter((x) => /^\s*#|\s#\s|^\s*(REM|::)\s/i.test(x));
            if (cmds.length && !notes.length) warn(at, `a ${c.lang} block has no # comment: the cheat sheet and the command cards need one per command`);
            continue;
        }
        if (SKIP_SENTENCE.has(c.lang)) continue;
        if (!c.before.trim() || /^#/.test(c.before)) warn(at, `no sentence above the ${c.lang} block saying what it does (it becomes the answer of its code card)`);
    }

    // Prose
    paras.forEach((p) => {
        const n = words(p.text);
        if (n > LONG_PARA) warn(L(p.i), `a paragraph of ${n} words: split it, or turn a run of steps into a list`);
    });
    tables.forEach((t) => {
        const at = L(t.i);
        if (t.rows.length < 2 || !/^\s*\|(\s*:?-{3,}:?\s*\|)+\s*$/.test(t.rows[1])) { fail(at, "a table without a header row (| a | b | then | --- | --- |): it shows as plain text"); return; }
        const cols = t.rows[0].split("|").length - 2;
        if (cols > WIDE_TABLE) warn(at, `a table of ${cols} columns scrolls sideways on a phone: keep it to ${WIDE_TABLE} or split it`);
        pictures++;
    });
    lines.forEach((l, i) => {
        // pictures: ![alt](src) and <img>
        for (const m of l.matchAll(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)/g)) {
            pictures++;
            if (!m[1].trim()) fail(L(i), "a picture has no alt text: ![what it shows](file)");
            if (/^https?:/i.test(m[2])) fail(L(i), "a picture from another site: locked pages block it; save it next to the notes so it is embedded");
        }
        if (/<img\b/i.test(l)) {
            pictures++;
            if (!/\balt\s*=\s*["'][^"']+/i.test(l)) fail(L(i), "an <img> has no alt text");
        }
        if (/\u2014/.test(l)) fail(L(i), "an em-dash: use a comma, a colon or two sentences");
        if (!TEMPLATE) {
            if (LEFTOVER.test(l) && !/^\s*```/.test(l)) warn(L(i), `leftover note: "${clip(l)}"`);
            for (const p of PLACEHOLDERS) if (p.test(l)) fail(L(i), `template text left in: "${clip(l)}"`);
        }
    });
    // internal links to a heading on this page
    lines.forEach((l, i) => {
        for (const m of l.matchAll(/\]\(#([^)\s]+)\)/g)) if (!ids.has(m[1]) && !fences.some((c) => i >= c.start && i <= (c.end || c.start))) warn(L(i), `a link to #${m[1]}, but no heading has that id`);
    });

    // Revise questions (book.md has none: it is the overview)
    if (kind !== "book") {
        const rev = headings.find((h) => h.level === 2 && /^revise$/i.test(plain(h.text).trim()));
        const all = [...body.matchAll(/<details\b[^>]*>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi)];
        // a summary that is only a label (Hint, Solution, Show code...) makes no card (templates/flashcards.md)
        const qs = all.filter((q) => !/^(hint|hints|solution|show code|code|mind map|example|output|answer|more)$/i.test(plain(q[1]).trim()));
        if (!rev) warn(1, "no ## Revise section: these questions become the best flashcards");
        else if (qs.length < MIN_REVISE) warn(L(rev.i), `${qs.length} revise question(s), wanted ${MIN_REVISE} or more`);
        const opened = (body.match(/<details\b/gi) || []).length;
        if (opened > all.length) fail(1, `${opened - all.length} <details> without a <summary> question or a closing </details>`);
        qs.forEach((q) => {
            const s = plain(q[1]).trim(), a = plain(q[2]).trim();
            const line = L(body.slice(0, q.index).split(/\n/).length - 1);
            if (!a) fail(line, `revise question "${clip(s)}" has no answer`);
            if (/^(what is|what are|define|what does .{1,30} stand for)\b/i.test(s)) warn(line, `"${clip(s)}" only asks for a definition: ask about a new case, an edge case, a trade-off or what breaks`);
            if (/^(is|are|does|do|can|should|will|was|were|has|have)\b[^?]*\?$/i.test(s) && !/\bor\b/i.test(s)) warn(line, `"${clip(s)}" is a yes or no question: ask why, how or what happens instead`);
            if (words(a) > 60) warn(line, `the answer to "${clip(s)}" is ${words(a)} words: keep it under 60, or split it into two cards (templates/flashcards.md)`);
        });
        // a long chapter with no picture at all
        const prose = paras.reduce((n, p) => n + words(p.text), 0);
        if (prose > PICTURE_WORDS && !pictures) warn(1, `${prose} words and no diagram, table, picture or figure: add one where it helps most`);
        if (kind !== "book" && !fences.some((c) => c.lang === "markmap")) warn(1, "no mind map (```markmap) under the title: it is the chapter's map and to-do list");
    }
    return out;
}

function targets(p) {
    const st = fs.statSync(p);
    if (st.isFile()) return [{ file: p, kind: path.basename(p) === "book.md" ? "book" : "notebook" }];
    const book = path.join(p, "book.md");
    const list = [];
    const chapters = fs.readdirSync(p).filter((f) => f.endsWith(".md") && f !== "book.md" && !/^readme\.md$/i.test(f)).sort();
    if (!fs.existsSync(book)) list.push({ file: book, kind: "missing" });
    else list.push({ file: book, kind: "book" });
    const nums = new Map();
    chapters.forEach((f) => {
        const m = f.match(/^(\d+)-[a-z0-9-]+\.md$/);
        list.push({ file: path.join(p, f), kind: "chapter", name: m ? "" : f });
        if (m) { const n = Number(m[1]); nums.set(n, (nums.get(n) || []).concat(f)); }
    });
    for (const [n, fs2] of nums) if (fs2.length > 1) list.push({ file: path.join(p, fs2[1]), kind: "dup", n });
    if (!chapters.length) list.push({ file: p, kind: "empty" });
    return list;
}

let fails = 0, warns = 0;
for (const input of inputs) {
    if (!fs.existsSync(input)) { console.log(`FAIL  ${input}: not found`); fails++; continue; }
    for (const t of targets(input)) {
        let res;
        if (t.kind === "missing") res = [{ lvl: "FAIL", line: 0, msg: "the book has no book.md (front matter and a short overview)" }];
        else if (t.kind === "empty") res = [{ lvl: "FAIL", line: 0, msg: "the book has no chapter files" }];
        else if (t.kind === "dup") res = [{ lvl: "WARN", line: 0, msg: `two chapters share the number ${t.n}: chapters are ordered by file name` }];
        else {
            res = checkFile(t.file, t.kind);
            if (t.name) res.unshift({ lvl: "WARN", line: 0, msg: `"${t.name}" is not named NN-short-name.md: chapters are ordered by file name` });
        }
        if (t.kind === "dup") { console.log(`WARN  ${input}: ${res[0].msg}`); warns++; continue; }
        const f = res.filter((r) => r.lvl === "FAIL").length, w = res.length - f;
        fails += f; warns += w;
        console.log(`${f ? "FAIL" : w ? "warn" : "ok  "}  ${t.file}${res.length ? "" : "  (meets the standard)"}`);
        res.sort((a, b) => a.line - b.line).forEach((r) => console.log(`        ${r.lvl === "FAIL" ? "FAIL" : "warn"}  ${r.line ? "line " + r.line + ": " : ""}${r.msg}`));
    }
}
console.log(`\n${fails} failure(s), ${warns} warning(s).${fails ? " Fix every FAIL before locking." : warns ? " Fix each warning, or say why it stays." : ""}`);
process.exit(fails ? 1 : 0);
