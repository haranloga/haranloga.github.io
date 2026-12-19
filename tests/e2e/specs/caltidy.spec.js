// The calendar shows only what is useful: no empty chips, no date said twice, no title said twice.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

const open = async (page, hash) => {
    if (!/\/locked\//.test(page.url())) await unlock(page, "/locked/");
    await page.goto("about:blank");
    await page.goto("/locked/" + hash);
    await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
    await page.waitForTimeout(300);
};

test("day page: no empty streak or birthday chips, and the date is said once where the bar shows it", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await open(page, "#cal=d/2027-03-09");
    await expect(page.locator(".cal-chip--streak")).toHaveCount(0);
    await expect(page.locator(".cal-chip--age")).toHaveCount(0);
    const dh = page.locator(".cal-dh--main");
    await expect(dh).toHaveCount(1);
    await expect(dh.locator(".cal-dh__when")).toHaveText(/days|Today|Tomorrow|Yesterday/);
    const wide = page.viewportSize().width >= 600;
    await expect(dh.locator(".cal-dh__big")).toBeVisible({ visible: !wide });
    await expectFits(page);
    await shots(page, testInfo, "cal-day-quiet");
    expect(errors).toEqual([]);
});

test("folders: the bar names Folders, and the view does not say it again", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, "#cal=f");
    await expect(page.locator(".cal-fv--home")).toBeVisible();
    await expect(page.locator(".cal-fv--home .cal-fv__h")).toHaveText("Folders");
    // kept for screen readers, not drawn
    expect(await page.locator(".cal-fv--home .cal-fv__h").evaluate((e) => e.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
});

test("month agenda: an empty first day shows the hint once, the next empty day only says nothing is planned", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, "#cal=m/2031-05");
    const none = page.locator(".cal-fagenda .cal-fa__none");
    await expect(none).toHaveText(["Nothing planned. Tap + for a study block.", "Nothing planned."]);
    await expectFits(page);
    expect(errors).toEqual([]);
});
