const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots, isTouch } = require("./helpers");

test("notebook: content, flashcards rated and kept after a reload", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    await expect(page.locator("[data-locked-content] h2#why-cache")).toBeVisible();
    await expectFits(page);
    await shots(page, testInfo, "notebook");
    const fb = page.locator(".locked__cards");
    await expect(fb).toContainText("Flashcards (");
    await fb.click();
    const fc = page.locator(".fc");
    await expect(fc).toBeVisible();
    await shots(page, testInfo, "flashcards-overview");
    const start = fc.locator('[data-do="start"]');
    if (await start.count()) await start.first().click();
    await fc.locator('[data-do="show"]').click();
    await expect(fc.locator(".fc__rate")).toBeVisible();
    await shots(page, testInfo, "flashcards-answer");
    await fc.locator('[data-do="r3"]').click();
    await page.waitForTimeout(500);
    const saved = await page.evaluate(() => { const v = JSON.parse(LS.getItem("cards:test-notebook") || "{}"); return Object.values(v).filter((x) => x && x.t).length; });
    expect(saved).toBeGreaterThanOrEqual(1);
    await fc.locator(".fc__x").click();
    await expect(fc).toBeHidden();
    // Closing takes the back-gesture history entry back (an async history.back): let it land before reloading
    await page.waitForFunction(() => !(history.state && history.state.__lg));
    await page.reload();
    await unlock(page, "/locked/test-notebook/");
    await page.waitForTimeout(800);
    const again = await page.evaluate(() => { const v = JSON.parse(LS.getItem("cards:test-notebook") || "{}"); return Object.values(v).filter((x) => x && x.t).length; });
    expect(again).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
});

test("pen: a stroke drawn on the page is kept after a reload", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    const fab = page.locator(".ink-fab");
    await expect(fab).toBeVisible();
    await fab.click();
    await expect(fab).toHaveAttribute("aria-pressed", "true");
    // Pen pointer events (S Pen-like) just under a paragraph in the middle of the screen, so every size draws the same way
    await page.evaluate(async () => {
        const p = document.querySelectorAll("[data-locked-content] p")[1];
        p.scrollIntoView({ block: "center" });
        await new Promise((r) => setTimeout(r, 300));
        const b = p.getBoundingClientRect();
        const x = b.left + 20, y = Math.min(window.innerHeight - 10, b.bottom + 6), w = Math.min(220, b.width - 40);
        const ev = (type, px, py, buttons) => new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "pen", isPrimary: true, clientX: px, clientY: py, pressure: buttons ? 0.6 : 0, buttons, button: type === "pointermove" ? -1 : 0 });
        const at = (px, py) => document.elementFromPoint(px, py) || document.body;
        const t = at(x, y);
        t.dispatchEvent(ev("pointerdown", x, y, 1));
        for (let i = 1; i <= 20; i++) { at(x + i * w / 20, y).dispatchEvent(ev("pointermove", x + i * w / 20, y + Math.sin(i) * 4, 1)); await new Promise((r) => setTimeout(r, 16)); }
        at(x + w, y).dispatchEvent(ev("pointerup", x + w, y, 0));
    });
    await page.waitForTimeout(2500);
    const n = await page.evaluate(() => LS.keys().filter((k) => k.startsWith("ink:/locked/test-notebook/")).length);
    expect(n, "no ink saved").toBeGreaterThan(0);
    await shots(page, testInfo, "pen");
    await page.reload();
    await unlock(page, "/locked/test-notebook/");
    const kept = await page.evaluate(() => LS.keys().filter((k) => k.startsWith("ink:/locked/test-notebook/")).map((k) => (LS.getItem(k) || "").length));
    expect(kept.length && kept[0]).toBeGreaterThan(20);
    expect(errors).toEqual([]);
});

test("Ctrl+K palette searches inside the books", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    await page.evaluate(() => window.__openPalette());
    const pal = page.locator(".pal");
    await expect(pal).toBeVisible();
    await pal.locator("input").fill("rate limiter");
    await expect(pal.locator(".pal__it--txt").first()).toBeVisible();
    await shots(page, testInfo, "palette");
    await page.keyboard.press("Escape");
    await expect(pal).toBeHidden();
    expect(errors).toEqual([]);
});

// A mind map at the very top of a page starts as one line and opens on a tap
test("top mind map starts folded and opens", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    const fold = page.locator("details.mindmap-fold");
    await expect(fold).toHaveCount(1);
    await expect(fold).not.toHaveAttribute("open", "");
    await expect(fold.locator("summary")).toContainText("Mind map");
    await fold.locator("summary").click();
    await expect(fold.locator(".mindmap svg, svg").first()).toBeVisible({ timeout: 10000 });
    expect(errors).toEqual([]);
});
