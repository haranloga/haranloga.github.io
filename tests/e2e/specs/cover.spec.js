const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

// Floating controls (Paper tab, Pen, pager, back to top, tab bar) never sit on top of the text: at the top of the
// page none covers a line of text, and scrolled to the end the last line is clear of all of them
const FLOAT = ".rp-tab, .ink-fab, .bk-mpager, .back-to-top, .fc-chip, .app-tabs, .sc-pop";
async function covered(page) {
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
    }, FLOAT).catch((e) => ["check failed: " + e.message]);
}

for (const where of ["/locked/test-notebook/", "/locked/test-book/01-chapter-1/"]) {
    test("floating controls never cover the text: " + where, async ({ page }) => {
        const errors = watchErrors(page);
        await unlock(page, where);
        await page.waitForTimeout(800);
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(300);
        expect(await covered(page)).toEqual([]);
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(500);
        expect(await covered(page)).toEqual([]);
        expect(errors).toEqual([]);
    });
}
