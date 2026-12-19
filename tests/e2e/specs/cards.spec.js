// The flashcard standard: cards that make you recall (commands and short code asked for, not shown), no cards made of
// folded mind maps, your own cards in Markdown with formatted code and pictures, live card checks in the editor,
// Browse > Needs work, Rewrite (the original is suspended, never deleted), and writing the answer before it shows.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

const openDeck = async (page) => {
    await page.locator(".locked__cards").click();
    const fc = page.locator(".fc");
    await expect(fc).toBeVisible();
    return fc;
};
const browseAll = async (fc) => {
    await fc.locator('[data-tab="browse"]').click();
    return fc.locator(".fc__row");
};
// Every card's text, from the deck the page would study (the same builder the deck uses)
const deckText = (page) => page.evaluate(() => window.__cardsFrom(document.querySelector("[data-locked-content]"), "").map((c) => ({ k: c.k, q: c.q, a: c.a })));

test("cards: recall prompts, no mind map card, formatted code", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    const cards = await deckText(page);
    expect(cards.some((c) => /markmap|Mind map/i.test(c.q + c.a)), "a folded mind map is not a card").toBe(false);
    const cmd = cards.find((c) => c.k === "cmd");
    expect(cmd.q, "the task is the question").toContain("Write the command for this");
    expect(cmd.q).toContain("Count the keys in the cache");
    expect(cmd.q, "the tool is a hint").toContain("redis-cli");
    expect(cmd.a, "the command is the answer").toContain("redis-cli DBSIZE");
    // A question that leans on the one before it shows that one as context; a "Revise" heading is no topic; a long,
    // explained command keeps the explain-it form; a blanked phrase of five words or more makes no fill-in
    const built = await page.evaluate(() => {
        const d = document.createElement("div");
        d.innerHTML = '<h2 id="revise">Revise</h2><details><summary>How does a bakery in Lyon keep its dough cold overnight?</summary><p>In a walk-in fridge at four degrees.</p></details><details><summary>Why does that method use less flour?</summary><p>Cold dough sticks less, so less flour goes on the bench.</p></details>'
            + '<h2 id="run">Run</h2><pre><code class="language-bash"># Fetch the Perth forecast as JSON from https://example.test/weather with a key in the header\ncurl -H "X-Key: demo" -H "Accept: application/json" https://example.test/weather?city=perth</code></pre>'
            + '<p>Some bakers save time by <strong>proving the dough in a warm oven</strong> and skipping the cold rest.</p>';
        return window.__cardsFrom(d, "02 · Bread at scale").map((c) => ({ k: c.k, q: c.q, where: c.where, ctx: c.ctx || "" }));
    });
    const lean = built.find((c) => /that method/.test(c.q));
    expect(lean.ctx).toContain("How does a bakery in Lyon");
    expect(lean.where).toBe("02 · Bread at scale");
    expect(built.find((c) => c.k === "cmd").q).toContain("What does this command do?");
    expect(built.some((c) => c.k === "cloze"), "no fill-in for a long phrase").toBe(false);
    // The command card in the study screen: the answer is a coloured code block on the card face
    const fc = await openDeck(page);
    const rows = await browseAll(fc);
    await expect(rows.filter({ hasText: "Write the command for this" })).toHaveCount(1);
    await fc.locator('[data-tab="study"]').click();
    await fc.locator('[data-do="all"]').click();
    for (let k = 0; k < 12; k++) {
        if (await fc.locator(".fc__q", { hasText: "Write the command" }).count()) break;
        await fc.locator('[data-do="show"]').click();
        await fc.locator('[data-do="r3"]').click();
    }
    await expect(fc.locator(".fc__card .fc__q")).toContainText("Write the command");
    await shots(page, testInfo, "card-question");
    await fc.locator('[data-do="show"]').click();
    await expect(fc.locator(".fc__card .fc__side--a")).toHaveText("Answer");
    await expect(fc.locator(".fc__card .fc__a pre")).toContainText("redis-cli DBSIZE");
    expect(await fc.locator(".fc__card .fc__a pre").evaluate((x) => getComputedStyle(x).fontFamily), "set as code").toMatch(/mono/i);
    await expectFits(page);
    await shots(page, testInfo, "card-answer");
    // the four answers have their own colours, never the browser's grey
    const bg = await fc.locator('[data-do="r1"]').evaluate((b) => getComputedStyle(b).backgroundColor);
    expect(bg).not.toBe("rgb(239, 239, 239)");
    await fc.locator(".fc__x").click();
    expect(errors).toEqual([]);
});

test("cards: my own card in Markdown with code, checked as I type, edited in place", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    await page.evaluate(() => window.__cardEditor({ book: "test-notebook", qt: "", at: "", where: "Test notebook on caching" }));
    const ced = page.locator(".ced");
    await expect(ced).toBeVisible();
    await expect(ced.locator(".ced__tips summary")).toContainText("Card tips");
    // A weak card: the checks say why while typing
    await ced.locator("#ced-q").fill("What is LRU?");
    await ced.locator("#ced-a").fill("LRU");
    await expect(ced.locator(".ced__warn li").first()).toBeVisible();
    await expect(ced.locator(".ced__warn")).toContainText("definition");
    await expect(ced.locator(".ced__warn")).toContainText("gives the answer away");
    // A good card with code: the preview colours it and the checks go quiet
    await ced.locator("#ced-q").fill("Write a Python function that caches its last 128 results without writing the cache yourself.");
    await ced.locator("#ced-a").fill("Use the standard decorator:\n```python\nfrom functools import lru_cache\n\n@lru_cache(maxsize=128)\ndef f(n):\n    return n * 2\n```");
    await expect(ced.locator(".ced__pv .fc__a pre span").first()).toBeVisible();
    await expect(ced.locator(".ced__warn")).toBeHidden();
    await expectFits(page);
    await shots(page, testInfo, "card-editor");
    await ced.locator('[data-act="save"]').click();
    await expect(ced).toHaveCount(0);
    // Old cards saved as plain text that is plainly code show as code too
    const id = await page.evaluate(async () => {
        const c = await window.__customCards("test-notebook");
        return c.length ? c[0].id : "";
    });
    expect(id).not.toBe("");
    const fc = await openDeck(page);
    const rows = await browseAll(fc);
    const mine = rows.filter({ hasText: "caches its last 128 results" });
    await expect(mine).toHaveCount(1);
    await expect(mine.locator('[data-rowdo="fix"]')).toHaveText("Edit");
    // Edit in place keeps the card (same id) and changes its text
    await mine.locator('[data-rowdo="fix"]').click();
    await expect(ced).toBeVisible();
    await expect(ced.locator("h2")).toHaveText("Edit card");
    await ced.locator("#ced-q").fill("Write a Python function that keeps its last 128 results, using the standard library.");
    await ced.locator('[data-act="save"]').click();
    await expect(ced).toHaveCount(0);
    await expect(fc.locator(".fc__row", { hasText: "keeps its last 128 results" })).toHaveCount(1);
    const after = await page.evaluate(async () => (await window.__customCards("test-notebook")).map((c) => c.id));
    expect(after).toEqual([id]);
    await fc.locator(".fc__x").click();
    expect(errors).toEqual([]);
});

test("cards: Needs work, Rewrite sets the original aside, write the answer first", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/test-notebook/");
    // A card that falls short, saved straight into my cards
    await page.evaluate(() => window.__cardEditor({ book: "test-notebook", qt: "What is a cache?", at: "A cache", where: "Test notebook on caching" }));
    await page.locator('.ced [data-act="save"]').click();
    await expect(page.locator(".ced")).toHaveCount(0);
    const fc = await openDeck(page);
    await expect(fc.locator(".fc__needs")).toBeVisible();
    await fc.locator("[data-needs]").click();
    await expect(fc.locator("[data-bf]")).toHaveValue("needs");
    const weak = fc.locator(".fc__row", { hasText: "What is a cache?" });
    await expect(weak).toHaveCount(1);
    await expect(weak.locator(".fc__iss")).toContainText("definition");
    await expectFits(page);
    await shots(page, testInfo, "cards-needs-work");
    // Rewrite a card made from the notes: the new one is mine, the original is suspended (not gone)
    await fc.locator("[data-bf]").selectOption("all");
    const gen = fc.locator(".fc__row", { hasText: "write-through" });
    await gen.locator('[data-rowdo="fix"]').click();
    const ced = page.locator(".ced");
    await expect(ced.locator("h2")).toHaveText("Rewrite this card");
    await expect(ced.locator("#ced-q")).toHaveValue(/write-through/);
    await expect(ced.locator("#ced-a")).not.toHaveValue("");
    await ced.locator("#ced-q").fill("Two writers update the same key through a write-through cache. How can the cache end up stale, and what prevents it?");
    await ced.locator('[data-act="save"]').click();
    await expect(ced).toHaveCount(0);
    await expect(fc.locator(".fc__row", { hasText: "Two writers update the same key" })).toHaveCount(1);
    const orig = fc.locator(".fc__row", { hasText: "Why can a write-through cache" });
    await expect(orig).toHaveCount(1);
    await expect(orig).toContainText("Suspended");
    await orig.locator('[data-rowdo="sus"]').click(); // and it comes back
    await expect(fc.locator(".fc__row", { hasText: "Why can a write-through cache" })).not.toContainText("Suspended");
    // Write the answer before it shows
    await fc.locator('[data-tab="settings"]').click();
    await fc.locator('[data-setb="write"]').check();
    await fc.locator('[data-tab="study"]').click();
    await fc.locator('[data-do="all"]').click();
    const box = fc.locator(".fc__mine");
    await expect(box).toBeVisible();
    await box.fill("my own try");
    await fc.locator('[data-do="show"]').click();
    await expect(fc.locator(".fc__yours")).toContainText("my own try");
    await shots(page, testInfo, "card-written-answer");
    await fc.locator('[data-do="r3"]').click();
    await expect(fc.locator(".fc__mine")).toHaveValue("");
    await fc.locator(".fc__x").click();
    expect(errors).toEqual([]);
});
