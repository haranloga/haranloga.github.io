// Full answers for the question bank (QUESTION-BANK.md, "Full answers"). One Markdown file per question,
// named <progress id>.md, with a short front matter and fixed section headings:
//
//   ---
//   id: 88926597d5
//   round: System Design
//   question: Design a system for detecting fraudulent transactions.
//   level: Senior            (optional: who the answer is pitched at)
//   time: 45 minutes         (optional: how long the round usually is)
//   updated: 2026-12-14
//   ---
//   ## How the interviewer asks it         (required: the question as it is said in the room)
//   ## Try it yourself                     (what to sketch before reading on; the page hides the answer until you tap Show)
//   ## How to approach it                  (the steps, in order)
//   ## The answer                          (required: the full answer; ```diagram blocks go where they help)
//   ## The spoken answer                   (what to say, out loud, in about two minutes)
//   ## Follow-up questions                 (### one heading per question, its answer under it)
//   ## Related questions                   (a plain list; ones in the bank are linked on the page)
//   ## Cross-cutting points that score extra
//   ## Mistakes to avoid saying
//   ## Key takeaways                       (a numbered list: the few things to remember)
//   ## Self-check                          (### question, then "- [x] right" and "- [ ] wrong" options, then "Why: ...")
//
// "> [!tip]", "> [!note]", "> [!warn]", "> [!key]" and "> [!say]" at the start of a quote make a coloured box.
// A ```diagram block (any section) becomes an inline SVG: scripts/qb-diagram.cjs describes the format.
"use strict";

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const diagram = require("./qb-diagram.cjs");

const KINDS = [
    ["ask", /^how the interviewer asks/i],
    ["approach", /^how to approach/i],
    ["answer", /^the answer/i],
    ["spoken", /^the spoken answer/i],
    ["follow", /^follow-?up/i],
    ["related", /^related/i],
    ["extra", /^cross-cutting|^points that score/i],
    ["mistakes", /^mistakes/i],
    ["try", /^try it yourself/i],
    ["takeaways", /^key takeaways/i],
    ["check", /^self-check|^check yourself/i],
];
const REQUIRED = ["ask", "answer"];

// marked and highlight.js from blargh's own install (as protect.cjs does), else from wherever node finds them
let MD = null;
function markdown(root) {
    if (MD) return MD;
    let Marked, markedHighlight, hljs;
    const from = (base) => (m) => require(require.resolve(m, base ? { paths: [base] } : undefined));
    // The locked install CI uses (tools/blargh/package-lock.json), then a global blargh
    const tries = [from(path.join(root, "tools", "blargh"))];
    try {
        const bin = execSync(process.platform === "win32" ? "where blargh" : "which blargh", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split(/\r?\n/)[0].trim();
        tries.push(from(path.join(path.dirname(bin), "node_modules", "@mariozechner", "blargh")));
        tries.push(from(path.join(path.dirname(bin), "..", "lib", "node_modules", "@mariozechner", "blargh")));
    } catch (e) { /* no blargh on the PATH */ }
    tries.push(from(""));
    for (const get of tries) {
        try { ({ Marked } = get("marked")); ({ markedHighlight } = get("marked-highlight")); hljs = get("highlight.js"); hljs = hljs.default || hljs; break; }
        catch (e) { Marked = null; }
    }
    if (!Marked) throw new Error("Could not load marked and highlight.js. Install blargh (npm install -g @mariozechner/blargh@0.0.28, the version deploy.yml pins).");
    try { require(path.join(root, "src", "_partials", "hljs-terminal.js")); } catch (e) { /* plain terminal blocks */ }
    const md = new Marked(markedHighlight({
        langPrefix: "hljs language-",
        highlight(code, lang) { return hljs.highlight(code, { language: hljs.getLanguage(lang) ? lang : "plaintext" }).value; },
    }));
    md.use({
        gfm: true,
        renderer: {
            blockquote(token) {
                const body = this.parser.parse(token.tokens);
                const m = /^<p>\[!(tip|note|warn|key|say)\][ \t]*(?:<br>)?\s*/i.exec(body);
                if (!m) return "<blockquote>" + body + "</blockquote>\n";
                const k = m[1].toLowerCase();
                const label = { tip: "Tip", note: "Note", warn: "Watch out", key: "Key idea", say: "Say it like this" }[k];
                return `<aside class="qa-call qa-call--${k}"><p class="qa-call__t">${label}</p><p>` + body.slice(m[0].length) + "</aside>\n";
            },
        },
    });
    MD = md;
    return md;
}

function frontMatter(text) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
    if (!m) return { meta: {}, body: text };
    const meta = {};
    m[1].split(/\r?\n/).forEach((l) => { const i = l.indexOf(":"); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^"(.*)"$/, "$1"); });
    return { meta, body: text.slice(m[0].length) };
}

// One answer file -> what the page needs: {id, q, r, u, lv, tm, sp, s: [{k, t, h}], rel}
function renderFile(file, root) {
    const name = path.basename(file);
    const text = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
    const { meta, body } = frontMatter(text);
    const fail = (msg) => { throw new Error(name + ": " + msg); };
    const id = String(meta.id || "");
    if (!/^[0-9a-f]{10}$/.test(id)) fail("front matter needs id: <the question's 10-character progress id>");
    if (name !== id + ".md") fail("the file must be named " + id + ".md");
    const md = markdown(root);

    // Diagrams are drawn first and put back after Markdown, so marked never touches the SVG
    const figs = [];
    let n = 0;
    const src = body.replace(/^```diagram[^\n]*\n([\s\S]*?)^```[ \t]*$/gm, (all, d) => {
        n++;
        figs.push(diagram.figure(d, name + ", diagram " + n));
        return `\n<div data-qd-slot="${figs.length - 1}"></div>\n`;
    });
    const putFigs = (html) => html.replace(/<div data-qd-slot="(\d+)"><\/div>/g, (a, i) => figs[+i]);

    // Split into the h2 sections
    const parts = [];
    let cur = null;
    src.split(/\r?\n/).forEach((line) => {
        const h = /^##\s+(.+?)\s*#*\s*$/.exec(line);
        if (h && !/^###/.test(line)) { cur = { t: h[1], lines: [] }; parts.push(cur); return; }
        if (cur) cur.lines.push(line);
        else if (line.trim()) fail("text before the first ## heading: " + line.slice(0, 60));
    });
    const s = [], seen = new Set();
    let rel = [], sp = 0;
    for (const p of parts) {
        const kind = (KINDS.find(([, re]) => re.test(p.t)) || ["more"])[0];
        if (kind !== "more" && seen.has(kind)) fail("two sections of the same kind: " + p.t);
        seen.add(kind);
        const mdText = p.lines.join("\n").trim();
        let h = "", count = 0;
        if (kind === "check") {
            // Each ### question is a small quiz: options as buttons, the reason shown after a pick
            const qs = mdText.split(/^###\s+/m);
            const lead = qs.shift().trim();
            if (lead) h += md.parse(lead);
            qs.forEach((chunk, qi) => {
                const lines = chunk.split(/\r?\n/);
                const q = lines.shift().trim();
                const opts = [], why = [];
                let inWhy = false;
                lines.forEach((l) => {
                    const o = /^\s*[-*]\s+\[( |x|X)\]\s+(.+)$/.exec(l);
                    if (o && !inWhy) { opts.push({ ok: o[1] !== " ", t: o[2].trim() }); return; }
                    const w = /^\s*why:\s*(.*)$/i.exec(l);
                    if (w) { inWhy = true; why.push(w[1]); return; }
                    if (inWhy) why.push(l);
                    else if (l.trim()) fail("self-check question " + (qi + 1) + ": only options (- [x] / - [ ]) and a Why: line go under it, not: " + l.slice(0, 60));
                });
                if (opts.length < 2 || opts.filter((o) => o.ok).length !== 1) fail("self-check question " + (qi + 1) + " needs at least two options and exactly one [x]");
                if (!why.join("").trim()) fail("self-check question " + (qi + 1) + " needs a Why: line");
                h += `<div class="qa-mc" data-mc><p class="qa-mc__q"><span class="qa-mc__n">${qi + 1}</span>${md.parseInline(q)}</p><div class="qa-mc__o">` +
                    opts.map((o) => `<button type="button" class="qa-mc__b"${o.ok ? ' data-ok="1"' : ""}>${md.parseInline(o.t)}</button>`).join("") +
                    `</div><div class="qa-mc__why" hidden>${md.parse(why.join("\n").trim())}</div></div>\n`;
                count++;
            });
            if (!count) fail("Self-check has no ### questions");
        } else if (kind === "follow") {
            // Each ### question is a fold: the answer shows when you open it, so you can test yourself first
            const qs = mdText.split(/^###\s+/m);
            const lead = qs.shift().trim();
            if (lead) h += md.parse(lead);
            qs.forEach((chunk) => {
                const nl = chunk.indexOf("\n");
                const q = (nl < 0 ? chunk : chunk.slice(0, nl)).trim(), a = nl < 0 ? "" : chunk.slice(nl + 1).trim();
                if (!a) fail("follow-up question without an answer: " + q);
                h += `<details class="qa-fu"><summary><span class="qa-fu__q">${md.parseInline(q)}</span></summary><div class="qa-fu__a">${md.parse(a)}</div></details>\n`;
                count++;
            });
        } else if (kind === "related") {
            rel = mdText.split(/\r?\n/).map((l) => /^\s*[-*]\s+(.+)$/.exec(l)).filter(Boolean).map((m) => m[1].replace(/\*\*|`/g, "").trim()).slice(0, 30);
            const rest = mdText.split(/\r?\n/).filter((l) => !/^\s*[-*]\s+/.test(l)).join("\n").trim();
            if (rest) h = md.parse(rest);
            count = rel.length;
        } else {
            h = md.parse(mdText);
            if (kind === "spoken") { const words = mdText.replace(/```[\s\S]*?```/g, " ").split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length; sp = Math.max(1, Math.round(words / 140)); }
            if (kind === "mistakes" || kind === "extra" || kind === "takeaways") count = (h.match(/<li>/g) || []).length;
            if (kind === "try") count = (h.match(/<li>/g) || []).length;
            // "1. Requirements" headings get a number badge
            if (kind === "answer" || kind === "approach") h = h.replace(/<h3([^>]*)>(\d+)\.\s+/g, '<h3$1><span class="qa-n">$2</span>');
            // "Label:" followed by a list becomes a group the page can style (other wordings, what they check)
            h = h.replace(/<p>([^<]{2,60}):<\/p>\s*<ul>/g, (a, t) => {
                const g = /other ways|you'?ll hear/i.test(t) ? "alt" : /checking|looking for|testing/i.test(t) ? "check" : "plain";
                return `<p class="qa-grp qa-grp--${g}">${t}</p><ul class="qa-list qa-list--${g}">`;
            });
            if (kind === "approach") h = h.replace("<table>", '<table class="qa-plan">').replace(/<ol>/, '<ol class="qa-steps">');
        }
        h = putFigs(h);
        if (/<script|<iframe|<object|<embed|\son[a-z]+\s*=|javascript:/i.test(h)) fail("section " + p.t + " has script-like HTML, which the page does not allow");
        s.push({ k: kind, t: p.t, h, c: count || undefined });
    }
    REQUIRED.forEach((k) => { if (!seen.has(k)) fail('needs a "## ' + (k === "ask" ? "How the interviewer asks it" : "The answer") + '" section'); });
    return {
        id,
        q: String(meta.question || ""),
        r: String(meta.round || ""),
        u: String(meta.updated || ""),
        lv: meta.level ? String(meta.level) : undefined,
        tm: meta.time ? String(meta.time) : undefined,
        sp: sp || undefined,
        d: figs.length || undefined,
        s,
        rel: rel.length ? rel : undefined,
    };
}

module.exports = { renderFile, frontMatter, KINDS };
