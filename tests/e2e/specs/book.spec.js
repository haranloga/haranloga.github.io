const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

test("book: home, chapter, mark done, next chapter, progress on the home", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/");
    await expectFits(page);
    await shots(page, testInfo, "book-home");
    await page.goto("/locked/test-book/01-chapter-1/");
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await expect(page.locator("[data-locked-content] h1")).toContainText("Packets and frames");
    await expectFits(page);
    await shots(page, testInfo, "chapter");
    const done = page.locator(".bk-done:not(.bk-done--cards) input");
    await done.scrollIntoViewIfNeeded();
    await done.check();
    await page.waitForTimeout(400);
    const next = page.locator('a[rel~="next"]').first();
    await next.click();
    await expect(page).toHaveURL(/02-chapter-2/);
    await unlock(page, "/locked/test-book/02-chapter-2/");
    await expect(page.locator("[data-locked-content] h1")).toContainText("Routing basics");
    await page.goto("/locked/test-book/");
    await unlock(page, "/locked/test-book/");
    await expect(page.locator("[data-locked-content]")).toContainText(/1 of 3/);
    expect(errors).toEqual([]);
});
