// Sketch Studio (/locked/#sketch): plans, diagrams and sketches in folders, drawn with Excalidraw (MIT, vendored in
// /vendor/excalidraw/ so it runs under the locked pages' strict CSP, loaded only when a sketch opens).
// Opened by window.__sketchOpen in study.js, which also keeps the data: window.__sketchStore reads and writes the
// encrypted values (sketch-list, sk:, skt:, skvi:, skv:, skf:, sketch-prefs, sketch-lib). They are all in DATA, so the
// backup, re-keying and sync to your private GitHub repository carry every folder, drawing, image and version.
// Merging: every element keeps its time (t) and removals keep a small {id, del, t, version}, so sync joins two devices'
// edits element by element, and an open sketch takes changes from another tab or device as they arrive (by version).
// Nothing here is sent anywhere. See "Sketch Studio" in CLAUDE.md.
(function () {
    "use strict";
    if (window.__sketch) return;
    const St = () => window.__sketchStore;
    const VX = "/vendor/excalidraw/";
    const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const toast = (m) => { if (window.__toast) window.__toast(m); };
    const uid = () => { const a = crypto.getRandomValues(new Uint8Array(12)); return [...a].map((x) => "abcdefghijklmnopqrstuvwxyz0123456789"[x % 36]).join(""); };
    const OKID = /^[a-z0-9]{6,24}$/;
    const now = () => Date.now();
    const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
    const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ago = (t) => {
        if (!t) return "";
        const s = Math.max(0, (now() - t) / 1000);
        if (s < 45) return "just now";
        if (s < 3600) return Math.round(s / 60) + " min ago";
        if (s < 86400) return Math.round(s / 3600) + " h ago";
        if (s < 86400 * 7) return Math.round(s / 86400) + " d ago";
        return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
    };
    const svg = (p, w) => `<svg viewBox="0 0 24 24" width="${w || 18}" height="${w || 18}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    const I = {
        back: svg('<path d="M19 12H5M11 18l-6-6 6-6"/>'),
        plus: svg('<path d="M12 5v14M5 12h14"/>'),
        find: svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>'),
        folder: svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>'),
        folderPlus: svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M12 11v5M9.5 13.5h5"/>'),
        all: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
        inbox: svg('<path d="M4 13l2.5-7h11L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13h4.5l1 2h5l1-2H20"/>'),
        trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
        more: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>',
        grid: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', 16),
        list: svg('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>', 16),
        clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
        down: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
        up: svg('<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>'),
        ruler: svg('<path d="M3 15.5 15.5 3 21 8.5 8.5 21z"/><path d="M7 11.5l2 2M10 8.5l2 2M13 5.5l2 2"/>'),
        dim: svg('<path d="M4 8v8M20 8v8M4 12h16M7 9.5 4 12l3 2.5M17 9.5l3 2.5-3 2.5"/>'),
        cloud: svg('<path d="M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.2 4.5 4.5 0 0 0 7 18z"/>', 15),
        check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 15),
        warn: svg('<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4M12 17h.01"/>', 15),
        chev: svg('<path d="M9 6l6 6-6 6"/>', 14),
        star: svg('<path d="M12 4l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z"/>', 16),
        restore: svg('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v3h3"/>', 16),
        x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
        sketch: svg('<path d="M4 20l1.2-4.2L15.6 5.4a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L8.2 18.8z"/><path d="M13.5 7.5l3 3"/>', 30),
    };
    const COLORS = ["#6ea8ff", "#4ade80", "#facc15", "#fb923c", "#f87171", "#c084fc", "#2dd4bf", "#868e96"];

    // ── Data: the list of folders and pages ──
    // {folders: [{id, name, parent, color, t, c}], pages: [{id, title, folder, tags, tpl, t, c, trash}]}; a removed folder
    // or page stays as {id, del: 1, t} for a while, so a sync never brings it back. t is the time of the last change to
    // that item's own fields (name, folder, tags, trash); when a drawing was edited is kept with its picture (skt:).
    const TOMB_MS = 120 * 864e5;
    const cleanList = (d) => {
        const o = d && typeof d === "object" ? d : {};
        const keep = (x) => x && typeof x === "object" && typeof x.id === "string" && OKID.test(x.id);
        const live = (x) => !x.del;
        const tomb = (x) => ({ id: x.id, del: 1, t: +x.t || now() });
        const folders = (Array.isArray(o.folders) ? o.folders : []).filter(keep).slice(0, 2000).map((x) => (x.del ? tomb(x) : { id: x.id, name: String(x.name || "Folder").slice(0, 80), parent: typeof x.parent === "string" && OKID.test(x.parent) ? x.parent : "", color: COLORS.includes(x.color) ? x.color : "", t: +x.t || 0, c: +x.c || +x.t || 0 }));
        const pages = (Array.isArray(o.pages) ? o.pages : []).filter(keep).slice(0, 5000).map((x) => (x.del ? tomb(x) : { id: x.id, title: String(x.title || "Untitled").slice(0, 120), folder: typeof x.folder === "string" && OKID.test(x.folder) ? x.folder : "", tags: (Array.isArray(x.tags) ? x.tags : []).map((g) => String(g).trim().slice(0, 30)).filter(Boolean).slice(0, 12), tpl: /^[a-z]{1,12}$/.test(x.tpl || "") ? x.tpl : "blank", t: +x.t || 0, c: +x.c || +x.t || 0, trash: +x.trash || 0 }));
        void live;
        fixTree(folders);
        return { folders, pages };
    };
    // Every live folder gets a place in the tree. A folder whose parent is gone (removed on another device before this
    // one synced), is itself, or sits in a loop (two devices each moved one folder into the other) would be reachable
    // from nowhere and so hidden; it is shown at the top level instead. In a loop, the folder changed last moves up.
    // The same data gives the same answer on every device, and nothing is removed.
    function fixTree(folders) {
        const live = folders.filter((x) => !x.del), byId = new Map(live.map((x) => [x.id, x]));
        for (const f of live) if (f.parent && (f.parent === f.id || !byId.has(f.parent))) f.parent = "";
        for (const f of live) {
            const path = [];
            for (let x = f; x && x.parent; x = byId.get(x.parent)) {
                const at = path.indexOf(x);
                if (at >= 0) { path.slice(at).reduce((a, b) => (b.t > a.t || (b.t === a.t && b.id > a.id) ? b : a)).parent = ""; break; }
                path.push(x);
            }
        }
        return folders;
    }
    // The folders in tree order: depth, the names of the folders around it (where), and how many sketches it holds,
    // with the ones in folders inside it (n, what opening it shows) and its own (own)
    function folderRows(l) {
        const fl = liveF(l), pages = liveP(l).filter((p) => !p.trash), rows = [];
        const kids = new Map();
        fl.forEach((f) => { if (!kids.has(f.parent)) kids.set(f.parent, []); kids.get(f.parent).push(f); });
        const own = new Map();
        pages.forEach((p) => own.set(p.folder, (own.get(p.folder) || 0) + 1));
        const walk = (pid, depth, where) => (kids.get(pid) || []).sort(byName).map((f) => {
            const row = { f, id: f.id, name: f.name, color: f.color, d: depth, where: where.join(" \u203a "), own: own.get(f.id) || 0, n: 0 };
            rows.push(row);
            row.n = row.own + walk(f.id, depth + 1, where.concat(f.name)).reduce((a, b) => a + b, 0);
            return row.n;
        });
        walk("", 0, []);
        return rows;
    }
    const sameName = (a, b) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
    // Two folders with one name side by side (or one inside another of its name): the pair to offer to merge, the one
    // with fewer sketches going into the other (a folder inside one of its name goes into it)
    function dupPair(rows) {
        for (const r of rows) {
            const up = rows.find((x) => x.id === r.f.parent);
            if (up && sameName(up.name, r.name)) return { from: r, into: up };
        }
        for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
            const a = rows[i], b = rows[j];
            if (a.f.parent !== b.f.parent || !sameName(a.name, b.name)) continue;
            const aKeep = a.n > b.n || (a.n === b.n && (a.f.c || 0) <= (b.f.c || 0));
            return aKeep ? { from: b, into: a } : { from: a, into: b };
        }
        return null;
    }
    const liveF = (l) => l.folders.filter((x) => !x.del);
    const liveP = (l) => l.pages.filter((x) => !x.del);

    // ── Excalidraw, loaded once from /vendor/excalidraw/ ──
    let libP = null;
    const script = (src) => new Promise((res, rej) => {
        const old = document.querySelector(`script[data-skv="${src}"]`);
        if (old && old.dataset.ok === "1") return res();
        if (old) old.remove();
        const s = document.createElement("script");
        s.src = src; s.async = false; s.dataset.skv = src;
        s.onload = () => { s.dataset.ok = "1"; res(); };
        s.onerror = () => { s.remove(); rej(new Error("load " + src)); };
        document.head.appendChild(s);
    });
    function loadLib() {
        if (window.ExcalidrawLib && window.ExcalidrawLib.Excalidraw && window.React && window.ReactDOM) return Promise.resolve(window.ExcalidrawLib);
        if (!libP) {
            if (typeof window.process === "undefined") window.process = { env: {} };
            window.EXCALIDRAW_ASSET_PATH = VX; // fonts and chunks come from this site, never a CDN
            libP = (window.React ? Promise.resolve() : script(VX + "react.production.min.js"))
                .then(() => (window.ReactDOM ? null : script(VX + "react-dom.production.min.js")))
                .then(() => script(VX + "excalidraw.production.min.js"))
                .then(() => { if (!window.ExcalidrawLib || !window.ExcalidrawLib.Excalidraw) throw new Error("Excalidraw did not start"); return window.ExcalidrawLib; })
                .catch((e) => { libP = null; throw e; });
        }
        return libP;
    }
    // Once per version of the site, the drawing engine is fetched while the browser is idle, so it opens at once and
    // works offline (the service worker keeps every /vendor/ file it serves)
    function warm() {
        const me = document.querySelector('script[src*="/components.js"]'), v = me && me.src.indexOf("?") > 0 ? me.src.slice(me.src.indexOf("?")) : "dev";
        let w = ""; try { w = localStorage.getItem("sk-warm") || ""; } catch (e) { /* storage blocked */ }
        if (w === v || navigator.onLine === false) return;
        (window.requestIdleCallback || ((f) => setTimeout(f, 2500)))(() => {
            const files = ["react.production.min.js", "react-dom.production.min.js", "excalidraw.production.min.js", "excalidraw-assets/vendor-677e88ca78c86bddf13d.js", "excalidraw-assets/Virgil.woff2", "excalidraw-assets/Cascadia.woff2", "excalidraw-assets/Assistant-Regular.woff2", "excalidraw-assets/Assistant-Medium.woff2", "excalidraw-assets/Assistant-SemiBold.woff2", "excalidraw-assets/Assistant-Bold.woff2"];
            Promise.all(files.map((f) => fetch(VX + f).then((r) => { if (!r.ok) throw new Error(); }))).then(() => { try { localStorage.setItem("sk-warm", v); } catch (e) { /* storage blocked */ } }).catch(() => {});
        }, { timeout: 9000 });
    }

    // ── Small dialogs (confirm, prompt, choose), on the page, keyboard friendly ──
    function dialog(opt) {
        return new Promise((resolve) => {
            const prev = document.activeElement;
            const d = document.createElement("div");
            d.className = "sk-dlg";
            d.innerHTML = `<div class="sk-dlg__scrim" data-x></div><div class="sk-dlg__box${opt.wide ? " is-wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="sk-dlg-h"><h2 class="sk-dlg__h" id="sk-dlg-h">${esc(opt.title)}</h2>${opt.text ? `<p class="sk-dlg__p">${esc(opt.text)}</p>` : ""}<div class="sk-dlg__body">${opt.html || ""}</div><div class="sk-dlg__acts">${opt.cancel === false ? "" : `<button type="button" class="sk-btn" data-x>${esc(opt.cancel || "Cancel")}</button>`}${opt.ok ? `<button type="button" class="sk-btn ${opt.danger ? "sk-btn--danger" : "sk-btn--pri"}" data-ok>${esc(opt.ok)}</button>` : ""}</div></div>`;
            const done = (v) => { if (!d.isConnected) return; d.remove(); document.removeEventListener("keydown", onKey, true); if (prev && prev.isConnected && prev.focus) prev.focus({ preventScroll: true }); resolve(v); };
            const val = () => (opt.value ? opt.value(d) : true);
            const onKey = (e) => {
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(null); return; }
                if (e.key === "Enter" && !e.shiftKey && opt.ok && e.target.matches("input:not([type=checkbox]):not([type=radio]):not([type=color])")) { e.preventDefault(); const v = val(); if (v !== undefined) done(v); return; }
                if (e.key === "Tab") { const f = [...d.querySelectorAll("button, input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((x) => !x.disabled && x.offsetParent !== null); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
                e.stopPropagation(); // keys typed here never reach the drawing
            };
            d.addEventListener("click", (e) => {
                if (e.target.closest("[data-x]")) return done(null);
                if (e.target.closest("[data-ok]")) { const v = val(); if (v !== undefined) done(v); return; }
                if (opt.onClick) opt.onClick(e, d, done);
            });
            document.body.appendChild(d);
            document.addEventListener("keydown", onKey, true);
            if (opt.init) opt.init(d, done);
            requestAnimationFrame(() => { d.classList.add("is-in"); const f = d.querySelector("[autofocus]") || d.querySelector("input, select, textarea") || d.querySelector("[data-ok]") || d.querySelector("button"); if (f) { f.focus({ preventScroll: true }); if (f.select && f.matches("input[type=text]")) f.select(); } });
        });
    }
    const confirmBox = (title, text, ok, danger) => dialog({ title, text, ok: ok || "OK", danger }).then((v) => v === true);
    const promptBox = (title, value, ok, ph) => dialog({ title, ok: ok || "Save", html: `<input class="sk-in" type="text" maxlength="120" value="${esc(value || "")}" placeholder="${esc(ph || "")}" autofocus>`, value: (d) => d.querySelector(".sk-in").value.trim() }).then((v) => (v == null ? null : v));
    // pick a folder: answers the folder id, "" for no folder, or null when cancelled
    function pickFolder(title, cur, exclude, noRoot) {
        const l = S && S.list ? S.list : { folders: [] }, f = liveF(l);
        if (!f.some((x) => x.id === cur)) cur = ""; // its folder is gone: it shows under No folder
        const rows = [];
        const walk = (p, depth) => f.filter((x) => x.parent === p && !(exclude && exclude.has(x.id))).sort(byName).forEach((x) => { rows.push({ x, depth }); walk(x.id, depth + 1); });
        walk("", 0);
        const html = `<div class="sk-pick" role="listbox" aria-label="Folders">${noRoot ? "" : `<button type="button" class="sk-pick__i${!cur ? " is-on" : ""}" role="option" aria-selected="${!cur}" data-f="">${I.inbox}<span>No folder</span></button>`}${rows.length || !noRoot ? "" : '<p class="sk-hint">There is no other folder to choose.</p>'}${rows.map(({ x, depth }) => `<button type="button" class="sk-pick__i${cur === x.id ? " is-on" : ""}" role="option" aria-selected="${cur === x.id}" data-f="${x.id}" style="--d:${depth}"><span class="sk-fdot" style="--c:${x.color || "var(--fg-subtle)"}">${I.folder}</span><span>${esc(x.name)}</span></button>`).join("")}</div>`;
        return dialog({ title, html, cancel: "Cancel", onClick: (e, d, done) => { const b = e.target.closest("[data-f]"); if (b) done(b.dataset.f); }, init: (d) => { const on = d.querySelector(".sk-pick__i.is-on"); if (on) setTimeout(() => on.focus(), 30); d.querySelector(".sk-pick").addEventListener("keydown", (e) => { const l2 = [...d.querySelectorAll(".sk-pick__i")], i = l2.indexOf(document.activeElement); if (e.key === "ArrowDown" && i < l2.length - 1) { e.preventDefault(); l2[i + 1].focus(); } else if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); l2[i - 1].focus(); } }); } });
    }
    const byName = (a, b) => (a.name || a.title || "").localeCompare(b.name || b.title || "", undefined, { numeric: true, sensitivity: "base" });

    // ── Templates: each is a list of Excalidraw element skeletons, with a grid and a scale ──
    const TPL = {
        blank: { name: "Blank", sub: "An empty canvas", els: () => [] },
        floor: { name: "Floor plan", sub: "Rooms on a grid, 1 square = 0.5 m", grid: 20, scale: { u: "m", per: 0.5 }, els: () => {
            const W = { strokeWidth: 4, strokeColor: "#1e1e1e", backgroundColor: "transparent", roughness: 0 };
            const room = (id, x, y, w, h, name) => ({ type: "rectangle", id, x, y, width: w, height: h, ...W, label: { text: name + "\n" + (w / 40) + " \u00d7 " + (h / 40) + " m", fontSize: 16 } });
            return [room("tplLiving", 0, 0, 240, 200, "Living room"), room("tplKitchen", 240, 0, 160, 120, "Kitchen"), room("tplBath", 240, 120, 160, 80, "Bathroom"), room("tplBed1", 0, 200, 200, 160, "Bedroom 1"), room("tplBed2", 200, 200, 200, 160, "Bedroom 2"),
                { type: "line", x: 80, y: 360, points: [[0, 0], [40, 0]], strokeColor: "#ffffff", strokeWidth: 6, roughness: 0 },
                { type: "text", x: 70, y: 372, text: "Door", fontSize: 14, strokeColor: "#868e96" },
                { type: "arrow", x: 460, y: 40, points: [[0, 40], [0, 0]], strokeColor: "#868e96", roughness: 0 },
                { type: "text", x: 454, y: 0, text: "N", fontSize: 20, strokeColor: "#868e96" }];
        } },
        flow: { name: "Flowchart", sub: "Start, steps, a decision, end", grid: 20, els: () => [
            { type: "ellipse", id: "tfS", x: 120, y: 0, width: 160, height: 60, backgroundColor: "#a5d8ff", label: { text: "Start" } },
            { type: "rectangle", id: "tfA", x: 100, y: 120, width: 200, height: 70, backgroundColor: "#b2f2bb", label: { text: "Do the first step" } },
            { type: "diamond", id: "tfD", x: 110, y: 250, width: 180, height: 110, backgroundColor: "#ffec99", label: { text: "Worked?" } },
            { type: "rectangle", id: "tfB", x: 380, y: 270, width: 180, height: 70, backgroundColor: "#ffc9c9", label: { text: "Fix and retry" } },
            { type: "ellipse", id: "tfE", x: 120, y: 420, width: 160, height: 60, backgroundColor: "#a5d8ff", label: { text: "End" } },
            { type: "arrow", x: 200, y: 60, points: [[0, 0], [0, 60]], start: { id: "tfS" }, end: { id: "tfA" } },
            { type: "arrow", x: 200, y: 190, points: [[0, 0], [0, 60]], start: { id: "tfA" }, end: { id: "tfD" } },
            { type: "arrow", x: 290, y: 305, points: [[0, 0], [90, 0]], start: { id: "tfD" }, end: { id: "tfB" }, label: { text: "No" } },
            { type: "arrow", x: 200, y: 360, points: [[0, 0], [0, 60]], start: { id: "tfD" }, end: { id: "tfE" }, label: { text: "Yes" } },
        ] },
        org: { name: "Org chart", sub: "A lead, three teams, their people", grid: 20, els: () => {
            const box = (id, x, y, t, bg) => ({ type: "rectangle", id, x, y, width: 180, height: 64, backgroundColor: bg, roundness: { type: 3 }, label: { text: t } });
            const link = (a, b, ax, ay, bx, by) => ({ type: "arrow", x: ax, y: ay, points: [[0, 0], [bx - ax, by - ay]], start: { id: a }, end: { id: b }, endArrowhead: null });
            return [box("toL", 260, 0, "Head\nName", "#d0bfff"), box("toA", 20, 140, "Team A lead", "#a5d8ff"), box("toB", 260, 140, "Team B lead", "#a5d8ff"), box("toC", 500, 140, "Team C lead", "#a5d8ff"),
                box("toA1", 20, 280, "Person", "#e9ecef"), box("toB1", 260, 280, "Person", "#e9ecef"), box("toC1", 500, 280, "Person", "#e9ecef"),
                link("toL", "toA", 350, 64, 110, 140), link("toL", "toB", 350, 64, 350, 140), link("toL", "toC", 350, 64, 590, 140),
                link("toA", "toA1", 110, 204, 110, 280), link("toB", "toB1", 350, 204, 350, 280), link("toC", "toC1", 590, 204, 590, 280)];
        } },
        dfd: { name: "Data flow", sub: "Entities, processes, data stores", grid: 20, els: () => [
            { type: "rectangle", id: "tdU", x: 0, y: 100, width: 150, height: 70, backgroundColor: "#e9ecef", label: { text: "User" } },
            { type: "ellipse", id: "tdP", x: 260, y: 80, width: 180, height: 110, backgroundColor: "#a5d8ff", label: { text: "1. Process\nrequest" } },
            { type: "rectangle", id: "tdS", x: 540, y: 110, width: 170, height: 50, backgroundColor: "#ffec99", label: { text: "D1  Orders" } },
            { type: "rectangle", id: "tdX", x: 280, y: 290, width: 150, height: 70, backgroundColor: "#e9ecef", label: { text: "Payment\nprovider" } },
            { type: "arrow", x: 150, y: 135, points: [[0, 0], [110, 0]], start: { id: "tdU" }, end: { id: "tdP" }, label: { text: "order" } },
            { type: "arrow", x: 440, y: 135, points: [[0, 0], [100, 0]], start: { id: "tdP" }, end: { id: "tdS" }, label: { text: "save" } },
            { type: "arrow", x: 350, y: 190, points: [[0, 0], [0, 100]], start: { id: "tdP" }, end: { id: "tdX" }, label: { text: "charge" } },
        ] },
        lanes: { name: "Swimlanes", sub: "A workflow across three roles", grid: 20, els: () => {
            const lane = (y, t) => [{ type: "rectangle", x: 0, y, width: 820, height: 140, backgroundColor: "transparent", strokeStyle: "dashed", strokeColor: "#868e96" }, { type: "text", x: 12, y: y + 10, text: t, fontSize: 18, strokeColor: "#868e96" }];
            const step = (id, x, y, t) => ({ type: "rectangle", id, x, y, width: 150, height: 60, backgroundColor: "#b2f2bb", roundness: { type: 3 }, label: { text: t } });
            return [...lane(0, "Customer"), ...lane(140, "Sales"), ...lane(280, "Delivery"),
                step("tl1", 140, 40, "Asks for a quote"), step("tl2", 340, 180, "Sends the quote"), step("tl3", 540, 40, "Accepts"), step("tl4", 640, 320, "Delivers"),
                { type: "arrow", x: 290, y: 70, points: [[0, 0], [50, 140]], start: { id: "tl1" }, end: { id: "tl2" } },
                { type: "arrow", x: 490, y: 210, points: [[0, 0], [50, -140]], start: { id: "tl2" }, end: { id: "tl3" } },
                { type: "arrow", x: 615, y: 100, points: [[0, 0], [100, 220]], start: { id: "tl3" }, end: { id: "tl4" } }];
        } },
        part: { name: "Machine part", sub: "A plate with holes, 1 square = 5 mm", grid: 20, scale: { u: "mm", per: 5 }, els: () => {
            const hole = (x, y) => ({ type: "ellipse", x, y, width: 40, height: 40, strokeWidth: 2, roughness: 0, backgroundColor: "transparent" });
            const cl = (x, y, pts) => ({ type: "line", x, y, points: pts, strokeStyle: "dashed", strokeColor: "#868e96", strokeWidth: 1, roughness: 0 });
            return [{ type: "rectangle", x: 0, y: 0, width: 480, height: 320, strokeWidth: 3, roughness: 0, backgroundColor: "transparent", roundness: null },
                hole(40, 40), hole(400, 40), hole(40, 240), hole(400, 240), { type: "ellipse", x: 180, y: 100, width: 120, height: 120, strokeWidth: 2, roughness: 0, backgroundColor: "transparent" },
                cl(-20, 160, [[0, 0], [520, 0]]), cl(240, -20, [[0, 0], [0, 360]]),
                { type: "arrow", x: 0, y: 360, points: [[0, 0], [480, 0]], startArrowhead: "arrow", endArrowhead: "arrow", roughness: 0, strokeColor: "#868e96", customData: { dim: 1 } },
                { type: "text", x: 210, y: 368, text: "120 mm", fontSize: 16, strokeColor: "#868e96" },
                { type: "arrow", x: 520, y: 0, points: [[0, 0], [0, 320]], startArrowhead: "arrow", endArrowhead: "arrow", roughness: 0, strokeColor: "#868e96" },
                { type: "text", x: 532, y: 150, text: "80 mm", fontSize: 16, strokeColor: "#868e96" },
                { type: "text", x: 320, y: 105, text: "\u00d8 30 mm", fontSize: 14, strokeColor: "#868e96" }];
        } },
        mind: { name: "Mind map", sub: "One idea in the middle, branches around", grid: null, els: () => {
            const n = (id, x, y, t, bg) => ({ type: "ellipse", id, x, y, width: 170, height: 70, backgroundColor: bg, label: { text: t } });
            const a = (from, to, x, y, dx, dy) => ({ type: "arrow", x, y, points: [[0, 0], [dx, dy]], start: { id: from }, end: { id: to }, endArrowhead: null });
            return [n("tmC", 250, 160, "Main idea", "#d0bfff"), n("tm1", 0, 0, "Branch", "#a5d8ff"), n("tm2", 500, 0, "Branch", "#b2f2bb"), n("tm3", 0, 320, "Branch", "#ffec99"), n("tm4", 500, 320, "Branch", "#ffc9c9"),
                a("tmC", "tm1", 270, 175, -100, -105), a("tmC", "tm2", 400, 175, 100, -105), a("tmC", "tm3", 270, 215, -100, 105), a("tmC", "tm4", 400, 215, 100, 105)];
        } },
    };
    const TPL_IDS = Object.keys(TPL);
    async function tplElements(id) {
        const t = TPL[id] || TPL.blank, sk = t.els();
        if (!sk.length) return [];
        const L = await loadLib();
        return L.convertToExcalidrawElements(sk, { regenerateIds: true });
    }

    // ── Elements: what is stored, and joining two copies of one drawing ──
    // Stored: live elements as Excalidraw gives them, plus t (its last change), and {id, del: 1, t, version} for removed
    // ones (kept TOMB_MS, so a removal is never undone by an older copy). Joining picks, per element, the higher version
    // (Excalidraw raises it on every change), the lower versionNonce on a tie, as Excalidraw's own collaboration does.
    const elTomb = (e) => ({ id: e.id, del: 1, t: +e.t || +e.updated || now(), version: +e.version || 0 });
    function toStored(sceneEls) {
        const out = [];
        for (const e of sceneEls || []) {
            if (!e || typeof e.id !== "string") continue;
            if (e.isDeleted) out.push(elTomb(e));
            else out.push(Object.assign({}, e, { t: +e.updated || now() }));
        }
        return out;
    }
    const wins = (a, b) => (+a.version || 0) > (+b.version || 0) || ((+a.version || 0) === (+b.version || 0) && (+a.versionNonce || 0) < (+b.versionNonce || 0));
    // mine first (its order), then what only theirs has, placed after the element it follows there
    function joinEls(mine, theirs) {
        const tm = new Map((theirs || []).map((e) => [e.id, e])), out = [], seen = new Set();
        for (const e of mine || []) { const o = tm.get(e.id); out.push(o && wins(o, e) ? o : e); seen.add(e.id); }
        const pos = new Map(out.map((e, i) => [e.id, i]));
        let after = -1;
        for (const e of theirs || []) {
            if (seen.has(e.id)) { after = pos.get(e.id); continue; }
            out.splice(after + 1, 0, e); seen.add(e.id); after++;
            out.forEach((x, i) => pos.set(x.id, i));
        }
        const cut = now() - TOMB_MS;
        return out.filter((e) => !(e.del && (+e.t || 0) < cut));
    }
    const sceneOf = (els) => (els || []).filter((e) => e && !e.del);
    const fileIdsOf = (els) => [...new Set((els || []).filter((e) => e && !e.del && e.type === "image" && e.fileId).map((e) => e.fileId))];
    const sigOf = (els, app) => { let h = ""; for (const e of els) h += e.id + ":" + e.version + ":" + e.versionNonce + (e.isDeleted ? "d" : "") + ","; return h + "|" + JSON.stringify(app); };
    const cleanApp = (a) => {
        const o = a && typeof a === "object" ? a : {};
        const sc = o.scale && typeof o.scale === "object" ? o.scale : {};
        return { grid: o.grid === null ? null : [10, 20, 40].includes(+o.grid) ? +o.grid : null, theme: o.theme === "light" ? "light" : "dark", bg: /^#[0-9a-f]{3,8}$|^transparent$/i.test(o.bg || "") ? o.bg : "#ffffff", scale: { u: ["m", "cm", "mm", "ft", "in"].includes(sc.u) ? sc.u : "m", per: Number.isFinite(+sc.per) && +sc.per > 0 ? Math.min(1e6, +sc.per) : 0.5 } };
    };
    const cleanScene = (d) => ({ v: 1, els: (d && Array.isArray(d.els) ? d.els : []).filter((e) => e && typeof e.id === "string" && e.id.length < 80).slice(0, 50000), app: cleanApp(d && d.app) });

    // Images: pasted pictures are made smaller (longest side 1600 px, WebP) before they are kept, so a drawing with
    // screenshots syncs quickly; one value per image (skf:<page>:<file>), written once
    // a data: address as a Blob, read here (the locked pages' CSP does not let fetch() open data: addresses)
    const dataBlob = (u) => { const i = u.indexOf(","), head = u.slice(5, i), b64 = /;base64$/.test(head), raw = b64 ? atob(u.slice(i + 1)) : decodeURIComponent(u.slice(i + 1)); const out = new Uint8Array(raw.length); for (let k = 0; k < raw.length; k++) out[k] = raw.charCodeAt(k); return new Blob([out], { type: head.replace(/;base64$/, "") || "application/octet-stream" }); };
    async function shrink(dataURL, mime) {
        if (!/^data:image\/(png|jpeg|jpg|webp|bmp)/i.test(dataURL || "")) return { dataURL, mimeType: mime };
        try {
            const blob = dataBlob(dataURL);
            const bm = await createImageBitmap(blob);
            const k = Math.min(1, 1600 / Math.max(bm.width, bm.height));
            const c = document.createElement("canvas");
            c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
            c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
            if (bm.close) bm.close();
            const out = c.toDataURL("image/webp", 0.84);
            if (/^data:image\/webp/.test(out) && out.length < dataURL.length) return { dataURL: out, mimeType: "image/webp" };
        } catch (e) { /* keep the original */ }
        return { dataURL, mimeType: mime };
    }

    // ── Measuring: a page scale (units per grid square) turns lengths on the canvas into real ones ──
    const UNIT = { m: "m", cm: "cm", mm: "mm", ft: "ft", in: "in" };
    const fmtLen = (v, u) => { const a = Math.abs(v); const n = a >= 100 ? Math.round(v) : a >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100; return n.toLocaleString(undefined, { maximumFractionDigits: 2 }) + " " + UNIT[u]; };
    const realLen = (px, ed) => (px / (ed.grid || 20)) * ed.app.scale.per;
    const lineLen = (e) => { let s = 0; const p = e.points || []; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };

    // ── State ──
    let S = null; // { sec, host, held, list, prefs, folder, q, view, ed, offs, texts }

    window.__sketch = function (host, spec) {
        if (!St() || !St().ready()) return;
        if (!S || !S.sec.isConnected) open(host);
        route(String(spec || "sketch"));
    };

    // test hooks: the open drawing's Excalidraw API and its page id (read only, in this tab)
    window.__sketch.api = () => (S && S.ed && S.ed.api) || null;
    window.__sketch.page = () => (S && S.ed ? S.ed.id : "");
    // Closed from outside (the calendar opening), leaving the address to whoever opened the other
    window.__sketch.close = () => { if (S) close(false); };
    // What the Folders tab's chooser shows of Sketch Studio, read fresh from the store even while it is closed: every
    // folder and every sketch not in Trash, each with when it last changed (a sketch: its drawing or its name, folder,
    // tags; a folder: itself or any sketch in it or in a folder inside it)
    window.__sketch.recent = async () => {
        if (!St() || !St().ready()) return null;
        const r = await St().get("sketch-list");
        if (!r.ok) return null;
        const l = cleanList(r.data), rows = folderRows(l);
        publishList(l, rows);
        const pages = liveP(l).filter((p) => !p.trash).slice(0, 400);
        const drawn = await Promise.all(pages.map((p) => (S && S.thumbs.has(p.id) ? Promise.resolve(S.thumbs.get(p.id).t || 0) : St().get("skt:" + p.id).then((x) => (x.ok && x.data ? +x.data.t || 0 : 0), () => 0))));
        const at = new Map(pages.map((p, i) => [p.id, Math.max(p.t || 0, p.c || 0, drawn[i])]));
        const path = new Map(rows.map((x) => [x.id, (x.where ? x.where + " \u203a " : "") + x.name]));
        const fAt = new Map(rows.map((x) => [x.id, x.f.t || x.f.c || 0]));
        pages.forEach((p) => { for (let f = rows.find((x) => x.id === p.folder); f; f = rows.find((x) => x.id === f.f.parent)) fAt.set(f.id, Math.max(fAt.get(f.id), at.get(p.id))); });
        return {
            folders: rows.map((x) => ({ id: x.id, name: x.name, color: x.color, n: x.n, where: x.where, t: fAt.get(x.id) || 0 })),
            pages: pages.map((p) => ({ id: p.id, title: p.title, where: path.get(p.folder) || "", t: at.get(p.id) })),
        };
    };

    function open(host) {
        if (window.__calClose) window.__calClose(); // one of the calendar and Sketch Studio at a time
        const sec = document.createElement("section");
        sec.className = "sk";
        sec.setAttribute("aria-label", "Sketch Studio");
        host.hidden = true;
        host.after(sec);
        // the page width without the scrollbar (as the calendar does), so the wide home view never runs past the edge
        const fit = () => { const cs = getComputedStyle(document.body); sec.style.setProperty("--cal-vw", Math.max(280, document.documentElement.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)) + "px"); };
        fit();
        document.documentElement.classList.add("sk-open");
        const mark = (on) => document.querySelectorAll(".app-tabs__fold").forEach((x) => { if (on) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
        mark(true);
        const held = window.__pagePen; // the library's pen steps aside while Sketch Studio is open
        if (held) held.api.cleanup();
        S = { sec, host, held, list: { folders: [], pages: [] }, listOk: true, prefs: { view: "grid", sort: "edited", open: {} }, folder: "all", q: "", view: "", ed: null, offs: [], texts: null, thumbs: new Map(), busy: false };
        window.addEventListener("resize", fit);
        S.offs.push(() => window.removeEventListener("resize", fit));
        S.offs.push(() => mark(false));
        S.offs.push(St().watch(onStore));
        S.offs.push(St().onLock(() => close(false, true)));
        S.offs.push(St().preLock((key) => { if (S && S.ed) flushWith(S.ed, key); }));
        const onHash = () => { if (!S) return; if (!/^#sketch(=|$)/.test(location.hash)) close(false); else route(location.hash.slice(1)); };
        window.addEventListener("hashchange", onHash);
        S.offs.push(() => window.removeEventListener("hashchange", onHash));
        const onSync = () => { if (S && S.ed) status(); };
        window.addEventListener("sync-state", onSync);
        window.addEventListener("online", onSync); window.addEventListener("offline", onSync);
        S.offs.push(() => { window.removeEventListener("sync-state", onSync); window.removeEventListener("online", onSync); window.removeEventListener("offline", onSync); });
        const onKey = (e) => keys(e);
        document.addEventListener("keydown", onKey);
        S.offs.push(() => document.removeEventListener("keydown", onKey));
        const onUnload = () => { if (S && S.ed) flush(S.ed, true); };
        window.addEventListener("pagehide", onUnload);
        const onVis = () => { if (document.visibilityState === "hidden" && S && S.ed) flush(S.ed, true); };
        document.addEventListener("visibilitychange", onVis);
        S.offs.push(() => { window.removeEventListener("pagehide", onUnload); document.removeEventListener("visibilitychange", onVis); });
        warm();
    }

    function close(back, locked) {
        if (!S) return;
        const s = S;
        if (s.ed) closeEditor(s.ed, locked);
        S = null;
        s.offs.forEach((f) => { try { f(); } catch (e) { /* gone */ } });
        document.querySelectorAll(".sk-dlg, .sk-menu").forEach((x) => x.remove());
        s.sec.remove();
        s.host.hidden = false;
        document.documentElement.classList.remove("sk-open", "sk-edit");
        if (s.held && s.held.box.isConnected && window.__ink && !locked) window.__ink(s.held.box, s.held.opt);
        if (back !== false && /^#sketch/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
        if (window.__libShow) window.__libShow();
        window.scrollTo(0, 0);
    }

    async function route(spec) {
        if (!S) return;
        // the library's hash listener and ours both pass the same change: handle it once
        if (S.lastSpec === spec && now() - S.lastAt < 400) return;
        S.lastSpec = spec; S.lastAt = now();
        const m = /^sketch(?:=(.*))?$/.exec(spec) || [];
        const arg = m[1] || "";
        if (arg && !arg.startsWith("f:")) {
            const id = arg.split("&")[0];
            if (S.ed && S.ed.id === id) return;
            await readList();
            if (!S) return;
            const p = liveP(S.list).find((x) => x.id === id);
            if (!OKID.test(id) || !p) { toast(S.listOk ? "That sketch isn't on this device. It may have been deleted, or not synced here yet." : "Sketch Studio is saved under a different password, so it was left as it is."); history.replaceState(null, "", location.pathname + location.search + "#sketch"); route("sketch"); return; }
            openEditor(p);
            return;
        }
        if (S.ed) closeEditor(S.ed);
        const f = arg.slice(2);
        S.folder = f && (OKID.test(f) || ["all", "unfiled", "trash"].includes(f)) ? f : S.folder && S.view === "home" ? S.folder : "all";
        await home();
    }

    // ── Store events: another tab or device changed something ──
    function onStore(k, remote) {
        if (!S) return;
        if (k === "sketch-list" || k === "sketch-prefs") { if (remote) { clearTimeout(S.listT); S.listT = setTimeout(async () => { await readList(); if (!S) return; if (S.view === "home") drawHome(); else if (S.ed) edMeta(S.ed); }, 120); } return; }
        if (k.startsWith("skt:") && S.view === "home") { S.thumbs.delete(k.slice(4)); clearTimeout(S.thT); S.thT = setTimeout(() => { if (S && S.view === "home") drawCards(); }, 400); return; }
        if (k.startsWith("sk:")) { if (S.texts) S.texts.delete(k.slice(3)); if (remote && S.ed && k === "sk:" + S.ed.id) pullRemote(S.ed); return; }
        if (k.startsWith("skf:") && remote && S.ed && k.startsWith("skf:" + S.ed.id + ":")) pullFile(S.ed, k);
        if (k.startsWith("skvi:") && S.ed && k === "skvi:" + S.ed.id && S.ed.verOpen) drawVersions(S.ed);
    }

    async function readList() {
        const [l, p] = await Promise.all([St().get("sketch-list"), St().get("sketch-prefs")]);
        if (!S) return;
        S.listOk = l.ok;
        S.list = cleanList(l.data);
        if (p.ok && p.data && typeof p.data === "object") S.prefs = { view: p.data.view === "list" ? "list" : "grid", sort: ["edited", "name", "created"].includes(p.data.sort) ? p.data.sort : "edited", open: p.data.open && typeof p.data.open === "object" ? p.data.open : {} };
        publish();
    }
    // Names for Ctrl+K and the Folders tab (kept in memory only, forgotten on lock)
    function publish() {
        if (!S) return;
        S.rows = folderRows(S.list);
        publishList(S.list, S.rows);
    }
    function publishList(l, rows) {
        const path = new Map(rows.map((r) => [r.id, (r.where ? r.where + " \u203a " : "") + r.name]));
        St().titles(liveP(l).filter((p) => !p.trash).map((p) => ({ id: p.id, title: p.title, where: "Sketch Studio" + (path.get(p.folder) ? " \u203a " + path.get(p.folder) : "") })));
        St().folders(rows.map((r) => ({ id: r.id, name: r.name, color: r.color, n: r.n, where: r.where, d: r.d })));
    }
    async function listUpdate(fn) {
        if (!S || !S.listOk) { toast("Sketch Studio is saved under a different password, so nothing was changed."); return false; }
        const r = await St().update("sketch-list", (cur) => {
            const c = cleanList(cur);
            fn(c);
            const cut = now() - TOMB_MS;
            c.folders = c.folders.filter((x) => !(x.del && x.t < cut));
            c.pages = c.pages.filter((x) => !(x.del && x.t < cut));
            return c;
        });
        if (!r.ok) return false;
        if (S) { S.list = cleanList(r.data); publish(); }
        return true;
    }
    const prefsSave = () => { if (S) St().set("sketch-prefs", S.prefs); };

    // ── Home: folders on the left, sketches on the right ──
    async function home() {
        if (!S) return;
        S.view = "home";
        document.documentElement.classList.remove("sk-edit");
        await readList();
        if (!S || S.view !== "home") return;
        if (S.folder !== "all" && S.folder !== "unfiled" && S.folder !== "trash" && !liveF(S.list).some((f) => f.id === S.folder)) S.folder = "all";
        if (!S.sec.querySelector(".sk-home")) {
            S.sec.innerHTML = `<div class="sk-home">
<aside class="sk-side" aria-label="Folders">
<div class="sk-side__top"><button type="button" class="sk-ib sk-close" data-a="close" aria-label="Back to the library" title="Back to the library">${I.back}</button><h1 class="sk-brand">Sketch Studio</h1></div>
<button type="button" class="sk-btn sk-btn--pri sk-new" data-a="new">${I.plus}<span>New sketch</span></button>
<nav class="sk-nav"></nav>
<div class="sk-side__foot"><button type="button" class="sk-link" data-a="import">${I.up}<span>Import</span></button><span class="sk-sync" aria-live="polite"></span></div>
</aside>
<div class="sk-main">
<div class="sk-head"><button type="button" class="sk-ib sk-close sk-head__back" data-a="close" aria-label="Back to the library" title="Back to the library">${I.back}</button><button type="button" class="sk-ib sk-menu-btn" data-a="drawer" aria-label="Folders" aria-expanded="false" title="Folders">${I.folder}</button><div class="sk-head__t"><h2 class="sk-h"></h2><span class="sk-count"></span></div>
<label class="sk-search">${I.find}<input type="search" placeholder="Search names, tags and words in drawings" aria-label="Search sketches" autocomplete="off" spellcheck="false"><kbd>/</kbd></label>
<div class="sk-head__acts"><select class="sk-sel" aria-label="Sort"><option value="edited">Last edited</option><option value="name">Name</option><option value="created">Newest</option></select><div class="sk-seg" role="group" aria-label="Layout"><button type="button" data-a="grid" aria-label="Grid" title="Grid">${I.grid}</button><button type="button" data-a="list" aria-label="List" title="List">${I.list}</button></div><button type="button" class="sk-ib" data-a="folder-more" aria-label="Folder options" title="Folder options">${I.more}</button><button type="button" class="sk-btn sk-btn--pri sk-head__new" data-a="new" aria-label="New sketch">${I.plus}<span>New</span></button></div></div>
<div class="sk-cards" role="list"></div>
</div>
<div class="sk-scrim" data-a="drawer-x"></div>
</div>`;
            const h = S.sec.querySelector(".sk-home");
            h.addEventListener("click", homeClick);
            h.addEventListener("contextmenu", (e) => { const c = e.target.closest("[data-page]"); if (c) { e.preventDefault(); pageMenu(c.dataset.page, e); } });
            h.addEventListener("keydown", homeKey);
            const q = h.querySelector(".sk-search input");
            q.value = S.q;
            q.addEventListener("input", () => { S.q = q.value; clearTimeout(S.qT); S.qT = setTimeout(drawCards, 120); });
            h.querySelector(".sk-sel").addEventListener("change", (e) => { S.prefs.sort = e.target.value; prefsSave(); drawCards(); });
            dragWire(h);
        }
        drawHome();
        syncLine();
    }
    function drawHome() { if (!S || S.view !== "home") return; drawNav(); drawCards(); }
    function drawNav() {
        const nav = S.sec.querySelector(".sk-nav");
        if (!nav) return;
        const pages = liveP(S.list), live = pages.filter((p) => !p.trash), fl = liveF(S.list);
        const rows = S.rows || folderRows(S.list), total = new Map(rows.map((r) => [r.id, r.n]));
        const count = (id) => total.get(id) || 0;
        const row = (id, icon, name, n, extra) => `<button type="button" class="sk-nav__i${S.folder === id ? " is-on" : ""}" data-folder="${id}" ${S.folder === id ? 'aria-current="true"' : ""} ${extra || ""}>${icon}<span class="sk-nav__n">${esc(name)}</span>${n ? `<span class="sk-nav__c">${n}</span>` : ""}</button>`;
        const tree = (p, d) => fl.filter((f) => f.parent === p).sort(byName).map((f) => {
            const kids = fl.some((x) => x.parent === f.id), open = !!S.prefs.open[f.id];
            return `<div class="sk-tree" style="--d:${d}"><div class="sk-tree__row">${kids ? `<button type="button" class="sk-twist${open ? " is-open" : ""}" data-twist="${f.id}" aria-label="${open ? "Fold" : "Unfold"} ${esc(f.name)}" aria-expanded="${open}">${I.chev}</button>` : '<span class="sk-twist sk-twist--none"></span>'}${row(f.id, `<span class="sk-fdot" style="--c:${f.color || "var(--fg-subtle)"}">${I.folder}</span>`, f.name, count(f.id), `draggable="true" data-drop="${f.id}" data-dragf="${f.id}"`)}</div>${kids && open ? tree(f.id, d + 1) : ""}</div>`;
        }).join("");
        const trashN = pages.filter((p) => p.trash).length;
        const dup = dupPair(rows);
        const dupHtml = dup ? `<div class="sk-dup" role="note"><p>${dup.from.f.parent === dup.into.id ? `\u201c${esc(dup.from.name)}\u201d is inside a folder of the same name.` : `Two folders are named \u201c${esc(dup.into.name)}\u201d.`}</p><button type="button" class="sk-btn sk-btn--s" data-a="merge-dup" data-from="${dup.from.id}" data-into="${dup.into.id}">Merge them</button></div>` : "";
        nav.innerHTML = row("all", I.all, "All sketches", live.length, 'data-drop=""') + row("unfiled", I.inbox, "No folder", live.filter((p) => !p.folder || !fl.some((f) => f.id === p.folder)).length, 'data-drop=""') +
            `<div class="sk-nav__h"><span>Folders</span><button type="button" class="sk-ib sk-ib--s" data-a="new-folder" aria-label="New folder" title="New folder">${I.folderPlus}</button></div>` + dupHtml +
            (fl.length ? tree("", 0) : `<p class="sk-nav__empty">Folders keep plans, diagrams and parts apart. <button type="button" class="sk-link" data-a="new-folder">Make one</button></p>`) +
            `<div class="sk-nav__sep"></div>` + row("trash", I.trash, "Trash", trashN, "");
    }
    function folderName(id) { const f = liveF(S.list).find((x) => x.id === id); return f ? f.name : ""; }
    function descendants(id) { const fl = liveF(S.list), out = new Set([id]); let grew = true; while (grew) { grew = false; for (const f of fl) if (out.has(f.parent) && !out.has(f.id)) { out.add(f.id); grew = true; } } return out; }
    async function textsOf() {
        if (S.texts) return S.texts;
        const m = new Map();
        for (const p of liveP(S.list)) {
            const r = await St().get("sk:" + p.id);
            const els = r.ok && r.data && Array.isArray(r.data.els) ? r.data.els : [];
            m.set(p.id, els.filter((e) => e && !e.del && e.type === "text" && typeof e.text === "string").map((e) => e.text).join(" \u00b7 "));
            if (!S) return m;
        }
        S.texts = m;
        return m;
    }
    async function thumbOf(id) {
        if (S.thumbs.has(id)) return S.thumbs.get(id);
        const r = await St().get("skt:" + id);
        const v = r.ok && r.data && typeof r.data.img === "string" && /^data:image\/(webp|png|jpeg);base64,/.test(r.data.img) ? { img: r.data.img, t: +r.data.t || 0, n: +r.data.n || 0 } : { img: "", t: 0, n: 0 };
        if (S) S.thumbs.set(id, v);
        return v;
    }
    async function drawCards() {
        if (!S || S.view !== "home") return;
        const box = S.sec.querySelector(".sk-cards");
        if (!box) return;
        const seq = (S.drawSeq = (S.drawSeq || 0) + 1);
        const fl = liveF(S.list), all = liveP(S.list);
        let pages;
        const fid = S.folder;
        if (fid === "trash") pages = all.filter((p) => p.trash);
        else if (fid === "all") pages = all.filter((p) => !p.trash);
        else if (fid === "unfiled") pages = all.filter((p) => !p.trash && (!p.folder || !fl.some((f) => f.id === p.folder)));
        else { const inside = descendants(fid); pages = all.filter((p) => !p.trash && inside.has(p.folder)); }
        const head = fid === "all" ? "All sketches" : fid === "unfiled" ? "No folder" : fid === "trash" ? "Trash" : folderName(fid);
        S.sec.querySelector(".sk-h").textContent = head;
        S.sec.querySelector(".sk-sel").value = S.prefs.sort;
        S.sec.querySelectorAll(".sk-seg [data-a]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.a === S.prefs.view)));
        S.sec.querySelector('[data-a="folder-more"]').hidden = !(OKID.test(fid) || fid === "trash");
        box.classList.toggle("is-list", S.prefs.view === "list");
        await Promise.all(pages.map((p) => thumbOf(p.id)));
        if (!S || seq !== S.drawSeq) return;
        const q = S.q.trim().toLowerCase();
        const hits = new Map();
        if (q) {
            const words = q.split(/\s+/).filter(Boolean), texts = await textsOf();
            if (!S || seq !== S.drawSeq) return;
            pages = pages.filter((p) => {
                const meta = (p.title + " " + p.tags.join(" ") + " " + folderName(p.folder)).toLowerCase(), body = (texts.get(p.id) || "").toLowerCase();
                const ok = words.every((w) => meta.includes(w) || body.includes(w));
                if (ok && !words.every((w) => meta.includes(w))) { const t = texts.get(p.id) || "", i = t.toLowerCase().indexOf(words.find((w) => !meta.includes(w))); hits.set(p.id, (i > 30 ? "\u2026" : "") + t.slice(Math.max(0, i - 30), i + 70)); }
                return ok;
            });
        }
        const edited = (p) => (S.thumbs.get(p.id) || {}).t || p.t || p.c;
        const sort = S.prefs.sort;
        pages.sort((a, b) => (sort === "name" ? byName(a, b) : sort === "created" ? b.c - a.c : edited(b) - edited(a)));
        S.sec.querySelector(".sk-count").textContent = pages.length ? plural(pages.length, "sketch").replace("sketchs", "sketches") : "";
        if (!pages.length) {
            box.innerHTML = q ? `<div class="sk-empty"><p class="sk-empty__t">Nothing matches \u201c${esc(S.q.trim())}\u201d</p><p>Search looks at names, tags, folders and the words written in each drawing.</p></div>`
                : fid === "trash" ? `<div class="sk-empty">${I.trash}<p class="sk-empty__t">Trash is empty</p><p>Sketches you remove wait here until you delete them for good.</p></div>`
                : `<div class="sk-empty">${I.sketch}<p class="sk-empty__t">${fid === "all" ? "Draw your first sketch" : "This folder is empty"}</p><p>House plans, workflows, org charts, data flows, machine parts, or a picture to draw on.</p><button type="button" class="sk-btn sk-btn--pri" data-a="new">${I.plus}<span>New sketch</span></button></div>`;
            return;
        }
        box.innerHTML = pages.map((p) => {
            const th = S.thumbs.get(p.id) || {}, where = fid === "all" || q ? folderName(p.folder) : "";
            const meta = [where, p.trash ? "removed " + ago(p.trash) : "edited " + ago(edited(p))].filter(Boolean).join(" \u00b7 ");
            return `<div class="sk-card" role="listitem" data-page="${p.id}" draggable="${p.trash ? "false" : "true"}"><button type="button" class="sk-card__open" data-open="${p.id}" aria-label="Open ${esc(p.title)}"><span class="sk-card__th">${th.img ? `<img src="${th.img}" alt="" loading="lazy" decoding="async">` : `<span class="sk-card__ph">${I.sketch}<small>${esc((TPL[p.tpl] || TPL.blank).name)}</small></span>`}</span><span class="sk-card__b"><span class="sk-card__t">${esc(p.title)}</span><span class="sk-card__m">${esc(meta)}</span>${p.tags.length ? `<span class="sk-tags">${p.tags.map((g) => `<span class="sk-tag">${esc(g)}</span>`).join("")}</span>` : ""}${hits.get(p.id) ? `<span class="sk-card__hit">${esc(hits.get(p.id))}</span>` : ""}</span></button><button type="button" class="sk-ib sk-card__more" data-more="${p.id}" aria-label="Options for ${esc(p.title)}" title="Options">${I.more}</button></div>`;
        }).join("");
    }
    function syncLine() {
        const el = S && S.sec.querySelector(".sk-sync");
        if (!el) return;
        St().sync().then((s) => {
            if (!el.isConnected || !s) return;
            el.innerHTML = !s.on ? `${I.cloud}<span title="Turn it on in Data and backup, in the library">Sync is off</span>` : s.online === false ? `${I.cloud}<span>Offline \u00b7 saved here</span>` : s.err && s.stopped ? `${I.warn}<span>Sync stopped</span>` : `${I.check}<span>${s.running ? "Syncing\u2026" : s.last ? "Synced " + ago(s.last) : "Sync on"}</span>`;
        }).catch(() => {});
    }
    function homeClick(e) {
        const t = e.target;
        const twist = t.closest("[data-twist]");
        if (twist) { const id = twist.dataset.twist; if (S.prefs.open[id]) delete S.prefs.open[id]; else S.prefs.open[id] = 1; prefsSave(); drawNav(); return; }
        const f = t.closest("[data-folder]");
        if (f) { S.folder = f.dataset.folder; drawer(false, true); history.replaceState(null, "", location.pathname + location.search + "#sketch" + (S.folder === "all" ? "" : "=f:" + S.folder)); drawHome(); return; }
        const o = t.closest("[data-open]");
        if (o) { const p = liveP(S.list).find((x) => x.id === o.dataset.open); if (p && p.trash) { pageMenu(p.id, e); return; } location.hash = "sketch=" + o.dataset.open; return; }
        const more = t.closest("[data-more]");
        if (more) { pageMenu(more.dataset.more, more); return; }
        const a = t.closest("[data-a]");
        if (!a) return;
        const act = a.dataset.a;
        if (act !== "drawer" && act !== "drawer-x" && act !== "grid" && act !== "list") drawer(false, true);
        if (act === "close") close();
        else if (act === "new") newSketch();
        else if (act === "new-folder") newFolder(""); // a folder inside another is made from that folder's own menu
        else if (act === "merge-dup") mergeFolder(a.dataset.from, a.dataset.into);
        else if (act === "import") importFiles(null);
        else if (act === "grid" || act === "list") { S.prefs.view = act; prefsSave(); drawCards(); }
        else if (act === "folder-more") folderMenu(S.folder, a);
        else if (act === "drawer") drawer(true);
        else if (act === "drawer-x") drawer(false);
    }
    // the folders slide in on narrow screens
    function drawer(on, quiet) {
        const h = S && S.sec.querySelector(".sk-home");
        if (!h || h.classList.contains("is-drawer") === on) return;
        h.classList.toggle("is-drawer", on);
        const b = h.querySelector(".sk-menu-btn");
        if (b) b.setAttribute("aria-expanded", String(on));
        if (on) { const f = h.querySelector(".sk-nav__i.is-on") || h.querySelector(".sk-new"); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30); }
        else if (!quiet && b && b.offsetParent) b.focus({ preventScroll: true });
    }
    function homeKey(e) {
        if (e.key === "Escape" && S.sec.querySelector(".sk-home.is-drawer")) { e.preventDefault(); drawer(false); return; }
        // arrow keys move between cards, like a grid
        const c = e.target.closest(".sk-card__open");
        if (!c || !/^Arrow/.test(e.key)) return;
        const cards = [...S.sec.querySelectorAll(".sk-card__open")], i = cards.indexOf(c);
        if (i < 0) return;
        const box = S.sec.querySelector(".sk-cards"), w = c.getBoundingClientRect().width || 1;
        const per = box.classList.contains("is-list") ? 1 : Math.max(1, Math.round(box.getBoundingClientRect().width / (w + 16)));
        const j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowDown" ? i + per : i - per;
        if (cards[j]) { e.preventDefault(); cards[j].focus(); }
    }
    // Drag a card onto a folder to move it; drag a folder onto another to put it inside
    function dragWire(h) {
        let drag = null;
        h.addEventListener("dragstart", (e) => {
            const c = e.target.closest("[data-page]"), f = e.target.closest("[data-dragf]");
            if (c && c.getAttribute("draggable") === "true") drag = { page: c.dataset.page };
            else if (f) drag = { folder: f.dataset.dragf };
            else return;
            e.dataTransfer.effectAllowed = "move";
            try { e.dataTransfer.setData("text/plain", "sketch"); } catch (err) { /* old browser */ }
            h.classList.add("is-dragging");
        });
        h.addEventListener("dragend", () => { drag = null; h.classList.remove("is-dragging"); h.querySelectorAll(".is-drop").forEach((x) => x.classList.remove("is-drop")); });
        h.addEventListener("dragover", (e) => {
            const d = e.target.closest("[data-drop]");
            if (!drag || !d) return;
            if (drag.folder && descendants(drag.folder).has(d.dataset.drop)) return;
            e.preventDefault();
            h.querySelectorAll(".is-drop").forEach((x) => { if (x !== d) x.classList.remove("is-drop"); });
            d.classList.add("is-drop");
        });
        h.addEventListener("dragleave", (e) => { const d = e.target.closest("[data-drop]"); if (d && !d.contains(e.relatedTarget)) d.classList.remove("is-drop"); });
        h.addEventListener("drop", async (e) => {
            const d = e.target.closest("[data-drop]");
            if (!drag || !d) return;
            e.preventDefault();
            const to = d.dataset.drop, what = drag;
            drag = null;
            if (what.page) { await movePage(what.page, to); }
            else if (what.folder && !descendants(what.folder).has(to)) { await listUpdate((c) => { const f = c.folders.find((x) => x.id === what.folder && !x.del); if (f) { f.parent = to; f.t = now(); } }); if (to) S.prefs.open[to] = 1; prefsSave(); drawHome(); }
        });
    }

    // ── Menus ──
    function menu(anchor, items) {
        document.querySelectorAll(".sk-menu").forEach((x) => x.remove());
        const m = document.createElement("div");
        m.className = "sk-menu";
        m.setAttribute("role", "menu");
        m.innerHTML = items.filter(Boolean).map((it, i) => (it === "-" ? '<div class="sk-menu__sep" role="separator"></div>' : `<button type="button" role="menuitem" class="sk-menu__i${it.danger ? " is-danger" : ""}" data-i="${i}">${it.icon || ""}<span>${esc(it.t)}</span>${it.k ? `<kbd>${esc(it.k)}</kbd>` : ""}</button>`)).join("");
        document.body.appendChild(m);
        const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.clientX, right: anchor.clientX, top: anchor.clientY, bottom: anchor.clientY };
        const mw = m.offsetWidth, mh = m.offsetHeight, vw = innerWidth, vh = innerHeight;
        m.style.left = Math.max(8, Math.min(vw - mw - 8, r.right - mw)) + "px";
        m.style.top = (r.bottom + mh + 8 < vh ? r.bottom + 6 : Math.max(8, r.top - mh - 6)) + "px";
        const prev = document.activeElement, w0 = innerWidth;
        const done = () => { m.remove(); document.removeEventListener("pointerdown", out, true); document.removeEventListener("keydown", key, true); window.removeEventListener("resize", onSize); if (prev && prev.isConnected && prev.focus) prev.focus({ preventScroll: true }); };
        // a turned screen closes it; the on-screen keyboard going away or the address bar sliding (height only) does not
        const onSize = () => { if (Math.abs(innerWidth - w0) > 40) done(); else m.style.top = Math.max(8, Math.min(innerHeight - m.offsetHeight - 8, parseFloat(m.style.top) || 8)) + "px"; };
        const out = (e) => { if (!m.contains(e.target)) done(); };
        const key = (e) => {
            const l = [...m.querySelectorAll(".sk-menu__i")], i = l.indexOf(document.activeElement);
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(); }
            else if (e.key === "ArrowDown") { e.preventDefault(); l[(i + 1) % l.length].focus(); }
            else if (e.key === "ArrowUp") { e.preventDefault(); l[(i - 1 + l.length) % l.length].focus(); }
            else if (e.key === "Tab") { e.preventDefault(); done(); }
            e.stopPropagation();
        };
        m.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (!b) return; const it = items.filter(Boolean)[+b.dataset.i]; done(); if (it && it.run) it.run(); });
        setTimeout(() => { document.addEventListener("pointerdown", out, true); }, 0);
        document.addEventListener("keydown", key, true);
        window.addEventListener("resize", onSize);
        const f = m.querySelector(".sk-menu__i"); if (f) f.focus({ preventScroll: true });
    }
    function pageMenu(id, anchor) {
        const p = liveP(S.list).find((x) => x.id === id);
        if (!p) return;
        if (p.trash) return menu(anchor, [{ t: "Put back", icon: I.restore, run: () => trashPage(id, false) }, "-", { t: "Delete for good", icon: I.trash, danger: true, run: () => deleteForGood([id]) }]);
        menu(anchor, [
            { t: "Open", icon: I.sketch.replace(/width="30" height="30"/, 'width="16" height="16"'), run: () => { location.hash = "sketch=" + id; } },
            { t: "Rename", run: () => renamePage(id) },
            { t: "Move to folder", icon: I.folder, run: () => pickFolder("Move \u201c" + p.title + "\u201d to", p.folder).then((f) => { if (f != null) movePage(id, f); }) },
            { t: "Tags", run: () => tagsPage(id) },
            { t: "Duplicate", run: () => duplicate(id) },
            { t: "Download (.excalidraw)", icon: I.down, run: () => downloadPages([id]) },
            "-",
            { t: "Move to Trash", icon: I.trash, danger: true, run: () => trashPage(id, true) },
        ]);
    }
    function folderMenu(fid, anchor) {
        if (fid === "trash") {
            const ids = liveP(S.list).filter((p) => p.trash).map((p) => p.id);
            return menu(anchor, [{ t: "Empty Trash", icon: I.trash, danger: true, run: () => deleteForGood(ids) }]);
        }
        const f = liveF(S.list).find((x) => x.id === fid);
        if (!f) return;
        menu(anchor, [
            { t: "New sketch here", icon: I.plus, run: () => newSketch() },
            { t: "New folder inside", icon: I.folderPlus, run: () => newFolder(fid) },
            { t: "Rename folder", run: () => promptBox("Rename folder", f.name).then((n) => { if (n) listUpdate((c) => { const x = c.folders.find((y) => y.id === fid && !y.del); if (x) { x.name = n.slice(0, 80); x.t = now(); } }).then(drawHome); }) },
            { t: "Colour", run: () => folderColour(fid) },
            { t: "Move folder", icon: I.folder, run: () => pickFolder("Move \u201c" + f.name + "\u201d into", f.parent, descendants(fid)).then((to) => { if (to != null && !descendants(fid).has(to)) listUpdate((c) => { const x = c.folders.find((y) => y.id === fid && !y.del); if (x) { x.parent = to; x.t = now(); } }).then(drawHome); }) },
            { t: "Merge into another folder", run: () => pickFolder("Merge \u201c" + f.name + "\u201d into", "", descendants(fid), true).then((to) => { if (to && !descendants(fid).has(to)) mergeFolder(fid, to); }) },
            { t: "Download folder (.zip)", icon: I.down, run: () => { const inside = descendants(fid); downloadPages(liveP(S.list).filter((p) => !p.trash && inside.has(p.folder)).map((p) => p.id), f.name); } },
            "-",
            { t: "Delete folder", icon: I.trash, danger: true, run: () => deleteFolder(fid) },
        ]);
    }
    function folderColour(fid) {
        const f = liveF(S.list).find((x) => x.id === fid);
        if (!f) return;
        dialog({ title: "Folder colour", html: `<div class="sk-colors">${["", ...COLORS].map((c) => `<button type="button" class="sk-color${(f.color || "") === c ? " is-on" : ""}" data-c="${c}" style="--c:${c || "var(--fg-subtle)"}" aria-label="${c || "No colour"}" aria-pressed="${(f.color || "") === c}"></button>`).join("")}</div>`, onClick: (e, d, done) => { const b = e.target.closest("[data-c]"); if (b) done(b.dataset.c); } })
            .then((c) => { if (c != null) listUpdate((l) => { const x = l.folders.find((y) => y.id === fid && !y.del); if (x) { x.color = c; x.t = now(); } }).then(drawHome); });
    }

    // ── Actions ──
    async function newFolder(parent) {
        const n = await promptBox(parent ? "New folder in \u201c" + folderName(parent) + "\u201d" : "New folder", "", "Create", "e.g. House, Work diagrams, Bike parts");
        if (!n) return;
        const twin = liveF(S.list).find((x) => x.parent === (parent || "") && sameName(x.name, n));
        if (twin) { toast("There's already a folder named \u201c" + twin.name + "\u201d here, so it's open now."); openFolder(twin.id); return; }
        const id = uid();
        if (await listUpdate((c) => { c.folders.push({ id, name: n.slice(0, 80), parent: parent || "", color: "", t: now(), c: now() }); })) {
            if (parent) S.prefs.open[parent] = 1;
            prefsSave();
            S.folder = id;
            history.replaceState(null, "", location.pathname + location.search + "#sketch=f:" + id);
            drawHome();
        }
    }
    function openFolder(id) {
        S.folder = id;
        const up = liveF(S.list).find((x) => x.id === id);
        for (let x = up && liveF(S.list).find((y) => y.id === up.parent); x; x = liveF(S.list).find((y) => y.id === x.parent)) S.prefs.open[x.id] = 1;
        prefsSave();
        history.replaceState(null, "", location.pathname + location.search + "#sketch=f:" + id);
        drawHome();
    }
    // Merge one folder into another: its sketches and the folders inside it move there, then it is removed. Undo puts
    // it back as it was, with each sketch and folder in it again.
    async function mergeFolder(from, into) {
        const fl = liveF(S.list), a = fl.find((x) => x.id === from), b = fl.find((x) => x.id === into);
        if (!a || !b || from === into || descendants(from).has(into)) return;
        const was = Object.assign({}, a), pages = [], kids = [];
        const ok = await listUpdate((c) => {
            const t = now();
            c.pages.forEach((p) => { if (!p.del && p.folder === from) { p.folder = into; p.t = t; pages.push(p.id); } });
            c.folders.forEach((f) => { if (!f.del && f.parent === from) { f.parent = into; f.t = t; kids.push(f.id); } });
            c.folders = c.folders.map((f) => (f.id === from ? { id: f.id, del: 1, t } : f));
        });
        if (!ok) return;
        if (S.folder === from) openFolder(into); else { S.prefs.open[into] = 1; prefsSave(); drawHome(); }
        undoToast("Merged \u201c" + was.name + "\u201d into \u201c" + b.name + "\u201d", async () => {
            const back = await listUpdate((c) => {
                const t = now(), pset = new Set(pages), kset = new Set(kids);
                c.folders = c.folders.filter((f) => f.id !== from);
                c.folders.push(Object.assign({}, was, { t }));
                c.pages.forEach((p) => { if (!p.del && pset.has(p.id) && p.folder === into) { p.folder = from; p.t = t; } });
                c.folders.forEach((f) => { if (!f.del && kset.has(f.id) && f.parent === into) { f.parent = from; f.t = t; } });
            });
            if (back && S) { if (S.view === "home") drawHome(); toast("Put back"); }
        });
    }
    async function newSketch() {
        const html = `<div class="sk-tpls">${TPL_IDS.map((k, i) => `<button type="button" class="sk-tpl" data-tpl="${k}" ${i === 0 ? "autofocus" : ""}><span class="sk-tpl__art sk-tpl__art--${k}" aria-hidden="true"></span><b>${esc(TPL[k].name)}</b><small>${esc(TPL[k].sub)}</small></button>`).join("")}</div><label class="sk-field"><span>Name</span><input class="sk-in" type="text" maxlength="120" placeholder="Untitled"></label>`;
        const r = await dialog({ title: "New sketch", wide: true, html, cancel: "Cancel", onClick: (e, d, done) => { const b = e.target.closest("[data-tpl]"); if (b) done({ tpl: b.dataset.tpl, name: d.querySelector(".sk-in").value.trim() }); } });
        if (!r) return;
        await createPage(r.tpl, r.name || (r.tpl === "blank" ? "Untitled" : TPL[r.tpl].name), OKID.test(S.folder) ? S.folder : "");
    }
    async function createPage(tpl, title, folder, els, files, app) {
        const id = uid(), t = TPL[tpl] || TPL.blank;
        let elements = els;
        try { if (!elements) elements = await tplElements(tpl); } catch (e) { toast("The drawing tools could not load. Check the connection and try again."); return null; }
        const scene = { v: 1, els: toStored(elements), app: cleanApp(app || { grid: t.grid === undefined ? null : t.grid, theme: document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark", scale: t.scale }) };
        for (const f of Object.values(files || {})) { if (f && f.id && f.dataURL) await St().set("skf:" + id + ":" + String(f.id).replace(/[^\w-]/g, "").slice(0, 80), { id: f.id, mimeType: f.mimeType, dataURL: f.dataURL, created: +f.created || now(), t: now() }); }
        const w = await St().set("sk:" + id, scene);
        if (!w.ok) { toast("Could not save the new sketch on this device."); return null; }
        const ok = await listUpdate((c) => { c.pages.push({ id, title: String(title || "Untitled").slice(0, 120), folder: folder || "", tags: [], tpl: TPL[tpl] ? tpl : "blank", t: now(), c: now(), trash: 0 }); });
        if (!ok) { St().remove("sk:" + id); return null; }
        if (!els) location.hash = "sketch=" + id;
        return id;
    }
    async function renamePage(id) {
        const p = liveP(S.list).find((x) => x.id === id);
        if (!p) return;
        const n = await promptBox("Rename sketch", p.title);
        if (!n) return;
        await listUpdate((c) => { const x = c.pages.find((y) => y.id === id && !y.del); if (x) { x.title = n.slice(0, 120); x.t = now(); } });
        if (S.view === "home") drawHome(); else if (S.ed) edMeta(S.ed);
    }
    async function tagsPage(id) {
        const p = liveP(S.list).find((x) => x.id === id);
        if (!p) return;
        const n = await promptBox("Tags (separated by commas)", p.tags.join(", "), "Save", "e.g. ground floor, draft");
        if (n == null) return;
        await listUpdate((c) => { const x = c.pages.find((y) => y.id === id && !y.del); if (x) { x.tags = n.split(",").map((g) => g.trim().slice(0, 30)).filter(Boolean).slice(0, 12); x.t = now(); } });
        if (S.view === "home") drawHome();
    }
    async function movePage(id, folder) {
        const ok = await listUpdate((c) => { const x = c.pages.find((y) => y.id === id && !y.del); if (x) { x.folder = folder || ""; x.t = now(); } });
        if (ok) { toast(folder ? "Moved to \u201c" + folderName(folder) + "\u201d" : "Moved out of its folder"); if (S.view === "home") drawHome(); else if (S.ed) edMeta(S.ed); }
    }
    async function trashPage(id, on) {
        const p = liveP(S.list).find((x) => x.id === id);
        const ok = await listUpdate((c) => { const x = c.pages.find((y) => y.id === id && !y.del); if (x) { x.trash = on ? now() : 0; x.t = now(); if (!on && x.folder && !c.folders.some((f) => f.id === x.folder && !f.del)) x.folder = ""; } });
        if (!ok) return;
        if (on) {
            if (S.ed && S.ed.id === id) { location.hash = "sketch"; }
            undoToast("\u201c" + (p ? p.title : "Sketch") + "\u201d moved to Trash", () => trashPage(id, false));
        } else toast("Put back");
        if (S.view === "home") drawHome();
    }
    // the library's own message, with its Undo button
    const undoToast = (msg, undo) => { if (window.__toast) window.__toast(msg, "Undo", undo); };
    async function deleteForGood(ids) {
        if (!ids.length) return;
        if (!(await confirmBox(ids.length === 1 ? "Delete this sketch for good?" : "Delete " + ids.length + " sketches for good?", "Its drawing, pictures and saved versions are removed from every device that syncs. This can't be undone.", "Delete", true))) return;
        const set = new Set(ids);
        const ok = await listUpdate((c) => { c.pages = c.pages.map((x) => (set.has(x.id) ? { id: x.id, del: 1, t: now() } : x)); });
        if (!ok) return;
        for (const id of ids) {
            St().remove("sk:" + id); St().remove("skt:" + id); St().remove("skvi:" + id);
            St().keys("skv:" + id + ":").forEach((k) => St().remove(k));
            St().keys("skf:" + id + ":").forEach((k) => St().remove(k));
            S.thumbs.delete(id); if (S.texts) S.texts.delete(id);
        }
        toast(ids.length === 1 ? "Deleted" : plural(ids.length, "sketch").replace("sketchs", "sketches") + " deleted");
        drawHome();
    }
    async function deleteFolder(fid) {
        const inside = descendants(fid), n = liveP(S.list).filter((p) => !p.trash && inside.has(p.folder)).length;
        if (!(await confirmBox("Delete \u201c" + folderName(fid) + "\u201d?", n ? `Its ${n === 1 ? "sketch moves" : n + " sketches move"} to Trash, where you can put ${n === 1 ? "it" : "them"} back. Folders inside it are deleted too.` : "Folders inside it are deleted too. It holds no sketches.", "Delete folder", true))) return;
        const ok = await listUpdate((c) => {
            c.pages.forEach((p) => { if (!p.del && inside.has(p.folder)) { if (!p.trash) p.trash = now(); p.folder = ""; p.t = now(); } });
            c.folders = c.folders.map((f) => (inside.has(f.id) ? { id: f.id, del: 1, t: now() } : f));
        });
        if (ok) { S.folder = "all"; history.replaceState(null, "", location.pathname + location.search + "#sketch"); drawHome(); toast("Folder deleted"); }
    }
    async function duplicate(id) {
        const p = liveP(S.list).find((x) => x.id === id);
        const r = await St().get("sk:" + id);
        if (!p || !r.ok) { toast("Could not open that sketch to copy it."); return; }
        const scene = cleanScene(r.data), files = {};
        for (const k of St().keys("skf:" + id + ":")) { const f = await St().get(k); if (f.ok && f.data) files[f.data.id] = f.data; }
        const nid = await createPage(p.tpl, p.title + " (copy)", p.folder, sceneOf(scene.els), files, scene.app);
        if (nid) { toast("Copied"); const th = await St().get("skt:" + id); if (th.ok && th.data) await St().set("skt:" + nid, th.data); S.thumbs.delete(nid); if (S.view === "home") drawHome(); }
    }

    // ── Download and import ──
    const enc = new TextEncoder();
    const concat = (parts) => { let n = 0; parts.forEach((p) => { n += p.length; }); const out = new Uint8Array(n); let o = 0; parts.forEach((p) => { out.set(p, o); o += p.length; }); return out; };
    let crcT = null;
    function crc32(b) { if (!crcT) { crcT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; } } let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
    function zipStore(files) {
        const parts = [], central = []; let off = 0;
        files.forEach((f) => {
            const name = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
            const h = new DataView(new ArrayBuffer(30));
            h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, name.length, true);
            parts.push(new Uint8Array(h.buffer), name, f.data);
            const c = new DataView(new ArrayBuffer(46));
            c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
            central.push(new Uint8Array(c.buffer), name);
            off += 30 + name.length + sz;
        });
        const cd = concat(central), e = new DataView(new ArrayBuffer(22));
        e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cd.length, true); e.setUint32(16, off, true);
        return concat([...parts, cd, new Uint8Array(e.buffer)]);
    }
    async function unzip(buf) {
        const v = new DataView(buf), u8 = new Uint8Array(buf), out = [];
        let e = -1;
        for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
        if (e < 0) throw new Error("not a zip");
        let p = v.getUint32(e + 16, true);
        const n = v.getUint16(e + 10, true);
        for (let k = 0; k < n && k < 5000; k++) {
            if (v.getUint32(p, true) !== 0x02014b50) break;
            const method = v.getUint16(p + 10, true), csz = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
            const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
            const lnl = v.getUint16(lo + 26, true), lxl = v.getUint16(lo + 28, true), start = lo + 30 + lnl + lxl;
            const raw = u8.subarray(start, start + csz);
            let data = null;
            if (method === 0) data = raw;
            else if (method === 8 && window.DecompressionStream) data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
            if (data && !name.endsWith("/")) out.push({ name, data });
            p += 46 + nl + xl + cl;
        }
        return out;
    }
    const saveBlob = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); };
    const fileName = (s) => (String(s || "sketch").replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "sketch");
    async function sceneFile(id) {
        const r = await St().get("sk:" + id);
        if (!r.ok) return null;
        const sc = cleanScene(r.data), files = {};
        for (const k of St().keys("skf:" + id + ":")) { const f = await St().get(k); if (f.ok && f.data && f.data.id) files[f.data.id] = { id: f.data.id, mimeType: f.data.mimeType, dataURL: f.data.dataURL, created: f.data.created }; }
        const live = sceneOf(sc.els).map((e) => { const o = Object.assign({}, e); delete o.t; return o; });
        const used = new Set(fileIdsOf(live));
        Object.keys(files).forEach((k) => { if (!used.has(k)) delete files[k]; });
        return { type: "excalidraw", version: 2, source: "sketch-studio", elements: live, appState: { gridSize: sc.app.grid, viewBackgroundColor: sc.app.bg, theme: sc.app.theme }, files };
    }
    async function downloadPages(ids, zipName) {
        const ps = ids.map((id) => liveP(S.list).find((p) => p.id === id)).filter(Boolean);
        if (!ps.length) { toast("Nothing to download here."); return; }
        if (ps.length === 1 && !zipName) { const f = await sceneFile(ps[0].id); if (!f) return toast("Could not open that sketch."); saveBlob(new Blob([JSON.stringify(f)], { type: "application/json" }), fileName(ps[0].title) + ".excalidraw"); return; }
        const used = new Set(), files = [];
        for (const p of ps) {
            const f = await sceneFile(p.id);
            if (!f) continue;
            let n = fileName(p.title), i = 2;
            while (used.has(n.toLowerCase())) n = fileName(p.title) + " " + i++;
            used.add(n.toLowerCase());
            files.push({ name: n + ".excalidraw", data: enc.encode(JSON.stringify(f)) });
        }
        saveBlob(new Blob([zipStore(files)], { type: "application/zip" }), fileName(zipName || "sketches") + ".zip");
        toast("Downloaded " + plural(files.length, "sketch").replace("sketchs", "sketches"));
    }
    // Import .excalidraw / .json / .zip (of those) / pictures: each becomes a new sketch in the open folder, never
    // merged into one you have
    function importFiles(into) {
        const inp = document.createElement("input");
        inp.type = "file"; inp.multiple = !into; inp.accept = ".excalidraw,.json,.zip,image/png,image/jpeg,image/webp,image/svg+xml";
        inp.addEventListener("change", () => { if (inp.files && inp.files.length) importList([...inp.files], into); });
        inp.click();
    }
    async function importList(fileList, into) {
        let L;
        try { L = await loadLib(); } catch (e) { toast("The drawing tools could not load. Check the connection and try again."); return; }
        let n = 0, bad = 0;
        const folder = S && OKID.test(S.folder) ? S.folder : "";
        const one = async (name, blob) => {
            const base = name.replace(/\.(excalidraw|json|png|jpe?g|webp|svg)$/i, "");
            if (/^image\//.test(blob.type) && !/\.excalidraw\.(png|svg)$/i.test(name)) {
                const dataURL = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
                const sm = await shrink(dataURL, blob.type);
                const fid = "img" + uid();
                const bm = await createImageBitmap(dataBlob(sm.dataURL)).catch(() => null);
                const w = bm ? bm.width : 800, h = bm ? bm.height : 600, k = Math.min(1, 1000 / Math.max(w, h));
                const el = L.convertToExcalidrawElements([{ type: "image", x: 0, y: 0, width: w * k, height: h * k, fileId: fid }])[0] || { type: "image", id: "i" + uid(), x: 0, y: 0, width: w * k, height: h * k, fileId: fid, status: "saved", scale: [1, 1], version: 1, versionNonce: 1, updated: now(), angle: 0, strokeColor: "transparent", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 1, strokeStyle: "solid", roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: null, seed: 1, isDeleted: false, boundElements: null, link: null, locked: false };
                el.status = "saved";
                if (into) return addToEditor(into, [el], { [fid]: { id: fid, mimeType: sm.mimeType, dataURL: sm.dataURL, created: now() } });
                if (await createPage("blank", base, folder, [el], { [fid]: { id: fid, mimeType: sm.mimeType, dataURL: sm.dataURL, created: now() } })) n++;
                return;
            }
            const data = await L.loadFromBlob(blob, null, null);
            const els = (data && data.elements || []).filter((e) => !e.isDeleted);
            if (into) return addToEditor(into, els, data.files || {});
            if (await createPage("blank", base, folder, els, data.files || {}, { grid: data.appState && data.appState.gridSize ? 20 : null, bg: data.appState && data.appState.viewBackgroundColor, theme: data.appState && data.appState.theme })) n++;
        };
        for (const f of fileList.slice(0, 200)) {
            try {
                const head = new Uint8Array(await f.slice(0, 4).arrayBuffer()), isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 3 && head[3] === 4; // "PK": a zip, whatever its name
                if (isZip) { for (const z of await unzip(await f.arrayBuffer())) { if (/\.(excalidraw|json)$/i.test(z.name)) { try { await one(z.name.split("/").pop(), new Blob([z.data], { type: "application/json" })); } catch (e) { bad++; } } } }
                else await one(f.name, f);
            } catch (e) { bad++; }
        }
        if (into) { if (bad) toast("That file could not be read."); return; }
        toast((n ? "Imported " + plural(n, "sketch").replace("sketchs", "sketches") : "Nothing was imported") + (bad ? " \u00b7 " + plural(bad, "file") + " could not be read" : ""));
        if (S && S.view === "home") drawHome();
    }

    // ── The editor ──
    async function openEditor(p) {
        if (S.ed) closeEditor(S.ed);
        S.view = "edit";
        document.documentElement.classList.add("sk-edit");
        const ed = { id: p.id, p, root: null, api: null, ready: false, ro: false, stored: null, lastSig: "", pending: null, saveT: 0, lastSave: 0, since: 0, files: new Set(), app: null, grid: 20, autoAt: now(), thumbT: 0, verOpen: false, closed: false, dirtyThumb: false, fails: 0 };
        S.ed = ed;
        S.sec.innerHTML = `<div class="sk-ed">
<div class="sk-bar">
<button type="button" class="sk-ib" data-e="back" aria-label="Back to Sketch Studio" title="Back to Sketch Studio (Alt+\u2190)">${I.back}</button>
<input class="sk-title" type="text" maxlength="120" aria-label="Sketch name" spellcheck="false">
<button type="button" class="sk-chip sk-where" data-e="move" title="Move to a folder">${I.folder}<span></span></button>
<span class="sk-bar__fill"></span>
<button type="button" class="sk-chip sk-dimb" data-e="dim" hidden title="Write the real length beside the selected line">${I.dim}<span>Dimension</span></button>
<button type="button" class="sk-chip sk-meas" data-e="scale" title="Scale and grid">${I.ruler}<span></span></button>
<span class="sk-status" role="status" aria-live="polite"></span>
<button type="button" class="sk-ib" data-e="find" aria-label="Find text in this sketch" title="Find text (Ctrl+F)">${I.find}</button>
<button type="button" class="sk-ib" data-e="versions" aria-label="Versions" title="Versions (Ctrl+S saves one)">${I.clock}</button>
<button type="button" class="sk-ib" data-e="export" aria-label="Export" title="Export (Ctrl+Shift+E)">${I.down}</button>
<button type="button" class="sk-ib" data-e="more" aria-label="More" title="More">${I.more}</button>
</div>
<div class="sk-findbar" hidden><input type="search" placeholder="Find text in this sketch" aria-label="Find text in this sketch"><span class="sk-findbar__n"></span><button type="button" class="sk-ib sk-ib--s" data-e="find-prev" aria-label="Previous">\u2191</button><button type="button" class="sk-ib sk-ib--s" data-e="find-next" aria-label="Next">\u2193</button><button type="button" class="sk-ib sk-ib--s" data-e="find-x" aria-label="Close find">${I.x}</button></div>
<div class="sk-banner" hidden></div>
<div class="sk-canvas"><div class="sk-loading"><span class="sk-spin"></span><span>Opening\u2026</span></div></div>
<aside class="sk-ver" hidden aria-label="Versions"></aside>
</div>`;
        const box = S.sec.querySelector(".sk-ed");
        box.addEventListener("click", edClick);
        const ti = box.querySelector(".sk-title");
        ti.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ti.blur(); } else if (e.key === "Escape") { ti.value = ed.p.title; ti.blur(); } e.stopPropagation(); });
        ti.addEventListener("change", () => { const v = ti.value.trim() || "Untitled"; ti.value = v; if (v !== ed.p.title) listUpdate((c) => { const x = c.pages.find((y) => y.id === ed.id && !y.del); if (x) { x.title = v.slice(0, 120); x.t = now(); } }).then(() => edMeta(ed)); });
        const fb = box.querySelector(".sk-findbar input");
        fb.addEventListener("input", () => findRun(ed, 0));
        fb.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); findRun(ed, e.shiftKey ? -1 : 1); } else if (e.key === "Escape") { e.preventDefault(); findClose(ed); } e.stopPropagation(); });
        // A .excalidraw file dropped on the canvas would replace the whole drawing: it becomes a part of it instead
        const cv = box.querySelector(".sk-canvas");
        cv.addEventListener("drop", (e) => {
            const fl = e.dataTransfer && e.dataTransfer.files ? [...e.dataTransfer.files] : [];
            if (!fl.some((f) => /\.(excalidraw|json|zip)$/i.test(f.name))) return;
            e.preventDefault(); e.stopPropagation();
            importList(fl.filter((f) => /\.(excalidraw|json)$/i.test(f.name)), ed);
        }, true);
        edMeta(ed);
        let L;
        try { L = await loadLib(); } catch (e) {
            if (S && S.ed === ed) cv.innerHTML = `<div class="sk-loading sk-loading--err"><b>The drawing tools could not load.</b><span>Check the connection, then try again. (After one visit online they work offline.)</span><button type="button" class="sk-btn sk-btn--pri" data-e="retry">Try again</button></div>`;
            return;
        }
        if (!S || S.ed !== ed) return;
        const r = await St().get("sk:" + ed.id);
        if (!S || S.ed !== ed) return;
        if (!r.ok) { ed.ro = true; cv.innerHTML = `<div class="sk-loading sk-loading--err"><b>This sketch can't be opened here.</b><span>It was saved under a different password, so it is left exactly as it is. Unlock with that password to open it.</span></div>`; status(); return; }
        ed.stored = cleanScene(r.data);
        ed.app = ed.stored.app;
        ed.grid = ed.app.grid || 20;
        // pictures
        const files = [];
        let fileFail = false;
        for (const k of St().keys("skf:" + ed.id + ":")) { const f = await St().get(k); if (f.ok && f.data && f.data.id && typeof f.data.dataURL === "string") { files.push({ id: f.data.id, mimeType: f.data.mimeType || "image/png", dataURL: f.data.dataURL, created: +f.data.created || now() }); ed.files.add(f.data.id); } else if (!f.ok) fileFail = true; }
        if (fileFail) toast("Some pictures in this sketch were saved under another password and are not shown.");
        const lib = await St().get("sketch-lib");
        if (!S || S.ed !== ed) return;
        let els = sceneOf(ed.stored.els);
        try { els = L.restoreElements(els, null, { repairBindings: true, refreshDimensions: false }); } catch (e) { try { els = L.restoreElements(els, null); } catch (e2) { /* keep as is */ } }
        ed.lastSig = sigOf(els, ed.app);
        cv.innerHTML = "";
        const mp = document.createElement("div");
        mp.className = "sk-x";
        cv.appendChild(mp);
        const { React, ReactDOM } = window;
        const h = React.createElement;
        ed.root = ReactDOM.createRoot(mp);
        const M = L.MainMenu, W = L.WelcomeScreen;
        ed.root.render(h(L.Excalidraw, {
            excalidrawAPI: (api) => { ed.api = api; },
            initialData: { elements: els, files, appState: { theme: ed.app.theme, viewBackgroundColor: ed.app.bg, gridSize: ed.app.grid, currentItemFontFamily: 1 }, libraryItems: lib.ok && lib.data && Array.isArray(lib.data.items) ? lib.data.items : [], scrollToContent: true },
            onChange: (elements, appState, fl) => onEdChange(ed, elements, appState, fl),
            onLibraryChange: (items) => { if (lib.ok && S && S.ed === ed) St().set("sketch-lib", { items: (items || []).slice(0, 500) }); },
            UIOptions: { canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, toggleTheme: true, clearCanvas: true, changeViewBackgroundColor: true } },
            autoFocus: true,
            handleKeyboardGlobally: false,
            name: ed.p.title,
        },
        h(M, null, h(M.DefaultItems.ToggleTheme), h(M.DefaultItems.ChangeCanvasBackground), h(M.Separator), h(M.Item, { onSelect: () => exportDlg(ed) }, "Export\u2026"), h(M.Item, { onSelect: () => verToggle(ed, true) }, "Versions\u2026"), h(M.Item, { onSelect: () => scaleDlg(ed) }, "Scale and grid\u2026"), h(M.Item, { onSelect: () => tplInsert(ed) }, "Insert a template\u2026"), h(M.Separator), h(M.DefaultItems.ClearCanvas), h(M.DefaultItems.Help)),
        h(W, null, h(W.Hints.MenuHint), h(W.Hints.ToolbarHint), h(W.Hints.HelpHint), h(W.Center, null, h(W.Center.Heading, null, "Draw anything. Paste a picture to sketch on it."), h(W.Center.Menu, null, h(W.Center.MenuItem, { onSelect: () => tplInsert(ed) }, "Insert a template"), h(W.Center.MenuItem, { onSelect: () => importFiles(ed) }, "Add a picture or file"))))));
        // the editor is ready once the API is there
        const wait = (n) => { if (!S || S.ed !== ed) return; if (ed.api) { ed.ready = true; measure(ed); status(); const q = S.q && S.q.trim(); if (q) { const fb2 = S.sec.querySelector(".sk-findbar input"); if (fb2) { fb2.value = q; S.sec.querySelector(".sk-findbar").hidden = false; findRun(ed, 0, true); } } } else if (n < 100) setTimeout(() => wait(n + 1), 30); };
        wait(0);
    }
    function edMeta(ed) {
        if (!S || S.ed !== ed) return;
        const p = liveP(S.list).find((x) => x.id === ed.id);
        const b = S.sec.querySelector(".sk-banner");
        if (!p || p.trash) {
            if (b) { b.hidden = false; b.innerHTML = p ? `<span>This sketch is in Trash (moved there on this or another device).</span><button type="button" class="sk-btn" data-e="untrash">Put back</button>` : `<span>This sketch was deleted on another device. What you see is not saved anymore.</span><button type="button" class="sk-btn" data-e="back">Close</button>`; }
            if (!p) { ed.ro = true; ed.pending = null; clearTimeout(ed.saveT); }
        } else if (b) b.hidden = true;
        if (!p) return;
        ed.p = p;
        const ti = S.sec.querySelector(".sk-title");
        if (ti && document.activeElement !== ti) ti.value = p.title;
        const w = S.sec.querySelector(".sk-where span");
        if (w) w.textContent = folderName(p.folder) || "No folder";
        document.title = p.title + " \u00b7 Sketch Studio";
    }
    function edClick(e) {
        const ed = S && S.ed;
        const a = e.target.closest("[data-e]");
        if (!ed || !a) return;
        const act = a.dataset.e;
        if (act === "back") goHome();
        else if (act === "retry") openEditor(ed.p);
        else if (act === "move") pickFolder("Move \u201c" + ed.p.title + "\u201d to", ed.p.folder).then((f) => { if (f != null) movePage(ed.id, f); });
        else if (act === "untrash") trashPage(ed.id, false).then(() => edMeta(ed));
        else if (act === "versions") verToggle(ed);
        else if (act === "export") exportDlg(ed);
        else if (act === "scale") scaleDlg(ed);
        else if (act === "dim") addDimension(ed);
        else if (act === "find") findOpen(ed);
        else if (act === "find-next") findRun(ed, 1);
        else if (act === "find-prev") findRun(ed, -1);
        else if (act === "find-x") findClose(ed);
        else if (act === "more") menu(a, [
            { t: "Save a version", icon: I.clock, k: "Ctrl S", run: () => saveVersion(ed) },
            { t: "Insert a template", run: () => tplInsert(ed) },
            { t: "Add a picture or file", icon: I.up, run: () => importFiles(ed) },
            { t: "Scale and grid", icon: I.ruler, run: () => scaleDlg(ed) },
            "-",
            { t: "Rename", run: () => renamePage(ed.id) },
            { t: "Tags", run: () => tagsPage(ed.id) },
            { t: "Duplicate", run: async () => { await flush(ed); duplicate(ed.id); } },
            { t: "Keyboard shortcuts", run: () => shortcuts() },
            "-",
            { t: "Move to Trash", icon: I.trash, danger: true, run: () => trashPage(ed.id, true) },
        ]);
        else if (act.startsWith("v-")) verAct(ed, act, a.dataset.v);
    }
    function goHome() {
        const st = history.state && typeof history.state === "object" ? history.state : null;
        if (S && S.cameHome && history.length > 1) { S.cameHome = false; history.back(); return; }
        location.hash = "sketch" + (S && OKID.test(S.folder) ? "=f:" + S.folder : "");
        void st;
    }
    function closeEditor(ed, locked) {
        if (ed.closed) return;
        ed.closed = true;
        if (!locked) flush(ed, true);
        clearTimeout(ed.saveT); clearTimeout(ed.thumbT);
        if (!locked && ed.dirtyThumb && ed.api) makeThumb(ed);
        if (!locked) gcFiles(ed.id);
        const root = ed.root;
        ed.root = null;
        if (root) setTimeout(() => { try { root.unmount(); } catch (e) { /* gone */ } }, 0);
        if (S && S.ed === ed) S.ed = null;
        document.documentElement.classList.remove("sk-edit");
        document.title = "Sketch Studio";
    }

    // ── Saving: only real changes, 450 ms after a pause and at least every 3 s while drawing ──
    const GAP = 3000;
    function onEdChange(ed, elements, appState, fl) {
        if (!S || S.ed !== ed || ed.ro || !ed.ready || ed.closed) return;
        // pictures: made smaller and kept once each
        for (const id of Object.keys(fl || {})) if (!ed.files.has(id)) { ed.files.add(id); keepFile(ed, fl[id]); }
        const app = { grid: appState.gridSize || null, theme: appState.theme === "light" ? "light" : "dark", bg: appState.viewBackgroundColor || "#ffffff", scale: ed.app.scale };
        if (app.grid) ed.grid = app.grid;
        measure(ed, elements, appState);
        const sig = sigOf(elements, app);
        if (sig === ed.lastSig) return;
        ed.lastSig = sig;
        ed.app = app;
        ed.pending = { els: elements, app };
        ed.dirtyThumb = true;
        status("saving");
        const t = now();
        if (!ed.since) ed.since = t;
        const due = Math.max(t + 450, ed.lastSave + GAP), cap = Math.max(ed.since, ed.lastSave) + GAP;
        clearTimeout(ed.saveT);
        ed.saveT = setTimeout(() => flush(ed), Math.max(0, Math.min(due, cap) - t));
    }
    async function flush(ed, quiet) {
        clearTimeout(ed.saveT);
        if (!ed.pending || ed.ro) return ed.inflight || null;
        const { els, app } = ed.pending;
        ed.pending = null; ed.since = 0; ed.lastSave = now();
        const mine = toStored(els);
        const job = (ed.inflight || Promise.resolve()).then(() => St().update("sk:" + ed.id, (cur) => {
            const c = cur ? cleanScene(cur) : { v: 1, els: [], app: cleanApp(app) };
            return { v: 1, els: joinEls(mine, c.els), app: cleanApp(Object.assign({}, c.app, app)) };
        })).then((r) => {
            if (r.ok && r.data) {
                ed.stored = cleanScene(r.data); ed.fails = 0;
                if (!quiet && S && S.ed === ed) { status("saved"); applyRemote(ed, ed.stored.els); }
                if (!quiet) { clearTimeout(ed.thumbT); ed.thumbT = setTimeout(() => makeThumb(ed), 2500); autoVersion(ed); dimSync(ed); }
            } else {
                // not stored (storage full, another password): keep it and try again, a little later each time
                ed.fails++;
                if (!ed.pending) ed.pending = { els, app };
                if (S && S.ed === ed) { status("error"); ed.saveT = setTimeout(() => flush(ed), Math.min(60000, 2000 * Math.pow(2, ed.fails))); }
            }
        });
        ed.inflight = job.finally(() => { if (ed.inflight === job) ed.inflight = null; });
        return ed.inflight;
    }
    // Just before the library locks: the key is passed in, as the page's own is about to go
    function flushWith(ed, key) {
        if (!ed.pending || ed.ro) return;
        const mine = toStored(ed.pending.els), base = ed.stored || { v: 1, els: [], app: cleanApp(ed.pending.app) };
        ed.pending = null;
        St().writeWith("sk:" + ed.id, { v: 1, els: joinEls(mine, base.els), app: cleanApp(Object.assign({}, base.app, ed.app)) }, key).catch(() => {});
    }
    async function keepFile(ed, f) {
        if (!f || !f.dataURL || !f.id) return;
        const key = "skf:" + ed.id + ":" + String(f.id).replace(/[^\w-]/g, "").slice(0, 80);
        if (St().size(key)) return;
        const sm = await shrink(f.dataURL, f.mimeType);
        if (sm.dataURL !== f.dataURL && S && S.ed === ed && ed.api) { try { ed.api.addFiles([{ id: f.id, mimeType: sm.mimeType, dataURL: sm.dataURL, created: f.created || now() }]); } catch (e) { /* keep showing the original */ } }
        const r = await St().set(key, { id: f.id, mimeType: sm.mimeType, dataURL: sm.dataURL, created: +f.created || now(), t: now() });
        if (!r.ok) { ed.files.delete(f.id); toast("That picture could not be saved on this device (storage full?)."); }
    }
    // Pictures no drawing or version uses any more are removed after a week (a week, so a picture another device has
    // just added, whose drawing has not reached this device yet, is never removed)
    async function gcFiles(id) {
        try {
            const keys = St().keys("skf:" + id + ":");
            if (!keys.length) return;
            const used = new Set();
            const r = await St().get("sk:" + id);
            if (!r.ok) return;
            fileIdsOf(cleanScene(r.data).els).forEach((f) => used.add(f));
            const vi = await St().get("skvi:" + id);
            if (!vi.ok) return;
            for (const v of cleanVers(vi.data).list) { if (v.del) continue; const x = await St().get("skv:" + id + ":" + v.id); if (!x.ok) return; (x.data && Array.isArray(x.data.files) ? x.data.files : []).forEach((f) => used.add(f)); }
            for (const k of keys) { const f = await St().get(k); if (f.ok && f.data && !used.has(f.data.id) && now() - (+f.data.t || 0) > 7 * 864e5) St().remove(k); }
        } catch (e) { /* tried again next time */ }
    }
    async function makeThumb(ed) {
        if (!ed.api || !window.ExcalidrawLib) return;
        ed.dirtyThumb = false;
        try {
            const L = window.ExcalidrawLib, els = ed.api.getSceneElements();
            let img = "";
            if (els.length) {
                const blob = await L.exportToBlob({ elements: els, files: ed.api.getFiles(), mimeType: "image/webp", quality: 0.72, maxWidthOrHeight: 480, exportPadding: 16, appState: { exportBackground: true, viewBackgroundColor: ed.app.bg, exportWithDarkMode: ed.app.theme === "dark" } });
                img = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(""); r.readAsDataURL(blob); });
                if (img.length > 120000) img = "";
            }
            await St().set("skt:" + ed.id, { img, t: now(), n: els.length });
            if (S) S.thumbs.delete(ed.id);
        } catch (e) { /* the card shows a plain picture */ }
    }
    // Changes that reached the store from elsewhere (sync, another tab) join the open drawing by version
    async function pullRemote(ed) {
        if (!ed.api || ed.closed) return;
        const r = await St().get("sk:" + ed.id);
        if (!r.ok || !r.data || !S || S.ed !== ed) return;
        ed.stored = cleanScene(r.data);
        applyRemote(ed, ed.stored.els);
        const a = ed.stored.app;
        if (a.scale.per !== ed.app.scale.per || a.scale.u !== ed.app.scale.u) { ed.app.scale = a.scale; measure(ed); }
    }
    function applyRemote(ed, storedEls) {
        if (!ed.api) return;
        const cur = ed.api.getSceneElementsIncludingDeleted ? ed.api.getSceneElementsIncludingDeleted() : ed.api.getSceneElements();
        const cm = new Map(cur.map((e) => [e.id, e]));
        let changed = false;
        const incoming = [];
        for (const s of storedEls) {
            const c = cm.get(s.id);
            if (s.del) { if (c && !c.isDeleted && (+s.version || 0) > c.version) { incoming.push(Object.assign({}, c, { isDeleted: true, version: s.version, versionNonce: c.versionNonce })); changed = true; } continue; }
            if (!c || wins(s, c)) { const o = Object.assign({}, s); delete o.t; incoming.push(o); changed = true; }
        }
        if (!changed) return;
        const im = new Map(incoming.map((e) => [e.id, e]));
        const next = cur.map((e) => im.get(e.id) || e);
        incoming.forEach((e) => { if (!cm.has(e.id)) next.push(e); });
        let els = next;
        try { els = window.ExcalidrawLib.restoreElements(next, cur, { repairBindings: true }); } catch (e) { /* as is */ }
        ed.api.updateScene({ elements: els, commitToHistory: false });
        ed.lastSig = sigOf(ed.api.getSceneElementsIncludingDeleted ? ed.api.getSceneElementsIncludingDeleted() : els, ed.app);
    }
    async function pullFile(ed, k) {
        if (!ed.api) return;
        const f = await St().get(k);
        if (f.ok && f.data && f.data.id && !ed.api.getFiles()[f.data.id]) { ed.files.add(f.data.id); ed.api.addFiles([{ id: f.data.id, mimeType: f.data.mimeType, dataURL: f.data.dataURL, created: f.data.created || now() }]); }
    }
    async function addToEditor(ed, els, files) {
        if (!ed.api) return;
        const L = window.ExcalidrawLib;
        const fresh = L.restoreElements(els.map((e) => Object.assign({}, e)), null);
        // new ids, so nothing clashes with what is there, and placed in the middle of the view
        const ids = new Map(fresh.map((e) => [e.id, "e" + uid()]));
        const groups = new Map();
        const st = ed.api.getAppState();
        const [x1, y1, x2, y2] = fresh.length ? L.getCommonBounds(fresh) : [0, 0, 0, 0];
        const cx = -st.scrollX + st.width / 2 / st.zoom.value, cy = -st.scrollY + st.height / 2 / st.zoom.value;
        const dx = cx - (x1 + x2) / 2, dy = cy - (y1 + y2) / 2;
        const remap = fresh.map((e) => Object.assign({}, e, {
            id: ids.get(e.id), x: e.x + dx, y: e.y + dy, version: e.version + 1, updated: now(),
            groupIds: (e.groupIds || []).map((g) => { if (!groups.has(g)) groups.set(g, "g" + uid()); return groups.get(g); }),
            containerId: e.containerId ? ids.get(e.containerId) || null : e.containerId,
            boundElements: e.boundElements ? e.boundElements.map((b) => ({ ...b, id: ids.get(b.id) || b.id })).filter((b) => ids.has(b.id) || [...ids.values()].includes(b.id)) : e.boundElements,
            startBinding: e.startBinding ? (ids.get(e.startBinding.elementId) ? { ...e.startBinding, elementId: ids.get(e.startBinding.elementId) } : null) : e.startBinding,
            endBinding: e.endBinding ? (ids.get(e.endBinding.elementId) ? { ...e.endBinding, elementId: ids.get(e.endBinding.elementId) } : null) : e.endBinding,
        }));
        const fl = Object.values(files || {}).filter((f) => f && f.id && f.dataURL);
        if (fl.length) ed.api.addFiles(fl);
        ed.api.updateScene({ elements: [...ed.api.getSceneElementsIncludingDeleted(), ...remap], appState: { selectedElementIds: Object.fromEntries(remap.filter((e) => !e.containerId).map((e) => [e.id, true])) }, commitToHistory: true });
    }
    async function tplInsert(ed) {
        const html = `<div class="sk-tpls">${TPL_IDS.filter((k) => k !== "blank").map((k, i) => `<button type="button" class="sk-tpl" data-tpl="${k}" ${i === 0 ? "autofocus" : ""}><span class="sk-tpl__art sk-tpl__art--${k}" aria-hidden="true"></span><b>${esc(TPL[k].name)}</b><small>${esc(TPL[k].sub)}</small></button>`).join("")}</div>`;
        const k = await dialog({ title: "Insert a template", wide: true, html, onClick: (e, d, done) => { const b = e.target.closest("[data-tpl]"); if (b) done(b.dataset.tpl); } });
        if (!k || !S || S.ed !== ed) return;
        const els = await tplElements(k);
        addToEditor(ed, els, {});
        const t = TPL[k];
        if (t.scale && !ed.stored.els.length) { ed.app.scale = t.scale; if (t.grid) ed.api.updateScene({ appState: { gridSize: t.grid } }); measure(ed); }
    }

    // ── Status: saved here, syncing, offline, not saved ──
    let stT = 0;
    function status(kind) {
        const el = S && S.ed && S.sec.querySelector(".sk-status");
        if (!el) return;
        const ed = S.ed;
        if (ed.ro) { el.className = "sk-status is-ro"; el.innerHTML = `${I.warn}<span>Read only</span>`; return; }
        if (kind === "saving" || ed.pending) { el.className = "sk-status is-busy"; el.innerHTML = `<span class="sk-dot"></span><span>Saving\u2026</span>`; return; }
        if (kind === "error") { el.className = "sk-status is-err"; el.innerHTML = `${I.warn}<span>Not saved yet, retrying</span>`; el.title = "Kept in this tab. If storage is full, free some space."; return; }
        clearTimeout(stT);
        St().sync().then((s) => {
            if (!el.isConnected || (S && S.ed && S.ed.pending)) return;
            el.title = "";
            if (!s || !s.on) { el.className = "sk-status"; el.innerHTML = `${I.check}<span>Saved</span>`; el.title = "Saved on this device. Turn on sync in Data and backup to have it on your other devices."; }
            else if (s.online === false) { el.className = "sk-status is-off"; el.innerHTML = `${I.cloud}<span>Saved \u00b7 offline</span>`; el.title = "Saved on this device. It syncs when you are back online."; }
            else if (s.stopped || (s.err && s.hold)) { el.className = "sk-status is-err"; el.innerHTML = `${I.warn}<span>Saved \u00b7 sync paused</span>`; el.title = (s.err && s.err.msg) || "Sync is paused. Open Data and backup in the library."; }
            else if (s.running || s.pending) { el.className = "sk-status is-busy"; el.innerHTML = `<span class="sk-dot"></span><span>Syncing\u2026</span>`; }
            else { el.className = "sk-status is-ok"; el.innerHTML = `${I.cloud}<span>Synced</span>`; el.title = s.last ? "Last synced " + ago(s.last) : ""; }
        }).catch(() => {});
    }

    // ── Measuring and dimensions ──
    function measure(ed, elements, appState) {
        if (!S || S.ed !== ed) return;
        const mb = S.sec.querySelector(".sk-meas span"), db = S.sec.querySelector(".sk-dimb");
        if (!mb) return;
        const sc = ed.app.scale, g = ed.grid || 20;
        let txt = "1 square = " + fmtLen(sc.per, sc.u), dimOk = false;
        const st = appState || (ed.api ? ed.api.getAppState() : null);
        const all = elements || (ed.api ? ed.api.getSceneElements() : []);
        if (st && st.selectedElementIds) {
            const sel = all.filter((e) => st.selectedElementIds[e.id] && !e.isDeleted);
            if (sel.length === 1 && (sel[0].type === "line" || sel[0].type === "arrow")) { txt = "Length " + fmtLen(realLen(lineLen(sel[0]), ed), sc.u); dimOk = true; }
            else if (sel.length && window.ExcalidrawLib) { const [x1, y1, x2, y2] = window.ExcalidrawLib.getCommonBounds(sel); txt = fmtLen(realLen(x2 - x1, ed), sc.u) + " \u00d7 " + fmtLen(realLen(y2 - y1, ed), sc.u); }
        }
        if (mb.textContent !== txt) mb.textContent = txt;
        if (db.hidden === dimOk) db.hidden = !dimOk;
        void g;
    }
    function addDimension(ed) {
        if (!ed.api) return;
        const L = window.ExcalidrawLib, st = ed.api.getAppState();
        const line = ed.api.getSceneElements().find((e) => st.selectedElementIds[e.id] && (e.type === "line" || e.type === "arrow"));
        if (!line) { toast("Select a line or an arrow first."); return; }
        const p = line.points || [[0, 0]], a = p[0], b = p[p.length - 1];
        const mx = line.x + (a[0] + b[0]) / 2, my = line.y + (a[1] + b[1]) / 2;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), off = 18;
        const text = fmtLen(realLen(lineLen(line), ed), ed.app.scale.u);
        const gid = (line.groupIds && line.groupIds[0]) || "g" + uid();
        const [t] = L.convertToExcalidrawElements([{ type: "text", x: mx - Math.sin(ang) * off, y: my + Math.cos(ang) * off * -1, text, fontSize: 16, strokeColor: line.strokeColor, customData: { dim: line.id } }]);
        t.x -= t.width / 2; t.y -= t.height / 2;
        t.groupIds = [gid];
        const els = ed.api.getSceneElementsIncludingDeleted().map((e) => (e.id === line.id && !(e.groupIds || []).includes(gid) ? Object.assign({}, e, { groupIds: [...(e.groupIds || []), gid], version: e.version + 1, updated: now() }) : e));
        ed.api.updateScene({ elements: [...els, t], commitToHistory: true });
        toast("Dimension added. It follows the line when you change it.");
    }
    // A dimension label keeps the real length of its line after the line is changed
    function dimSync(ed) {
        if (!ed.api || !window.ExcalidrawLib) return;
        const all = ed.api.getSceneElementsIncludingDeleted(), byId = new Map(all.map((e) => [e.id, e]));
        let ch = false;
        const next = all.map((e) => {
            if (e.type !== "text" || e.isDeleted || !e.customData || typeof e.customData.dim !== "string") return e;
            const l = byId.get(e.customData.dim);
            if (!l || l.isDeleted) return e;
            const want = fmtLen(realLen(lineLen(l), ed), ed.app.scale.u);
            if (e.text === want || e.originalText === want) return e;
            ch = true;
            return window.ExcalidrawLib.newElementWith(e, { text: want, originalText: want });
        });
        if (ch) ed.api.updateScene({ elements: next, commitToHistory: false });
    }
    async function scaleDlg(ed) {
        if (!ed.api) return;
        const st = ed.api.getAppState(), sc = ed.app.scale;
        const html = `<div class="sk-form"><label class="sk-field"><span>One grid square is</span><span class="sk-row"><input class="sk-in sk-in--n" type="number" min="0.001" step="any" value="${sc.per}" data-k="per"><select class="sk-sel" data-k="u">${Object.keys(UNIT).map((u) => `<option value="${u}"${u === sc.u ? " selected" : ""}>${UNIT[u]}</option>`).join("")}</select></span></label>
<label class="sk-field"><span>Grid</span><select class="sk-sel" data-k="grid"><option value="0"${!st.gridSize ? " selected" : ""}>Off (free drawing)</option><option value="10"${st.gridSize === 10 ? " selected" : ""}>Small squares, snap on</option><option value="20"${st.gridSize === 20 ? " selected" : ""}>Medium squares, snap on</option><option value="40"${st.gridSize === 40 ? " selected" : ""}>Large squares, snap on</option></select></label>
<p class="sk-hint">Lengths and sizes of what you select are shown in the bar, and Dimension writes a line's length beside it. Example: a house plan with 1 square = 0.5 m, or a part with 1 square = 5 mm.</p></div>`;
        const r = await dialog({ title: "Scale and grid", html, ok: "Save", value: (d) => ({ per: +d.querySelector('[data-k="per"]').value, u: d.querySelector('[data-k="u"]').value, grid: +d.querySelector('[data-k="grid"]').value }) });
        if (!r || !S || S.ed !== ed) return;
        if (!(r.per > 0)) { toast("The scale must be more than 0."); return; }
        ed.app.scale = { u: r.u, per: r.per };
        ed.api.updateScene({ appState: { gridSize: r.grid || null } });
        ed.grid = r.grid || ed.grid;
        ed.lastSig = "";
        ed.pending = { els: ed.api.getSceneElementsIncludingDeleted(), app: Object.assign({}, ed.app, { grid: r.grid || null }) };
        flush(ed);
        measure(ed);
        dimSync(ed);
    }

    // ── Find text in the open sketch ──
    function findOpen(ed) { const b = S.sec.querySelector(".sk-findbar"); b.hidden = false; const i = b.querySelector("input"); i.focus(); i.select(); findRun(ed, 0); }
    function findClose(ed) { const b = S.sec.querySelector(".sk-findbar"); b.hidden = true; ed.findI = 0; if (ed.api) { const c = S.sec.querySelector(".excalidraw"); if (c) c.focus(); } }
    function findRun(ed, step, first) {
        if (!ed.api) return;
        const q = S.sec.querySelector(".sk-findbar input").value.trim().toLowerCase(), n = S.sec.querySelector(".sk-findbar__n");
        if (!q) { n.textContent = ""; return; }
        const hits = ed.api.getSceneElements().filter((e) => e.type === "text" && String(e.text || "").toLowerCase().includes(q));
        if (!hits.length) { n.textContent = "No match"; return; }
        ed.findI = ((ed.findI || 0) + step + hits.length) % hits.length;
        const h = hits[ed.findI];
        n.textContent = ed.findI + 1 + " of " + hits.length;
        const target = h.containerId ? ed.api.getSceneElements().find((e) => e.id === h.containerId) || h : h;
        ed.api.updateScene({ appState: { selectedElementIds: { [target.id]: true } } });
        ed.api.scrollToContent([target], { animate: !reduced() && !first, fitToViewport: false });
    }

    // ── Versions ──
    // skvi:<page> = {list: [{id, name, t, auto, n}]} (removed ones {id, del, t}); skv:<page>:<id> = {els, app, files}.
    // Named versions: up to 100. Automatic ones (every 10 minutes of drawing): the last 20.
    const cleanVers = (d) => ({ list: (d && Array.isArray(d.list) ? d.list : []).filter((v) => v && OKID.test(v.id)).slice(0, 400).map((v) => (v.del ? { id: v.id, del: 1, t: +v.t || now() } : { id: v.id, name: String(v.name || "").slice(0, 80), t: +v.t || 0, auto: v.auto ? 1 : 0, n: +v.n || 0 })) });
    async function saveVersion(ed, name, auto) {
        if (!ed.api || ed.ro) return false;
        if (!auto && name == null) {
            name = await promptBox("Save a version", "Version " + new Date().toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), "Save version");
            if (name == null) return false;
        }
        await flush(ed);
        const els = toStored(ed.api.getSceneElements()), vid = uid();
        const w = await St().set("skv:" + ed.id + ":" + vid, { els, app: ed.app, files: fileIdsOf(els) });
        if (!w.ok) { toast("Could not save the version on this device."); return false; }
        const drop = [];
        const r = await St().update("skvi:" + ed.id, (cur) => {
            const c = cleanVers(cur);
            c.list.push({ id: vid, name: name || (auto ? "" : "Version"), t: now(), auto: auto ? 1 : 0, n: els.length });
            const live = c.list.filter((v) => !v.del);
            const autos = live.filter((v) => v.auto).sort((a, b) => b.t - a.t).slice(20), named = live.filter((v) => !v.auto).sort((a, b) => b.t - a.t).slice(100);
            const gone = new Set([...autos, ...named].map((v) => v.id));
            c.list = c.list.map((v) => (gone.has(v.id) ? (drop.push(v.id), { id: v.id, del: 1, t: now() }) : v)).filter((v) => !(v.del && v.t < now() - TOMB_MS));
            return c;
        });
        drop.forEach((v) => St().remove("skv:" + ed.id + ":" + v));
        if (!r.ok) return false;
        ed.autoAt = now();
        if (!auto) toast("Version saved");
        if (ed.verOpen) drawVersions(ed);
        return true;
    }
    function autoVersion(ed) { if (now() - ed.autoAt > 10 * 60000 && ed.api && ed.api.getSceneElements().length) { ed.autoAt = now(); saveVersion(ed, "", true); } }
    function verToggle(ed, on) {
        const p = S.sec.querySelector(".sk-ver");
        ed.verOpen = on === undefined ? p.hidden : on;
        p.hidden = !ed.verOpen;
        S.sec.querySelector(".sk-ed").classList.toggle("has-ver", ed.verOpen);
        if (ed.verOpen) drawVersions(ed);
        setTimeout(() => window.dispatchEvent(new Event("resize")), 30); // the canvas measures its new width
    }
    async function drawVersions(ed) {
        const p = S && S.sec.querySelector(".sk-ver");
        if (!p || !ed.verOpen) return;
        const r = await St().get("skvi:" + ed.id);
        if (!S || S.ed !== ed) return;
        const list = cleanVers(r.ok ? r.data : null).list.filter((v) => !v.del).sort((a, b) => b.t - a.t);
        const day = (t) => new Date(t).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
        let last = "";
        p.innerHTML = `<div class="sk-ver__h"><h3>Versions</h3><button type="button" class="sk-ib sk-ib--s" data-e="versions" aria-label="Close versions">${I.x}</button></div>
<button type="button" class="sk-btn sk-btn--pri sk-ver__save" data-e="v-save">${I.clock}<span>Save this version</span></button>
<p class="sk-hint">${r.ok ? "An automatic one is kept every 10 minutes while you draw. Restoring keeps the current drawing as a version first, and Ctrl+Z undoes it." : "The versions were saved under another password."}</p>
<div class="sk-ver__list">${list.length ? list.map((v) => { const d = day(v.t), hd = d !== last ? `<div class="sk-ver__day">${esc(d)}</div>` : ""; last = d; return hd + `<div class="sk-vr" data-vid="${v.id}"><div class="sk-vr__th" data-th="${v.id}"></div><div class="sk-vr__b"><b>${esc(v.name || (v.auto ? "Automatic" : "Version"))}</b><small>${new Date(v.t).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })} \u00b7 ${plural(v.n, "shape")}</small></div><div class="sk-vr__acts"><button type="button" class="sk-chip" data-e="v-restore" data-v="${v.id}">Restore</button><button type="button" class="sk-ib sk-ib--s" data-e="v-more" data-v="${v.id}" aria-label="More for this version">${I.more}</button></div></div>`; }).join("") : `<p class="sk-ver__empty">No versions yet. Save one before a big change, so you can always go back.</p>`}</div>`;
        // small pictures, drawn as they come into view
        const L = window.ExcalidrawLib;
        if (!L) return;
        const io = new IntersectionObserver((ents) => ents.forEach(async (en) => {
            if (!en.isIntersecting) return;
            io.unobserve(en.target);
            const vid = en.target.dataset.th, x = await St().get("skv:" + ed.id + ":" + vid);
            if (!x.ok || !x.data || !S || S.ed !== ed) return;
            try {
                const els = sceneOf(x.data.els).map((e) => { const o = Object.assign({}, e); delete o.t; return o; });
                if (!els.length) return;
                const c = await L.exportToCanvas({ elements: L.restoreElements(els, null), files: ed.api ? ed.api.getFiles() : {}, appState: { exportBackground: true, viewBackgroundColor: ed.app.bg, exportWithDarkMode: ed.app.theme === "dark" }, maxWidthOrHeight: 200, exportPadding: 8 });
                c.setAttribute("aria-hidden", "true");
                en.target.appendChild(c);
            } catch (e) { /* no picture */ }
        }), { root: p });
        p.querySelectorAll("[data-th]").forEach((x) => io.observe(x));
    }
    async function verAct(ed, act, vid) {
        if (act === "v-save") return saveVersion(ed);
        if (act === "v-restore") return restoreVersion(ed, vid);
        if (act === "v-more") {
            const anchor = S.sec.querySelector(`[data-e="v-more"][data-v="${vid}"]`);
            menu(anchor, [
                { t: "Restore", icon: I.restore, run: () => restoreVersion(ed, vid) },
                { t: "Open as a new sketch", run: async () => { const x = await St().get("skv:" + ed.id + ":" + vid); if (!x.ok || !x.data) return; const files = {}; for (const f of x.data.files || []) { const fv = await St().get("skf:" + ed.id + ":" + f); if (fv.ok && fv.data) files[f] = fv.data; } const nid = await createPage(ed.p.tpl, ed.p.title + " (old version)", ed.p.folder, sceneOf(x.data.els).map((e) => { const o = Object.assign({}, e); delete o.t; return o; }), files, x.data.app); if (nid) toast("Opened as a new sketch in the same folder"); } },
                { t: "Rename", run: async () => { const r = await St().get("skvi:" + ed.id); const v = cleanVers(r.data).list.find((y) => y.id === vid); const n = await promptBox("Rename version", v ? v.name : ""); if (n == null) return; await St().update("skvi:" + ed.id, (cur) => { const c = cleanVers(cur); const y = c.list.find((z) => z.id === vid && !z.del); if (y) { y.name = n.slice(0, 80); y.auto = 0; y.t = y.t || now(); } return c; }); drawVersions(ed); } },
                "-",
                { t: "Delete version", icon: I.trash, danger: true, run: async () => { if (!(await confirmBox("Delete this version?", "The drawing itself stays as it is. This can't be undone.", "Delete", true))) return; await St().update("skvi:" + ed.id, (cur) => { const c = cleanVers(cur); c.list = c.list.map((y) => (y.id === vid ? { id: vid, del: 1, t: now() } : y)); return c; }); St().remove("skv:" + ed.id + ":" + vid); drawVersions(ed); } },
            ]);
        }
    }
    async function restoreVersion(ed, vid) {
        if (!ed.api) return;
        const x = await St().get("skv:" + ed.id + ":" + vid);
        if (!x.ok || !x.data) { toast("That version could not be opened."); return; }
        if (!(await saveVersion(ed, "Before restore " + new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }), false))) return;
        const L = window.ExcalidrawLib;
        const old = L.restoreElements(sceneOf(x.data.els).map((e) => { const o = Object.assign({}, e); delete o.t; return o; }), null);
        const cur = ed.api.getSceneElementsIncludingDeleted(), cm = new Map(cur.map((e) => [e.id, e])), keep = new Set(old.map((e) => e.id));
        // every restored element gets a newer version than anything here, so it wins on every device
        const restored = old.map((e) => Object.assign({}, e, { version: Math.max(e.version, (cm.get(e.id) || { version: 0 }).version) + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: now(), isDeleted: false }));
        const removed = cur.filter((e) => !keep.has(e.id) && !e.isDeleted).map((e) => Object.assign({}, e, { isDeleted: true, version: e.version + 1, updated: now() }));
        for (const f of x.data.files || []) { if (!ed.api.getFiles()[f]) { const fv = await St().get("skf:" + ed.id + ":" + f); if (fv.ok && fv.data) ed.api.addFiles([{ id: fv.data.id, mimeType: fv.data.mimeType, dataURL: fv.data.dataURL, created: fv.data.created || now() }]); } }
        ed.api.updateScene({ elements: [...restored, ...removed], commitToHistory: true });
        if (x.data.app && x.data.app.scale) ed.app.scale = cleanApp(x.data.app).scale;
        toast("Version restored. Ctrl+Z undoes it.");
    }

    // ── Export: PNG, SVG, PDF, .excalidraw ──
    function jpegBytes(c) { const b = atob(c.toDataURL("image/jpeg", 0.92).split(",")[1]); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
    function buildPdf(pages) {
        const str = (s) => enc.encode(s), objs = [];
        const add = (b) => { objs.push(b); return objs.length; };
        add(str("<< /Type /Catalog /Pages 2 0 R >>")); add(null);
        const kids = [];
        pages.forEach((p) => {
            const imgId = objs.length + 3, pageId = add(null), contId = add(null);
            add(concat([str(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpg.length} >>\nstream\n`), p.jpg, str("\nendstream")]));
            const content = `q ${p.pw} 0 0 ${p.ph} 0 0 cm /Im0 Do Q`;
            objs[contId - 1] = str(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
            objs[pageId - 1] = str(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.pw} ${p.ph}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contId} 0 R >>`);
            kids.push(`${pageId} 0 R`);
        });
        objs[1] = str(`<< /Type /Pages /Count ${pages.length} /Kids [${kids.join(" ")}] >>`);
        const parts = [str("%PDF-1.4\n")], offs = []; let pos = parts[0].length;
        objs.forEach((b, i) => { offs.push(pos); const h = str(`${i + 1} 0 obj\n`), t = str("\nendobj\n"); parts.push(h, b, t); pos += h.length + b.length + t.length; });
        let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
        offs.forEach((o) => { xref += String(o).padStart(10, "0") + " 00000 n \n"; });
        parts.push(str(xref + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF`));
        return concat(parts);
    }
    async function exportDlg(ed) {
        if (!ed.api) return;
        const L = window.ExcalidrawLib, st = ed.api.getAppState();
        const all = ed.api.getSceneElements();
        if (!all.length) { toast("Nothing drawn yet."); return; }
        const anySel = all.some((e) => st.selectedElementIds[e.id]);
        const html = `<div class="sk-form"><div class="sk-field"><span>Format</span><div class="sk-seg sk-seg--wide" role="radiogroup" aria-label="Format">${[["png", "PNG"], ["svg", "SVG"], ["pdf", "PDF"], ["excalidraw", "Excalidraw file"]].map(([k, n], i) => `<button type="button" role="radio" data-fmt="${k}" aria-checked="${i === 0}">${n}</button>`).join("")}</div></div>
<div class="sk-prev" aria-hidden="true"></div>
<div class="sk-opts"><label class="sk-check"><input type="checkbox" data-k="bg" checked><span>Background</span></label><label class="sk-check"><input type="checkbox" data-k="dark" ${ed.app.theme === "dark" ? "checked" : ""}><span>Dark</span></label>${anySel ? `<label class="sk-check"><input type="checkbox" data-k="sel"><span>Only the selection</span></label>` : ""}<label class="sk-check" data-only="png"><span>Size</span><select class="sk-sel" data-k="scale"><option value="1">1\u00d7</option><option value="2" selected>2\u00d7</option><option value="3">3\u00d7</option></select></label></div></div>`;
        let fmt = "png";
        const opts = (d) => ({ bg: d.querySelector('[data-k="bg"]').checked, dark: d.querySelector('[data-k="dark"]').checked, sel: !!(d.querySelector('[data-k="sel"]') && d.querySelector('[data-k="sel"]').checked), scale: +d.querySelector('[data-k="scale"]').value });
        const pick = (o) => { const els = ed.api.getSceneElements(); return o.sel ? els.filter((e) => st.selectedElementIds[e.id] || (e.containerId && st.selectedElementIds[e.containerId])) : els; };
        const appOf = (o) => ({ exportBackground: o.bg, viewBackgroundColor: ed.app.bg, exportWithDarkMode: o.dark, exportScale: o.scale });
        const preview = async (d) => {
            const pv = d.querySelector(".sk-prev"), o = opts(d);
            d.querySelectorAll("[data-only]").forEach((x) => { x.hidden = x.dataset.only !== fmt; });
            try { const c = await L.exportToCanvas({ elements: pick(o), files: ed.api.getFiles(), appState: appOf(o), maxWidthOrHeight: 520, exportPadding: 16 }); pv.innerHTML = ""; pv.appendChild(c); } catch (e) { pv.textContent = ""; }
        };
        const r = await dialog({ title: "Export \u201c" + ed.p.title + "\u201d", wide: true, html, ok: "Download",
            init: (d) => { preview(d); d.addEventListener("change", () => preview(d)); },
            onClick: (e, d) => { const b = e.target.closest("[data-fmt]"); if (!b) return; fmt = b.dataset.fmt; d.querySelectorAll("[data-fmt]").forEach((x) => x.setAttribute("aria-checked", String(x === b))); preview(d); },
            value: (d) => Object.assign(opts(d), { fmt }) });
        if (!r) return;
        const els = pick(r), name = fileName(ed.p.title), files = ed.api.getFiles();
        try {
            if (r.fmt === "png") saveBlob(await L.exportToBlob({ elements: els, files, mimeType: "image/png", appState: appOf(r), exportPadding: 24, getDimensions: (w, h) => ({ width: w * r.scale, height: h * r.scale, scale: r.scale }) }), name + ".png");
            else if (r.fmt === "svg") { const s = await L.exportToSvg({ elements: els, files, appState: appOf(r), exportPadding: 24 }); saveBlob(new Blob([new XMLSerializer().serializeToString(s)], { type: "image/svg+xml" }), name + ".svg"); }
            else if (r.fmt === "excalidraw") { await flush(ed); const f = await sceneFile(ed.id); if (f) saveBlob(new Blob([JSON.stringify(f)], { type: "application/json" }), name + ".excalidraw"); }
            else if (r.fmt === "pdf") {
                // A4 pages; a tall drawing is cut into bands, each drawn at full sharpness
                const PAD = 24, [bx1, by1, bx2, by2] = L.getCommonBounds(els), sw = bx2 - bx1 + PAD * 2, sh = by2 - by1 + PAD * 2;
                const land = sw > sh, pw = land ? 842 : 595, ratio = land ? 595 / 842 : 842 / 595, s = Math.min(2, 7000 / sw), pageH = sw * ratio, single = sh <= pageH;
                const bands = single ? [[0, sh]] : Array.from({ length: Math.min(60, Math.ceil(sh / pageH)) }, (_, i) => [i * pageH, Math.min(sh, (i + 1) * pageH)]);
                const bounds = els.map((e) => L.getCommonBounds([e])), ox = bx1 - PAD, oy = by1 - PAD, pages = [];
                for (const [t, b] of bands) {
                    const sub = els.filter((e, i) => bounds[i][3] + PAD > oy + t && bounds[i][1] - PAD < oy + b);
                    const W = Math.round(sw * s), H = Math.round((single ? sh : pageH) * s), c = document.createElement("canvas");
                    c.width = W; c.height = H;
                    const g = c.getContext("2d");
                    g.fillStyle = r.dark ? "#121212" : "#ffffff"; g.fillRect(0, 0, W, H);
                    if (sub.length) { const cv = await L.exportToCanvas({ elements: sub, files, exportPadding: PAD, appState: appOf(r), getDimensions: (w, h) => ({ width: Math.round(w * s), height: Math.round(h * s), scale: s }) }); const [x1, y1] = L.getCommonBounds(sub); g.drawImage(cv, Math.round((x1 - PAD - ox) * s), Math.round((y1 - PAD - oy - t) * s)); }
                    pages.push({ jpg: jpegBytes(c), w: W, h: H, pw, ph: Math.min(14400, Math.round(pw * H / W)) });
                    await new Promise((res) => setTimeout(res, 0));
                }
                saveBlob(new Blob([buildPdf(pages)], { type: "application/pdf" }), name + ".pdf");
            }
        } catch (e) { toast("Export failed: " + (e && e.message ? e.message : "unknown error")); }
    }

    // ── Keys ──
    function shortcuts() {
        const rows = [["Ctrl S", "Save a version"], ["Ctrl F", "Find text in the sketch"], ["Ctrl Shift E", "Export"], ["Alt \u2190", "Back to all sketches"], ["/", "Search sketches (home)"], ["N", "New sketch (home)"], ["?", "Drawing shortcuts (Excalidraw help, in the menu)"]];
        dialog({ title: "Keyboard shortcuts", cancel: "Close", html: `<dl class="sk-keys">${rows.map(([k, t]) => `<dt><kbd>${esc(k)}</kbd></dt><dd>${esc(t)}</dd>`).join("")}</dl>` });
    }
    function keys(e) {
        if (!S || document.querySelector(".sk-dlg, .pal, .sk-menu")) return;
        const typing = e.target.closest && e.target.closest("input, textarea, select, [contenteditable=true]");
        const mod = e.ctrlKey || e.metaKey;
        if (S.ed) {
            const ed = S.ed;
            if (mod && !e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); saveVersion(ed); }
            else if (mod && !e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); findOpen(ed); }
            else if (mod && e.shiftKey && e.key.toLowerCase() === "e") { e.preventDefault(); exportDlg(ed); }
            else if (e.altKey && e.key === "ArrowLeft" && !typing) { e.preventDefault(); goHome(); }
            return;
        }
        if (S.view !== "home" || typing || mod || e.altKey) return;
        if (e.key === "/") { e.preventDefault(); const q = S.sec.querySelector(".sk-search input"); if (q) q.focus(); }
        else if (e.key === "n" || e.key === "N") { e.preventDefault(); newSketch(); }
    }
    // Opening a sketch from the home view adds one step to the tab's history, so Back returns to the folder
    window.addEventListener("hashchange", (e) => { if (S && /#sketch(=f:[a-z0-9]+)?$/.test(e.oldURL || "") && /#sketch=[a-z0-9]{6,24}$/.test(location.hash)) S.cameHome = true; });
})();
