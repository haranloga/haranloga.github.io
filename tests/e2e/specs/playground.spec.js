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

// New figure pieces: $maths$ in text (typeset in the browser), guide lines, a flow strip, word tones, a control that
// only shows when it applies, and tables that fit their box instead of spilling out of it
test("playground: maths in text, guides, flow, tones, a conditional control, and tables that fit", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    const pg = page.locator("[data-locked-content] figure.pg");
    await pg.scrollIntoViewIfNeeded();
    await expect(pg.locator(".pg__hint .katex")).toHaveCount(2); // t = ... and h, as formulas
    await expect(page.locator('link[href="/katex.css"]')).toHaveCount(1);
    await expect(pg.locator(".pg-guide")).toHaveCount(1);
    await expect(pg.locator(".pg__flow-i")).toHaveCount(3);
    await expect(pg.locator(".pg__flow-i").nth(1)).toContainText("memory");
    await expect(pg.locator(".pg__tbl td.pg-t-on")).toHaveCount(1);
    const kind = pg.getByRole("group", { name: "Disk kind" });
    await expect(kind).toBeHidden(); // only for the disk
    await pg.getByRole("button", { name: "disk" }).click();
    await expect(kind).toBeVisible();
    await expect(pg.locator(".pg__flow-i").nth(1)).toContainText("disk");
    await pg.getByRole("button", { name: "Reset" }).click();
    await expect(kind).toBeHidden();
    // nothing in the figure is wider than the figure
    const over = await pg.evaluate((f) => [...f.querySelectorAll(".pg__v")].filter((v) => !v.hidden && v.scrollWidth > v.clientWidth + 1).length);
    expect(over).toBe(0);
    expect(errors).toEqual([]);
});

// AI notes and answers: $...$, \(...\), $$...$$ and \[...\] become formulas; prices, \$ and code stay as written;
// a selection over a formula gives its LaTeX, not the letters it is drawn with
test("maths in AI notes: typeset, prices and code untouched, selections give LaTeX", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    const host = await page.evaluateHandle(() => {
        const h = document.createElement("div");
        h.id = "md-test";
        document.querySelector("[data-locked-content]").append(h);
        window.__mdRender(h, "It costs $5 and $10, or \\$3. The score is $q \\cdot k$ and \\(W_Q W_K^\\top\\).\n\n$$\nz_i = \\sum_j A_{ij} v_j\n$$\n\nIn code: `echo $HOME $x$`\n\nBad: $\\frac{$ stays.");
        return h;
    });
    const box = page.locator("#md-test");
    await expect(box.locator(".md-math--ok")).toHaveCount(3);
    await expect(box.locator(".md-math--d .katex-display")).toHaveCount(1);
    await expect(box).toContainText("It costs $5 and $10, or $3.");
    await expect(box.locator("code")).toHaveText("echo $HOME $x$");
    await expect(box.locator(".md-math--raw")).toHaveCount(1); // not valid LaTeX: kept as written
    const picked = await page.evaluate(() => {
        const m = document.querySelector("#md-test .md-math--ok .katex-html");
        const r = document.createRange();
        r.selectNodeContents(m); // part of a formula
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
        return window.__math.selText(sel);
    });
    expect(picked).toBe("$q \\cdot k$");
    await host.dispose();
    expect(errors).toEqual([]);
});
