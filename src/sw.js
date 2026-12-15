// Offline reading for the password-protected pages. Registered by
// components.js with scope /locked/, so it only ever sees those pages and
// the files they load.
// Pages: network first, then the copy saved on this device. On a weak signal
// the saved copy is shown after 3 seconds and the page still updates it in the
// background. The copies are the encrypted pages, so they still need the
// password to open.
// Styles, scripts, fonts and vendor files: the saved copy, refreshed in the
// background.
const PAGES = "locked-pages-v1";
const ASSETS = "locked-assets-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
    e.waitUntil(caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith("locked-") && k !== PAGES && k !== ASSETS).map((k) => caches.delete(k))))
        .then(() => self.clients.claim()));
});

const isAsset = (p) => /^\/(style\.css|extras\.css|components\.js|study\.js|qbank\.js|calendar\.js|katex\.css|glossary\.json)$/.test(p) || p.startsWith("/fonts/") || p.startsWith("/vendor/");

self.addEventListener("fetch", (e) => {
    const req = e.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (req.headers.get("X-Search-Build")) return; // building the search index opens every page: no copy kept for that
    if (url.pathname.startsWith("/locked/") && (req.mode === "navigate" || req.destination === "document" || req.destination === "")) e.respondWith(page(req, url, e));
    else if (isAsset(url.pathname)) e.respondWith(asset(req, e));
});

const SLOW_MS = 3000;
async function page(req, url, e) {
    const key = url.origin + url.pathname; // one copy per page, whatever the #hash or ?query
    const c = await caches.open(PAGES);
    const net = fetch(req).then(async (r) => {
        if (r.ok && r.type === "basic" && !r.redirected) await c.put(key, r.clone());
        return r;
    });
    // A weak signal: after 3 s the saved copy (if any) is shown; the network answer still refreshes it
    let timer = 0;
    const slow = new Promise((res) => { timer = setTimeout(() => res(null), SLOW_MS); });
    try {
        const first = await Promise.race([net, slow.then(async () => (await c.match(key)) || net)]);
        clearTimeout(timer);
        e.waitUntil(net.catch(() => {}));
        return first;
    } catch (err) {
        clearTimeout(timer);
        const hit = await c.match(key);
        if (hit) return hit;
        return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Offline</title><div style="font:16px/1.6 system-ui,sans-serif;max-width:36rem;margin:15vh auto;padding:0 1.5rem"><h1 style="font-size:1.4rem">You are offline</h1><p>This page was not saved on this device. Open it once while online, or use <b>Save for offline</b> on the library or a book.</p><p><a href="/locked/">Go to the library</a></p></div>', { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
}

async function asset(req, e) {
    const c = await caches.open(ASSETS);
    const hit = await c.match(req);
    // The database engine files (about 1.6 MB) change only when replaced on purpose, so no re-download on every start.
    // db-worker.js is ours and keeps the normal refresh.
    if (hit && /^\/vendor\/sqlite\/sqlite3\.(mjs|wasm)$/.test(new URL(req.url).pathname)) return hit;
    const net = fetch(req).then(async (r) => {
        if (r.ok && r.type === "basic") {
            // Drop older versions of the same file (style.css?v=old)
            const u = new URL(req.url);
            for (const k of await c.keys()) { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) await c.delete(k); }
            await c.put(req, r.clone());
        }
        return r;
    });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
}
