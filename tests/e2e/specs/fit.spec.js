const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

// Every page fits the screen exactly: no sideways scroll, nothing past the right edge, the page at scale 1, so a
// phone or tablet never opens a page wider than the screen and waits for the reader to zoom out (asked Dec 17, 2026,
// from a Galaxy Tab S8+). The header is checked at its fullest: the sync chip with its words, the music play button
// and the reading button shown, as on a library that has sync, music and a long page. Each project also tries the
// other common sizes of its kind: the Tab S8+ (876 x 1400 CSS px at the default display size), the Tab S8 (800 x 1280)
// and the S8+ at a larger display size (712 x 1139), phones at 412 and 360, desktops at 1440 and 1024.
// A failure prints the pages, sizes and the elements that reach past the edge ("FIT ...").
const SIZES = {
    "tab-portrait": [{ width: 876, height: 1400 }, { width: 800, height: 1280 }, { width: 712, height: 1139 }],
    "tab-landscape": [{ width: 1400, height: 876 }, { width: 1280, height: 800 }, { width: 1139, height: 712 }],
    phone: [{ width: 412, height: 915 }, { width: 360, height: 780 }],
    desktop: [{ width: 1440, height: 900 }, { width: 1024, height: 768 }],
};
const pad2 = (n) => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); };
const monday = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); };

// What reaches past the right edge (only the outermost of a run, not inside a box that scrolls or clips sideways,
// not fixed on the screen), and whether the header's own row fits
function measure() {
    const W = document.documentElement.clientWidth;
    const name = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/).slice(0, 3).join(".") : "");
    const free = (e) => {
        for (let p = e; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
            const cs = getComputedStyle(p);
            if (cs.position === "fixed") return false;
            if (p !== e && cs.overflowX !== "visible") return false;
        }
        return true;
    };
    const bad = [];
    const seen = new Set();
    for (const e of document.body.querySelectorAll("*")) {
        const r = e.getBoundingClientRect();
        if (!r.width || !r.height || r.right <= W + 1) continue;
        if (!free(e)) continue;
        let p = e.parentElement, inside = false;
        for (; p; p = p.parentElement) if (seen.has(p)) { inside = true; break; }
        seen.add(e);
        if (!inside) bad.push(name(e) + " right=" + Math.round(r.right));
        if (bad.length >= 8) break;
    }
    const inner = document.querySelector(".site-header__inner"), nav = document.querySelector(".site-nav");
    let head = null;
    if (inner && nav) {
        const edge = inner.getBoundingClientRect().right - (parseFloat(getComputedStyle(inner).paddingRight) || 0) + 1;
        const kids = [...nav.children].filter((k) => k.getClientRects().length).map((k) => Math.round(k.getBoundingClientRect().right));
        head = { navRight: Math.round(nav.getBoundingClientRect().right), edge: Math.round(edge), scrolls: nav.scrollWidth > nav.clientWidth + 1, last: kids.length ? Math.max(...kids) : 0, fit: window.__headerFit ? window.__headerFit() : null };
        head.ok = head.navRight <= edge && W >= head.navRight;
    }
    return { W, iw: window.innerWidth, sw: document.documentElement.scrollWidth, scale: window.visualViewport ? window.visualViewport.scale : 1, bad, head };
}

// The header at its fullest: sync with its words, the music play button and the reading button
async function fullHeader(page) {
    await page.evaluate(() => {
        const sy = document.querySelector(".site-nav .sy-chip");
        if (sy) { sy.hidden = false; if (!sy.querySelector(".sy-chip__t")) sy.insertAdjacentHTML("beforeend", '<span class="sy-chip__t">Synced</span>'); }
        document.querySelectorAll(".site-nav .mu-chip__pp, .site-nav .rd-btn").forEach((b) => { b.hidden = false; });
        if (window.__headerFit) window.__headerFit();
    });
    await page.waitForTimeout(150);
}

async function check(page, testInfo, label, out) {
    await fullHeader(page);
    const m = await page.evaluate(measure);
    const ok = m.sw <= m.iw + 1 && m.bad.length === 0 && (!m.head || m.head.ok) && Math.abs(m.scale - 1) < 0.01;
    console.log(`FIT ${ok ? "ok" : "BAD"} ${testInfo.project.name} ${m.W} ${label} sw=${m.sw} iw=${m.iw} scale=${m.scale}` + (m.head ? ` head=${JSON.stringify(m.head)}` : "") + (m.bad.length ? " past-edge: " + m.bad.join(" | ") : ""));
    if (!ok) out.push(`${label} at ${m.W}: sw=${m.sw} ${m.bad.join(" | ")}${m.head && !m.head.ok ? " header " + JSON.stringify(m.head) : ""}`);
}

async function eachSize(page, testInfo, fn) {
    const out = [];
    for (const vs of SIZES[testInfo.project.name] || [page.viewportSize()]) {
        await page.setViewportSize(vs);
        await fn((label) => check(page, testInfo, label, out), vs);
    }
    expect(out, "pages wider than the screen").toEqual([]);
}

const settle = async (page) => { await page.waitForLoadState("domcontentloaded"); await page.waitForTimeout(700); };

test("blog pages fit every screen", async ({ page }, testInfo) => {
    test.setTimeout(240000);
    const errors = watchErrors(page);
    const pages = ["/", "/posts/", "/projects/", "/tldr/", "/tags/", "/about/", "/start/", "/posts/2026-12-15-htb-connected/"];
    await eachSize(page, testInfo, async (chk) => {
        for (const u of pages) { await page.goto(u); await settle(page); await chk(u); }
    });
    expect(errors.filter((e) => !/analytics|googletag/i.test(e))).toEqual([]);
});

test("library, notebook, book, chapter and cheat sheet fit every screen", async ({ page }, testInfo) => {
    test.setTimeout(300000);
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    const pages = ["/locked/", "/locked/test-notebook/", "/locked/test-book/", "/locked/test-book/01-chapter-1/", "/locked/cheatsheet/"];
    await eachSize(page, testInfo, async (chk) => {
        for (const u of pages) {
            await page.goto(u);
            await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
            await settle(page);
            await chk(u);
        }
    });
    expect(errors).toEqual([]);
});

test("question bank and Speaking Lab fit every screen", async ({ page }, testInfo) => {
    test.setTimeout(300000);
    const errors = watchErrors(page);
    await unlock(page, "/locked/questions/");
    const pages = ["/locked/questions/", "/locked/questions/#s=main", "/locked/questions/#q=0e2e000001", "/locked/questions/#k=main", "/locked/speaking/"];
    await eachSize(page, testInfo, async (chk) => {
        for (const u of pages) {
            await page.goto("about:blank");
            await page.goto(u);
            await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
            await page.waitForTimeout(1200);
            await chk(u);
        }
    });
    expect(errors).toEqual([]);
});

test("calendar views fit every screen, with the weather on", async ({ page }, testInfo) => {
    test.setTimeout(300000);
    const errors = watchErrors(page);
    // A made-up forecast for a set city (nothing leaves the test)
    await page.route(/https:\/\/(api|air-quality-api)\.open-meteo\.com\/.*/, (r) => {
        const d0 = new Date(); d0.setUTCHours(0, 0, 0, 0);
        const t0 = d0.getTime() / 1000, aq = /air-quality/.test(r.request().url());
        const H = { time: [], temperature_2m: [], precipitation_probability: [], weather_code: [], wind_gusts_10m: [], uv_index: [], is_day: [], us_aqi: [] };
        for (let i = 0; i < 16 * 24; i++) { const h = i % 24; H.time.push(t0 + i * 3600); H.temperature_2m.push(25 + (h > 9 && h < 16 ? 4 : 0)); H.precipitation_probability.push(20); H.weather_code.push(3); H.wind_gusts_10m.push(20); H.uv_index.push(h > 9 && h < 16 ? 7 : 0); H.is_day.push(h >= 6 && h <= 17 ? 1 : 0); H.us_aqi.push(74); }
        const D = { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [], sunrise: [], sunset: [], precipitation_sum: [], precipitation_probability_max: [], wind_gusts_10m_max: [], uv_index_max: [] };
        for (let i = 0; i < 16; i++) { const t = t0 + i * 86400; D.time.push(t); D.weather_code.push(3); D.temperature_2m_max.push(30); D.temperature_2m_min.push(25); D.sunrise.push(t + 6 * 3600 + 18 * 60); D.sunset.push(t + 17 * 3600 + 52 * 60); D.precipitation_sum.push(0); D.precipitation_probability_max.push(21); D.wind_gusts_10m_max.push(20); D.uv_index_max.push(7); }
        const body = aq ? { current: { us_aqi: 74, pm2_5: 37, pm10: 50 }, hourly: { time: H.time.slice(0, 120), us_aqi: H.us_aqi.slice(0, 120) } }
            : { timezone: "UTC", utc_offset_seconds: 0, current: { temperature_2m: 25, apparent_temperature: 28, relative_humidity_2m: 81, weather_code: 3, is_day: 1, wind_speed_10m: 11 }, hourly: H, daily: D };
        r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    });
    await unlock(page, "/locked/");
    await page.evaluate(() => localStorage.setItem("wx-set", JSON.stringify({ on: true, unit: "c", warn: false, city: { lat: 45.75, lon: 4.85, n: "Lyon, France" } })));
    const views = ["#cal=d/" + today(), "#cal=w/" + monday(), "#cal=m/" + today().slice(0, 7), "#cal=y/" + today().slice(0, 4), "#cal=f", "#cal=r/" + monday()];
    await eachSize(page, testInfo, async (chk) => {
        for (const h of views) {
            await page.goto("about:blank");
            await page.goto("/locked/" + h);
            await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
            await page.waitForTimeout(1200);
            await chk(h);
        }
    });
    expect(errors).toEqual([]);
});

test("the header folds to fit, and comes back when there is room", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    const vs = page.viewportSize();
    // squeeze: many extra buttons in the header (as a narrow split screen would)
    await page.evaluate(() => {
        const nav = document.querySelector(".site-nav");
        for (let i = 0; i < 6; i++) { const b = document.createElement("button"); b.className = "theme-toggle hf-test"; b.textContent = String(i); nav.insertBefore(b, nav.lastElementChild); }
    });
    await page.waitForTimeout(300);
    let m = await page.evaluate(measure);
    console.log("FIT squeeze " + testInfo.project.name + " " + JSON.stringify(m.head));
    expect(m.head.ok, "the header row stays inside the screen").toBe(true);
    expect(m.sw).toBeLessThanOrEqual(m.iw + 1);
    // the extra buttons go: the header unfolds again as far as it fits
    await page.evaluate(() => document.querySelectorAll(".hf-test").forEach((b) => b.remove()));
    await page.waitForTimeout(300);
    const after = await page.evaluate(measure);
    console.log("FIT unsqueeze " + testInfo.project.name + " " + JSON.stringify(after.head));
    expect(after.head.ok).toBe(true);
    expect(after.head.fit.level).toBeLessThanOrEqual(m.head.fit.level);
    // on a wide desktop nothing needs folding
    if (vs.width >= 1440) expect(after.head.fit.level).toBe(0);
    // turning the tablet refits
    await page.setViewportSize({ width: vs.height, height: vs.width });
    await page.waitForTimeout(300);
    const turned = await page.evaluate(measure);
    expect(turned.head.ok).toBe(true);
    expect(turned.sw).toBeLessThanOrEqual(turned.iw + 1);
    expect(errors).toEqual([]);
});
