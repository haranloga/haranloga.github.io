// The page pen under load: many strokes, very long strokes, a quick eraser swipe, a pen-up the browser never sent, a
// palm resting on the screen, quick tool changes, a page with a lot of writing saved and opened again, two tabs, and
// writing while offline. Pen events are sent to the writing layer the way a stylus sends them.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

const PAGE = "/locked/test-notebook/";

async function penOn(page) {
    await page.locator(".ink-ui:not(.ink-ui--panel) .ink-fab").click();
    await page.waitForFunction(() => { const c = document.querySelector(".ink-cv--page"); return c && c.__ink && c.__ink.on(); });
}
const count = (page) => page.evaluate(() => document.querySelector(".ink-cv--page").__ink.count());
// The writing area on screen: beside the text, clear of the pen bar
const area = (page) => page.evaluate(() => {
    const c = document.querySelector("[data-locked-content]").getBoundingClientRect();
    const x0 = Math.max(8, c.left + 10), x1 = Math.min(innerWidth - 8, c.right - 10);
    return { x0, x1, y0: Math.round(innerHeight * 0.28), y1: Math.round(innerHeight * 0.62) };
});
// Strokes sent as pen events: each a list of [x, y]; opts.id, opts.buttons (32 = the eraser end), opts.noUp
function drawIn(page, strokes, opts = {}) {
    return page.evaluate(([strokes, opts]) => {
        const cv = document.querySelector(".ink-cv--page");
        const ev = (type, x, y, id, buttons) => cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: opts.type || "pen", isPrimary: true, clientX: x, clientY: y, pressure: buttons ? 0.6 : 0, buttons, button: type === "pointermove" ? -1 : opts.buttons === 32 ? 5 : 0 }));
        let id = opts.id || 20;
        const t0 = performance.now();
        let worst = 0;
        strokes.forEach((pts) => {
            const b = opts.buttons || 1;
            ev("pointerdown", pts[0][0], pts[0][1], id, b);
            for (let i = 1; i < pts.length; i++) { const a = performance.now(); ev("pointermove", pts[i][0], pts[i][1], id, b); worst = Math.max(worst, performance.now() - a); }
            if (!opts.noUp) ev("pointerup", pts[pts.length - 1][0], pts[pts.length - 1][1], id, 0);
            id++;
        });
        return { ms: performance.now() - t0, worst };
    }, [strokes, opts]);
}
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50)))));
// a short upright line at x, from y to y + h
const tick = (x, y, h) => Array.from({ length: 8 }, (_, i) => [x, y + (h * i) / 7]);

test("pen: hundreds of strokes stay quick, and one fast eraser swipe takes every stroke it crosses", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, PAGE);
    await penOn(page);
    const a = await area(page);
    const n0 = await count(page);
    // a grid of short lines: rows of upright ticks, the rows further apart than the eraser is wide
    const cols = Math.max(6, Math.floor((a.x1 - a.x0) / 9)), rows = 8, gap = 32, list = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) list.push(tick(a.x0 + c * 9, a.y0 + r * gap, 10));
    const t = await drawIn(page, list);
    await frames(page);
    console.log(`PENFAST ${testInfo.project.name} strokes=${list.length} total=${Math.round(t.ms)}ms worstMove=${t.worst.toFixed(2)}ms`);
    expect(await count(page)).toBe(n0 + list.length);
    // a pen move does no drawing work of its own (that waits for the next frame), so even with this many strokes it is short
    expect(t.worst, "one pen move").toBeLessThan(50);
    // One swipe across the middle of the first row, sent as two far apart pen events (a quick flick on a tablet): every
    // tick on that row goes, and nothing on the other rows
    const y = a.y0 + 5;
    await drawIn(page, [[[a.x0 - 4, y], [a.x0 + cols * 9 + 4, y]]], { buttons: 32, id: 900 });
    await frames(page);
    expect(await count(page)).toBe(n0 + list.length - cols);
    // back and forth along each remaining row, again with big gaps between events
    const zig = [], L = a.x0 - 4, R = a.x0 + cols * 9 + 4;
    for (let r = 1; r < rows; r++) { const yy = a.y0 + r * gap + 5; if (r % 2) zig.push([R, yy], [L, yy]); else zig.push([L, yy], [R, yy]); }
    await drawIn(page, [zig], { buttons: 32, id: 901 });
    await frames(page);
    expect(await count(page)).toBe(n0);
    // Undo brings the erased strokes back
    await page.keyboard.press("Control+z");
    await frames(page);
    expect(await count(page)).toBeGreaterThan(n0);
    expect(errors).toEqual([]);
});

test("pen: a very long stroke keeps going, and a page with a lot of writing saves and opens again", async ({ page }) => {
    test.setTimeout(150000);
    const errors = watchErrors(page);
    await unlock(page, PAGE);
    await penOn(page);
    const a = await area(page);
    const n0 = await count(page);
    // one stroke of 6000 moves going back and forth
    const long = [];
    for (let i = 0; i < 6000; i++) { const k = (i % 400) / 400, back = ((i / 400) | 0) % 2 === 1; long.push([back ? a.x1 - k * (a.x1 - a.x0) : a.x0 + k * (a.x1 - a.x0), a.y0 + 40 + Math.sin(i / 7) * 30]); }
    await drawIn(page, [long], { id: 40 });
    // eighty more shaky strokes, so the page holds well over 150 KB of writing (a page that big used to stop saving)
    const many = [];
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let s = 0; s < 80; s++) { const pts = []; for (let i = 0; i < 300; i++) pts.push([a.x0 + (i / 300) * (a.x1 - a.x0) + rnd() * 2, a.y0 + 80 + (s % 20) * 6 + rnd() * 5]); many.push(pts); }
    await drawIn(page, many, { id: 100 });
    expect(await count(page)).toBe(n0 + 81);
    // Done saves it
    await page.locator('.ink-ui:not(.ink-ui--panel) [data-i="toggle"][aria-label="Done"]').click();
    await expect.poll(() => page.evaluate(() => document.querySelector(".ink-cv--page").__ink.pending()), { timeout: 8000 }).toBe(false);
    await page.waitForTimeout(1500);
    await page.reload();
    await unlock(page, PAGE);
    await expect.poll(() => page.evaluate(() => { const c = document.querySelector(".ink-cv--page"); return c && c.__ink ? c.__ink.count() : -1; }), { timeout: 15000 }).toBe(n0 + 81);
    expect(errors).toEqual([]);
});

test("pen: a pen-up that never came, a palm on the screen and quick tool changes don't stop the pen", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, PAGE);
    await penOn(page);
    const a = await area(page);
    const n0 = await count(page);
    // a stroke whose pen-up is lost, then the next stroke: both are kept and the pen still writes
    await drawIn(page, [tick(a.x0 + 20, a.y0, 30)], { id: 60, noUp: true });
    await drawIn(page, [tick(a.x0 + 70, a.y0, 30)], { id: 61 });
    expect(await count(page)).toBe(n0 + 2);
    // The eraser end with its pen-up lost, then the pen writes again
    await drawIn(page, [[[a.x0 + 15, a.y0 + 15], [a.x0 + 25, a.y0 + 15]]], { id: 62, buttons: 32, noUp: true });
    await drawIn(page, [tick(a.x0 + 120, a.y0, 30)], { id: 63 });
    await frames(page);
    expect(await count(page)).toBe(n0 + 2);
    // (the ticks at +20 and +70, the eraser took the one at +20, then +120)
    // A palm lands first, then the pen: from then on the palm doesn't scroll the page, and the pen writes
    await page.waitForTimeout(400); // the pen has been away long enough for a touch to count
    const sy1 = await page.evaluate(([px, py, x, y]) => {
        const cv = document.querySelector(".ink-cv--page");
        const ev = (type, id, kind, xx, yy) => cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: kind, isPrimary: true, clientX: xx, clientY: yy, pressure: type === "pointerup" ? 0 : 0.6, buttons: type === "pointerup" ? 0 : 1, button: type === "pointermove" ? -1 : 0 }));
        window.__ev = ev;
        ev("pointerdown", 70, "touch", px, py);
        ev("pointerdown", 71, "pen", x, y);
        return scrollY;
    }, [a.x1 - 20, a.y1, a.x0 + 170, a.y0]);
    await page.evaluate(([px, py, x, y]) => {
        for (let i = 1; i <= 10; i++) { window.__ev("pointermove", 70, "touch", px, py - i * 12); window.__ev("pointermove", 71, "pen", x, y + i * 3); }
        window.__ev("pointerup", 71, "pen", x, y + 30);
        window.__ev("pointerup", 70, "touch", px, py - 120);
    }, [a.x1 - 20, a.y1, a.x0 + 170, a.y0]);
    expect(await page.evaluate(() => scrollY), "the palm doesn't scroll the page while the pen writes").toBe(sy1);
    expect(await count(page)).toBe(n0 + 3);
    // Quick tool changes from the keyboard: pen, highlighter, eraser, pen, each used at once
    await page.keyboard.press("h");
    await drawIn(page, [[[a.x0, a.y0 + 60], [a.x0 + 30, a.y0 + 60], [a.x0 + 60, a.y0 + 60]]], { id: 80 });
    expect(await count(page)).toBe(n0 + 4);
    await page.keyboard.press("e");
    await drawIn(page, [[[a.x0 + 30, a.y0 + 50], [a.x0 + 30, a.y0 + 70]]], { id: 81 });
    await frames(page);
    expect(await count(page), "the eraser took the highlight").toBe(n0 + 3);
    await page.keyboard.press("b");
    await drawIn(page, [tick(a.x0 + 100, a.y0, 30)], { id: 82 });
    await frames(page);
    expect(await count(page)).toBe(n0 + 4);
    expect(errors).toEqual([]);
});

test("pen: writing offline is kept, and a second tab sees it", async ({ page, context }) => {
    const errors = watchErrors(page);
    await unlock(page, PAGE);
    await penOn(page);
    const a = await area(page);
    const n0 = await count(page);
    await context.setOffline(true);
    await drawIn(page, [tick(a.x0 + 20, a.y0, 30), tick(a.x0 + 40, a.y0, 30)], { id: 90 });
    await page.locator('.ink-ui:not(.ink-ui--panel) [data-i="toggle"][aria-label="Done"]').click();
    await expect.poll(() => page.evaluate(() => document.querySelector(".ink-cv--page").__ink.pending()), { timeout: 8000 }).toBe(false);
    await page.waitForTimeout(1000);
    await context.setOffline(false);
    const two = await context.newPage();
    await unlock(two, PAGE);
    await expect.poll(() => two.evaluate(() => { const c = document.querySelector(".ink-cv--page"); return c && c.__ink ? c.__ink.count() : -1; }), { timeout: 15000 }).toBe(n0 + 2);
    await two.close();
    expect(errors).toEqual([]);
});

// The pen on the calendar's day plan (its hours scroll inside themselves and keep their own writing)
test("plan pen: many strokes, a quick eraser swipe, undo, a lost pen-up, and it all saves", async ({ page }) => {
    const errors = watchErrors(page);
    const day = "2026-11-23";
    await unlock(page, "/locked/");
    await page.goto("about:blank");
    await page.goto("/locked/#cal=d/" + day);
    await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
    await page.evaluate(async (k) => { await window.__calStore.penUpdate(k, (d) => { d.s = []; return d; }); }, day);
    await page.goto("about:blank");
    await page.goto("/locked/#cal=d/" + day);
    const tl = page.locator(".cal-tl");
    await expect(tl).toBeVisible({ timeout: 20000 });
    await tl.scrollIntoViewIfNeeded();
    const ink = tl.locator(".cal-tl__ink path");
    await expect(ink).toHaveCount(0);
    await tl.locator('[data-tl="pen"]').click();
    await page.keyboard.press("b");
    const box = await tl.locator(".cal-tl__sc").boundingBox();
    const x0 = box.x + box.width * 0.15, x1 = box.x + box.width * 0.85, y0 = box.y + Math.min(80, box.height * 0.3);
    const send = (strokes, opts = {}) => page.evaluate(([strokes, opts]) => {
        let id = opts.id;
        strokes.forEach((pts) => {
            const target = document.elementFromPoint(pts[0][0], pts[0][1]);
            const b = opts.buttons || 1;
            const ev = (type, x, y, bb, at) => (at || target).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: "pen", isPrimary: true, clientX: x, clientY: y, pressure: bb ? 0.6 : 0, buttons: bb, button: type === "pointermove" ? -1 : b === 32 ? 5 : 0 }));
            ev("pointerdown", pts[0][0], pts[0][1], b);
            for (let i = 1; i < pts.length; i++) ev("pointermove", pts[i][0], pts[i][1], b, document);
            if (!opts.noUp) ev("pointerup", pts[pts.length - 1][0], pts[pts.length - 1][1], 0, document);
            id++;
        });
    }, [strokes, opts]);
    const cols = Math.max(6, Math.min(30, Math.floor((x1 - x0) / 9))), list = [];
    for (let c = 0; c < cols; c++) list.push(tick(x0 + c * 9, y0, 14));
    await send(list, { id: 300 });
    await expect(ink).toHaveCount(cols);
    // one swipe across them, sent as two pen events far apart
    await send([[[x0 - 4, y0 + 7], [x0 + cols * 9 + 4, y0 + 7]]], { id: 400, buttons: 32 });
    await expect(ink).toHaveCount(0);
    await page.keyboard.press("Control+z");
    await expect(ink).toHaveCount(cols);
    // a stroke whose pen-up never came, then another: both are kept
    await send([tick(x0, y0 + 40, 14)], { id: 500, noUp: true });
    await send([tick(x0 + 12, y0 + 40, 14)], { id: 501 });
    await expect(ink).toHaveCount(cols + 2);
    // every change is saved
    await expect.poll(() => page.evaluate((k) => window.__calStore.penRead(k).then((d) => (d ? d.s.filter((s) => !s.del).length : -1)), day), { timeout: 8000 }).toBe(cols + 2);
    expect(errors).toEqual([]);
});
