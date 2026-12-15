#!/usr/bin/env node
// Smoke test for one question bank answer page, without a browser.
//
//   node scripts/question-bank.cjs preview <id> --site html     (writes the page first)
//   NODE_PATH=/tmp/jd/node_modules node scripts/qb-smoke.cjs private/question-bank/preview/<id>.page.html
//
// jsdom is not a dependency of this site: install it once outside the repository with
// `npm install --prefix /tmp/jd jsdom` and point NODE_PATH at it as above.
// It opens the page, checks the sections, the try-first gate, the self-check, the diagrams, and drives
// the diagram pen (draw, rub out part of a stroke or all of it, undo, redo, an arrow, the highlighter,
// text, the saved note, clear all, full screen) and the Ask AI notes (description, Ask AI button, Add to
// diagram, Move with its edge limits, undo, the eraser, a long note's Read more, Markdown in notes), writing past
// the diagram's edges, and a part's card (Pick a part, comments, the whole diagram's marker, full screen). It prints what it
// checked and exits 1 on the first failure or on any script error on the page.
"use strict";
const fs = require("fs");
let JSDOM;
try { ({ JSDOM } = require("jsdom")); } catch (e) {
    console.error("jsdom is missing: npm install --prefix /tmp/jd jsdom, then run with NODE_PATH=/tmp/jd/node_modules");
    process.exit(2);
}
const file = process.argv[2];
if (!file || !fs.existsSync(file)) { console.error("Usage: qb-smoke.cjs <preview page .html>"); process.exit(2); }
const errors = [];
const dom = new JSDOM(fs.readFileSync(file, "utf8"), {
    runScripts: "dangerously", pretendToBeVisual: true, url: "https://example.test/locked/questions/",
    beforeParse(w) {
        w.confirm = () => true;
        w.scrollTo = w.scrollBy = () => {}; // jsdom has no scrolling
        w.Element.prototype.scrollIntoView = () => {};
        w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
        w.IntersectionObserver = class { observe() {} disconnect() {} };
        w.addEventListener("error", (e) => errors.push(e.message));
        // jsdom has no layout: screen and diagram coordinates are the same here
        w.SVGElement.prototype.getScreenCTM = function () { return { a: 1, b: 0, inverse() { return this; } }; };
        w.SVGElement.prototype.createSVGPoint = function () { return { x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } }; };
        w.Element.prototype.setPointerCapture = () => {};
    },
});
const w = dom.window, d = w.document;
const fail = (m) => { console.error("FAIL: " + m); process.exit(1); };
const ok = (cond, m) => { if (!cond) fail(m); console.log("ok   " + m); };
setTimeout(async () => {
    ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.join("; ") : ""));
    const secs = d.querySelectorAll(".qa-sec");
    ok(secs.length > 0, secs.length + " sections drawn");
    const gate = d.querySelector(".qa-gate");
    if (gate) ok(d.querySelectorAll(".qa-sec.is-locked").length > 0, "try-first gate locks the answer");
    const show = d.querySelector(".qa-gate__b--show");
    if (show) { show.click(); ok(!d.querySelector(".qa-sec.is-locked"), "Show the answer unlocks every section"); }
    const mc = d.querySelectorAll(".qa-mc");
    if (mc.length) ok(true, mc.length + " self-check questions");
    const figs = d.querySelectorAll("[data-qd]");
    console.log("info " + figs.length + " diagrams");
    if (figs.length) {
        const fig = figs[0], svg = fig.querySelector(".qd-scroll svg");
        fig.querySelector(".qd-draw").click();
        ok(fig.classList.contains("is-drawing") && fig.querySelector(".qd-tools") && svg.__qdRoom > 0, "Draw turns on the pen and its tools, with room to write under the diagram");
        const ev = (type, x, y, extra) => {
            const e = new w.MouseEvent(type, Object.assign({ bubbles: true, clientX: x, clientY: y, button: 0, buttons: 1 }, extra));
            Object.defineProperty(e, "pointerType", { value: "pen" });
            Object.defineProperty(e, "pointerId", { value: 1 });
            svg.dispatchEvent(e);
        };
        const n = () => svg.querySelectorAll("g.qd-inkg path").length;
        const tick = () => new Promise((r) => setTimeout(r, 20));
        const tool = (k) => fig.querySelector('.qd-tools [data-tool="' + k + '"]');
        const btn = (label) => [...fig.querySelectorAll(".qd-tools button")].find((b) => b.textContent.trim() === label);
        const drag = (pts, extra) => { ev("pointerdown", pts[0][0], pts[0][1], extra); pts.slice(1).forEach((p) => ev("pointermove", p[0], p[1], extra)); const z = pts[pts.length - 1]; ev("pointerup", z[0], z[1], Object.assign({}, extra, { buttons: 0 })); };
        drag([[10, 10], [50, 40], [90, 80]]);
        await tick();
        ok(n() === 1, "a pen stroke is drawn");
        ok(tool("erase") && tool("hl") && tool("arrow") && tool("text") && btn("Redo"), "the tools have a highlighter, shapes, text, an eraser and redo");
        drag([[50, 40]], { buttons: 32 });
        await tick();
        ok(n() === 2, "the S Pen eraser rubs out only the part it touches (the stroke is now two pieces)");
        btn("Undo").click(); await tick();
        ok(n() === 1, "Undo brings the whole stroke back");
        btn("Redo").click(); await tick();
        ok(n() === 2, "Redo rubs it out again");
        btn("Undo").click(); await tick();
        tool("erase").click(); await tick();
        fig.querySelector('.qd-tools [data-er="stroke"]').click(); await tick();
        drag([[50, 40]]);
        await tick();
        ok(n() === 0, "the Eraser set to Whole strokes takes the whole stroke");
        btn("Undo").click(); await tick();
        ok(n() === 1, "Undo brings it back");
        tool("arrow").click(); await tick();
        drag([[10, 120], [60, 120], [140, 120]]);
        await tick();
        const arrow = [...svg.querySelectorAll("g.qd-inkg path")].pop();
        ok(n() === 2 && (arrow.getAttribute("d").match(/M/g) || []).length === 2, "the Arrow tool draws a straight arrow with a head");
        tool("hl").click(); await tick();
        drag([[10, 160], [80, 160]]);
        await tick();
        ok(svg.querySelector("g.qd-inkg path.qd-ink--mark"), "the highlighter draws see-through");
        w.prompt = () => "Load balancer";
        tool("text").click(); await tick();
        drag([[30, 200]]);
        await new Promise((r) => setTimeout(r, 60));
        const tx = svg.querySelector("g.qd-inkg text");
        ok(tx && tx.textContent === "Load balancer", "the Text tool puts words on the diagram");
        const save = fig.querySelector(".qd-save");
        ok(save && /preview/i.test(save.textContent), "the tools say whether the drawing is saved (" + (save ? save.textContent : "none") + ")");
        btn("Clear all").click(); await tick();
        ok(svg.querySelectorAll("g.qd-inkg path, g.qd-inkg text").length === 0, "Clear all rubs out everything");
        btn("Undo").click(); await tick();
        ok(svg.querySelectorAll("g.qd-inkg path, g.qd-inkg text").length === 4, "one Undo brings everything back");
        tool("pen").click(); await tick();
        fig.querySelector("[data-qd-full]").click();
        const v = d.querySelector(".qd-view");
        ok(v && v.querySelectorAll("g.qd-inkg path, g.qd-inkg text").length === 4, "full screen shows the drawing");
        v.querySelector(".qd-btn--x").click();
        ok(!d.querySelector(".qd-view"), "full screen closes");
        // Ask AI on a diagram and its note (the AI itself is not called here: no key in a preview)
        const desc = fig.getAttribute("data-qd-desc") || "";
        ok(/^Diagram: /.test(desc) && /Boxes:/.test(desc), "the diagram carries a text description for Ask AI (" + desc.length + " characters)");
        ok(fig.querySelector(".qd-ask"), "the diagram has an Ask AI button");
        btn("Clear all").click(); await tick();
        const vb0 = svg.getAttribute("viewBox");
        const nid = fig.__ink && fig.__ink.addNote("A load balancer spreads requests across the app servers. ".repeat(4), "#3b82f6");
        await tick();
        const nt = () => svg.querySelector("g.qd-inkg g.qd-ink-n");
        ok(nid && nt() && nt().querySelectorAll("tspan").length > 1, "Add to diagram puts the answer on it as a wrapped note");
        btn("Undo").click(); await tick();
        ok(!nt(), "Undo takes the note away");
        btn("Redo").click(); await tick();
        ok(nt(), "Redo puts it back");
        const at = () => { const r = nt().querySelector("rect"); return [+r.getAttribute("x"), +r.getAttribute("y")]; };
        const a0 = at();
        tool("move").click(); await tick();
        const mx = a0[0] + 10, my = a0[1] + 10;
        drag([[mx, my], [mx + 25, my + 15], [mx + 40, my + 30]]);
        await tick();
        const a1 = at();
        ok(Math.abs(a1[0] - a0[0] - 40) < 1 && Math.abs(a1[1] - a0[1] - 30) < 1, "Move drags the note");
        btn("Undo").click(); await tick();
        ok(Math.abs(at()[0] - a0[0]) < 1 && Math.abs(at()[1] - a0[1]) < 1, "Undo puts the note back where it was");
        const vb = (svg.getAttribute("data-vb0") || "").split(/[\s,]+/).map(Number);
        const b = at();
        drag([[b[0] + 5, b[1] + 5], [b[0] - 5000, b[1] + 5], [b[0] - 9000, b[1] - 9000]]);
        await tick();
        const a2 = at();
        const vbl = svg.getAttribute("viewBox").split(/[\s,]+/).map(Number);
        ok(a2[0] >= vb[0] - 1600.5 && a2[1] >= vb[1] - 1600.5 && a2[0] < vb[0] && vbl[0] < vb[0] && vbl[1] < vb[1], "a note dragged off the edge stops 1600 past the diagram's side and top, and the diagram grows there to hold it");
        drag([[a2[0] + 5, a2[1] + 5], [a2[0] + 5, a2[1] + 99999]]);
        await tick();
        const vbg = svg.getAttribute("viewBox").split(/[\s,]+/).map(Number);
        ok(at()[1] <= vb[1] + vb[3] + 1600 && vbg[3] > vb[3], "a note dragged far down stops below the diagram, and the diagram grows to hold it");
        tool("erase").click(); await tick();
        const a3 = at();
        drag([[a3[0] + 5, a3[1] + 5]]);
        await tick();
        ok(!nt(), "the eraser removes the note");
        ok(svg.getAttribute("viewBox") === vb0, "the diagram goes back to its own size");
        btn("Undo").click(); await tick();
        ok(nt(), "Undo brings the note back");
        const long = fig.__ink.addNote("x ".repeat(5000), "#16a34a");
        await tick();
        const ln = () => svg.querySelector('g.qd-ink-n[data-id="' + long + '"]');
        const shown = () => ln().querySelector("text.qd-ink-nt").textContent.length;
        ok(long && ln() && ln().querySelector(".qd-ink-more") && /Read more/.test(ln().querySelector(".qd-ink-more").textContent) && shown() < 1000, "a long note folds to a few lines with Read more");
        fig.__ink.toggleNote(long); await tick();
        ok(shown() > 2000 && shown() <= 3000 && /Show less/.test(ln().querySelector(".qd-ink-more").textContent), "Read more shows the whole note (" + shown() + " characters, cut at 3000)");
        fig.__ink.toggleNote(long); await tick();
        ok(shown() < 1000, "Show less folds it again");
        ok(fig.__ink.addNote("   ", "#16a34a") === false, "an empty answer adds nothing");
        const md = fig.__ink.addNote("**Cache** keeps hot rows.\n\n- reads go to `Redis` first\n- misses go to the database\n\n1. check the cache\n2. fall back", "#3b82f6");
        await tick();
        const mn = svg.querySelector('g.qd-ink-n[data-id="' + md + '"]');
        ok(mn && mn.querySelector("tspan.qd-ink-nb6") && mn.querySelector("tspan.qd-ink-nc") && [...mn.querySelectorAll("tspan.qd-ink-nm")].map((t) => t.textContent).join(" ") === "• • 1. 2." && !/\*\*|`/.test(mn.textContent), "a note's Markdown is drawn: bold, code, bullets and numbers, with no stray marks");
        ok(mn.getAttribute("data-qp") === "My note on the diagram: Cache keeps hot rows. - reads go to Redis first - misses go to the database 1. check the cache 2. fall back", "a note is named by its own words for Pick a part");
        // A note about one part: an About line, a line to the part, and the parts it names are links
        const boxes = [...svg.querySelectorAll("g.qd-n[data-qp]")];
        const nameOf = (g) => [...g.querySelectorAll("text.qd-l")].map((t) => t.textContent).join(" ").trim();
        const other = boxes.find((g, i) => i && nameOf(g).length >= 3 && nameOf(g) !== nameOf(boxes[0]));
        let nNotes = 3;
        if (boxes[0] && other) {
            const ptn = fig.__ink.addNote("This feeds the " + nameOf(other) + " and then the " + nameOf(other) + " again. `" + nameOf(other) + "` in code stays plain.", "#3b82f6", boxes[0].getAttribute("data-qp"));
            await tick();
            nNotes = 4;
            const pn = svg.querySelector('g.qd-ink-n[data-id="' + ptn + '"]');
            const refs = pn ? [...pn.querySelectorAll("tspan.qd-ink-ref")] : [];
            const tag = pn && pn.querySelector("text.qd-ink-tagt.qd-ink-ref");
            ok(tag && tag.getAttribute("data-ref") === boxes[0].getAttribute("data-qp") && tag.textContent.length >= 2 && pn.querySelector("g.qd-ink-tag .qd-ink-tagi"), "a note about a part opens with that part's name and icon as a tag");
            ok(refs.length === 1 && refs[0].getAttribute("data-ref") === other.getAttribute("data-qp"), "the first mention of another part is a link, code is not (" + refs.length + ")");
            if (typeof boxes[0].getBBox === "function") ok(!!svg.querySelector("g.qd-ink-link path"), "a dashed line joins the note to its part");
            else ok(true, "(jsdom measures nothing, so the line to the part is checked in a browser)");
        } else ok(true, "(no two named boxes to test note links on)");
        fig.querySelector("[data-qd-full]").click();
        const v2 = d.querySelector(".qd-view");
        ok(v2 && v2.querySelectorAll("g.qd-ink-n").length === nNotes, "full screen shows the notes");
        v2.querySelector(".qd-btn--x").click();
        // Writing past the diagram's edges grows its box there (full screen lets the pen go anywhere)
        tool("pen").click(); await tick();
        const vbw = svg.getAttribute("viewBox").split(/[\s,]+/).map(Number);
        drag([[vbw[0] + vbw[2] + 150, vbw[1] + 40], [vbw[0] + vbw[2] + 260, vbw[1] + 90]]);
        await tick();
        const vbx = svg.getAttribute("viewBox").split(/[\s,]+/).map(Number);
        ok(vbx[2] > vbw[2] + 250, "a stroke to the right of the diagram is kept and the diagram widens to show it");
        btn("Undo").click(); await tick();
        ok(svg.getAttribute("viewBox") === vbw.join(" "), "Undo takes it away and the diagram is its size again");
        fig.querySelector(".qd-draw").click(); await tick();
        ok(!fig.classList.contains("is-drawing") && !svg.__qdRoom, "Done takes away the room to write under the diagram");
        // Read more on the page: a tap opens the note in place (it is never saved)
        const more = ln().querySelector(".qd-ink-more");
        more.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
        await tick();
        ok(/Show less/.test(ln().querySelector(".qd-ink-more").textContent) && !d.querySelector(".qd-view"), "tapping Read more on the page opens the note there (not full screen)");
        // A part's card: comments beside the part, in full screen too
        const ink = fig.__ink;
        const part = svg.querySelector("g.qd-n");
        fig.querySelector(".qd-pick").click(); await tick();
        part.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
        await tick();
        let card = d.querySelector(".qd-ps.qd-pop");
        ok(card && card.querySelector(".qd-ps__t").textContent.length > 0 && (card.querySelector(".qd-ps__chip--own") || /Unlock the library/.test(card.textContent)), "Pick a part opens its card (Open chat, or a word to unlock where Ask AI is not loaded)");
        card.querySelector(".qd-ps__write").click(); await tick();
        const ta = card.querySelector("textarea");
        ta.value = "**Watch** the hit rate"; ta.dispatchEvent(new w.Event("input"));
        [...card.querySelectorAll(".qd-ps__btn")].find((b) => b.textContent === "Add").click();
        await tick();
        ok(ink.comments().length === 1 && card.querySelector(".qd-cm[data-pt] .qd-cm__b strong, .qd-cm[data-pt] .qd-cm__b b, .qd-cm[data-pt] .qd-cm__b") && card.querySelector(".qd-ps__write"), "Write a comment adds it to the card and folds the box away");
        d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        ok(!d.querySelector(".qd-ps"), "Esc closes the card");
        ink.addComment("Whole diagram", "About the whole design", "#3b82f6", "AI chat");
        await tick();
        ok(svg.querySelector(".qd-cmk--all"), "a comment on the whole diagram has its marker at the top right");
        fig.querySelector(".qd-pick").click(); await tick();
        fig.querySelector("[data-qd-full]").click();
        const v3 = d.querySelector(".qd-view");
        const mk = v3.querySelector(".qd-cmk--all");
        const pev = (type, el) => { const e = new w.MouseEvent(type, { bubbles: true, clientX: 5, clientY: 5, button: 0, buttons: type === "pointerup" ? 0 : 1 }); Object.defineProperty(e, "pointerType", { value: "touch" }); Object.defineProperty(e, "pointerId", { value: 7 }); el.dispatchEvent(e); };
        pev("pointerdown", mk); pev("pointerup", mk);
        await tick();
        card = d.querySelector(".qd-ps");
        ok(card && d.querySelector(".qd-view") && /whole diagram/i.test(card.querySelector(".qd-ps__t").textContent), "in full screen a marker opens its card right there, and full screen stays open");
        ok(v3.querySelector(".qd-btn--cms") && !v3.querySelector(".qd-btn--cms").hidden && /2/.test(v3.querySelector(".qd-btn--cms").textContent), "full screen shows how many comments the diagram has");
        d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        ok(!d.querySelector(".qd-ps") && d.querySelector(".qd-view"), "Esc closes the card first, then full screen");
        d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        ok(!d.querySelector(".qd-view"), "a second Esc closes full screen");
    }
    ok(!errors.length, "still no script errors" + (errors.length ? ": " + errors.join("; ") : ""));
    process.exit(0);
}, 1500);
