const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

test("back to a page keeps its scroll position", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    await page.waitForTimeout(600);
    const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    test.skip(max < 300, "page too short to scroll");
    const y = Math.min(600, Math.floor(max / 2));
    await page.evaluate((v) => scrollTo(0, v), y);
    await page.waitForTimeout(400);
    await page.goto("/locked/");
    await unlock(page, "/locked/");
    await page.goBack();
    await page.waitForFunction(() => { const c = document.querySelector("[data-locked-content]"); return c && !c.hidden; });
    await page.waitForTimeout(800);
    const now = await page.evaluate(() => scrollY);
    expect(Math.abs(now - y)).toBeLessThan(40);
    expect(errors).toEqual([]);
});
