// The card that opens when a part of a diagram is picked (.qd-ps): Bigger, the corner resize handle, the phone
// sheet's drag, staying inside the screen, turning the screen while it is open, and the size kept for next time.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, shots, isTouch } = require("./helpers");

const ANSWER = "/locked/questions/#q=0e2e000001";

// Where the card is and how big, with the screen's size
const rectOf = (page) => page.locator(".qd-ps").evaluate((b) => {
    const r = b.getBoundingClientRect(), vv = window.visualViewport;
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height,
        vw: document.documentElement.clientWidth, vh: vv ? vv.height : innerHeight,
        sheet: b.classList.contains("qd-pop--sheet"), big: b.classList.contains("qd-ps--big") };
});
async function expectOnScreen(page, what) {
    const r = await rectOf(page);
    expect(r.l, what + ": left edge").toBeGreaterThanOrEqual(-1);
    expect(r.t, what + ": top edge").toBeGreaterThanOrEqual(-1);
    expect(r.r, what + ": right edge").toBeLessThanOrEqual(r.vw + 1);
    expect(r.b, what + ": bottom edge").toBeLessThanOrEqual(r.vh + 1);
    expect(r.w, what + ": width").toBeGreaterThan(200);
    expect(r.h, what + ": height").toBeGreaterThan(100);
    return r;
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("qd-ps-size") || "null"));

// A drag from the middle of an element by dx, dy with a mouse, a finger (real touch events) or the S Pen (pen pointer events)
async function drag(page, loc, dx, dy, kind) {
    const b = await loc.boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2, steps = 6;
    if (kind !== "pen") {
        // a finger or a mouse stays on the screen: the drag stops at its edge
        const vp = page.viewportSize();
        dx = Math.max(1, Math.min(vp.width - 2, x + dx)) - x;
        dy = Math.max(1, Math.min(vp.height - 2, y + dy)) - y;
    }
    if (kind === "mouse") {
        await page.mouse.move(x, y);
        await page.mouse.down();
        for (let i = 1; i <= steps; i++) await page.mouse.move(x + dx * i / steps, y + dy * i / steps);
        await page.mouse.up();
    } else if (kind === "touch") {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        for (let i = 1; i <= steps; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx * i / steps, y: y + dy * i / steps }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await cdp.detach();
    } else {
        await loc.evaluate((el, a) => {
            const ev = (type, px, py) => el.dispatchEvent(new PointerEvent(type, { pointerId: 41, pointerType: "pen", isPrimary: true, button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1, clientX: px, clientY: py, bubbles: true, cancelable: true, composed: true }));
            ev("pointerdown", a.x, a.y);
            for (let i = 1; i <= a.steps; i++) ev("pointermove", a.x + a.dx * i / a.steps, a.y + a.dy * i / a.steps);
            ev("pointerup", a.x + a.dx, a.y + a.dy);
        }, { x, y, dx, dy, steps });
    }
    await page.waitForTimeout(250);
}

// Pick a part on the answer's first diagram: its card opens
async function openCard(page, touch) {
    const fig = page.locator("[data-qd]").first();
    const cap = fig.locator(".qd-cap");
    if (!(await fig.evaluate((f) => f.classList.contains("is-picking")))) {
        if (await cap.locator(".qd-more").count() && !(await cap.locator(".qd-pick").isVisible())) await cap.locator(".qd-more").click();
        await cap.locator(".qd-pick").click();
    }
    const node = fig.locator("svg g.qd-n").first();
    // in the middle of the screen, clear of the fixed bars at the top and bottom
    await node.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(200);
    const b = await node.boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    const at = await page.evaluate((p) => { const e = document.elementFromPoint(p.x, p.y); return e ? (e.closest("g.qd-n") ? "node" : e.closest("[data-qd] svg") ? "diagram" : e.tagName + "." + String(e.className && e.className.baseVal != null ? e.className.baseVal : e.className)) : "nothing"; }, { x, y });
    expect(["node", "diagram"], "what is under the tap: " + at).toContain(at); // the part, or the diagram right on it (the nearest part is picked)
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(page.locator(".qd-ps"), "card after a tap; picking " + (await fig.evaluate((f) => f.classList.contains("is-picking"))) + ", full screen " + (await page.locator(".qd-view").count())).toBeVisible({ timeout: 5000 });
    await page.waitForTimeout(350); // the card's pop-in
}

test("diagram part card: bigger, resize, phone sheet drag, turning the screen, size kept", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const touch = isTouch(testInfo);
    await unlock(page, ANSWER);
    await page.evaluate(() => localStorage.removeItem("qd-ps-size"));
    await expect(page.locator("[data-locked-content]")).toContainText("How the interviewer asks it");
    const show = page.locator(".qa-gate button", { hasText: /Show the answer/ });
    if (await show.first().isVisible().catch(() => false)) await show.first().click();

    await openCard(page, touch);
    const card = page.locator(".qd-ps");
    let r = await expectOnScreen(page, "opened");
    await shots(page, testInfo, "partcard-open");
    const vp = page.viewportSize();
    // Wide enough to read: a sheet on a phone, at least 540 px beside the part from 700 px up (the Tab S8+ too)
    if (vp.width < 600) expect(r.sheet).toBe(true);
    else {
        expect(r.sheet).toBe(false);
        if (vp.width >= 700) expect(r.w).toBeGreaterThanOrEqual(540);
    }

    // Bigger, and back
    const max = card.locator(".qd-ps__max");
    await max.click();
    await page.waitForTimeout(200);
    r = await expectOnScreen(page, "bigger");
    expect(r.big).toBe(true);
    await expect(max).toHaveAttribute("aria-pressed", "true");
    if (r.sheet) expect(r.h).toBeGreaterThanOrEqual(r.vh - 12);
    else {
        expect(r.w).toBeGreaterThanOrEqual(Math.min(1100, r.vw - 16) - 2);
        expect(r.h).toBeGreaterThanOrEqual(r.vh - 18);
    }
    await shots(page, testInfo, "partcard-bigger");
    await max.click();
    await page.waitForTimeout(200);
    r = await expectOnScreen(page, "usual size again");
    expect(r.big).toBe(false);
    await expect(max).toHaveAttribute("aria-pressed", "false");

    // The F key, with focus in the card (a keyboard, also on a tablet)
    await max.focus();
    await page.keyboard.press("f");
    await expect(card).toHaveClass(/qd-ps--big/);
    await page.keyboard.press("f");
    await expect(card).not.toHaveClass(/qd-ps--big/);

    if (!r.sheet) {
        const rs = card.locator(".qd-ps__rs");
        await expect(rs).toBeVisible();
        const kinds = touch ? ["touch", "pen", "mouse"] : ["mouse", "pen"];
        // Smaller by each kind of pointer
        for (const k of kinds) {
            const before = await rectOf(page);
            await drag(page, rs, -60, -40, k);
            const after = await expectOnScreen(page, "smaller by " + k);
            expect(after.w, "narrower by " + k).toBeLessThan(before.w - 20);
            expect(Math.abs(after.l - before.l), "left edge stays put by " + k).toBeLessThanOrEqual(2);
            expect(Math.abs(after.t - before.t), "top edge stays put by " + k).toBeLessThanOrEqual(2);
        }
        // Far too small: it stops at the smallest size (the pen can go past the screen's edge)
        await drag(page, rs, -3000, -3000, "pen");
        r = await expectOnScreen(page, "very small");
        expect(r.w).toBeGreaterThanOrEqual(298);
        expect(r.h).toBeGreaterThanOrEqual(218);
        // Far too big: it stops at the screen's edges
        await drag(page, rs, 4000, 4000, "pen");
        r = await expectOnScreen(page, "very big");
        let s = await saved(page);
        expect(s.w).toBeLessThanOrEqual(r.vw);
        expect(s.h).toBeLessThanOrEqual(r.vh);
        // A medium size, kept for next time
        await drag(page, rs, -200, -200, kinds[0]);
        r = await expectOnScreen(page, "medium");
        s = await saved(page);
        expect(Math.abs(s.w - r.w)).toBeLessThanOrEqual(2);
        expect(Math.abs(s.h - r.h)).toBeLessThanOrEqual(2);
        await shots(page, testInfo, "partcard-resized");
        // Moved far off the side by its top bar: it stays on the screen
        const head = card.locator(".qd-ps__head");
        const hb = await head.boundingBox();
        await page.mouse.move(hb.x + 30, hb.y + hb.height / 2);
        await page.mouse.down();
        await page.mouse.move(vp.width - 2, vp.height - 2, { steps: 6 });
        await page.mouse.up();
        await page.waitForTimeout(200);
        await expectOnScreen(page, "moved off the side");
        // Arrow keys on the handle: 40 px a press
        await rs.focus();
        const k0 = await rectOf(page);
        await page.keyboard.press("ArrowLeft");
        await page.waitForTimeout(100);
        const k1 = await rectOf(page);
        expect(Math.round(k0.w - k1.w)).toBe(40);
        // Bigger is not kept: closed and opened again, the card has the size dragged last, not Bigger
        await max.click();
        await expect(card).toHaveClass(/qd-ps--big/);
        await page.keyboard.press("Escape");
        await expect(card).toHaveCount(0);
        await openCard(page, touch);
        r = await expectOnScreen(page, "reopened");
        expect(r.big).toBe(false);
        expect(Math.abs(r.w - k1.w)).toBeLessThanOrEqual(2);
        // A double tap on the handle goes back to the usual size
        const rb = await rs.boundingBox();
        for (let i = 0; i < 2; i++) {
            if (touch) await page.touchscreen.tap(rb.x + rb.width / 2, rb.y + rb.height / 2);
            else await page.mouse.click(rb.x + rb.width / 2, rb.y + rb.height / 2);
            await page.waitForTimeout(90);
        }
        await page.waitForTimeout(200);
        const u = await rectOf(page);
        if (vp.width >= 700) expect(u.w).toBeGreaterThanOrEqual(540);
        expect((await saved(page)).w).toBe(0);
    } else {
        // The phone's sheet: the bar at the top drags it taller, the height is kept, a drag well down closes it
        const head = card.locator(".qd-ps__head");
        const before = await rectOf(page);
        await drag(page, head, 0, -180, "touch");
        const taller = await expectOnScreen(page, "sheet taller");
        expect(taller.h).toBeGreaterThan(before.h + 100);
        expect(taller.b).toBeGreaterThan(taller.vh - 2); // still at the bottom
        expect((await saved(page)).sh).toBeGreaterThan(0);
        await shots(page, testInfo, "partcard-sheet-taller");
        // Dragged right up to the top it becomes Bigger
        await drag(page, head, 0, -3000, "touch");
        await expect(card).toHaveClass(/qd-ps--big/);
        await expectOnScreen(page, "sheet full");
        await card.locator(".qd-ps__max").click();
        await expect(card).not.toHaveClass(/qd-ps--big/);
        // Opened again it is no taller than three quarters of the screen, so the part still shows
        const cur = await rectOf(page);
        await drag(page, head, 0, -(cur.vh * 0.86 - cur.h), "touch");
        expect((await saved(page)).sh).toBeGreaterThan(cur.vh * 0.8);
        await page.keyboard.press("Escape");
        await expect(card).toHaveCount(0);
        await openCard(page, touch);
        r = await expectOnScreen(page, "sheet reopened");
        expect(r.h).toBeLessThanOrEqual(r.vh * 0.75 + 2);
        // Well down: it closes
        const now = await rectOf(page);
        await page.evaluate(() => {
            window.__evlog = [];
            const t = (e) => { const x = e.target; return x && x.tagName ? x.tagName + "." + String(x.className && x.className.baseVal != null ? x.className.baseVal : x.className).slice(0, 30) : String(x); };
            ["pointerdown", "pointerup", "pointercancel", "click", "popstate"].forEach((k) => window.addEventListener(k, (e) => window.__evlog.push(k + (e.pointerType ? ":" + e.pointerType : "") + " " + t(e) + " qdps=" + document.querySelectorAll(".qd-ps").length + " hist=" + JSON.stringify(history.state)), true));
            new MutationObserver((m) => m.forEach((r) => { r.addedNodes.forEach((n) => n.classList && (n.classList.contains("qd-ps") || n.classList.contains("toast")) && window.__evlog.push("added " + n.className + " " + (n.textContent || "").slice(0, 40))); r.removedNodes.forEach((n) => n.classList && n.classList.contains("qd-ps") && window.__evlog.push("removed qd-ps")); })).observe(document.body, { childList: true, subtree: true });
        });
        await drag(page, card.locator(".qd-ps__head"), 0, now.h - 60, "touch");
        await expect(card).toHaveCount(0);
        try { await openCard(page, touch); } catch (e) { throw new Error("after a drag-down close: " + JSON.stringify(await page.evaluate(() => window.__evlog)) + " layers=" + (await page.evaluate(() => window.__layers && window.__layers.count())) + "\n" + e.message); }
    }

    // Turning the screen while the card is open, at the usual size and at Bigger, keeps it on the screen
    for (const bigger of [false, true]) {
        if (bigger !== (await card.evaluate((b) => b.classList.contains("qd-ps--big")))) await card.locator(".qd-ps__max").click();
        await page.setViewportSize({ width: vp.height, height: vp.width });
        await page.waitForTimeout(400);
        r = await expectOnScreen(page, "turned" + (bigger ? ", bigger" : ""));
        expect(r.sheet).toBe(vp.height < 600);
        if (bigger) expect(r.big).toBe(true);
        if (!bigger) await shots(page, testInfo, "partcard-turned");
        await page.setViewportSize(vp);
        await page.waitForTimeout(400);
        r = await expectOnScreen(page, "turned back" + (bigger ? ", bigger" : ""));
        expect(r.sheet).toBe(vp.width < 600);
    }
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    expect(errors).toEqual([]);
});
