const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

test("wrong password is refused, right one opens the library", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await page.goto("/locked/");
    await page.fill("#locked-pw", "not-the-password-at-all");
    await page.locator('[data-locked-form] button[type="submit"]').click();
    await expect(page.locator("[data-locked-error]")).toHaveText(/Wrong password/, { timeout: 30000 });
    await shots(page, testInfo, "lock-screen");
    await unlock(page, "/locked/");
    await expect(page.locator(".lib-card")).toHaveCount(2);
    await expect(page.locator(".lib-card", { hasText: "Test notebook on caching" })).toBeVisible();
    await expectFits(page);
    await shots(page, testInfo, "library");
    expect(errors).toEqual([]);
});

test("Lock forgets the key; the page asks again after a reload", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await page.evaluate(() => window.__lockedLockNow());
    await expect(page.locator("[data-locked-form]")).toBeVisible();
    await page.reload();
    await expect(page.locator("[data-locked-form]")).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.locator("[data-locked-content]")).toBeHidden();
    expect(errors).toEqual([]);
});
