const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// Recent pages: the Recent tab (any screen) or Ctrl+K lists the pages opened lately on
// this device, newest first, with where each sits; tap to go back, remove one, clear with Undo. Titles are kept
// encrypted with the library key, so nothing is readable before unlock.
test("Recent pages lists visited pages newest first, opens them, removes and clears", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const desk = testInfo.project.name === "desktop";
    const visit = async (url) => { await unlock(page, url); await page.waitForTimeout(1200); };
    await visit("/locked/test-book/01-chapter-1/");
    await visit("/locked/test-notebook/");
    await visit("/locked/questions/#q=0e2e000001");
    const open = async () => {
        {
            const tab = page.locator('.app-tabs [data-t="recent"]');
            await expect(tab).toBeVisible();
            await expect(tab).toHaveText("Recent");
            await tab.click();
        }
        await expect(page.locator(".rcn .rcn__box")).toBeVisible();
    };
    await expect(page.locator(".app-tabs .app-tabs__b")).toHaveCount(7);
    await open();
    const rows = page.locator(".rcn .rcn__it");
    await expect(rows).toHaveCount(3);
    await expect(page.locator(".rcn .rcn__day").first()).toHaveText(/today/i);
    // newest first: the answer that is open now, then the notebook, then the chapter
    await expect(rows.nth(0)).toHaveAttribute("aria-current", "page");
    await expect(rows.nth(0)).toContainText("rate limiter");
    await expect(rows.nth(0)).toContainText("Question bank");
    await expect(rows.nth(0)).toContainText("Open now");
    await expect(rows.nth(1).locator("b")).toHaveText("Test notebook on caching");
    await expect(rows.nth(1)).toContainText("Testing");
    await expect(rows.nth(2)).toContainText("Test book on networking · Chapter 1");
    expect(await rows.nth(2).getAttribute("href")).toBe("/locked/test-book/01-chapter-1/");
    // kept encrypted in the library's database (it syncs across devices): no title in plain text
    const raw = await page.evaluate(() => (typeof LS !== "undefined" ? LS.getItem("recent-pages") : null) || localStorage.getItem("recent-pages"));
    expect(raw).toBeTruthy();
    expect(raw).not.toMatch(/notebook|networking|limiter|test-book/i);
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(["ct", "iv", "v"]);
    await expectFits(page);
    // the sheet fits on the screen and its rows can be tapped
    const box = await page.locator(".rcn__box").boundingBox();
    const vp = page.viewportSize();
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
    expect(box.x).toBeGreaterThanOrEqual(-1);
    const rh = await rows.nth(1).boundingBox();
    expect(rh.height).toBeGreaterThanOrEqual(43);
    await shots(page, testInfo, "recent");
    // remove the notebook
    await page.locator(".rcn .rcn__row").nth(1).locator(".rcn__rm").click();
    await expect(rows).toHaveCount(2);
    await expect(page.locator(".rcn")).not.toContainText("Test notebook on caching");
    // tap the chapter: it opens, and it is newest the next time
    await rows.nth(1).click();
    await page.waitForURL(/\/locked\/test-book\/01-chapter-1\/$/);
    await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(1200);
    await open();
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Chapter 1");
    await expect(rows.nth(0)).toHaveAttribute("aria-current", "page");
    // clear, then Undo brings the list back
    await page.locator(".rcn__clear").click();
    await expect(page.locator(".rcn .rcn__empty")).toBeVisible();
    await expect(page.locator(".rcn__clear")).toBeHidden();
    await page.locator(".st-toast button").click();
    await expect(rows).toHaveCount(2);
    // Esc closes it
    await page.keyboard.press("Escape");
    await expect(page.locator(".rcn")).toHaveCount(0);
    // Lock: the list closes and the tab goes with the bar
    await page.evaluate(() => window.__lockedLockNow && window.__lockedLockNow());
    await expect(page.locator(".app-tabs")).toHaveCount(0);
    expect(errors).toEqual([]);
});

// The empty list says what it is for
test("Recent pages: an empty list explains itself", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__recent.open());
    await expect(page.locator(".rcn .rcn__empty")).toContainText("Pages you open show here");
    await expect(page.locator(".rcn__clear")).toBeHidden();
    await expectFits(page);
    if (testInfo.project.name === "phone") await shots(page, testInfo, "recent-empty");
    await page.locator(".rcn .fc__x").click();
    await expect(page.locator(".rcn")).toHaveCount(0);
    expect(errors).toEqual([]);
});
