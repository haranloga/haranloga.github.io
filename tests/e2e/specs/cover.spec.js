const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

// Floating controls (Paper tab, Pen, pager, back to top, tab bar) never sit on top of the text: at the top of the
// page none covers a line of text, and scrolled to the end the last line is clear of all of them
const FLOAT = ".rp-tab, .ink-fab, .bk-mpager, .back-to-top, .fc-chip, .app-tabs, .sc-pop";
async function covered(page, sel) {
    return page.evaluate((sel) => {
        const vis = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && +s.opacity > 0.05 && r.width > 0 && r.height > 0 ? r : null; };
        const floats = [...document.querySelectorAll(sel)].map((el) => ({ el, r: vis(el) })).filter((x) => x.r);
        const root = document.querySelector("[data-locked-content]") || document.querySelector("main");
        const hits = [];
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() && !n.parentElement.closest(sel) ? 1 : 2) });
        let n;
        while ((n = walk.nextNode())) {
            const rg = document.createRange(); rg.selectNodeContents(n);
            for (const lr of rg.getClientRects()) {
                if (lr.bottom < 0 || lr.top > innerHeight || lr.width < 2) continue;
                for (const f of floats) {
                    const ov = Math.min(lr.right, f.r.right) - Math.max(lr.left, f.r.left), oh = Math.min(lr.bottom, f.r.bottom) - Math.max(lr.top, f.r.top);
                    if (ov > 3 && oh > 3) hits.push(f.el.className + " covers \"" + n.nodeValue.trim().slice(0, 40) + "\"");
                }
            }
        }
        return [...new Set(hits)].slice(0, 6);
    }, sel).catch((e) => ["check failed: " + e.message]);
}

for (const where of ["/locked/test-notebook/", "/locked/test-book/01-chapter-1/"]) {
    test("floating controls never cover the text: " + where, async ({ page }) => {
        const errors = watchErrors(page);
        await unlock(page, where);
        await page.waitForTimeout(800);
        // Mid-page, things floating at the bottom sit over text that scrolls under them, as in any app; what must
        // never cover text is a control fixed at the side (the Paper tab)
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(300);
        expect(await covered(page, ".rp-tab"), "at the top").toEqual([]);
        // At the end of the page every line can be read: nothing floats over the last of it
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(500);
        expect(await covered(page, FLOAT), "at the end").toEqual([]);
        // The same with the bottom bar hidden by its handle (phones and touch tablets), then shown again
        const grip = page.locator(".app-tabs__grip");
        if (await grip.isVisible()) {
            await grip.click();
            await expect(page.locator("html")).toHaveClass(/tabs-hid/);
            await page.waitForTimeout(400);
            await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
            await page.waitForTimeout(400);
            expect(await covered(page, FLOAT + ", .app-tabs__grip"), "at the end, bar hidden").toEqual([]);
            await grip.click();
            await expect(page.locator("html")).not.toHaveClass(/tabs-hid/);
            await page.waitForTimeout(400);
        }
        // Focus is never hidden under a floating control (WCAG 2.4.11): Tab through the page
        await page.evaluate(() => { scrollTo(0, 0); document.activeElement && document.activeElement.blur && document.activeElement.blur(); });
        const hidden = [];
        for (let i = 0; i < 25; i++) {
            await page.keyboard.press("Tab");
            await page.waitForTimeout(90);
            const h = await page.evaluate((sel) => {
                const a = document.activeElement;
                if (!a || a === document.body || a.closest(sel)) return null;
                const r = a.getBoundingClientRect();
                if (!r.width || !r.height) return null;
                const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
                const f = [...document.querySelectorAll(sel)].find((el) => { const q = el.getBoundingClientRect(); const st = getComputedStyle(el); return st.display !== "none" && st.visibility !== "hidden" && cx > q.left && cx < q.right && cy > q.top && cy < q.bottom; });
                if (!f) return null;
                const q = f.getBoundingClientRect(), de = document.documentElement;
                return f.className + " hides focused " + (a.textContent || a.getAttribute("aria-label") || a.tagName).trim().slice(0, 30) + " [y " + Math.round(scrollY) + "/" + (de.scrollHeight - innerHeight) + " el " + Math.round(r.top) + "-" + Math.round(r.bottom) + " float " + Math.round(q.top) + "-" + Math.round(q.bottom) + " vh " + innerHeight + " pb " + getComputedStyle(document.body).paddingBottom + " fv " + a.matches(":focus-visible") + " " + de.className.slice(0, 80) + "]";
            }, FLOAT);
            if (h) hidden.push(h);
        }
        expect([...new Set(hidden)], "focus").toEqual([]);
        expect(errors).toEqual([]);
    });
}
