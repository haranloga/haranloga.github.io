// Speaking Lab (SPEAKING-LAB.md): meganotes' own lab scripts run on /locked/speaking/, with src/speaking.js answering
// the requests they make to meganotes' server. The test site is built from tests/e2e/fixtures/meganotes: one lesson day,
// an English month whose "crop" and "harvest" are repeated on day 2 (merged at build), a day 3 made only of a repeat
// (kept), and one locked picture.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

test("speaking lab: lessons, language cards, saved progress, device-only recordings", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/speaking/");

    // The Speaking Lab tab: meganotes' journey, drawn from the locked lesson pages
    await expect(page.locator(".sp-tabs a[aria-current=page]")).toHaveText("Speaking Lab");
    const lab = page.locator(".sl-app");
    await expect(lab).toContainText("Communication Skills");
    await expect(lab).toContainText("Tell Me About Yourself");
    await expectFits(page);
    await shots(page, testInfo, "speaking-lab");

    // English: the repeated "crop" is one card with both meanings, and its picture is decrypted
    await page.locator(".sp-tabs a[data-tab=english]").click();
    await expect(page).toHaveURL(/#english$/);
    const ll = page.locator(".ll-app");
    await expect(ll).toContainText("crop, harvest");
    await ll.locator("[data-day='1.1.1']").first().click();
    await expect(ll).toContainText("1 / 3");
    await expect(ll).toContainText("a plant grown as food; cut something short");
    await expect.poll(() => ll.locator("img").first().evaluate((i) => i.src.startsWith("blob:") && i.naturalWidth > 0)).toBe(true);
    // A track with no month yet says so
    await page.locator(".sp-tabs a[data-tab=sinhala]").click();
    await expect(page.locator(".sp-note")).toContainText("No month of sinhala has been added yet");
    await expectFits(page);
    // Day 2 lost its two repeats (one card left); day 3 is only a repeat, so it keeps it rather than being empty
    await page.locator(".sp-tabs a[data-tab=english]").click();
    await ll.locator("[data-day='1.1.2']").first().click();
    await expect(ll).toContainText("1 / 1");
    await expect(ll).toContainText("grain");
    await page.locator(".sp-tabs a[data-tab=sinhala]").click();
    await page.locator(".sp-tabs a[data-tab=english]").click();
    await ll.locator("[data-day='1.1.3']").first().click();
    await expect(ll).toContainText("1 / 1");
    await expect(ll).toContainText("belong to");

    // Saved progress goes to the encrypted, synced store; the lab's own requests read it back
    const back = await page.evaluate(async () => {
        const put = await fetch("/api/attack-tree/lang-lab", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tracks: { english: { days: { "1.1.1": { best: 90, n: 1 } } } } }) });
        const got = await (await fetch("/api/attack-tree/lang-lab")).json();
        // the app's own store (the on-device database, synced): the key is there, and its value is not readable text
        const raw = LS.keys().filter((k) => k.startsWith("speak:"));
        return { ok: put.ok, best: got.tracks.english.days["1.1.1"].best, raw, plain: raw.some((k) => /1\.1\.1/.test(LS.getItem(k) || "")) };
    });
    expect(back).toEqual({ ok: true, best: 90, raw: ["speak:lang"], plain: false });

    // A take with no AI key: a clear message, and its recording is not left behind on the device
    const take = await page.evaluate(async () => {
        const body = new Blob([new Uint8Array(4000)], { type: "audio/webm" });
        const r = await fetch("/api/speaking/analyse?id=t2e2etest1&model=base.en", { method: "POST", body });
        const j = await r.json();
        const audio = await fetch("/api/speaking/audio/t2e2etest1");
        const tts = await (await fetch("/api/tts/status")).json();
        return { status: r.status, error: j.error, audio: audio.status, tts: tts.available };
    });
    expect(take.status).toBe(500);
    expect(take.error).toContain("Groq key");
    expect(take.audio).toBe(404);
    expect(take.tts).toBe(false);

    // The library lists the Speaking Lab
    await page.goto("/locked/");
    await expect(page.locator("[data-speaking-link]")).toBeVisible();
    expect(errors).toEqual([]);
});

// The question bank's section switch has Speaking Lab beside All rounds and AI engineer; the lab shows the same switch
// with its own tabs under it. Each screen of the lab keeps its own pen marks (one screen's writing never shows on another).
test("speaking lab: the bank's switch leads here, and pen marks stay with their screen", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/questions/");
    const sp = page.locator(".qb-seg .qb-seg__sp");
    await expect(sp).toBeVisible();
    await expect(sp).toHaveText(/Speaking Lab/);
    await sp.click();
    await expect(page).toHaveURL(/\/locked\/speaking\/#speaking-lab$/);
    await expect(page.locator(".sp-seg .qb-seg__sp[aria-current=page]")).toBeVisible();
    await expect(page.locator(".sp-seg a").first()).toContainText(/All rounds\s*\d/); // the bank's counts came along
    await expect(page.locator(".sp-tabs a[aria-current=page]")).toHaveText("Speaking Lab");
    await expect(page.locator(".sl-app")).toContainText("Tell Me About Yourself");
    await expectFits(page);
    await shots(page, testInfo, "speaking-switch");

    // Write on the journey
    const pen = () => page.evaluate(() => (window.__pagePen ? window.__pagePen.api.count() : -1));
    await expect.poll(pen).toBe(0);
    await page.evaluate(() => window.__pagePen.api.setOn(true));
    const box = await page.locator(".sl-app").boundingBox();
    const x = box.x + 60, y = Math.min(box.y + 80, (page.viewportSize().height || 800) - 40);
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(x + i * 12, y + (i % 2) * 6);
    await page.mouse.up();
    await expect.poll(pen).toBe(1);
    await page.evaluate(() => window.__pagePen.api.setOn(false));
    // A lesson is another screen: nothing written there yet
    await page.locator(".sl-app [data-day]").first().click();
    await expect(page.locator(".sl-app .sl-band")).toBeVisible();
    await expect.poll(pen).toBe(0);
    // Back on the journey, its writing is there again; the English tab has none
    await page.locator(".sl-app .sl-back").click();
    await expect.poll(pen).toBe(1);
    await page.locator(".sp-tabs a[data-tab=english]").click();
    await expect(page.locator(".ll-app [data-day]").first()).toBeVisible();
    await expect.poll(pen).toBe(0);
    // The switch goes back to the bank
    await page.locator(".sp-seg a", { hasText: "All rounds" }).click();
    await expect(page).toHaveURL(/\/locked\/questions\/#s=main$/);
    await expect(page.locator(".qb-hero .qb-seg button[aria-pressed=true]")).toContainText("All rounds");
    expect(errors).toEqual([]);
});
