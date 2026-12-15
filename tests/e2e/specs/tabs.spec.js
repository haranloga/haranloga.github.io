const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// The bottom tab bar: on phones and touch tablets, with a handle on its top edge that hides it or brings it back,
// remembered on this device; never on a computer with a mouse
test("bottom bar: shown on phones and tablets, the handle hides it and the choice is kept", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await page.waitForTimeout(600);
    const bar = page.locator(".app-tabs");
    if (testInfo.project.name === "desktop") {
        await expect(bar).toBeHidden();
        expect(errors).toEqual([]);
        return;
    }
    await expect(bar).toBeVisible();
    await expect(page.locator(".app-tabs .app-tabs__b")).toHaveCount(6);
    const grip = page.locator(".app-tabs__grip");
    await expect(grip).toBeVisible();
    await expect(grip).toHaveAttribute("aria-expanded", "true");
    await expectFits(page);
    await shots(page, testInfo, "tabs-shown");
    // Hide: the buttons go, the handle stays at the very bottom, and the page needs less room below
    const pad = async () => page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBottom));
    const before = await pad();
    await grip.click();
    await expect(page.locator("html")).toHaveClass(/tabs-hid/);
    await expect(grip).toHaveAttribute("aria-expanded", "false");
    await expect(grip).toHaveAttribute("aria-label", "Show the bottom bar");
    await expect(page.locator(".app-tabs__b").first()).toBeHidden();
    await page.waitForTimeout(400);
    expect(await pad()).toBeLessThan(before);
    const g = await grip.boundingBox();
    const vh = page.viewportSize().height;
    expect(g.y + Math.min(g.height, 24)).toBeLessThanOrEqual(vh + 1);
    expect(g.y).toBeGreaterThan(vh - 40);
    await shots(page, testInfo, "tabs-hidden");
    // Kept after a reload
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await page.waitForTimeout(600);
    await expect(page.locator("html")).toHaveClass(/tabs-hid/);
    await expect(page.locator(".app-tabs__grip")).toHaveAttribute("aria-expanded", "false");
    // Keyboard: Enter on the handle brings it back
    await page.locator(".app-tabs__grip").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).not.toHaveClass(/tabs-hid/);
    await expect(page.locator(".app-tabs__b").first()).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("tabs-hid"))).toBeNull();
    expect(errors).toEqual([]);
});
