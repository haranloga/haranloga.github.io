const { test, expect } = require("@playwright/test");
const fs = require("fs");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// Encrypted backup, search everything and the practice log on the calendar's timeline

const PRACTICE = "/locked/questions/#c=main/0e2e000003";
const pad2 = (n) => String(n).padStart(2, "0");
const ymd = (d) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());

test.describe.configure({ retries: 1 });

test("encrypted backup: the file holds nothing readable, opens only with the key and restores", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await page.waitForFunction(() => window.__seal && window.__seal.ready() && typeof LS !== "undefined");
    await page.evaluate(async () => { await LS.ready(); LS.setItem("library-zz-test", JSON.stringify({ marker: "PLAIN-MARKER-7731" })); });
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), page.evaluate(() => LS.exportJson())]);
    expect(dl.suggestedFilename()).toMatch(/^locked-notes-\d{4}-\d{2}-\d{2}\.backup\.json$/);
    const text = fs.readFileSync(await dl.path(), "utf8");
    const o = JSON.parse(text);
    expect(o.kind).toBe("locked-notes-sealed");
    expect(o.f).toBe("json");
    // nothing of the notes can be read in the file: no value, no key name
    expect(text).not.toContain("PLAIN-MARKER");
    expect(text).not.toContain("library-zz-test");
    expect(text).not.toContain("library-");
    // the key opens it
    const inner = await page.evaluate(async (t) => new TextDecoder().decode((await window.__seal.open(JSON.parse(t))).bytes), text);
    expect(inner).toContain("PLAIN-MARKER-7731");
    // a changed byte, or another kind, is refused and nothing is changed
    const tampered = await page.evaluate(async (t) => {
        const a = JSON.parse(t), b = JSON.parse(t);
        a.ct = (a.ct[10] === "A" ? "B" : "A") + a.ct.slice(1);
        a.ct = a.ct.slice(0, 10) + (a.ct[10] === "Q" ? "R" : "Q") + a.ct.slice(11);
        b.f = "sqlite"; // the kind is bound to the sealed bytes
        const r = [];
        for (const x of [a, b]) { try { await window.__seal.open(x); r.push("opened"); } catch (e) { r.push(e.code || e.message); } }
        return r;
    }, text);
    expect(tampered).toEqual(["WRONGKEY", "WRONGKEY"]);
    // restore: a removed entry comes back from the file
    const back = await page.evaluate(async (t) => { LS.removeItem("library-zz-test"); const r = await LS.importBackup(t); const v = LS.getItem("library-zz-test"); LS.removeItem("library-zz-test"); return { f: r.f, v }; }, text);
    expect(back.f).toBe("json");
    expect(back.v).toContain("PLAIN-MARKER-7731");
    // the Data dialog offers the encrypted backup and the restore
    await page.evaluate(() => window.__openData());
    await expect(page.locator('[data-act="json"]')).toContainText("encrypted backup");
    await expect(page.locator('[data-act="import"]')).toBeVisible();
    await expectFits(page);
    await shots(page, testInfo, "backup-dialog");
    expect(errors).toEqual([]);
});

test("search everything: calendar folders and saved code have their own groups", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, PRACTICE);
    await page.waitForFunction(() => window.__calStore && window.__calStore.ready());
    await page.evaluate(() => window.__calStore.docSet("notes", (c) => { c.f.push({ id: "fzebra01", t: Date.now(), n: "Zebra folder" }); return c; }));
    // code saved on the practice page
    await page.waitForFunction(() => window.__code && window.__code.now && window.__code.now() && window.__code.now().view, null, { timeout: 20000 }).catch(() => {});
    if (!(await page.evaluate(() => document.documentElement.classList.contains("ce-on")))) await page.locator(".ce-open").first().click();
    await page.waitForFunction(() => window.__code && window.__code.now() && window.__code.now().view, null, { timeout: 20000 });
    await page.evaluate(() => { const v = window.__code.now().view; v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: "def helper():\n    return zebracount(42)\n" }, userEvent: "input.type" }); });
    await page.waitForTimeout(2500);
    await page.evaluate(() => (window.__saving || []).forEach((f) => { try { f(); } catch (e) { /* nothing waiting */ } }));
    const pal = page.locator(".pal");
    let ok = false;
    for (let i = 0; i < 6 && !ok; i++) {
        await page.evaluate(() => { if (!document.querySelector(".pal")) window.__openPalette(); });
        await pal.locator("input").fill("zebra");
        ok = await pal.locator('.pal__k[data-k="code"]').first().isVisible().catch(() => false);
        if (!ok) { await page.waitForTimeout(1500); await page.keyboard.press("Escape"); }
    }
    await expect(pal.locator('.pal__k[data-k="fold"]').first()).toBeVisible({ timeout: 10000 });
    await expect(pal.locator(".pal__sec", { hasText: "Calendar folders and pages" })).toBeVisible();
    await expect(pal.locator(".pal__sec", { hasText: "Saved code" })).toBeVisible();
    const code = pal.locator(".pal__it--code").first();
    await expect(code).toBeVisible();
    await expect(code).toContainText("Line 2");
    await expect(code).toContainText("zebracount");
    await expectFits(page);
    await shots(page, testInfo, "search-groups");
    // the folder opens in the calendar
    await pal.locator('.pal__it:has(.pal__k[data-k="fold"])').first().click();
    await page.waitForFunction(() => /#cal=f\/fzebra01/.test(location.hash), null, { timeout: 10000 });
    await expect(page.locator(".cal")).toBeVisible({ timeout: 20000 });
    await page.evaluate(() => window.__calStore.docSet("notes", (c) => { const i = c.f.findIndex((x) => x.id === "fzebra01"); if (i >= 0) c.f[i] = { id: "fzebra01", t: Date.now(), del: 1 }; return c; }));
    expect(errors).toEqual([]);
});

test("practice log: a practised question lands on the day's timeline and the weekly review", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, PRACTICE);
    await page.waitForFunction(() => typeof window.__pracTest === "function" && window.__calStore && window.__calStore.ready());
    await page.evaluate(() => window.__pracTest(3));
    // a few seconds of real use on the page (the log counts only while you touch it)
    for (let i = 0; i < 13; i++) { await page.evaluate(() => window.dispatchEvent(new Event("scroll"))); await page.waitForTimeout(1000); }
    const now = await page.evaluate(() => window.__pracNow());
    expect(now && now.k).toBe("c");
    expect(now.a).toBeGreaterThanOrEqual(3);
    await page.evaluate(() => window.__pracFlush());
    const day = ymd(new Date()), m = day.slice(0, 7);
    await page.waitForFunction(async ([mm, dd]) => { const c = await window.__calStore.practice(mm); return !!(c.d[dd] || []).find((x) => !x.del && x.k === "c"); }, [m, day], { timeout: 10000 });
    // stored encrypted: the page's address is not in the saved value
    const raw = await page.evaluate((mm) => LS.getItem("calprac:" + mm) || "", m);
    expect(raw).toContain('"ct"');
    expect(raw).not.toContain("/locked/questions");
    // the weekly review counts it
    const mon = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
    await page.goto("about:blank");
    await page.goto("/locked/#cal=r/" + mon);
    await expect(page.locator(".cal-rv__tiles .cal-tile", { hasText: "Practice" })).toBeVisible({ timeout: 20000 });
    // the day's timeline shows it; a tap tells what it was and can take it off
    await page.goto("about:blank");
    await page.goto("/locked/#cal=d/" + day);
    const blk = page.locator(".cal-tl__p").first();
    await expect(blk).toBeVisible({ timeout: 20000 });
    await expect(blk).toHaveAttribute("aria-label", /Practised/);
    await expectFits(page);
    await shots(page, testInfo, "practice-timeline");
    await blk.click();
    const dlg = page.locator(".cal-dlg--pr");
    await expect(dlg).toBeVisible();
    await expect(dlg.locator(".cal-prf__go")).toHaveAttribute("href", /\/locked\/questions\/#c=main\/0e2e000003/);
    await dlg.locator(".cal-pr-del").click();
    await expect(page.locator(".cal-tl__p")).toHaveCount(0);
    await page.waitForFunction(async ([mm, dd]) => { const c = await window.__calStore.practice(mm); return (c.d[dd] || []).every((x) => x.del); }, [m, day], { timeout: 10000 });
    expect(errors).toEqual([]);
});
