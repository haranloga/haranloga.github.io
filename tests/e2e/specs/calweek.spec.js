const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// The calendar's week as a time grid (hours down, seven days across, study blocks placed by their times), the agenda
// beside it, study block alarms (minutes before, a time zone, a sound, a default zone kept on the device), the alarm
// ringing, and the Cards panel that opens a deck straight away.

const open = async (page, hash) => {
    if (!/\/locked\//.test(page.url())) await unlock(page, "/locked/");
    await page.goto("about:blank");
    await page.goto("/locked/" + hash);
    await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
    await expect(page.locator(".cal-body > *").first()).toBeVisible();
    await page.waitForTimeout(300);
};
const pad2 = (n) => String(n).padStart(2, "0");
const ymd = (d) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const dayRec = (page, y, k) => page.evaluate(async ([y2, k2]) => { const d = await window.__calStore.read(y2); return d.d[k2] || null; }, [y, k]);
const clearYear = (page, y, keys) => page.evaluate(async ([y2, ks]) => { await window.__calStore.update(y2, (c) => { ks.forEach((k) => { if (c.d[k]) { delete c.d[k].bk; c.d[k].t = Date.now(); } }); return c; }); }, [y, keys]);

test("week grid: seven day columns, tap an hour for a new block with an alarm, zone and sound", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await open(page, "#cal=w/2027-03-01");
    await page.evaluate(() => localStorage.removeItem("cal-tz-default"));
    // the week number, in the title and in the grid's corner
    await expect(page.locator(".cal-title__wk")).toHaveText("Week 9");
    await expect(page.locator(".cal-wg__wk")).toContainText("9");
    await expect(page.locator(".cal-wg__d")).toHaveCount(7);
    await expect(page.locator(".cal-wg__col")).toHaveCount(7);
    await expectFits(page);

    // a tap on Wednesday at about 15:15 opens a new one hour block from 15:00 (nothing is kept until Save)
    const pt = await page.evaluate(() => {
        const col = document.querySelector('[data-wcol="2027-03-03"]');
        let r = col.getBoundingClientRect();
        window.scrollTo({ top: scrollY + r.top + r.height * (15.25 / 24) - innerHeight / 2, behavior: "instant" });
        r = col.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height * (15.25 / 24) };
    });
    await page.mouse.click(pt.x, pt.y);
    const dlg = page.locator(".cal-dlg--bk");
    await expect(dlg).toBeVisible();
    await expect(dlg.locator("h2")).toHaveText("New study block");
    await expect(dlg.locator(".cal-bk-s")).toHaveValue("15:00");
    await expect(dlg.locator(".cal-bk-e")).toHaveValue("16:00");
    await expect(dlg.locator(".cal-bk-del")).toHaveCount(0);
    expect(await dayRec(page, 2027, "2027-03-03")).toBeNull();

    // any number of minutes before, another zone (kept as the default), and a sound
    await dlg.locator(".cal-bk-ti").fill("Grid test block");
    await dlg.locator(".cal-bk-al").selectOption("x");
    await expect(dlg.locator(".cal-bk-alx")).toBeVisible();
    await dlg.locator(".cal-bk-alx").fill("45");
    await dlg.locator(".cal-bk-tz").selectOption("Asia/Tokyo");
    await dlg.locator(".cal-bk-tzdef").check();
    await dlg.locator(".cal-bk-snd").selectOption("bell");
    await expect(dlg.locator(".cal-bk-tzh")).toContainText("Tokyo");
    await expect(dlg.locator(".cal-bk-alh")).toContainText("45 min before");
    await shots(page, testInfo, "cal-block-dialog");
    await dlg.locator('button[type="submit"]').click();
    await expect(dlg).toHaveCount(0);
    // the alarm's message offers the phone calendar (it rings with the screen off); one tap saves the .ics
    const offer = page.locator(".st-toast button", { hasText: "Add to phone calendar" });
    await expect(offer).toBeVisible({ timeout: 8000 });
    const [ics] = await Promise.all([page.waitForEvent("download"), offer.click()]);
    expect(ics.suggestedFilename()).toMatch(/\.ics$/);
    const icsText = require("fs").readFileSync(await ics.path(), "utf8");
    expect(icsText).toContain("TRIGGER:-PT45M");
    expect(icsText).toMatch(/DTSTART:\d{8}T\d{6}Z/); // a Tokyo block is written as the exact moment
    expect(icsText).toContain("SUMMARY:Grid test block");
    await expect.poll(async () => { const r = await dayRec(page, 2027, "2027-03-03"); const b = r && r.bk && r.bk[0]; return b ? [b.ti, b.s, b.e, b.al, b.tz, b.snd] : null; }).toEqual(["Grid test block", 900, 960, 45, "Asia/Tokyo", "bell"]);
    await expect(page.locator('[data-wcol="2027-03-03"] [data-wbk]')).toContainText("Grid test block");
    expect(await page.evaluate(() => localStorage.getItem("cal-tz-default"))).toBe("Asia/Tokyo");

    // the next new block starts in the default zone; back to My time clears the default
    await page.locator('.cal-tools > [data-a="menu"]').click();
    await page.locator('.cal-menu [data-a="add"]').click();
    await expect(dlg).toBeVisible();
    await expect(dlg.locator(".cal-bk-tz")).toHaveValue("Asia/Tokyo");
    await dlg.locator(".cal-bk-tz").selectOption("");
    await dlg.locator(".cal-bk-tzdef").check();
    await dlg.locator(".cal-bk-ti").fill("Second block");
    await dlg.locator('button[type="submit"]').click();
    await expect(dlg).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("cal-tz-default"))).toBeNull();

    // an existing block opens for editing, with Delete
    await page.locator('[data-wcol="2027-03-03"] [data-wbk]').first().click();
    await expect(dlg.locator("h2")).toHaveText("Study block");
    await expect(dlg.locator(".cal-bk-alx")).toHaveValue("45");
    await expect(dlg.locator(".cal-bk-snd")).toHaveValue("bell");
    await expect(dlg.locator(".cal-bk-del")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
    await expectFits(page);

    await clearYear(page, 2027, ["2027-03-01", "2027-03-02", "2027-03-03"]);
    expect(errors).toEqual([]);
});

test("study block cleaning: the alarm is clamped, an unknown zone or sound is dropped", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, "#cal=m/2027-04");
    await page.evaluate(async () => {
        const t = Date.now();
        await window.__calStore.update(2027, (c) => {
            c.d["2027-04-06"] = { t, bk: [
                { id: "bkclean1", t, s: 600, e: 660, al: 5000, tz: "Not/A_Zone", snd: "loud" },
                { id: "bkclean2", t, s: 700, e: 760, al: 10, tz: "Europe/London", snd: "chime" },
                { id: "bkclean3", t, s: 800, e: 860, tz: "Asia/Tokyo", snd: "digital" },
            ] };
            return c;
        });
    });
    const r = await dayRec(page, 2027, "2027-04-06");
    const by = Object.fromEntries(r.bk.map((b) => [b.id, b]));
    expect([by.bkclean1.al, by.bkclean1.tz, by.bkclean1.snd]).toEqual([1440, undefined, undefined]);
    expect([by.bkclean2.al, by.bkclean2.tz, by.bkclean2.snd]).toEqual([10, "Europe/London", undefined]); // chime is the default
    expect([by.bkclean3.al, by.bkclean3.tz, by.bkclean3.snd]).toEqual([undefined, "Asia/Tokyo", "digital"]);
    // the month shows the blocks as lines in the day
    await open(page, "#cal=m/2027-04"); // the calendar does not redraw for its own tab's saves
    await expect(page.locator('.cal-md[data-go="d/2027-04-06"] .cal-md__ev')).toHaveCount(3);
    await clearYear(page, 2027, ["2027-04-06"]);
    expect(errors).toEqual([]);
});

test("alarm: a block a few minutes away rings, in my time and in another zone", async ({ page }) => {
    test.setTimeout(120000);
    const errors = watchErrors(page);
    const now = new Date();
    test.skip(now.getHours() === 23 && now.getMinutes() > 40, "too close to midnight for a same-day block");
    await open(page, "#cal=m/" + ymd(now).slice(0, 7));
    await page.evaluate(() => { window.__seen = []; const o = window.__toast; window.__toast = (x, ...a) => { window.__seen.push(String(x)); return o && o(x, ...a); }; });
    const keys = await page.evaluate(async () => {
        const n = new Date(), p2 = (x) => String(x).padStart(2, "0"), t = Date.now();
        const k = n.getFullYear() + "-" + p2(n.getMonth() + 1) + "-" + p2(n.getDate()), m = n.getHours() * 60 + n.getMinutes() + 2;
        // the same moment written as Tokyo's clock, on Tokyo's day
        const p = {};
        new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t + 3 * 60000)).forEach((x) => { p[x.type] = x.value; });
        const kz = p.year + "-" + p.month + "-" + p.day, mz = (+p.hour % 24) * 60 + +p.minute;
        const add = (c, key, b) => { const r = c.d[key] || (c.d[key] = {}); r.bk = (r.bk || []).concat([b]); r.t = t; };
        await window.__calStore.update(n.getFullYear(), (c) => { add(c, k, { id: "bkring01", t, s: m, e: Math.min(1440, m + 30), ti: "Ring here", al: 2 }); return c; });
        await window.__calStore.update(+p.year, (c) => { if (mz < 1410) add(c, kz, { id: "bkring02", t, s: mz, e: mz + 30, ti: "Ring Tokyo", al: 3, tz: "Asia/Tokyo", snd: "beep" }); return c; });
        return [[n.getFullYear(), k], [+p.year, kz], mz < 1410];
    });
    await expect.poll(() => page.evaluate(() => window.__seen.join(" | ")), { timeout: 45000, intervals: [2000] }).toContain("Ring here");
    if (keys[2]) await expect.poll(() => page.evaluate(() => window.__seen.join(" | ")), { timeout: 45000, intervals: [2000] }).toContain("Tokyo time");
    // each block rings once
    const n1 = await page.evaluate(() => window.__seen.filter((x) => /Ring here/.test(x)).length);
    await page.waitForTimeout(21000);
    expect(await page.evaluate(() => window.__seen.filter((x) => /Ring here/.test(x)).length)).toBe(n1);
    await page.evaluate(async (ks) => {
        for (const [y, k] of ks) await window.__calStore.update(y, (c) => { const r = c.d[k]; if (r && r.bk) { r.bk = r.bk.filter((b) => !/^bkring/.test(b.id)); r.t = Date.now(); } return c; });
    }, keys.slice(0, 2));
    expect(errors).toEqual([]);
});

test("Cards panel: every deck in one list, a deck opens straight into its cards", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await page.waitForTimeout(800);
    const tab = page.locator('.app-tabs [data-t="cards"]');
    if (await tab.isVisible().catch(() => false)) await tab.click();
    else await page.evaluate(() => window.__cardsHub());
    const hub = page.locator(".cdh");
    await expect(hub).toBeVisible();
    await expect(hub.locator(".cdh__r").first()).toBeVisible();
    await expectFits(page);
    await shots(page, testInfo, "cards-panel");
    await hub.locator('[data-deck="test-book"]').click();
    const fc = page.locator(".fc");
    await expect(fc).toBeVisible({ timeout: 20000 });
    await expect(hub).toBeHidden();
    await fc.locator(".fc__x").first().click();
    await expect(fc).toHaveCount(0);
    await expect(hub).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(hub).toHaveCount(0);
    expect(errors).toEqual([]);
});

test("Today tab: opens today's day in the calendar", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/");
    await page.waitForTimeout(800);
    const tab = page.locator('.app-tabs [data-t="today"]');
    test.skip(!(await tab.isVisible().catch(() => false)), "the tab bar shows on phones and touch tablets only");
    await tab.click();
    const k = ymd(new Date());
    await page.waitForFunction((x) => location.pathname === "/locked/" && location.hash === "#cal=d/" + x, k, { timeout: 20000 });
    await expect(page.locator(".cal")).toHaveAttribute("data-v", "d");
    expect(errors).toEqual([]);
});
