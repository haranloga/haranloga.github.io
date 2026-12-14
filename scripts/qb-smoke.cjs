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
// diagram, Move with its edge limits, undo, the eraser, a long or empty answer). It prints what it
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
        ok(fig.classList.contains("is-drawing") && fig.querySelector(".qd-tools"), "Draw turns on the pen and its tools");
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
        ok(a2[0] >= vb[0] - 0.5 && a2[1] >= vb[1] - 0.5, "a note dragged off the edge stops at the diagram's side and top");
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
        const ln = [...svg.querySelectorAll("g.qd-inkg g.qd-ink-n")].pop();
        ok(long && ln && ln.textContent.length <= 1700, "a very long answer is cut to fit a note");
        ok(fig.__ink.addNote("   ", "#16a34a") === false, "an empty answer adds nothing");
        fig.querySelector("[data-qd-full]").click();
        const v2 = d.querySelector(".qd-view");
        ok(v2 && v2.querySelectorAll("g.qd-ink-n").length === 2, "full screen shows the notes");
        v2.querySelector(".qd-btn--x").click();
    }
    ok(!errors.length, "still no script errors" + (errors.length ? ": " + errors.join("; ") : ""));
    process.exit(0);
}, 1500);
