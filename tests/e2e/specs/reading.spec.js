// Reading mode (study.js, Reading mode): the header's book button (or F9) turns a chapter, a notebook or an answer into
// one calm column. The chapter list and side tools step aside, the bar shows the time left, and reading down hides the
// header while reading up brings it back. Space and a tap low on the page turn a screen. The Aa settings change the
// theme, font, size, spacing and width and close with Esc. The focus line dims all but the current paragraph. The mode
// carries to the next page. A diagram can be pinned beside the text (landscape) or under it (portrait), zoomed, kept
// on reload and unpinned. Leaving puts the page back exactly as it was.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots, isTouch } = require("./helpers");

const CHAPTER = "/locked/test-book/01-chapter-1/";
const ANSWER = "/locked/questions/#q=0e2e000001";
const html = (page, fn, arg) => page.evaluate(fn, arg);
// waits for a smooth page turn to finish, then goes to the top with the bar back
const settleTop = async (page) => {
    let y = -1;
    await expect.poll(async () => { const n = await html(page, () => scrollY); const same = n === y; y = n; return same; }, { intervals: [150] }).toBe(true);
    // again until it holds: the book's own resume-where-you-left-off scroll can land late
    await expect.poll(() => html(page, () => { window.scrollTo({ top: 0, behavior: "instant" }); return scrollY; })).toBe(0);
    await expect.poll(() => html(page, () => document.documentElement.classList.contains("rd-calm"))).toBe(false);
};
const cls = (page) => html(page, () => document.documentElement.className);

test("reading mode: a calm column that still does everything", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, CHAPTER);
    await page.waitForFunction(() => window.__reading && window.__reading.available);
    const theme0 = await html(page, () => document.documentElement.dataset.theme);

    // On from the header button: the chapter list goes, the bar comes with the time left
    const btn = page.locator(".rd-btn");
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(await cls(page)).toMatch(/\brd-on\b/);
    await expect(page.locator(".bk-side")).toBeHidden();
    await expect(page.locator(".rd-bar [data-rd-left]")).toHaveText(/left|end/);
    await expectFits(page);
    await shots(page, testInfo, "reading-chapter");

    // Reading down hides the header and bar; reading up brings them back
    const max = await html(page, () => document.documentElement.scrollHeight - innerHeight);
    if (max > 500) {
        await html(page, () => window.scrollTo({ top: 260, behavior: "instant" }));
        await page.waitForTimeout(200);
        await html(page, () => window.scrollTo({ top: 420, behavior: "instant" }));
        await expect.poll(() => cls(page)).toMatch(/\brd-calm\b/);
        await html(page, () => window.scrollTo({ top: 300, behavior: "instant" }));
        await page.waitForTimeout(100);
        await html(page, () => window.scrollTo({ top: 200, behavior: "instant" }));
        await expect.poll(() => cls(page)).not.toMatch(/\brd-calm\b/);
    }

    // Space turns a screen (also right after the button was clicked: the click lets go of it)
    await settleTop(page);
    await page.keyboard.press("Space");
    if (max > 50) await expect.poll(() => html(page, () => scrollY)).toBeGreaterThan(40);
    expect(await cls(page), "Space did not press the button and leave").toMatch(/\brd-on\b/);

    // A tap low on the page turns too (touch only)
    if (isTouch(testInfo) && max > 50) {
        await settleTop(page);
        const vp = page.viewportSize();
        await page.touchscreen.tap(Math.round(vp.width * 0.08), Math.round(vp.height * 0.8));
        await expect.poll(() => html(page, () => scrollY)).toBeGreaterThan(40);
    }

    // Settings: sepia, wide, a size up; the site's own theme switch steps aside; Esc closes and stays in reading mode
    await settleTop(page);
    await page.locator('.rd-bar [data-rd="aa"]').click();
    const pop = page.locator(".rd-pop");
    await expect(pop).toBeVisible();
    await pop.locator('[data-set="theme"][data-v="sepia"]').click();
    await pop.locator('[data-set="w"][data-v="w"]').click();
    const fs0 = await html(page, () => parseFloat(getComputedStyle(document.querySelector(".rd-col")).fontSize));
    await pop.locator('[data-step="1"]').click();
    await expect.poll(() => html(page, () => parseFloat(getComputedStyle(document.querySelector(".rd-col")).fontSize))).toBeGreaterThan(fs0);
    await expect.poll(() => html(page, () => document.documentElement.dataset.rdTheme)).toBe("sepia");
    expect(await html(page, () => getComputedStyle(document.body).backgroundColor)).toBe("rgb(246, 238, 221)");
    await expect(page.locator("theme-toggle")).toBeHidden();
    await expectFits(page);
    await page.keyboard.press("Escape");
    await expect(pop).toBeHidden();
    expect(await cls(page)).toMatch(/\brd-on\b/);

    // Focus line: one paragraph lit, the rest dimmed
    await page.locator('.rd-bar [data-rd="focus"]').click();
    await expect(page.locator(".rd-cur")).toHaveCount(1);
    await expect.poll(() => html(page, () => +getComputedStyle(document.querySelector(".rd-blk:not(.rd-cur)")).opacity)).toBeLessThan(0.5);
    // the page changing underneath (the pen, highlights, a resize) keeps the same paragraph lit, with no fade re-run
    const steady = await html(page, async () => {
        const cur = document.querySelector(".rd-cur");
        let flips = 0;
        const mo = new MutationObserver((ms) => ms.forEach((m) => { if (m.target.classList && (m.oldValue || "").includes("rd-blk") !== m.target.classList.contains("rd-blk")) flips++; }));
        mo.observe(document.querySelector(".rd-col"), { attributes: true, attributeFilter: ["class"], attributeOldValue: true, subtree: true });
        for (let i = 0; i < 3; i++) {
            const x = document.createElement("span"); x.className = "rd-test-x"; document.querySelector(".rd-col").appendChild(x);
            window.dispatchEvent(new Event("resize"));
            await new Promise((ok) => setTimeout(ok, 400));
            x.remove();
        }
        await new Promise((ok) => setTimeout(ok, 400));
        mo.disconnect();
        return { same: document.querySelector(".rd-cur") === cur, n: document.querySelectorAll(".rd-cur").length, flips };
    });
    expect(steady).toEqual({ same: true, n: 1, flips: 0 });
    await page.locator('.rd-bar [data-rd="focus"]').click();
    await expect(page.locator(".rd-cur")).toHaveCount(0);

    // The next chapter opens in reading mode, with the same settings
    await page.goto("/locked/test-book/02-chapter-2/");
    await page.waitForFunction(() => window.__reading && window.__reading.on);
    expect(await html(page, () => document.documentElement.dataset.rdTheme)).toBe("sepia");

    // F9 leaves, and nothing of reading mode is left on the page
    await page.keyboard.press("F9");
    await expect.poll(() => html(page, () => window.__reading.on)).toBe(false);
    // the cross-fade ends, then nothing is left
    await expect.poll(() => cls(page)).not.toMatch(/\brd-/);
    const left = await html(page, () => ({
        cls: document.documentElement.className, th: document.documentElement.dataset.theme,
        attrs: ["data-rd-theme", "data-rd-font"].filter((a) => document.documentElement.hasAttribute(a)),
        vars: /--rd-/.test(document.documentElement.getAttribute("style") || ""),
        marks: document.querySelectorAll(".rd-blk, .rd-cur, .rd-pinb, .rd-col, #rd-tc").length,
    }));
    expect(left.cls).not.toMatch(/\brd-/);
    expect(left.th).toBe(theme0);
    expect(left.attrs).toEqual([]);
    expect(left.vars).toBe(false);
    expect(left.marks).toBe(0);
    await expect(page.locator(".rd-bar")).toBeHidden();
    await expectFits(page);

    // A notebook can be read too
    await page.goto("/locked/test-notebook/");
    await page.waitForFunction(() => window.__reading && window.__reading.available);
    await page.keyboard.press("F9");
    await expect.poll(() => html(page, () => window.__reading.on)).toBe(true);
    await expectFits(page);
    await page.keyboard.press("F9");
    expect(errors).toEqual([]);
});

test("reading mode: pin a diagram beside or under the text", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, ANSWER);
    await page.waitForFunction(() => window.__reading && window.__reading.available);
    await html(page, () => window.__reading.toggle(true));
    await expect(page.locator("article.qa.rd-col")).toBeVisible();
    await html(page, () => document.querySelectorAll(".qa-sec").forEach((d) => (d.open = true)));

    const pinb = page.locator(".rd-pinb");
    await expect(pinb).toHaveCount(1);
    await pinb.scrollIntoViewIfNeeded();
    await pinb.click();
    const vp = page.viewportSize();
    const side = vp.width >= 1000 && vp.width > vp.height;
    await expect.poll(() => cls(page)).toMatch(side ? /\brd-pin-side\b/ : /\brd-pin-low\b/);
    await expect(page.locator(".rd-pin__stage svg")).toBeVisible();
    await expect(pinb).toHaveAttribute("aria-pressed", "true");
    const box = await page.locator(".rd-pin").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
    await expectFits(page);

    // It stays while the text scrolls, and zooms
    await html(page, () => window.scrollBy(0, 400));
    await expect(page.locator(".rd-pin")).toBeVisible();
    await page.locator('.rd-pin [data-pz="1"]').click();
    await expect(page.locator(".rd-pin__stage")).toHaveClass(/is-zoomed/);
    await page.locator('.rd-pin [data-pz="0"]').click();
    await shots(page, testInfo, "reading-pinned");

    // Kept on reload (this tab only), then unpinned with ×
    await page.reload();
    await expect(page.locator("article.qa")).toBeVisible();
    await html(page, () => document.querySelectorAll(".qa-sec").forEach((d) => (d.open = true)));
    await expect.poll(() => cls(page)).toMatch(/\brd-pinned\b/);
    await page.locator('.rd-pin [data-pa="x"]').click();
    await expect.poll(() => cls(page)).not.toMatch(/\brd-pin/);
    await expectFits(page);
    await html(page, () => window.__reading.toggle(false));
    expect(errors).toEqual([]);
});

// Pen marks drawn in reading mode (bigger text, a wider column) stay right in normal mode: an underline stays under its
// word at the word's new size, and a tick drawn in the margin stays in the margin instead of landing on the text
test("reading mode: pen marks keep to their words and the margin", async ({ page }, testInfo) => {
    const vp = page.viewportSize();
    test.skip(vp.width < 1000, "a margin beside the text needs a wide screen");
    const errors = watchErrors(page);
    await unlock(page, CHAPTER);
    await page.waitForFunction(() => window.__reading && window.__reading.available);
    await html(page, () => { window.__reading.toggle(true); window.__reading.set({ size: 24, w: "w" }); });
    await page.waitForTimeout(1000);
    // the word "rate", and the paragraph after it, in screen pixels
    const where = () => html(page, () => {
        const all = [...document.querySelectorAll(".bk-main p")], k = all.findIndex((x) => /\brate\b/.test(x.textContent));
        const tw = document.createTreeWalker(all[k], NodeFilter.SHOW_TEXT);
        let tn; while ((tn = tw.nextNode()) && !/\brate\b/.test(tn.textContent));
        const i = tn.textContent.search(/\brate\b/), r = document.createRange(); r.setStart(tn, i); r.setEnd(tn, i + 4);
        const q = r.getBoundingClientRect(), p2 = all[k + 1].getBoundingClientRect();
        return { x: q.left, w: q.width, b: q.bottom, p2: { l: p2.left, r: p2.right, t: p2.top, b: p2.bottom } };
    });
    await html(page, async () => { [...document.querySelectorAll(".bk-main p")].find((x) => /\brate\b/.test(x.textContent)).scrollIntoView({ block: "center" }); await new Promise((r) => setTimeout(r, 400)); });
    await page.locator(".ink-fab").click();
    const W = await where();
    await html(page, async (W) => {
        const ev = (type, x, y, buttons) => new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "pen", isPrimary: true, clientX: x, clientY: y, pressure: buttons ? 0.6 : 0, buttons, button: type === "pointermove" ? -1 : 0 });
        const at = (x, y) => document.elementFromPoint(x, y) || document.body;
        const line = async (x0, y0, x1, y1) => { at(x0, y0).dispatchEvent(ev("pointerdown", x0, y0, 1)); for (let i = 1; i <= 16; i++) { const x = x0 + (x1 - x0) * i / 16, y = y0 + (y1 - y0) * i / 16; at(x, y).dispatchEvent(ev("pointermove", x, y, 1)); await new Promise((r) => setTimeout(r, 16)); } at(x1, y1).dispatchEvent(ev("pointerup", x1, y1, 0)); await new Promise((r) => setTimeout(r, 120)); };
        await line(W.x, W.b + 3, W.x + W.w, W.b + 3);
        const mx = W.p2.r + 18, my = (W.p2.t + W.p2.b) / 2;
        await line(mx, my - 8, mx + 5, my); await line(mx + 5, my, mx + 14, my - 16);
    }, W);
    await page.waitForTimeout(2500); // saved, with each mark's place
    await html(page, () => { const t = [...document.querySelectorAll('[data-i="toggle"]')].find((x) => x.offsetParent); if (t) t.click(); });

    // Normal mode: smaller text, another column
    await html(page, () => window.__reading.toggle(false));
    await expect.poll(() => cls(page)).not.toMatch(/\brd-/);
    await html(page, async () => { [...document.querySelectorAll(".bk-main p")].find((x) => /\brate\b/.test(x.textContent)).scrollIntoView({ block: "center" }); await new Promise((r) => setTimeout(r, 900)); });
    const N = await where();
    // ink pixels (any colour drawn) in a box of the page's ink canvas, in screen pixels
    const inkIn = (box) => html(page, (box) => {
        const cv = document.querySelector(".ink-cv--page"), r = cv.getBoundingClientRect(), sx = cv.width / r.width, sy = cv.height / r.height;
        const x0 = Math.max(0, Math.round((box.l - r.left) * sx)), y0 = Math.max(0, Math.round((box.t - r.top) * sy));
        const w = Math.max(1, Math.round((box.r - box.l) * sx)), h = Math.max(1, Math.round((box.b - box.t) * sy));
        const d = cv.getContext("2d").getImageData(x0, y0, w, h).data;
        let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
        return n;
    }, box);
    // the underline sits under "rate" at its new size, not under its neighbours
    expect(await inkIn({ l: N.x + 2, r: N.x + N.w - 2, t: N.b - 2, b: N.b + 12 }), "underline under its word").toBeGreaterThan(5);
    expect(await inkIn({ l: N.x + N.w + 14, r: N.x + N.w + 60, t: N.b - 2, b: N.b + 12 }), "underline no longer than its word").toBe(0);
    // the tick: beside the paragraph, never over its text
    expect(await inkIn({ l: N.p2.l, r: N.p2.r - 1, t: N.p2.t, b: N.p2.b }), "nothing over the second paragraph's text").toBe(0);
    expect(await inkIn({ l: N.p2.r, r: N.p2.r + 60, t: N.p2.t - 20, b: N.p2.b + 20 }), "the tick is in the margin").toBeGreaterThan(5);
    await shots(page, testInfo, "reading-pen-normal");
    expect(errors).toEqual([]);
});

// Focus line where the eyes rest: the lit paragraph is at the reading line (the middle by default, Upper or Lower in
// the settings), it does not jump when the header slides in or out, and a tap or click on a paragraph lights that one
// until the page has scrolled on
test("reading mode: the focus line follows the eyes and a tap", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, ANSWER);
    await page.waitForFunction(() => window.__reading && window.__reading.available);
    await html(page, () => { document.querySelectorAll(".qa-sec").forEach((d) => (d.open = true)); window.__reading.toggle(true); window.__reading.set({ focus: true, fpos: "m" }); });
    await page.waitForTimeout(800);
    const vp = page.viewportSize();
    const lit = () => html(page, () => { const c = document.querySelectorAll(".rd-cur"); const r = c[0] && c[0].getBoundingClientRect(); return { n: c.length, top: r ? r.top : null, bot: r ? r.bottom : null, txt: c[0] ? c[0].textContent.slice(0, 30) : "" }; });
    // in the middle of the answer the lit paragraph holds the middle of the screen
    const goMid = async (fr) => {
        await html(page, (fr) => { const max = document.documentElement.scrollHeight - innerHeight; window.scrollTo({ top: Math.round(max * fr), behavior: "instant" }); }, fr);
        await page.waitForTimeout(500);
    };
    // the line's place, in the gaps allowed: the lit block reaches it (or is the nearest one, in a gap between blocks)
    const near = async (fr) => {
        const L = await lit(), y = vp.height * fr;
        expect(L.n).toBe(1);
        const gap = L.top > y ? L.top - y : L.bot < y ? y - L.bot : 0;
        expect(gap, `lit block ${Math.round(L.top)}..${Math.round(L.bot)} reaches the line at ${Math.round(y)}`).toBeLessThan(60);
    };
    await goMid(0.5);
    await near(0.45);
    await html(page, () => window.__reading.set({ fpos: "l" }));
    await page.waitForTimeout(400);
    await near(0.6);
    await html(page, () => window.__reading.set({ fpos: "m" }));
    await page.waitForTimeout(400);

    // the header sliding in and out leaves the light where it is
    const before = (await lit()).txt;
    for (let i = 0; i < 3; i++) {
        await html(page, (c) => document.documentElement.classList.toggle("rd-calm", c), i % 2 === 0);
        await page.waitForTimeout(200);
    }
    expect((await lit()).txt).toBe(before);

    // a tap (click with a mouse) on another paragraph lights it, and it stays lit through a small scroll
    const other = await html(page, () => {
        const cur = document.querySelector(".rd-cur");
        const cand = [...document.querySelectorAll(".rd-col .rd-blk")].filter((b) => b !== cur && b.matches("p") && b.textContent.length > 20).map((b) => ({ b, r: b.getBoundingClientRect() })).filter(({ r }) => r.top > 80 && r.bottom < innerHeight - 140);
        if (!cand.length) return null;
        const { b, r } = cand[cand.length - 1];
        // a spot of plain text in it (no glossary word, highlight or link)
        const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
        for (let t = tw.nextNode(); t; t = tw.nextNode()) { if (t.parentElement !== b || t.data.trim().length < 6) continue; const g = document.createRange(); g.setStart(t, 1); g.setEnd(t, 3); const q = g.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, txt: b.textContent.slice(0, 30) }; }
        return { x: r.left + 8, y: r.top + 6, txt: b.textContent.slice(0, 30) };
    });
    if (other) {
        if (testInfo.project.use.hasTouch) await page.touchscreen.tap(other.x, other.y); else await page.mouse.click(other.x, other.y);
        await expect.poll(async () => (await lit()).txt).toBe(other.txt);
        expect(await cls(page), "a tap on a paragraph does not turn or leave").toMatch(/\brd-on\b/);
        await html(page, () => window.scrollBy({ top: 40, behavior: "instant" }));
        await page.waitForTimeout(400);
        expect((await lit()).txt, "kept through a small scroll").toBe(other.txt);
        // scrolled on: the light follows the reading line again
        await html(page, () => window.scrollBy({ top: Math.round(innerHeight * 0.5), behavior: "instant" }));
        await page.waitForTimeout(500);
        await near(0.45);
    }
    await shots(page, testInfo, "reading-focus-middle");
    expect(errors).toEqual([]);
});

// Light "An area": every block that reaches into the band around the reading line (40% of the screen) is lit, and only
// those. A tap on a code block or on inline code lights that block too, and does not turn the page
test("reading mode: a lit area, and a tap on code lights it", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    await page.waitForFunction(() => window.__reading && window.__reading.available);
    await html(page, () => { window.__reading.toggle(true); window.__reading.set({ focus: true, flit: "area", fpos: "m" }); });
    await page.waitForTimeout(700);
    await html(page, () => window.scrollTo({ top: Math.round((document.documentElement.scrollHeight - innerHeight) * 0.4), behavior: "instant" }));
    await page.waitForTimeout(600);
    const state = () => html(page, () => {
        const y = window.__reading.line(), a = innerHeight * 0.45 / 2;
        const all = [...document.querySelectorAll(".rd-blk")].map((b) => { const r = b.getBoundingClientRect(); return { lit: b.classList.contains("rd-cur"), top: r.top, bot: r.bottom }; });
        return { y, a, all };
    });
    let st = await state();
    const lit = st.all.filter((b) => b.lit);
    expect(lit.length, "more than one block in the area").toBeGreaterThan(1);
    // every lit block reaches into the band (with the hold allowance), and every block well inside it is lit
    for (const b of lit) { expect(b.bot).toBeGreaterThan(st.y - st.a - 20); expect(b.top).toBeLessThan(st.y + st.a + 20); }
    for (const b of st.all) if (b.top > st.y - st.a + 20 && b.bot < st.y + st.a - 20) expect(b.lit).toBe(true);
    // one paragraph again: exactly one lit
    await html(page, () => window.__reading.set({ flit: "one" }));
    await page.waitForTimeout(300);
    expect((await state()).all.filter((b) => b.lit).length).toBe(1);
    await html(page, () => window.__reading.set({ flit: "area" }));
    await page.waitForTimeout(300);
    // a larger area lights at least as many blocks, a smaller one no more
    const count = async (v) => { await html(page, (v) => window.__reading.set({ farea: v }), v); await page.waitForTimeout(300); return (await state()).all.filter((b) => b.lit).length; };
    const sm = await count("s"), md = await count("m"), lg = await count("l");
    expect(sm).toBeLessThanOrEqual(md);
    expect(md).toBeLessThanOrEqual(lg);
    expect(lg).toBeGreaterThan(sm);
    await count("m");
    await shots(page, testInfo, "reading-focus-area");
    // a tap on a code block, then on inline code, lights that block (one-paragraph light, so it is the lit one)
    await html(page, () => window.__reading.set({ flit: "one" }));
    for (const sel of [".rd-col pre", ".rd-col :not(pre) > code"]) {
        const at = await html(page, (sel) => {
            const n = [...document.querySelectorAll(sel)].find((x) => x.getBoundingClientRect().height > 0 && (!x.checkVisibility || x.checkVisibility({ visibilityProperty: true })) && !x.closest("details:not([open]), .rd-cur"));
            if (!n) return null;
            n.scrollIntoView({ block: "center", behavior: "instant" });
            const r = n.getClientRects()[0];
            return { x: r.left + Math.min(20, r.width / 2), y: r.top + Math.min(12, r.height / 2) };
        }, sel);
        if (!at) continue;
        await page.waitForTimeout(500);
        const want = await html(page, (p) => { const b = document.elementFromPoint(p.x, p.y); const k = b && b.closest(".rd-blk"); return k ? k.textContent.slice(0, 30) : null; }, at);
        expect(want, sel + " sits in a block").toBeTruthy();
        const y0 = await html(page, () => scrollY);
        if (testInfo.project.use.hasTouch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y);
        await expect.poll(() => html(page, () => { const c = document.querySelector(".rd-cur"); return c ? c.textContent.slice(0, 30) : null; })).toBe(want);
        await page.waitForTimeout(300);
        expect(Math.abs((await html(page, () => scrollY)) - y0), "a tap that lights does not turn").toBeLessThan(4);
    }
    expect(errors).toEqual([]);
});
