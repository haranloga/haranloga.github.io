// Full screen on the calendar: the day plan's hours and the notes of the week. The hours fill the window, the pen and the
// eraser work there as they do in the page, the writing stays with that day and on the same hour, and the notes box is
// as wide as the page with room to write.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

const tick = (x, y, h) => Array.from({ length: 8 }, (_, i) => [x, y + (h * i) / 7]);
// pen events sent where the pen would touch: down on what is under it, moves and up on the document
const send = (page, strokes, opts = {}) => page.evaluate(([strokes, opts]) => {
    let id = opts.id;
    strokes.forEach((pts) => {
        const target = document.elementFromPoint(pts[0][0], pts[0][1]);
        const b = opts.buttons || 1;
        const ev = (type, x, y, bb, at) => (at || target).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: "pen", isPrimary: true, clientX: x, clientY: y, pressure: bb ? 0.6 : 0, buttons: bb, button: type === "pointermove" ? -1 : b === 32 ? 5 : 0 }));
        ev("pointerdown", pts[0][0], pts[0][1], b);
        for (let i = 1; i < pts.length; i++) ev("pointermove", pts[i][0], pts[i][1], b, document);
        ev("pointerup", pts[pts.length - 1][0], pts[pts.length - 1][1], 0, document);
        id++;
    });
}, [strokes, opts]);

async function openDay(page, day) {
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
    return tl;
}
// where the first path sits, measured from the top of the hours (so the same hour, however far the box is scrolled)
const firstAt = (page) => page.evaluate(() => {
    const g = document.querySelector(".cal-tl__g"), p = document.querySelector(".cal-tl__ink path");
    if (!g || !p) return null;
    const a = g.getBoundingClientRect(), b = p.getBoundingClientRect();
    return [Math.round(b.left - a.left), Math.round(b.top - a.top), Math.round(b.height)];
});

test("plan full screen: fills the window, the pen and eraser work there, and the writing stays on its hour", async ({ page }) => {
    const errors = watchErrors(page);
    const day = "2026-11-24";
    const tl = await openDay(page, day);
    const small = await tl.locator(".cal-tl__sc").boundingBox();
    await tl.locator('[data-tl="full"]').click();
    await expect(tl).toHaveClass(/is-full/);
    const vp = page.viewportSize();
    const full = await tl.boundingBox();
    expect(full.y, "under the site's header").toBeLessThan(80);
    expect(full.x + full.width, "inside the window").toBeLessThanOrEqual(vp.width + 1);
    const sc = await tl.locator(".cal-tl__sc").boundingBox();
    expect(sc.height, "the hours are much taller than in the page").toBeGreaterThan(Math.max(small.height + 100, vp.height * 0.45));
    expect(Math.abs(sc.width - small.width), "as wide as in the page, so writing stays on its hour").toBeLessThan(24);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "nothing runs off the side").toBe(true);
    // the pen on, three short lines in the hours, the eraser takes the first
    await tl.locator('[data-tl="pen"]').click();
    await page.keyboard.press("b");
    const ink = tl.locator(".cal-tl__ink path");
    const x0 = sc.x + sc.width * 0.3, y0 = sc.y + sc.height * 0.4;
    await send(page, [tick(x0, y0, 20), tick(x0 + 40, y0, 20), tick(x0 + 80, y0, 20)], { id: 300 });
    await expect(ink).toHaveCount(3);
    await send(page, [[[x0 - 6, y0 + 10], [x0 + 6, y0 + 10]]], { id: 400, buttons: 32 });
    await expect(ink).toHaveCount(2);
    await page.keyboard.press("Control+z");
    await expect(ink).toHaveCount(3);
    const at = await firstAt(page);
    // the button closes it: the writing is still there, at the same place in the hours, and saved with this day
    await tl.locator('[data-tl="pen"]').click();
    await tl.locator('[data-tl="full"]').click();
    await expect(tl).not.toHaveClass(/is-full/);
    await expect(ink).toHaveCount(3);
    const at2 = await firstAt(page);
    expect(Math.abs(at2[1] - at[1]), "the same hour").toBeLessThan(4);
    expect(Math.abs(at2[2] - at[2]), "the same size").toBeLessThan(3);
    await expect.poll(() => page.evaluate((k) => window.__calStore.penRead(k).then((d) => (d ? d.s.filter((s) => !s.del).length : -1)), day), { timeout: 8000 }).toBe(3);
    // open again, then turn the screen round: it still fits; Esc closes it
    await tl.locator('[data-tl="full"]').click();
    await expect(tl).toHaveClass(/is-full/);
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await page.waitForTimeout(300);
    const turned = await tl.boundingBox();
    expect(turned.x + turned.width).toBeLessThanOrEqual(vp.height + 1);
    expect(turned.y + turned.height).toBeLessThanOrEqual(vp.width + 1);
    await expect(ink).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(tl).not.toHaveClass(/is-full/);
    await page.setViewportSize(vp);
    expect(errors).toEqual([]);
});

test("week notes: as wide as the page, tall enough to write in, full screen, and the week's hours show", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await page.goto("about:blank");
    await page.goto("/locked/#cal=w/2026-12-14");
    const note = page.locator(".cal-pnote");
    await expect(note).toBeVisible({ timeout: 20000 });
    const vp = page.viewportSize();
    // the week grid has its hours, not only the all-day row
    const body = await page.locator(".cal-wg__body").boundingBox();
    expect(body && body.height, "the week's hours").toBeGreaterThan(300);
    await note.scrollIntoViewIfNeeded();
    const nb = await note.boundingBox();
    const main = await page.locator(".cal").boundingBox();
    expect(nb.width, "as wide as the page (up to 900 px)").toBeGreaterThan(Math.min(900, main.width) * 0.6);
    const ta = note.locator("textarea");
    expect((await ta.boundingBox()).height, "room to write").toBeGreaterThan(150);
    // full screen: the same box over the window, typing goes in and stays
    await note.locator('[data-a="pfull"]').click();
    await expect(note).toHaveClass(/is-full/);
    const fb = await note.boundingBox();
    expect(fb.x + fb.width).toBeLessThanOrEqual(vp.width + 1);
    expect((await ta.boundingBox()).height, "most of the window").toBeGreaterThan(vp.height * 0.45);
    await ta.click();
    await page.keyboard.type("Plan for Perth");
    await expect(ta).toHaveValue(/Plan for Perth/);
    await page.keyboard.press("Escape");
    await expect(note).not.toHaveClass(/is-full/);
    await expect(ta).toHaveValue(/Plan for Perth/);
    // the button opens and closes it too
    await note.locator('[data-a="pfull"]').click();
    await expect(note).toHaveClass(/is-full/);
    await note.locator('[data-a="pfull"]').click();
    await expect(note).not.toHaveClass(/is-full/);
    // what was typed is saved with that week
    await page.waitForTimeout(1500);
    await page.goto("about:blank");
    await page.goto("/locked/#cal=w/2026-12-14");
    await expect(page.locator(".cal-pnote textarea")).toHaveValue(/Plan for Perth/, { timeout: 20000 });
    expect(errors).toEqual([]);
});
