// Diagrams in notes and books: a ```diagram block in a chapter is drawn when the book is locked (protect.cjs) and the
// page gives it full screen, zoom and a top to bottom layout on narrow screens (components.js, diagrams).
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

test("book diagram: drawn, fits, switches layout, opens full screen and closes", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/02-chapter-2/");
    const fig = page.locator("[data-locked-content] figure.qd-fig[data-qd]");
    await expect(fig).toHaveCount(1);
    await fig.scrollIntoViewIfNeeded();
    const svg = fig.locator(".qd-scroll svg");
    await expect(svg).toBeVisible();
    await expect(svg).toHaveAttribute("role", "button");
    await expect(fig.locator(".qd-cap span").first()).toHaveText("A packet's path through two routers");
    await expectFits(page);
    await shots(page, testInfo, "book-diagram");

    // The wide diagram has a top to bottom layout too, with a button to switch by hand
    const flip = fig.locator(".qd-flow");
    await expect(flip).toBeVisible();
    const tallBefore = await fig.evaluate((f) => f.classList.contains("is-tall"));
    await flip.click();
    await expect.poll(() => fig.evaluate((f) => f.classList.contains("is-tall"))).toBe(!tallBefore);
    await expect(svg).toBeVisible();
    await expectFits(page);
    // On a phone the page picks the tall layout by itself (before the switch above)
    if ((page.viewportSize() || {}).width < 500) expect(tallBefore).toBe(true);
    await flip.click();
    await expect.poll(() => fig.evaluate((f) => f.classList.contains("is-tall"))).toBe(tallBefore);

    // Full screen: a dialog with zoom, closed by Esc, focus back on the page
    await fig.locator("[data-qd-full]").click();
    const view = page.locator(".qd-view.qd-view--note");
    await expect(view).toBeVisible();
    await expect(view).toHaveAttribute("aria-modal", "true");
    const zoom = view.locator(".qd-zoom");
    await expect(zoom).toHaveText(/\d+%/);
    const z0 = await zoom.textContent();
    await page.keyboard.press("+");
    await expect.poll(() => zoom.textContent()).not.toBe(z0);
    await view.locator(".qd-btn--w").click();
    await expect(zoom).toHaveText(z0);
    await shots(page, testInfo, "book-diagram-full");
    await page.keyboard.press("Escape");
    await expect(view).toHaveCount(0);

    // A tap on the diagram opens it too, and the back gesture closes it without leaving the page
    const dbg = await svg.evaluate((el) => { const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y), s = getSelection(); window.__dbgClicks = []; document.addEventListener("click", (e) => window.__dbgClicks.push((e.target.tagName || "") + "." + (e.target.getAttribute && e.target.getAttribute("class") || "")), true); return { r: [r.left, r.top, r.width, r.height].map(Math.round), vh: innerHeight, hit: hit ? hit.tagName + "." + (hit.getAttribute("class") || "") : null, inSvg: !!(hit && el.contains(hit)), sel: s ? s.toString().slice(0, 40) + "|" + s.isCollapsed : "", qv: document.querySelectorAll(".qd-view").length, layers: window.__layers ? window.__layers.count() : -1 }; });
    console.log("DBG before tap " + testInfo.project.name + " " + JSON.stringify(dbg));
    await svg.click();
    await page.waitForTimeout(500);
    console.log("DBG after tap " + testInfo.project.name + " " + JSON.stringify(await page.evaluate(() => ({ clicks: window.__dbgClicks, qv: document.querySelectorAll(".qd-view").length, layers: window.__layers ? window.__layers.count() : -1, st: history.state, len: history.length }))));
    await expect(view).toBeVisible();
    await page.goBack();
    await expect(view).toHaveCount(0);
    await expect(page).toHaveURL(/02-chapter-2/);
    expect(errors).toEqual([]);
});
