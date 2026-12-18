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
    // on a wide screen the day's notes open beside it; closed here, they stay closed next time
    const np = page.locator(".cal-note.is-panel");
    if (await np.count()) { await np.locator('[data-a="fs-notes"]').click(); await expect(np).toHaveCount(0); }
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
    // the month's and the year's notes are as wide and as tall, with Up next beside the calendar or not
    const roomy = async (what) => {
        const n = page.locator(".cal-pnote");
        await expect(n).toBeVisible({ timeout: 20000 });
        await n.scrollIntoViewIfNeeded();
        const b = await n.boundingBox(), body = await page.locator(".cal-body").boundingBox();
        expect(b.width, what + ": as wide as the page").toBeGreaterThan(Math.min(900, body.width) * 0.6);
        expect((await n.locator("textarea").boundingBox()).height, what + ": room to write").toBeGreaterThan(150);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), what + ": nothing off the side").toBe(true);
        await expect(n.locator('[data-a="pfull"]')).toBeVisible();
    };
    for (const h of ["#cal=m/2026-12", "#cal=y/2026"]) {
        await page.goto("about:blank");
        await page.goto("/locked/" + h);
        await roomy(h);
        const ul = page.locator(".cal-bar .cal-ulbtn");
        if (await ul.isVisible()) {
            const was = await ul.getAttribute("aria-pressed");
            await ul.click();
            await expect(ul).not.toHaveAttribute("aria-pressed", was);
            await roomy(h + " with Up next " + (was === "true" ? "closed" : "open"));
            await ul.click();
        }
    }
    expect(errors).toEqual([]);
});

// One tap from the calendar's bar into full screen; the day's notes slide in from the side and the day's pages open
// without leaving full screen; the pen writes on the pages there and the writing stays with the day
const cink = (page, f) => page.evaluate((f) => { const c = [...document.querySelectorAll(".ink-cv:not(.ink-cv--panel)")].find((x) => x.isConnected && x.__ink); return c ? c.__ink[f]() : null; }, f);
test("full screen in one tap, the notes from the side, the day's pages, Esc back step by step", async ({ page }) => {
    const errors = watchErrors(page);
    const day = "2026-11-25";
    const tl = await openDay(page, day);
    const vp = page.viewportSize();
    await page.evaluate(() => window.scrollTo(0, 0));
    const fs = page.locator(".cal-bar .cal-fsbtn");
    await expect(fs).toBeVisible();
    await fs.click();
    await expect(tl).toHaveClass(/is-full/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "the bar still fits").toBe(true);
    // the notes: open beside the plan on a wide screen, and on any screen from the tab on the side
    const note = page.locator(".cal-note.is-panel");
    if (vp.width >= 1000) await expect(note).toBeVisible();
    else {
        await expect(note).toHaveCount(0);
        await page.locator(".cal-nhandle").click();
    }
    await expect(note).toBeVisible();
    // measured once it has slid in
    await page.waitForFunction(() => { const n = document.querySelector(".cal-note.is-panel"); return n && !n.getAnimations().some((x) => x.playState === "running"); });
    const nb = await note.boundingBox();
    expect(nb.x, "inside the window").toBeGreaterThanOrEqual(-1);
    expect(nb.x + nb.width).toBeLessThanOrEqual(vp.width + 1);
    expect(nb.height, "tall enough to write in").toBeGreaterThan(vp.height * 0.4);
    if (vp.width >= 1000) {
        const g = await tl.locator(".cal-tl__g").boundingBox();
        expect(g.x + g.width, "beside the plan on a wide screen").toBeLessThanOrEqual(nb.x + 2);
    }
    const ta = note.locator("textarea");
    await ta.click();
    await page.keyboard.type("Bring the Lyon map");
    await expect(ta).toHaveValue(/Bring the Lyon map/);
    // Esc closes the notes first, the plan stays full screen
    await page.keyboard.press("Escape");
    await expect(page.locator(".cal-note.is-panel")).toHaveCount(0);
    await expect(tl).toHaveClass(/is-full/);
    await expect(page.locator(".cal-nhandle")).toBeVisible();
    // the day's pages full screen: the rest of the day put away, as wide as the page
    await tl.locator('[data-tl-a="pages"]').click();
    await expect(page.locator(".cal.is-fspg")).toHaveCount(1);
    await expect(page.locator(".cal-fspg")).toBeVisible();
    await expect(page.locator(".cal-tl.is-full")).toHaveCount(0);
    await expect(page.locator(".cal-bar")).toBeHidden();
    await expect(page.locator(".cal-pages")).toBeVisible();
    const sh = await page.locator(".cal-sheet").boundingBox();
    expect(sh.width, "the pages as wide as the window").toBeGreaterThan(vp.width * 0.8 - 40);
    // write on the page with the pen
    const c0 = (await cink(page, "count")) || 0;
    await page.locator(".ink-fab").filter({ visible: true }).first().click();
    await expect.poll(() => cink(page, "on")).toBe(true);
    const bar = await page.locator(".cal-fspg").boundingBox();
    const y0 = Math.round(Math.max(bar.y + bar.height + 80, sh.y + 80)), x0 = Math.round(sh.x + sh.width * 0.3);
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + i * 10, y0 + (i % 3) * 5);
    await page.mouse.up();
    await expect.poll(() => cink(page, "count")).toBe(c0 + 1);
    // the notes from the pages too
    await page.locator(".cal-nhandle").click();
    await expect(page.locator(".cal-note.is-panel")).toBeVisible();
    await page.locator('.cal-note.is-panel [data-a="fs-notes"]').click();
    await expect(page.locator(".cal-note.is-panel")).toHaveCount(0);
    // back to the plan, and Esc out of everything
    await page.locator('.cal-fspg [data-a="fs-plan"]').click();
    await expect(page.locator(".cal-tl.is-full")).toHaveCount(1);
    await expect(page.locator(".cal.is-fspg")).toHaveCount(0);
    await page.locator('[data-tl="pen"]').click(); // pen off, so keys reach the calendar
    await expect.poll(() => cink(page, "on")).toBe(false);
    await page.keyboard.press("Escape");
    await expect(page.locator(".cal-tl.is-full")).toHaveCount(0);
    await expect(page.locator(".cal-bar")).toBeVisible();
    await expect(page.locator(".cal-nhandle")).toHaveCount(0);
    // F opens it again, and it is remembered: the day opens full screen until it is closed
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press("f");
    await expect(page.locator(".cal-tl.is-full")).toHaveCount(1);
    await page.waitForTimeout(300);
    await page.goto("about:blank");
    await page.goto("/locked/#cal=d/" + day);
    await expect(page.locator(".cal-tl.is-full")).toHaveCount(1, { timeout: 20000 });
    await expect(page.locator(".cal-note.is-panel"), "closed last time, so closed now").toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(".cal-tl.is-full")).toHaveCount(0);
    // the notes and the writing are kept with that day
    await page.waitForTimeout(1500);
    await page.goto("about:blank");
    await page.goto("/locked/#cal=d/" + day);
    await expect(page.locator(".cal-note textarea")).toHaveValue(/Bring the Lyon map/, { timeout: 20000 });
    await expect.poll(() => cink(page, "count"), { timeout: 15000 }).toBe(c0 + 1);
    expect(errors).toEqual([]);
});
