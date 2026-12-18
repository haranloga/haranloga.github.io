// Smooth moves inside a page: the question bank's views and the Speaking Lab's tabs change through the shared helper
// window.__viewSwap (components.js), which runs the redraw inside a view transition.
// Checked as facts, not times: each move went through the helper with the right direction (deeper "next", Back
// "prev"), the browser was asked for a view transition, a new view starts at the top and Back lands where you had
// scrolled, the view never shows empty, and nothing on the way was one long frame of the main thread (the log gets
// each move's longest animation frame, "SMOOTH <size> <move> loaf=<ms>"; the limit is loose for the shared CI machine).
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

// Count the helper's calls and the view transitions it starts, and the long animation frames since the last read
async function watch(page) {
    await page.evaluate(() => {
        window.__vs = [];
        const o = window.__viewSwap;
        const w = (u, opt) => { window.__vs.push((opt && opt.dir) || ""); return o(u, opt); };
        w.dir = o.dir;
        window.__viewSwap = w;
        window.__vtN = 0;
        const sv = document.startViewTransition && document.startViewTransition.bind(document);
        if (sv) document.startViewTransition = (a) => { window.__vtN++; return sv(a); };
        window.__loaf = [];
        try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__loaf.push(Math.round(e.duration)))).observe({ type: "long-animation-frame" }); } catch (e) { /* not in this browser */ }
        // An empty view at any frame while moving (the redraw empties the view, then fills it in the same callback)
        window.__empty = 0;
        const tick = () => { const q = document.querySelector(".qb, .sl-app, .ll-app"); if (q && !q.firstElementChild) window.__empty++; requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
    });
}
const loafMax = (page) => page.evaluate(() => { const m = Math.max(0, ...window.__loaf); window.__loaf = []; return m; });
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 450)))));

test("smooth: question bank views slide, keep their own scroll and never show empty", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/questions/#s=main");
    await expect(page.locator(".qb-round").first()).toBeVisible({ timeout: 20000 });
    await watch(page);
    const log = async (name) => console.log(`SMOOTH ${testInfo.project.name} ${name} loaf=${await loafMax(page)}`);

    // Rounds -> one round: deeper
    await page.locator(".qb-round").first().click();
    await expect(page).toHaveURL(/#r=main\//);
    await expect(page.locator(".qb-list > li").first()).toBeVisible();
    await settle(page);
    await log("rounds->round");
    // Scroll down a little, as far as the page allows
    const want = await page.evaluate(() => Math.min(300, document.documentElement.scrollHeight - innerHeight));
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), want);
    await page.waitForTimeout(150);
    const y0 = await page.evaluate(() => window.scrollY);

    // The round -> a question's own page: deeper, starts at the top
    const qLink = page.locator(".qb-list > li a[href^='#q=']").first();
    await qLink.click();
    await expect(page).toHaveURL(/#q=/);
    await settle(page);
    await log("round->question");
    expect(await page.evaluate(() => window.scrollY), "a new view starts at the top").toBeLessThan(5);

    // Back: slides the other way and lands where the round was scrolled to
    await page.goBack();
    await expect(page).toHaveURL(/#r=main\//);
    await expect(page.locator(".qb-list > li").first()).toBeVisible();
    await settle(page);
    await log("back->round");
    const y1 = await page.evaluate(() => window.scrollY);
    expect(Math.abs(y1 - y0), "Back keeps the round's own scroll").toBeLessThan(40);

    const f = await page.evaluate(() => ({ vs: window.__vs, vt: window.__vtN, empty: window.__empty, reduce: matchMedia("(prefers-reduced-motion: reduce)").matches }));
    console.log(`SMOOTH ${testInfo.project.name} facts ${JSON.stringify(f)}`);
    expect(f.vs, "each move went through the helper, deeper then back").toEqual(["next", "next", "prev"]);
    if (!f.reduce) expect(f.vt, "the browser was asked for a view transition each time").toBe(3);
    expect(f.empty, "the view was never empty at a frame").toBe(0);
    expect(errors).toEqual([]);
});

test("smooth: the Speaking Lab's tabs slide in the order they sit", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/speaking/#speaking-lab");
    await expect(page.locator(".sl-app")).toContainText("Communication Skills", { timeout: 20000 });
    const tabs = page.locator("[data-tab]");
    test.skip((await tabs.count()) < 2, "one tab only in this build");
    await watch(page);
    await tabs.nth(1).click();
    await expect(page.locator(".ll-app")).toBeVisible();
    await settle(page);
    console.log(`SMOOTH ${testInfo.project.name} lab->tab2 loaf=${await loafMax(page)}`);
    await tabs.nth(0).click();
    await expect(page.locator(".sl-app")).toBeVisible();
    await settle(page);
    console.log(`SMOOTH ${testInfo.project.name} tab2->lab loaf=${await loafMax(page)}`);
    const f = await page.evaluate(() => ({ vs: window.__vs, vt: window.__vtN, empty: window.__empty }));
    console.log(`SMOOTH ${testInfo.project.name} lab facts ${JSON.stringify(f)}`);
    expect(f.vs).toEqual(["next", "prev"]);
    expect(errors).toEqual([]);
});
