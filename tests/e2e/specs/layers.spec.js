const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, shots } = require("./helpers");

// Android's back gesture is history.back(): it must close the top layer and stay on the page
test("back closes flashcards and the palette, and stays on the page", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    const url = page.url();
    await page.locator(".locked__cards").click();
    const fc = page.locator(".fc");
    await expect(fc).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__layers && window.__layers.count())).toBe(1);
    await page.evaluate(() => history.back());
    await expect(fc).toBeHidden();
    await page.waitForTimeout(400);
    expect(page.url()).toBe(url);
    await expect(page.locator("[data-locked-content]")).toBeVisible();
    // Palette: back closes it
    await page.evaluate(() => window.__openPalette());
    await expect(page.locator(".pal")).toBeVisible();
    await page.waitForTimeout(200);
    await page.evaluate(() => history.back());
    await expect(page.locator(".pal")).toBeHidden();
    await page.waitForTimeout(400);
    expect(page.url()).toBe(url);
    // Closed with its own button: no leftover history entry, so one more back leaves the page as usual
    await page.locator(".locked__cards").click();
    await expect(fc).toBeVisible();
    await page.waitForTimeout(200);
    await fc.locator(".fc__x").click();
    await expect(fc).toBeHidden();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => history.state && history.state.__lg)).toBeFalsy();
    expect(errors).toEqual([]);
});

test("Esc closes the top layer and Tab stays inside it", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    await page.locator(".locked__cards").click();
    const fc = page.locator(".fc");
    await expect(fc).toBeVisible();
    for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => { const a = document.activeElement; return !!(a && a.closest(".fc")); });
    expect(inside, "focus left the flashcards").toBe(true);
    await page.keyboard.press("Escape");
    await expect(fc).toBeHidden();
    expect(errors).toEqual([]);
});

test("Ctrl+K finds question bank questions and answers", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await page.evaluate(() => window.__openPalette());
    const pal = page.locator(".pal");
    await pal.locator("input").fill("rate limiter");
    await expect(pal.locator('.pal__k[data-k="qq"]').first()).toBeVisible({ timeout: 15000 });
    await expect(pal.locator('.pal__k[data-k="qa"]').first()).toBeVisible();
    await shots(page, testInfo, "palette-questions");
    await pal.locator('.pal__it:has(.pal__k[data-k="qq"])').first().click();
    await expect(page).toHaveURL(/\/locked\/questions\/#q=0e2e000001/);
    await expect(page.locator("[data-locked-content]")).toContainText("Design a rate limiter", { timeout: 20000 });
    expect(errors).toEqual([]);
});
