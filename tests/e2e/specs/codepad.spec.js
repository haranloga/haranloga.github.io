const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits } = require("./helpers");

// The Code pad: the code editor from any locked page, one per page of notes. The </> button in the header opens it,
// Try it on a code block opens that code in a tab of its own (the same code twice shows that tab), Run on a language
// the browser can't run asks the AI for a dry run with the typed input, a selection inside a code block can be sent,
// and an AI answer added to notes shows at the end of the page. The AI is a stand-in (window.__aiStream).
const PAGE = "/locked/test-notebook/";

async function stubAi(page) {
    await page.evaluate(() => {
        window.__prompts = [];
        window.__aiStream = async (prompt, o) => { window.__prompts.push(prompt); const t = "**Compiles:** yes.\n\n```\n42\n```\n\nPrediction for the pad."; if (o && o.onPart) o.onPart(t, "Test model"); return { text: t, by: "Test model" }; };
    });
}
const padNow = (page) => page.evaluate(() => { const a = window.__codePad && window.__codePad.get(); return a && a.state ? { tabs: a.state.tabs.map((t) => ({ lang: t.lang, code: t.code, src: t.src || "" })), act: a.state.act, closed: a.closed } : null; });

test("Code pad: header button, Try it, the same code once, no question parts", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, PAGE);
    const hb = page.locator(".site-nav .cp-btn");
    await expect(hb).toBeVisible({ timeout: 15000 });
    // Try it on the Python block opens the pad with that code, and the notes around it as context
    const pre = page.locator(".prose pre", { hasText: "lru_cache" }).first();
    await pre.hover();
    const tryBtn = pre.locator(".code-try-btn");
    await expect(tryBtn).toHaveCount(1);
    await tryBtn.click({ force: true });
    await expect(page.locator(".ce--pad .cm-editor")).toBeVisible({ timeout: 20000 });
    await expect(page.locator("html")).toHaveClass(/ce-on/);
    let st = await padNow(page);
    expect(st.tabs.length).toBe(1);
    expect(st.tabs[0].lang).toBe("python");
    expect(st.tabs[0].code).toContain("@lru_cache(maxsize=128)");
    expect(st.tabs[0].src).toContain("Section: Eviction");
    // Pad mode: no Question view, no problem links, no Approach or Solution chips
    await expect(page.locator('.ce--pad .ce-views [data-view="problem"]')).toBeHidden();
    await expect(page.locator('.ce--pad .ce-chip[data-ct="approach"]')).toBeHidden();
    await expect(page.locator('.ce--pad .ce-chip[data-ct="answer"]')).toBeHidden();
    await expect(page.locator(".ce--pad .ce-ext a")).toHaveCount(0);
    // The same block again shows its tab instead of adding a second one
    await page.locator('.ce--pad [data-a="close"]').first().click(); // on phones the pad covers the header, so its own close
    await expect(page.locator("html")).not.toHaveClass(/ce-on/);
    await page.evaluate(() => { const p = [...document.querySelectorAll(".prose pre")].find((x) => x.textContent.includes("lru_cache")); p.querySelector(".code-try-btn").click(); });
    await expect(page.locator("html")).toHaveClass(/ce-on/);
    st = await padNow(page);
    expect(st.tabs.length).toBe(1);
    await expectFits(page, testInfo);
    // Opening the pad on this page did not turn on the problem editor's "open on the next page"
    expect(await page.evaluate(() => localStorage.getItem("ce-open"))).toBeNull();
    expect(errors).toEqual([]);
});

test("Code pad: Run on C asks the AI for a dry run with the typed input; answers go to the notes", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, PAGE);
    await expect(page.locator(".site-nav .cp-btn")).toBeVisible({ timeout: 15000 });
    await stubAi(page);
    await page.evaluate(() => window.__codePad.send('#include <stdio.h>\nint main(void) {\n    int n; scanf("%d", &n);\n    printf("%d\\n", n * 2);\n    return 0;\n}\n', null, "c"));
    await expect(page.locator(".ce--pad .cm-editor")).toBeVisible({ timeout: 20000 });
    expect((await padNow(page)).tabs[0].lang).toBe("c");
    await expect(page.locator(".ce--pad .ce-runb")).toHaveClass(/ce-runb--ai/);
    await expect(page.locator(".ce--pad .ce-testsb")).toBeHidden();
    // the input for the program, typed in the AI box, then Run
    await page.evaluate(() => { const a = document.querySelector(".ce--pad .ce-ask textarea"); a.value = "21"; });
    await page.locator('.ce--pad [data-a="exec"]').click();
    await expect(page.locator('.ce--pad .ce-chip[data-ct="dry"]')).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".ce--pad .ce-log")).toContainText("Prediction for the pad", { timeout: 10000 });
    const p = await page.evaluate(() => window.__prompts[window.__prompts.length - 1]);
    expect(p).toContain("dry run my code");
    expect(p).toContain("21");
    expect(p).toContain("study notes");
    expect(p).not.toContain("Problem:");
    // Add to notes: the answer is kept at the end of the page under "From my Code pad"
    const pinBtn = page.locator('.ce--pad .ce-log [data-m="pin"]').last();
    await expect(pinBtn).toHaveText("Add to notes");
    await pinBtn.click();
    const add = page.locator(".ce-pickbar button", { hasText: /^Add/ }).first();
    if (await add.isVisible().catch(() => false)) await add.click();
    await expect(page.locator(".prose .ce-pins--pad")).toBeVisible({ timeout: 10000 });
    expect(errors).toEqual([]);
});

test("Code pad: a selection inside a code block, Ctrl+K and the shortcut", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, PAGE);
    await expect(page.locator(".site-nav .cp-btn")).toBeVisible({ timeout: 15000 });
    // select two lines of the code block: the toolbar offers Code pad
    await page.evaluate(() => {
        const code = [...document.querySelectorAll(".prose pre code")].find((x) => x.textContent.includes("lru_cache"));
        const w = document.createTreeWalker(code, NodeFilter.SHOW_TEXT); const nodes = []; let t; while ((t = w.nextNode())) nodes.push(t);
        const r = document.createRange(); r.setStart(nodes[0], 0); const last = nodes.find((n) => n.data.includes("fib")) || nodes[nodes.length - 1]; r.setEnd(last, last.data.length);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    });
    const pb = page.locator('.hl-tool [data-act="pad"]');
    await expect(pb).toBeVisible({ timeout: 5000 });
    await pb.click();
    await expect(page.locator(".ce--pad .cm-editor")).toBeVisible({ timeout: 20000 });
    const st = await padNow(page);
    expect(st.tabs[0].code).toContain("functools");
    expect(st.tabs[0].code).not.toContain("return n if n");
    // a selection in ordinary text does not show the button
    await page.keyboard.press("Control+Backquote");
    await expect(page.locator("html")).not.toHaveClass(/ce-on/);
    await page.evaluate(() => { const p = [...document.querySelectorAll(".prose p")].find((x) => x.textContent.includes("When memory is full")); const tn = [...p.childNodes].find((n) => n.nodeType === 3 && n.data.includes("When memory")); const r = document.createRange(); r.setStart(tn, tn.data.indexOf("When memory")); r.setEnd(tn, tn.data.indexOf("When memory") + 11); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    await expect(page.locator(".hl-tool")).toBeVisible({ timeout: 5000 });
    await expect(pb).toBeHidden();
    // Ctrl+K lists Code pad
    await page.evaluate(() => getSelection().removeAllRanges());
    await page.keyboard.press("Control+k");
    await page.keyboard.type("Code pad");
    await expect(page.locator(".pal").getByText("Code pad", { exact: true }).first()).toBeVisible({ timeout: 5000 });
    expect(errors).toEqual([]);
});

test("Code pad edge cases: one pad per chapter, kept after a reload, lock and unlock, Esc, no Try it on shell", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await expect(page.locator(".site-nav .cp-btn")).toBeVisible({ timeout: 15000 });
    // shell blocks get Copy but no Try it
    await expect(page.locator(".prose pre .code-copy-btn").first()).toBeAttached();
    await expect(page.locator(".prose pre .code-try-btn")).toHaveCount(0);
    // a tab sent here stays with chapter 1
    await page.evaluate(() => window.__codePad.send("print('chapter one')\n", null, "python"));
    await expect(page.locator(".ce--pad .cm-editor")).toBeVisible({ timeout: 20000 });
    await page.evaluate(() => window.__codePad.get().persist(true));
    await page.waitForTimeout(400);
    // Esc closes it
    await page.locator(".ce--pad .cm-content").click();
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveClass(/ce-on/);
    // chapter 2 has a pad of its own, empty
    await page.goto("/locked/test-book/02-chapter-2/");
    await expect(page.locator(".site-nav .cp-btn")).toBeVisible({ timeout: 20000 });
    await page.locator(".site-nav .cp-btn").click();
    await expect(page.locator(".ce--pad .cm-editor")).toBeVisible({ timeout: 20000 });
    let st = await padNow(page);
    expect(st.tabs.some((t) => t.code.includes("chapter one"))).toBe(false);
    // back on chapter 1 after a reload: the code is still there
    await page.goto("/locked/test-book/01-chapter-1/#codepad");
    await expect(page.locator(".ce--pad .cm-editor")).toBeVisible({ timeout: 20000 });
    st = await padNow(page);
    expect(st.tabs.some((t) => t.code.includes("chapter one"))).toBe(true);
    expect(await page.evaluate(() => location.hash)).toBe("");
    // lock: the pad and its button go; unlock: they come back with the code
    await page.evaluate(() => window.__lockedLockNow());
    await expect(page.locator(".site-nav .cp-btn")).toHaveCount(0);
    await expect(page.locator(".ce--pad")).toHaveCount(0);
    await unlock(page, "/locked/test-book/01-chapter-1/");
    await expect(page.locator(".site-nav .cp-btn")).toBeVisible({ timeout: 20000 });
    await page.locator(".site-nav .cp-btn").click();
    await expect(page.locator(".ce--pad .cm-editor")).toBeVisible({ timeout: 20000 });
    st = await padNow(page);
    expect(st.tabs.some((t) => t.code.includes("chapter one"))).toBe(true);
    expect(errors).toEqual([]);
});

test("Code pad edge cases: the tab limit, empty code, the library page and a problem page", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await expect(page.locator(".site-nav .cp-btn")).toBeVisible({ timeout: 15000 });
    // empty code does nothing
    expect(await page.evaluate(() => window.__codePad.get().put("   \n", "python"))).toBe(false);
    // 12 tabs at most: the 13th says so and nothing breaks
    for (let i = 0; i < 13; i++) await page.evaluate((n) => window.__codePad.send("x = " + n + "\n", null, "python"), i);
    await expect(page.locator(".ce--pad .cm-editor")).toBeVisible({ timeout: 20000 });
    const st = await padNow(page);
    expect(st.tabs.length).toBe(12);
    await expect(page.locator(".st-toast", { hasText: "up to 12" }).first()).toBeVisible({ timeout: 5000 });
    // C, C++ and SQL are editor languages, and the menu lists them
    await expect(page.locator('.ce--pad .ce-lang option[value="cpp"]')).toHaveText("C++");
    expect(await page.evaluate(() => Object.keys(window.__code.langs))).toEqual(expect.arrayContaining(["c", "cpp", "sql"]));
    // On a problem page the problem's own editor is used, not a pad
    await page.goto("/locked/questions/#c=main/0e2e000003");
    await expect(page.locator(".ce-open").first()).toBeVisible({ timeout: 20000 });
    const kind = await page.evaluate(() => { const a = window.__codePad.get(); return a ? (a.pad ? "pad" : "problem") : "none"; });
    expect(kind).toBe("problem");
    expect(errors).toEqual([]);
});
