// Companies in the question bank (QUESTION-BANK.md "Companies"): the Companies tab lists every company, a company's
// page lists the questions it asked by round, a company chip on a card or a question's page opens that page, search
// suggests companies, My target can be set from a company's page, and an unknown company link explains itself.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

test("question bank: browse and filter by company", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/questions/#k=main");

    // The Companies tab: one card per company, each a link to its page
    await expect(page.locator(".qb-tabs a[aria-current=page]")).toHaveText("Companies");
    const rows = page.locator(".qb-corow");
    await expect(rows.first()).toBeVisible();
    const n = await rows.count();
    expect(n).toBeGreaterThan(0);
    const name = (await rows.first().locator(".qb-corow__name").textContent()).trim();

    // Find a company narrows the list; a name that is nowhere says so
    const find = page.locator(".qb-cos__bar .qb-search input");
    await find.fill(name.slice(0, 3));
    await expect(rows.first().locator(".qb-corow__name")).toContainText(name.slice(0, 3));
    await find.fill("zzzz no such company");
    await expect(page.locator(".qb-empty")).toContainText("No company by that name");
    await find.fill("");
    await expect(rows).toHaveCount(n);

    // A company's page: its name, its questions, each card naming it as the company on screen
    await rows.first().click();
    await expect(page).toHaveURL(/#k=main\/[a-z0-9-]+$/);
    await expect(page.locator(".qb-hero .qb-title")).toHaveText(name);
    const cards = page.locator(".qb-cogroups .qb-list > li");
    await expect(cards.first()).toBeVisible();
    await cards.first().locator(".qb-co__btn").click();
    await expect(cards.first().locator("a.qb-chip--co[aria-current=page]")).toHaveText(name);

    // Status filter: Nailed shows none on a fresh library, All brings them back
    const total = await cards.count();
    await page.locator(".qb-seg--status button[data-st=nailed]").click();
    await expect(page.locator(".qb-empty:not([hidden])")).toContainText("matches these filters");
    await page.locator(".qb-seg--status button[data-st=all]").click();
    await expect(cards).toHaveCount(total);

    // My target from the company page, seen on the rounds page
    const tBtn = page.locator(".qb-cotarget");
    await expect(tBtn).toHaveAttribute("aria-pressed", "false");
    await tBtn.click();
    await expect(tBtn).toHaveAttribute("aria-pressed", "true");
    await page.goto("/locked/questions/#s=main");
    await expect(page.locator(".qb-tgbtn")).toContainText("1 company");

    // Search on the rounds page suggests the company
    await page.locator(".qb > .qb-search input").fill(name);
    await expect(page.locator(".qb-cofound a.qb-chip--co").first()).toContainText(name);

    // A question's own page lists its companies as links (the search is cleared first: while it has words, the rounds hide)
    await page.locator(".qb > .qb-search input").fill("");
    const q = page.locator(".qb-round").first();
    await q.click();
    const first = page.locator(".qb-list > li").first();
    const qLink = first.locator("a[href^='#q=']").first();
    if (await qLink.count()) {
        await qLink.click();
        const co = page.locator(".qb-colinks a.qb-chip--co");
        if (await co.count()) {
            const label = (await co.first().textContent()).trim();
            await co.first().click();
            await expect(page.locator(".qb-hero .qb-title")).toHaveText(label);
        }
    }

    // An unknown company link
    await page.goto("/locked/questions/#k=main/no-such-company-here");
    await expect(page.locator(".qb-empty")).toContainText("No company with this link");
    await expect(page.locator(".qb-empty a.btn")).toHaveAttribute("href", "#k=main");

    expect(errors).toEqual([]);
});
