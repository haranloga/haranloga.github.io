const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// Run and tests in the code editor (vendor/coderun): Python in Pyodide, JavaScript and TypeScript in a worker, a test that
// never ends, a syntax error, step through line by line, and Run hidden for a language that can't run here
const PRACTICE = "/locked/questions/#c=main/0e2e000003";
test.describe.configure({ retries: 0 });

async function openEditor(page) {
    await unlock(page, PRACTICE);
    await expect(page.locator(".ce-open").first()).toBeVisible({ timeout: 20000 });
    await page.waitForFunction(() => document.documentElement.classList.contains("ce-on") && document.querySelector(".ce .cm-editor"), null, { timeout: 8000 }).catch(() => {});
    if (!(await page.evaluate(() => document.documentElement.classList.contains("ce-on")))) await page.locator(".ce-open").first().click();
    await expect(page.locator(".ce .cm-editor")).toBeVisible({ timeout: 20000 });
}
const ed = (page, fn, arg) => page.evaluate(([f, a]) => { const api = window.__code.now(); return new Function("api", "a", "return (" + f + ")(api, a)")(api, a); }, [fn.toString(), arg]);
const setCode = (page, code) => ed(page, (api, c) => { const v = api.view; v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: c }, userEvent: "input.type" }); }, code);
const setTests = async (page, text) => {
    const cr = page.locator(".cr");
    if (await cr.isHidden()) await page.locator('.ce [data-a="tests"]').click();
    await expect(cr).toBeVisible();
    await cr.locator('button[data-p="tests"]').click();
    const edit = cr.locator('[data-c="edit"]').first();
    if (await edit.count()) await edit.click();
    const ta = cr.locator(".cr-ta");
    await expect(ta).toBeVisible();
    await ta.fill(text);
    await cr.locator('[data-c="done"]').click();
};
const run = (page) => page.locator('.ce [data-a="exec"]').click();
// Pyodide downloads about 6 MB the first time and starts in a second or two
const SLOW = { timeout: 120000 };

test("Python: tests pass and fail, a test that never ends stops, and step through walks the lines", async ({ page }, testInfo) => {
    test.setTimeout(240000);
    const errors = watchErrors(page);
    await openEditor(page);
    await setCode(page, "class Solution:\n    def twoSum(self, nums, target):\n        seen = {}\n        for i, x in enumerate(nums):\n            if target - x in seen:\n                return [seen[target - x], i]\n            seen[x] = i\n        print('none')\n        return []\n");
    await setTests(page, "twoSum([2,7,11,15], 9) == [0,1]\ntwoSum([3,2,4], 6) == [1,2]\n# a note line\ntwoSum([1,2], 9) == [0,1]");
    await run(page);
    const sum = page.locator(".cr-sum");
    await expect(sum).toHaveText(/1 of 3 failed/, SLOW);
    await expect(page.locator(".cr-t.is-pass")).toHaveCount(2);
    const bad = page.locator(".cr-t.is-fail");
    await expect(bad).toHaveCount(1);
    await expect(bad.locator(".cr-cmp")).toContainText("[0, 1]");
    await expect(bad.locator(".cr-cmp")).toContainText("[]");
    await expect(bad.locator(".cr-t__o")).toContainText("Printed 1 line");
    await expectFits(page);
    await shots(page, testInfo, "runner-tests");

    // Step through the failing test: steps, the variables, the line marked in the editor
    await bad.locator('[data-c="step"]').click();
    await expect(page.locator(".cr-pos")).toHaveText(/Step 1 of \d+/, SLOW);
    const total = +(await page.locator(".cr-pos").textContent()).match(/of (\d+)/)[1];
    expect(total).toBeGreaterThan(5);
    await page.locator('.cr [data-c="next"]').click();
    await page.locator('.cr [data-c="next"]').click();
    await expect(page.locator(".cr-pos")).toHaveText(/Step 3 of/);
    await expect(page.locator(".ce .cm-cr-step")).toHaveCount(1);
    await page.locator('.cr [data-c="last"]').click();
    await expect(page.locator(".cr-pos")).toHaveText(new RegExp("Step " + total + " of"));
    await expect(page.locator(".cr-vars")).toContainText("seen");
    await expect(page.locator(".cr-fr__r")).toContainText("returns []");
    await shots(page, testInfo, "runner-step");
    // a change to the code marks the recording as old
    await ed(page, (api) => { const v = api.view; v.dispatch({ changes: { from: v.state.doc.length, insert: "\n" }, userEvent: "input.type" }); });
    await expect(page.locator(".cr-stale")).toBeVisible();

    // A loop that never ends: the test stops after a few seconds, and the next run works again
    await setCode(page, "class Solution:\n    def twoSum(self, nums, target):\n        while True:\n            pass\n");
    await setTests(page, "twoSum([1], 1) == []");
    const t0 = Date.now();
    await run(page);
    await expect(page.locator(".cr-t.is-slow")).toHaveCount(1, { timeout: 30000 });
    expect(Date.now() - t0).toBeLessThan(25000);
    await expect(page.locator(".ce-exec")).not.toHaveClass(/is-busy/);
    await setCode(page, "class Solution:\n    def twoSum(self, nums, target):\n        return []\n");
    await run(page);
    await expect(sum).toHaveText(/All 1 passed/, SLOW);

    // A syntax error names its line and stops the other tests
    await setCode(page, "class Solution:\n    def twoSum(self, nums, target)\n        return []\n");
    await setTests(page, "twoSum([1], 1) == []\ntwoSum([2], 2) == []");
    await run(page);
    await expect(sum).toHaveText(/line 2/, SLOW);
    await expect(page.locator(".cr-t.is-err .cr-ln")).toHaveText("Line 2");
    await expect(page.locator(".ce .cm-cr-err")).toHaveCount(1);
    expect(errors).toEqual([]);
});

test("JavaScript and TypeScript run their tests; Java gets the AI dry run instead", async ({ page }) => {
    const errors = watchErrors(page);
    await openEditor(page);
    await page.locator(".ce-lang").selectOption("javascript");
    await setCode(page, "/**\n * @param {number[]} nums\n * @param {number} target\n */\nvar twoSum = function(nums, target) {\n  const m = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    if (m.has(target - nums[i])) return [m.get(target - nums[i]), i];\n    m.set(nums[i], i);\n  }\n  return [];\n};\n");
    await setTests(page, "twoSum([2,7,11,15], 9) === [0,1]\ntwoSum([3,3], 6) == [0,1]");
    await run(page);
    await expect(page.locator(".cr-sum")).toHaveText(/All 2 passed/, { timeout: 30000 });
    // an error names its line
    await setCode(page, "function twoSum(nums, target) {\n  const x = null;\n  return x.y;\n}\n");
    await run(page);
    await expect(page.locator(".cr-t.is-err .cr-ln").first()).toHaveText("Line 3", { timeout: 30000 });

    await page.locator(".ce-lang").selectOption("typescript");
    await setCode(page, "function twoSum(nums: number[], target: number): number[] {\n  const m = new Map<number, number>();\n  for (let i = 0; i < nums.length; i++) {\n    const j = m.get(target - nums[i]);\n    if (j !== undefined) return [j, i];\n    m.set(nums[i], i);\n  }\n  return [];\n}\n");
    await run(page);
    await expect(page.locator(".cr-sum")).toHaveText(/All 2 passed/, { timeout: 60000 });

    // Java can't run in the browser: Run becomes "Run (AI)", a dry run in the AI help, and there are no tests to show
    await page.locator(".ce-lang").selectOption("java");
    await expect(page.locator(".ce-runb")).toHaveClass(/ce-runb--ai/);
    await expect(page.locator(".ce-testsb")).toBeHidden();
    await page.locator(".ce-lang").selectOption("python");
    await expect(page.locator(".ce-runb")).not.toHaveClass(/ce-runb--ai/);
    await expect(page.locator(".ce-testsb")).toBeVisible();
    expect(errors).toEqual([]);
});

test("Stop mid-run, a JavaScript loop that never ends, and step through a recursion and a big input", async ({ page }) => {
    test.setTimeout(240000);
    const errors = watchErrors(page);
    await openEditor(page);
    const sum = page.locator(".cr-sum");

    // JavaScript: a loop that never ends stops by itself, Stop ends one early, and the next run works
    await page.locator(".ce-lang").selectOption("javascript");
    await setCode(page, "function twoSum(nums, target) {\n  while (true) {}\n}\n");
    await setTests(page, "twoSum([1], 1) == []");
    await run(page);
    await expect(page.locator(".cr-t.is-slow")).toHaveCount(1, { timeout: 30000 });
    await expect(page.locator(".ce-exec")).not.toHaveClass(/is-busy/);
    await run(page);
    await expect(page.locator(".cr-stop")).toBeVisible();
    await page.locator(".cr-stop").click();
    await expect(sum).toHaveText(/Stopped/);
    await expect(page.locator(".cr-stop")).toBeHidden();
    await expect(page.locator(".ce-exec")).not.toHaveClass(/is-busy/);
    await setCode(page, "function twoSum(nums, target) {\n  return [];\n}\n");
    await run(page);
    await expect(sum).toHaveText(/All 1 passed/, { timeout: 30000 });

    // Python: Stop while a test runs, then a recursion stepped through shows the calls waiting under it
    await page.locator(".ce-lang").selectOption("python");
    await setCode(page, "class Solution:\n    def twoSum(self, nums, target):\n        while True:\n            pass\n");
    await setTests(page, "twoSum([1], 1) == []");
    await run(page);
    await expect(page.locator(".cr-stop")).toBeVisible(SLOW);
    await page.locator(".cr-stop").click();
    await expect(sum).toHaveText(/Stopped/);
    await setCode(page, "class Solution:\n    def twoSum(self, n, target):\n        if n < 2:\n            return n\n        return self.twoSum(n - 1, 0) + self.twoSum(n - 2, 0)\n");
    await setTests(page, "twoSum(6, 0) == 8");
    await run(page);
    await expect(sum).toHaveText(/All 1 passed/, SLOW);
    await page.locator('.cr-t [data-c="step"]').first().click();
    await expect(page.locator(".cr-pos")).toHaveText(/Step 1 of \d+/, SLOW);
    for (let i = 0; i < 6; i++) await page.locator('.cr [data-c="next"]').click();
    expect(await page.locator(".cr-fr").count()).toBeGreaterThan(1);
    await expect(page.locator(".cr-fr.is-wait").first()).toContainText("waiting at line");
    await page.locator('.cr [data-c="last"]').click();
    await expect(page.locator(".cr-fr__r").first()).toContainText("returns 8");

    // A big input: the recording stops at its limit and says so, quickly, also for a long linked list
    await setCode(page, "class Solution:\n    def twoSum(self, head: Optional[ListNode], target):\n        n = 0\n        while head:\n            n += 1\n            head = head.next\n        return n\n");
    await setTests(page, "twoSum(list(range(20000)), 0) == 20000");
    await run(page);
    await expect(sum).toHaveText(/All 1 passed/, SLOW);
    await page.locator('.cr-t [data-c="step"]').first().click();
    await expect(page.locator(".cr-pos")).toHaveText(/Step 1 of 3000/, { timeout: 15000 });
    await page.locator('.cr [data-c="last"]').click();
    await expect(page.locator(".cr")).toContainText("Stopped recording after 3000 steps");
    expect(errors).toEqual([]);
});
