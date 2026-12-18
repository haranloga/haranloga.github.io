const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// Ask AI answers saved on the page: an answer asked from inside a saved AI note goes right below that note, later ones
// below the earlier ones; a note can be moved with Move (tap the place) or by dragging its handle, and the place stays
// after a reload. The AI is a stand-in here (a Gemini key only): Gemini 3.8 Flash is busy once (503), so it is not asked
// again and Gemini 3.6 Flash answers, and the answer says which model wrote it.
const GEM = "AIzaTestKeyForBrowserTests0123456789";
let n = 0;
async function fakeAi(page, seen) {
    await page.route(/generativelanguage\.googleapis\.com/, async (route) => {
        const url = route.request().url();
        // a request for a note's title (sent by itself after a note is added) gets a title, and is counted on its own
        if (/Write a short title/.test(route.request().postData() || "")) {
            (seen.titles = seen.titles || []).push(url);
            const body = "data: " + JSON.stringify({ candidates: [{ content: { parts: [{ text: seen.title || '"Caching Hot Data Near Readers."' }] } }] }) + "\r\n\r\n";
            return route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body });
        }
        seen.push(url.replace(/\?.*$/, "").split("/models/")[1]);
        if (/gemini-3\.8-flash/.test(url) && !seen.busy) { seen.busy = true; return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: 503, message: "The model is overloaded.", status: "UNAVAILABLE" } }) }); }
        n++;
        const text = "Answer " + n + ": a cache keeps hot data near the reader, so most reads never reach the database.";
        const body = "data: " + JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }) + "\r\n\r\n";
        return route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body });
    });
}
// Selects words inside an element, as a person would, and opens Ask AI from the toolbar
async function askAbout(page, sel, words) {
    await page.evaluate(({ sel, words }) => {
        const host = [...document.querySelectorAll(sel)].find((x) => x.textContent.includes(words));
        if (!host) throw new Error("no element has: " + words);
        // the words can run across several text nodes (a glossary term is its own span)
        const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
        const nodes = [];
        let t, all = "";
        while ((t = w.nextNode())) { nodes.push([t, all.length]); all += t.data; }
        const i = all.indexOf(words);
        if (i < 0) throw new Error("words not found: " + words);
        const at = (k) => { for (let j = nodes.length - 1; j >= 0; j--) if (nodes[j][1] <= k) return [nodes[j][0], k - nodes[j][1]]; return [nodes[0][0], 0]; };
        const a = at(i), b = at(i + words.length);
        const r = document.createRange(); r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    }, { sel, words });
    const btn = page.locator('.hl-tool [data-act="ai"]');
    await expect(btn).toBeVisible();
    await btn.click();
}
async function sendAndAdd(page) {
    const card = page.locator(".ai-card");
    await expect(card).toBeVisible();
    if (await card.locator("#ai-k").isVisible()) { await card.locator("#ai-k").fill(GEM); await card.locator('[data-act="savekey"]').click(); }
    const before = await card.locator(".ai-ans").count();
    await card.locator('[data-act="own"]').click();
    await expect(card.locator(".ai-ans")).toHaveCount(before + 1, { timeout: 15000 });
    await expect(card.locator('[data-act="below"]')).toBeEnabled();
    await card.locator('[data-act="below"]').click();
    await expect(card).toBeHidden();
}
const order = (page) => page.evaluate(() => [...document.querySelectorAll("[data-locked-content] .hl-ai")].map((a) => ({ id: a.dataset.for, txt: a.querySelector(".hl-ai__b").textContent.trim().slice(0, 9), prev: (a.previousElementSibling && !a.previousElementSibling.matches(".hl-ai") ? a.previousElementSibling.textContent.trim().slice(0, 22) : "") })));

test("AI notes: answers from a note go below it in order, and notes move by Move and by drag, kept after reload", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const seen = [];
    n = 0;
    await fakeAi(page, seen);
    await unlock(page, "/locked/test-notebook/");
    // 1. a note under the first paragraph: Gemini 3.8 Flash is busy, asked only once, and Gemini 3.6 Flash answers
    await askAbout(page, "[data-locked-content] p", "A cache keeps hot data");
    await sendAndAdd(page);
    expect(seen.filter((u) => /gemini-3\.8-flash/.test(u)).length).toBe(1);
    expect(seen.filter((u) => /gemini-3\.6-flash/.test(u)).length).toBe(1);
    const first = page.locator("[data-locked-content] .hl-ai").first();
    await expect(first).toContainText("Answer 1");
    // 2 and 3: asked from inside that note, each goes below it, the later one below the earlier one
    await askAbout(page, "[data-locked-content] .hl-ai .hl-ai__b", "hot data near");
    await sendAndAdd(page);
    await askAbout(page, "[data-locked-content] .hl-ai .hl-ai__b", "Answer 1");
    await sendAndAdd(page);
    let o = await order(page);
    expect(o.map((x) => x.txt)).toEqual(["Answer 1:", "Answer 2:", "Answer 3:"]);
    expect(o[0].prev).toContain("A cache keeps hot data");
    await page.waitForTimeout(400);
    await shots(page, testInfo, "ai-notes-stack");
    // Move: the third note goes under the Eviction paragraph
    const third = page.locator(`.hl-ai[data-for="${o[2].id}"]`);
    await third.locator(".hl-ai__more").click();
    await third.locator('[data-n="move"]').click();
    await expect(page.locator(".ai-movebar")).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/ai-moving/);
    await page.locator("[data-locked-content] p", { hasText: "When memory is full" }).click();
    await expect(page.locator(".ai-movebar")).toHaveCount(0);
    o = await order(page);
    expect(o.map((x) => x.txt)).toEqual(["Answer 1:", "Answer 2:", "Answer 3:"]);
    expect(o[2].prev).toContain("When memory is full");
    // Drag: the second note's handle onto the second paragraph
    const second = page.locator(`.hl-ai[data-for="${o[1].id}"]`);
    await second.scrollIntoViewIfNeeded();
    const g = await second.locator(".hl-ai__grip").boundingBox();
    const target = page.locator("[data-locked-content] p", { hasText: "Each request checks the counter" });
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + 20, g.y + 20, { steps: 4 });
    const tb = await target.boundingBox();
    await page.mouse.move(tb.x + 40, tb.y + tb.height / 2, { steps: 10 });
    await expect(page.locator(".ai-dropline")).toBeVisible();
    await page.mouse.up();
    await expect(page.locator(".ai-dropline")).toHaveCount(0);
    o = await order(page);
    const byTxt = Object.fromEntries(o.map((x) => [x.txt, x]));
    expect(byTxt["Answer 2:"].prev).toContain("Each request checks");
    expect(byTxt["Answer 1:"].prev).toContain("A cache keeps hot data");
    expect(byTxt["Answer 3:"].prev).toContain("When memory is full");
    await expectFits(page);
    // kept encrypted, and in the same places after a reload
    const raw = await page.evaluate(() => JSON.stringify(typeof LS !== "undefined" ? LS.getItem("hl:/locked/test-notebook/") : localStorage.getItem("hl:/locked/test-notebook/")));
    expect(raw).toContain("ct");
    expect(raw).not.toMatch(/Answer 2|hot data/);
    await page.waitForTimeout(600);
    await unlock(page, "/locked/test-notebook/");
    await expect(page.locator("[data-locked-content] .hl-ai")).toHaveCount(3);
    const o2 = Object.fromEntries((await order(page)).map((x) => [x.txt, x]));
    expect(o2["Answer 2:"].prev).toContain("Each request checks");
    expect(o2["Answer 3:"].prev).toContain("When memory is full");
    await shots(page, testInfo, "ai-notes-moved");
    expect(errors).toEqual([]);
});

// Each AI note gets a short title from the AI (cleaned of quotes and a full stop) above the text it is about, which
// shrinks to one muted line; code shows in the code font. Rename sets your own title, kept after a reload, and an empty
// Rename asks the AI again. With no answer for the title, the text it is about stays the heading.
test("AI notes: a short title from the AI, and Rename", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const seen = [];
    n = 0;
    await fakeAi(page, seen);
    await unlock(page, "/locked/test-notebook/");
    await askAbout(page, "[data-locked-content] p", "A cache keeps hot data");
    await sendAndAdd(page);
    const note = page.locator("[data-locked-content] .hl-ai").first();
    // before the title: the text it is about is the heading
    await expect(note.locator(".hl-ai__src.is-main")).toContainText("A cache keeps hot data");
    await expect(note.locator(".hl-ai__tt")).toHaveText("Caching Hot Data Near Readers", { timeout: 15000 });
    await expect(note.locator(".hl-ai__src")).not.toHaveClass(/is-main/);
    await expect(note.locator(".hl-ai__src")).toContainText("A cache keeps hot data");
    expect(seen.titles.length).toBe(1);
    await page.waitForTimeout(400);
    await shots(page, testInfo, "ai-note-title");
    // Rename: your own title, kept after a reload, and not named again
    page.once("dialog", (d) => d.accept("My cache note"));
    await note.locator(".hl-ai__more").click();
    await note.locator('[data-n="name"]').click();
    await expect(note.locator(".hl-ai__tt")).toHaveText("My cache note");
    await page.waitForTimeout(600);
    await page.reload();
    await expect(page.locator("[data-locked-content] .hl-ai .hl-ai__tt").first()).toHaveText("My cache note", { timeout: 15000 });
    await page.waitForTimeout(2000);
    expect(seen.titles.length).toBe(1);
    // an empty Rename asks the AI again
    seen.title = "Why Caches Cut Database Reads";
    const again = page.locator("[data-locked-content] .hl-ai").first();
    page.once("dialog", (d) => d.accept(""));
    await again.locator(".hl-ai__more").click();
    await again.locator('[data-n="name"]').click();
    await expect(again.locator(".hl-ai__tt")).toHaveText("Why Caches Cut Database Reads", { timeout: 15000 });
    // a heading of code: one line in the code font
    const code = await page.evaluate(() => { const d = document.createElement("div"); d.className = "hl-ai"; d.innerHTML = '<div class="hl-ai__h"><p class="hl-ai__src is-code is-main">if (auth.startsWith("Basic ")) { String decoded = new String(Base64.getDecoder().decode(auth.substring(6))); userId = decoded.split(":")[0]; }</p></div>'; document.querySelector("[data-locked-content]").appendChild(d); const p = d.querySelector("p"), cs = getComputedStyle(p), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5; const r = { h: p.getBoundingClientRect().height, lh, mono: /mono/i.test(cs.fontFamily) }; d.remove(); return r; });
    expect(code.mono).toBe(true);
    expect(code.h).toBeLessThan(code.lh * 1.6);
    expect(errors).toEqual([]);
});
