const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, expectFits, shots } = require("./helpers");

// Weather in the calendar (Open-Meteo, answered here by a made-up forecast, so nothing leaves the test) and voice notes
// on the day page (a made-up microphone and a made-up speech-to-text, so nothing is recorded or sent).
test.use({ timezoneId: "UTC", geolocation: { latitude: 51.50735, longitude: -0.12776 }, permissions: ["geolocation"] });

const pad2 = (n) => String(n).padStart(2, "0");
const ymd = (d) => d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
const open = async (page, hash) => {
    if (!/\/locked\//.test(page.url())) await unlock(page, "/locked/");
    await page.goto("about:blank");
    await page.goto("/locked/" + hash);
    await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
    await expect(page.locator(".cal-body > *").first()).toBeVisible();
    await page.waitForTimeout(300);
};

// 16 days from today (UTC), every hour; a thunderstorm at 15:00 today and strong gusts today
function forecast() {
    const d0 = new Date(); d0.setUTCHours(0, 0, 0, 0);
    const t0 = d0.getTime() / 1000, H = { time: [], temperature_2m: [], precipitation_probability: [], weather_code: [], wind_gusts_10m: [], uv_index: [], is_day: [] };
    for (let i = 0; i < 16 * 24; i++) {
        const h = i % 24;
        H.time.push(t0 + i * 3600); H.temperature_2m.push(15 + Math.round(6 * Math.sin(((h - 9) / 24) * 2 * Math.PI))); H.precipitation_probability.push(i === 15 ? 80 : 10);
        H.weather_code.push(i === 15 ? 95 : h < 7 || h > 18 ? 0 : 2); H.wind_gusts_10m.push(i === 15 ? 72 : 20); H.uv_index.push(h > 9 && h < 16 ? 3 : 0); H.is_day.push(h >= 7 && h <= 17 ? 1 : 0);
    }
    const D = { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [], sunrise: [], sunset: [], precipitation_sum: [], precipitation_probability_max: [], wind_gusts_10m_max: [], uv_index_max: [] };
    for (let i = 0; i < 16; i++) {
        const t = t0 + i * 86400;
        D.time.push(t); D.weather_code.push(i === 0 ? 95 : 2); D.temperature_2m_max.push(21); D.temperature_2m_min.push(9);
        D.sunrise.push(t + 7 * 3600 + 15 * 60); D.sunset.push(t + 17 * 3600 + 40 * 60); D.precipitation_sum.push(i === 0 ? 4 : 0); D.precipitation_probability_max.push(i === 0 ? 80 : 10);
        D.wind_gusts_10m_max.push(i === 0 ? 72 : 20); D.uv_index_max.push(3);
    }
    return { timezone: "Europe/London", utc_offset_seconds: 0, current: { temperature_2m: 21, apparent_temperature: 20, relative_humidity_2m: 60, weather_code: 2, is_day: 1, wind_speed_10m: 11 }, hourly: H, daily: D };
}
function air(f) { return { current: { us_aqi: 42, pm2_5: 7, pm10: 12 }, hourly: { time: f.hourly.time.slice(0, 5 * 24), us_aqi: f.hourly.time.slice(0, 5 * 24).map(() => 42) } }; }

test("weather: set up, hour by hour, air quality, sun, warnings, units, week and month, encrypted, off", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    const f = forecast(), asked = [];
    await page.route(/https:\/\/(api|air-quality-api)\.open-meteo\.com\/.*/, (r) => { const u = r.request().url(); asked.push(u); r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(/air-quality/.test(u) ? air(f) : f) }); });
    const named = [];
    await page.route(/https:\/\/api\.bigdatacloud\.net\/.*/, (r) => { named.push(r.request().url()); r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ city: "London", principalSubdivision: "England", countryName: "United Kingdom" }) }); });
    const k = ymd(new Date());
    await open(page, "#cal=d/" + k);
    await page.evaluate(() => { localStorage.removeItem("wx-set"); localStorage.removeItem("wx-warned"); localStorage.removeItem("cal-wx-more"); if (window.__wxStore) { window.__wxStore.clear(); window.__wxStore.setPlace(null); } });
    await open(page, "#cal=d/" + k);
    const card = page.locator(".cal-wx");
    await card.locator(".cal-wx__setup").click();
    const dlg = page.locator(".cal-dlg--wx");
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('[name="wxp"][value="gps"]')).toBeChecked();
    await dlg.locator('button[type="submit"]').click();
    await expect(card.locator(".cal-wx__t")).toHaveText("21°", { timeout: 15000 });
    await expect(card.locator(".cal-wx__where")).toContainText("My location · London");
    // the town's name was asked once, for the same rounded place
    expect(named.length).toBe(1);
    expect(named[0]).toContain("latitude=51.51");
    expect(named[0]).toContain("longitude=-0.13");
    await expect(card.locator(".cal-wx__aq")).toContainText("AQI 42");
    await expect(card.locator(".cal-wx__aq")).toContainText("Good");
    await expect(card.locator(".cal-wx__sun").first()).toContainText("7:15");
    await expect(card.locator(".cal-wx__warn li[data-kind='storm']")).toContainText("Thunderstorm");
    await expect(card.locator(".cal-wx__warn li[data-kind='wind']")).toContainText("72 km/h");
    // today: the next 24 hours from now, into tomorrow
    await expect(card.locator(".cal-wx__hr")).toHaveCount(24);
    await expect(card.locator(".cal-wx__hr").first()).toContainText("Now");
    await expect(card.locator(".cal-wx__hr.is-now")).toHaveCount(1);
    await expect(page.locator(".cal-tl__wx")).toHaveCount(24);
    await expect(page.locator(".cal-tl__sun")).toHaveCount(2);
    // only the place, rounded to about 1 km, went out
    expect(asked.length).toBeGreaterThanOrEqual(2);
    for (const u of asked.filter((x) => /latitude=/.test(x))) { expect(u).toContain("latitude=51.51"); expect(u).toContain("longitude=-0.13"); }
    // kept encrypted on this device, not in plain text
    const raw = await page.evaluate(() => (typeof LS !== "undefined" ? LS.getItem("wx:cache") : localStorage.getItem("wx:cache")) || "");
    expect(raw).toContain('"ct"');
    expect(raw).not.toContain("Europe/London");
    await expectFits(page);
    // small at first: now and the warnings in view, air, the sun and the hours behind More
    await expect(card.locator(".cal-wx__warn li").first()).toBeVisible();
    await expect(card.locator(".cal-wx__hrs")).toBeHidden();
    await expect(card.locator(".cal-wx__row")).toBeHidden();
    const small = await card.evaluate((el) => el.getBoundingClientRect().height);
    await shots(page, testInfo, "cal-weather-day");
    const more = card.locator(".cal-wx__more");
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await more.click();
    await expect(card.locator(".cal-wx__hrs")).toBeVisible();
    await expect(card.locator(".cal-wx__aq")).toBeVisible();
    await expect(card.locator(".cal-wx__more")).toHaveAttribute("aria-expanded", "true");
    await expect(card.locator(".cal-wx__more")).toBeFocused();
    expect(await card.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(small + 60);
    await expectFits(page);
    await shots(page, testInfo, "cal-weather-more");
    // remembered
    await page.reload();
    await expect(page.locator(".cal-wx .cal-wx__hrs")).toBeVisible({ timeout: 15000 });
    await page.locator(".cal-wx .cal-wx__more").click();
    await expect(page.locator(".cal-wx .cal-wx__hrs")).toBeHidden();

    // °F
    await card.locator('[data-wx="set"]').last().click();
    await dlg.locator(".cal-wx-u").selectOption("f");
    await dlg.locator('button[type="submit"]').click();
    await expect(card.locator(".cal-wx__t")).toHaveText("70°");

    // the week (icon and high under each day of the forecast, sunrise and sunset lines) and the month
    const now = new Date(), mon = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7)));
    await open(page, "#cal=w/" + ymd(mon));
    await expect(page.locator(`.cal-wg__d[data-go="d/${k}"] .cal-wx__mini`)).toContainText("70°");
    await expect(page.locator(`.cal-wg__col[data-wcol="${k}"] .cal-wg__sun`)).toHaveCount(2);
    await expectFits(page);
    await open(page, "#cal=m/" + k.slice(0, 7));
    await expect(page.locator(`.cal-md[data-go="d/${k}"] .cal-wx__mini--m`)).toBeVisible();
    await expectFits(page);

    // off: the card offers to set it up again and the copy is gone
    await open(page, "#cal=d/" + k);
    await card.locator('[data-wx="set"]').last().click();
    await dlg.locator(".cal-wx-on").uncheck();
    await dlg.locator('button[type="submit"]').click();
    await expect(card.locator(".cal-wx__setup")).toBeVisible();
    await expect(page.locator(".cal-tl__wx")).toHaveCount(0);
    expect(await page.evaluate(() => (typeof LS !== "undefined" ? LS.getItem("wx:cache") : localStorage.getItem("wx:cache")))).toBeFalsy();
    expect(errors).toEqual([]);
});

test("voice note: record, kept on the device, written into the day's notes, play and delete", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    // a microphone that plays a tone, and speech to text that answers without the network
    await page.addInitScript(() => {
        if (!navigator.mediaDevices) return; // about:blank has none
        navigator.mediaDevices.getUserMedia = async () => {
            const ctx = new AudioContext(), o = ctx.createOscillator(), dst = ctx.createMediaStreamDestination();
            o.frequency.value = 330; o.connect(dst); o.start(); await ctx.resume().catch(() => {});
            return dst.stream;
        };
        const stub = async (blob) => (blob && blob.size > 1000 ? { text: "Revise graphs before the mock" } : { msg: "The recording is empty." });
        Object.defineProperty(window, "__aiTranscribe", { get: () => stub, set: () => {}, configurable: true });
    });
    const k = "2027-05-12";
    await open(page, "#cal=d/" + k);
    await page.evaluate(() => localStorage.removeItem("vc-ok"));
    const rec = page.locator(".cal-vc__rec");
    await rec.click();
    await page.locator(".cal-dlg--vc .cal-vc-ok").click();
    await expect(rec).toHaveAttribute("aria-pressed", "true");
    await expect(rec).toContainText("Stop");
    await page.waitForTimeout(2200);
    await rec.click();
    await expect(rec).toHaveAttribute("aria-pressed", "false");
    const clips = page.locator(".cal-vc__l li");
    await expect(clips).toHaveCount(1, { timeout: 10000 });
    await expect(page.locator(".cal-tx")).toHaveValue(/🎙 .*Revise graphs before the mock/, { timeout: 10000 });
    await expect(clips.first().locator(".cal-vc__st")).toHaveText("Added to the notes.");
    await expect(page.locator(".cal-saved")).toHaveText(/Saved/, { timeout: 8000 });
    await expectFits(page);
    await shots(page, testInfo, "cal-voice-note");
    // kept after a reload: the note and the clip, and the clip plays
    await open(page, "#cal=d/" + k);
    await expect(page.locator(".cal-tx")).toHaveValue(/Revise graphs before the mock/);
    await expect(clips).toHaveCount(1);
    await clips.first().locator(".cal-vc__play").click();
    await expect(clips.first().locator(".cal-vc__play")).toHaveClass(/is-on/);
    await clips.first().locator(".cal-vc__play").click();
    // delete asks once
    const del = clips.first().locator(".cal-vc__del");
    await del.click();
    await expect(del).toHaveText("Delete?");
    await del.click();
    await expect(clips).toHaveCount(0);
    await page.evaluate(async (d) => { await window.__calStore.update(2027, (c) => { if (c.d[d]) { c.d[d].tx = ""; c.d[d].t = Date.now(); } return c; }); }, k);
    expect(errors).toEqual([]);
});

test("weather: with location blocked it says so, and a city works instead", async ({ page }) => {
    const errors = watchErrors(page);
    const f = forecast();
    await page.context().clearPermissions();
    await page.route(/https:\/\/(api|air-quality-api)\.open-meteo\.com\/.*/, (r) => r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(/air-quality/.test(r.request().url()) ? air(f) : f) }));
    await page.route(/https:\/\/geocoding-api\.open-meteo\.com\/.*/, (r) => r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ results: [{ name: "Colombo", admin1: "Western", country: "Sri Lanka", latitude: 6.93194, longitude: 79.84778 }] }) }));
    const k = ymd(new Date());
    await open(page, "#cal=d/" + k);
    await page.evaluate(() => { localStorage.removeItem("wx-set"); if (window.__wxStore) { window.__wxStore.clear(); window.__wxStore.setPlace(null); } });
    await open(page, "#cal=d/" + k);
    const card = page.locator(".cal-wx"), dlg = page.locator(".cal-dlg--wx");
    await card.locator(".cal-wx__setup").click();
    await dlg.locator('button[type="submit"]').click();
    await expect(card).toContainText("Location is blocked", { timeout: 15000 });
    // a city: searched, picked, kept
    await card.locator('[data-wx="set"]').last().click();
    await dlg.locator(".cal-wx-q").fill("Colombo");
    await dlg.locator(".cal-wxf__res button").first().click();
    await expect(dlg.locator('[name="wxp"][value="city"]')).toBeChecked();
    await dlg.locator('button[type="submit"]').click();
    await expect(card.locator(".cal-wx__where")).toContainText("Colombo, Sri Lanka", { timeout: 15000 });
    await expect(card.locator(".cal-wx__t")).toHaveText("21°");
    // the place is kept encrypted, never in plain text
    expect(await page.evaluate(() => window.__wxStore.getPlace())).toEqual({ lat: 6.93, lon: 79.85, n: "Colombo, Sri Lanka" });
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("wx-set")).city)).toBeUndefined();
    expect(await page.evaluate(() => (typeof LS !== "undefined" ? LS.getItem("wx:city") : localStorage.getItem("wx:city")) || "")).toContain('"ct"');
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/Colombo|51\.51/);
    // a city without picking one is refused with a message
    await page.evaluate(() => window.__wxStore.setPlace(null));
    await open(page, "#cal=d/" + k);
    await card.locator('[data-wx="set"]').last().click();
    await dlg.locator('[name="wxp"][value="city"]').check();
    await dlg.locator('button[type="submit"]').click();
    await expect(dlg.locator(".ldb__msg")).toContainText("Search for a place");
    await page.keyboard.press("Escape");
    await page.evaluate(() => { localStorage.removeItem("wx-set"); window.__wxStore.setPlace(null); });
    expect(errors).toEqual([]);
});

test("weather: place search from the phone keyboard, name and country without a comma, same names, pin where I am", async ({ page }) => {
    const errors = watchErrors(page);
    const f = forecast();
    await page.route(/https:\/\/(api|air-quality-api)\.open-meteo\.com\/.*/, (r) => r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(/air-quality/.test(r.request().url()) ? air(f) : f) }));
    await page.route(/https:\/\/api\.bigdatacloud\.net\/.*/, (r) => r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ city: "London" }) }));
    // like the real service: names only ("Lyon France" finds nothing)
    const PL = {
        lyon: [{ name: "Lyon", admin1: "Auvergne-Rhone-Alpes", country: "France", country_code: "FR", latitude: 45.74846, longitude: 4.84671 }],
        perth: [{ name: "Perth", admin1: "Western Australia", country: "Australia", country_code: "AU", latitude: -31.95, longitude: 115.86 }, { name: "Perth", admin1: "Scotland", country: "United Kingdom", country_code: "GB", latitude: 56.4, longitude: -3.43 }],
    };
    const searched = [];
    await page.route(/https:\/\/geocoding-api\.open-meteo\.com\/.*/, (r) => { const n = new URL(r.request().url()).searchParams.get("name"); searched.push(n); r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ results: PL[n.toLowerCase()] }) }); });
    const k = ymd(new Date());
    await open(page, "#cal=d/" + k);
    await page.evaluate(() => { localStorage.setItem("wx-set", JSON.stringify({ on: true, unit: "c", warn: false })); if (window.__wxStore) { window.__wxStore.clear(); window.__wxStore.setPlace(null); } });
    await open(page, "#cal=d/" + k);
    const card = page.locator(".cal-wx"), dlg = page.locator(".cal-dlg--wx"), qi = dlg.locator(".cal-wx-q"), res = dlg.locator(".cal-wxf__res button");
    await expect(card.locator(".cal-wx__where")).toContainText("My location · London", { timeout: 15000 });
    await card.locator('[data-wx="set"]').last().click();
    // the keyboard's Search key searches, and does not save or close
    await qi.fill("Lyon France");
    await qi.press("Enter");
    await expect(dlg).toBeVisible();
    await expect(res).toHaveCount(1);
    await expect(res.first()).toContainText("Lyon");
    await expect(res.first()).toContainText("France");
    expect(searched).toContain("Lyon");
    // Enter again takes the only place
    await qi.press("Enter");
    await expect(dlg.locator(".cal-wx-cityn")).toHaveText("Lyon, France");
    await expect(dlg.locator('[name="wxp"][value="city"]')).toBeChecked();
    // same names: the country after a comma keeps the right one, and each shows how far it is
    await qi.fill("Perth");
    await expect(res).toHaveCount(2);
    await expect(res.nth(0)).toContainText("km away");
    await qi.fill("Perth, Scotland");
    await expect(res).toHaveCount(1);
    await expect(res.first()).toContainText("United Kingdom");
    // a place that is not there
    await qi.fill("Zzqx");
    await expect(dlg.locator(".cal-wxf__res")).toContainText('No place called "Zzqx"');
    // pin where I am now: kept as a fixed place
    await dlg.locator(".cal-wx-pin").click();
    await expect(dlg.locator(".cal-wx-cityn")).toHaveText("Pinned · 51.51° N, 0.13° W");
    await dlg.locator('button[type="submit"]').click();
    await expect(dlg).toHaveCount(0);
    await expect(card.locator(".cal-wx__where")).toContainText("Pinned · 51.51° N, 0.13° W", { timeout: 15000 });
    // the place is kept encrypted, never in plain text
    expect(await page.evaluate(() => window.__wxStore.getPlace())).toEqual({ lat: 51.51, lon: -0.13, n: "Pinned · 51.51° N, 0.13° W" });
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("wx-set")).city)).toBeUndefined();
    expect(await page.evaluate(() => (typeof LS !== "undefined" ? LS.getItem("wx:city") : localStorage.getItem("wx:city")) || "")).toContain('"ct"');
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/Colombo|51\.51/);
    await page.evaluate(() => { localStorage.removeItem("wx-set"); window.__wxStore.setPlace(null); });
    expect(errors).toEqual([]);
});

test("weather: a place an older version kept in plain text is moved into the encrypted store", async ({ page }) => {
    const errors = watchErrors(page);
    const f = forecast();
    await page.route(/https:\/\/(api|air-quality-api)\.open-meteo\.com\/.*/, (r) => r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(/air-quality/.test(r.request().url()) ? air(f) : f) }));
    const k = ymd(new Date());
    await open(page, "#cal=d/" + k);
    await page.evaluate(() => { window.__wxStore.clear(); window.__wxStore.setPlace(null); localStorage.setItem("wx-set", JSON.stringify({ on: true, unit: "c", warn: false, city: { lat: 6.93, lon: 79.85, n: "Colombo, Sri Lanka" } })); });
    await open(page, "#cal=d/" + k);
    await expect(page.locator(".cal-wx__where")).toContainText("Colombo, Sri Lanka", { timeout: 15000 });
    // the place is kept encrypted, never in plain text
    expect(await page.evaluate(() => window.__wxStore.getPlace())).toEqual({ lat: 6.93, lon: 79.85, n: "Colombo, Sri Lanka" });
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("wx-set")).city)).toBeUndefined();
    expect(await page.evaluate(() => (typeof LS !== "undefined" ? LS.getItem("wx:city") : localStorage.getItem("wx:city")) || "")).toContain('"ct"');
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/Colombo|51\.51/);
    await page.evaluate(() => { localStorage.removeItem("wx-set"); window.__wxStore.setPlace(null); window.__wxStore.clear(); });
    expect(errors).toEqual([]);
});
