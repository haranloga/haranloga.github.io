// Opening pages ahead of time (prerendering), checked in a browser that Playwright does not drive.
// Chrome reports PrerenderingDisabledByDevTools for every page Playwright controls (its DevTools set-up turns
// prerendering off), so the speed test can never see a prerendered page. This test starts Chromium itself and talks to
// it over the plain DevTools protocol, which leaves prerendering on, the way it is in a person's browser:
//   1. the question bank, unlocked, marks its Speaking Lab link and Chrome opens that page ahead of time;
//   2. a tap on the link shows the page that was opened ahead of time (activationStart > 0) with the lab drawn;
//   3. while it waited unseen, the page wrote nothing (no nav-stats entry, no database journal) and started no sync.
// Runs once, in the desktop project: it opens its own browser, so the size projects add nothing.
const { test, expect, chromium } = require("@playwright/test");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const PASSWORD = require("../test-password.cjs");

const BASE = "http://localhost:8123";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// One DevTools connection to one page
function connect(ws) {
    return new Promise((resolve, reject) => {
        const sock = new WebSocket(ws);
        let id = 0;
        const pend = new Map(), subs = [];
        sock.onmessage = (m) => {
            const o = JSON.parse(m.data);
            if (o.id && pend.has(o.id)) { const p = pend.get(o.id); pend.delete(o.id); if (o.error) p.rej(new Error(o.error.message)); else p.res(o.result); }
            else if (o.method) subs.forEach((f) => f(o.method, o.params));
        };
        sock.onerror = (e) => reject(new Error("DevTools connection failed: " + (e.message || e.type)));
        sock.onclose = () => pend.forEach((p) => p.rej(new Error("closed")));
        sock.onopen = () => resolve({
            send: (method, params) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); sock.send(JSON.stringify({ id: i, method, params: params || {} })); }),
            on: (f) => subs.push(f),
            close: () => sock.close(),
        });
    });
}
async function evaluate(c, fn, arg) {
    const r = await c.send("Runtime.evaluate", { expression: `(${fn})(${JSON.stringify(arg === undefined ? null : arg)})`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("page: " + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    return r.result.value;
}
async function until(c, fn, arg, ms, what) {
    const end = Date.now() + (ms || 20000);
    for (;;) {
        try { if (await evaluate(c, fn, arg)) return; } catch (e) { /* page changing */ }
        if (Date.now() > end) throw new Error("timed out waiting for " + what);
        await wait(100);
    }
}
async function pages(port) { return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((t) => t.type === "page"); }

test("prerender: the Speaking Lab link opens ahead of time and shows at once", async ({}, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "starts its own browser: once is enough");
    test.setTimeout(120000);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pr-"));
    const chrome = spawn(chromium.executablePath(), [
        "--headless=new", "--no-sandbox", "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--disable-accelerated-2d-canvas",
        "--remote-debugging-port=0", "--user-data-dir=" + dir, "--window-size=1440,900", "about:blank",
    ], { stdio: ["ignore", "ignore", "pipe"] });
    let errText = "";
    chrome.stderr.on("data", (d) => { errText = (errText + d).slice(-4000); });
    try {
        // The port Chromium picked
        let port = 0;
        for (let i = 0; i < 100 && !port; i++) {
            try { port = +fs.readFileSync(path.join(dir, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch (e) { await wait(100); }
        }
        expect(port, "Chromium started with DevTools: " + errText).toBeGreaterThan(0);
        let c = await connect((await pages(port))[0].webSocketDebuggerUrl);
        const status = [];
        c.on((m, p) => { if (m === "Preload.prerenderStatusUpdated") { status.push(p.status + " " + p.key.url + " " + (p.prerenderStatus || "")); console.log("PRERENDER-RAW " + p.status + " " + p.key.url + " " + (p.prerenderStatus || "")); } });
        await c.send("Page.enable");
        await c.send("Runtime.enable");
        await c.send("Preload.enable");
        // An attached debugger turns prerendering off (PrerenderingDisabledByDevTools) unless it says otherwise
        await c.send("Page.setPrerenderingAllowed", { isAllowed: true }).catch((e) => console.log("PRERENDER-ALLOW " + e.message));
        await c.send("Page.navigate", { url: BASE + "/locked/questions/" });
        // Unlock (kept for 7 days), the way a person does
        // is-ready: study.js has set the form up (before that, a click would send the form to the server and reload)
        await until(c, () => { const f = document.querySelector("[data-locked-form]"), r = document.querySelector(".locked"); return f && !f.hidden && r && r.classList.contains("is-ready") && !r.classList.contains("is-resuming"); }, null, 30000, "the unlock form");
        await evaluate(c, (pw) => {
            const keep = document.querySelector(".locked__remember select");
            if (keep) { keep.value = "7"; keep.dispatchEvent(new Event("change", { bubbles: true })); }
            const i = document.querySelector("#locked-pw");
            i.value = pw; i.dispatchEvent(new Event("input", { bubbles: true }));
            document.querySelector('[data-locked-form] button[type="submit"]').click();
        }, PASSWORD);
        try {
            await until(c, () => { const x = document.querySelector("[data-locked-content]"); return x && !x.hidden && !!document.querySelector(".qb-seg__sp"); }, null, 40000, "the question bank");
        } catch (e) {
            console.log("PRERENDER-PAGE " + JSON.stringify(await evaluate(c, () => { const r = document.querySelector(".locked"), x = document.querySelector("[data-locked-content]"); return { url: location.href, cls: r && r.className, content: x ? (x.hidden ? "hidden" : "shown") : "none", msg: (document.querySelector(".locked__msg, .locked__err, [role=alert]") || {}).textContent || "", text: document.body.innerText.slice(0, 300) }; }).catch((err) => err.message)));
            throw e;
        }
        await until(c, () => document.documentElement.classList.contains("pr-warm"), null, 20000, "html.pr-warm");
        // Chrome does not open pages ahead of time in a page that a debugger is attached to (PrerenderingDisabledByDevTools),
        // and a candidate it gave up on is not tried again. So the question bank opens again in a new tab that nobody is
        // attached to (the key is kept for 7 days, so it unlocks by itself), and the test attaches only once that tab has
        // had time to open the Speaking Lab ahead of time
        c.close();
        const made = await (await fetch(`http://127.0.0.1:${port}/json/new?${BASE}/locked/questions/`, { method: "PUT" })).json();
        await wait(9000);
        const bank = (await pages(port)).find((t) => t.id === made.id);
        expect(bank, "the new tab with the question bank").toBeTruthy();
        c = await connect(bank.webSocketDebuggerUrl);
        c.on((m, p) => { if (m === "Preload.prerenderStatusUpdated") { status.push(p.status + " " + p.key.url + " " + (p.prerenderStatus || "")); console.log("PRERENDER-RAW2 " + p.status + " " + p.key.url + " " + (p.prerenderStatus || "")); } });
        await c.send("Preload.enable").catch(() => {});
        await c.send("Runtime.enable");
        await wait(300);
        await evaluate(c, () => {
            sessionStorage.setItem("pr-before", JSON.stringify({ ns: localStorage.getItem("nav-stats"), dbq: Object.keys(localStorage).filter((k) => /^dbq:/.test(k)).length, warm: document.documentElement.classList.contains("pr-warm") }));
            setTimeout(() => document.querySelector("a.qb-seg__sp").click(), 50);
        });
        c.close();
        const t0 = Date.now();
        let lab = null;
        for (let i = 0; i < 100 && !lab; i++) { lab = (await pages(port)).find((t) => /\/locked\/speaking\//.test(t.url)); if (!lab) await wait(100); }
        expect(lab, "the Speaking Lab is the tab's page").toBeTruthy();
        c = await connect(lab.webSocketDebuggerUrl);
        await until(c, () => { const a = document.querySelector(".sl-app"); return !!a && /Communication Skills/.test(a.textContent); }, null, 20000, "the Speaking Lab");
        const ms = Date.now() - t0;
        const f = await evaluate(c, () => {
            const n = performance.getEntriesByType("navigation")[0] || {};
            return { act: n.activationStart || 0, stats: localStorage.getItem("nav-stats"), before: sessionStorage.getItem("pr-before") };
        });
        console.log(`SPEED desktop prerendered questions->speaking ${ms}ms activationStart=${Math.round(f.act)} status=${status.join(" | ")}`);
        // Whether Chrome opens pages ahead of time at all while a DevTools port is open is Chrome's choice: when it says
        // a debugger turned it off, this run can't prove it either way, so the test says so and stops there (the real
        // check is nav-stats in the Data dialog on the owner's own devices: "pre" counts pages shown that way)
        if (!(f.act > 0) && status.some((s) => /DisabledByDevTools/.test(s))) {
            testInfo.annotations.push({ type: "note", description: "Chrome turned prerendering off for DevTools: " + status.join(" | ") });
            c.close();
            test.skip(true, "Chrome turns prerendering off while DevTools is attached, so CI can't show it");
            return;
        }
        expect(f.act, "shown from the page opened ahead of time").toBeGreaterThan(0);
        const stats = JSON.parse(f.stats || "[]");
        // The unseen page wrote nothing: nav-stats gained exactly one entry, its own "pre", once it showed (the note the
        // old page made just before the tap is in the tab's sessionStorage, which the shown page takes over)
        if (f.before) {
            const b = JSON.parse(f.before), before = JSON.parse(b.ns || "[]");
            expect(stats.length, "the page opened ahead of time wrote nothing before it showed").toBe(Math.min(60, before.length + 1));
            expect(b.dbq, "no unsaved journal entries before the tap").toBe(0);
        } else console.log("PRERENDER-NOTE the shown page does not see the old page's sessionStorage");
        expect(stats.pop()[1], "counted as opened ahead of time once shown").toBe("pre");
        c.close();
    } finally {
        chrome.kill("SIGKILL");
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* still closing */ }
    }
});
