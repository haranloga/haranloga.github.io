// Where the three pieces of work of 16 December meet: the tab bar on the bottom, left or right (calendar work), the
// tab bar's first-frame drawing and Back/Forward cache (page-move work), the code editor and diagrams (editor work),
// and the older gestures they share the screen with (the Paper tab's edge swipe, the calendar's swipe).
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots, isTouch } = require("./helpers");

const CHAPTER = "/locked/test-book/01-chapter-1/";
const PRACTICE = "/locked/questions/#c=main/0e2e000003";
const ANSWER = "/locked/questions/#q=0e2e000001";

const contentShown = (page) => page.waitForFunction(() => { const c = document.querySelector("[data-locked-content]"); return c && !c.hidden && !document.querySelector(".locked.is-resuming"); }, null, { timeout: 30000 });
const setSide = async (page, p) => { await page.evaluate((x) => { if (x === "b") localStorage.removeItem("tabs-pos"); else localStorage.setItem("tabs-pos", x); }, p); };
const railBox = (page) => page.evaluate(() => { const n = document.querySelector(".app-tabs"); if (!n) return null; const cs = getComputedStyle(n); if (cs.display === "none") return { shown: false }; const r = n.getBoundingClientRect(); return { shown: true, l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width }; });

// A one-finger swipe as touch events (what the Paper tab watches) from (x, y) by dx
const touchSwipe = (page, x, y, dx) => page.evaluate(([x0, y0, d]) => {
    const target = document.elementFromPoint(x0, y0) || document.body;
    const mk = (x) => new Touch({ identifier: 7, target, clientX: x, clientY: y0, radiusX: 4, radiusY: 4, force: 0.5 });
    const fire = (type, x) => { const t = mk(x); target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, composed: true, touches: type === "touchend" ? [] : [t], targetTouches: type === "touchend" ? [] : [t], changedTouches: [t] })); };
    fire("touchstart", x0);
    for (let i = 1; i <= 6; i++) fire("touchmove", x0 + (d * i) / 6);
    fire("touchend", x0 + d);
    return target.className && String(target.className.baseVal != null ? target.className.baseVal : target.className).slice(0, 60);
}, [x, y, dx]);
const paperOpen = (page) => page.evaluate(() => document.documentElement.classList.contains("rp-open"));
const closePaper = async (page) => {
    if (!(await paperOpen(page))) return;
    await page.evaluate(() => { const b = document.querySelector('.rp [data-r="close"]'); if (b) b.click(); });
    await page.waitForFunction(() => !document.documentElement.classList.contains("rp-open"), null, { timeout: 5000 });
};

test("Paper edge swipe: never from the tab bar on the right, measured from its inner edge, and off in the calendar", async ({ page }, testInfo) => {
    test.skip(!isTouch(testInfo), "finger gestures");
    const errors = watchErrors(page);
    await unlock(page, CHAPTER);
    await page.waitForTimeout(500);
    await setSide(page, "r");
    await page.goto("/locked/test-book/02-chapter-2/");
    await contentShown(page);
    await page.waitForFunction(() => document.documentElement.classList.contains("tabs-r") && document.querySelector(".rp-tab"), null, { timeout: 20000 });
    await page.waitForTimeout(600);
    const rail = await railBox(page);
    expect(rail && rail.shown, "the tab bar is a rail on the right").toBe(true);
    const y = Math.round(page.viewportSize().height * 0.55);
    // A swipe to the left on the rail itself is the rail's, not the Paper's
    await touchSwipe(page, rail.l + rail.w / 2, y, -110);
    await page.waitForTimeout(500);
    expect(await paperOpen(page), "a swipe on the tab rail brings no paper in").toBe(false);
    // From the page just inside the rail, it is the Paper's edge: the band starts at the rail's inner edge
    await touchSwipe(page, rail.l - 24, y, -110);
    await page.waitForFunction(() => document.documentElement.classList.contains("rp-open"), null, { timeout: 5000 });
    await closePaper(page);
    await expectFits(page);

    // In the calendar the Paper tab is hidden, so its edge swipe is off too: a swipe on the sheet's right side only
    // moves the calendar on
    await setSide(page, "b");
    await page.goto("/locked/#cal=m/2026-12");
    await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
    await page.waitForTimeout(600);
    const W = await page.evaluate(() => document.documentElement.clientWidth);
    await touchSwipe(page, W - 40, y, -120);
    await page.waitForTimeout(500);
    expect(await paperOpen(page), "no paper slides in over the calendar").toBe(false);
    await shots(page, testInfo, "combined-calendar-edge");
    expect(errors).toEqual([]);
});

test("tab rail on the left with the code editor and a diagram in full screen: out of the way, back after", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, CHAPTER);
    await page.waitForTimeout(400);
    await setSide(page, "l");
    await page.goto(PRACTICE);
    await contentShown(page);
    // A practice page opens the editor by itself; the rail gives the editor its whole width
    const btn = page.locator(".ce-open").first();
    await expect(btn).toBeVisible({ timeout: 20000 });
    await page.waitForFunction(() => document.documentElement.classList.contains("ce-on"), null, { timeout: 8000 }).catch(() => {});
    if (!(await page.evaluate(() => document.documentElement.classList.contains("ce-on")))) await btn.click();
    await expect(page.locator(".ce .cm-editor")).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(500);
    const inEd = await page.evaluate(() => {
        const n = document.querySelector(".app-tabs"), b = document.body;
        const ed = document.querySelector(".ce").getBoundingClientRect();
        const hit = document.elementFromPoint(Math.max(2, ed.left + 4), ed.top + ed.height / 2);
        return { tabs: n ? getComputedStyle(n).display : "none", pad: parseFloat(getComputedStyle(b).paddingLeft), hitTabs: !!(hit && hit.closest(".app-tabs")) };
    });
    expect(inEd.tabs, "the rail hides while the editor is open").toBe("none");
    expect(inEd.hitTabs, "nothing of the rail over the editor").toBe(false);
    expect(inEd.pad, "the page gives back the rail's room").toBeLessThan(1);
    await expectFits(page);
    await shots(page, testInfo, "combined-editor-rail");
    // Back closes the editor and stays on the page; the rail comes back on its side
    await page.goBack();
    await page.waitForFunction(() => !document.documentElement.classList.contains("ce-on"), null, { timeout: 8000 });
    expect(await page.evaluate(() => location.hash)).toBe("#c=main/0e2e000003");
    await page.waitForTimeout(400);
    const after = await railBox(page);
    expect(after && after.shown, "the rail is back after the editor closes").toBe(true);
    expect(after.l, "still on the left").toBeLessThan(2);
    await expectFits(page);

    // A diagram in full screen covers the rail
    await page.goto("about:blank");
    await unlock(page, ANSWER);
    await expect(page.locator("[data-locked-content]")).toContainText("How the interviewer asks it");
    const show = page.locator(".qa-gate button", { hasText: /Show the answer/ });
    if (await show.first().isVisible().catch(() => false)) await show.first().click();
    const fig = page.locator(".qd-fig").first();
    await expect(fig.locator(".qd-scroll svg")).toBeVisible({ timeout: 20000 });
    await fig.locator("[data-qd-full]").first().click();
    await expect(page.locator(".qd-view")).toBeVisible();
    await page.waitForTimeout(400);
    const fs = await page.evaluate(() => {
        const v = document.querySelector(".qd-view").getBoundingClientRect();
        const hit = document.elementFromPoint(12, v.top + v.height / 2);
        return { left: v.left, w: v.width, iw: innerWidth, hitTabs: !!(hit && hit.closest(".app-tabs")) };
    });
    expect(fs.left).toBeLessThan(1);
    expect(fs.w).toBeGreaterThan(fs.iw - 2);
    expect(fs.hitTabs, "the rail is under the full screen diagram").toBe(false);
    await shots(page, testInfo, "combined-diagram-rail");
    await page.keyboard.press("Escape");
    await expect(page.locator(".qd-view")).toHaveCount(0, { timeout: 5000 });
    await setSide(page, "b");
    expect(errors).toEqual([]);
});

test("Back and Forward through a chapter, the calendar and the question bank keep the rail on its side", async ({ page }, testInfo) => {
    test.setTimeout(120000);
    const errors = watchErrors(page);
    await unlock(page, CHAPTER);
    await page.waitForTimeout(400);
    await setSide(page, "r");
    const stops = [CHAPTER, "/locked/#cal=m/2026-12", "/locked/questions/"];
    for (const u of stops) {
        await page.goto(u);
        if (/#cal/.test(u)) await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
        else await contentShown(page);
        await page.waitForTimeout(700);
    }
    const check = async (what) => {
        await page.waitForTimeout(700);
        const st = await page.evaluate(() => {
            const h = document.documentElement.classList, n = document.querySelector(".app-tabs");
            const r = n && n.getBoundingClientRect();
            return { side: h.contains("tabs-r"), bars: document.querySelectorAll(".app-tabs").length, right: r ? Math.round(innerWidth - r.right) : null, shown: n ? getComputedStyle(n).display !== "none" : false, vis: getComputedStyle(document.querySelector("[data-locked]")).visibility };
        });
        expect(st.side, what + ": on the right").toBe(true);
        expect(st.bars, what + ": one bar").toBe(1);
        expect(st.vis, what + ": the page shows").toBe("visible");
        if (st.shown) expect(Math.abs(st.right), what + ": against the right edge").toBeLessThan(2);
        await expectFits(page);
    };
    await page.goBack();
    await expect(page.locator(".cal-bar")).toBeVisible({ timeout: 20000 });
    await check("Back to the calendar");
    await page.goBack();
    await contentShown(page);
    await check("Back to the chapter");
    await page.goForward();
    await expect(page.locator(".cal-bar")).toBeVisible({ timeout: 20000 });
    await check("Forward to the calendar");
    await page.goForward();
    await contentShown(page);
    await check("Forward to the question bank");
    await shots(page, testInfo, "combined-forward-rail");
    await setSide(page, "b");
    expect(errors).toEqual([]);
});
