// Walk through on an answer's diagram (qbank.js walkStart): the arrows one at a time in the answer's order, the step's
// arrow, label and two boxes lit and the rest faded, Back and Next, the keys, a tap on an arrow, the top to bottom
// layout keeping the step, and Esc or Pick a part ending it. The fixture has 7 arrows.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, shots } = require("./helpers");

const ANSWER = "/locked/questions/#q=0e2e000001";

async function openAnswer(page) {
    await unlock(page, ANSWER);
    await expect(page.locator("[data-locked-content]")).toContainText("How the interviewer asks it");
    const show = page.locator(".qa-gate button", { hasText: /Show the answer/ });
    if (await show.first().isVisible().catch(() => false)) await show.first().click();
    await expect(page.locator(".qd-fig .qd-scroll svg").first()).toBeVisible();
    await page.waitForFunction(() => { const f = document.querySelector(".qd-fig"); return f && f.__ink && f.__ink.ready(); });
    await page.evaluate(() => { const f = document.querySelector(".qd-fig"); if (f.__qdFlow) f.__qdFlow.set("wide"); });
}
const fig = (page) => page.locator(".qd-fig").first();
async function more(page, sel) {
    const cap = fig(page).locator(".qd-cap");
    if (await cap.locator(".qd-more").count() && !(await cap.locator(sel).isVisible())) await cap.locator(".qd-more").click();
    await expect(cap.locator(sel)).toBeVisible();
    return cap.locator(sel);
}
const lit = (page) => fig(page).evaluate((f) => {
    const sv = f.querySelector(".qd-scroll svg");
    const op = (g) => parseFloat(getComputedStyle(g).opacity);
    const cur = [...sv.querySelectorAll(".qd-wcur")];
    const faded = [...sv.querySelectorAll("g.qd-n:not(.qd-wcur):not(.qd-wdone)")];
    return { walking: sv.classList.contains("qd-walking"), edges: cur.filter((g) => g.matches("g.qd-e")).length, nodes: cur.filter((g) => g.matches("g.qd-n")).map((g) => g.getAttribute("data-qp")), fadedOp: faded.length ? Math.max(...faded.map(op)) : 0, curOp: cur.length ? Math.min(...cur.map(op)) : 1, done: sv.querySelectorAll("g.qd-e.qd-wdone").length };
});

test("diagram walk through: one arrow at a time, Back and Next, keys, a tap, the tall layout, ending it", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await openAnswer(page);
    const btn = await more(page, ".qd-walkb");
    await btn.click();
    const bar = fig(page).locator(".qd-walk");
    await expect(bar).toBeVisible();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    await expect(bar.locator(".qd-walk__n")).toHaveText("Step 1 of 7");
    await expect(bar.locator(".qd-walk__what")).toHaveText("Users → Load balancer");
    await expect(bar.locator(".qd-walk__lab")).toHaveText("request");
    await expect(bar.locator(".qd-walk__b").first()).toBeDisabled();
    let l = await lit(page);
    expect(l.walking).toBe(true);
    expect(l.edges).toBe(1);
    expect(l.nodes.length).toBe(2);
    expect(l.nodes.join(" | ")).toContain("Users");
    expect(l.nodes.join(" | ")).toContain("Load balancer");
    await page.waitForTimeout(350); // the fade
    l = await lit(page);
    expect(l.fadedOp, "other boxes fade").toBeLessThan(0.5);
    expect(l.curOp, "the step stays bright").toBeGreaterThan(0.9);
    // the bar fits: nothing wider than the screen
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
    const bb = await bar.boundingBox(), vp = page.viewportSize();
    expect(bb.x).toBeGreaterThanOrEqual(-1);
    expect(bb.x + bb.width).toBeLessThanOrEqual(vp.width + 1);
    await shots(page, testInfo, "walk-step1");

    // Next: step 2 has no label
    await bar.locator(".qd-walk__b--next").click();
    await expect(bar.locator(".qd-walk__n")).toHaveText("Step 2 of 7");
    await expect(bar.locator(".qd-walk__what")).toHaveText("Load balancer → API service");
    await expect(bar.locator(".qd-walk__lab")).toBeHidden();
    expect((await lit(page)).done, "step 1 stays half lit").toBe(1);
    // the keys, with focus in the bar: a both-ways arrow, then back
    await page.keyboard.press("ArrowRight");
    await expect(bar.locator(".qd-walk__what")).toHaveText("API service ↔ Cache");
    await expect(bar.locator(".qd-walk__lab")).toHaveText("read");
    await page.keyboard.press("ArrowLeft");
    await expect(bar.locator(".qd-walk__n")).toHaveText("Step 2 of 7");
    // End: the last, dashed arrow; Next goes back to the start
    await page.keyboard.press("End");
    await expect(bar.locator(".qd-walk__n")).toHaveText("Step 7 of 7");
    await expect(bar.locator(".qd-walk__what")).toHaveText("Workers → Object storage");
    await expect(bar.locator(".qd-walk__lab")).toContainText("results");
    await expect(bar.locator(".qd-walk__lab")).toContainText("dashed");
    await expect(bar.locator(".qd-walk__b--next")).toHaveText("From the start");
    expect((await lit(page)).done).toBe(6);
    await bar.locator(".qd-walk__b--next").click();
    await expect(bar.locator(".qd-walk__n")).toHaveText("Step 1 of 7");
    // a tap on the fourth arrow jumps to it
    await fig(page).locator(".qd-scroll svg g.qd-e").nth(3).evaluate((g) => g.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    await expect(bar.locator(".qd-walk__n")).toHaveText("Step 4 of 7");
    await expect(bar.locator(".qd-walk__what")).toHaveText("API service ↔ Database");
    expect(await page.locator(".qd-view").count(), "the tap opens no full screen").toBe(0);

    // the top to bottom layout draws new arrows: the same step is lit on them
    const hasTall = await page.evaluate(() => { const f = document.querySelector(".qd-fig"); return !!(f.__qdFlow); });
    if (hasTall) {
        await page.evaluate(() => document.querySelector(".qd-fig").__qdFlow.set("tall"));
        await page.waitForTimeout(150);
        l = await lit(page);
        expect(l.edges, "one arrow lit after turning top to bottom").toBe(1);
        await expect(bar.locator(".qd-walk__n")).toHaveText("Step 4 of 7");
        await shots(page, testInfo, "walk-tall");
        await page.evaluate(() => document.querySelector(".qd-fig").__qdFlow.set("wide"));
        await page.waitForTimeout(150);
        expect((await lit(page)).edges).toBe(1);
    }

    // Esc ends it and gives the focus back to the button
    await bar.locator(".qd-walk__b--next").focus();
    await page.keyboard.press("Escape");
    await expect(bar).toHaveCount(0);
    l = await lit(page);
    expect(l.walking).toBe(false);
    expect(l.edges + l.nodes.length).toBe(0);
    await expect(btn).toHaveAttribute("aria-pressed", "false");

    // Pick a part ends a walk too
    await (await more(page, ".qd-walkb")).click();
    await expect(bar).toBeVisible();
    await (await more(page, ".qd-pick")).click();
    await expect(bar).toHaveCount(0);
    expect((await lit(page)).walking).toBe(false);
    await (await more(page, ".qd-pick")).click();
    expect(errors).toEqual([]);
});
