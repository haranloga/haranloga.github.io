// Offline: notes, ticks and pen strokes open and save with no connection, and sync later.
// The database runs in a worker (/vendor/sqlite/db-worker.js). A worker is matched to a service worker by its own
// address, so the /locked/ service worker never served it: offline, once the browser's own cache had expired, the
// notes could not be opened ("Your saved notes and progress could not be opened right now"). sw.js is now also
// registered for /vendor/sqlite/ and keeps the database files from the first visit. This test empties the browser's
// HTTP cache before going offline, so only the service worker's copies can answer.
const { test, expect } = require("@playwright/test");
const { unlock, watchErrors, expectFits, shots } = require("./helpers");

const put = (page, k, v) => page.evaluate(async ([k, v]) => { await LS.ready(); LS.setItem(k, JSON.stringify(v)); await LS.flushAll(); }, [k, v]);
const get = (page, k) => page.evaluate(async (k) => { await LS.ready(); const v = LS.getItem(k); return v == null ? null : JSON.parse(v); }, k);
const dbOk = (page) => page.evaluate(async () => { const s = await LS.status(); return { mode: s.mode, volatile: !!s.volatile, why: s.why || "" }; });

test("notes open and save offline, and are there again online", async ({ browser }, testInfo) => {
    test.setTimeout(150000);
    const u = testInfo.project.use, o = { baseURL: "http://localhost:8123" };
    ["viewport", "isMobile", "hasTouch", "deviceScaleFactor", "userAgent"].forEach((k) => { if (u[k] !== undefined) o[k] = u[k]; });
    const ctx = await browser.newContext(o);
    const page = await ctx.newPage();
    const errs = watchErrors(page);
    const CH = "/locked/test-book/01-chapter-1/";

    // Online once: unlock (the key is kept for 7 days) and let both service worker scopes settle
    await unlock(page, CH);
    await page.waitForFunction(async () => {
        const a = await navigator.serviceWorker.getRegistration("/locked/"), b = await navigator.serviceWorker.getRegistration("/vendor/sqlite/db-worker.js");
        return !!(a && a.active && b && b.active && /\/vendor\/sqlite\/$/.test(b.scope));
    }, null, { timeout: 30000 });
    await page.waitForFunction(async () => {
        const names = await caches.keys(), eng = names.find((n) => /^locked-sqlite-/.test(n)), a = await caches.open("locked-assets-v1");
        if (!eng) return false;
        const e = await caches.open(eng);
        return !!((await e.match("/vendor/sqlite/sqlite3.mjs")) && (await e.match("/vendor/sqlite/sqlite3.wasm")) && (await a.match("/vendor/sqlite/db-worker.js")));
    }, null, { timeout: 30000 });
    expect((await dbOk(page)).mode).toBe("sqlite");
    await put(page, "library-offline-test", { n: 1, at: "online" });
    // the page itself, saved with the service worker in charge
    await page.reload();
    await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });

    // Offline, with nothing left in the browser's HTTP cache
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.clearBrowserCache");
    await ctx.setOffline(true);
    await page.reload();
    await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
    const st = await dbOk(page);
    expect(st, "the notes database opens offline").toEqual({ mode: "sqlite", volatile: false, why: "" });
    await expect(page.locator(".st-toast", { hasText: "could not be opened" })).toHaveCount(0);
    expect(await get(page, "library-offline-test")).toEqual({ n: 1, at: "online" });
    // An older version's script, as a page saved before a site update asks for it: the newer copy answers
    const old = await page.evaluate(async () => { try { return (await fetch("/components.js?v=older-version")).status; } catch (e) { return 0; } });
    expect(old, "an older ?v= is served from the newer saved copy").toBe(200);

    // Changes made offline: a value, a chapter tick and a pen stroke key are saved on the device
    await put(page, "library-offline-test", { n: 2, at: "offline" });
    await put(page, "book-done:test-book", ["01-chapter-1"]);
    await put(page, "ink:/locked/test-book/01-chapter-1/", { offline: true });
    await shots(page, testInfo, "offline-chapter");
    await expectFits(page);
    // ... and are still there after the tab reloads offline (the same as closing and opening it again)
    await page.reload();
    await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
    expect((await dbOk(page)).volatile).toBe(false);
    expect(await get(page, "library-offline-test")).toEqual({ n: 2, at: "offline" });
    expect(await get(page, "book-done:test-book")).toEqual(["01-chapter-1"]);

    // A second tab offline uses the same notes
    const p2 = await ctx.newPage();
    await p2.goto(CH);
    await expect(p2.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
    await p2.waitForFunction(async () => { await LS.ready(); return LS.getItem("library-offline-test") !== null; }, null, { timeout: 20000 });
    expect(await get(p2, "library-offline-test")).toEqual({ n: 2, at: "offline" });
    await p2.close();

    // Back online: nothing lost
    await ctx.setOffline(false);
    await page.reload();
    await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
    expect(await get(page, "library-offline-test")).toEqual({ n: 2, at: "offline" });
    expect(await get(page, "ink:/locked/test-book/01-chapter-1/")).toEqual({ offline: true });
    expect(errs.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|offline/i.test(e))).toEqual([]);
    await ctx.close();
});

test("every book is saved for offline in the background, and opens offline", async ({ browser }, testInfo) => {
    test.skip(!["desktop", "phone"].includes(testInfo.project.name), "the same saving on every screen");
    test.setTimeout(120000);
    const u = testInfo.project.use, o = { baseURL: "http://localhost:8123" };
    ["viewport", "isMobile", "hasTouch", "deviceScaleFactor", "userAgent"].forEach((k) => { if (u[k] !== undefined) o[k] = u[k]; });
    const ctx = await browser.newContext(o);
    const page = await ctx.newPage();
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await page.waitForFunction(async () => { const b = await navigator.serviceWorker.getRegistration("/locked/"); return !!(b && b.active && navigator.serviceWorker.controller); }, null, { timeout: 30000 });
    await page.evaluate(() => localStorage.setItem("offline-auto-test", "1"));
    expect(await page.evaluate(() => window.__offlineAuto.due())).toBe(true);
    const n = await page.evaluate(() => window.__offlineAuto.run());
    expect(n, "pages saved").toBeGreaterThan(3);
    expect(await page.evaluate(() => !!window.__offlineSaved("library"))).toBe(true);
    // tried today: no second background save
    expect(await page.evaluate(() => window.__offlineAuto.due())).toBe(false);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.clearBrowserCache");
    await ctx.setOffline(true);
    for (const url of ["/locked/test-book/03-chapter-3/", "/locked/test-notebook/", "/locked/"]) {
        await page.goto(url);
        await expect(page.locator("[data-locked-content]"), url + " opens offline").toBeVisible({ timeout: 30000 });
    }
    await ctx.close();
});

test("the Data dialog can turn off keeping every book saved for offline", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "a setting, the same on every screen");
    await unlock(page, "/locked/");
    expect(await page.evaluate(() => window.__offlineAuto.on())).toBe(true);
    await page.evaluate(() => window.__offlineAuto.set(false));
    expect(await page.evaluate(() => [window.__offlineAuto.on(), window.__offlineAuto.due(), localStorage.getItem("offline-auto")])).toEqual([false, false, "0"]);
    await page.evaluate(() => window.__offlineAuto.set(true));
    expect(await page.evaluate(() => localStorage.getItem("offline-auto"))).toBe(null);
});

// A deck in the Cards panel decrypts every chapter of its book. Right after the offline update, a book's deck sat on
// "Loading..." while the library was being saved in the background: each saved page was stored as a stream, which
// keeps the cache busy for the whole download, the service worker stored every page a second time, and the deck asked
// for all its chapters at once with no time limit. Decks now take saved copies first, a few chapters at a time, the
// background save waits for them, and a page that never answers counts as not loaded after 30 s.
test("decks in the Cards panel open while every book is being saved, and offline", async ({ browser }, testInfo) => {
    test.setTimeout(150000);
    const u = testInfo.project.use, o = { baseURL: "http://localhost:8123" };
    ["viewport", "isMobile", "hasTouch", "deviceScaleFactor", "userAgent"].forEach((k) => { if (u[k] !== undefined) o[k] = u[k]; });
    const ctx = await browser.newContext(o);
    const page = await ctx.newPage();
    const errs = watchErrors(page);
    await unlock(page, "/locked/");
    await page.waitForFunction(async () => { const b = await navigator.serviceWorker.getRegistration("/locked/"); return !!(b && b.active && navigator.serviceWorker.controller); }, null, { timeout: 30000 });
    // the whole library starts saving in the background ...
    await page.evaluate(() => {
        localStorage.setItem("offline-auto-test", "1");
        window.__saveStats = null;
        window.__offlineDone = (s) => { window.__saveStats = s; };
        window.__bgSave = window.__offlineAuto.run();
    });
    const open = async (slug) => {
        await page.evaluate(() => window.__cardsHub());
        const hub = page.locator(".cdh");
        await expect(hub).toBeVisible();
        const t0 = Date.now();
        await hub.locator(`[data-deck="${slug}"]`).click();
        const fc = page.locator(".fc");
        await expect(fc, slug + " opens").toBeVisible({ timeout: 20000 });
        const ms = Date.now() - t0;
        await expect(hub).toBeHidden();
        await fc.locator(".fc__x").first().click();
        await expect(fc).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(hub).toHaveCount(0);
        return ms;
    };
    // ... and a book deck still opens straight away
    console.log("DECK online, while saving: " + (await open("test-book")) + " ms");
    const n = await page.evaluate(() => window.__bgSave);
    expect(n, "pages saved in the background").toBeGreaterThan(3);
    const stats = await page.evaluate(() => window.__saveStats);
    expect(stats && stats.failed, "nothing failed").toBe(0);
    // a page that never answers can't hold a deck for good
    const stuck = await page.evaluate(async () => { const t = Date.now(); const x = await window.__decryptPage("/locked/test-book/01-chapter-1/", { ms: 1 }); return [x, Date.now() - t]; });
    expect(stuck[0]).toBe(null);
    expect(stuck[1]).toBeLessThan(3000);
    // the pages are saved once, as whole copies the decks can read
    expect(await page.evaluate(async () => { const c = await caches.open("locked-pages-v1"); const r = await c.match(location.origin + "/locked/test-book/02-chapter-2/"); return r ? /data-locked-payload/.test(await r.text()) : false; })).toBe(true);

    // Two quick taps on two decks open one deck, not two
    await page.evaluate(() => window.__cardsHub());
    await expect(page.locator(".cdh")).toBeVisible();
    await page.evaluate(() => { document.querySelector('.cdh [data-deck="test-book"]').click(); document.querySelector('.cdh [data-deck="test-notebook"]').click(); });
    await expect(page.locator(".fc")).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(1500);
    expect(await page.locator(".fc").count(), "one deck open").toBe(1);
    await page.locator(".fc .fc__x").first().click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".cdh")).toHaveCount(0);
    // Stopped (the panel closed): every page comes back at once as not loaded
    const stopped = await page.evaluate(async () => { const ac = new AbortController(); ac.abort(); const t = Date.now(); const r = await window.__decryptPages(["/locked/test-book/01-chapter-1/", "/locked/test-book/02-chapter-2/"], { signal: ac.signal }); return [r, Date.now() - t]; });
    expect(stopped[0]).toEqual([null, null]);
    expect(stopped[1]).toBeLessThan(2000);
    // A saved copy from an older password (or a damaged one) is not used: the site's copy is fetched and saved instead
    const healed = await page.evaluate(async () => {
        const u = location.origin + "/locked/test-book/02-chapter-2/", c = await caches.open("locked-pages-v1");
        const txt = await (await c.match(u)).text();
        await c.put(u, new Response(txt.replace(/"s":"[^"]+"/, '"s":"AAAAAAAAAAAAAAAAAAAAAA=="'), { headers: { "Content-Type": "text/html" } }));
        const html = await window.__decryptPage("/locked/test-book/02-chapter-2/", { saved: true });
        let fixed = false;
        for (let i = 0; i < 40 && !fixed; i++) { await new Promise((r) => setTimeout(r, 100)); fixed = !/AAAAAAAAAAAAAAAAAAAAAA==/.test(await (await c.match(u)).text()); }
        return [!!html, fixed];
    });
    expect(healed, "opened from the site, and the saved copy replaced").toEqual([true, true]);
    // A deck loading in another tab makes a background save there wait
    const p2 = await ctx.newPage();
    await p2.goto("/locked/");
    await p2.evaluate(() => { navigator.locks.request("deck-loading", { mode: "shared" }, () => new Promise((r) => setTimeout(r, 2500))); });
    const waited = await page.evaluate(async () => { const t = Date.now(); await window.__offlineSave(["/locked/test-book/"], null, null, true); return Date.now() - t; });
    expect(waited, "the save waited for the other tab's deck").toBeGreaterThan(1500);
    await p2.close();

    // Offline, with nothing in the browser's own HTTP cache: decks open from the saved copies
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.clearBrowserCache");
    await ctx.setOffline(true);
    await page.reload();
    await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
    console.log("DECK offline: " + (await open("test-book")) + " ms");
    await open("test-notebook");
    // A book only partly saved: the deck opens with the chapters it has, and says how many are left out
    await page.evaluate(async () => { const c = await caches.open("locked-pages-v1"); await c.delete(location.origin + "/locked/test-book/03-chapter-3/"); });
    await page.evaluate(() => window.__cardsHub());
    await page.locator('.cdh [data-deck="test-book"]').click();
    await expect(page.locator(".fc")).toBeVisible({ timeout: 20000 });
    await expect(page.locator(".st-toast", { hasText: "1 chapter couldn't load" })).toBeVisible({ timeout: 5000 });
    await shots(page, testInfo, "cards-offline");
    await page.locator(".fc .fc__x").first().click();
    await page.keyboard.press("Escape");
    expect(errs.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|offline|aborted/i.test(e))).toEqual([]);
    await ctx.close();
});
