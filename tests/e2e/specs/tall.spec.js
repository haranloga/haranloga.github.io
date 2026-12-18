// Top to bottom diagrams (qb-diagram.cjs tallOf, qbank.js diagramFlow): a wide diagram that would shrink a lot on a
// narrow screen shows top to bottom instead, from the <template class="qd-alt"> the build adds. It never shows tall
// while there is a drawing or a note, and goes back to the wide layout before anything can draw: Draw on the page,
// Draw in full screen and Add to diagram. The ⋯ menu switches by hand.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, shots } = require("./helpers");

const ANSWER = "/locked/questions/#q=0e2e000001";

test("diagram: top to bottom on a narrow screen, wide before drawing", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, ANSWER);
    await expect(page.locator("[data-locked-content]")).toContainText("How the interviewer asks it");
    const show = page.locator(".qa-gate button", { hasText: /Show the answer/ });
    if (await show.first().isVisible().catch(() => false)) await show.first().click();
    const fig = page.locator(".qd-fig").first();
    const svg = fig.locator(".qd-scroll svg");
    await expect(svg).toBeVisible();
    await page.waitForFunction(() => { const f = document.querySelector(".qd-fig"); return f && f.__qdFlow && f.__ink && f.__ink.ready(); });

    // The build offered a tall layout for the test diagram
    const info = await fig.evaluate((f) => {
        const tp = f.querySelector("template.qd-alt"), t = tp && tp.content.querySelector("svg"), s = f.querySelector(".qd-scroll svg"), sc = f.querySelector(".qd-scroll");
        const cs = getComputedStyle(sc), room = sc.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const wide = f.__qdFlow.parts("wide"), tall = f.__qdFlow.parts("tall");
        return { has: !!t, room, ww: +wide.w, tw: +tall.w, wvb: wide.vb, tvb: tall.vb, vb: s.getAttribute("viewBox"), tallNow: f.classList.contains("is-tall"), boxes: s.querySelectorAll("g.qd-n").length };
    });
    expect(info.has).toBe(true);
    expect(info.tw).toBeLessThan(info.ww * 0.73);
    // Shown as the rule says: tall when the wide one would shrink below 75% and the tall one shows 1.3x bigger
    const ws = Math.min(1, info.room / info.ww), ts = Math.min(1, info.room / info.tw);
    const expectTall = ws < 0.75 && ts >= ws * 1.3;
    expect(info.tallNow, `room ${info.room}, wide ${info.ww}, tall ${info.tw}`).toBe(expectTall);
    expect(info.vb).toBe(expectTall ? info.tvb : info.wvb);
    await shots(page, testInfo, "tall-start");

    const cap = fig.locator(".qd-cap");
    const openMore = async () => { if (await cap.locator(".qd-more").count() && !(await cap.locator(".qd-flow").isVisible())) await cap.locator(".qd-more").click(); };
    const state = () => fig.evaluate((f) => ({ tall: f.classList.contains("is-tall"), vb: f.querySelector(".qd-scroll svg").getAttribute("viewBox"), boxes: f.querySelectorAll(".qd-scroll svg g.qd-n").length, ink: !!f.querySelector(".qd-scroll svg g.qd-inkg"), btn: f.querySelector(".qd-flow").textContent, dis: f.querySelector(".qd-flow").disabled }));

    // ⋯ switches by hand, both ways, keeping every box and the drawing layer
    await openMore();
    await cap.locator(".qd-flow").click();
    let s = await state();
    expect(s.tall).toBe(!expectTall);
    expect(s.boxes).toBe(info.boxes);
    expect(s.ink).toBe(true);
    expect(s.btn).toBe(s.tall ? "Side by side" : "Top to bottom");
    await openMore();
    await cap.locator(".qd-flow").click();
    s = await state();
    expect(s.tall).toBe(expectTall);
    // Make it tall for the rest
    if (!s.tall) { await openMore(); await cap.locator(".qd-flow").click(); }
    s = await state();
    expect(s.tall).toBe(true);
    expect(s.vb).toBe(info.tvb);
    await shots(page, testInfo, "tall-on");

    // Full screen copies the tall layout; its Draw rebuilds the copy as wide
    await fig.locator("[data-qd-full]").click();
    await expect(page.locator(".qd-view")).toBeVisible();
    const copyVb = () => page.locator(".qd-view .qd-stage > svg").first().evaluate((c) => c.getAttribute("viewBox"));
    expect(await copyVb()).toBe(info.tvb);
    await page.locator(".qd-view .qd-btn--draw").click();
    expect(await copyVb()).toBe(info.wvb);
    expect((await state()).tall).toBe(false); // the page went wide too
    await page.locator(".qd-view .qd-btn--draw").click();
    await page.locator(".qd-view .qd-btn--x").click();
    await expect(page.locator(".qd-view")).toHaveCount(0);
    // Closed with nothing drawn: still the tall one by hand
    await expect.poll(async () => (await state()).tall).toBe(true);

    // Draw on the page goes wide first, and back to tall when it ends with nothing drawn
    await openMore();
    await cap.locator(".qd-draw").click();
    s = await state();
    expect(s.tall).toBe(false);
    // the wide layout, with room to write added below it while drawing
    const [wx, wy, ww, wh] = info.wvb.split(" ").map(Number), dv = s.vb.split(" ").map(Number);
    expect(dv.slice(0, 3)).toEqual([wx, wy, ww]);
    expect(dv[3]).toBeGreaterThanOrEqual(wh);
    await cap.locator(".qd-draw").click();
    await expect.poll(async () => (await state()).tall).toBe(true);

    // Add to diagram goes wide first; with a note the diagram stays wide and the switch is off
    await fig.evaluate((f) => f.__ink.addNote("A note that keeps this diagram side by side.", "fg", ""));
    s = await state();
    expect(s.tall).toBe(false);
    expect(s.vb.split(" ").map(Number).slice(0, 3)).toEqual([wx, wy, ww]); // wide (a note below may make it taller)
    expect(s.dis).toBe(true);
    await shots(page, testInfo, "tall-note");
    // A resize does not bring the tall one back while the note is there
    const vp = page.viewportSize();
    await page.setViewportSize({ width: Math.max(360, Math.round(vp.width * 0.6)), height: vp.height });
    await page.waitForTimeout(300);
    expect((await state()).tall).toBe(false);
    await page.setViewportSize(vp);

    expect(errors).toEqual([]);
});
