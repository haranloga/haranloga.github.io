const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// The code editor on a question bank coding question (#c=...): Write box and editor stay in step, settings keep undo,
// the app's own dialogs, and Undo after deleting a solution
const PRACTICE = "/locked/questions/#c=main/0e2e000003";

test.describe.configure({ retries: 0 });

async function openEditor(page) {
    const errs = [];
    page.on("pageerror", (e) => errs.push(String((e && e.stack) || e).slice(0, 600)));
    page.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 400)); });
    const why = async (what) => {
        const st = await page.evaluate(() => ({ hash: location.hash, pr: !!document.querySelector(".qb-pr"), bar: !!document.querySelector(".nc-pbar"), btns: document.querySelectorAll(".ce-open").length, ce: !!document.querySelector(".ce"), ceHidden: (document.querySelector(".ce") || {}).hidden, ed: ((document.querySelector(".ce-ed") || {}).innerHTML || "").slice(0, 300), cm: typeof window.CM, on: document.documentElement.className, note: [...document.querySelectorAll(".qb-note")].map((x) => x.textContent).join(" | ") })).catch((e) => String(e));
        const msg = what + ": " + JSON.stringify(st) + " errors: " + JSON.stringify(errs);
        console.log("EDITOR-DIAG " + msg);
        return new Error(msg);
    };
    await unlock(page, PRACTICE);
    const btn = page.locator(".ce-open").first();
    try { await expect(btn).toBeVisible({ timeout: 20000 }); } catch (e) { throw await why("No Code editor button"); }
    // A practice page opens the editor by itself: click only when it is still closed (the button toggles)
    await page.waitForFunction(() => document.documentElement.classList.contains("ce-on") && document.querySelector(".ce .cm-editor"), null, { timeout: 8000 }).catch(() => {});
    if (!(await page.evaluate(() => document.documentElement.classList.contains("ce-on")))) await btn.click();
    try { await expect(page.locator(".ce .cm-editor")).toBeVisible({ timeout: 20000 }); } catch (e) { throw await why("Editor did not open"); }
}
const ed = (page, fn, arg) => page.evaluate(([f, a]) => { const api = window.__code.now(); return new Function("api", "a", "return (" + f + ")(api, a)")(api, a); }, [fn.toString(), arg]);
const setCode = (page, code) => ed(page, (api, c) => { const v = api.view; v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: c }, userEvent: "input.type" }); }, code);
const docNow = (page) => ed(page, (api) => api.view.state.doc.toString());
const tool = (page, a) => page.locator('.ce [data-a="' + a + '"]').first();
const menu = async (page, a) => { await tool(page, "more").click(); await page.locator('.ce-menu [data-a="' + a + '"]').click(); };

test("Write box: the cursor comes back to its line, Ln and Col show, and the last typing is kept", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await openEditor(page);
    await setCode(page, "a = 1\nb = 2\nc = 3\nd = 4\n");
    await tool(page, "write").click();
    const ta = page.locator(".ce-ta");
    await expect(ta).toBeVisible();
    // the start of line 3
    await ta.evaluate((t) => { const p = t.value.indexOf("c = 3"); t.focus(); t.setSelectionRange(p, p); t.dispatchEvent(new Event("select")); });
    await expect(page.locator(".ce-st")).toHaveText(/Ln 3, Col 1/);
    await page.keyboard.type("q");
    await expect(page.locator(".ce-st")).toHaveText(/Ln 3, Col 2/);
    await expectFits(page);
    await shots(page, testInfo, "editor-write");
    // straight back to the editor, inside the quarter second the Write box waits
    await tool(page, "write").click();
    await expect(ta).toBeHidden();
    expect(await docNow(page)).toContain("qc = 3");
    expect(await ed(page, (api) => { const v = api.view, h = v.state.selection.main.head; return v.state.doc.lineAt(h).number; })).toBe(3);
    await expect(page.locator(".ce-st")).toHaveText(/Ln 3, Col 2/);
    expect(errors).toEqual([]);
});

test("Text size, wrap and language keep the undo history of every solution", async ({ page }) => {
    const errors = watchErrors(page);
    await openEditor(page);
    await setCode(page, "first = 1\n");
    await tool(page, "add").click();
    await expect(page.locator(".ce-tab")).toHaveCount(2);
    await menu(page, "fs+");
    await menu(page, "wrap");
    await page.locator(".ce-tab").first().click();
    expect(await docNow(page)).toContain("first = 1");
    // changing the language keeps it too
    await page.locator(".ce-lang").selectOption("java");
    await expect(page.locator(".ce-tab[aria-selected=true]")).toContainText(/java/i);
    await tool(page, "undo").click();
    await expect.poll(() => docNow(page)).not.toContain("first = 1");
    expect(errors).toEqual([]);
});

test("Delete asks in the app's own dialog and Undo brings the solution back", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    let native = 0;
    page.on("dialog", (d) => { native++; d.dismiss(); });
    await openEditor(page);
    await setCode(page, "keep = 1\n");
    await tool(page, "add").click();
    await setCode(page, "second = 2\n");
    await expect(page.locator(".ce-tab")).toHaveCount(2);
    await menu(page, "del");
    const dlg = page.locator(".ayn");
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText("Undo brings it back");
    await expectFits(page);
    await shots(page, testInfo, "editor-delete-dialog");
    await dlg.locator('[data-act="yes"]').click();
    await expect(dlg).toHaveCount(0);
    await expect(page.locator(".ce-tab")).toHaveCount(1);
    const toast = page.locator(".st-toast");
    await expect(toast).toContainText("deleted");
    await toast.locator("button").click();
    await expect(page.locator(".ce-tab")).toHaveCount(2);
    expect(await docNow(page)).toContain("second = 2");
    // Rename in the app's dialog
    await menu(page, "rename");
    await page.locator(".ayn__in").fill("My hash map");
    await page.keyboard.press("Enter");
    await expect(page.locator(".ce-tab[aria-selected=true]")).toContainText("My hash map");
    // Cancel leaves it as it was
    await menu(page, "reset");
    await expect(dlg).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
    await expect(page.locator(".ce")).toBeVisible(); // Esc closed the question, not the editor
    expect(await docNow(page)).toContain("second = 2");
    expect(native).toBe(0);
    expect(errors).toEqual([]);
});

test("Start over in the Write box clears the box, and Undo brings the code back", async ({ page }) => {
    const errors = watchErrors(page);
    await openEditor(page);
    await setCode(page, "mine = [1, 2, 3]\n");
    await tool(page, "write").click();
    const ta = page.locator(".ce-ta");
    await expect(ta).toHaveValue(/mine = \[1, 2, 3\]/);
    await menu(page, "reset");
    await page.locator('.ayn [data-act="yes"]').click();
    await expect(ta).not.toHaveValue(/mine/);
    await ta.focus();
    await page.keyboard.type("z");
    await page.waitForTimeout(400);
    expect(await ta.inputValue()).not.toContain("mine"); // the old code doesn't come back on the next key
    await tool(page, "undo").click();
    await tool(page, "undo").click();
    await expect(ta).toHaveValue(/mine = \[1, 2, 3\]/);
    expect(errors).toEqual([]);
});

test("A change saved in another open copy shows in the Write box", async ({ page, context }) => {
    const errors = watchErrors(page);
    await openEditor(page);
    await setCode(page, "from_here = 1\n");
    await expect(page.locator(".ce-st")).toHaveText(/Saved|Ln/, { timeout: 10000 });
    await page.waitForTimeout(1200);
    await tool(page, "write").click();
    const ta = page.locator(".ce-ta");
    await expect(ta).toHaveValue(/from_here/);
    const other = await context.newPage();
    await openEditor(other);
    await expect.poll(() => docNow(other)).toContain("from_here");
    await setCode(other, "from_there = 2\n");
    await ed(other, (api) => api.persist(true));
    await expect(ta).toHaveValue(/from_there/, { timeout: 20000 });
    await other.close();
    expect(errors).toEqual([]);
});

test("Commands list, go to line, comment, coloured brackets and indent guides", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await openEditor(page);
    await setCode(page, "def f(x):\n    return (x + [1, 2])\n\nprint(f(1)))\n");
    await expect(page.locator(".ce .cm-rb1").first()).toBeVisible();
    await expect(page.locator(".ce .cm-rbx")).toHaveCount(1); // the extra )
    await expect(page.locator(".ce .cm-ig").first()).toBeAttached();
    // Commands from the menu (works on every screen), then Go to line
    await menu(page, "cmds");
    const cmd = page.locator(".ce-cmd");
    await expect(cmd).toBeVisible();
    await expect(cmd.locator(".ce-cmd__it").first()).toBeVisible();
    await expectFits(page);
    await shots(page, testInfo, "editor-commands");
    await cmd.locator(".ce-cmd__in").fill("go to");
    await expect(cmd.locator(".ce-cmd__it")).toHaveCount(1);
    await page.keyboard.press("Enter");
    await expect(cmd).toHaveCount(0);
    await page.locator(".ayn__in").fill("2");
    await page.keyboard.press("Enter");
    await expect.poll(() => ed(page, (api) => api.view.state.doc.lineAt(api.view.state.selection.main.head).number)).toBe(2);
    // Comment the line from the list
    await menu(page, "cmds");
    await page.locator(".ce-cmd__in").fill("comment");
    await page.locator(".ce-cmd__it").first().click();
    await expect.poll(() => docNow(page)).toContain("# return");
    if (!testInfo.project.use.hasTouch) {
        await page.locator(".ce .cm-content").click();
        await page.keyboard.press("Control+Shift+P");
        await expect(cmd).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(cmd).toHaveCount(0);
        await expect(page.locator(".ce")).toBeVisible();
    }
    expect(errors).toEqual([]);
});

// Code going to LeetCode and coming from it (the S8+ case): Copy checks and tidies the indentation (in the editor too,
// one Undo step), names a line Python would refuse, and a paste of several lines keeps its shape at the cursor
test("Copy tidies and checks indentation; a pasted block keeps its shape", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openEditor(page);
    // Mixed tabs and two-space levels: tidied to four spaces a level, in the copy and in the editor
    await setCode(page, "class Solution:\n  def solve(self, nums):\n\tseen = {}\n\tfor i, n in enumerate(nums):\n\t    seen[n] = i\n\treturn []\n");
    await page.locator('.ce [data-a="copy"]').first().click();
    await expect(page.locator(".st-toast").filter({ hasText: "indentation tidied" }).first()).toBeVisible();
    const tidy = "class Solution:\n    def solve(self, nums):\n        seen = {}\n        for i, n in enumerate(nums):\n            seen[n] = i\n        return []\n";
    expect(await docNow(page)).toBe(tidy);
    // the copy also has LeetCode's own method name in place of the starter's "solve" (this question links to two-sum)
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, "")).toBe(tidy.replace("def solve(", "def twoSum("));
    await expect(page.locator(".st-toast")).toContainText("named twoSum");
    // A block Python would refuse: named, the cursor goes there, and the status line keeps saying so until it is fixed
    await setCode(page, "class Solution:\n    def solve(self):\n    return 1\n");
    await page.locator('.ce [data-a="copy"]').first().click();
    await expect(page.locator(".st-toast").filter({ hasText: "line 3 should be indented" }).first()).toBeVisible();
    await expect(page.locator(".ce-st")).toContainText("Indent:");
    expect(await docNow(page)).toBe("class Solution:\n    def solve(self):\n    return 1\n"); // left for you to fix
    // Pasting a block copied from the middle of an indent, at an indented empty line
    await setCode(page, "class Solution:\n    def solve(self):\n        \n");
    await expect(page.locator(".ce-st")).not.toContainText("Indent:");
    await ed(page, (api) => { const v = api.view; v.dispatch({ selection: { anchor: v.state.doc.line(3).to } }); });
    await page.evaluate(() => { const dt = new DataTransfer(); dt.setData("text/plain", "seen = {}\n        for x in nums:\n            seen[x] = 1\n"); document.querySelector(".ce .cm-content").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); });
    expect(await docNow(page)).toBe("class Solution:\n    def solve(self):\n        seen = {}\n        for x in nums:\n            seen[x] = 1\n");
    // A whole solution pasted into the starter replaces it
    await setCode(page, "class Solution:\n    def solve(self):\n        ");
    await ed(page, (api) => { const v = api.view; v.dispatch({ selection: { anchor: v.state.doc.length } }); });
    await page.evaluate(() => { const dt = new DataTransfer(); dt.setData("text/plain", "class Solution:\n    def twoSum(self, nums, target):\n        return []\n"); document.querySelector(".ce .cm-content").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); });
    expect(await docNow(page)).toBe("class Solution:\n    def twoSum(self, nums, target):\n        return []\n");
    // The checks themselves: strings, comments and lines inside brackets are not mistaken for structure
    const r = await page.evaluate(() => window.__ceTidy("def f(a,\n      b):\n  s = 'a:#' # note:\n  t = '''\n  keep\n'''\n  return (a +\n          b)\n", "python"));
    expect(r.err).toBeNull();
    expect(r.code).toBe("def f(a,\n      b):\n    s = 'a:#' # note:\n    t = '''\n  keep\n'''\n    return (a +\n            b)\n");
    expect((await page.evaluate(() => window.__ceTidy("x = 1\n    y = 2\n", "python"))).err.line).toBe(2);
    expect((await page.evaluate(() => window.__ceTidy("if a:\n        b\n    c\n", "python"))).err.msg).toContain("does not line up");
});

test("Saved tries: save one, compare with it, put it back, and Undo takes it out again", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await openEditor(page);
    // the line diff on its own
    const d = await page.evaluate(() => window.__ceLineDiff(["a", "b", "c", "d"], ["a", "x", "c", "d", "e"]));
    expect(d.map((r) => r[0]).join("")).toBe("=-+==+");
    expect(d.filter((r) => r[0] === "+").map((r) => r[3])).toEqual(["x", "e"]);
    const first = "def twice(x):\n    return x * 2\n";
    await setCode(page, first);
    await menu(page, "savetry");
    await expect(page.locator(".st-toast")).toContainText("Saved this try");
    // the same code again saves nothing new
    await menu(page, "savetry");
    await expect(page.locator(".st-toast")).toContainText("same as your last try");
    const second = "def twice(x):\n    y = x + x\n    return y\n";
    await setCode(page, second);
    await page.waitForTimeout(300);
    await menu(page, "tries");
    const dlg = page.locator(".ce-tries");
    await expect(dlg).toBeVisible();
    await expect(dlg.locator(".ce-tries__pick option").first()).toContainText("Last try");
    await expect(dlg.locator(".ce-tries__sum")).toContainText("2 lines added, 1 line taken out");
    await expect(dlg.locator(".ce-diff__r.is-add")).toHaveCount(2);
    await expect(dlg.locator(".ce-diff__r.is-del")).toHaveText(/return x \* 2/);
    await expectFits(page);
    await shots(page, testInfo, "editor-tries");
    await dlg.locator(".ce-tries__back").click();
    await expect(dlg).toHaveCount(0);
    expect(await docNow(page)).toBe(first);
    // one undo step brings the newer code back
    await ed(page, (api) => api.view.focus());
    await page.keyboard.press("ControlOrMeta+z");
    expect(await docNow(page)).toBe(second);
    // Esc closes the dialog
    await menu(page, "tries");
    await expect(dlg).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
    expect(errors).toEqual([]);
});

test("Editor fits: the Paper tab leaves the code's right edge, the Write tip sits under the box, landscape tools on one row", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await openEditor(page);
    await setCode(page, Array.from({ length: 60 }, (_, i) => "line_" + i + " = " + i).join("\n"));
    const m = await page.evaluate(() => { const c = document.documentElement.classList; return c.contains("ce-dock") ? "dock" : c.contains("ce-side") ? "side" : c.contains("ce-full") ? "full" : "other"; });
    if (m === "full" || m === "side") {
        const r = await page.evaluate(() => { const t = document.querySelector(".rp-tab"), e = document.querySelector(".ce-code .ce-main"); if (!t || !e) return null; const a = t.getBoundingClientRect(), b = e.getBoundingClientRect(); return { tw: a.width, tl: a.left, er: b.right, shown: getComputedStyle(t).display !== "none" }; });
        if (r && r.shown) {
            expect(r.tw, "the Paper tab is a slim handle").toBeLessThanOrEqual(20);
            expect(r.er, "the code stops before the handle").toBeLessThanOrEqual(r.tl + 1);
        }
    }
    if (m === "dock") {
        // one row: every tool's height overlaps one band (they are centred, so their tops differ by their heights)
        const band = await page.evaluate(() => { const rs = [...document.querySelectorAll(".ce .ce-tools > *")].filter((x) => x.offsetParent && getComputedStyle(x).display !== "none").map((x) => x.getBoundingClientRect()).filter((r) => r.height > 0); return { top: Math.max(...rs.map((r) => r.top)), bottom: Math.min(...rs.map((r) => r.bottom)), n: rs.length }; });
        expect(band.top, "the tools are one row").toBeLessThan(band.bottom);
        const more = page.locator('.ce .ce-tools [data-a="more"]');
        if (await more.count()) await expect(more).toBeVisible();
    }
    // Write: the tip is a strip under the box, so the last lines are never covered
    await tool(page, "write").click();
    const ta = page.locator(".ce-ta");
    await expect(ta).toBeVisible();
    const w = await page.evaluate(() => {
        const t = document.querySelector(".ce-ta").getBoundingClientRect(), mm = document.querySelector(".ce.is-write .ce-main"), tip = getComputedStyle(mm, "::before");
        const mr = mm.getBoundingClientRect();
        return { tb: t.bottom, mb: mr.bottom, tipH: parseFloat(tip.height) || 0, tipShown: tip.content !== "none" && tip.display !== "none" };
    });
    if (w.tipShown) expect(w.tb, "the box ends above the tip strip").toBeLessThanOrEqual(w.mb - w.tipH + 1);
    await expectFits(page);
    await shots(page, testInfo, "editor-fit-write");
    await tool(page, "write").click();
    expect(errors).toEqual([]);
});
