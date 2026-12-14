// Strict review of one full answer file, for any model and above all for lighter or faster ones
// (ANSWER-GUIDE.md, "The strict process for every model"). Called by:
//
//   node scripts/question-bank.cjs audit <id | file> [<id | file> ...] [--from <answers folder>]
//
// It checks what a script can check (structure, counts, wording against the bank, em-dashes, code
// languages, diagram style, filler, template leftovers), lists every fact in the answer that needs a
// source, and prints the round's edge-case checklist and the manual checks still to tick. Exit 1 on
// any FAIL. Passing it is necessary, never enough: the facts and the manual checks are the model's work.
// It prints answer text to the terminal only; nothing is written to git.

const fs = require("fs");
const path = require("path");

// The canonical order of the sections (ANSWER-GUIDE.md, "The sections, in order")
const ORDER = ["ask", "try", "approach", "answer", "spoken", "follow", "related", "extra", "mistakes", "takeaways", "check"];
const NAMES = {
    ask: "How the interviewer asks it", try: "Try it yourself", approach: "How to approach it", answer: "The answer",
    spoken: "The spoken answer", follow: "Follow-up questions", related: "Related questions", extra: "Cross-cutting points that score extra",
    mistakes: "Mistakes to avoid saying", takeaways: "Key takeaways", check: "Self-check",
};

// Round families: which sections each needs (ANSWER-GUIDE.md, "Which sections each round needs"),
// whether a diagram is required, and the edge cases a complete answer covers.
const FAMILIES = {
    design: {
        rounds: ["System Design", "ML System Design", "Security Design", "LLD", "Decomposition", "OOP", "Take-home / Presentation"],
        need: ORDER, diagram: true,
        edges: [
            "Requirements split into functional and non-functional, with the numbers asked for (users, requests a second, data size, latency target, availability).",
            "Estimates with the arithmetic shown: average and peak (peak is usually several times average), read to write ratio, storage per day and per year.",
            "The data model and API, and which store holds what, with the reason.",
            "Failure of every stateful part: what the user sees, what is lost, how it recovers (retries with backoff, idempotency keys, dead-letter queue).",
            "Consistency: where it is strong, where eventual, and the race or double-count that results; how ordering and duplicates are handled.",
            "Hot keys and skew: a celebrity, a big tenant, a hot partition, and the fix (splitting, caching, request coalescing).",
            "Multi-region or not, and why: latency, data residency, failover and its data loss window (RPO) and downtime (RTO).",
            "Security and abuse: authentication, authorization, rate limits, input validation, secrets, and what a malicious user tries.",
            "Cost: the biggest line item and one way to cut it.",
            "Observability: the two or three metrics and alerts that prove it works.",
            "Trade-offs named, with what you gave up, and what you would build first versus later.",
            "ML System Design also: data and labels, offline and online metrics, training and serving skew, drift, feedback loops, model rollback, evaluation before launch.",
        ],
    },
    threat: {
        rounds: ["Threat Modeling"],
        need: ORDER, diagram: true,
        edges: [
            "Scope, assets and the attacker profiles (outside attacker, malicious user, insider, compromised supplier).",
            "A data-flow diagram with every trust boundary drawn and labelled.",
            "STRIDE (spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege) for each component and boundary, not only the obvious ones.",
            "Insider threat and admin access: who can read or change what, break-glass, two-person rules.",
            "Supply chain: dependencies, build pipeline, images, third-party APIs and SDKs.",
            "Secrets and keys: where they live, rotation, what one leaked key exposes.",
            "Logging and detection: what each attack leaves behind, which alert fires, and who responds.",
            "Mitigations ranked by risk (likelihood and impact) and effort, with an owner.",
            "Residual risk: what is accepted and why, and when the model is revisited.",
            "Abuse of legitimate features (business logic), not only technical attacks.",
        ],
    },
    coding: {
        rounds: ["Coding"],
        need: ["ask", "try", "approach", "answer", "follow", "related", "extra", "mistakes", "takeaways", "check"], diagram: false,
        edges: [
            "Inputs at the limits: empty, one element, two elements, all the same, already sorted, reverse sorted.",
            "Duplicates, negative numbers, zero, and the largest and smallest values the constraints allow.",
            "Overflow: sums or products past 32 or 64 bits; the language's integer behaviour.",
            "Invalid input the constraints allow or forbid, and what the code does with it.",
            "Every code path traced by hand on the examples, and on one edge case, with the output stated.",
            "Time and space complexity proven (what each loop does and why it ends), not asserted, plus the brute force for contrast.",
            "The code compiles or runs as written in the stated language: names, imports, off-by-one ends of ranges.",
            "A short 'How to explain it' subsection in The answer, in place of The spoken answer.",
        ],
    },
    ops: {
        rounds: ["Incident Response", "Troubleshooting"],
        need: ORDER, diagram: false,
        edges: [
            "Triage order: impact and scope first, stop the bleeding (roll back, fail over, rate limit) before the root cause.",
            "Signals at each layer: client, DNS, load balancer, app, database, network, host, with the exact command or metric for each.",
            "The likely causes and how to tell them apart with one check each.",
            "Recent changes (deploys, config, certificates, quotas) checked early.",
            "Communication: who is told, how often, and what the status page says.",
            "Evidence kept for a security incident (logs, disk, memory) before anything is wiped.",
            "The fix, then prevention: an alert that would have caught it, a test, a runbook, a blameless review.",
            "The case where the first guess is wrong: what you check next.",
        ],
    },
    concept: {
        rounds: ["CS Fundamentals", "Linux & Networking", "Cloud", "Kubernetes", "Observability", "CI/CD & IaC", "Security", "AI / LLM", "AI Security", "Secure Code Review", "Learning", "Other"],
        need: ORDER, diagram: false, tryOptional: true,
        edges: [
            "What it is in one sentence, then how it works underneath (the mechanism, not only the name).",
            "Defaults and limits stated with their source and version, because they change between releases.",
            "When to use it and when not, with the alternative named.",
            "Edge cases: what breaks at scale, under failure, with misconfiguration, and with an attacker.",
            "The common traps and misconceptions, each with the correct version.",
            "Security angle: what an attacker does with it or against it, and the control.",
            "A concrete example (config, command or code) that a reader can run, with a language on every fence.",
            "How to verify it works (a command, a metric, a test).",
        ],
    },
    people: {
        rounds: ["Behavioral", "HR", "Customer Scenario"],
        need: ["ask", "try", "approach", "answer", "spoken", "follow", "mistakes", "takeaways"], diagram: false, people: true,
        edges: [
            "STAR shape (situation, task, action, result) with the result measured.",
            "Your own actions in 'I', not only the team's.",
            "The conflict, mistake or trade-off told honestly, with what you learned and changed.",
            "A second example ready, and a version for a failure.",
            "No confidential names, numbers or blame of others.",
            "The company's values or the role's needs tied in, briefly.",
        ],
    },
};
function familyOf(round) {
    for (const [k, f] of Object.entries(FAMILIES)) if (f.rounds.includes(round)) return [k, f];
    return ["concept", FAMILIES.concept];
}

// Words that pad without saying anything. Each is a WARN: rewrite it with the specific thing.
const FILLER = [
    [/\bthink about scalability\b/i, "says nothing: name what scales and how"],
    [/\bbest practices?\b/i, "name the practice itself"],
    [/\betc\.?(\s|$)/i, "list the items or drop the tail"],
    [/\band so on\b/i, "list the items or drop the tail"],
    [/\bvarious\b/i, "name them"],
    [/\bleverag(e|es|ing)\b/i, "say use"],
    [/\bseamless(ly)?\b/i, "marketing word"],
    [/\b(cutting|bleeding)-edge\b/i, "marketing word"],
    [/\bstate-of-the-art\b/i, "marketing word"],
    [/\bin conclusion\b/i, "essay phrase"],
    [/\bas an ai\b/i, "model talking about itself"],
    [/\brobust\b/i, "say what failure it survives"],
    [/\bit depends\.\s/i, "say what it depends on"],
];
// Left over from templates/question-bank-answer.md, or unfinished
const LEFTOVER = [/\bTODO\b/, /\bTBD\b/, /lorem ipsum/i, /Another phrasing\./, /A third phrasing\./, /The first skill this tests/, /First follow-up question/, /A scenario and a question\?/, /The opening line: "\.\.\."/, /"Before I draw anything: \.\.\."/, /\.\.\."\s*\|/, /^id: 0000000000/m, /updated: 2026-01-01/];
// Self-check questions that only test memory (ANSWER-GUIDE.md, "11. Self-check")
const RECALL = /^(what is|what are|what does .{1,40} stand for|define|which of the following is (the )?definition|name the|list the)\b/i;

function audit(file, opt) {
    const text = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
    const rows = [], facts = [];
    const add = (lvl, msg) => rows.push([lvl, msg]);
    const ok = (msg) => add("PASS", msg);
    const fail = (msg) => add("FAIL", msg);
    const warn = (msg) => add("WARN", msg);

    // 0. The page's own checks
    let a = null;
    try { a = require("./qb-answers.cjs").renderFile(file, opt.root); ok("the page can draw it (answers --from would pass)"); }
    catch (e) { fail(String(e.message || e)); }

    // Front matter
    const fm = /^---\n([\s\S]*?)\n---\n/.exec(text);
    const meta = {};
    if (fm) fm[1].split("\n").forEach((l) => { const m = /^([a-z]+):\s*(.*)$/.exec(l); if (m) meta[m[1]] = m[2].trim(); });
    for (const k of ["id", "round", "question", "level", "time", "updated"]) if (!meta[k]) fail("front matter has no " + k);
    if (meta.updated && !/^\d{4}-\d{2}-\d{2}$/.test(meta.updated)) fail("updated must be YYYY-MM-DD");
    const [fam, F] = familyOf(meta.round || "");
    if (opt.titles && meta.id) {
        const t = opt.titles.byId.get(meta.id);
        if (!t) warn("the bank copy has no question with id " + meta.id + " (run fetch, or check the id)");
        else if (t !== meta.question) fail("question differs from the bank's wording. Bank: " + t);
        else ok("question matches the bank's wording");
    } else warn("bank copy not loaded: question and related wording not checked (run: node scripts/question-bank.cjs fetch)");

    // Sections, in order
    const body = fm ? text.slice(fm[0].length) : text;
    const secs = [];
    let cur = null;
    let inFence = false;
    body.split("\n").forEach((line) => {
        if (/^```/.test(line)) inFence = !inFence;
        const h = !inFence && /^## (.+?)\s*$/.exec(line);
        if (h) { cur = { t: h[1], k: kindOf(h[1]), lines: [] }; secs.push(cur); return; }
        if (cur) cur.lines.push(line);
    });
    const have = secs.map((s) => s.k);
    const need = F.need.filter((k) => !(k === "try" && F.tryOptional && !have.includes("try")));
    const missing = need.filter((k) => !have.includes(k));
    if (missing.length) fail(`${meta.round || "this round"} needs these sections: ` + missing.map((k) => NAMES[k]).join(", "));
    else ok("every section this round needs is there");
    const known = have.filter((k) => ORDER.includes(k));
    if (known.join() !== ORDER.filter((k) => known.includes(k)).join()) fail("sections are out of order; the order is: " + ORDER.map((k) => NAMES[k]).join(", "));
    const sec = (k) => { const s = secs.find((x) => x.k === k); return s ? s.lines.join("\n") : null; };
    const between = (s, lo, hi, what, hard) => {
        if (s >= lo && s <= hi) ok(`${what}: ${s}`);
        else (hard ? fail : warn)(`${what}: ${s}, wanted ${lo} to ${hi}`);
    };
    const bullets = (t) => (t.match(/^\s*[-*] (?!\[)/gm) || []).length;

    // 1. Ask
    const ask = sec("ask");
    if (ask != null) {
        if (!/^> /m.test(ask)) fail("How the interviewer asks it has no quoted scenario (a > line)");
        const alt = /Other ways[^\n]*:\n\n?((?:\s*[-*] .*\n?)+)/i.exec(ask), chk = /really checking[^\n]*:\n\n?((?:\s*[-*] .*\n?)+)/i.exec(ask);
        if (alt) between(bullets(alt[1]), 2, 3, "other ways you'll hear it"); else fail('no "Other ways you\'ll hear it:" list');
        if (chk) between(bullets(chk[1]), 3, 5, "what they are really checking"); else fail('no "What they are really checking:" list');
    }
    // 2. Try
    const tr = sec("try");
    if (tr != null) {
        between((tr.match(/^\s*- \[ \]/gm) || []).length, 4, 6, "try-it tasks");
        if (!/\[!tip\]/.test(tr)) warn("Try it yourself has no > [!tip] nudge");
    }
    // 3. Approach
    const ap = sec("approach");
    if (ap != null) {
        if (!/^\|.*\|\s*$/m.test(ap)) fail("How to approach it has no table (Minutes | Step | What you say)");
        if (!/\[!tip\]/.test(ap)) warn("How to approach it has no > [!tip] with the opening line");
    }
    // 4. Answer
    const an = sec("answer");
    if (an != null) {
        between((an.match(/^### \d+\. /gm) || []).length, F.people ? 1 : 3, 12, "numbered parts in The answer", !F.people);
        const dias = an.match(/^```diagram[\s\S]*?^```/gm) || [];
        if (F.diagram && !dias.length) fail("this round needs at least one diagram in The answer");
        dias.forEach((d, i) => { if (!/^style icons\s*$/m.test(d)) fail(`diagram ${i + 1} is not style icons`); });
        if (dias.length) ok(`${dias.length} diagram(s), all checked for style icons`);
        if (fam === "coding" && !/^### .*(explain|say it)/im.test(an)) warn('Coding: no "How to explain it" subsection in The answer');
        if (fam === "coding" && !/O\(/.test(an)) fail("Coding: no complexity (O(...)) in The answer");
        if (fam === "threat" && !/STRIDE|spoofing/i.test(an)) warn("Threat Modeling: STRIDE (or each of its threats) is not named");
        if (fam === "threat" && !/residual/i.test(text)) warn("Threat Modeling: no residual risk");
        if (fam === "design" && !/peak/i.test(an)) warn("design: no peak numbers in the estimates");
        if (fam === "design" && !/fail|down|outage/i.test(an)) fail("design: nothing about failure");
        if (/^\| *[-:]+ *\|/m.test(an) === false && !F.people) warn("The answer has no table: a comparison or trade-off usually reads better as one");
    }
    // 5. Spoken
    const sp = sec("spoken");
    if (sp != null) {
        const paras = sp.split(/\n\s*\n/).filter((p) => p.trim()).length;
        between(paras, 3, 5, "spoken answer paragraphs");
        if (!/\bI\b|\bI'd\b|\bI'm\b|\bwe\b/i.test(sp)) warn("The spoken answer never says I or we: it should sound like you talking in the room");
    }
    // 6. Follow-ups
    const fu = sec("follow");
    if (fu != null) between((fu.match(/^### /gm) || []).length, 5, 8, "follow-up questions");
    // 7. Related: 3 to 6, each in the bank's exact wording
    const rel = sec("related");
    if (rel != null) {
        const items = rel.split("\n").map((l) => /^\s*[-*] (.+)$/.exec(l)).filter(Boolean).map((m) => m[1].replace(/\*\*|`/g, "").trim());
        between(items.length, 3, 6, "related questions");
        if (opt.titles) {
            const off = items.filter((q) => !opt.titles.all.has(q));
            if (off.length) off.forEach((q) => fail("related question not in the bank's exact wording: " + q));
            else ok("every related question is in the bank's exact wording");
            if (items.includes(meta.question)) fail("a related question is the question itself");
        }
    }
    // 8 to 10. Lists
    const ex = sec("extra"); if (ex != null) between(bullets(ex), 4, 7, "cross-cutting points");
    const mi = sec("mistakes");
    if (mi != null) {
        between(bullets(mi), 4, 7, "mistakes to avoid");
        const unq = mi.split("\n").filter((l) => /^\s*[-*] /.test(l) && !/^\s*[-*] "[^"]+"[:.,]?\s+\S/.test(l));
        if (unq.length) warn(`${unq.length} mistake(s) don't open with the quoted words a candidate would say, then why it is wrong`);
    }
    const tk = sec("takeaways");
    if (tk != null) {
        between((tk.match(/^\d+\. /gm) || []).length, 4, 5, "key takeaways");
        if ((tk.match(/^\d+\. \*\*/gm) || []).length !== (tk.match(/^\d+\. /gm) || []).length) warn("every takeaway should open with a bold lead");
    }
    // 11. Self-check
    const ck = sec("check");
    if (ck != null) {
        const qs = (ck.match(/^### (.+)$/gm) || []).map((l) => l.slice(4));
        between(qs.length, 3, 5, "self-check questions");
        qs.forEach((q) => { if (RECALL.test(q)) fail("self-check question only tests memory (apply, edge case or trade-off instead): " + q); });
        const opts = ck.split(/^### /m).slice(1).map((c) => (c.match(/^\s*- \[( |x|X)\]/gm) || []).length);
        opts.forEach((n, i) => { if (n < 3 || n > 4) warn(`self-check question ${i + 1} has ${n} options, wanted 3 or 4`); });
    }

    // Whole file
    const lines = text.split("\n");
    let fence = null;
    const prose = [];
    lines.forEach((l, i) => {
        const f = /^```(\S*)/.exec(l);
        if (f) {
            if (fence === null) { fence = f[1] || ""; if (!fence) fail(`line ${i + 1}: a code fence with no language`); }
            else fence = null;
            return;
        }
        if (fence === null) prose.push([i + 1, l]);
    });
    if (fence !== null) fail("a code fence is never closed");
    const dash = lines.map((l, i) => /\u2014/.test(l) ? i + 1 : 0).filter(Boolean);
    if (dash.length) fail("em-dash on line(s) " + dash.join(", ")); else ok("no em-dashes");
    const en = prose.filter(([, l]) => /\u2013/.test(l)).map(([n]) => n);
    if (en.length) warn("en-dash on line(s) " + en.join(", ") + ": use 'to' or a colon");
    prose.forEach(([n, l]) => {
        FILLER.forEach(([re, why]) => { if (re.test(l)) warn(`line ${n}: "${(re.exec(l) || [""])[0].trim()}": ${why}`); });
        LEFTOVER.forEach((re) => { if (re.test(l)) fail(`line ${n}: template text or a placeholder is left in`); });
    });
    // Every figure needs a source: list the prose lines that state one
    const FACT = /\b\d+(\.\d+)?\s*(%|ms|s\b|seconds?|minutes?|hours?|days?|KB|MB|GB|TB|PB|req|QPS|RPS|bits?|bytes?|x\b)|\bv?\d+\.\d+(\.\d+)?\b|\b(RFC|CVE|CWE|T1\d{3}|ISO|NIST|OWASP|PCI|SOC ?2|GDPR)\b|\b(default|limit|max(imum)?|min(imum)?|since|stable|GA|deprecated|removed)\b/i;
    let where = "";
    prose.forEach(([n, l]) => {
        if (/^## /.test(l)) { where = kindOf(l.slice(3)); return; }
        if (where && where !== "related" && where !== "try" && FACT.test(l)) facts.push([n, l.trim().slice(0, 160)]);
    });

    // Report
    const fails = rows.filter((r) => r[0] === "FAIL").length, warns = rows.filter((r) => r[0] === "WARN").length, passes = rows.filter((r) => r[0] === "PASS").length;
    const out = [];
    out.push(`\n=== ${path.basename(file)}  (${meta.round || "no round"}, ${fam})`);
    rows.forEach(([l, m]) => out.push(`${l === "PASS" ? "  ok  " : l === "WARN" ? "  warn" : "  FAIL"}  ${m}`));
    out.push(`\nScripted checks: ${passes} passed, ${warns} warnings, ${fails} failed.${fails ? " Fix every FAIL before you push." : ""}${warns ? " Fix each warning, or say in your report why it stays." : ""}`);
    out.push(`\nFacts to check against a source (${facts.length} lines). For each: open the official doc, RFC or paper, confirm it, and note the link in your report. Drop or reword what you can't confirm.`);
    facts.forEach(([n, l]) => out.push(`  [ ] line ${n}: ${l}`));
    out.push(`\nEdge cases for ${fam} rounds. Tick each one the answer covers, or add it to the section it belongs in:`);
    F.edges.forEach((e) => out.push("  [ ] " + e));
    out.push("\nManual checks (ANSWER-GUIDE.md, \"Score before you push\"): score each 0, 1 or 2 and push only at 20 of 20.");
    return { out: out.join("\n"), fails, warns };
}

function kindOf(t) {
    const KINDS = [["ask", /^how the interviewer asks/i], ["approach", /^how to approach/i], ["answer", /^the answer/i], ["spoken", /^the spoken answer/i], ["follow", /^follow-?up/i], ["related", /^related/i], ["extra", /^cross-cutting|^points that score/i], ["mistakes", /^mistakes/i], ["try", /^try it yourself/i], ["takeaways", /^key takeaways/i], ["check", /^self-check|^check yourself/i]];
    return (KINDS.find(([, re]) => re.test(t)) || ["more"])[0];
}

module.exports = { audit, FAMILIES, familyOf };
