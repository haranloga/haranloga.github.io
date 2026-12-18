// Navigation that is easy to see and to hit (window.__crumbs in study.js, the question bank's trail and pagers, the
// header buttons): one breadcrumb on every page (a nav named Breadcrumb, a list, the page itself marked current),
// shown whole on wider screens and as one big "back to the parent" button on phones; 44 px touch targets; the page
// slide follows the app's levels (deeper slides in, up slides back); and after a view change the focus is on the new
// view's title, never lost on the page.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots, isTouch } = require("./helpers");

const phone = (ti) => ti.project.name === "phone";

// The visible items of the breadcrumb on this page: text, height, current or a link
const crumbs = (page, sel) => page.evaluate((s) => {
    const nav = document.querySelector(s);
    if (!nav) return null;
    const vis = (e) => e.getClientRects().length && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden";
    return {
        label: nav.getAttribute("aria-label"),
        list: !!nav.querySelector("ol > li"),
        current: (nav.querySelector("[aria-current=page]") || {}).textContent || null,
        items: [...nav.querySelectorAll("li")].filter(vis).map((li) => {
            const a = li.querySelector("a, span"), r = a.getBoundingClientRect();
            return { t: a.textContent.trim(), href: a.getAttribute("href"), h: Math.round(r.height), w: Math.round(r.width), up: li.classList.contains("crumbs__up") };
        }),
    };
}, sel);

test("nav: chapter breadcrumb, whole on wide screens, one back button on phones", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await expect(page.locator(".bk-crumbs")).toBeAttached({ timeout: 30000 });
    const c = await crumbs(page, ".bk-crumbs");
    console.log("NAV chapter " + testInfo.project.name + " " + JSON.stringify(c));
    expect(c.label).toBe("Breadcrumb");
    expect(c.list, "the trail is a list").toBe(true);
    expect(c.current, "the chapter is marked as the current page").toMatch(/Chapter 1/);
    if (phone(testInfo)) {
        expect(c.items.length, "a phone shows only the way up").toBe(1);
        expect(c.items[0].up).toBe(true);
        expect(c.items[0].href).toBe("/locked/test-book/");
    } else {
        expect(c.items.map((i) => i.t)[0]).toBe("Library");
        expect(c.items.length).toBe(3);
    }
    const links = c.items.filter((i) => i.href);
    for (const l of links) expect(l.h, `"${l.t}" is easy to hit`).toBeGreaterThanOrEqual(isTouch(testInfo) ? 44 : 32);
    // The way up names where it goes, for screen readers
    expect(await page.locator(".bk-crumbs .crumbs__up a").getAttribute("aria-label")).toMatch(/^Back to /);
    await expectFits(page);
    await shots(page, testInfo, "nav-chapter");
    // The way up opens the book
    await page.locator(".bk-crumbs .crumbs__up a").click();
    await expect(page).toHaveURL(/\/locked\/test-book\/$/);
    await expect(page.locator(".bk-crumbs [aria-current=page]")).toBeAttached({ timeout: 30000 });
    expect(errors).toEqual([]);
});

test("nav: the question bank's trail follows each view, pagers are their own row", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/questions/#s=main");
    await expect(page.locator(".qb-round").first()).toBeVisible({ timeout: 20000 });
    let c = await crumbs(page, ".qb-libcrumb");
    expect(c.current).toBe("Question bank");
    // A round: the trail ends in the round, and Question bank is a link back
    await page.locator(".qb-round").first().click();
    await expect(page).toHaveURL(/#r=main\//);
    await expect(page.locator(".qb-list > li").first()).toBeVisible();
    c = await crumbs(page, ".qb-libcrumb");
    console.log("NAV round " + testInfo.project.name + " " + JSON.stringify(c));
    const round = c.current;
    expect(round && round !== "Question bank", "the round is the current page").toBe(true);
    if (!phone(testInfo)) expect(c.items.map((i) => i.t)).toEqual(["Library", "Question bank", round]);
    else expect(c.items.map((i) => i.t)).toEqual(["Question bank"]);
    // A question: the round is now one step up
    await page.locator(".qb-list > li a[href^='#q=']").first().click();
    await expect(page).toHaveURL(/#q=/);
    c = await crumbs(page, ".qb-libcrumb");
    console.log("NAV question " + testInfo.project.name + " " + JSON.stringify(c));
    // The view is drawn inside a view transition, a frame after the address changes
    await expect(page.locator(".qb-libcrumb .crumbs__up a")).toHaveText(round);
    c = await crumbs(page, ".qb-libcrumb");
    const up = c.items.find((i) => i.up);
    expect(up.href).toMatch(/^#r=main\//);
    // The focus did not get lost: the clicked link is gone, so the new view's title has it
    await page.waitForTimeout(400);
    const f = await page.evaluate(() => { const a = document.activeElement; return { tag: a && a.tagName, vf: a && a.hasAttribute("data-vfocus") }; });
    expect(["H1", "H2"], "the focus is on the new view's title").toContain(f.tag);
    // Prev and next have their own row, apart from the path
    const pg = page.locator(".qb-pager");
    if (await pg.count()) {
        const r = await pg.first().evaluate((n) => ({ hidden: n.hidden, label: n.getAttribute("aria-label"), h: Math.round(n.getBoundingClientRect().height) }));
        if (!r.hidden) {
            expect(r.label).toBeTruthy();
            expect(r.h).toBeGreaterThanOrEqual(isTouch(testInfo) ? 44 : 40);
        }
    }
    await expectFits(page);
    await shots(page, testInfo, "nav-question");
    // The way up goes back to the round
    await page.locator(".qb-libcrumb .crumbs__up a").click();
    await expect(page).toHaveURL(/#r=main\//);
    expect(errors).toEqual([]);
});

test("nav: page slides follow the levels, and the header buttons are easy to hit", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/");
    await expect(page.locator(".bk-crumbs")).toBeAttached({ timeout: 30000 });
    const d = await page.evaluate(() => {
        const n = window.__navDir;
        return {
            libToBook: n("/locked/", "/locked/test-book/"),
            bookToChapter: n("/locked/test-book/", "/locked/test-book/01-chapter-1/"),
            chapterToBook: n("/locked/test-book/01-chapter-1/", "/locked/test-book/"),
            chapterToLib: n("/locked/test-book/01-chapter-1/", "/locked/"),
            sideways: n("/locked/test-book/", "/locked/questions/"),
            bankToAnswer: n("/locked/questions/#s=main", "/locked/questions/#q=0e2e000001"),
            answerToBank: n("/locked/questions/#q=0e2e000001", "/locked/questions/#s=main"),
        };
    });
    expect(d).toEqual({ libToBook: "next", bookToChapter: "next", chapterToBook: "prev", chapterToLib: "prev", sideways: "", bankToAnswer: "next", answerToBank: "prev" });
    if (isTouch(testInfo)) {
        // A finger just outside a 34 px header circle still lands on it: the circle has a ring 5 px wide round it
        const hits = await page.evaluate(() => [...document.querySelectorAll(".site-nav .theme-toggle")].filter((b) => b.getClientRects().length).map((b) => {
            const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.bottom + 3;
            const e = document.elementFromPoint(x, y), a = getComputedStyle(b, "::after");
            const what = e ? e.tagName.toLowerCase() + "." + String(e.className || "").replace(/\s+/g, ".") : "none";
            return { cls: b.className, h: Math.round(r.height), pos: getComputedStyle(b).position, ring: a.content !== "none" && a.position === "absolute" && a.top === "-5px", hit: what, ok: !!e && (e === b || b.contains(e)) };
        }));
        console.log("NAV header " + testInfo.project.name + " " + JSON.stringify(hits));
        expect(hits.length).toBeGreaterThan(0);
        for (const h of hits) {
            expect(h.ring, `${h.cls} has its touch ring`).toBe(true);
            expect(h.ok, `${h.cls} takes a tap just outside its circle (hit ${h.hit})`).toBe(true);
        }
    }
    expect(errors).toEqual([]);
});

test("nav: the Speaking Lab and cheat sheet share the same breadcrumb", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/speaking/");
    await expect(page.locator(".sl-app")).toBeVisible({ timeout: 20000 });
    const c = await crumbs(page, "nav.crumbs");
    console.log("NAV speaking " + testInfo.project.name + " " + JSON.stringify(c));
    expect(c.label).toBe("Breadcrumb");
    expect(c.current).toBe("Speaking Lab");
    const up = c.items.find((i) => i.up);
    expect(up.t).toBe("Question bank");
    await expectFits(page);
    expect(errors).toEqual([]);
});
