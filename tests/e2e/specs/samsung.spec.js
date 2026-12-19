// Samsung Internet (Samsung's own Android browser) and other browsers' own dark modes. The site does not sniff the
// browser, so this runs the main screens with Samsung Internet's name and the phone in dark mode, and with Chromium's
// own "darken websites" mode turned on (the same kind of recolouring Samsung Internet does): the light theme and a
// light drawing stay light, the color-scheme meta follows the theme, the library says once how to turn Samsung's
// recolouring off, Sketch Studio's menu fits its words on a touch screen, and every screen fits with larger text.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

const SAMSUNG = "Mozilla/5.0 (Linux; Android 14; SM-X806B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Safari/537.36";
test.use({ userAgent: SAMSUNG, colorScheme: "dark" });
const clean = (errs) => errs.filter((x) => !/unknown error occurred when fetching the script|Permissions policy violation: unload/.test(x));

// Chromium's own dark mode for pages, as a phone's "darken websites" setting turns it on
const autoDark = async (page, on) => {
    const s = await page.context().newCDPSession(page);
    await s.send("Emulation.setAutoDarkModeOverride", on ? { enabled: true } : {});
    return s;
};
// One screen pixel as painted (after any dark mode), read back through a canvas
const pixel = async (page, x, y) => {
    const b = await page.screenshot({ clip: { x, y, width: 2, height: 2 }, scale: "css" });
    return page.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.width; c.height = img.height;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2]];
    }, "data:image/png;base64," + b.toString("base64"));
};
const bright = (p) => (p[0] + p[1] + p[2]) / 3;

test("Samsung Internet in dark mode: the library says once how to stop its recolouring, and the theme tells the browser", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    // the color-scheme meta and the page's colour scheme follow the theme
    const scheme = () => page.evaluate(() => ({ meta: document.querySelector('meta[name="color-scheme"]').content, css: getComputedStyle(document.documentElement).colorScheme.split(" ").sort().join(" ") }));
    expect(await scheme()).toEqual({ meta: "dark", css: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
    await expect.poll(scheme).toEqual({ meta: "only light", css: "light only" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await expect.poll(scheme).toEqual({ meta: "dark", css: "dark" });
    // the tip, once per device
    const tip = page.locator(".lib-sxdark");
    await expect(tip).toBeVisible();
    await expect(tip).toContainText("Samsung Internet's dark mode");
    await expectFits(page);
    await shots(page, testInfo, "samsung-tip");
    await tip.locator("[data-sx]").click();
    await expect(tip).toHaveCount(0);
    await page.reload();
    await expect(page.locator(".lib-tools")).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(400);
    await expect(page.locator(".lib-sxdark")).toHaveCount(0);
    // ?theme= in the address picks the theme (the theme script's pattern had a stray control character)
    await page.goto("/?theme=light");
    expect(await page.evaluate(() => document.documentElement.getAttribute("data-theme"))).toBe("light");
    expect(await page.evaluate(() => document.querySelector('meta[name="color-scheme"]').content)).toBe("only light");
    expect(clean(errors)).toEqual([]);
});

test("not Samsung Internet, or a light phone: no tip", async ({ browser }) => {
    for (const o of [{ userAgent: SAMSUNG, colorScheme: "light" }, { colorScheme: "dark" }]) {
        const ctx = await browser.newContext(Object.assign({ baseURL: "http://localhost:8123" }, o));
        const page = await ctx.newPage();
        await unlock(page, "/locked/");
        await expect(page.locator(".lib-tools")).toBeVisible();
        await page.waitForTimeout(300);
        await expect(page.locator(".lib-sxdark")).toHaveCount(0);
        await ctx.close();
    }
});

test("a browser's own dark mode leaves the light theme and a light drawing light", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await page.evaluate(() => { try { localStorage.setItem("sx-dark-tip", "1"); } catch (e) {} });
    // the probe tells when the browser recolours (logged: how Chromium's own mode answers it)
    const before = await page.evaluate(() => window.__samsungDark.probe());
    expect(before, "no dark mode of the browser's own yet").toBe(false);
    await autoDark(page, true);
    console.log("SAMSUNG probe with the browser's dark mode:", await page.evaluate(() => window.__samsungDark.probe()));
    // the light theme: the page's background stays white
    await page.evaluate(() => { document.documentElement.setAttribute("data-theme", "light"); try { localStorage.setItem("theme", "light"); } catch (e) {} });
    await page.reload();
    await expect(page.locator(".lib-tools")).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(400);
    const vp = page.viewportSize();
    const bg = await pixel(page, 3, Math.round(vp.height / 2));
    console.log("SAMSUNG light page under the browser's dark mode:", bg.join(","));
    expect(bright(bg), "light theme kept light").toBeGreaterThan(200);
    await page.evaluate(() => { document.documentElement.setAttribute("data-theme", "dark"); try { localStorage.setItem("theme", "dark"); } catch (e) {} });
    // a light drawing in the dark site: its toolbar stays light like its canvas
    await page.evaluate(() => { location.hash = "sketch"; });
    await expect(page.locator(".sk-home")).toBeVisible({ timeout: 30000 });
    const head = page.locator(".sk-head__new");
    if (await head.isVisible()) await head.click(); else await page.locator('.sk-side [data-a="new"]').click();
    await page.locator(".sk-dlg .sk-in").fill("Perth shed");
    await page.locator('.sk-tpl[data-tpl="blank"]').click();
    await expect(page.locator(".sk-x .excalidraw")).toBeVisible({ timeout: 30000 });
    await page.waitForFunction(() => window.__sketch && window.__sketch.api && !!window.__sketch.api(), null, { timeout: 20000 });
    await page.evaluate(() => window.__sketch.api().updateScene({ appState: { theme: "light", viewBackgroundColor: "#ffffff" } }));
    await expect(page.locator(".sk-x .excalidraw.theme--dark")).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(await page.locator(".sk-x .excalidraw").evaluate((e) => getComputedStyle(e).colorScheme.split(" ").sort().join(" "))).toBe("light only");
    const isl = page.locator(".sk-x .App-toolbar, .sk-x .Island").first();
    const bb = await isl.boundingBox();
    const tb = await pixel(page, Math.round(bb.x + bb.width / 2), Math.round(bb.y + 2));
    console.log("SAMSUNG light drawing toolbar under the browser's dark mode:", tb.join(","));
    expect(bright(tb), "the light drawing's toolbar stays light").toBeGreaterThan(190);
    await autoDark(page, false);
    expect(clean(errors)).toEqual([]);
});

test("Sketch Studio on a tablet: the main menu fits its words, the tip line hides under it, no pull to reload", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await page.evaluate(() => { try { localStorage.setItem("sx-dark-tip", "1"); } catch (e) {} location.hash = "sketch"; });
    await expect(page.locator(".sk-home")).toBeVisible({ timeout: 30000 });
    const head = page.locator(".sk-head__new");
    if (await head.isVisible()) await head.click(); else await page.locator('.sk-side [data-a="new"]').click();
    await page.locator(".sk-dlg .sk-in").fill("London gate");
    await page.locator('.sk-tpl[data-tpl="blank"]').click();
    await expect(page.locator(".sk-x .excalidraw")).toBeVisible({ timeout: 30000 });
    await page.waitForFunction(() => window.__sketch && window.__sketch.api && !!window.__sketch.api(), null, { timeout: 20000 });
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY)).toBe("none");
    for (const theme of ["light", "dark"]) {
        await page.evaluate((t) => window.__sketch.api().updateScene({ appState: { theme: t } }), theme);
        await page.waitForTimeout(200);
        await page.locator('.sk-x [data-testid="main-menu-trigger"]').click();
        const menu = page.locator(".sk-x .dropdown-menu").first();
        await expect(menu).toBeVisible();
        await page.waitForTimeout(200);
        const m = await page.evaluate(() => {
            const menu = document.querySelector(".sk-x .dropdown-menu");
            const cut = [...menu.querySelectorAll(".dropdown-menu-item__text")].filter((t) => t.offsetParent && t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent.trim());
            const r = menu.getBoundingClientRect();
            const hint = document.querySelector(".sk-x .HintViewer");
            const keys = [...menu.querySelectorAll(".dropdown-menu-item__shortcut")];
            return { cut, right: r.right, bottom: r.bottom, w: innerWidth, h: innerHeight, hint: hint ? getComputedStyle(hint).visibility : "none", touchOnly: matchMedia("(hover: none) and (pointer: coarse)").matches, keysShown: keys.filter((k) => getComputedStyle(k).display !== "none").length, mobile: !!document.querySelector(".sk-x .dropdown-menu--mobile") };
        });
        console.log("SAMSUNG sketch menu", testInfo.project.name, theme, JSON.stringify(m));
        expect(m.cut, "menu items cut short").toEqual([]);
        expect(m.right).toBeLessThanOrEqual(m.w + 1);
        expect(m.bottom).toBeLessThanOrEqual(m.h + 1);
        expect(m.hint === "hidden" || m.hint === "none", "tip line hidden under the open menu").toBe(true);
        if (m.touchOnly) expect(m.keysShown, "no key shortcuts on a touch screen").toBe(0);
        await shots(page, testInfo, "samsung-sketch-menu-" + theme);
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
    }
    expect(clean(errors)).toEqual([]);
});

// The main screens with Samsung Internet's name, the browser's own dark mode on, and text one size larger
// (Samsung Internet's text size setting): no script error, nothing wider than the screen, the tab bar on screen.
const SCREENS = [
    ["home", "/", "main"],
    ["library", "/locked/", ".lib-tools"],
    ["month", "/locked/#cal=m/2026-12", ".cal"],
    ["week", "/locked/#cal=w/2026-12-14", ".cal"],
    ["day", "/locked/#cal=d/", ".cal"],
    ["folders", "/locked/#cal=f", ".cal"],
    ["sketches", "/locked/#sketch", ".sk-home"],
    ["questions", "/locked/questions/", "[data-locked-content]"],
    ["answer", "/locked/questions/#q=0e2e000001", "[data-locked-content]"],
    ["chapter", "/locked/test-book/01-chapter-1/", "[data-locked-content]"],
    ["notebook", "/locked/test-notebook/", "[data-locked-content]"],
    ["speaking", "/locked/speaking/", "[data-locked-content]"],
];
test("every main screen in Samsung Internet with its dark mode and larger text", async ({ page }, testInfo) => {
    test.setTimeout(240000);
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    await page.evaluate(() => { try { localStorage.setItem("sx-dark-tip", "1"); } catch (e) {} });
    await autoDark(page, true);
    const wide = [];
    for (const [name, url, sel] of SCREENS) {
        for (const big of [false, true]) {
            await page.goto("about:blank");
            await page.goto(url);
            await expect(page.locator(sel).first()).toBeVisible({ timeout: 30000 });
            if (big) await page.evaluate(() => { document.documentElement.style.fontSize = "20px"; });
            await page.waitForTimeout(700);
            const r = await page.evaluate(() => {
                const t = document.querySelector(".app-tabs");
                const tb = t && t.offsetParent ? t.getBoundingClientRect() : null;
                const cut = t ? [...t.querySelectorAll("a, button")].filter((a) => a.offsetParent && a.scrollWidth > a.clientWidth + 2).map((a) => (a.getAttribute("aria-label") || a.textContent).trim()) : [];
                return { sw: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight, tabs: tb && { top: tb.top, bottom: tb.bottom, left: tb.left, right: tb.right }, cut };
            });
            console.log("SAMSUNG screen", testInfo.project.name, name, big ? "text 125%" : "text 100%", JSON.stringify(r));
            if (r.sw > r.iw + 1) wide.push(`${name}${big ? " (larger text)" : ""}: ${r.sw} > ${r.iw}`);
            if (r.tabs) {
                expect(r.tabs.bottom, name + ": tab bar on screen").toBeLessThanOrEqual(r.ih + 1);
                expect(r.tabs.right, name + ": tab bar on screen").toBeLessThanOrEqual(r.iw + 1);
            }
            if (!big) await shots(page, testInfo, "samsung-" + name);
        }
    }
    expect(wide, "screens wider than the screen").toEqual([]);
    expect(clean(errors)).toEqual([]);
});
