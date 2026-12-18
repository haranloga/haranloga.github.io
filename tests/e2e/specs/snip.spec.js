// Snip: drag a box round ink (pen and highlighter) and notes, copy or cut it, and paste it on another page. Checked:
// across pen marks and highlights, onto a page of another size, offline, undo and redo after a paste, pasting twice, a
// large selection, and pasted ink saved like ink written by hand (it is there after a reload).
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

const A = "/locked/test-book/01-chapter-1/", B = "/locked/test-book/02-chapter-2/";
const sel = ".ink-ui:not(.ink-ui--panel)";
const ink = (page, f) => page.evaluate((f) => { const c = document.querySelector(".ink-cv--page"); return c && c.__ink ? c.__ink[f]() : null; }, f);

async function penOn(page) {
    // the pen may still be on from the page before
    await page.waitForFunction(() => { const c = document.querySelector(".ink-cv--page"); return c && c.__ink; });
    if (await ink(page, "on")) return;
    await page.locator(`${sel} .ink-fab`).click();
    await page.waitForFunction(() => { const c = document.querySelector(".ink-cv--page"); return c && c.__ink && c.__ink.on(); });
}
const area = (page) => page.evaluate(() => {
    const c = document.querySelector("[data-locked-content]").getBoundingClientRect();
    const x0 = Math.max(8, c.left + 10), x1 = Math.min(innerWidth - 8, c.right - 10);
    return { x0, x1, y0: Math.round(innerHeight * 0.3), y1: Math.round(innerHeight * 0.6) };
});
// pen events on the writing layer; opts.box: a Snip box (down, one move to the far corner, up)
function pen(page, strokes, id0 = 20) {
    return page.evaluate(([strokes, id0]) => {
        const cv = document.querySelector(".ink-cv--page");
        let id = id0;
        strokes.forEach((pts) => {
            const ev = (type, x, y, b) => cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: "pen", isPrimary: true, clientX: x, clientY: y, pressure: b ? 0.6 : 0, buttons: b, button: type === "pointermove" ? -1 : 0 }));
            ev("pointerdown", pts[0][0], pts[0][1], 1);
            for (let i = 1; i < pts.length; i++) ev("pointermove", pts[i][0], pts[i][1], 1);
            ev("pointerup", pts[pts.length - 1][0], pts[pts.length - 1][1], 0);
            id++;
        });
    }, [strokes, id0]);
}
const line = (x0, y0, x1, y1, n = 10) => Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * i) / (n - 1), y0 + ((y1 - y0) * i) / (n - 1)]);
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))));
const saved = async (page) => { await expect.poll(() => ink(page, "pending"), { timeout: 8000 }).toBe(false); await page.waitForTimeout(600); };

test("snip: copy pen and highlighter marks, paste on another page twice, undo, redo, kept after a reload", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, A);
    await penOn(page);
    const a = await area(page);
    // two pen strokes and a highlight across them
    await page.keyboard.press("b");
    await pen(page, [line(a.x0 + 10, a.y0, a.x0 + 10, a.y0 + 60), line(a.x0 + 50, a.y0, a.x0 + 50, a.y0 + 60)], 30);
    await page.keyboard.press("h");
    await pen(page, [line(a.x0, a.y0 + 30, a.x0 + 70, a.y0 + 30)], 40);
    const nA = await ink(page, "count");
    expect(nA).toBeGreaterThanOrEqual(3);
    // Snip: a box round all three
    await page.locator(`${sel} [data-tool="snip"]`).click();
    await pen(page, [[[a.x0 - 8, a.y0 - 8], [a.x0 + 90, a.y0 + 70]]], 50);
    await frames(page);
    expect(await ink(page, "picked")).toBe(3);
    await expect(page.locator(`${sel} [data-i="selcopy"]`)).toBeVisible();
    await page.locator(`${sel} [data-i="selcopy"]`).click();
    await expect(page.locator(`${sel} [data-i="paste"]`)).toBeVisible();
    await saved(page);

    // Another page: Paste puts the three there, picked so they can be dragged into place
    await unlock(page, B);
    await page.waitForFunction(() => { const c = document.querySelector(".ink-cv--page"); return c && c.__ink; });
    await penOn(page);
    const n0 = await ink(page, "count");
    await expect(page.locator(`${sel} [data-i="paste"]`)).toBeVisible();
    await page.locator(`${sel} [data-i="paste"]`).click();
    await expect.poll(() => ink(page, "count")).toBe(n0 + 3);
    expect(await ink(page, "picked")).toBe(3);
    const b1 = await ink(page, "selBox");
    // Paste again: a second copy, a little lower and to the right of the first
    await page.locator(`${sel} [data-i="paste"]`).click();
    await expect.poll(() => ink(page, "count")).toBe(n0 + 6);
    const b2 = await ink(page, "selBox");
    expect(b2[1]).toBeGreaterThan(b1[1]);
    // Undo takes the second copy away, redo puts it back
    await page.keyboard.press("Control+z");
    await expect.poll(() => ink(page, "count")).toBe(n0 + 3);
    await page.keyboard.press("Control+Shift+z");
    await expect.poll(() => ink(page, "count")).toBe(n0 + 6);
    // Drag the pasted copy somewhere else: it moves like any selection
    await page.evaluate(([x, y]) => {
        const cv = document.querySelector(".ink-cv--page");
        const ev = (type, xx, yy, b) => cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 77, pointerType: "pen", isPrimary: true, clientX: xx, clientY: yy, buttons: b, button: type === "pointermove" ? -1 : 0 }));
        ev("pointerdown", x, y, 1); ev("pointermove", x + 5, y + 40, 1); ev("pointerup", x + 5, y + 40, 0);
    }, [(b2[0] + b2[2]) / 2, (b2[1] + b2[3]) / 2]);
    await frames(page);
    const b3 = await ink(page, "selBox");
    expect(b3[1]).toBeGreaterThan(b2[1] + 20);
    // Done saves the pasted ink like any other, and it is there after a reload
    await page.locator(`${sel} [data-i="toggle"][aria-label="Done"]`).click();
    await saved(page);
    await unlock(page, B);
    await page.waitForFunction(() => { const c = document.querySelector(".ink-cv--page"); return c && c.__ink; });
    await expect.poll(() => ink(page, "count"), { timeout: 15000 }).toBe(n0 + 6);
    expect(errors).toEqual([]);
});

test("snip: cut takes the ink away (undo brings it back), a sticky note comes along, paste works offline", async ({ page, context }) => {
    const errors = watchErrors(page);
    await unlock(page, A);
    await penOn(page);
    const a = await area(page);
    await page.keyboard.press("b");
    await pen(page, [line(a.x0 + 10, a.y0, a.x0 + 60, a.y0 + 20)], 30);
    // a sticky note in the same place
    await page.keyboard.press("t");
    await page.evaluate(([x, y]) => {
        const cv = document.querySelector(".ink-cv--page");
        const ev = (type, b) => cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 31, pointerType: "pen", isPrimary: true, clientX: x, clientY: y, buttons: b, button: 0 }));
        ev("pointerdown", 1); ev("pointerup", 0);
    }, [a.x0 + 20, a.y0 + 30]);
    await page.keyboard.type("Lyon in spring");
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.waitForTimeout(700); // the note's words are saved
    const n0 = await ink(page, "count"), m0 = await ink(page, "notes");
    expect(m0).toBeGreaterThanOrEqual(1);
    await page.keyboard.press("s");
    // the box round the stroke and the note where it shows on screen
    const nr = await page.evaluate(() => { const r = [...document.querySelectorAll(".ink-note")].pop().getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
    const bx = [Math.min(a.x0 - 6, nr[0] - 6), Math.min(a.y0 - 6, nr[1] - 6), Math.max(a.x0 + 90, nr[0] + 50), Math.max(a.y0 + 40, nr[1] + 40)];
    await pen(page, [[[bx[0], bx[1]], [bx[2], bx[3]]]], 50);
    await frames(page);
    const got = await ink(page, "picked");
    if (got !== 2) console.log("SNIP note", JSON.stringify({ a, nr, bx, got, sel: await ink(page, "selBox"), on: await ink(page, "on"), tool: await page.evaluate(() => { const b = document.querySelector('.ink-ui:not(.ink-ui--panel) [data-tool][aria-pressed="true"]'); return b && b.dataset.tool; }), active: await page.evaluate(() => document.activeElement && document.activeElement.className) }));
    expect(got).toBe(2);
    await page.locator(`${sel} [data-i="selcut"]`).click();
    await expect.poll(() => ink(page, "count")).toBe(n0 - 1);
    expect(await ink(page, "notes")).toBe(m0 - 1);
    await page.keyboard.press("Control+z");
    await expect.poll(() => ink(page, "count")).toBe(n0);
    expect(await ink(page, "notes")).toBe(m0);
    await page.keyboard.press("Control+Shift+z");
    await expect.poll(() => ink(page, "count")).toBe(n0 - 1);
    await page.locator(`${sel} [data-i="toggle"][aria-label="Done"]`).click();
    await saved(page);

    // Offline, on another page: Ctrl+V pastes the stroke and the note
    await unlock(page, B);
    await page.waitForFunction(() => { const c = document.querySelector(".ink-cv--page"); return c && c.__ink; });
    await context.setOffline(true);
    await penOn(page);
    const k0 = await ink(page, "count"), j0 = await ink(page, "notes");
    await page.keyboard.press("Control+v");
    await expect.poll(() => ink(page, "count")).toBe(k0 + 1);
    expect(await ink(page, "notes")).toBe(j0 + 1);
    await expect(page.locator(".ink-note.is-sel textarea")).toHaveValue("Lyon in spring");
    await page.locator(`${sel} [data-i="toggle"][aria-label="Done"]`).click();
    await saved(page);
    await context.setOffline(false);
    expect(errors).toEqual([]);
});

test("snip: a large selection copies and pastes quickly, and fits a narrower page", async ({ page }, testInfo) => {
    test.setTimeout(150000);
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await unlock(page, A);
    await penOn(page);
    const a = await area(page);
    await page.keyboard.press("b");
    // 400 short strokes in a block
    const list = [];
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) list.push(line(a.x0 + c * 30, a.y0 + r * 10, a.x0 + c * 30 + 8, a.y0 + r * 10 + 6, 6));
    await pen(page, list, 100);
    await page.keyboard.press("s");
    await pen(page, [[[a.x0 - 6, a.y0 - 6], [a.x0 + 20 * 30 + 10, a.y0 + 20 * 10 + 10]]], 900);
    await frames(page);
    expect(await ink(page, "picked")).toBe(400);
    const t0 = Date.now();
    await page.keyboard.press("Control+c");
    await expect(page.locator(`${sel} [data-i="paste"]`)).toBeVisible();
    await page.locator(`${sel} [data-i="toggle"][aria-label="Done"]`).click();
    await saved(page);
    // a phone-sized window: the copy is made smaller to fit the page
    await page.setViewportSize({ width: 360, height: 760 });
    await unlock(page, B);
    await page.waitForFunction(() => { const c = document.querySelector(".ink-cv--page"); return c && c.__ink; });
    await penOn(page);
    const n0 = await ink(page, "count");
    await page.locator(`${sel} [data-i="paste"]`).click();
    await expect.poll(() => ink(page, "count"), { timeout: 15000 }).toBe(n0 + 400);
    console.log(`SNIP ${testInfo.project.name} 400 strokes copy+paste=${Date.now() - t0}ms`);
    const bx = await ink(page, "selBox"), pg = await ink(page, "page");
    expect(bx[0]).toBeGreaterThanOrEqual(pg[0] - 10);
    expect(bx[2]).toBeLessThanOrEqual(pg[1] + 10);
    expect(errors).toEqual([]);
});

// The calendar's pages have the same pen: what is copied on a page of a book pastes on the calendar, and ink circled
// there with Select (not only Snip) copies back to a book
const cink = (page, f) => page.evaluate((f) => { const c = [...document.querySelectorAll(".ink-cv:not(.ink-cv--panel)")].find((x) => x.isConnected && x.__ink); return c ? c.__ink[f]() : null; }, f);
const calOpen = async (page, hash) => {
    await page.goto("about:blank");
    await page.goto("/locked/" + hash);
    await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
    await page.waitForFunction(() => [...document.querySelectorAll(".ink-cv:not(.ink-cv--panel)")].some((x) => x.isConnected && x.__ink));
};
test("snip: copy on a book page, paste on the calendar, circle it there with Select, copy it back to a book", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, A);
    await penOn(page);
    const a = await area(page);
    await page.keyboard.press("b");
    await pen(page, [line(a.x0 + 10, a.y0, a.x0 + 10, a.y0 + 50), line(a.x0 + 40, a.y0, a.x0 + 40, a.y0 + 50), line(a.x0, a.y0 + 25, a.x0 + 60, a.y0 + 25)], 30);
    await page.keyboard.press("s");
    await pen(page, [[[a.x0 - 8, a.y0 - 8], [a.x0 + 80, a.y0 + 60]]], 50);
    await frames(page);
    expect(await ink(page, "picked")).toBe(3);
    await page.locator(`${sel} [data-i="selcopy"]`).click();
    await page.locator(`${sel} [data-i="toggle"][aria-label="Done"]`).click();
    await saved(page);

    // the calendar's month page: Paste is there once the pen is on
    await calOpen(page, "#cal=m/2027-03");
    if (!(await cink(page, "on"))) await page.locator(".ink-fab").filter({ visible: true }).first().click();
    await expect.poll(() => cink(page, "on")).toBe(true);
    const c0 = await cink(page, "count");
    const paste = page.locator(`${sel} [data-i="paste"]`).filter({ visible: true });
    await expect(paste).toBeVisible();
    await paste.click();
    await expect.poll(() => cink(page, "count")).toBe(c0 + 3);
    const bb = await cink(page, "selBox");
    await page.locator(`${sel} [data-i="toggle"][aria-label="Done"]`).filter({ visible: true }).click();
    await expect.poll(() => cink(page, "pending"), { timeout: 8000 }).toBe(false);
    await page.waitForTimeout(600);

    // kept with that month after a reload
    await calOpen(page, "#cal=m/2027-03");
    await expect.poll(() => cink(page, "count"), { timeout: 15000 }).toBe(c0 + 3);
    if (!(await cink(page, "on"))) await page.locator(".ink-fab").filter({ visible: true }).first().click();
    await expect.poll(() => cink(page, "on")).toBe(true);
    // Select (the circling tool) picks it, and Copy is right there
    await page.keyboard.press("l");
    const m = 14, poly = [[bb[0] - m, bb[1] - m], [bb[2] + m, bb[1] - m], [bb[2] + m, bb[3] + m], [bb[0] - m, bb[3] + m], [bb[0] - m, bb[1] - m + 2]];
    const pts = [];
    for (let i = 0; i < poly.length - 1; i++) for (let j = 0; j < 8; j++) pts.push([poly[i][0] + ((poly[i + 1][0] - poly[i][0]) * j) / 8, poly[i][1] + ((poly[i + 1][1] - poly[i][1]) * j) / 8]);
    pts.push(poly[poly.length - 1]);
    await page.evaluate((pts) => {
        const cv = [...document.querySelectorAll(".ink-cv:not(.ink-cv--panel)")].find((x) => x.isConnected && x.__ink);
        const ev = (type, x, y, b) => cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 61, pointerType: "pen", isPrimary: true, clientX: x, clientY: y, pressure: b ? 0.6 : 0, buttons: b, button: 0 }));
        ev("pointerdown", pts[0][0], pts[0][1], 1);
        for (let i = 1; i < pts.length; i++) ev("pointermove", pts[i][0], pts[i][1], 1);
        ev("pointerup", pts[pts.length - 1][0], pts[pts.length - 1][1], 0);
    }, pts);
    await frames(page);
    expect(await cink(page, "picked")).toBe(3);
    const copy = page.locator(`${sel} [data-i="selcopy"]`).filter({ visible: true });
    await expect(copy).toBeVisible();
    await copy.click();
    await page.locator(`${sel} [data-i="toggle"][aria-label="Done"]`).filter({ visible: true }).click();
    await page.waitForTimeout(600);

    // back on a book page: Paste puts the three strokes there
    await unlock(page, B);
    await penOn(page);
    const n0 = await ink(page, "count");
    await page.locator(`${sel} [data-i="paste"]`).click();
    await expect.poll(() => ink(page, "count")).toBe(n0 + 3);
    expect(errors).toEqual([]);
});
