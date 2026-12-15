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
    const p = page.locator("[data-locked-content] p").nth(2);
    await p.scrollIntoViewIfNeeded();
    const b = await p.boundingBox();
    await page.mouse.move(b.x + 20, b.y + b.height + 6);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(b.x + 20 + i * 12, b.y + b.height + 6 + (i % 3) * 4);
    await page.mouse.up();
    await page.locator('.ink-ui:not(.ink-ui--panel) [data-i="toggle"][aria-label="Done"]').click();
    await page.waitForTimeout(1500);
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
