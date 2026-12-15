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
    // Links and buttons among the library tools are drawn at one size
    const fs = await page.evaluate(() => [...document.querySelectorAll(".lib-tools > .lib-tool:not([hidden])")].map((e) => e.tagName + ":" + getComputedStyle(e).fontSize + ":" + Math.round(e.getBoundingClientRect().height)));
    console.log("TOOLFONTS " + testInfo.project.name + " " + fs.join(" "));
    expect(new Set(fs.map((x) => x.split(":")[1])).size, "tool font sizes " + fs.join(" ")).toBe(1);
    // Today: the target meters and at least one more tile; My target saves
    await expect(page.locator(".lib-today [data-today] .lib-today__t").first()).toBeVisible();
    expect(await page.locator(".lib-today [data-today] .lib-today__t").count()).toBeGreaterThanOrEqual(2);
    await page.locator("[data-target-set]").click();
    await page.locator('[data-tg="cards"]').fill("15");
    await page.locator("[data-tg-save]").click();
    await expect(page.locator(".lib-today__ml", { hasText: "Cards today" })).toContainText("of 15");
    if (testInfo.project.name !== "desktop") await expect(page.locator(".app-tabs .app-tabs__b")).toHaveCount(6);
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
