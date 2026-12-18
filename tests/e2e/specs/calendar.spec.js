const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// The calendar: writing that belongs to its own year, month, week or day; the live age counter; the date moving on at
// midnight; folders shared by the whole calendar, with pages inside them; the tab bar on the left or right.

// The library is unlocked first (its key is kept for 7 days in the test browser), then the calendar address is loaded
// fresh, as when it is opened from a link or reloaded
// Folders: the bar button, or on a phone (where that button is hidden) the More menu item
const folders = async (page) => {
    const b = page.locator('.cal-tools > [data-a="folders"]');
    if (await b.isVisible()) return b.click();
    await page.locator('.cal-tools > [data-a="menu"]').click();
    await page.locator('.cal-menu [data-a="folders"]').click();
};
const open = async (page, hash) => {
    if (!/\/locked\//.test(page.url())) await unlock(page, "/locked/");
    await page.goto("about:blank");
    await page.goto("/locked/" + hash);
    await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
    await expect(page.locator(".cal-body > *").first()).toBeVisible();
    await page.waitForTimeout(300);
};
const goHash = async (page, h) => {
    await page.evaluate((x) => { location.hash = x; }, h);
    await page.waitForFunction((x) => location.hash === x, h);
    // the view for that address is drawn (it is read first, and until then the old view and its boxes stay)
    await page.waitForFunction((x) => { const c = document.querySelector(".cal"); return !!c && c.dataset.shown === x && !document.documentElement.classList.contains("cal-vt"); }, h, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(300);
};
const pad2 = (n) => String(n).padStart(2, "0");
const ymd = (d) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const rawHas = (page, key, text) => page.evaluate(([k, t]) => {
    const v = (typeof LS !== "undefined" && LS.getItem ? LS.getItem(k) : null) || localStorage.getItem(k) || "";
    return { has: !!v, plain: v.indexOf(t) >= 0 };
}, [key, text]);

test("age counter: the ages are right, it is saved encrypted and shows after a reload", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await open(page, "#cal=m/2026-12");
    // the arithmetic, with the hard cases
    const r = await page.evaluate(() => {
        const a = window.__calendar.age;
        const f = (x) => x && [x.y, x.m, x.d, x.h, x.min].join(",");
        return {
            normal: f(a("1995-06-19", "", new Date(2026, 11, 16, 10, 5))),
            leapBorn: f(a("2000-02-29", "", new Date(2001, 1, 28, 0, 0))),
            leapBornMarch: f(a("2000-02-29", "", new Date(2001, 2, 1, 0, 0))),
            born31: f(a("2000-01-31", "", new Date(2000, 1, 29, 12, 0))),
            born31b: f(a("2000-01-31", "", new Date(2000, 2, 30, 0, 0))),
            withTime: f(a("2000-01-01", "23:30", new Date(2000, 0, 2, 0, 15))),
            beforeTime: f(a("2000-01-01", "23:30", new Date(2001, 0, 1, 23, 29))),
            yearEnd: f(a("1999-12-31", "", new Date(2000, 11, 31, 0, 0))),
            future: a("2030-01-01", "", new Date(2026, 11, 16)),
            sameMinute: f(a("2026-12-16", "", new Date(2026, 11, 16, 0, 0))),
        };
    });
    expect(r.normal).toBe("31,5,27,10,5");
    expect(r.leapBorn).toBe("1,0,0,0,0");
    expect(r.leapBornMarch).toBe("1,0,1,0,0");
    expect(r.born31).toBe("0,1,0,12,0");
    expect(r.born31b).toBe("0,1,30,0,0");
    expect(r.withTime).toBe("0,0,0,0,45");
    expect(r.beforeTime).toBe("0,11,30,23,59");
    expect(r.yearEnd).toBe("1,0,0,0,0");
    expect(r.future).toBeNull();
    expect(r.sameMinute).toBe("0,0,0,0,0");
    // set it once in the app
    // no reminder in the bar; it is set from More > Age counter
    await expect(page.locator(".cal-chip--age")).toHaveCount(0);
    await page.locator('.cal-tools > [data-a="menu"]').click();
    await page.locator('.cal-menu [data-a="age"]').click();
    const dlg = page.locator(".cal-dlg--age");
    await expect(dlg).toBeVisible();
    // a day that hasn't come is refused
    await dlg.locator(".cal-age-d").fill("2099-01-01");
    await dlg.locator('button[type="submit"]').click();
    await expect(dlg.locator(".ldb__msg")).not.toHaveText("");
    await dlg.locator(".cal-age-d").fill("1995-06-19");
    await dlg.locator('button[type="submit"]').click();
    await expect(dlg).toHaveCount(0);
    await expect(page.locator(".cal-age__t")).toHaveText(/^\d+y \d+m \d+d \d+h \d\dm$/);
    await expectFits(page);
    await shots(page, testInfo, "cal-age");
    // stored only encrypted: the date is not in the saved value
    await expect.poll(async () => (await rawHas(page, "cal:me", "1995")).has, { timeout: 8000 }).toBe(true);
    expect((await rawHas(page, "cal:me", "1995")).plain).toBe(false);
    await page.waitForTimeout(600);
    await open(page, "#cal=d/" + ymd(new Date()));
    await expect(page.locator(".cal-age__t")).toHaveText(/^\d+y \d+m \d+d \d+h \d\dm$/);
    // Hide keeps the birthday
    await page.locator(".cal-chip--age").click();
    await page.locator(".cal-age-off").check();
    await page.locator('.cal-dlg--age button[type="submit"]').click();
    await expect(page.locator(".cal-chip--age")).toHaveCount(0);
    expect(errors).toEqual([]);
});

test("writing belongs to its own year, month, week and day, typed or drawn", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await open(page, "#cal=y/2026");
    const note = page.locator(".cal-ptx");
    // typed: each view keeps its own note
    const cases = [["#cal=y/2026", "#cal=y/2027", "Goals for 2026"], ["#cal=m/2026-12", "#cal=m/2027-01", "December plan"], ["#cal=w/2026-12-14", "#cal=w/2026-12-21", "This week"]];
    for (const [a, b, text] of cases) {
        await goHash(page, a);
        await expect(note).toBeVisible();
        await note.fill(text);
        await expect(page.locator(".cal-pnote .cal-saved")).toHaveText(/Saved/, { timeout: 8000 });
        await goHash(page, b);
        await expect(note).toHaveValue("");
        await goHash(page, a);
        await expect(note).toHaveValue(text);
    }
    // the day's own note is separate from the week's
    await goHash(page, "#cal=d/2026-12-16");
    await expect(page.locator(".cal-tx")).toHaveValue("");
    await expectFits(page);
    // drawn on the year: only that year has the drawing
    await goHash(page, "#cal=y/2026");
    const fab = page.locator(".ink-fab").filter({ visible: true }).first();
    await fab.click();
    // write in the middle of the part of the sheet that is on screen, away from the bars at the top and bottom
    await page.locator(".cal-sheet").first().scrollIntoViewIfNeeded();
    const { x0, y0 } = await page.evaluate(() => {
        const r = document.querySelector(".cal-sheet").getBoundingClientRect();
        const top = Math.max(r.top, 0), bot = Math.min(r.bottom, innerHeight);
        return { x0: r.left + r.width * 0.3, y0: Math.round((top + bot) / 2) };
    });
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + i * 10, y0 + (i % 3) * 5);
    await page.mouse.up();
    await page.locator('[data-i="toggle"][aria-label="Done"]').filter({ visible: true }).first().click();
    await expect.poll(async () => (await rawHas(page, "ink:/locked/calendar/y/2026/", "x")).has, { timeout: 8000 }).toBe(true);
    expect((await rawHas(page, "ink:/locked/calendar/y/2027/", "x")).has).toBe(false);
    await shots(page, testInfo, "cal-year-written");
    // the notes stay after a reload
    await open(page, "#cal=m/2026-12");
    await expect(page.locator(".cal-ptx")).toHaveValue("December plan");
    // stored encrypted
    expect((await rawHas(page, "cal:periods", "December plan")).plain).toBe(false);
    expect(errors).toEqual([]);
});

test("folders: shared by the whole calendar, pages inside, rename, move, delete with Undo, deep links", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const k = ymd(new Date()), tag = String(Date.now() % 100000), fa = "Exams " + tag, fb = "Physics " + tag, fin = "Finals " + tag; // a retry finds the first try's folders, so names are unique
    const sec = page.locator("section.cal, .cal").first();
    const names = () => page.locator(".cal-fv__res .cal-fc__n").allTextContents();
    const undo = () => page.locator(".st-toast button", { hasText: "Undo" }).last().click();
    await open(page, "#cal=m/" + k.slice(0, 7));
    // Folders from the month: every folder, in place of the month, with no day or date controls
    await folders(page);
    await expect(page).toHaveURL(/#cal=f$/);
    await expect(sec).toHaveAttribute("data-v", "f");
    await expect(page.locator(".cal-title__t")).toHaveText("Folders");
    await expect(page.locator(".cal-nav")).toBeHidden();
    // a new folder opens at once, empty, with a way to add its first page
    await page.locator('.cal-fv__acts [data-fv="newf"]').click();
    await expect(page.locator('[data-fvf="newf"] input[name="newf"]')).toBeFocused();
    await page.locator('[data-fvf="newf"] input[name="newf"]').fill(fa);
    await page.locator('[data-fvf="newf"] button[type="submit"]').click();
    await expect(page).toHaveURL(/#cal=f\/f[a-z0-9]+$/);
    const fidA = (await page.evaluate(() => location.hash)).slice(7);
    await expect(page.locator(".cal-fv__h")).toHaveText(fa);
    await expect(page.locator(".cal-fv__empty")).toBeVisible();
    await expectFits(page);
    // the same name again is refused (case does not count); Esc closes the form, even while typing in it
    await page.locator('.cal-crumb[data-fv="home"]').click();
    await expect(page).toHaveURL(/#cal=f$/);
    await page.locator('.cal-fv__acts [data-fv="newf"]').click();
    await page.locator('[data-fvf="newf"] input[name="newf"]').fill(fa.toLowerCase());
    await page.locator('[data-fvf="newf"] button[type="submit"]').click();
    await expect(page.locator('[data-fvf="newf"] .cal-fv__msg')).toContainText("already have a folder");
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-fvf="newf"]')).toHaveCount(0);
    await expect(page).toHaveURL(/#cal=f$/);
    // a second folder, and a page inside it
    await page.locator('.cal-fv__acts [data-fv="newf"]').click();
    await page.locator('[data-fvf="newf"] input[name="newf"]').fill(fb);
    await page.locator('[data-fvf="newf"] button[type="submit"]').click();
    await expect(page.locator(".cal-fv__h")).toHaveText(fb);
    await page.locator('.cal-fv__acts [data-fv="newp"]').click();
    await page.locator('[data-fvf="newp"] input[name="newp"]').fill("Ohm's law");
    await page.locator('[data-fvf="newp"] button[type="submit"]').click();
    await expect(page).toHaveURL(/#cal=n\/n[a-z0-9]+$/);
    const id = (await page.evaluate(() => location.hash)).slice(7);
    await expect(sec).toHaveAttribute("data-v", "n");
    await expect(page.locator(".cal-nti")).toHaveValue("Ohm's law");
    await expect(page.locator(".cal-ntx")).toBeFocused();
    await expect(page.locator(".cal-crumbs")).toContainText(fb);
    await page.locator(".cal-ntx").fill("V = IR");
    await expect(page.locator(".cal-nsaved")).not.toHaveText(/Saving/, { timeout: 8000 });
    await expectFits(page);
    await shots(page, testInfo, "cal-page");
    // the title changes in place, the crumbs and the bar follow
    await page.locator(".cal-nti").fill("Ohm's law notes");
    await page.locator(".cal-nti").press("Tab");
    await expect(page.locator(".cal-crumb.is-here")).toHaveText("Ohm's law notes", { timeout: 8000 });
    await expect(page.locator(".cal-title__t")).toHaveText("Ohm's law notes");
    // moved to the other folder from its folder menu
    await page.locator(".cal-nsel").selectOption({ label: fa });
    await expect(page.locator(".cal-crumbs")).toContainText(fa);
    await expect(page.locator(".st-toast")).toContainText("Moved to " + fa);
    // the folder lists it with its text; the old folder is empty
    await page.locator(".cal-crumb", { hasText: fa }).click();
    await expect(page).toHaveURL(new RegExp("#cal=f/" + fidA + "$"));
    await expect(page.locator(".cal-pr", { hasText: "Ohm's law notes" })).toContainText("V = IR");
    await shots(page, testInfo, "cal-folder");
    // a page is on no day
    await goHash(page, "#cal=d/" + k);
    await expect(sec).toHaveAttribute("data-v", "d");
    await expect(page.locator(".cal-pages")).not.toContainText("Ohm");
    await expect(page.locator(".cal-pg--note")).toHaveCount(0);
    // rename a folder; a name another folder has is refused
    await goHash(page, "#cal=f/" + fidA);
    await page.locator('.cal-fv__acts [data-fv="ren"]').click();
    await page.locator('[data-fvf="ren"] input[name="ren"]').fill(fb);
    await page.locator('[data-fvf="ren"] button[type="submit"]').click();
    await expect(page.locator('[data-fvf="ren"] .cal-fv__msg')).toContainText("already have a folder");
    await page.locator('[data-fvf="ren"] input[name="ren"]').fill(fin);
    await page.locator('[data-fvf="ren"] button[type="submit"]').click();
    await expect(page.locator(".cal-fv__h")).toHaveText(fin);
    // every folder: both cards, and the page among the recent pages with its folder's name
    await page.locator('.cal-crumb[data-fv="home"]').click();
    await expect.poll(names).toEqual(expect.arrayContaining([fin, fb]));
    await expect(page.locator(".cal-pr", { hasText: "Ohm's law notes" }).first()).toContainText(fin);
    await expectFits(page);
    await shots(page, testInfo, "cal-folders");
    // delete a folder and keep its page: it is a loose page now; Undo puts the folder back with the page in it
    await page.locator(".cal-fc__b", { hasText: fin }).click();
    await page.locator('.cal-fv__acts [data-fv="del"]').click();
    await page.locator('[data-fv="delkeep"]').click();
    await expect(page).toHaveURL(/#cal=f$/);
    await expect(page.locator(".cal-fc__b", { hasText: fin })).toHaveCount(0);
    await expect(page.locator(".cal-fc.is-loose")).toContainText("1 page");
    await undo();
    await expect(page.locator(".cal-fc__b", { hasText: fin })).toContainText("1 page");
    await expect(page.locator(".cal-fc.is-loose")).toHaveCount(0);
    // an empty folder is deleted with one press, and comes back with Undo
    await page.locator(".cal-fc__b", { hasText: fb }).click();
    await expect(page.locator(".cal-fv__empty")).toBeVisible();
    await page.locator('.cal-fv__acts [data-fv="del"]').click();
    await page.locator('[data-fv="delkeep"]').click();
    await expect(page.locator(".cal-fc__b", { hasText: fb })).toHaveCount(0);
    await undo();
    await expect(page.locator(".cal-fc__b", { hasText: fb })).toBeVisible();
    // the deep link opens the page; Esc goes up to its folder
    await goHash(page, "#cal=n/" + id);
    await expect(page.locator(".cal-ntx")).toHaveValue("V = IR");
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(new RegExp("#cal=f/" + fidA + "$"));
    // delete the page: back in its folder; Undo brings it back with its text
    await page.locator(".cal-pr", { hasText: "Ohm's law notes" }).click();
    await page.locator('[data-fv="pdel"]').click();
    await expect(page).toHaveURL(new RegExp("#cal=f/" + fidA + "$"));
    await expect(page.locator(".cal-pr")).toHaveCount(0);
    await undo();
    await expect(page.locator(".cal-pr", { hasText: "Ohm's law notes" })).toBeVisible();
    // after a reload everything is still there, the folder's link works, and it is stored encrypted
    await page.waitForTimeout(600);
    await open(page, "#cal=n/" + id);
    await expect(page.locator(".cal-ntx")).toHaveValue("V = IR");
    await expect(page.locator(".cal-crumbs")).toContainText(fin);
    expect((await rawHas(page, "cal:notes", "V = IR")).plain).toBe(false);
    expect((await rawHas(page, "cal:notes", fin)).plain).toBe(false);
    await goHash(page, "#cal=f/" + fidA);
    await expect(page.locator(".cal-fv__h")).toHaveText(fin);
    // a deleted page's link says so and shows every folder instead
    await page.locator(".cal-pr", { hasText: "Ohm's law notes" }).click();
    await page.locator('[data-fv="pdel"]').click();
    await expect(page).toHaveURL(new RegExp("#cal=f/" + fidA + "$"));
    await page.evaluate((x) => { location.hash = x; }, "#cal=n/" + id);
    await expect(page.locator(".st-toast")).toContainText("That page was deleted");
    await expect(page).toHaveURL(/#cal=f$/);
    expect(errors).toEqual([]);
});

test.describe("the date moves on at midnight", () => {
    test.use({ timezoneId: "Asia/Colombo" });
    test("today's day view follows to the next day", async ({ page }) => {
        const errors = watchErrors(page);
        await page.clock.install({ time: new Date("2026-12-16T23:58:40+05:30") });
        await open(page, "#cal=d/2026-12-16");
        await expect(page.locator(".cal-title__t")).toContainText("16");
        await page.clock.fastForward("02:30");
        await page.waitForTimeout(800);
        await expect(page.locator(".cal-title__t")).toContainText("17", { timeout: 10000 });
        await expect(page).toHaveURL(/#cal=d\/2026-12-17/);
        // a day you went to yourself stays put
        await goHash(page, "#cal=d/2026-12-10");
        await page.clock.fastForward("24:00:00");
        await page.waitForTimeout(800);
        await expect(page).toHaveURL(/#cal=d\/2026-12-10/);
        expect(errors).toEqual([]);
    });
});

test("tab bar on the left or right: held handle menu, kept after a reload, nothing covered", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await page.waitForTimeout(600);
    const grip = page.locator(".app-tabs__grip");
    await expect(grip).toBeVisible();
    const pick = async (pos) => {
        // nothing (a view move, a layer) may stand over the handle: the press must reach it
        await page.waitForFunction(() => !/\bcal-vt\b/.test(document.documentElement.className), null, { timeout: 5000 });
        await expect.poll(() => page.evaluate(() => {
            const g = document.querySelector(".app-tabs__grip"), r = g.getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return el && g.contains(el) ? "grip" : el ? el.tagName + "." + String(el.className).slice(0, 60) : "nothing";
        }), { timeout: 5000 }).toBe("grip");
        const g = await grip.boundingBox();
        await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(800);
        await page.mouse.up();
        const menu = page.locator(".app-tabs__pos");
        await expect(menu).toBeVisible();
        await menu.locator(`[data-pos="${pos}"]`).click();
        await page.waitForTimeout(500);
    };
    const check = async (side) => {
        const bar = await page.locator(".app-tabs").boundingBox(), vw = page.viewportSize().width, vh = page.viewportSize().height;
        expect(bar.height).toBeGreaterThan(vh * 0.8);
        if (side === "l") expect(bar.x).toBeLessThanOrEqual(1); else expect(bar.x + bar.width).toBeGreaterThanOrEqual(vw - 1);
        const c = await page.locator("[data-locked-content]").boundingBox();
        if (side === "l") expect(c.x).toBeGreaterThanOrEqual(bar.x + bar.width - 20); else expect(c.x + c.width).toBeLessThanOrEqual(bar.x + 20);
        await expectFits(page);
    };
    await pick("l");
    await expect(page.locator("html")).toHaveClass(/tabs-l/);
    await check("l");
    await shots(page, testInfo, "tabs-left");
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await page.waitForTimeout(600);
    await expect(page.locator("html")).toHaveClass(/tabs-l/);
    await pick("r");
    await expect(page.locator("html")).toHaveClass(/tabs-r/);
    await check("r");
    // the calendar fits beside the rail, turned or not
    await open(page, "#cal=m/2026-12");
    const cal = await page.locator(".cal").boundingBox(), bar = await page.locator(".app-tabs").boundingBox();
    expect(cal.x + cal.width).toBeLessThanOrEqual(bar.x + 2);
    expect(cal.x).toBeGreaterThanOrEqual(-1);
    await expectFits(page);
    await shots(page, testInfo, "tabs-right-calendar");
    const vs = page.viewportSize();
    await page.setViewportSize({ width: vs.height, height: vs.width });
    await page.waitForTimeout(600);
    await expectFits(page);
    await page.setViewportSize(vs);
    await page.waitForTimeout(600);
    await expectFits(page);
    // back to the bottom
    await pick("b");
    await expect(page.locator("html")).not.toHaveClass(/tabs-side/);
    expect(await page.evaluate(() => localStorage.getItem("tabs-pos"))).toBeNull();
    expect(errors).toEqual([]);
});

// Moves between periods and views (paint() in calendar.js through the shared window.__viewMove): the next or previous
// period slides, a tapped cell grows into its day or month, a bigger view shrinks back into the cell, a folder or page
// opened from Folders grows out of its card or row. Each move is one view transition that the browser accepts (no clashing names), and
// leaves no class or name behind. Never while the pen is on, while a text box has the focus, or under reduced motion.
test("moves between views: slide, grow and shrink, none with the pen, typing or reduced motion", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await open(page, "#cal=m/2026-12");
    await page.evaluate(() => {
        window.__vtLog = [];
        const orig = document.startViewTransition.bind(document);
        document.startViewTransition = (a) => {
            const root = document.documentElement;
            const e = { cls: [...root.classList].filter((c) => c.startsWith("cal-vt--")).join(" "), ghost: !!document.querySelector(".cal-ghost"), zoom: !!document.querySelector('[style*="view-transition-name"]'), ok: null, done: false };
            const vt = orig(a);
            window.__vtLog.push(e);
            vt.ready.then(() => { e.ok = true; }, (err) => { e.ok = String((err && err.message) || err); });
            vt.finished.finally(() => { e.done = true; });
            return vt;
        };
    });
    const last = () => page.evaluate(() => window.__vtLog[window.__vtLog.length - 1] || null);
    const count = () => page.evaluate(() => window.__vtLog.length);
    const settled = async () => {
        await page.waitForFunction(() => window.__vtLog.every((e) => e.done) && !/\bcal-vt\b/.test(document.documentElement.className), null, { timeout: 5000 });
        // nothing keeps a transition name once the move is over (a second element with the same name would stop the next one)
        expect(await page.evaluate(() => [...document.querySelectorAll(".cal [style*='view-transition-name'], .cal-ghost")].filter((el) => el.classList.contains("cal-ghost") || el.style.viewTransitionName).length)).toBe(0);
    };
    const moved = async (cls, hash, more) => {
        await page.waitForFunction((h) => location.hash === h, hash);
        await settled();
        const e = await last();
        expect(e.cls).toBe(cls);
        expect(e.ok).toBe(true);
        if (more) more(e);
    };
    await page.locator('.cal-nav [data-a="next"]').click();
    await moved("cal-vt--next", "#cal=m/2027-01");
    await page.locator('.cal-nav [data-a="prev"]').click();
    await moved("cal-vt--prev", "#cal=m/2026-12");
    // a day cell grows into the day
    await page.locator('.cal-md[data-go="d/2026-12-15"]').click();
    await moved("cal-vt--deeper", "#cal=d/2026-12-15", (e) => expect(e.zoom).toBe(true));
    await expect(page.locator(".cal-title__t")).toContainText("15");
    // the week, then the year: each shrinks back into the cell the old view stood for
    await page.locator('.cal-seg [data-v="w"]').click();
    await moved("cal-vt--wider", "#cal=w/2026-12-14");
    await page.locator('.cal-seg [data-v="y"]').click();
    await moved("cal-vt--wider", "#cal=y/2026");
    await shots(page, testInfo, "cal-move-year");
    // a month's name in the year grows into the month
    await page.locator('.cal-ym__t[data-go="m/2026-03"]').click();
    await moved("cal-vt--deeper", "#cal=m/2026-03", (e) => expect(e.zoom).toBe(true));
    // browser back: the month shrinks back into the year
    await page.goBack();
    await moved("cal-vt--wider", "#cal=y/2026");
    await expectFits(page);

    // a folder grows out of its card, a page out of its row, and going up shrinks each back into it
    await folders(page);
    await page.waitForFunction(() => location.hash === "#cal=f");
    await settled();
    const tag = String(Date.now() % 100000), trip = "Trips " + tag, mv = "Moves " + tag; // a retry finds the first try's folder, and names are unique
    await page.locator('.cal-fv__acts [data-fv="newf"]').click();
    await page.locator('[data-fvf="newf"] input[name="newf"]').fill(trip);
    await page.locator('[data-fvf="newf"] button[type="submit"]').click();
    await page.waitForFunction(() => /^#cal=f\/f/.test(location.hash));
    await settled();
    const fh = await page.evaluate(() => location.hash);
    await page.locator('.cal-fv__acts [data-fv="newp"]').click();
    await page.locator('[data-fvf="newp"] input[name="newp"]').fill(mv);
    await page.locator('[data-fvf="newp"] button[type="submit"]').click();
    await page.waitForFunction(() => /^#cal=n\/n/.test(location.hash));
    await settled();
    const ph = await page.evaluate(() => location.hash);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.locator('.cal-crumb[data-fv="home"]').click();
    await moved("cal-vt--wider", "#cal=f");
    await page.locator(".cal-fc__b", { hasText: trip }).click();
    await moved("cal-vt--deeper", fh, (e) => expect(e.zoom).toBe(true));
    await page.locator(".cal-pr", { hasText: mv }).click();
    await moved("cal-vt--deeper", ph, (e) => expect(e.zoom).toBe(true));
    await expect(page.locator(".cal-nti")).toHaveValue(mv);
    await page.goBack();
    await moved("cal-vt--wider", fh);
    await expect(page.locator(".cal-pr", { hasText: mv })).toBeVisible();

    // typing: no move is blended (the caret stays where it is), but the view still changes
    await goHash(page, "#cal=m/2026-12");
    await settled();
    let n = await count();
    await page.locator(".cal-ptx").focus();
    await page.evaluate(() => document.querySelector('.cal-nav [data-a="next"]').click());
    await page.waitForFunction(() => location.hash === "#cal=m/2027-01");
    await page.waitForTimeout(300);
    expect(await count()).toBe(n);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    // the pen on: the same
    const fab = page.locator(".ink-fab").filter({ visible: true }).first();
    await fab.click();
    await expect(page.locator("html")).toHaveClass(/\bink-on\b/);
    n = await count();
    await page.evaluate(() => document.querySelector('.cal-nav [data-a="prev"]').click());
    await page.waitForFunction(() => location.hash === "#cal=m/2026-12");
    await page.waitForTimeout(300);
    expect(await count()).toBe(n);
    await page.locator(".ink-done").filter({ visible: true }).first().click(); // while the pen is on, its button is the bar's Done
    await expect(page.locator("html")).not.toHaveClass(/\bink-on\b/);
    // reduced motion: instant
    await page.emulateMedia({ reducedMotion: "reduce" });
    n = await count();
    await page.locator('.cal-nav [data-a="next"]').click();
    await page.waitForFunction(() => location.hash === "#cal=m/2027-01");
    await page.waitForTimeout(300);
    expect(await count()).toBe(n);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    expect(errors).toEqual([]);
});

// Fingers on the sheet, sent as touch pointer events: a sideways swipe moves a period, an upright one scrolls, two fingers
// zoom between day, week, month and year, Ctrl and the wheel do the same, and nothing moves near the edges or with the pen
test("swipe and pinch: next and previous, back to the same place, zoom in and out", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await open(page, "#cal=m/2026-12");
    // id 1 is the first finger; any other is a second one
    const touch = (type, id, x, y) => page.evaluate(([t, i, a, b]) => {
        const el = (t === "pointerdown" ? document.elementFromPoint(a, b) : null) || document.querySelector(".cal-body");
        const target = t === "pointerdown" ? el : (window.__gT && window.__gT[i]) || el;
        if (t === "pointerdown") (window.__gT = window.__gT || {})[i] = el;
        target.dispatchEvent(new PointerEvent(t, { pointerId: i, pointerType: "touch", isPrimary: i === 1, clientX: a, clientY: b, bubbles: true, cancelable: true, composed: true, buttons: t === "pointerup" ? 0 : 1 }));
    }, [type, id, x, y]);
    const box = async () => page.evaluate(() => { window.scrollTo({ top: 0, behavior: "instant" }); const r = document.querySelector(".cal-body .cal-frame").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const swipe = async (dx, dy, opt = {}) => {
        const b = await box();
        const x0 = opt.x0 != null ? opt.x0 : b.x + b.w / 2, y0 = Math.max(b.y, 150) + 60;
        await touch("pointerdown", 1, x0, y0);
        for (let i = 1; i <= 8; i++) { if (opt.ms) await page.waitForTimeout(opt.ms); await touch("pointermove", 1, x0 + (dx * i) / 8, y0 + (dy * i) / 8); if (i === 4 && opt.mid) await opt.mid(); }
        await touch("pointerup", 1, x0 + dx, y0 + dy);
    };
    const hashIs = (h) => page.waitForFunction((x) => location.hash === x, h, { timeout: 8000 });
    const clean = async () => {
        await page.waitForFunction(() => !document.querySelector(".cal-peek") && !document.querySelector(".cal.is-swiping") && !document.querySelector(".cal-body").style.transform && !document.documentElement.classList.contains("cal-vt"), null, { timeout: 5000 });
    };

    // a long swipe to the left: the next month, which was showing beside the sheet while the finger moved
    const w = (await box()).w;
    let peek = null;
    await swipe(-w * 0.6, 4, { mid: async () => { peek = await page.evaluate(() => { const p = document.querySelector(".cal-peek"); return p && { dir: p.dataset.dir, title: (p.textContent || "").length > 0 }; }); } });
    expect(peek).toEqual({ dir: "1", title: true });
    await hashIs("#cal=m/2027-01");
    await clean();
    // and back to the right
    await swipe(w * 0.6, 0);
    await hashIs("#cal=m/2026-12");
    await clean();
    // a short slow drag springs back; an upright one is a scroll; a swipe from the screen's edge is the phone's back gesture
    await swipe(-w * 0.1, 0, { ms: 80 }); // slow, so it is not a flick (synthetic moves come a few ms apart)
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => location.hash)).toBe("#cal=m/2026-12");
    await clean();
    await swipe(10, 200);
    await swipe(-w * 0.6, 0, { x0: 8 });
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => location.hash)).toBe("#cal=m/2026-12");
    // the tap that ends a swipe does not open the cell under it
    await expect(page.locator(".cal-title__t")).toContainText("2026");

    // two fingers apart: into the week of the day under them
    const b = await box();
    const day = page.locator('.cal-md[data-go="d/2026-12-16"]');
    await day.scrollIntoViewIfNeeded();
    const c = await day.boundingBox();
    const cx = c.x + c.width / 2, cy = c.y + c.height / 2;
    await touch("pointerdown", 1, cx - 20, cy);
    await touch("pointerdown", 2, cx + 20, cy);
    for (let i = 1; i <= 6; i++) { await touch("pointermove", 1, cx - 20 - i * 15, cy); await touch("pointermove", 2, cx + 20 + i * 15, cy); }
    await touch("pointerup", 1, cx - 110, cy);
    await touch("pointerup", 2, cx + 110, cy);
    await hashIs("#cal=w/2026-12-14");
    await clean();
    // together: back out to the month
    const b2 = await box();
    const mx = b2.x + b2.w / 2, my = Math.max(b2.y, 150) + 60;
    await touch("pointerdown", 1, mx - 150, my);
    await touch("pointerdown", 2, mx + 150, my);
    for (let i = 1; i <= 6; i++) { await touch("pointermove", 1, mx - 150 + i * 20, my); await touch("pointermove", 2, mx + 150 - i * 20, my); }
    await touch("pointerup", 1, mx - 30, my);
    await touch("pointerup", 2, mx + 30, my);
    await hashIs("#cal=m/2026-12");
    await clean();
    expect(b.w).toBeGreaterThan(0);

    // Ctrl and the wheel on the sheet: out to the year, one level for one movement
    const wheel = (dy) => page.evaluate((d) => {
        const f = document.querySelector(".cal-body .cal-frame"), r = f.getBoundingClientRect();
        for (let i = 0; i < 4; i++) f.dispatchEvent(new WheelEvent("wheel", { deltaY: d, ctrlKey: true, clientX: r.left + r.width / 2, clientY: r.top + 40, bubbles: true, cancelable: true }));
    }, dy);
    await wheel(40);
    await hashIs("#cal=y/2026");
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => location.hash)).toBe("#cal=y/2026");

    // the pen on: a finger swipe moves nothing
    await goHash(page, "#cal=m/2026-12");
    const fab = page.locator(".ink-fab").filter({ visible: true }).first();
    await fab.click();
    await expect(page.locator("html")).toHaveClass(/\bink-on\b/);
    await swipe(-w * 0.6, 0);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => location.hash)).toBe("#cal=m/2026-12");
    await page.locator(".ink-done").filter({ visible: true }).first().click();
    await expect(page.locator("html")).not.toHaveClass(/\bink-on\b/);

    // reduced motion: the swipe still moves, at once
    await page.emulateMedia({ reducedMotion: "reduce" });
    await swipe(-w * 0.6, 0);
    await hashIs("#cal=m/2027-01");
    await clean();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expectFits(page);
    await shots(page, testInfo, "cal-swipe");
    expect(errors).toEqual([]);
});

// The day's study timeline: drag to make a block, a finger holds first, tap to edit, arrows move it, blocks that overlap
// sit side by side, delete with Undo, kept encrypted and after a reload
test("study timeline: make, edit, move, overlap, delete with Undo, kept after a reload", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const day = "2026-11-17";
    await open(page, "#cal=d/" + day);
    const tl = page.locator(".cal-tl");
    await expect(tl.locator(".cal-tl__g")).toBeVisible();
    // clear what an earlier try left on this day
    await page.evaluate(async (k) => { await window.__calStore.update(2026, (c) => { if (c.d[k]) delete c.d[k].bk; return c; }); }, day);
    await open(page, "#cal=d/" + day);
    await expect(tl.locator(".cal-tl__b")).toHaveCount(0);
    await tl.scrollIntoViewIfNeeded();
    const yAt = (min) => page.evaluate((m) => {
        const sc = document.querySelector(".cal-tl__sc"), g = document.querySelector(".cal-tl__g");
        sc.scrollTop = Math.max(0, (m / 60) * 44 - 60);
        const r = g.getBoundingClientRect(), l = document.querySelector(".cal-tl__lane").getBoundingClientRect();
        return { x: l.left + l.width / 2, y: r.top + (m / 60) * 44 };
    }, min);
    const blocks = tl.locator(".cal-tl__b:not(.is-new)");

    // a mouse drag from 09:00 to 10:30 makes a block, and its form opens with the title ready
    let a = await yAt(540);
    await page.mouse.move(a.x, a.y + 3);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(a.x, a.y + 3 + (66 * i) / 6);
    await page.mouse.up();
    const dlg = page.locator(".cal-dlg--bk");
    await expect(dlg).toBeVisible();
    await expect(dlg.locator(".cal-bk-s")).toHaveValue("09:00");
    await expect(dlg.locator(".cal-bk-e")).toHaveValue("10:30");
    await expect(dlg.locator(".cal-bk-ti")).toBeFocused();
    await dlg.locator(".cal-bk-ti").fill("Graphs revision");
    await dlg.locator('[data-bktg="rev"]').click();
    await dlg.locator('button[type="submit"]').click();
    await expect(dlg).toHaveCount(0);
    await expect(blocks).toHaveCount(1);
    await expect(blocks.first()).toContainText("Graphs revision");
    await expect(tl.locator(".cal-tl__sum")).toContainText("1h 30m planned");

    // a tap opens it again: a later end and an end before the start is refused
    await blocks.first().click();
    await expect(dlg).toBeVisible();
    await dlg.locator(".cal-bk-e").fill("08:00");
    await dlg.locator('button[type="submit"]').click();
    await expect(dlg.locator(".ldb__msg")).toContainText("end after it starts");
    await dlg.locator(".cal-bk-e").fill("11:00");
    await dlg.locator('button[type="submit"]').click();
    await expect(dlg).toHaveCount(0);
    await expect(tl.locator(".cal-tl__sum")).toContainText("2h 00m planned");

    // the arrow keys move it by 15 minutes; Shift and an arrow changes its end
    await blocks.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(blocks.first()).toHaveAttribute("aria-label", /Graphs revision, 9:15/);
    await page.keyboard.press("Shift+ArrowUp");
    await expect(tl.locator(".cal-tl__sum")).toContainText("1h 45m planned");

    // a finger: a quick move scrolls and makes nothing; a hold makes an hour's block where it is
    a = await yAt(840);
    const touch = (type, x, y) => page.evaluate(([t, x1, y1]) => {
        const el = t === "pointerdown" ? document.elementFromPoint(x1, y1) : document.querySelector(".cal-tl__g");
        el.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: "touch", isPrimary: true, button: 0, buttons: t === "pointerup" ? 0 : 1, clientX: x1, clientY: y1, bubbles: true, cancelable: true }));
    }, [type, x, y]);
    await touch("pointerdown", a.x, a.y + 3);
    await touch("pointermove", a.x, a.y + 40);
    await touch("pointerup", a.x, a.y + 40);
    await page.waitForTimeout(600);
    await expect(blocks).toHaveCount(1);
    await expect(dlg).toHaveCount(0);
    await touch("pointerdown", a.x, a.y + 3);
    await page.waitForTimeout(500);
    await touch("pointerup", a.x, a.y + 3);
    await expect(dlg).toBeVisible();
    await expect(dlg.locator(".cal-bk-s")).toHaveValue("14:00");
    await expect(dlg.locator(".cal-bk-e")).toHaveValue("15:00");
    await page.keyboard.press("Escape");
    await expect(blocks).toHaveCount(2);

    // a block over the first one sits beside it
    await page.locator('[data-tl="add"]').click();
    await expect(dlg).toBeVisible();
    await dlg.locator(".cal-bk-s").fill("09:30");
    await dlg.locator(".cal-bk-e").fill("10:00");
    await dlg.locator(".cal-bk-ti").fill("Quick quiz");
    await dlg.locator('button[type="submit"]').click();
    await expect(blocks).toHaveCount(3);
    const cols = await page.evaluate(() => [...document.querySelectorAll(".cal-tl__b")].map((b) => b.style.getPropertyValue("--n")));
    expect(cols.filter((n) => n === "2").length).toBe(2);

    // deleted from its form, back with Undo
    await blocks.filter({ hasText: "Quick quiz" }).click();
    await dlg.locator(".cal-bk-del").click();
    await expect(blocks).toHaveCount(2);
    await page.locator(".st-toast button", { hasText: "Undo" }).click();
    await expect(blocks).toHaveCount(3);

    // kept encrypted, and there after a reload
    const raw = await rawHas(page, "cal:2026", "Graphs revision");
    expect(raw.has).toBe(true);
    expect(raw.plain).toBe(false);
    await open(page, "#cal=d/" + day);
    await expect(page.locator(".cal-tl .cal-tl__b")).toHaveCount(3);
    await expectFits(page);
    await page.locator(".cal-tl").scrollIntoViewIfNeeded();
    await shots(page, testInfo, "cal-timeline");
    expect(errors).toEqual([]);
});

// The small month beside the day page: any date one tap away, arrows to other months without leaving the day, dots on
// days with something on them, the keyboard inside the grid, folded behind a button on narrow screens
test("small month: tap a date, other months, dots, keys, folded on narrow screens", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await open(page, "#cal=d/2026-12-16");
    await page.evaluate(async () => {
        await window.__calStore.update(2026, (c) => { c.d["2026-12-03"] = Object.assign(c.d["2026-12-03"] || {}, { tg: "exam", t: Date.now() }); return c; });
        localStorage.removeItem("cal-mini");
    });
    await open(page, "#cal=d/2026-12-16");
    const mini = page.locator(".cal-mini");
    const tog = mini.locator(".cal-mini__tog");
    const narrow = await tog.isVisible();
    if (narrow) {
        // folded at first under the day's title; the button opens it, and it stays open after a reload
        await expect(mini.locator(".cal-mini__g")).toBeHidden();
        await tog.click();
        await expect(tog).toHaveAttribute("aria-expanded", "true");
        await open(page, "#cal=d/2026-12-16");
    }
    const grid = mini.locator('[role="grid"]');
    await expect(grid).toBeVisible();
    await expect(mini.locator(".cal-mini__t")).toHaveText("December 2026");
    await expect(mini.locator('[data-mini="2026-12-16"]')).toHaveAttribute("aria-selected", "true");
    await expect(mini.locator('[data-mini="2026-12-03"] i')).toHaveCount(1);
    expect(await page.evaluate(() => document.querySelectorAll('.cal-mini [role="row"]').length)).toBeGreaterThan(4);

    // the arrows show another month and the day stays
    await mini.locator('[data-mini-a="1"]').click();
    await expect(mini.locator(".cal-mini__t")).toHaveText("January 2027");
    expect(await page.evaluate(() => location.hash)).toBe("#cal=d/2026-12-16");
    // a date opens that day, and the month follows it
    await mini.locator('[data-mini="2027-01-05"]').click();
    await page.waitForFunction(() => location.hash === "#cal=d/2027-01-05");
    await expect(mini.locator('[data-mini="2027-01-05"]')).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".cal-title__t")).toContainText("5");

    // keys: arrows move inside the grid without leaving the day, Page Up goes a month back, Enter opens and keeps the focus
    await mini.locator('[data-mini="2027-01-05"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(mini.locator('[data-mini="2027-01-06"]')).toBeFocused();
    expect(await page.evaluate(() => location.hash)).toBe("#cal=d/2027-01-05");
    await page.keyboard.press("PageUp");
    await expect(mini.locator(".cal-mini__t")).toHaveText("December 2026");
    await expect(mini.locator('[data-mini="2026-12-06"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => location.hash === "#cal=d/2026-12-06");
    await expect(page.locator('.cal-mini [data-mini="2026-12-06"]')).toBeFocused();

    // today has its ring
    const t = ymd(new Date());
    await goHash(page, "#cal=d/" + t);
    await expect(page.locator(`.cal-mini [data-mini="${t}"]`)).toHaveClass(/is-today/);
    await expectFits(page);
    await shots(page, testInfo, "cal-mini");
    await page.evaluate(() => localStorage.removeItem("cal-mini"));
    expect(errors).toEqual([]);
});

// The review of a week: totals first, a bar for each day, what was studied, a calm line for an empty or future week, and
// a few lines looking back that are kept encrypted in cal:periods under r/<Monday>. Reached from the week's bar and from
// each row of the month.
test("weekly review: totals, a bar a day, what was studied, looking back, kept after a reload", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await open(page, "#cal=w/2025-03-03");
    await page.evaluate(async () => {
        const sc = JSON.parse(localStorage.getItem("sc-log") || "{}");
        sc["2025-03-04"] = 3600; sc["2025-03-06"] = 1800;
        localStorage.setItem("sc-log", JSON.stringify(sc));
        LS.setItem("cards-log:revtestdeck", JSON.stringify({ "2025-03-04": [10, 8], "2025-03-06": [5, 5] }));
        const t = Date.now();
        await window.__calStore.update(2025, (c) => {
            c.d["2025-03-05"] = Object.assign(c.d["2025-03-05"] || {}, { t, td: [{ id: "tdrev1", t, x: "Read chapter two", d: 1 }, { id: "tdrev2", t, x: "Plan the week", d: 1 }] });
            return c;
        });
    });
    // from the week's bar
    await open(page, "#cal=w/2025-03-03");
    const rv = page.locator('.cal-bar [data-a="review"]:visible');
    await expect(rv).toBeVisible();
    await expectFits(page); // on a phone the Review button is a chip, so the bar's row never makes the page wider
    await rv.click();
    await page.waitForFunction(() => location.hash === "#cal=r/2025-03-03");
    await expect(page.locator(".cal-title__t")).toContainText("Review");
    const tiles = page.locator(".cal-rv__tiles .cal-tile");
    await expect(tiles).toHaveCount(4);
    await expect(tiles.nth(0)).toContainText("1h 30");
    await expect(tiles.nth(1)).toContainText("15");
    await expect(tiles.nth(1)).toContainText("87% right");
    await expect(tiles.nth(3)).toContainText("2 of 2");
    await expect(page.locator(".cal-rv__b")).toHaveCount(7);
    const h = await page.evaluate(() => [...document.querySelectorAll(".cal-rv__b")].map((b) => b.style.getPropertyValue("--h")));
    expect(h[1]).toBe("100%");
    expect(h[3]).toBe("50%");
    expect(h[0]).toBe("0%");
    await expect(page.locator(".cal-rv__st a").first()).toHaveAttribute("href", /\/locked\/revtestdeck\//);
    await expect(page.locator(".cal-rv__calm")).toHaveCount(0);
    await expectFits(page);
    await shots(page, testInfo, "cal-review");

    // looking back: saved encrypted, kept after a reload, and not shown on another week
    const note = page.locator(".cal-rv__note .cal-ptx");
    await note.fill("Mornings went well");
    await expect(page.locator(".cal-rv__note .cal-saved")).toHaveText(/Saved/, { timeout: 8000 });
    expect((await rawHas(page, "cal:periods", "Mornings went well")).plain).toBe(false);
    await open(page, "#cal=r/2025-03-03");
    await expect(page.locator(".cal-rv__note .cal-ptx")).toHaveValue("Mornings went well");
    // the week's own note is a different one
    await goHash(page, "#cal=w/2025-03-03");
    await expect(page.locator(".cal-ptx")).toHaveValue("");

    // next and previous move a week; an empty week and a future week say so calmly
    await goHash(page, "#cal=r/2025-03-03");
    await page.locator('.cal-bar [data-a="next"]').first().click();
    await page.waitForFunction(() => location.hash === "#cal=r/2025-03-10");
    await expect(page.locator(".cal-rv__calm")).toContainText("Nothing was logged this week");
    await expect(page.locator(".cal-rv__note .cal-ptx")).toHaveValue("");
    await goHash(page, "#cal=r/2030-01-07");
    await expect(page.locator(".cal-rv__calm")).toContainText("hasn't started yet");
    await expectFits(page);

    // Week goes back to the week, and each row of the month opens its review
    await page.locator('.cal-bar [data-a="review"]:visible').click();
    await page.waitForFunction(() => location.hash === "#cal=w/2030-01-07");
    await goHash(page, "#cal=m/2025-03");
    await expect(page.locator(".cal-wk")).toHaveCount(6);
    await page.locator('.cal-wk[data-go="r/2025-03-03"]').click();
    await page.waitForFunction(() => location.hash === "#cal=r/2025-03-03");
    await expect(page.locator(".cal-rv__tiles")).toBeVisible();
    await expectFits(page);

    await page.evaluate(() => {
        const sc = JSON.parse(localStorage.getItem("sc-log") || "{}");
        delete sc["2025-03-04"]; delete sc["2025-03-06"];
        localStorage.setItem("sc-log", JSON.stringify(sc));
        LS.removeItem("cards-log:revtestdeck");
    });
    expect(errors).toEqual([]);
});

// The day page's menu opens above everything (the drawing on the paper included), inside the screen and solid. Notes can
// start from a template (built in or your own), folders can be pinned first and to the bar in an order of your choice,
// removals come back with Undo, and what two devices changed is all kept when they sync
test("page menu above the drawing; page templates and pinned folders, with Undo, kept after a reload and a sync", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const k = ymd(new Date()), y = +k.slice(0, 4);
    await open(page, "#cal=d/" + k);

    // the page's menu: in the top layer, beside its button, inside the screen, below the bar, not see-through
    await page.locator('[data-a="pg-menu"]').click();
    const pm = page.locator(".cal-pgmenu");
    await expect(pm).toBeVisible();
    const pmb = await pm.evaluate((m) => {
        const r = m.getBoundingClientRect(), bar = document.querySelector(".cal-bar").getBoundingClientRect(), bg = getComputedStyle(m).backgroundColor;
        const a = /\/\s*([\d.]+)\s*\)$/.exec(bg) || /^rgba\([^)]*,\s*([\d.]+)\s*\)$/.exec(bg);
        return { top: m.matches(":popover-open"), l: r.left, r: r.right, t: r.top, b: r.bottom, bar: bar.bottom, vw: document.documentElement.clientWidth, vh: innerHeight, alpha: a ? +a[1] : 1 };
    });
    expect(pmb.top).toBe(true);
    expect(pmb.l).toBeGreaterThanOrEqual(0);
    expect(pmb.r).toBeLessThanOrEqual(pmb.vw);
    expect(pmb.t).toBeGreaterThanOrEqual(pmb.bar - 1);
    expect(pmb.b).toBeLessThanOrEqual(pmb.vh);
    expect(pmb.alpha).toBe(1);
    await expectFits(page);
    await shots(page, testInfo, "cal-pgmenu");
    await page.keyboard.press("Escape");
    await expect(pm).toBeHidden();

    // a new page from a template, in a new folder: the title follows the template, its text and paper are filled in
    await folders(page);
    await expect(page).toHaveURL(/#cal=f$/);
    await page.locator('.cal-fv__acts [data-fv="newf"]').click();
    await page.locator('[data-fvf="newf"] input[name="newf"]').fill("Maths");
    await page.locator('[data-fvf="newf"] button[type="submit"]').click();
    await expect(page.locator(".cal-fv__h")).toHaveText("Maths");
    await page.locator('.cal-fv__acts [data-fv="newp"]').click();
    const np = page.locator('[data-fvf="newp"]'), npt = np.locator('input[name="newp"]');
    await expect(np.locator(".cal-tpl__b")).toHaveCount(5);
    await expect(np.locator('.cal-tpl__b[aria-checked="true"]')).toHaveText("Blank");
    await np.locator('[data-tpl="b:exam"]').click();
    await expect(npt).toHaveAttribute("placeholder", "Exam plan");
    await np.locator('[data-tpl="b:exam"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(np.locator('[data-tpl="b:problem"]')).toHaveAttribute("aria-checked", "true");
    await expect(np.locator('[data-tpl="b:problem"]')).toBeFocused();
    await expect(npt).toHaveAttribute("placeholder", "Problem log");
    await page.keyboard.press("ArrowLeft");
    await expect(npt).toHaveAttribute("placeholder", "Exam plan");
    await expectFits(page);
    await shots(page, testInfo, "cal-templates");
    await np.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/#cal=n\//);
    await expect(page.locator(".cal-nti")).toHaveValue("Exam plan");
    await expect(page.locator(".cal-ntx")).toHaveValue(/Topics to cover/);
    await expect(page.locator(".cal-frame--paper > .cal-paper")).toHaveAttribute("data-bg", "grid");

    // this page saved as one of your templates
    await page.locator(".cal-ntx").fill("Exam: Calculus\nTopics to cover\n- limits");
    await expect(page.locator(".cal-nsaved")).not.toHaveText(/Saving/, { timeout: 8000 });
    await page.locator('[data-a="nt-tpl"]').click();
    const nm = page.locator(".cal-dlg--name");
    await expect(nm.locator("input")).toHaveValue("Exam plan");
    await nm.locator("input").fill("Calculus plan");
    await nm.locator('button[type="submit"]').click();
    await expect(page.locator(".st-toast")).toContainText("Calculus plan");

    // pin two folders: they come first, in the order pinned, and in the bar
    await page.locator('.cal-crumb[data-fv="home"]').click();
    await expect(page).toHaveURL(/#cal=f$/);
    const openTps = async () => { if (!(await page.locator(".cal-fv__tps").evaluate((d) => d.open))) await page.locator(".cal-fv__tps summary").click(); };
    await openTps();
    await expect(page.locator(".cal-fv__tpl li", { hasText: "Calculus plan" })).toBeVisible();
    await expect(page.locator(".cal-fv__tpl li", { hasText: "Calculus plan" })).toContainText("Grid paper");
    for (const n of ["Physics", "Chemistry"]) {
        await page.locator('.cal-fv__acts [data-fv="newf"]').click();
        await page.locator('[data-fvf="newf"] input[name="newf"]').fill(n);
        await page.locator('[data-fvf="newf"] button[type="submit"]').click();
        await expect(page.locator(".cal-fv__h")).toHaveText(n);
        await page.locator('.cal-crumb[data-fv="home"]').click();
        await expect(page).toHaveURL(/#cal=f$/);
    }
    const card = (n) => page.locator(".cal-fc", { has: page.locator(".cal-fc__n", { hasText: new RegExp("^" + n + "$") }) });
    const names = () => page.locator(".cal-fv__res .cal-fc__n").allTextContents();
    await expect.poll(names).toEqual(["Chemistry", "Maths", "Physics"]);
    await card("Physics").locator('[data-fv="pin"]').click();
    await expect(card("Physics").locator('[data-fv="pin"]')).toHaveAttribute("aria-pressed", "true");
    await expect(card("Physics").locator('[data-fv="pin"]')).toBeFocused();
    await card("Maths").locator('[data-fv="pin"]').click();
    await expect(card("Maths")).toHaveClass(/is-pin/);
    await expect.poll(names).toEqual(["Physics", "Maths", "Chemistry"]);
    // in a pinned folder, Up moves it up the pins, and the first one's Up can't be pressed
    await card("Maths").locator(".cal-fc__b").click();
    await expect(page.locator(".cal-fv__h")).toHaveText("Maths");
    await page.locator('.cal-fv__acts [data-fv="up"]').click();
    await expect(page.locator('.cal-fv__acts [data-fv="up"]')).toBeDisabled();
    await expect(page.locator('.cal-fv__acts [data-fv="down"]')).toBeFocused();
    await page.locator('.cal-crumb[data-fv="home"]').click();
    await expect.poll(names).toEqual(["Maths", "Physics", "Chemistry"]);
    // and Down puts it back
    await card("Maths").locator(".cal-fc__b").click();
    await page.locator('.cal-fv__acts [data-fv="down"]').click();
    await expect(page.locator('.cal-fv__acts [data-fv="down"]')).toBeDisabled();
    await page.locator('.cal-crumb[data-fv="home"]').click();
    await expect.poll(names).toEqual(["Physics", "Maths", "Chemistry"]);
    await expectFits(page);
    await shots(page, testInfo, "cal-folders-pins");
    // unpinned, then back with Undo
    await card("Physics").locator('[data-fv="pin"]').click();
    await expect(card("Physics").locator('[data-fv="pin"]')).toHaveAttribute("aria-pressed", "false");
    await page.locator(".st-toast button", { hasText: "Undo" }).last().click();
    await expect(card("Physics").locator('[data-fv="pin"]')).toHaveAttribute("aria-pressed", "true");
    await expect.poll(names).toEqual(["Physics", "Maths", "Chemistry"]);
    // a template deleted, then back with Undo
    await openTps();
    await page.locator('[data-fv="tpdel"]').click();
    await expect(page.locator(".cal-fv__tpl li")).toHaveCount(0);
    await page.locator(".st-toast button", { hasText: "Undo" }).last().click();
    await expect(page.locator(".cal-fv__tpl li")).toHaveCount(1);
    // a page in a folder from your own template, its title left empty: the template's name
    await card("Maths").locator(".cal-fc__b").click();
    await page.locator('.cal-fv__acts [data-fv="newp"]').click();
    await np.locator(".cal-tpl__b", { hasText: "Calculus plan" }).click();
    await np.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/#cal=n\//);
    await expect(page.locator(".cal-nti")).toHaveValue("Calculus plan");
    await expect(page.locator(".cal-ntx")).toHaveValue(/limits/);
    await expect(page.locator(".cal-frame--paper > .cal-paper")).toHaveAttribute("data-bg", "grid");

    // the bar: the pinned folders as chips, in order; one opens its folder
    await expect(page.locator(".cal-chips .cal-chip--fold")).toHaveText(["Physics", "Maths"]);
    await page.locator(".cal-chips .cal-chip--fold", { hasText: "Physics" }).click();
    await expect(page.locator(".cal-fv__h")).toHaveText("Physics");
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/#cal=f$/);

    // two devices changed the folders, the templates and one day's study blocks: everything from both is kept
    const merged = await page.evaluate(async ([day, yr]) => {
        const st = window.__calStore, base = await st.doc("notes"), now = Date.now();
        const A = JSON.parse(JSON.stringify(base)), B = JSON.parse(JSON.stringify(base));
        A.tp.push({ id: "tdevicea1", t: now + 1, ti: "From the tablet", tx: "A", bg: "dots" });
        B.tp.push({ id: "tdeviceb1", t: now + 2, ti: "From the phone", tx: "B", bg: "blank" });
        const chem = B.f.find((f) => f.n === "Chemistry"); chem.pin = 1; chem.po = 9; chem.t = now + 2;
        const phys = A.f.find((f) => f.n === "Physics"); phys.n = "Physics 2"; phys.t = now + 3;
        const j = window.__sync.join(A, B);
        await st.docSet("notes", () => j);
        const da = { t: now + 1, bk: [{ id: "bkdevicea", t: now + 1, s: 540, e: 600, ti: "Tablet block" }] };
        const db = { t: now + 2, bk: [{ id: "bkdeviceb", t: now + 2, s: 660, e: 720, ti: "Phone block" }] };
        const dj = window.__sync.join(da, db);
        await st.update(yr, (c) => { c.d[day] = Object.assign({}, c.d[day] || {}, dj); return c; });
        return { tp: j.tp.filter((t) => !t.del).map((t) => t.ti).sort(), pins: j.f.filter((f) => f.pin && !f.del).map((f) => f.n).sort(), bk: dj.bk.map((b) => b.id).sort() };
    }, [k, y]);
    expect(merged.tp).toEqual(["Calculus plan", "From the phone", "From the tablet"]);
    expect(merged.pins).toEqual(["Chemistry", "Maths", "Physics 2"]);
    expect(merged.bk).toEqual(["bkdevicea", "bkdeviceb"]);

    // after a reload: all there, in order, and stored encrypted
    await open(page, "#cal=d/" + k);
    await expect(page.locator(".cal-chips .cal-chip--fold")).toHaveText(["Physics 2", "Maths", "Chemistry"]);
    await expect(page.locator(".cal-tl .cal-tl__b")).toHaveCount(2);
    await folders(page);
    await expect(page).toHaveURL(/#cal=f$/);
    await expect.poll(names).toEqual(["Physics 2", "Maths", "Chemistry"]);
    await expect(page.locator(".cal-fv__tpl li")).toHaveCount(3);
    expect((await rawHas(page, "cal:notes", "Calculus plan")).plain).toBe(false);
    expect((await rawHas(page, "cal:notes", "Chemistry")).plain).toBe(false);
    await expectFits(page);
    expect(errors).toEqual([]);
});

// Writing on the day's plan with the pen (kept per day, encrypted, undoable), quick add in plain words, Up next, and the
// plan's blocks shown in the week and counted in the month
test("writing on the plan, quick add in plain words, up next, blocks in the week and month", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const day = "2026-11-19", sat = "2026-11-21";
    await open(page, "#cal=d/" + day);
    await page.evaluate(async ([k, k2]) => {
        await window.__calStore.update(2026, (c) => { [k, k2].forEach((x) => { if (c.d[x]) { delete c.d[x].bk; delete c.d[x].td; } }); return c; });
        await window.__calStore.penUpdate(k, (d) => { d.s = []; return d; });
    }, [day, sat]);
    await open(page, "#cal=d/" + day);
    const tl = page.locator(".cal-tl");
    await tl.scrollIntoViewIfNeeded();
    const ink = tl.locator(".cal-tl__ink path");
    await expect(ink).toHaveCount(0);

    // Write turns the pen on, and a stroke over the hours belongs to the plan
    await tl.locator('[data-tl="pen"]').click();
    await expect(tl.locator('[data-tl="pen"]')).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("b"); // the pen, not another tool an earlier test picked
    const box = await tl.locator(".cal-tl__sc").boundingBox();
    const x0 = box.x + box.width * 0.4, y0 = box.y + box.height * 0.45;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(x0 + i * 7, y0 + (i % 2 ? 6 : -6));
    await page.mouse.up();
    await expect(ink).toHaveCount(1);
    await expect(tl.locator(".cal-tl__b")).toHaveCount(0); // writing never starts a study block
    await expect.poll(async () => (await rawHas(page, "calpen:" + day, "#")).has, { timeout: 8000 }).toBe(true);
    expect((await rawHas(page, "calpen:" + day, '"W"')).plain).toBe(false);
    await shots(page, testInfo, "cal-plan-pen");

    // undo and redo take the plan's own writing first
    await page.keyboard.press("Control+z");
    await expect(ink).toHaveCount(0);
    await page.keyboard.press("Control+Shift+z");
    await expect(ink).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(tl.locator('[data-tl="pen"]')).toHaveAttribute("aria-pressed", "false");

    // another day has its own writing; this one is still there after a reload
    await goHash(page, "#cal=d/2026-11-20");
    await expect(page.locator(".cal-tl__ink path")).toHaveCount(0);
    await open(page, "#cal=d/" + day);
    await expect(page.locator(".cal-tl__ink path")).toHaveCount(1);

    // quick add: a time makes a block on that day, no time a to-do
    await page.locator('.cal-bar .cal-qbtn').click();
    const qa = page.locator(".cal-qa-dlg");
    await expect(qa).toBeVisible();
    await expect(qa.locator(".cal-qa__in")).toBeFocused();
    await qa.locator(".cal-qa__in").fill("Mock exam " + sat + " 9 to 12 #exam");
    await expect(qa.locator(".cal-qa__card")).toContainText("Mock exam");
    await expect(qa.locator(".cal-qa__card")).toContainText("Exam");
    await expect(qa.locator(".cal-qa__go")).toHaveText("Add block");
    await shots(page, testInfo, "cal-quick-add");
    await qa.locator(".cal-qa__in").press("Enter");
    await expect(qa).toHaveCount(0);
    await page.keyboard.press("n");
    await expect(qa).toBeVisible();
    await qa.locator(".cal-qa__in").fill("todo Read notes " + sat);
    await expect(qa.locator(".cal-qa__go")).toHaveText("Add to-do");
    await qa.locator(".cal-qa__go").click();
    await expect(qa).toHaveCount(0);
    const saved = await page.evaluate(async (k) => { const c = await window.__calStore.read(2026); const r = c.d[k] || {}; return { bk: (r.bk || []).filter((b) => !b.del).map((b) => [b.s, b.e, b.ti, b.tg]), td: (r.td || []).filter((x) => !x.del).map((x) => x.x) }; }, sat);
    expect(saved.bk).toEqual([[540, 720, "Mock exam", "exam"]]);
    expect(saved.td).toEqual(["Read notes"]);

    // the week grid shows the block at its hours; a tap on it opens the block to change it
    await goHash(page, "#cal=w/2026-11-16");
    const wb = page.locator(".cal-wg__b", { hasText: "Mock exam" });
    await expect(wb).toBeVisible();
    await expectFits(page);
    await wb.click();
    await expect(page.locator(".cal-dlg--bk .cal-bk-ti")).toHaveValue("Mock exam");
    await expect(page.locator(".cal-dlg--bk .cal-bk-s")).toHaveValue("09:00");
    await page.keyboard.press("Escape");
    await expect(page.locator(".cal-dlg--bk")).toHaveCount(0);
    // the month counts the planned time
    await goHash(page, "#cal=m/2026-11");
    await expect(page.locator(`.cal-md[data-go="d/${sat}"] .cal-md__st`)).toContainText("3h plan");

    // Up next lists what is coming, and the bar shows the next block today
    const tomorrow = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
    await page.keyboard.press("n");
    await qa.locator(".cal-qa__in").fill("Up next check tomorrow 3pm");
    await qa.locator(".cal-qa__in").press("Enter");
    await expect(qa).toHaveCount(0);
    await page.keyboard.press("u");
    const ag = page.locator(".cal-ag-dlg");
    await expect(ag).toBeVisible();
    await expect(ag.locator(".cal-ag__d", { hasText: "Tomorrow" })).toContainText("Up next check");
    await expectFits(page);
    await shots(page, testInfo, "cal-up-next");
    await ag.locator(".cal-ag__i", { hasText: "Up next check" }).locator("button").click();
    await page.waitForFunction((k) => location.hash === "#cal=d/" + k, tomorrow);
    await expect(page.locator(".cal-tl__b", { hasText: "Up next check" })).toBeVisible();

    await page.evaluate(async ([k, k2]) => {
        for (const x of [k, k2]) await window.__calStore.update(+x.slice(0, 4), (c) => { if (c.d[x]) { delete c.d[x].bk; delete c.d[x].td; } return c; });
    }, [sat, tomorrow]);
    expect(errors).toEqual([]);
});

test("the year as a study heatmap, and Up next beside the week and the month on a wide screen", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await open(page, "#cal=y/2026");
    await page.evaluate(() => { localStorage.removeItem("cal-heat"); localStorage.removeItem("cal-ul"); });
    await open(page, "#cal=y/2026");
    const heat = page.locator('.cal-yseg [data-heat="1"]');
    await expect(heat).toHaveAttribute("aria-pressed", "false");
    await heat.click();
    await expect(page.locator(".cal-year.is-heat")).toHaveCount(1);
    await expect(heat).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".cal-ysum")).toBeVisible();
    await expect(page.locator(".cal-heatleg .cal-hm")).toHaveCount(5);
    expect(await page.evaluate(() => localStorage.getItem("cal-heat"))).toBe("1");
    await expectFits(page);
    await shots(page, testInfo, "cal-year-heat");
    // it stays a heatmap after a reload, and Tags brings the tag colours back
    await open(page, "#cal=y/2026");
    await expect(page.locator(".cal-year.is-heat")).toHaveCount(1);
    await page.locator('.cal-yseg [data-heat="0"]').click();
    await expect(page.locator(".cal-year.is-heat")).toHaveCount(0);
    await expect(page.locator(".cal-yfoot .cal-legend")).toBeVisible();

    // Up next beside the week and the month, only where there is room
    const vp = page.viewportSize(), wide = vp.width >= 1240 && vp.width > vp.height;
    const tomorrow = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
    const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    await goHash(page, "#cal=w/" + ymd(mon));
    const ul = page.locator(".cal > .cal-ul");
    if (!wide) {
        await expect(ul).toHaveCount(0);
        await expect(page.locator(".cal-ulbtn")).toBeHidden();
        expect(errors).toEqual([]);
        return;
    }
    await expect(ul).toBeVisible();
    await page.keyboard.press("n");
    const qa = page.locator(".cal-qa-dlg");
    await qa.locator(".cal-qa__in").fill("Side list check tomorrow 4pm");
    await qa.locator(".cal-qa__in").press("Enter");
    await expect(qa).toHaveCount(0);
    await expect(ul.locator(".cal-ag__d", { hasText: "Tomorrow" })).toContainText("Side list check");
    await expectFits(page);
    await shots(page, testInfo, "cal-side-list-week");
    await goHash(page, "#cal=m/" + ymd(now).slice(0, 7));
    await expect(ul).toContainText("Side list check");
    await expectFits(page);
    await shots(page, testInfo, "cal-side-list-month");
    // the cross hides it and the bar's button brings it back; both are remembered
    await ul.locator('[data-a="ul"]').click();
    await expect(ul).toHaveCount(0);
    await expect(page.locator(".cal-ulbtn")).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => localStorage.getItem("cal-ul"))).toBe("0");
    await page.locator(".cal-ulbtn").click();
    await expect(ul).toBeVisible();
    // a tap opens the day with the block in view, and the day page has no side list
    await ul.locator(".cal-ag__i", { hasText: "Side list check" }).locator("button").click();
    await page.waitForFunction((k) => location.hash === "#cal=d/" + k, tomorrow);
    await expect(page.locator(".cal-tl__b", { hasText: "Side list check" })).toBeVisible();
    await expect(ul).toHaveCount(0);

    await page.evaluate(async (k) => { await window.__calStore.update(+k.slice(0, 4), (c) => { if (c.d[k]) { delete c.d[k].bk; delete c.d[k].td; } return c; }); }, tomorrow);
    expect(errors).toEqual([]);
});
