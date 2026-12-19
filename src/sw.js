// Offline reading for the password-protected pages. Registered by
// study.js twice: with scope /locked/, so it sees those pages and the files
// they load, and with scope /vendor/sqlite/, because a worker is matched to a
// service worker by its own address, not by the page that starts it. Without
// that second scope the database worker (/vendor/sqlite/db-worker.js) and the
// engine it loads always went to the network, so offline the notes and
// progress could not be opened at all.
// Pages: network first, then the copy saved on this device. On a weak signal
// the saved copy is shown after 3 seconds and the page still updates it in the
// background. The copies are the encrypted pages, so they still need the
// password to open.
// Styles, scripts, fonts and vendor files: the saved copy, refreshed in the
// background.
const PAGES = "locked-pages-v1";
const ASSETS = "locked-assets-v1";

// The database engine (sqlite3.mjs and sqlite3.wasm, about 1.6 MB) is kept in a cache of its own, named by its
// version: the two files must always match each other, so they are never refreshed one at a time. Replacing the
// engine: change ENGINE here (the new service worker fetches the new pair at install and the old cache is deleted).
// db-worker.js is ours and changes with the site: network first (3 s), the saved copy offline.
// All three are kept at install, so the notes open offline even if no worker ever started through this service worker.
const ENGINE = "locked-sqlite-3.55.0";
const ENGINE_FILES = ["/vendor/sqlite/sqlite3.mjs", "/vendor/sqlite/sqlite3.wasm"];
const DB_WORKER = "/vendor/sqlite/db-worker.js";
const KEEP = [PAGES, ASSETS, ENGINE];
self.addEventListener("install", (e) => {
    self.skipWaiting();
    const keep = async (name, u) => {
        const c = await caches.open(name);
        if (name === ENGINE && (await c.match(u))) return;
        const r = await fetch(u, { cache: "no-cache" });
        if (r.ok && r.type === "basic") await c.put(u, r);
    };
    // Offline at install: the first start of the database online saves them instead
    e.waitUntil(Promise.all(ENGINE_FILES.map((u) => keep(ENGINE, u)).concat(keep(ASSETS, DB_WORKER))).catch(() => {}));
});
// A study block's alarm (window.__bkAlarms in study.js): a tap on it brings the library forward on that day's page
self.addEventListener("notificationclick", (e) => {
    e.notification.close();
    const want = String((e.notification.data && e.notification.data.url) || "/locked/#cal");
    const url = /^\/locked\/[^\s<>"'`\\]*$/.test(want) ? want : "/locked/#cal";
    e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
        const c = list.find((x) => new URL(x.url).pathname.startsWith("/locked/"));
        if (c) return c.focus().then((w) => (w && w.navigate ? w.navigate(url) : w)).catch(() => self.clients.openWindow(url));
        return self.clients.openWindow(url);
    }));
});
self.addEventListener("activate", (e) => {
    e.waitUntil(caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith("locked-") && !KEEP.includes(k)).map((k) => caches.delete(k))))
        .then(() => self.clients.claim()));
});

const isAsset = (p) => /^\/(style\.css|extras\.css|components\.js|study\.js|qbank\.js|speaking\.js|calendar\.js|sketch\.js|katex\.css|glossary\.json)$/.test(p) || p.startsWith("/fonts/") || p.startsWith("/vendor/");

self.addEventListener("fetch", (e) => {
    const req = e.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (req.headers.get("X-Search-Build")) return; // building the search index opens every page: no copy kept for that
    if (req.headers.get("X-Offline-Save")) return; // Save for offline keeps its own copy: going through here wrote every page twice
    if (url.pathname.startsWith("/locked/") && (req.mode === "navigate" || req.destination === "document" || req.destination === "")) e.respondWith(page(req, url, e));
    else if (ENGINE_FILES.includes(url.pathname)) e.respondWith(engine(req, url, e));
    else if (url.pathname === DB_WORKER) e.respondWith(fresh(req, url, e));
    else if (isAsset(url.pathname)) e.respondWith(asset(req, e));
});

const SLOW_MS = 3000;
// Keep a copy without making the page wait for it. The body is read in full first and then stored, so the cache is
// busy only for a moment: storing a stream held the cache (Chrome runs one store at a time) for the whole download,
// and every other page, and every saved copy looked up meanwhile, waited behind it. That made decks in the Cards
// panel sit on "Loading..." while the library was being saved for offline.
function store(e, cache, key, r) {
    if (!(r && r.ok && r.type === "basic" && !r.redirected)) return;
    const copy = r.clone();
    const job = copy.arrayBuffer()
        .then((b) => cache.put(key, new Response(b, { status: copy.status, statusText: copy.statusText, headers: copy.headers })))
        .catch(() => {});
    if (e) e.waitUntil(job);
    return job;
}
async function page(req, url, e) {
    const key = url.origin + url.pathname; // one copy per page, whatever the #hash or ?query
    const c = await caches.open(PAGES);
    // A deck (the Cards panel, a book's Flashcards) asks for the saved copy first: it opens at once, and the page is
    // still refreshed in the background for next time
    if (req.headers.get("X-Prefer-Saved")) {
        const hit = await c.match(key);
        if (hit) { e.waitUntil(fetch(req).then((r) => store(null, c, key, r)).catch(() => {})); return hit; }
    }
    const net = fetch(req).then((r) => { store(e, c, key, r); return r; });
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
    const net = fetch(req).then((r) => {
        if (r.ok && r.type === "basic" && !r.redirected) {
            // Drop older versions of the same file (style.css?v=old), then keep this one, while the page already has it
            const u = new URL(req.url);
            const copy = r.clone();
            e.waitUntil((async () => {
                for (const k of await c.keys()) { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) await c.delete(k); }
                const b = await copy.arrayBuffer();
                await c.put(req, new Response(b, { status: copy.status, statusText: copy.statusText, headers: copy.headers }));
            })().catch(() => {}));
        }
        return r;
    });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    try { return await net; } catch (err) {
        // Offline with no copy of this exact version: a page saved before the site changed asks for an older
        // ?v= that a newer one replaced. The newer copy of the same file is far better than a broken page.
        const near = await c.match(req, { ignoreSearch: true });
        if (near) return near;
        throw err;
    }
}

// The engine: the saved pair, or the network once (then saved)
async function engine(req, url, e) {
    const c = await caches.open(ENGINE);
    const hit = await c.match(url.pathname);
    if (hit) return hit;
    const r = await fetch(req);
    store(e, c, url.pathname, r);
    return r;
}

// Network first, the saved copy after 3 s or offline (the database worker: small, and it must match the page)
async function fresh(req, url, e) {
    const c = await caches.open(ASSETS), key = url.pathname;
    const net = fetch(req).then((r) => { store(e, c, key, r); return r; });
    let timer = 0;
    const slow = new Promise((res) => { timer = setTimeout(res, SLOW_MS); });
    try {
        const first = await Promise.race([net, slow.then(async () => (await c.match(key)) || net)]);
        clearTimeout(timer);
        e.waitUntil(net.catch(() => {}));
        return first;
    } catch (err) {
        clearTimeout(timer);
        const hit = await c.match(key);
        if (hit) return hit;
        throw err;
    }
}
