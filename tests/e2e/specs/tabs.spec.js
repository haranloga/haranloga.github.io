const { test, expect } = require("@playwright/test");
// The Folders tab offers a choice; this picks the calendar folders
const calFolders = async (page) => { await page.locator(".app-tabs .app-tabs__fold").click(); await page.locator(".fp a[href$=\"#cal=f\"]").click(); };
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// The bottom tab bar: on phones, tablets and computers, with a handle on its top edge that hides it or brings it back,
// remembered on this device
test("bottom bar: shown on phones, tablets and computers, the handle hides it and the choice is kept", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await page.waitForTimeout(600);
    const bar = page.locator(".app-tabs");
    await expect(bar).toBeVisible();
    await expect(page.locator(".app-tabs .app-tabs__b")).toHaveCount(8);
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

// Folders in the tab bar: every folder of the calendar in one tap from any page, marked as the tab you are on while the
// folders or one of their pages show, and Back goes to the calendar view it was opened from. All eight tabs fit on the
// bottom bar and on the side rail at every size, with nothing cut off.
test("bottom bar: Folders offers the calendar folders and Sketch Studio, and is marked while they show", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await page.waitForTimeout(600);
    const fold = page.locator(".app-tabs .app-tabs__fold");
    await expect(fold).toBeVisible();
    await expect(fold).toHaveText("Folders");
    // Every tab inside the screen, its label not cut short
    const fits = async (where) => {
        const r = await page.evaluate(() => [...document.querySelectorAll(".app-tabs .app-tabs__b")].map((b) => { const r = b.getBoundingClientRect(), s = b.querySelector("span"); return { t: s.textContent, l: r.left, r: r.right, top: r.top, b: r.bottom, cut: s.scrollWidth > s.clientWidth + 1 }; }));
        const W = page.viewportSize().width, H = page.viewportSize().height;
        expect(r.length, where).toBe(8);
        r.forEach((x) => { expect(x.l, x.t + " " + where).toBeGreaterThanOrEqual(-1); expect(x.r, x.t + " " + where).toBeLessThanOrEqual(W + 1); expect(x.top, x.t + " " + where).toBeGreaterThanOrEqual(-1); expect(x.b, x.t + " " + where).toBeLessThanOrEqual(H + 1); });
        console.log("TABS " + testInfo.project.name + " " + where + " cut: " + (r.filter((x) => x.cut).map((x) => x.t).join(", ") || "none"));
        expect(r.filter((x) => x.cut).map((x) => x.t), "labels cut short " + where).toEqual([]);
        // On the bottom bar, labels side by side keep a gap between them (they read as separate words)
        if (where.startsWith("bottom")) {
            const lb = await page.evaluate(() => [...document.querySelectorAll(".app-tabs .app-tabs__b span")].map((s) => { const r = s.getBoundingClientRect(); return { t: (s.dataset.s && getComputedStyle(s).fontSize === "0px" ? s.dataset.s : s.textContent), l: r.left, r: r.right }; }));
            for (let i = 1; i < lb.length; i++) expect(lb[i].l - lb[i - 1].r, lb[i - 1].t + " and " + lb[i].t + " " + where).toBeGreaterThanOrEqual(3);
            console.log("TABS " + testInfo.project.name + " " + where + " labels: " + lb.map((x) => x.t).join(" | "));
        }
        await expectFits(page);
    };
    await fits("bottom");
    // The narrowest phones in use (360 px wide)
    if (page.viewportSize().width < 600) {
        const was = page.viewportSize();
        await page.setViewportSize({ width: 360, height: 780 });
        await page.waitForTimeout(300);
        await fits("bottom 360");
        await page.setViewportSize(was);
        await page.waitForTimeout(300);
    }
    // the Questions tab keeps its full name for screen readers, whatever its label shows
    await expect(page.locator('.app-tabs a[href="/locked/questions/"]')).toHaveAttribute("aria-label", "Questions");
    // From a book page: the tab offers a choice on the screen; the calendar folders are one tap from there
    await fold.click();
    await expect(page.locator(".fp .fp__sheet")).toBeVisible();
    await expect(fold).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(".fp .fp__i").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(".fp")).toHaveCount(0);
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    await expect(fold).toBeFocused();
    await fold.click();
    await page.locator(".fp a[href$=\"#cal=f\"]").click();
    await expect(page).toHaveURL(/\/locked\/#cal=f$/, { timeout: 20000 });
    await expect(page.locator(".cal .cal-title__t")).toHaveText("Folders", { timeout: 20000 });
    await expect(page.locator(".app-tabs .app-tabs__fold")).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".app-tabs .app-tabs__cal")).not.toHaveAttribute("aria-current", "page");
    await shots(page, testInfo, "tabs-folders");
    // A calendar view: Calendar is marked again
    await page.locator('.cal-seg [data-v="m"]').click();
    await page.waitForFunction(() => /^#cal=m\//.test(location.hash));
    await expect(page.locator(".app-tabs .app-tabs__cal")).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".app-tabs .app-tabs__fold")).not.toHaveAttribute("aria-current", "page");
    const month = await page.evaluate(() => location.hash);
    // Folders from inside the calendar: one more step in the history, so Back returns to the month
    await calFolders(page);
    await page.waitForFunction(() => location.hash === "#cal=f");
    await expect(page.locator(".cal .cal-title__t")).toHaveText("Folders");
    await expect(page.locator(".app-tabs .app-tabs__fold")).toHaveAttribute("aria-current", "page");
    // a tap on it while they show offers the choice again, and a tap outside leaves the folders as they were
    await page.locator(".app-tabs .app-tabs__fold").click();
    await expect(page.locator(".fp .fp__sheet")).toBeVisible();
    await page.locator(".fp .fp__scrim").click({ position: { x: 10, y: 10 } });
    await expect(page.locator(".fp")).toHaveCount(0);
    expect(await page.evaluate(() => location.hash)).toBe("#cal=f");
    await page.goBack();
    await page.waitForFunction((h) => location.hash === h, month);
    await expect(page.locator(".app-tabs .app-tabs__cal")).toHaveAttribute("aria-current", "page");
    // The tab bar drawn again while the folders show keeps Folders marked
    await calFolders(page);
    await page.waitForFunction(() => location.hash === "#cal=f");
    await page.evaluate(() => window.__appTabs());
    await expect(page.locator(".app-tabs .app-tabs__fold")).toHaveAttribute("aria-current", "page");
    // A page inside a folder: Folders stays marked, and the tab goes back up to every folder
    await page.locator('.cal-fv__acts [data-fv="newp"]').click();
    await page.locator('[data-fvf="newp"] input[name="newp"]').fill("Lyon notes " + (Date.now() % 100000));
    await page.locator('[data-fvf="newp"] button[type="submit"]').click();
    await page.waitForFunction(() => /^#cal=n\//.test(location.hash));
    await expect(page.locator(".app-tabs .app-tabs__fold")).toHaveAttribute("aria-current", "page");
    await calFolders(page);
    await page.waitForFunction(() => location.hash === "#cal=f");
    // Today and Calendar from the folders go back to a calendar view, and Calendar is marked
    await page.locator(".app-tabs [data-t=\"today\"]").click();
    await page.waitForFunction(() => /^#cal=d\//.test(location.hash));
    await expect(page.locator(".app-tabs .app-tabs__cal")).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".app-tabs .app-tabs__fold")).not.toHaveAttribute("aria-current", "page");
    await calFolders(page);
    await page.waitForFunction(() => location.hash === "#cal=f");
    await page.locator(".app-tabs .app-tabs__cal").click();
    await page.waitForFunction(() => /^#cal=[dwmy]\//.test(location.hash));
    await expect(page.locator(".app-tabs .app-tabs__cal")).toHaveAttribute("aria-current", "page");
    await calFolders(page);
    await page.waitForFunction(() => location.hash === "#cal=f");
    // On the side rail, all eight tabs fit from top to bottom
    await page.evaluate(() => window.__tabsPos.set("r"));
    await page.waitForTimeout(400);
    await fits("rail");
    await page.evaluate(() => window.__tabsPos.set("b"));
    // Closing the calendar unmarks both
    await page.locator('.cal-back[data-a="close"]').click();
    await expect(page.locator(".cal")).toHaveCount(0);
    await expect(page.locator(".app-tabs .app-tabs__fold")).not.toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.classList.contains("cal-fv-on"))).toBe(false);
    expect(errors).toEqual([]);
});
