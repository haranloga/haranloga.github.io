const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, shots, expectFits } = require("./helpers");

test("study reminders: calendar file with the daily time and the exam day, Google Calendar link", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await page.locator(".lib-tools [data-reminders]").click();
    const dlg = page.locator(".rmd");
    await expect(dlg).toBeVisible();
    await dlg.locator("[data-time]").fill("07:30");
    await dlg.locator("[data-exam]").fill("2027-03-20");
    await dlg.locator("[data-exam]").dispatchEvent("change");
    await expectFits(page);
    await shots(page, testInfo, "reminders");
    const [dl] = await Promise.all([page.waitForEvent("download"), dlg.locator("[data-ics]").click()]);
    const text = require("fs").readFileSync(await dl.path(), "utf8");
    expect(text).toContain("RRULE:FREQ=DAILY");
    expect(text).toMatch(/DTSTART:\d{8}T073000/);
    expect(text).toContain("DTSTART;VALUE=DATE:20270320");
    const href = await dlg.locator("[data-gcal]").getAttribute("href");
    expect(href).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
    expect(href).toContain("RRULE%3AFREQ%3DDAILY");
    // The exam date is the one the flashcards plan around
    expect(await page.evaluate(() => JSON.parse(LS.getItem("fc-settings") || "{}").exam)).toBe("2027-03-20");
    expect(typeof (await page.evaluate(() => window.__cardsDueAll()))).toBe("number");
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
    expect(errors).toEqual([]);
});
