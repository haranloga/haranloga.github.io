// Shared steps for the browser tests
const { expect } = require("@playwright/test");
const path = require("path");
const fs = require("fs");
const PASSWORD = require("../test-password.cjs");

// Fails the test on any script error on the page
function watchErrors(page) {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e && e.stack || e)));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR|favicon|404/.test(m.text())) errors.push("console: " + m.text()); });
    return errors;
}

// Open a locked page and unlock it (kept for 7 days in this browser context, so later pages open by themselves)
async function unlock(page, url, opts = {}) {
    await page.goto(url);
    const form = page.locator("[data-locked-form]");
    const content = page.locator("[data-locked-content]");
    await page.waitForFunction(() => {
        const c = document.querySelector("[data-locked-content]"), f = document.querySelector("[data-locked-form]");
        const r = document.querySelector(".locked");
        return (c && !c.hidden) || (f && !f.hidden && !(r && r.classList.contains("is-resuming")));
    });
    if (await content.isHidden()) {
        const keep = page.locator(".locked__remember select");
        if (await keep.count()) await keep.selectOption(opts.keep || "7");
        await page.fill("#locked-pw", opts.password || PASSWORD);
        await form.locator('button[type="submit"]').click();
    }
    await expect(content).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(300);
}

// No sideways scrolling: the page fits the screen
async function expectFits(page) {
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    expect(w.sw, "page wider than the screen").toBeLessThanOrEqual(w.iw + 1);
}

// Screenshots for a person to look at (uploaded by the workflow), light and dark
async function shots(page, testInfo, name) {
    // Outside the results folder, which Playwright empties as tests and retries start
    const dir = process.env.SHOTS || "/tmp/pw-shots";
    fs.mkdirSync(path.join(dir, "thumbs"), { recursive: true });
    for (const theme of ["dark", "light"]) {
        await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(dir, `${testInfo.project.name}--${name}--${theme}.png`) });
        // A small copy for the log (the workflow prints these), at CSS pixel size
        await page.screenshot({ path: path.join(dir, "thumbs", `${testInfo.project.name}--${name}--${theme}.jpg`), type: "jpeg", quality: 38, scale: "css" });
    }
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
}

const isTouch = (testInfo) => !!testInfo.project.use.hasTouch;
module.exports = { PASSWORD, watchErrors, unlock, expectFits, shots, isTouch };
