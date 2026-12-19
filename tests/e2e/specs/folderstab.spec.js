// The Folders tab's sheet: up to 5 recently changed items from the calendar and from Sketch Studio, each opening its own
// full view, from the library, from inside the calendar or Sketch Studio, or from a book page; one of the calendar and
// Sketch Studio shows at a time, the library stays hidden behind them (even when another tab of the site unlocks), and
// Back and Forward move between them.
const { test, expect } = require("@playwright/test");
const { unlock, watchErrors, shots } = require("./helpers");
const clean = (errs) => errs.filter((x) => !/unknown error occurred when fetching the script|Permissions policy violation: unload/.test(x));
const fold = (page) => page.locator(".app-tabs .app-tabs__fold");
const sheet = async (page) => { await fold(page).click(); await expect(page.locator(".fp .fp__sheet")).toBeVisible(); };
// which full view shows: the calendar, Sketch Studio or the library, and never two at once
const view = (page) => page.evaluate(() => {
    const host = document.querySelector("[data-locked-content]"), cal = document.querySelector(".cal"), sk = document.querySelector(".sk");
    return { lib: !!host && !host.hidden, cal: !!cal, sk: !!sk, hash: location.hash };
});
const only = async (page, which) => expect.poll(async () => { const v = await view(page); return ["lib", "cal", "sk"].filter((k) => v[k]).join(","); }, { timeout: 15000 }).toBe(which);
// another tab of the site unlocking (or keeping its key): this tab hears it as a storage event
const otherTabKeeps = (page) => page.evaluate(() => { const s = JSON.parse(document.querySelector("[data-locked-payload]").textContent).s; window.dispatchEvent(new StorageEvent("storage", { key: "locked-kept:" + s, newValue: String(Date.now()) })); });

test("the Folders tab: recent calendar and Sketch Studio items, up to 5 each, each opening its own full view", async ({ page }, testInfo) => {
    test.setTimeout(150000);
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    // nothing changed yet: each side says what will show there
    await sheet(page);
    await expect(page.locator('.fp [data-g="cal"] .fp__none')).toBeVisible();
    await expect(page.locator('.fp [data-g="sk"] .fp__none')).toBeVisible();
    await page.keyboard.press("Escape");
    // a calendar folder with pages, 7 pages in all (one removed), and Sketch Studio with 6 sketches (one in Trash) and a folder
    await page.evaluate(async () => {
        const t = Date.now(), min = 60e3;
        await window.__calStore.docSet("notes", (c) => {
            c.f.push({ id: "fpfolda1", n: "Lyon trip", t: t - 300 * min });
            for (let i = 1; i <= 6; i++) c.n.push({ id: "nfppage" + i, d: "2026-12-19", f: i <= 2 ? "fpfolda1" : "", ti: i === 1 ? "Packing list" : i === 6 ? "A page with a very long name that should never push anything past the edge of the sheet" : "Page " + i, t: t - (70 - i * 10) * min });
            c.n.push({ id: "nfpgone1", del: 1, t });
            return c;
        });
        await window.__sketchStore.update("sketch-list", (c) => {
            c = c || { folders: [], pages: [] };
            c.folders.push({ id: "skfoldaaaa01", name: "Perth office", parent: "", color: "", t: t - 400 * min, c: t - 400 * min });
            for (let i = 1; i <= 6; i++) c.pages.push({ id: "skpageaaaa0" + i, title: "Plan " + i, folder: i === 5 ? "skfoldaaaa01" : "", tags: [], tpl: "blank", t: t - (90 - i * 10) * min, c: t - 500 * min, trash: i === 6 ? t : 0 });
            return c;
        });
    });
    await sheet(page);
    const cal = page.locator('.fp [data-g="cal"] .fp__i--r'), sk = page.locator('.fp [data-g="sk"] .fp__i--r');
    await expect(cal).toHaveCount(5);
    await expect(sk).toHaveCount(5);
    // newest first; a removed page and a sketch in Trash are left out
    await expect(cal.first()).toContainText("A page with a very long name");
    await expect(page.locator(".fp")).not.toContainText("nfpgone1");
    await expect(sk.first()).toContainText("Plan 5");
    await expect(sk.filter({ hasText: "Plan 6" })).toHaveCount(0);
    await expect(sk.nth(1)).toHaveAttribute("data-k", "sf"); // the folder of the newest sketch, right after it
    await expect(sk.nth(1)).toContainText("Folder \u00b7 1 sketch");
    await expect(sk.filter({ hasText: "Plan 1" })).toHaveCount(0); // the sixth goes
    // a long name never makes the sheet wider than the screen
    const fit = await page.evaluate(() => { const s = document.querySelector(".fp__sheet"), r = s.getBoundingClientRect(); return { sw: s.scrollWidth, cw: s.clientWidth, right: r.right, vw: innerWidth }; });
    expect(fit.sw).toBeLessThanOrEqual(fit.cw + 1);
    expect(fit.right).toBeLessThanOrEqual(fit.vw + 1);
    await shots(page, testInfo, "folders-tab-recent");
    // a calendar page from the library: the calendar opens on it, full view
    await cal.filter({ hasText: "Page 5" }).click();
    await only(page, "cal");
    await expect(page).toHaveURL(/#cal=n\/nfppage5$/);
    // a Sketch Studio folder from inside the calendar: Sketch Studio opens on it, the calendar goes
    await sheet(page);
    await page.locator('.fp [data-g="sk"] .fp__i--r[data-k="sf"]', { hasText: "Perth office" }).click();
    await only(page, "sk");
    await expect(page.locator(".sk-h")).toHaveText("Perth office");
    // Calendar folders from inside Sketch Studio (it used to change out of sight, behind it)
    await sheet(page);
    await page.locator('.fp a.fp__all[href="/locked/#cal=f"]').click();
    await only(page, "cal");
    await expect(page).toHaveURL(/#cal=f$/);
    // another tab of the site unlocking leaves the library hidden behind the calendar
    await otherTabKeeps(page);
    await page.waitForTimeout(1200);
    await only(page, "cal");
    // Sketch Studio from inside the calendar, then another tab unlocking: still Sketch Studio alone
    await sheet(page);
    await page.locator('.fp a.fp__all[href="/locked/#sketch"]').click();
    await only(page, "sk");
    await otherTabKeeps(page);
    await page.waitForTimeout(1200);
    await only(page, "sk");
    // Back and Forward move between the two
    await page.goBack();
    await only(page, "cal");
    await page.goForward();
    await only(page, "sk");
    // the calendar tab and the Today tab close Sketch Studio too
    await page.locator(".app-tabs .app-tabs__cal").click();
    await only(page, "cal");
    await sheet(page);
    await page.locator('.fp [data-g="sk"] .fp__i--r[data-k="sf"]', { hasText: "Perth office" }).click();
    await only(page, "sk");
    await page.locator('.app-tabs [data-t="today"]').click();
    await only(page, "cal");
    // from a book page: a recent calendar page opens the calendar on it
    await page.goto("/locked/test-book/01-chapter-1/");
    await expect(fold(page)).toBeVisible({ timeout: 20000 });
    await sheet(page);
    await page.locator('.fp [data-g="cal"] .fp__i--r', { hasText: "Page 4" }).click();
    await expect(page).toHaveURL(/\/locked\/#cal=n\/nfppage4$/, { timeout: 20000 });
    await only(page, "cal");
    // the library tab brings the library back, alone
    await page.locator('.app-tabs a[href="/locked/"]').click();
    await only(page, "lib");
    expect(clean(errors)).toEqual([]);
});
