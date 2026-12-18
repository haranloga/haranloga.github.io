// Drawing tools on an answer's diagram (qbank.js): the lasso on strokes and notes together (move, recolour, delete,
// each undone and redone), Save picture with nothing drawn and with a drawing far past the diagram's edge (diagramPng),
// and the reader card a tapped note opens (noteRead: its part chips light the part, x and Esc close it, it stays on the
// screen). notelink.spec.js covers what a tap on a note lights up.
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
    // the side by side layout, where drawings are kept (a narrow screen may show it top to bottom)
    await page.evaluate(() => { const f = document.querySelector(".qd-fig"); if (f.__qdFlow) f.__qdFlow.set("wide"); });
}
const fig = (page) => page.locator(".qd-fig").first();
async function more(page, sel) {
    const cap = fig(page).locator(".qd-cap");
    if (await cap.locator(".qd-more").count() && !(await cap.locator(sel).isVisible())) await cap.locator(".qd-more").click();
    await expect(cap.locator(sel)).toBeVisible();
    return cap.locator(sel);
}
// S Pen strokes, as pen pointer events on the diagram. Points are parts (0 to 1) of the part of the diagram that was on
// the screen at the first stroke, kept in the diagram's own units, so a click on a tool that scrolls the page or a
// drawing that grows the diagram's room never moves them to another place on the diagram.
async function penPath(page, pts) {
    await page.locator(".qd-fig .qd-scroll svg").first().evaluate((svg, pts) => {
        const toUser = (x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(svg.getScreenCTM().inverse()); };
        if (!svg.__tp) {
            const sc = svg.closest(".qd-scroll"), r = svg.getBoundingClientRect(), v = sc.getBoundingClientRect();
            const x0 = Math.max(r.left, v.left), x1 = Math.min(r.right, v.right), y0 = Math.max(r.top, v.top, 0), y1 = Math.min(r.bottom, v.bottom, innerHeight);
            const a = toUser(x0, y0), b = toUser(x1, y1);
            svg.__tp = [a.x, a.y, b.x, b.y];
        }
        const [ux0, uy0, ux1, uy1] = svg.__tp;
        const at = ([fx, fy]) => { const p = svg.createSVGPoint(); p.x = ux0 + (ux1 - ux0) * fx; p.y = uy0 + (uy1 - uy0) * fy; const q = p.matrixTransform(svg.getScreenCTM()); return [q.x, q.y]; };
        const ev = (type, [x, y]) => svg.dispatchEvent(new PointerEvent(type, { pointerId: 51, pointerType: "pen", isPrimary: true, button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true }));
        ev("pointerdown", at(pts[0]));
        for (let i = 1; i < pts.length; i++) ev("pointermove", at(pts[i]));
        ev("pointerup", at(pts[pts.length - 1]));
    }, pts);
    await page.waitForTimeout(120);
}
const tool = (page, t) => fig(page).locator(`.qd-tools .qd-tl--t[data-tool="${t}"]`).click();
const act = (page, name) => fig(page).locator(".qd-tools button", { hasText: new RegExp("^" + name + "$") }).click();
const ink = (page) => fig(page).evaluate((f) => ({ n: f.__ink.count(), sel: f.__ink.selCount(), box: f.__ink.selBox(), undo: f.__ink.canUndo(), redo: f.__ink.canRedo() }));

test("lasso: strokes and a note together, moved, recoloured and deleted, each undone and redone", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await openAnswer(page);
    const noteId = await fig(page).evaluate((f) => f.__ink.addNote("A note that rides along with the lasso.", "fg", ""));
    await (await more(page, ".qd-draw")).click();
    await expect(fig(page)).toHaveClass(/is-drawing/);
    await tool(page, "pen");
    await penPath(page, [[0.2, 0.3], [0.25, 0.35], [0.3, 0.32], [0.35, 0.4]]);
    await penPath(page, [[0.5, 0.6], [0.55, 0.62], [0.6, 0.66]]);
    expect((await ink(page)).n).toBe(3);

    // A loop round the first stroke picks it alone
    await tool(page, "lasso");
    await penPath(page, [[0.15, 0.22], [0.4, 0.22], [0.4, 0.46], [0.15, 0.46], [0.15, 0.22]]);
    expect((await ink(page)).sel).toBeGreaterThanOrEqual(1); // the note may have been put beside it
    // Select all takes the strokes and the note
    await act(page, "Let go");
    expect((await ink(page)).sel).toBe(0);
    await act(page, "Select all");
    let s = await ink(page);
    expect(s.sel).toBe(3);
    const b0 = s.box;
    await shots(page, testInfo, "lasso-selected");

    // Drag them from the first stroke: every one moves by the same step, one undo step
    await penPath(page, [[0.25, 0.35], [0.27, 0.37], [0.29, 0.39], [0.3, 0.4]]);
    s = await ink(page);
    const dx = s.box[0] - b0[0], dy = s.box[1] - b0[1];
    expect(Math.abs(dx) + Math.abs(dy)).toBeGreaterThan(2);
    expect(Math.abs((s.box[2] - b0[2]) - dx)).toBeLessThan(0.6);
    expect(s.sel).toBe(3);
    await act(page, "Undo");
    s = await ink(page);
    expect(s.box.map((v) => Math.round(v))).toEqual(b0.map((v) => Math.round(v)));
    await act(page, "Redo");
    s = await ink(page);
    expect(Math.round(s.box[0] - b0[0])).toBe(Math.round(dx));

    // Recolour all of them, then undo
    // the strokes' colours and the note's own colour
    const colours = () => fig(page).evaluate((f, nid) => [...f.querySelectorAll(".qd-scroll svg g.qd-inkg path.qd-ink")].map((e) => e.getAttribute("stroke") || "fg").join(",") + "|" + ((f.__ink.note(nid) || {}).c || ""), noteId);
    if ((await ink(page)).sel !== 3) await act(page, "Select all");
    const c0 = await colours();
    expect(c0.split("|")[0].split(",")).toHaveLength(2);
    await fig(page).locator(".qd-tools .qd-sw").nth(2).click();
    const c1 = await colours();
    expect(c1).not.toBe(c0);
    expect(new Set(c1.split(/[,|]/)).size).toBe(1); // the strokes and the note all took it
    await act(page, "Undo");
    expect(await colours()).toBe(c0);

    // Delete takes all three; Undo brings all three back, Redo takes them again
    await act(page, "Delete");
    expect((await ink(page)).n).toBe(0);
    await act(page, "Undo");
    expect((await ink(page)).n).toBe(3);
    await act(page, "Redo");
    expect((await ink(page)).n).toBe(0);
    await act(page, "Undo");
    s = await ink(page);
    expect(s.n).toBe(3);
    // The same from the keyboard: Delete, Ctrl+Z and Ctrl+Shift+Z
    await act(page, "Select all");
    await page.keyboard.press("Delete");
    expect((await ink(page)).n).toBe(0);
    await page.keyboard.press("Control+z");
    expect((await ink(page)).n).toBe(3);
    await page.keyboard.press("Control+Shift+z");
    expect((await ink(page)).n).toBe(0);
    await page.keyboard.press("Control+z");
    expect((await ink(page)).n).toBe(3);
    await fig(page).locator(".qd-cap .qd-draw").click();
    await expect(fig(page)).not.toHaveClass(/is-drawing/);
    expect(errors).toEqual([]);
});

// The PNG's size from its header (IHDR)
const pngSize = (buf) => ({ sig: buf.slice(1, 4).toString(), w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
async function savePicture(page) {
    // no share sheet in the test browser: the picture downloads
    await page.evaluate(() => { try { Object.defineProperty(navigator, "canShare", { value: () => false, configurable: true }); } catch (e) { /* kept */ } });
    const btn = await more(page, ".qd-png");
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), btn.click()]);
    const p = await dl.path();
    return { name: dl.suggestedFilename(), ...pngSize(require("fs").readFileSync(p)) };
}

test("Save picture: nothing drawn, and a drawing far past the diagram's edge", async ({ page }) => {
    const errors = watchErrors(page);
    await openAnswer(page);
    const vb = () => fig(page).evaluate((f) => f.querySelector(".qd-scroll svg").getAttribute("viewBox").split(/[\s,]+/).map(Number));
    const v0 = await vb();
    let pic = await savePicture(page);
    expect(pic.name).toMatch(/\.png$/);
    expect(pic.sig).toBe("PNG");
    // twice the size when it fits (capped at 4096 px across and about 14 million pixels)
    const scale = (w, h) => Math.max(0.5, Math.min(2, 4096 / Math.max(w, h), Math.sqrt(14e6 / (w * h))));
    expect(Math.abs(pic.w - Math.round(v0[2] * scale(v0[2], v0[3])))).toBeLessThanOrEqual(1);

    // A stroke drawn far to the right grows the diagram; the picture holds it and stays within the caps
    await (await more(page, ".qd-draw")).click();
    await tool(page, "pen");
    await page.locator(".qd-fig .qd-scroll svg").first().evaluate((svg) => {
        const r = svg.getBoundingClientRect();
        const ev = (type, x, y) => svg.dispatchEvent(new PointerEvent(type, { pointerId: 52, pointerType: "pen", isPrimary: true, button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true }));
        const y = r.top + r.height / 2;
        ev("pointerdown", r.left + r.width * 0.5, y);
        for (let i = 1; i <= 40; i++) ev("pointermove", r.left + r.width * 0.5 + i * r.width * 0.06, y + (i % 2) * 6);
        ev("pointerup", r.left + r.width * 2.9, y);
    });
    await page.waitForTimeout(200);
    await fig(page).locator(".qd-cap .qd-draw").click();
    const v1 = await vb();
    expect(v1[2]).toBeGreaterThan(v0[2]);
    pic = await savePicture(page);
    expect(pic.sig).toBe("PNG");
    expect(Math.abs(pic.w - Math.round(v1[2] * scale(v1[2], v1[3])))).toBeLessThanOrEqual(1);
    expect(Math.max(pic.w, pic.h)).toBeLessThanOrEqual(4100);
    expect(pic.w * pic.h).toBeLessThanOrEqual(14.2e6);
    expect(errors).toEqual([]);
});

test("reader card: a tapped note opens it on screen; its chips light a part; x and Esc close it", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await openAnswer(page);
    const id = await fig(page).evaluate((f) => f.__ink.addNote("The API service reads from the Cache first and falls back to the Database.", "fg", ""));
    await page.waitForFunction((id) => document.querySelector(`.qd-fig .qd-scroll svg g.qd-ink-n[data-id="${id}"] .qd-ink-nb`), id);
    const open = async () => {
        await page.locator(`.qd-fig .qd-scroll svg g.qd-ink-n[data-id="${id}"]`).focus();
        await page.keyboard.press("Enter");
        await expect(page.locator(".qd-nread")).toBeVisible();
    };
    await open();
    const card = page.locator(".qd-nread");
    await expect(card).toContainText("falls back to the Database");
    await expect(card.locator(".qd-nread__part")).toHaveCount(3);
    // on the screen, whatever its size
    const r = await card.boundingBox(), vp = page.viewportSize();
    expect(r.x).toBeGreaterThanOrEqual(-1);
    expect(r.x + r.width).toBeLessThanOrEqual(vp.width + 1);
    expect(r.y).toBeGreaterThanOrEqual(-1);
    expect(r.y + r.height).toBeLessThanOrEqual(vp.height + 1);
    await shots(page, testInfo, "reader-card");
    // a chip lights its part
    await card.locator(".qd-nread__part", { hasText: "Cache" }).click();
    await expect(fig(page).locator(".qd-scroll svg .qd-hot").first()).toBeAttached();
    // x closes it and lets the note go
    await card.locator(".qd-nread__x").click();
    await expect(page.locator(".qd-nread")).toHaveCount(0);
    expect(await fig(page).evaluate((f) => f.querySelector(".qd-scroll svg").__nf || "")).toBe("");
    // Esc too
    await open();
    await page.locator(".qd-nread__x").focus();
    await page.keyboard.press("Escape");
    await expect(page.locator(".qd-nread")).toHaveCount(0);
    // Moved by its header and resized by its corner, it stays whole on the screen; the size is kept for the next card
    await open();
    const inView = async () => {
        const b = await card.boundingBox();
        expect(b.x).toBeGreaterThanOrEqual(-1);
        expect(b.y).toBeGreaterThanOrEqual(-1);
        expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 1);
        expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 1);
        return b;
    };
    const drag = async (sel, dx, dy) => {
        const h = await card.locator(sel).boundingBox();
        const x = h.x + Math.min(12, h.width / 2), y = h.y + h.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        for (let i = 1; i <= 6; i++) await page.mouse.move(x + (dx * i) / 6, y + (dy * i) / 6);
        await page.mouse.up();
    };
    // the card slides up as it opens: measure once that has finished
    await card.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => null))));
    // and once it has stopped moving (opened by a key, the page may still be scrolling the note clear of the edges)
    await page.waitForFunction(() => new Promise((res) => {
        const el = document.querySelector(".qd-nread"), at = () => { const r = el.getBoundingClientRect(); return Math.round(r.left) + "," + Math.round(r.top) + "," + Math.round(scrollY); };
        const a = at();
        setTimeout(() => res(a === at()), 250);
    }), null, { timeout: 5000 }).catch(() => {});
    const b0 = await inView();
    // toward the middle of the screen, so the edges never stop it
    const mdx = b0.x + b0.width / 2 > vp.width / 2 ? -40 : 40, mdy = b0.y + b0.height / 2 > vp.height / 2 ? -50 : 50;
    await drag(".qd-nread__grip", mdx, mdy);
    const b1 = await inView();
    expect(Math.abs(b1.x - (b0.x + mdx)) + Math.abs(b1.y - (b0.y + mdy))).toBeLessThan(6);
    await expect(card).toHaveClass(/is-free/);
    // a drag far past the edge stops at the edge
    await drag(".qd-nread__grip", -3000, 3000);
    await inView();
    // the corner makes it smaller, and a bigger drag than the screen stops at the screen
    const b2 = await card.boundingBox();
    await drag(".qd-nread__rs", -30, -30);
    const b3 = await inView();
    expect(b3.width).toBeLessThan(b2.width - 10);
    await drag(".qd-nread__rs", 4000, 4000);
    const b4 = await inView();
    // the corner's size is kept for the next card on this device
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("qd-nread-size") || "null"));
    expect(saved && Math.abs(saved.w - b4.width) <= 2).toBeTruthy();
    // arrow keys move it, Home puts it back beside the note
    await card.locator(".qd-nread__grip").focus();
    const k0 = await card.boundingBox();
    await page.keyboard.press("ArrowUp");
    const k1 = await card.boundingBox();
    expect(k1.y).toBeLessThanOrEqual(k0.y);
    await page.keyboard.press("Home");
    await expect(card).not.toHaveClass(/is-free/);
    await inView();
    // a window that turns or shrinks keeps a moved card on the screen
    await drag(".qd-nread__grip", 30, 20);
    await page.setViewportSize({ width: Math.max(360, vp.width - 200), height: Math.max(560, vp.height - 200) });
    await page.waitForTimeout(250);
    const s2 = page.viewportSize(), b5 = await card.boundingBox();
    expect(b5.x + b5.width).toBeLessThanOrEqual(s2.width + 1);
    expect(b5.y + b5.height).toBeLessThanOrEqual(s2.height + 1);
    await shots(page, testInfo, "reader-card-moved");
    await page.setViewportSize(vp);
    expect(errors).toEqual([]);
});
