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
        sheet: b.classList.contains("qd-pop--sheet"), big: b.classList.contains("qd-ps--big"),
        dock: b.classList.contains("qd-ps--dock-r") ? "r" : b.classList.contains("qd-ps--dock-b") ? "b" : "",
        page: document.documentElement.classList.contains("qd-dock-r") ? "r" : document.documentElement.classList.contains("qd-dock-b") ? "b" : "",
        mr: parseFloat(getComputedStyle(document.body).marginRight) || 0, pb: parseFloat(getComputedStyle(document.body).paddingBottom) || 0, ih: innerHeight };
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
    // A message (a tip or a toast) never lands on the card's buttons: it goes above a sheet or a docked card
    await page.evaluate(() => window.__toast && window.__toast("A test message that is fairly long, like a tip"));
    await page.waitForTimeout(300);
    const tc = await page.evaluate(() => { const t = document.querySelector(".st-toast"), c = document.querySelector(".qd-ps"); if (!t || !c) return null; const a = t.getBoundingClientRect(), b = c.getBoundingClientRect(); return { a: [a.left, a.top, a.right, a.bottom], b: [b.left, b.top, b.right, b.bottom], vh: innerHeight }; });
    if (tc) {
        const over = !(tc.a[3] <= tc.b[1] + 1 || tc.a[1] >= tc.b[3] - 1 || tc.a[2] <= tc.b[0] + 1 || tc.a[0] >= tc.b[2] - 1);
        expect(over, "message clear of the card " + JSON.stringify(tc)).toBe(false);
        expect(tc.a[1]).toBeGreaterThanOrEqual(0);
    }
    await page.evaluate(() => document.querySelectorAll(".st-toast").forEach((x) => x.remove()));
    // An upright tablet docks the card under the diagram by default, so it never covers the diagram; Float puts it back
    // over the page and is remembered (pd: 0)
    if (vp.width >= 600 && vp.height > vp.width) {
        expect(r.dock, "upright tablet: docked under the diagram").toBe("b");
        expect(r.page, "upright tablet: page makes room").toBe("b");
        await page.waitForTimeout(450);
        const g = await page.evaluate(() => { const n = document.querySelector("[data-qd] svg g.qd-n").getBoundingClientRect(), p = document.querySelector(".qd-ps").getBoundingClientRect(); return { b: n.bottom, t: p.top }; });
        expect(g.b, "the part shows above the docked card").toBeLessThanOrEqual(g.t + 1);
        await card.locator(".qd-ps__dock").click();
        await page.waitForTimeout(400);
        r = await expectOnScreen(page, "floated on an upright tablet");
        expect(r.dock).toBe("");
        expect((await saved(page)).pd).toBe(0);
    }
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
        await drag(page, card.locator(".qd-ps__head"), 0, now.h - 60, "touch");
        await expect(card).toHaveCount(0);
        // At once: Chrome makes no click from a tap right after the drag, so the page opens parts on the tap's pointerup too
        await openCard(page, touch);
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

    // Docked beside the diagram: a panel at the side in landscape, along the bottom in portrait, and the page moves over
    // so both show. It stays while the page is tapped, is resized by its edge, follows the screen when it turns, and
    // opens docked again next time. A phone in portrait keeps its sheet, so the phone is turned first.
    if ((await rectOf(page)).sheet) { await page.setViewportSize({ width: vp.height, height: vp.width }); await page.waitForTimeout(400); }
    const dockBtn = card.locator(".qd-ps__dock");
    await expect(dockBtn).toBeVisible();
    await dockBtn.click();
    await page.waitForTimeout(400);
    const checkDock = async (what) => {
        const d = await rectOf(page);
        const want = d.vw > d.vh ? "r" : "b";
        expect(d.dock, what + ": docked side").toBe(want);
        expect(d.page, what + ": page makes room").toBe(want);
        expect(d.sheet, what + ": not a sheet").toBe(false);
        if (want === "r") {
            expect(Math.abs(d.r - d.vw), what + ": at the right edge").toBeLessThanOrEqual(1);
            expect(d.t, what + ": from the top").toBeLessThanOrEqual(1);
            expect(Math.abs(d.b - d.ih), what + ": to the bottom").toBeLessThanOrEqual(1);
            expect(Math.abs(d.mr - d.w), what + ": page margin is the panel's width").toBeLessThanOrEqual(2);
            expect(d.vw - d.w, what + ": the diagram keeps room").toBeGreaterThanOrEqual(300);
        } else {
            expect(Math.abs(d.b - d.vh), what + ": at the bottom").toBeLessThanOrEqual(1);
            expect(Math.abs(d.w - d.vw), what + ": full width").toBeLessThanOrEqual(1);
            expect(Math.abs(d.pb - d.h), what + ": page padding is the panel's height").toBeLessThanOrEqual(2);
            expect(d.vh - d.h, what + ": the diagram keeps room").toBeGreaterThanOrEqual(190);
        }
        await expectOnScreen(page, what);
        return d;
    };
    let d = await checkDock("docked");
    // The part stays in sight beside or above the panel, below the site header
    await page.waitForTimeout(450);
    const seen = await page.evaluate(() => {
        const n = document.querySelector("[data-qd] svg g.qd-n").getBoundingClientRect(), p = document.querySelector(".qd-ps").getBoundingClientRect();
        return { t: n.top, b: n.bottom, l: n.left, r: n.right, pl: p.left, pt: p.top, ih: innerHeight };
    });
    const seenWhat = JSON.stringify(seen);
    expect(seen.t, "part below the header " + seenWhat).toBeGreaterThanOrEqual(50);
    if (d.dock === "r") {
        expect(seen.b, "part above the bottom " + seenWhat).toBeLessThanOrEqual(seen.ih + 1);
        expect(seen.r, "part left of the panel " + seenWhat).toBeLessThanOrEqual(seen.pl + 1);
    } else expect(seen.b, "part above the panel " + seenWhat).toBeLessThanOrEqual(seen.pt + 1);
    await expect(dockBtn).toHaveAttribute("aria-pressed", "true");
    await shots(page, testInfo, "partcard-docked");
    // A tap on the page leaves it open
    const out = { x: 6, y: Math.round(d.dock === "r" ? d.ih / 2 : (d.ih - d.h) / 2) };
    if (touch) await page.touchscreen.tap(out.x, out.y); else await page.mouse.click(out.x, out.y);
    await page.waitForTimeout(300);
    await expect(card).toHaveCount(1);
    // Its edge resizes it, by each kind of pointer, within limits
    const edge = card.locator(".qd-ps__edge");
    for (const k of touch ? ["touch", "pen", "mouse"] : ["mouse", "pen"]) {
        const before = await rectOf(page);
        if (before.dock === "r") await drag(page, edge, -60, 0, k); else await drag(page, edge, 0, -60, k);
        const after = await checkDock("edge by " + k);
        if (before.dock === "r") expect(after.w, "wider by " + k).toBeGreaterThan(before.w + 30);
        else expect(after.h, "taller by " + k).toBeGreaterThan(before.h + 30);
    }
    if ((await rectOf(page)).dock === "r") await drag(page, edge, -5000, 0, "pen"); else await drag(page, edge, 0, -5000, "pen");
    d = await checkDock("edge very far");
    if (d.dock === "r") await drag(page, edge, 5000, 0, "pen"); else await drag(page, edge, 0, 5000, "pen");
    d = await checkDock("edge very far back");
    if (d.dock === "r") expect(d.w).toBeGreaterThanOrEqual(298); else expect(d.h).toBeGreaterThanOrEqual(198);
    if (d.dock === "r") await drag(page, edge, -120, 0, "pen"); else await drag(page, edge, 0, -120, "pen");
    d = await checkDock("edge medium");
    const sv = await saved(page);
    expect(sv.dock).toBe(1);
    if (d.dock === "r") expect(Math.abs(sv.dw - d.w)).toBeLessThanOrEqual(2); else expect(Math.abs(sv.dh - d.h)).toBeLessThanOrEqual(2);
    // Full screen while docked: the view stops at the panel
    const full = page.locator("[data-qd]").first().locator("[data-qd-full]");
    if (await full.count() && await full.first().isVisible()) {
        await full.first().click();
        await expect(page.locator(".qd-view")).toBeVisible();
        await page.waitForTimeout(400);
        if (await card.count()) {
            const v = await page.locator(".qd-view").boundingBox(), c = await rectOf(page);
            if (c.dock === "r") expect(v.x + v.width, "full screen stops at the panel").toBeLessThanOrEqual(c.l + 1);
            else expect(v.y + v.height, "full screen stops at the panel").toBeLessThanOrEqual(c.t + 1);
            await shots(page, testInfo, "partcard-docked-fullscreen");
        }
        await page.locator(".qd-view .qd-btn--x").click();
        await expect(page.locator(".qd-view")).toHaveCount(0);
    }
    if (!(await card.count())) await openCard(page, touch);
    // Turning the screen: landscape docks at the side, portrait along the bottom, a phone in portrait gets its sheet
    const now2 = page.viewportSize();
    await page.setViewportSize({ width: now2.height, height: now2.width });
    await page.waitForTimeout(500);
    if (now2.height < 600) {
        const p = await rectOf(page);
        expect(p.sheet).toBe(true);
        expect(p.page, "page has its full width again").toBe("");
        expect(p.mr).toBe(0);
        await expectOnScreen(page, "turned to a phone sheet");
    } else await checkDock("turned while docked");
    await page.setViewportSize(now2);
    await page.waitForTimeout(500);
    await checkDock("turned back while docked");
    // The D key floats it again, and docks it again
    await dockBtn.focus();
    await page.keyboard.press("d");
    await page.waitForTimeout(300);
    let f = await rectOf(page);
    expect(f.dock).toBe("");
    expect(f.page).toBe("");
    expect(f.mr).toBe(0);
    await page.keyboard.press("d");
    await page.waitForTimeout(300);
    const dw = await checkDock("docked by key");
    // Closed: the page gets its width back; opened again: docked, at the same size
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    await page.waitForTimeout(400); // in landscape from 1000 px the page slides back over 0.2 s
    f = await page.evaluate(() => ({ cls: document.documentElement.className, mr: parseFloat(getComputedStyle(document.body).marginRight) || 0, pb: parseFloat(getComputedStyle(document.body).paddingBottom) || 0 }));
    expect(f.cls).not.toMatch(/qd-dock/);
    expect(f.mr).toBe(0);
    await openCard(page, touch);
    await page.waitForTimeout(300);
    const again = await checkDock("reopened docked");
    if (again.dock === "r") expect(Math.abs(again.w - dw.w)).toBeLessThanOrEqual(2); else expect(Math.abs(again.h - dw.h)).toBeLessThanOrEqual(2);
    // Floated again for the next test run
    await dockBtn.click();
    await page.waitForTimeout(300);
    expect((await rectOf(page)).page).toBe("");
    if (page.viewportSize().width !== vp.width) await page.setViewportSize(vp);
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    expect(errors).toEqual([]);
});
