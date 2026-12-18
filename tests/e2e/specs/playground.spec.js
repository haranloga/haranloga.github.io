const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// A ```playground block in an unlocked page becomes an interactive figure (src/playground.js)
test("playground: controls redraw the views, and the figure gets no copy button", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    const pg = page.locator("[data-locked-content] figure.pg");
    await expect(pg).toHaveCount(1);
    await expect(page.locator("[data-locked-content] code.language-playground")).toHaveCount(0);
    await expect(pg.locator(".pg__err")).toBeHidden();
    await pg.scrollIntoViewIfNeeded();
    await shots(page, testInfo, "playground");

    // Text with a computed value: 0.9 × 1 + 0.1 × 50 = 5.9 ms
    await expect(pg.locator(".pg__txt")).toContainText("5.9 ms");
    // A choice switches a value: 0.9 × 10 + 0.1 × 50 = 14 ms
    await pg.getByRole("button", { name: "disk" }).click();
    await expect(pg.getByRole("button", { name: "disk" })).toHaveAttribute("aria-pressed", "true");
    await expect(pg.locator(".pg__txt")).toContainText("14 ms");
    // A slider: 50% hits on disk = 0.5 × 10 + 0.5 × 50 = 30 ms, and the bars follow
    await pg.locator('input[type="range"]').fill("0.5");
    await expect(pg.locator(".pg__txt")).toContainText("30 ms");
    await expect(pg.locator(".pg__bars")).toContainText("50.0%");
    // The mask view: cells above the diagonal are blocked
    await expect(pg.locator(".pg__tbl td.pg-m")).toHaveCount(3);
    // Steps: clicking one presses it; Reset puts every control back
    await pg.getByRole("button", { name: "3. Average" }).click();
    await expect(pg.getByRole("button", { name: "3. Average" })).toHaveAttribute("aria-pressed", "true");
    await pg.getByRole("button", { name: "Reset" }).click();
    await expect(pg.locator(".pg__txt")).toContainText("5.9 ms");
    await expect(pg.getByRole("button", { name: "memory" })).toHaveAttribute("aria-pressed", "true");
    // The plot draws its point
    await expect(pg.locator("svg.pg__plot .pg-pt")).toHaveCount(1);
    await expect(pg.locator("svg.pg__plot")).toHaveAttribute("aria-label", /now at \[0\.9, 0\.1\]/);

    // No copy button inside the figure, and the page still fits
    await expect(pg.locator(".code-copy-btn")).toHaveCount(0);
    await expectFits(page);
    expect(errors).toEqual([]);
});

test("playground: the expression language is safe and exact", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    await expect(page.locator("figure.pg")).toHaveCount(1);
    const r = await page.evaluate(() => {
        const ev = window.__playground.evaluate, show = window.__playground.show;
        const err = (s) => { try { ev(s); return "no error"; } catch (e) { return e.message; } };
        return {
            sm: show(ev("softmax([0, 4, 1])"), 3),
            mm: show(ev("matmul([[1,2],[3,4]], [[1],[1]])")),
            mask: show(ev("softmax(mask([1, 2, 3], [1, 1, 0]))"), 3),
            prec: ev("2 + 3 * 4 ^ 2"),
            tern: ev("1 < 2 ? 'yes' : 'no'"),
            proto: err("constructor"),
            call: err("constructor()"),
            big: err("zeros(64, 64) + zeros(64, 64) + range(9999)"),
            idx: err("[1, 2][5]"),
        };
    });
    expect(r.sm).toBe("[0.017, 0.936, 0.047]");
    expect(r.mm).toBe("[[3], [7]]");
    expect(r.mask).toBe("[0.269, 0.731, 0]");
    expect(r.prec).toBe(50);
    expect(r.tern).toBe("yes");
    expect(r.proto).toContain("unknown name");
    expect(r.call).toContain("unknown function");
    expect(r.big).not.toBe("no error");
    expect(r.idx).toContain("outside");
    expect(errors).toEqual([]);
});

// The step player is content, not decoration: Play steps one at a time even with reduced motion on
test("playground: Play steps through, also with reduced motion; Back and Next move one step", async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await unlock(page, "/locked/test-notebook/");
    const pg = page.locator("figure.pg");
    await pg.scrollIntoViewIfNeeded();
    const step = pg.locator(".pg__stepno");
    await expect(step).toHaveText("Step 1 of 3");
    await pg.getByRole("button", { name: "Next ▶" }).click();
    await expect(step).toHaveText("Step 2 of 3");
    await pg.getByRole("button", { name: "◀ Back" }).click();
    await expect(step).toHaveText("Step 1 of 3");
    await pg.getByRole("button", { name: /Play/ }).click();
    await expect(pg.getByRole("button", { name: /Pause/ })).toBeVisible();
    await page.waitForTimeout(300);
    await expect(step).toHaveText("Step 1 of 3"); // not jumped to the end
    await expect(step).toHaveText("Step 2 of 3", { timeout: 4000 });
    await expect(step).toHaveText("Step 3 of 3", { timeout: 4000 });
    await expect(pg.getByRole("button", { name: /Replay/ })).toBeVisible();
    expect(errors).toEqual([]);
});

// A book with "math: true" gets typeset maths (KaTeX at lock time) and its stylesheet after unlocking
test("maths: $...$ and $$...$$ are typeset in a math book, and \\$ stays a dollar", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/03-chapter-3/");
    const body = page.locator("[data-locked-content]");
    await expect(body.locator(".katex-display")).toHaveCount(1);
    await expect(body.locator(".katex")).toHaveCount(4); // three inline, one display
    await expect(body).toContainText("costs $0 on a LAN");
    await expect(page.locator('link[href="/katex.css"]')).toHaveCount(1);
    expect(errors).toEqual([]);
});
