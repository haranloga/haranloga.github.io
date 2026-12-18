// A tap on a note card on a diagram shows what the note is about (qbank.js noteFocus): every part it names lights up,
// even one named only in the folded Read more text, with a line from the note to each, and the rest of the diagram
// dims. A second tap, a tap elsewhere or Esc lets go; a note that names no part says so and dims nothing; Read more
// still folds and unfolds the note and keeps the light; full screen starts unlit.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, shots } = require("./helpers");

const ANSWER = "/locked/questions/#q=0e2e000001";

test("diagram note: a tap shows the parts it is about", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, ANSWER);
    await expect(page.locator("[data-locked-content]")).toContainText("How the interviewer asks it");
    const show = page.locator(".qa-gate button", { hasText: /Show the answer/ });
    if (await show.first().isVisible().catch(() => false)) await show.first().click();
    const svg = page.locator(".qd-fig .qd-scroll svg").first();
    await expect(svg).toBeVisible();

    // Two notes: one naming four parts (Queue only in the folded points), one naming none
    const ids = await page.evaluate(async () => {
        const ink = document.querySelector(".qd-fig").__ink;
        const a = ink.addNote("The API service reads from the Cache first and falls back to the Database when it misses.\n\n- Owner: the platform team\n- Scope: every read\n- Retry: twice\n- Expiry: 5 minutes\n- Limits: per key\n- Queue: writes go to the Queue later\n- Alerts: on errors\n- Logs: kept 30 days", "fg", "");
        const b = ink.addNote("Just a general thought with no names in it.", "fg", "");
        return [a, b];
    });
    // both notes saved and drawn before anything is tapped
    await page.waitForFunction((ids) => { const f = document.querySelector(".qd-fig"); return f.__ink.saved() !== "saving" && ids.every((id) => f.querySelector(`.qd-scroll svg g.qd-ink-n[data-id="${id}"] .qd-ink-nb`)); }, ids);
    const state = () => svg.evaluate((s) => ({ nf: s.__nf || "", dim: s.classList.contains("qd-nfocus"), hot: [...new Set([...s.querySelectorAll(".qd-nfhot")].map((e) => e.getAttribute("data-qp")))].sort(), links: s.querySelectorAll(".qd-ink-flink").length, full: !!document.querySelector(".qd-view") }));
    // A click on the card's empty right margin, halfway down (not on a part's name: a tap there lights only that part),
    // brought into view inside the diagram's scroller first
    const tapNote = async (id) => {
        const box = page.locator(`.qd-fig .qd-scroll svg g.qd-ink-n[data-id="${id}"] .qd-ink-nb`);
        // instant scrolls (the page scrolls smoothly, and a box measured mid-scroll sends the click elsewhere), then a frame
        await box.evaluate(async (b) => {
            const sc = b.closest(".qd-scroll"), r = b.getBoundingClientRect(), sr = sc.getBoundingClientRect();
            sc.scrollTo({ left: sc.scrollLeft + r.left - sr.left - 10, behavior: "instant" });
            const r2 = b.getBoundingClientRect();
            window.scrollTo({ top: window.scrollY + r2.top + r2.height / 2 - innerHeight / 2, behavior: "instant" });
            await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        });
        const r = await box.boundingBox();
        await page.mouse.click(r.x + r.width - 6, r.y + r.height * 0.5);
        await page.waitForTimeout(250);
    };

    await tapNote(ids[0]);
    let s = await state();
    expect(s.nf).toBe(ids[0]);
    expect(s.dim).toBe(true);
    expect(s.hot.map((x) => x.replace(/ \(.*$/, ""))).toEqual(["Box: API service", "Box: Cache", "Box: Database", "Box: Queue"]);
    expect(s.links).toBe(4);
    expect(s.full).toBe(false); // the tap opened nothing
    await shots(page, testInfo, "notelink-lit");

    // Read more unfolds the note and the parts stay lit
    const more = page.locator(`.qd-fig .qd-scroll svg g.qd-ink-n[data-id="${ids[0]}"] .qd-ink-more`);
    await more.evaluate((m) => m.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    await page.waitForTimeout(250);
    await expect(more).toContainText("Show less");
    s = await state();
    expect(s.nf).toBe(ids[0]);
    expect(s.links).toBe(4);

    // a second tap lets go
    await tapNote(ids[0]);
    s = await state();
    expect(s.nf).toBe("");
    expect(s.dim).toBe(false);
    expect(s.links).toBe(0);

    // a note naming no part: nothing dims
    await tapNote(ids[1]);
    s = await state();
    expect(s.dim).toBe(false);
    expect(s.hot).toEqual([]);

    // Esc lets go
    await tapNote(ids[0]);
    expect((await state()).dim).toBe(true);
    await page.locator(`.qd-fig .qd-scroll svg g.qd-ink-n[data-id="${ids[0]}"]`).focus();
    await page.keyboard.press("Escape");
    expect((await state()).dim).toBe(false);

    // Lit on the page (Enter on the focused note, as with a keyboard), full screen still starts unlit
    await page.locator(`.qd-fig .qd-scroll svg g.qd-ink-n[data-id="${ids[0]}"]`).focus();
    await page.keyboard.press("Enter");
    expect((await state()).nf).toBe(ids[0]);
    expect((await state()).full).toBe(false);
    // (a click in the page: on a phone the note's reader card may sit over the button)
    await page.locator(".qd-fig [data-qd-full]").first().evaluate((b) => b.click());
    await expect(page.locator(".qd-view")).toBeVisible();
    const copy = await page.locator(".qd-view svg").first().evaluate((c) => ({ dim: c.classList.contains("qd-nfocus"), hot: c.querySelectorAll(".qd-hot").length }));
    expect(copy).toEqual({ dim: false, hot: 0 });
    expect(errors).toEqual([]);
});
