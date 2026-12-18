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

// My marks: a stroke drawn on a page is listed with a picture, and the link opens the page at that spot
test("My marks lists a page with writing and jumps back to it", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    await page.locator(".ink-ui:not(.ink-ui--panel) .ink-fab").click();
    // write in the middle of the screen, beside the text and away from the pen bar
    const at = await page.evaluate(() => { const c = document.querySelector("[data-locked-content]").getBoundingClientRect(); return { x: c.left + Math.min(60, c.width / 4), y: Math.round(innerHeight * 0.45) }; });
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(at.x + i * 12, at.y + (i % 3) * 4);
    await page.mouse.up();
    await page.locator('.ink-ui:not(.ink-ui--panel) [data-i="toggle"][aria-label="Done"]').click();
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).concat(typeof LS !== "undefined" && LS.keys ? LS.keys() : []).some((k) => k.indexOf("ink:/locked/test-notebook/") >= 0)), { timeout: 8000 }).toBe(true);
    await page.waitForTimeout(800);
    await unlock(page, "/locked/");
    await page.locator(".lib-tools [data-marks]").click();
    const it = page.locator(".mks__it").first();
    await expect(it).toBeVisible();
    await expect(it).toContainText("stroke");
    const href = await it.getAttribute("href");
    expect(href).toMatch(/test-notebook\/#mark=/);
    await it.click();
    await expect(page).toHaveURL(/#mark=/);
    await expect(page.locator(".ink-ping")).toHaveCount(1, { timeout: 8000 });
    expect(errors).toEqual([]);
});
