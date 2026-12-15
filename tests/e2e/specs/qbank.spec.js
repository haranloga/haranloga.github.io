const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

test("question bank: list, answer page, folding, diagram full screen and back", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/questions/");
    await expect(page.locator(".qb-round").first()).toBeVisible({ timeout: 20000 });
    await expectFits(page);
    await shots(page, testInfo, "qbank-home");
    await page.locator(".qb-search input, input[type=search]").first().fill("rate limiter");
    await expect(page.locator(".qb-results")).toContainText("Design a rate limiter");
    await shots(page, testInfo, "qbank-search");
    await page.goto("/locked/questions/#q=0e2e000001");
    await unlock(page, "/locked/questions/#q=0e2e000001");
    await expect(page.locator("[data-locked-content]")).toContainText("How the interviewer asks it");
    await expectFits(page);
    // The answer starts in the first screen: on a phone the parts begin in the top half, not two thirds down
    await page.evaluate(() => scrollTo(0, 0));
    const top = await page.locator(".qa-body").first().evaluate((e) => e.getBoundingClientRect().top / innerHeight);
    expect(top).toBeLessThan(testInfo.project.name === "phone" ? 0.6 : 0.75);
    await shots(page, testInfo, "qbank-answer");
    // Fold all / Open all
    const all = page.locator(".qa-tool", { hasText: /Fold all|Open all/ }).first();
    if (await all.count()) {
        const before = await all.textContent();
        await all.click();
        await expect(all).not.toHaveText(before);
        await all.click();
        if (/Open all/.test(await all.textContent())) await all.click(); // leave every part that can open, open
    }
    // Show the answer past the try-first gate, then the diagram
    const show = page.locator(".qa-gate button", { hasText: /Show the answer/ });
    if (await show.first().isVisible().catch(() => false)) await show.first().click();
    const svg = page.locator("figure svg").first();
    await svg.scrollIntoViewIfNeeded();
    await expect(svg).toBeVisible();
    await shots(page, testInfo, "qbank-diagram");
    // The caption keeps Ask AI and Full screen; Pick a part and Draw wait behind the more button
    const cap = page.locator("[data-qd] .qd-cap").first();
    if (await cap.locator(".qd-more").count()) {
        await expect(cap.locator(".qd-pick")).toBeHidden();
        await cap.locator(".qd-more").click();
        await expect(cap.locator(".qd-pick")).toBeVisible();
        await expect(cap.locator(".qd-draw")).toBeVisible();
        await cap.locator(".qd-draw").click();
        await cap.locator(".qd-more").click();
        await expect(cap.locator(".qd-draw")).toBeVisible(); // Done stays while drawing
        await cap.locator(".qd-draw").click();
        await expect(cap.locator(".qd-draw")).toBeHidden();
        // Labels quiz: the box words hide, a tap shows one
        await cap.locator(".qd-more").click();
        await cap.locator(".qd-quiz").click();
        const fig = page.locator("[data-qd]").first();
        await expect(fig).toHaveClass(/is-quiz/);
        const box = fig.locator("svg g.qd-n").first();
        await expect(box.locator("text").first()).toHaveCSS("visibility", "hidden");
        await box.dispatchEvent("click"); // an SVG group has no box of its own for a pointer click
        await expect(box.locator("text").first()).toHaveCSS("visibility", "visible");
        await expect(page.locator(".qd-stage")).toHaveCount(0); // the tap did not open full screen
        await cap.locator(".qd-quiz").click();
        await expect(fig).not.toHaveClass(/is-quiz/);
    }
    // Self-check picks are kept: pick one, reload, it is still picked
    const mc = page.locator("[data-mc]").first();
    if (await mc.count()) {
        await mc.scrollIntoViewIfNeeded();
        // a wrong pick offers a flashcard, which opens the card editor filled in
        await mc.locator(".qa-mc__b").nth(0).click();
        await expect(mc).toHaveClass(/is-wrong/);
        await mc.locator(".qa-mc__card").click();
        await expect(page.locator(".ced #ced-a")).not.toHaveValue("");
        await page.locator('.ced [data-act="save"]').click();
        await expect(page.locator(".ced")).toHaveCount(0, { timeout: 5000 });
        await page.locator(".qa-score__row .qa-tool", { hasText: "Try again" }).click();
        await mc.locator(".qa-mc__b").nth(1).click();
        await expect(mc).toHaveClass(/is-done/);
        await page.reload();
        await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
        await expect(page.locator("[data-mc]").first()).toHaveClass(/is-done/, { timeout: 10000 });
        await expect(page.locator(".qa-score").first()).toContainText("1 of 1 right");
    }
    expect(errors).toEqual([]);
});
