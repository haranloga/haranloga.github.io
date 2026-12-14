#!/usr/bin/env node
// Smoke test for one question bank answer page, without a browser.
//
//   node scripts/question-bank.cjs preview <id> --site html     (writes the page first)
//   NODE_PATH=/tmp/jd/node_modules node scripts/qb-smoke.cjs private/question-bank/preview/<id>.page.html
//
// jsdom is not a dependency of this site: install it once outside the repository with
// `npm install --prefix /tmp/jd jsdom` and point NODE_PATH at it as above.
// It opens the page, checks the sections, the try-first gate, the self-check, the diagrams, and drives
// the diagram pen (draw, rub out with the S Pen eraser button, undo, full screen). It prints what it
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
setTimeout(() => {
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
        ev("pointerdown", 10, 10); ev("pointermove", 50, 40); ev("pointermove", 90, 80); ev("pointerup", 90, 80);
        ok(n() === 1, "a pen stroke is drawn");
        ev("pointerdown", 50, 40, { buttons: 32 }); ev("pointerup", 50, 40, { buttons: 0 });
        ok(n() === 0, "the S Pen eraser rubs it out");
        [...fig.querySelectorAll(".qd-tl")].find((b) => b.textContent === "Undo").click();
        ok(n() === 1, "Undo brings it back");
        fig.querySelector("[data-qd-full]").click();
        const v = d.querySelector(".qd-view");
        ok(v && v.querySelectorAll("g.qd-inkg path").length === 1, "full screen shows the drawing");
        v.querySelector(".qd-btn--x").click();
        ok(!d.querySelector(".qd-view"), "full screen closes");
    }
    ok(!errors.length, "still no script errors" + (errors.length ? ": " + errors.join("; ") : ""));
    process.exit(0);
}, 1500);
