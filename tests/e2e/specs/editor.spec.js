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
