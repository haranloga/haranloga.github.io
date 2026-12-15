const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

// Hide marks: the Pen bar hides your ink and sticky notes on every page, Pen on shows them again
test("Hide marks hides the page ink until Pen is turned on again", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    const fab = page.locator(".ink-ui:not(.ink-ui--panel) .ink-fab");
    await fab.click();
    await page.locator('.ink-ui:not(.ink-ui--panel) [data-i="more"]').click();
    await page.locator('.ink-ui:not(.ink-ui--panel) [data-i="vis"]').click();
    await expect(page.locator("html")).toHaveClass(/ink-marks-off/);
    await expect(page.locator(".ink-cv--page")).toHaveCSS("visibility", "hidden");
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/ink-marks-off/);
    await page.locator(".ink-ui:not(.ink-ui--panel) .ink-fab").click();
    await expect(page.locator("html")).not.toHaveClass(/ink-marks-off/);
    expect(errors).toEqual([]);
});
