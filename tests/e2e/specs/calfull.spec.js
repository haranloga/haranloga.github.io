// Full screen on the calendar: the day's full screen (one bar with the day, Plan, Notes and Pages) and the notes of the
// week. The hours fill the window, the pen and the eraser work there as they do in the page, the writing stays with that
// day and on the same hour, the pages' writing stays on its page, and the notes box is as wide as the page.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, shots, isTouch, expectFits } = require("./helpers");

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

const focus = (page) => page.locator(".cal.is-focus");
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

test("plan full screen: fills the window, the pen and eraser work there, and the writing stays on its hour", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const day = "2026-11-24";
    const tl = await openDay(page, day);
    const small = await tl.locator(".cal-tl__sc").boundingBox();
    await tl.locator('[data-tl="full"]').click();
    await expect(page.locator('.cal.is-focus[data-fm="plan"]')).toHaveCount(1);
    const bar = page.locator(".cal-fbar");
    await expect(bar).toBeVisible();
    await expect(bar.locator('[data-fmb="plan"]')).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".cal-bar")).toBeHidden();
    await page.waitForTimeout(250);
    const vp = page.viewportSize();
    const bb = await bar.boundingBox();
    expect(bb.y, "the bar sits under the site's header").toBeLessThan(80);
    const full = await tl.boundingBox();
    expect(full.y, "the plan right under the bar").toBeLessThan(bb.y + bb.height + 30);
    expect(full.x + full.width, "inside the window").toBeLessThanOrEqual(vp.width + 1);
    expect(full.y + full.height, "the plan ends inside the window").toBeLessThanOrEqual(vp.height + 1);
    const sc = await tl.locator(".cal-tl__sc").boundingBox();
    expect(sc.height, "the hours are much taller than in the page").toBeGreaterThan(Math.max(small.height + 100, vp.height * 0.45));
    if (vp.width >= 1000) expect(Math.abs(sc.width - small.width), "as wide as in the page, so writing stays on its hour").toBeLessThan(24);
    expect(await fits(page), "nothing runs off the side").toBe(true);
    // on a wide screen the day's notes sit beside the plan
    if (vp.width >= 1000) {
        const nb = await page.locator(".cal-note").boundingBox();
        expect(nb.x, "beside the plan").toBeGreaterThanOrEqual(sc.x + sc.width - 2);
        expect(nb.x + nb.width).toBeLessThanOrEqual(vp.width + 1);
    } else await expect(page.locator(".cal-note")).toBeHidden();
    // the page and its writing are put away while the plan is full screen
    await expect(page.locator(".cal-frame--paper")).toBeHidden();
    await shots(page, testInfo, "day-focus-plan");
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
    // the bar's close button closes it: the writing is still there, at the same place in the hours, and saved with this day
    await tl.locator('[data-tl="pen"]').click();
    await bar.locator('[data-a="fs-close"]').click();
    await expect(focus(page)).toHaveCount(0);
    await expect(page.locator(".cal-fbar")).toHaveCount(0);
    await expect(page.locator(".cal-bar")).toBeVisible();
    await expect(ink).toHaveCount(3);
    const at2 = await firstAt(page);
    expect(Math.abs(at2[1] - at[1]), "the same hour").toBeLessThan(4);
    if (vp.width >= 1000) expect(Math.abs(at2[2] - at[2]), "the same size").toBeLessThan(3);
    await expect.poll(() => page.evaluate((k) => window.__calStore.penRead(k).then((d) => (d ? d.s.filter((s) => !s.del).length : -1)), day), { timeout: 8000 }).toBe(3);
    // open again, then turn the screen round: it still fits; Esc closes it
    await tl.locator('[data-tl="full"]').click();
    await expect(focus(page)).toHaveCount(1);
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await page.waitForTimeout(400);
    const turned = await tl.boundingBox();
    expect(turned.x + turned.width).toBeLessThanOrEqual(vp.height + 1);
    expect(turned.y + turned.height).toBeLessThanOrEqual(vp.width + 1);
    expect(await fits(page)).toBe(true);
    await expect(ink).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(focus(page)).toHaveCount(0);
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

// The calendar's bar opens the full screen in one tap; Plan, Notes and Pages switch in place, and so do the keys 1, 2 and
// 3; the bar moves between days; the pen writes on the pages there and the writing stays with the day
const cink = (page, f) => page.evaluate((f) => { const c = [...document.querySelectorAll(".ink-cv:not(.ink-cv--panel)")].find((x) => x.isConnected && x.__ink); return c ? c.__ink[f]() : null; }, f);
test("full screen in one tap: Plan, Notes and Pages switch in place, days move, Esc closes", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const day = "2026-11-25";
    await openDay(page, day);
    await page.evaluate(() => localStorage.removeItem("cal-fs"));
    const vp = page.viewportSize();
    await page.evaluate(() => window.scrollTo(0, 0));
    const fs = page.locator(".cal-bar .cal-fsbtn");
    await expect(fs).toBeVisible();
    await fs.click();
    await expect(page.locator('.cal.is-focus[data-fm="plan"]')).toHaveCount(1);
    const bar = page.locator(".cal-fbar");
    expect(await fits(page), "the bar fits").toBe(true);
    const bb = await bar.boundingBox();
    expect(bb.x + bb.width).toBeLessThanOrEqual(vp.width + 1);
    for (const m of ["plan", "notes", "pages"]) await expect(bar.locator(`[data-fmb="${m}"]`)).toBeVisible();
    // Notes: the to-do list and the notes, the notes box filling the window
    await bar.locator('[data-fmb="notes"]').click();
    await expect(page.locator('.cal.is-focus[data-fm="notes"]')).toHaveCount(1);
    await expect(page.locator(".cal-tl")).toBeHidden();
    await expect(page.locator(".cal-todo")).toBeVisible();
    const ta = page.locator(".cal-note textarea");
    await expect(ta).toBeVisible();
    await page.waitForTimeout(200);
    const tb = await ta.boundingBox();
    expect(tb.height, "tall enough to write in").toBeGreaterThan(vp.height * 0.3);
    expect(tb.y + tb.height, "inside the window").toBeLessThanOrEqual(vp.height + 1);
    expect(tb.x + tb.width).toBeLessThanOrEqual(vp.width + 1);
    await ta.click();
    await page.keyboard.type("Bring the Lyon map");
    await expect(ta).toHaveValue(/Bring the Lyon map/);
    await shots(page, testInfo, "day-focus-notes");
    // Pages: the rest of the day put away, as wide as the window
    await bar.locator('[data-fmb="pages"]').click();
    await expect(page.locator('.cal.is-focus[data-fm="pages"]')).toHaveCount(1);
    await expect(page.locator(".cal-note")).toBeHidden();
    await expect(page.locator(".cal-pages")).toBeVisible();
    const sh = await page.locator(".cal-sheet").boundingBox();
    expect(sh.width, "the pages as wide as the window").toBeGreaterThan(vp.width * 0.8 - 40);
    expect(await fits(page)).toBe(true);
    await shots(page, testInfo, "day-focus-pages");
    // write on the page with the pen
    const c0 = (await cink(page, "count")) || 0;
    await page.locator(".ink-fab").filter({ visible: true }).first().click();
    await expect.poll(() => cink(page, "on")).toBe(true);
    const b2 = await bar.boundingBox();
    const y0 = Math.round(Math.max(b2.y + b2.height + 80, sh.y + 80)), x0 = Math.round(sh.x + sh.width * 0.3);
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + i * 10, y0 + (i % 3) * 5);
    await page.mouse.up();
    await expect.poll(() => cink(page, "count")).toBe(c0 + 1);
    await page.locator(".ink-done").filter({ visible: true }).first().click();
    await expect.poll(() => cink(page, "on")).toBe(false);
    // the page's writing is put away while the plan is shown, and back with the pages
    await bar.locator('[data-fmb="plan"]').click();
    await expect.poll(() => page.evaluate(() => { const c = [...document.querySelectorAll(".ink-cv")].find((x) => x.isConnected && x.__ink); return c ? getComputedStyle(c).visibility : ""; })).toBe("hidden");
    await bar.locator('[data-fmb="pages"]').click();
    await expect.poll(() => page.evaluate(() => { const c = [...document.querySelectorAll(".ink-cv")].find((x) => x.isConnected && x.__ink); return c ? getComputedStyle(c).visibility : ""; })).toBe("visible");
    // the keys switch too
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press("2");
    await expect(page.locator('.cal.is-focus[data-fm="notes"]')).toHaveCount(1);
    await page.keyboard.press("1");
    await expect(page.locator('.cal.is-focus[data-fm="plan"]')).toHaveCount(1);
    // the bar moves to the next day and back, staying full screen, and Today comes back to today
    await bar.locator('[data-a="next"]').click();
    await page.waitForFunction(() => location.hash === "#cal=d/2026-11-26");
    await expect(page.locator('.cal.is-focus[data-fm="plan"]')).toHaveCount(1);
    await expect(bar.locator(".cal-fbar__day b")).toContainText("26");
    await bar.locator('[data-a="prev"]').click();
    await page.waitForFunction((k) => location.hash === "#cal=d/" + k, day);
    await bar.locator(".cal-fbar__today").click();
    await page.waitForFunction(() => { const n = new Date(); return location.hash === "#cal=d/" + n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0"); });
    await expect(page.locator(".cal.is-focus")).toHaveCount(1);
    await expect(bar.locator(".cal-fbar__today")).toHaveCount(0);
    await page.goto("about:blank");
    await page.goto("/locked/#cal=d/" + day);
    // a reload (and the Calendar tab) opens the usual day page, never the full screen
    await expect(page.locator(".cal-bar")).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(600);
    await expect(page.locator(".cal.is-focus")).toHaveCount(0);
    // F opens it again in the part used last
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press("f");
    await expect(page.locator('.cal.is-focus[data-fm="plan"]')).toHaveCount(1);
    await page.keyboard.press("f");
    await expect(page.locator(".cal.is-focus")).toHaveCount(0);
    // the notes and the writing are kept with that day
    await page.waitForTimeout(1500);
    await page.goto("about:blank");
    await page.goto("/locked/#cal=d/" + day);
    await expect(page.locator(".cal-note textarea")).toHaveValue(/Bring the Lyon map/, { timeout: 20000 });
    await expect.poll(() => cink(page, "count"), { timeout: 15000 }).toBe(c0 + 1);
    expect(errors).toEqual([]);
});

// The tab bar's Today opens today full screen in one tap, from a page of the library and from inside the calendar
test("Today tab: today's full screen in one tap from anywhere", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/");
    await page.evaluate(() => localStorage.setItem("cal-fs", JSON.stringify({ m: "", last: "notes" })));
    await page.waitForTimeout(800);
    const tab = page.locator('.app-tabs [data-t="today"]');
    test.skip(!isTouch(testInfo) || !(await tab.isVisible().catch(() => false)), "the tab bar shows on phones and touch tablets only");
    await tab.click();
    const n = new Date(), k = n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0");
    await page.waitForFunction((x) => location.pathname === "/locked/" && location.hash === "#cal=d/" + x, k, { timeout: 20000 });
    await expect(page.locator('.cal.is-focus[data-fm="notes"]')).toHaveCount(1, { timeout: 20000 });
    expect(await fits(page)).toBe(true);
    // from the month view, the tab opens today full screen again
    await page.keyboard.press("Escape");
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press("m");
    await expect(page.locator(".cal")).toHaveAttribute("data-v", "m");
    await tab.click();
    await expect(page.locator(".cal")).toHaveAttribute("data-v", "d");
    await expect(page.locator(".cal.is-focus")).toHaveCount(1);
    // the Calendar tab: the usual day page, out of the full screen
    const calTab = page.locator(".app-tabs .app-tabs__cal");
    if (await calTab.isVisible().catch(() => false)) {
        await calTab.click();
        await expect(page.locator(".cal.is-focus")).toHaveCount(0);
        await expect(page.locator(".cal-bar")).toBeVisible();
    }
    expect(errors).toEqual([]);
});

// Writing on a day's page stays on that page when what sits above the page grows or shrinks (a to-do added, the notes
// grown), and never shows outside the page
test("page writing stays on its page when what is above it moves", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const day = "2026-11-27";
    await openDay(page, day);
    await page.evaluate(() => localStorage.removeItem("cal-fs"));
    const sheet = page.locator(".cal-sheet");
    await sheet.scrollIntoViewIfNeeded();
    // the page's top a little under the calendar's bar, so the line is drawn well inside it
    await page.evaluate(() => { const s = document.querySelector(".cal-sheet"); window.scrollTo({ top: Math.max(0, s.getBoundingClientRect().top + window.scrollY - 260), behavior: "instant" }); });
    await page.waitForTimeout(200);
    const c0 = (await cink(page, "count")) || 0;
    await page.locator(".ink-fab").filter({ visible: true }).first().click();
    await expect.poll(() => cink(page, "on")).toBe(true);
    const sh = await sheet.boundingBox();
    const vp = page.viewportSize();
    const y0 = Math.round(Math.min(sh.y + 120, vp.height - 120)), x0 = Math.round(sh.x + sh.width * 0.4);
    // what the pen touches there: the pen's layer, over the page
    const under = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y), r = document.querySelector(".cal-sheet").getBoundingClientRect(); return (e ? e.className : "none") + " sheet " + [r.left, r.top, r.right, r.bottom].map(Math.round).join(","); }, [x0, y0]);
    expect(under, "the pen's layer is under the point " + x0 + "," + y0).toMatch(/ink-cv/);
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 16; i++) await page.mouse.move(x0 + i * 8, y0);
    await page.mouse.up();
    await shots(page, testInfo, "day-page-line");
    await expect.poll(() => cink(page, "count")).toBe(c0 + 1);
    await page.locator(".ink-done").filter({ visible: true }).first().click();
    await expect.poll(() => cink(page, "on")).toBe(false);
    // where the line is drawn on the pen's layer, measured from the top of the page
    const lineAt = () => page.evaluate(([x0]) => {
        const c = [...document.querySelectorAll(".ink-cv")].find((x) => x.isConnected && x.__ink), s = document.querySelector(".cal-sheet");
        if (!c || !s) return null;
        const r = s.getBoundingClientRect(), k = c.width / c.getBoundingClientRect().width, g = c.getContext("2d");
        const col = g.getImageData(Math.round((x0 + 40) * k), 0, 1, c.height).data;
        for (let y = 0; y < c.height; y++) if (col[y * 4 + 3] > 40) return Math.round(y / k - r.top);
        return -1;
    }, [x0]);
    await page.waitForTimeout(200);
    const before = await lineAt();
    expect(before, "the line is drawn").toBeGreaterThan(0);
    // what is above the page grows by 150px: the page moves down without changing size
    await page.evaluate(() => { document.querySelector(".cal-frame--paper").style.marginTop = "150px"; });
    await page.waitForTimeout(400);
    const after = await lineAt();
    expect(Math.abs(after - before), "the writing moved with its page").toBeLessThan(3);
    await page.evaluate(() => { document.querySelector(".cal-frame--paper").style.marginTop = ""; });
    await page.waitForTimeout(400);
    expect(Math.abs((await lineAt()) - before)).toBeLessThan(3);
    expect(errors).toEqual([]);
});

// Each view of the calendar fits the screen and has a picture in the log, so a change to one can be looked over on
// every screen size
test("every view fits: day, week, month and year", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    const d = new Date(), k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    for (const [v, h] of [["day", "d/" + k], ["week", "w/" + k], ["month", "m/" + k.slice(0, 7)], ["year", "y/" + k.slice(0, 4)]]) {
        await page.goto("about:blank");
        await page.goto("/locked/#cal=" + h);
        await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
        await expect(page.locator(".cal-body > *").first()).toBeVisible();
        await page.waitForTimeout(300);
        await expectFits(page);
        // the calendar's bar starts just under the site's header
        const top = await page.locator(".cal-bar").evaluate((el) => el.getBoundingClientRect().top);
        expect(top).toBeLessThan(90);
        await shots(page, testInfo, "view-" + v);
    }
    expect(errors).toEqual([]);
});
