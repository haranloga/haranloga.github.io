// How fast the app moves between its main places: the bottom bar's tabs, the question bank's sections and the Speaking
// Lab. Each step is timed from the tap to the moment the new screen shows real content, and the log gets one line per
// step ("SPEED <size> <step> <ms> ..."), with whether the page was opened ahead of time (prerendered) and where the page
// spent its time (the lk:, qb: and sp: marks in study.js, qbank.js and speaking.js).
// The limits are loose on purpose (a shared CI machine is slow and uneven); the log lines are the measurement.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");
// The full browser in its new headless mode: the older headless shell never opens a page ahead of time (prerender),
// which is most of what this measures
// Playwright turns the back/forward cache off by default; a person's browser has it on. launchOptions replaces the
// config's whole launchOptions, so the canvas and GPU flags every other test runs with are repeated here (without
// them the phone size, with its 3x canvases, crashed the renderer on the CI machine)
test.use({ channel: "chromium", launchOptions: { args: ["--disable-accelerated-2d-canvas", "--disable-gpu"], ignoreDefaultArgs: ["--disable-back-forward-cache"] } });

const READY = {
    qbank: () => !!document.querySelector(".qb-seg button") && !document.querySelector(".locked.is-resuming"),
    speaking: () => { const a = document.querySelector(".sl-app"); return !!a && /Communication Skills/.test(a.textContent); },
    library: () => !!document.querySelector(".lib-card") && !document.querySelector(".locked.is-resuming"),
    calendar: () => !!document.querySelector(".cal-bar") && !document.querySelector(".locked.is-resuming"),
};
const facts = (page) => page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0] || {};
    const act = n.activationStart || 0;
    const marks = performance.getEntriesByType("mark").filter((m) => /^(lk|qb|sp):/.test(m.name)).map((m) => m.name + "=" + Math.round(m.startTime - act));
    // Back and Forward: restored whole from the back/forward cache (bf>0), or why not (Chrome's notRestoredReasons)
    const why = (r) => (r ? (r.reasons || []).map((x) => x.reason).concat(...(r.children || []).map(why)) : []);
    const nrr = why(n.notRestoredReasons).join(",");
    return { pre: act > 0, type: (n.type || "") + (window.__bfShown ? "+bfcache" : "") + (nrr ? " notRestored=" + nrr : ""), marks: marks.join(" ") };
});
async function step(page, testInfo, name, act, ready, sameDoc) {
    const warm = await page.evaluate(() => document.documentElement.classList.contains("pr-warm") + "/" + document.querySelectorAll(".pr-tab, .pr-now").length).catch(() => "?");
    const t0 = Date.now();
    await act();
    await page.waitForFunction(READY[ready], null, { timeout: 30000, polling: 16 });
    const ms = Date.now() - t0;
    const f = sameDoc ? { pre: false, type: "same-page", marks: "" } : await facts(page);
    console.log(`SPEED ${testInfo.project.name} ${name} ${ms}ms prerendered=${f.pre} warm=${warm} nav=${f.type} ${f.marks}`);
    return f;
}
// The tab bar's link when the bar shows, else the same address opened as a link would be
const tab = (page, href) => async () => {
    const a = page.locator(`.app-tabs a[href="${href}"]`);
    if (await a.isVisible().catch(() => false)) await a.click();
    else await page.evaluate((h) => { location.href = h; }, href);
};

test("speed: tabs, question bank sections and the Speaking Lab", async ({ page }, testInfo) => {
    test.setTimeout(150000);
    const errors = watchErrors(page);
    page.on("crash", () => console.log("CRASH " + testInfo.project.name + " " + page.url()));
    // What Chrome says about opening pages ahead of time: whether it is allowed here, and what became of each try
    try {
        const cdp = await page.context().newCDPSession(page);
        cdp.on("Preload.preloadEnabledStateUpdated", (e) => console.log("PRELOAD-STATE " + JSON.stringify(e)));
        cdp.on("Preload.prerenderStatusUpdated", (e) => console.log("PRERENDER " + testInfo.project.name + " " + (e.key && e.key.url) + " " + e.status + " " + (e.prerenderStatus || "") + " " + (e.disallowedMojoInterface || "")));
        await cdp.send("Preload.enable");
        // Playwright is a debugger, which turns prerendering off unless it says otherwise
        await cdp.send("Page.setPrerenderingAllowed", { isAllowed: true }).catch((e) => console.log("PRERENDER-ALLOW " + e.message));
    } catch (e) { console.log("PRELOAD-CDP unavailable " + e.message); }
    // What each page held of the database as it went into the back/forward cache (read after the page's own pagehide
    // handlers, which run first), kept in this tab's sessionStorage so the next page can print it
    await page.addInitScript(() => {
        addEventListener("load", () => addEventListener("pagehide", (e) => {
            try {
                const l = JSON.parse(sessionStorage.getItem("bf-dbg") || "[]");
                l.push({ u: location.pathname, p: e.persisted, s: typeof LS !== "undefined" && LS.dbState ? LS.dbState() : null });
                sessionStorage.setItem("bf-dbg", JSON.stringify(l.slice(-6)));
            } catch (err) { /* test only */ }
        }));
    });
    const locks = async (label) => {
        const r = await page.evaluate(async () => {
            const q = navigator.locks && navigator.locks.query ? await navigator.locks.query() : {};
            const brief = (a) => (a || []).map((l) => l.name + ":" + l.mode + ":" + String(l.clientId || "").slice(0, 6));
            return { held: brief(q.held), pending: brief(q.pending), me: typeof LS !== "undefined" && LS.dbState ? LS.dbState() : null, hid: sessionStorage.getItem("bf-dbg") };
        }).catch((e) => ({ error: e.message }));
        console.log("LOCKS " + testInfo.project.name + " " + label + " " + JSON.stringify(r));
    };
    await unlock(page, "/locked/");
    await page.waitForTimeout(2500); // what a person does: look at the page a moment before tapping
    await step(page, testInfo, "library->questions", tab(page, "/locked/questions/"), "qbank");
    await page.waitForTimeout(2500);
    // The question bank's own sections: the same page, no load
    const aiBtn = page.locator(".qb-seg").first().locator("button").nth(1);
    await step(page, testInfo, "rounds->ai", () => aiBtn.click(), "qbank", true);
    await page.waitForTimeout(400);
    const sp = page.locator(".qb-seg__sp").first();
    await expect(sp).toBeVisible();
    await page.waitForTimeout(2500);
    await step(page, testInfo, "questions->speaking", () => sp.click(), "speaking");
    await page.waitForTimeout(2500);
    await step(page, testInfo, "speaking->questions", () => page.locator(".sp-seg a").first().click(), "qbank");
    await page.waitForTimeout(2500);
    await step(page, testInfo, "questions->speaking(2)", () => page.locator(".qb-seg__sp").first().click(), "speaking");
    // A page restored from the back/forward cache fires no new "load", so Back waits only for the commit; READY then checks it shows
    const back = await step(page, testInfo, "back->questions", () => page.goBack({ waitUntil: "commit", timeout: 20000 }), "qbank");
    await locks("after-back");
    await page.waitForTimeout(600);
    await locks("after-back+600ms");
    const fwd = await step(page, testInfo, "forward->speaking", () => page.goForward({ waitUntil: "commit", timeout: 20000 }), "speaking");
    await locks("after-forward");
    // Both come back whole from the back/forward cache: nothing held or waiting on a lock threw them out
    expect(back.type, "Back restored from the back/forward cache").toContain("+bfcache");
    expect(fwd.type, "Forward restored from the back/forward cache").toContain("+bfcache");
    expect(back.type + fwd.type).not.toContain("notRestored");
    await page.waitForTimeout(2500);
    await step(page, testInfo, "speaking->library", tab(page, "/locked/"), "library");
    // A deep link straight to the lab, the way a bookmark or the installed app opens it
    await step(page, testInfo, "deeplink->speaking", () => page.goto("/locked/speaking/#speaking-lab"), "speaking");
    await page.waitForTimeout(2500);
    await step(page, testInfo, "speaking->questions(tab)", tab(page, "/locked/questions/"), "qbank");
    await page.waitForTimeout(2500);
    // The Calendar tab is the library page with #cal: shows whether the library opened ahead of time is used for it
    await step(page, testInfo, "questions->calendar", tab(page, "/locked/#cal"), "calendar");
    expect(errors).toEqual([]);
});

// The tab bar draws before the page is decrypted (sessionStorage tabs-was), so it is there from the first frame and its
// view-transition name pairs it with the old page's bar. On the bottom and as a rail on the left or right edge, the bar
// must appear while the content is still hidden, already on its side, and keep its tabs marked for opening ahead of time
test("tab bar: on every side it is drawn before the page is unlocked, already in place", async ({ page }) => {
    test.setTimeout(90000);
    const errors = watchErrors(page);
    await page.addInitScript(() => {
        const mo = new MutationObserver(() => {
            const bar = document.querySelector(".app-tabs");
            if (!bar || window.__tabsFirst) return;
            const c = document.querySelector("[data-locked-content]"), h = document.documentElement.classList;
            window.__tabsFirst = { hidden: !!(c && c.hidden), side: h.contains("tabs-l") ? "l" : h.contains("tabs-r") ? "r" : "b" };
            mo.disconnect();
        });
        mo.observe(document, { childList: true, subtree: true }); // the init script runs before <html> exists
    });
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await page.waitForTimeout(600);
    for (const side of ["b", "l", "r"]) {
        await page.evaluate((p) => { if (p === "b") localStorage.removeItem("tabs-pos"); else localStorage.setItem("tabs-pos", p); }, side);
        await page.goto(side === "l" ? "/locked/test-book/02-chapter-2/" : "/locked/test-book/01-chapter-1/");
        await page.waitForFunction(() => { const c = document.querySelector("[data-locked-content]"); return c && !c.hidden && !document.querySelector(".locked.is-resuming"); }, null, { timeout: 30000 });
        const first = await page.evaluate(() => window.__tabsFirst);
        expect(first, "the tab bar was drawn (" + side + ")").toBeTruthy();
        expect(first.hidden, "drawn while the page was still locked (" + side + ")").toBe(true);
        expect(first.side, "already on its side (" + side + ")").toBe(side);
        await expect(page.locator(".app-tabs")).toHaveCount(1);
        await page.waitForFunction(() => document.documentElement.classList.contains("pr-warm"), null, { timeout: 20000 });
        expect(await page.locator(".app-tabs .pr-tab").count(), "its tabs are marked for opening ahead of time (" + side + ")").toBeGreaterThan(0);
        expect(await page.evaluate(() => [...document.querySelectorAll('script[type="speculationrules"]')].some((s) => /pr-tab/.test(s.textContent))), "the speculation rules name them").toBe(true);
    }
    await page.evaluate(() => localStorage.removeItem("tabs-pos"));
    expect(errors).toEqual([]);
});

// The calendar hides the library's own content while it is open, so "is the page open" must not be read from that:
// opened from a kept key it keeps its tab bar, and leaving it keeps it in the back/forward cache like any open page
test("bfcache: the calendar keeps its tab bar and comes back from the cache", async ({ page }, testInfo) => {
    test.setTimeout(90000);
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await page.waitForTimeout(800);
    const barBefore = await page.locator(".app-tabs").count();
    await page.goto("/locked/#cal=m/2026-12");
    await page.waitForFunction(READY.calendar, null, { timeout: 30000 });
    await page.waitForTimeout(800);
    expect(await page.locator(".app-tabs").count(), "the tab bar stays when the calendar opens straight from an address").toBe(barBefore);
    await page.goto("/locked/test-book/01-chapter-1/");
    await page.waitForTimeout(1200);
    const b = await step(page, testInfo, "calendar back", () => page.goBack({ waitUntil: "commit", timeout: 20000 }), "calendar");
    await page.waitForTimeout(400);
    expect(b.type, "Back to the calendar comes from the back/forward cache").toContain("+bfcache");
    await expect(page.locator(".cal-bar")).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.querySelector("[data-locked]")).visibility)).toBe("visible");
    expect(await page.locator(".app-tabs").count()).toBe(barBefore);
    expect(errors).toEqual([]);
});
