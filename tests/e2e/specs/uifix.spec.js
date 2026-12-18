const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots, isTouch } = require("./helpers");

// Even controls and calmer phones: the library opens on Today on phones, buttons share one size, the top Lock is an
// icon on phones, no # beside every heading on touch screens, no dot at the start of a line of answer facts, even book
// stats, the chapter end clear of the pager, and no "from the backup of ." without a date.
const phone = (ti) => ti.project.name === "phone";

test("Library: Today before the tools on phones; tools and top buttons share one size", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await expect(page.locator(".lib-today")).toBeVisible();
    const g = await page.evaluate(() => {
        const r = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
        const tools = [...document.querySelectorAll(".lib-tools > .lib-tool:not([hidden])")].map((e) => e.getBoundingClientRect());
        return { today: r(".lib-today").top, tools: r(".lib-tools").top, hs: tools.map((t) => Math.round(t.height)), ws: tools.map((t) => Math.round(t.width)) };
    });
    console.log("UIFIX library " + testInfo.project.name + " " + JSON.stringify(g));
    if (phone(testInfo)) {
        expect(g.today, "Today comes before the tools on phones").toBeLessThan(g.tools);
        expect(new Set(g.ws).size, "tools in an even grid").toBe(1);
    }
    expect(new Set(g.hs).size, "tools at one height").toBe(1);
    await expectFits(page);
    await shots(page, testInfo, "library-tidy");
    expect(errors).toEqual([]);
});

test("Notebook: Lock, Jump, Flashcards and Highlights match; Lock is an icon on phones; no # on touch", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    await expect(page.locator(".locked__toplock")).toBeVisible();
    const m = await page.evaluate(() => {
        const vis = (e) => e && !e.hidden && e.getClientRects().length && getComputedStyle(e).display !== "none";
        const one = (s) => { const e = document.querySelector(s); if (!vis(e)) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { h: Math.round(r.height), w: Math.round(r.width), fs: cs.fontSize, rad: cs.borderTopLeftRadius }; };
        const a = document.querySelector(".prose h2 .heading-anchor");
        return { lock: one(".locked__toplock"), jump: one(".locked__jump"), cards: one(".locked__cards"), hl: one(".nb-bar__tool"), anchor: a ? getComputedStyle(a).opacity : null };
    });
    console.log("UIFIX buttons " + testInfo.project.name + " " + JSON.stringify(m));
    const set = [m.jump, m.cards, m.hl, phone(testInfo) ? null : m.lock].filter(Boolean);
    expect(set.length).toBeGreaterThanOrEqual(2);
    expect(new Set(set.map((x) => x.h)).size, "one height").toBe(1);
    expect(new Set(set.map((x) => x.fs)).size, "one text size").toBe(1);
    if (phone(testInfo)) expect(m.lock.w, "Lock is a round icon on phones").toBeLessThanOrEqual(44);
    if (isTouch(testInfo) && m.anchor !== null) expect(+m.anchor).toBe(0);
    await expectFits(page);
    expect(errors).toEqual([]);
});

test("Chapter and book home: even stats, a one-line path, the end clear of the pager", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/");
    await expect(page.locator(".bk-stats")).toBeVisible();
    const st = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll(".bk-stats > div")].map((d) => d.getBoundingClientRect());
        const rows = {};
        tiles.forEach((t) => { const k = Math.round(t.top); rows[k] = (rows[k] || 0) + 1; });
        const labels = [...document.querySelectorAll(".bk-stats > div > span:not(.bk-mini)")].map((s) => Math.round(s.getBoundingClientRect().height));
        return { rows: Object.values(rows), hs: [...new Set(tiles.map((t) => Math.round(t.height)))], labels };
    });
    console.log("UIFIX stats " + testInfo.project.name + " " + JSON.stringify(st));
    expect(st.hs.length, "tiles one height").toBeLessThanOrEqual(2); // the cards tile has its bar, so one row may differ by its row
    expect(Math.max(...st.labels) - Math.min(...st.labels), "no label wraps").toBeLessThan(6);
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await expect(page.locator(".bk-done").first()).toBeAttached({ timeout: 30000 });
    const crumbH = await page.evaluate(() => Math.round(document.querySelector(".bk-crumbs").getBoundingClientRect().height));
    expect(crumbH, "the path keeps one line").toBeLessThan(50);
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await page.waitForTimeout(500);
    const hit = await page.evaluate(() => {
        const p = document.querySelector(".bk-mpager");
        if (!p || getComputedStyle(p).display === "none") return false;
        const a = p.getBoundingClientRect();
        return [...document.querySelectorAll(".bk-done")].some((d) => { const b = d.getBoundingClientRect(); return b.bottom > a.top && b.top < a.bottom && b.right > a.left && b.left < a.right; });
    });
    expect(hit, "Mark chapter done is not under the pager").toBe(false);
    await shots(page, testInfo, "chapter-end");
    expect(errors).toEqual([]);
});

test("Answer page: no dot starts a line of facts; the bank's line never ends in 'backup of .'", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/questions/");
    await expect(page.locator(".qb-sub")).toBeVisible();
    expect(await page.locator(".qb-sub").textContent()).not.toMatch(/backup of \./);
    await page.goto("/locked/questions/#q=0e2e000001");
    await unlock(page, "/locked/questions/#q=0e2e000001");
    await expect(page.locator(".qa-facts")).toBeVisible();
    const bad = await page.evaluate(() => {
        const f = document.querySelector(".qa-facts"), fl = f.getBoundingClientRect().left;
        // a fact that starts a line has its dot outside the box (cut off); every other dot sits between two facts
        return [...f.children].filter((s) => { const r = s.getBoundingClientRect(); return r.left >= fl - 2 && r.left <= fl + 24; }).map((s) => s.textContent);
    });
    expect(bad, "facts whose dot shows at the start of a line").toEqual([]);
    await shots(page, testInfo, "answer-facts");
    expect(errors).toEqual([]);
});
