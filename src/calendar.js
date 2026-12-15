// The calendar (/locked/#cal): year, month, week and day pages to write and draw on, opened inside the library.
// Loaded by window.__calOpen in components.js, which also keeps the data: window.__calStore reads and writes each year's
// days (cal:<year>, encrypted with the library key) and what you did each day (calact:<YYYY-MM>). Every view has its own
// drawing, made with the library's pen (window.__ink) at /locked/calendar/<view>/<key>/ and kept in the page's own units
// (opt.unit), so a drawing sits in the same place on a phone, the tablet and a computer. Nothing here is sent anywhere,
// except a picture of your writing when you tap Read my writing (Gemini or Groq, with your own key).
// See "Calendar" in CLAUDE.md.
(function () {
    "use strict";
    if (window.__calendar) return;
    const St = () => window.__calStore;
    const UNIT = 1000; // the width every drawing is kept at
    const PAGE_H = 700; // one step of a day page's height, in the same units
    const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const toast = (m) => { if (window.__toast) window.__toast(m); };
    const HX = ["Yellow", "Green", "Blue", "Pink", "Purple"]; // highlight colours for the typed note, as on the notes pages
    const p2 = (n) => String(n).padStart(2, "0");
    const ymd = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
    const ym = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1);
    const parseDay = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? d : null; };
    const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    const addM = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth() + n, 1); const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); return new Date(x.getFullYear(), x.getMonth(), Math.min(d.getDate(), last)); };
    const monday = (d) => addD(d, -((d.getDay() + 6) % 7));
    const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
    const same = (a, b) => a.getTime() === b.getTime();
    const daysBetween = (a, b) => Math.round((b - a) / 864e5);
    const fmt = (d, o) => d.toLocaleDateString(undefined, o);
    const WD_SHORT = [...Array(7)].map((_, i) => fmt(new Date(2024, 0, 1 + i), { weekday: "short" })); // 1 Jan 2024 was a Monday
    const WD_NARROW = [...Array(7)].map((_, i) => fmt(new Date(2024, 0, 1 + i), { weekday: "narrow" }));
    const MONTH = [...Array(12)].map((_, i) => fmt(new Date(2024, i, 1), { month: "long" }));
    const TAGS = { exam: ["Exam", "#ef4444"], rev: ["Revision", "#f59e0b"], study: ["Study", "#3b82f6"], rest: ["Rest", "#22c55e"], other: ["Other", "#a855f7"] };
    const BGS = [["lines", "Lines"], ["grid", "Grid"], ["dots", "Dots"], ["blank", "Blank"]];
    const VIEWS = [["d", "Day"], ["w", "Week"], ["m", "Month"], ["y", "Year"]];
    const ACT = { open: "Opened", hl: "Highlights and notes", note: "Approach notes", ink: "Drew on", card: "Cards made", ai: "Asked AI about", code: "Wrote code for", done: "Marked done" };
    const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } };
    const hm = (m) => (m >= 60 ? Math.floor(m / 60) + "h " + p2(m % 60) + "m" : m + " min");
    const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
    const I = {
        prev: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
        next: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
        find: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
        more: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>',
        back: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
        flame: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M12.6 2.2c.4 3-1.2 4.6-2.7 6.2C8.4 10 7 11.5 7 14a5 5 0 0 0 10 0c0-1.7-.7-3-1.6-4.1-.2 1.2-.8 2-1.7 2.5.4-3.4-.6-7.2-1.1-10.2Z"/></svg>',
        flag: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
        pen: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/></svg>',
        move: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M10 15h5m-2-2 2 2-2 2"/></svg>',
        del: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
        todo: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
        text: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7V5h12v2M10 5v13M7 18h6"/><path d="m15 14 2-2 4 4-2 2z"/></svg>',
    };

    // ── Where you are: the view and its date, kept in the address (#cal=<view>/<date>) ──
    const fromHash = (h) => {
        const m = /^#?cal(?:=([dwmy])\/([\d-]{4,10}))?$/.exec(String(h || ""));
        if (!m) return null;
        const v = m[1] || (VIEWS.some((x) => x[0] === lsGet("cal-view", "")) ? lsGet("cal-view", "m") : "m");
        let d = null;
        if (m[2]) d = v === "y" ? (/^\d{4}$/.test(m[2]) ? new Date(+m[2], today().getFullYear() === +m[2] ? today().getMonth() : 0, 1) : null) : v === "m" ? (/^\d{4}-\d{2}$/.test(m[2]) ? parseDay(m[2] + "-01") : null) : parseDay(m[2]);
        return { v, d: d || today() };
    };
    const keyOf = (v, d) => (v === "y" ? String(d.getFullYear()) : v === "m" ? ym(d) : v === "w" ? ymd(monday(d)) : ymd(d));
    const hashOf = (v, d) => "#cal=" + v + "/" + keyOf(v, d);

    let S = null; // the open calendar
    // The calendar button while the calendar is open: back to today, in the view you are in
    window.__calToday = () => { if (!S) return false; go(S.v, today(), "replace"); window.scrollTo(0, 0); return true; };
    window.__calendar = function (host, spec) {
        const want = fromHash(spec && spec.charAt(0) === "#" ? spec : "#" + (spec || "cal")) || fromHash("#cal");
        if (S && S.sec.isConnected) { go(want.v, want.d, "replace"); return; }
        if (!St() || !St().ready()) return;
        open(host, want);
    };

    function open(host, want) {
        const sec = document.createElement("section");
        sec.className = "cal";
        sec.setAttribute("aria-label", "Calendar");
        sec.innerHTML = `<div class="cal-bar">
<div class="cal-bar__top"><button type="button" class="cal-ib cal-back" data-a="close" aria-label="Back to the library" title="Back to the library">${I.back}</button><button type="button" class="cal-title" data-a="jump" title="Go to a date"><span class="cal-title__t"></span><span class="cal-title__c" aria-hidden="true">&#9662;</span></button><input class="cal-jump" type="date" tabindex="-1" aria-hidden="true"><div class="cal-nav"><button type="button" class="cal-ib" data-a="prev" aria-label="Previous">${I.prev}</button><button type="button" class="cal-today" data-a="today">Today</button><button type="button" class="cal-ib" data-a="next" aria-label="Next">${I.next}</button></div></div>
<div class="cal-bar__row"><div class="cal-seg" role="tablist" aria-label="View">${VIEWS.map(([v, n]) => `<button type="button" role="tab" data-v="${v}" aria-selected="false">${n}</button>`).join("")}</div><div class="cal-chips"></div><div class="cal-tools"><button type="button" class="cal-ib" data-a="search" aria-label="Search the calendar" title="Search the calendar">${I.find}</button><button type="button" class="cal-ib" data-a="menu" aria-label="More" aria-haspopup="menu" aria-expanded="false" title="More">${I.more}</button><div class="cal-menu" role="menu" hidden><button type="button" role="menuitem" data-a="png">Save as picture</button><button type="button" role="menuitem" data-a="pdf">Save as PDF</button><button type="button" role="menuitem" data-a="erase">Erase all drawing here</button><button type="button" role="menuitem" data-a="pick">Go to a date</button></div></div></div>
</div><div class="cal-body"></div>`;
        host.hidden = true;
        host.after(sec);
        sec.style.setProperty("--cal-vw", document.documentElement.clientWidth + "px");
        document.documentElement.classList.add("cal-open");
        document.querySelectorAll(".app-tabs__cal, .cal-btn").forEach((x) => x.setAttribute("aria-current", "page"));
        // The library's own pen steps aside while the calendar is open (one page pen at a time), and comes back after
        const held = window.__pagePen;
        if (held) held.api.cleanup();
        S = { sec, host, held, from: null, body: sec.querySelector(".cal-body"), v: want.v, d: want.d, ink: null, penOn: false, docs: new Map(), acts: new Map(), drawn: new Set(), study: {}, day: ymd(today()), seq: 0, saveT: 0, offs: [] };
        sec.addEventListener("click", onClick);
        sec.addEventListener("input", onInput);
        sec.addEventListener("change", onChange);
        sec.addEventListener("submit", (e) => { const f = e.target.closest(".cal-tdadd"); if (!f || !S) return; e.preventDefault(); const i = f.querySelector(".cal-tdin"); const v = i.value; i.value = ""; tdAdd(v).then(() => { const n = S && S.sec.querySelector(".cal-tdin"); if (n) n.focus(); }); });
        sec.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("[data-go]")) { e.preventDefault(); e.target.click(); } });
        document.addEventListener("keydown", onKey);
        window.addEventListener("popstate", onPop);
        window.addEventListener("hashchange", onPop);
        window.addEventListener("resize", onResize);
        document.addEventListener("visibilitychange", onVis);
        document.addEventListener("click", onDocClick, true);
        document.addEventListener("selectionchange", hxBar);
        sec.addEventListener("scroll", onTxScroll, true);
        // A colour tap must not take the focus or the selection away from the note
        sec.addEventListener("pointerdown", (e) => { if (e.target.closest(".cal-hxbar button")) e.preventDefault(); });
        sec.addEventListener("mousedown", (e) => { if (e.target.closest(".cal-hxbar button")) e.preventDefault(); });
        // Changes made here (the note being saved, the pen's own strokes, what you did) never rebuild the page: the pen keeps
        // its own sheet up to date, and a rebuild in the middle of writing took the pen away. Only a change from another tab
        // or device, or study counts from another page, draws the view again.
        const un = St().watch((k, remote) => {
            if (!S) return;
            if (k.startsWith("ink:/locked/calendar/") && k === "ink:" + S.path) return;
            if (!remote && (k.startsWith("cal:") || k.startsWith("ink:/locked/calendar/"))) return;
            // What is read once is kept while you move between days and views; a change from elsewhere is read again
            if (/^cal:\d{4}$/.test(k)) S.docs.delete(+k.slice(4));
            if (k.startsWith("cards-log:") || k.startsWith("nc:") || k === "qb:state") S.studyAt = 0;
            if (!remote && k.startsWith("calact:")) { clearTimeout(S.sT); S.sT = setTimeout(() => { if (S) { S.acts.delete(k.slice(7)); draw(true); } }, 1500); return; }
            if (k.startsWith("calact:")) S.acts.delete(k.slice(7));
            clearTimeout(S.wT); S.wT = setTimeout(() => { if (S && !busyTyping()) draw(true); }, 350);
        });
        if (un) S.offs.push(un);
        S.offs.push(St().onLock(() => close(false)));
        fromSet();
        // Opened ahead of time (the calendar button prepares it while you press it): the page you came from is only known
        // once it is shown
        if (document.prerendering) { const onShow = () => { if (S && S.sec === sec) fromSet(); }; document.addEventListener("prerenderingchange", onShow, { once: true }); S.offs.push(() => document.removeEventListener("prerenderingchange", onShow)); }
        aiReady();
        tick();
        go(want.v, want.d, "replace");
        window.scrollTo(0, 0);
    }

    // The back button names the page you came from (and goes back to it, where you were)
    function fromSet() {
        const from = window.__calFrom ? window.__calFrom() : null, b = S.sec.querySelector(".cal-back");
        S.from = from;
        b.classList.toggle("has-from", !!from);
        const old = b.querySelector(".cal-back__t");
        if (old) old.remove();
        if (!from) { b.setAttribute("aria-label", "Back to the library"); b.title = "Back to the library"; return; }
        const nm = (St().title && St().title(from.path)) || nameOf(from.path);
        b.setAttribute("aria-label", "Back to " + nm);
        b.title = "Back to " + nm + ", where you were";
        b.insertAdjacentHTML("beforeend", `<span class="cal-back__t">${esc(nm)}</span>`);
    }

    // The AI helpers (keys, reading writing) live with the library's highlight tools, which the library home doesn't start.
    // Started once per unlock on an empty, hidden box: nothing is highlighted, and selected text can be asked about.
    function aiReady() {
        if (window.__calAiBox && window.__calAiBox.isConnected) return;
        if (!window.__highlights) return;
        const b = document.createElement("div");
        b.className = "cal-aibox";
        b.hidden = true;
        document.body.appendChild(b);
        window.__calAiBox = b;
        try { window.__highlights(b, { path: "/locked/calendar/" }); } catch (e) { b.remove(); window.__calAiBox = null; return; }
        const off = St().onLock(() => { off(); b.remove(); if (window.__calAiBox === b) window.__calAiBox = null; });
    }

    function close(back) {
        if (!S) return;
        const s = S;
        S = null;
        saveNow(s);
        clearTimeout(s.tickT); clearTimeout(s.wT); clearTimeout(s.sT); clearTimeout(s.fitT);
        if (s.ink) s.ink.cleanup();
        s.offs.forEach((f) => { try { f(); } catch (e) { /* already gone */ } });
        document.removeEventListener("keydown", onKey);
        window.removeEventListener("popstate", onPop);
        window.removeEventListener("hashchange", onPop);
        window.removeEventListener("resize", onResize);
        document.removeEventListener("visibilitychange", onVis);
        document.removeEventListener("click", onDocClick, true);
        document.removeEventListener("selectionchange", hxBar);
        if (s.txRo) s.txRo.disconnect();
        document.querySelectorAll(".cal-dlg, .cal-print").forEach((x) => x.remove());
        s.sec.remove();
        s.host.hidden = false;
        document.documentElement.classList.remove("cal-open");
        document.querySelectorAll(".app-tabs__cal, .cal-btn").forEach((x) => x.removeAttribute("aria-current"));
        if (s.held && s.held.box.isConnected && window.__ink) window.__ink(s.held.box, s.held.opt);
        if (back !== false && /^#cal/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
        if (window.__libShow) window.__libShow(); // the library, when the calendar opened before it was drawn
        window.scrollTo(0, 0);
    }

    // ── Moving around ──
    function go(v, d, how) {
        if (!S) return;
        const changed = v !== S.v || keyOf(v, d) !== keyOf(S.v, S.d);
        if (changed) saveNow(S);
        S.v = v; S.d = d;
        lsSet("cal-view", v);
        const h = hashOf(v, d);
        // Each view you step into is one more entry in the tab's history (calN counts them), so the back button can go
        // straight back past them to the page you came from
        if (location.hash !== h) { const st = history.state && typeof history.state === "object" ? history.state : {}; if (how === "push") history.pushState(Object.assign({}, st, { calN: (+st.calN || 0) + 1 }), "", h); else history.replaceState(st, "", h); }
        draw(false);
    }
    const step = (n) => { const { v, d } = S; go(v, v === "d" ? addD(d, n) : v === "w" ? addD(d, 7 * n) : v === "m" ? addM(d, n) : new Date(d.getFullYear() + n, d.getMonth(), 1), "replace"); };
    function onPop() {
        if (!S) return;
        if (!/^#cal/.test(location.hash)) { close(false); return; }
        const w = fromHash(location.hash);
        if (w && (w.v !== S.v || keyOf(w.v, w.d) !== keyOf(S.v, S.d))) { saveNow(S); S.v = w.v; S.d = w.d; draw(false); }
    }
    // The day changes at midnight (or while the tablet slept): crossed-out days and Today move on by themselves
    function tick() {
        if (!S) return;
        const n = new Date(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 5);
        clearTimeout(S.tickT);
        S.tickT = setTimeout(() => { if (S) { S.day = ymd(today()); draw(true); tick(); } }, Math.min(next - n, 6 * 3600e3));
    }
    function onVis() { if (S && document.visibilityState === "visible" && S.day !== ymd(today())) { S.day = ymd(today()); draw(true); tick(); } }
    const busyTyping = () => { const a = document.activeElement; return !!(a && S && S.sec.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== "date"); };
    const penOn = () => !!(S && S.ink && S.ink.isOn());

    function onKey(e) {
        if (!S || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
        const a = document.activeElement;
        if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
        if (penOn() || document.querySelector(".kb-help, .pal, .fc, .cal-dlg, .ai-card:not([hidden])")) return; // the pen and dialogs keep their own keys
        const k = e.key;
        if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); step(k === "ArrowLeft" ? -1 : 1); }
        else if (k === "t" || k === "T") { e.preventDefault(); go(S.v, today(), "replace"); }
        else if (/^[dwmy]$/i.test(k)) { e.preventDefault(); go(k.toLowerCase(), S.d, "push"); }
    }

    // ── Data for what is on screen ──
    async function docOf(y) {
        if (!S.docs.has(y)) S.docs.set(y, await St().read(y));
        return S.docs.get(y);
    }
    async function actOf(m) {
        if (!S.acts.has(m)) S.acts.set(m, await St().activity(m));
        return S.acts.get(m);
    }
    const rec = (k) => { const y = +k.slice(0, 4), d = S.docs.get(y); return (d && d.d[k]) || {}; };
    // Study counts of a day: what the library shows now, or what was kept for it when that was more
    const studyOf = (k) => {
        const live = S.study[k] || { c: 0, ok: 0, q: 0, p: 0, m: 0 }, y = +k.slice(0, 4), d = S.docs.get(y), kept = (d && d.lg[k]) || {};
        return { c: Math.max(live.c, kept.c || 0), ok: Math.max(live.ok, kept.ok || 0), q: Math.max(live.q, kept.q || 0), p: Math.max(live.p, kept.p || 0), m: live.m || 0, w: live.w || [] };
    };
    const actList = (k) => { const a = S.acts.get(k.slice(0, 7)); return (a && a.d[k]) || []; };
    const activeDay = (k) => { const s = studyOf(k); return s.c + s.q + s.p > 0 || s.m >= 5 || actList(k).length > 0; };
    const level = (k) => { const s = studyOf(k), n = s.c / 10 + s.q + s.p + actList(k).length + s.m / 20; return n <= 0 ? 0 : n < 3 ? 1 : n < 8 ? 2 : n < 16 ? 3 : 4; };

    async function load() {
        const { v, d } = S, years = new Set([d.getFullYear(), today().getFullYear() - 1, today().getFullYear(), today().getFullYear() + 1]), months = new Set();
        if (v === "w") { const a = monday(d); years.add(addD(a, 6).getFullYear()); months.add(ym(a)); months.add(ym(addD(a, 6))); }
        else if (v === "y") for (let i = 0; i < 12; i++) months.add(d.getFullYear() + "-" + p2(i + 1));
        else if (v === "m") { const a = monday(new Date(d.getFullYear(), d.getMonth(), 1)); months.add(ym(a)); months.add(ym(d)); months.add(ym(addD(a, 41))); years.add(a.getFullYear()); years.add(addD(a, 41).getFullYear()); }
        else months.add(ym(d));
        // the streak looks back from today
        const t = today();
        months.add(ym(t)); months.add(ym(addM(t, -1)));
        await Promise.all([...years].map(docOf).concat([...months].map(actOf)));
        // Study counts look through every deck and book: worked out again at most every 20 seconds, or when they changed
        if (!S.studyAt || Date.now() - S.studyAt > 20000) { S.study = St().study(); S.studyAt = Date.now(); }
        S.drawn = St().drawn();
    }
    // Keeps today's (and yesterday's) study counts with the day, so a later re-mark elsewhere doesn't change them
    function keepCounts() {
        const t = today();
        [t, addD(t, -1)].forEach((day) => {
            const k = ymd(day), live = S.study[k];
            if (!live) return;
            const y = day.getFullYear(), doc = S.docs.get(y), kept = (doc && doc.lg[k]) || {};
            if (live.c <= (kept.c || 0) && live.ok <= (kept.ok || 0) && live.q <= (kept.q || 0) && live.p <= (kept.p || 0)) return;
            St().update(y, (c) => { const o = c.lg[k] || {}; c.lg[k] = { t: Date.now(), c: Math.max(o.c || 0, live.c), ok: Math.max(o.ok || 0, live.ok), q: Math.max(o.q || 0, live.q), p: Math.max(o.p || 0, live.p) }; return c; }).then((r) => { if (r && S) S.docs.set(y, r); });
        });
    }
    function streak() {
        let d = today(), n = 0;
        if (!activeDay(ymd(d))) d = addD(d, -1);
        for (; n < 3660; n++, d = addD(d, -1)) {
            const k = ymd(d);
            if (!S.acts.has(k.slice(0, 7)) || !S.docs.has(d.getFullYear())) break; // only as far back as what was read
            if (!activeDay(k)) break;
        }
        return n;
    }
    // The next day marked as an exam, from today on (this year and next)
    function nextExam() {
        const t = ymd(today());
        let best = null;
        S.docs.forEach((doc) => Object.keys(doc.d).forEach((k) => { const r = doc.d[k]; if (r.tg === "exam" && k >= t && (!best || k < best.k)) best = { k, lb: r.lb || "" }; }));
        return best;
    }

    // ── Drawing ──
    async function draw(keep) {
        if (!S) return;
        const seq = ++S.seq;
        await load();
        if (!S || seq !== S.seq) return;
        if (await carry()) { if (!S || seq !== S.seq) return; }
        const { v, d, sec } = S;
        sec.dataset.v = v;
        sec.querySelectorAll(".cal-seg [data-v]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.v === v)));
        const t = today();
        sec.querySelector(".cal-title__t").textContent = v === "y" ? String(d.getFullYear()) : v === "m" ? MONTH[d.getMonth()] + " " + d.getFullYear() : v === "w" ? weekTitle(monday(d)) : fmt(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
        const isNow = v === "y" ? d.getFullYear() === t.getFullYear() : v === "m" ? ym(d) === ym(t) : v === "w" ? same(monday(d), monday(t)) : same(d, t);
        sec.querySelector(".cal-today").classList.toggle("is-now", isNow);
        drawChips();
        const path = St().path(v, keyOf(v, d));
        const sameView = keep && S.ink && S.path === path;
        // Typing in the day's note: only the parts around it are drawn again
        // Typing in the day's note, or writing with the pen: only the parts around them are drawn again
        if (sameView && (busyTyping() || penOn())) { refreshSide(); return; }
        const body = S.body;
        const was = penOn() || S.penOn;
        // The sheet is made anew below, so the pen is too (a pen left on the old sheet hid its own button)
        if (S.ink) { S.ink.cleanup(); S.ink = null; }
        body.innerHTML = v === "y" ? yearHtml() : v === "m" ? monthHtml() : v === "w" ? weekHtml() : dayHtml();
        S.path = path;
        refreshSide();
        if (v === "d") noteSetup();
        fit();
        const sheet = body.querySelector(".cal-sheet");
        if (sheet && window.__ink) {
            S.ink = window.__ink(sheet, { path, scratch: true, unit: UNIT });
            if (S.ink && was) S.ink.setOn(true);
        }
        S.penOn = false;
        keepCounts();
    }
    function weekTitle(a) {
        const b = addD(a, 6);
        if (a.getMonth() === b.getMonth()) return a.getDate() + " – " + b.getDate() + " " + MONTH[a.getMonth()] + " " + a.getFullYear();
        return fmt(a, { day: "numeric", month: "short" }) + " – " + fmt(b, { day: "numeric", month: "short" }) + " " + b.getFullYear();
    }
    function drawChips() {
        const box = S.sec.querySelector(".cal-chips"), n = streak(), ex = nextExam();
        let h = `<span class="cal-chip cal-chip--streak${n ? " is-on" : ""}" title="Days in a row you studied">${I.flame}${n ? plural(n, "day") : "No streak yet"}</span>`;
        if (ex) { const left = daysBetween(today(), parseDay(ex.k)); h += `<button type="button" class="cal-chip cal-chip--exam" data-go="d/${ex.k}" title="${esc(fmt(parseDay(ex.k), { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}">${I.flag}${esc(ex.lb || "Exam")} ${left === 0 ? "today" : left === 1 ? "tomorrow" : "in " + left + " days"}</button>`; }
        box.innerHTML = h;
    }
    // Sheets keep their shape on every screen; on a wide, short screen a sheet is only as wide as fits the height
    const RATIO = { y: 1000 / 766, m: 1000 / 858 };
    function fit() {
        if (!S) return;
        // the page's width without a scrollbar: 100vw counts the scrollbar on a computer and the calendar ran past the edge
        S.sec.style.setProperty("--cal-vw", document.documentElement.clientWidth + "px");
        const bar = S.sec.querySelector(".cal-bar"), bh = bar ? bar.offsetHeight : 64;
        S.sec.style.setProperty("--cal-bar-h", bh + "px");
        const fr = S.body.querySelector(".cal-frame"), r = RATIO[S.v];
        if (!fr || fr.classList.contains("cal-frame--paper")) return;
        // On a wide screen the whole year or month fits under the bar without scrolling
        const room = window.innerHeight - 61 - bh - 16;
        fr.style.maxWidth = r && window.innerWidth > window.innerHeight * 1.05 ? Math.max(600, Math.round(room * r)) + "px" : "";
    }
    function onResize() { if (!S) return; clearTimeout(S.fitT); S.fitT = setTimeout(() => { fit(); if (S && S.ink) S.ink.layout(); }, 60); }

    const tagStyle = (r) => (r.tg ? ` style="--tg:${TAGS[r.tg][1]}"` : "");
    const dayClass = (day, t, extra) => {
        const k = ymd(day), r = rec(k);
        return "cal-d" + (day < t ? " is-past" : "") + (same(day, t) ? " is-today" : "") + (r.tg ? " has-tag tg-" + r.tg : "") + (extra || "");
    };
    function yearHtml() {
        const y = S.d.getFullYear(), t = today();
        let h = `<div class="cal-frame"><div class="cal-sheet cal-year">`;
        for (let mo = 0; mo < 12; mo++) {
            const first = new Date(y, mo, 1), start = monday(first);
            h += `<div class="cal-ym${y === t.getFullYear() && mo === t.getMonth() ? " is-now" : ""}"><button type="button" class="cal-ym__t" data-go="m/${y}-${p2(mo + 1)}">${esc(MONTH[mo])}</button><div class="cal-ym__g">${WD_NARROW.map((w) => `<span class="cal-ym__w">${esc(w)}</span>`).join("")}`;
            for (let i = 0; i < 42; i++) {
                const day = addD(start, i);
                if (day.getMonth() !== mo) { h += '<span class="cal-ym__x"></span>'; continue; }
                const k = ymd(day), r = rec(k), lv = level(k);
                h += `<button type="button" class="${dayClass(day, t, " cal-ym__d")}"${tagStyle(r)} data-go="d/${k}" aria-label="${esc(fmt(day, { weekday: "long", day: "numeric", month: "long" }) + (r.tg ? ", " + TAGS[r.tg][0] : "") + (r.lb ? ", " + r.lb : ""))}"><span class="cal-n">${day.getDate()}</span>${lv ? `<i class="cal-lv" data-l="${lv}"></i>` : ""}</button>`;
            }
            h += "</div></div>";
        }
        return h + "</div></div>" + legendHtml();
    }
    function monthHtml() {
        const d = S.d, t = today(), first = new Date(d.getFullYear(), d.getMonth(), 1), start = monday(first);
        let h = `<div class="cal-frame"><div class="cal-sheet cal-month"><div class="cal-mh">${WD_SHORT.map((w) => `<span>${esc(w)}</span>`).join("")}</div><div class="cal-mg">`;
        for (let i = 0; i < 42; i++) {
            const day = addD(start, i), k = ymd(day), r = rec(k), s = studyOf(k), lv = level(k), out = day.getMonth() !== d.getMonth();
            const nt = tdLeft(r);
            const bits = [nt ? plural(nt, "to-do") : "", s.c ? s.c + " cards" : "", s.q ? s.q + " Q" : "", s.p ? s.p + " code" : ""].filter(Boolean).join(" · ");
            const first = (r.tx || "").split("\n").find((x) => x.trim()) || "";
            h += `<button type="button" class="${dayClass(day, t, " cal-md" + (out ? " is-out" : ""))}"${tagStyle(r)} data-go="d/${k}" aria-label="${esc(fmt(day, { weekday: "long", day: "numeric", month: "long" }) + (r.tg ? ", " + TAGS[r.tg][0] : "") + (r.lb ? ", " + r.lb : ""))}"><span class="cal-md__top"><span class="cal-n">${day.getDate() === 1 && out ? esc(fmt(day, { month: "short" })) + " " : ""}${day.getDate()}</span>${S.drawn.has(St().path("d", k)) ? `<span class="cal-md__pen" title="Has a drawing">${I.pen}</span>` : ""}</span>${r.tg || r.lb ? `<span class="cal-md__tag">${esc(r.lb || TAGS[r.tg][0])}</span>` : ""}${first ? `<span class="cal-md__tx">${esc(first)}</span>` : ""}${bits ? `<span class="cal-md__st">${esc(bits)}</span>` : ""}${lv ? `<i class="cal-lv" data-l="${lv}"></i>` : ""}</button>`;
        }
        return h + "</div></div></div>" + legendHtml();
    }
    function weekHtml() {
        const a = monday(S.d), t = today();
        let h = `<div class="cal-frame"><div class="cal-sheet cal-week">`;
        for (let i = 0; i < 7; i++) {
            const day = addD(a, i), k = ymd(day), r = rec(k), s = studyOf(k), acts = actList(k);
            const bits = [tdLeft(r) ? plural(tdLeft(r), "to-do") : "", s.c ? plural(s.c, "card") : "", s.q ? plural(s.q, "question") : "", s.p ? plural(s.p, "problem") : "", s.m ? hm(s.m) : "", acts.filter((x) => x.k === "open").length ? plural(acts.filter((x) => x.k === "open").length, "page") : ""].filter(Boolean);
            const first = (r.tx || "").split("\n").find((x) => x.trim()) || "";
            h += `<div class="${dayClass(day, t, " cal-wd")}"${tagStyle(r)}><button type="button" class="cal-wd__l" data-go="d/${k}"><span class="cal-wd__w">${esc(fmt(day, { weekday: "short" }))}</span><span class="cal-n">${day.getDate()}</span>${r.tg || r.lb ? `<span class="cal-md__tag">${esc(r.lb || TAGS[r.tg][0])}</span>` : ""}</button><div class="cal-wd__r">${first ? `<span class="cal-wd__tx">${esc(first)}</span>` : ""}${bits.length ? `<span class="cal-wd__st">${esc(bits.join(" · "))}</span>` : ""}</div></div>`;
        }
        return h + "</div></div>" + legendHtml();
    }
    const legendHtml = () => `<p class="cal-legend">${Object.keys(TAGS).map((k) => `<span><i style="--tg:${TAGS[k][1]}"></i>${TAGS[k][0]}</span>`).join("")}<span><i class="cal-legend__lv"></i>Study done</span></p>`;

    function dayHtml() {
        const d = S.d, k = ymd(d), r = rec(k), bg = r.bg || "lines", hg = r.hg || 2;
        return `<div class="cal-day">
<div class="cal-side">
<div class="cal-dh"><span class="cal-dh__big">${d.getDate()}</span><span class="cal-dh__t"><b>${esc(fmt(d, { weekday: "long" }))}</b><span>${esc(fmt(d, { month: "long", year: "numeric" }))}</span><span class="cal-dh__when"></span></span></div>
<div class="cal-blk"><div class="cal-tags" role="radiogroup" aria-label="Colour for this day"><button type="button" role="radio" class="cal-tg" data-tag="" aria-checked="${!r.tg}">None</button>${Object.keys(TAGS).map((t) => `<button type="button" role="radio" class="cal-tg" data-tag="${t}" style="--tg:${TAGS[t][1]}" aria-checked="${r.tg === t}">${TAGS[t][0]}</button>`).join("")}</div>
<input class="cal-lb" type="text" maxlength="80" placeholder="${r.tg === "exam" ? "Which exam? (for the countdown)" : "Label (optional)"}" aria-label="Label for this day" value="${esc(r.lb || "")}"${r.tg || r.lb ? "" : " hidden"}></div>
<div class="cal-blk cal-todo"></div>
<div class="cal-blk cal-note"><label class="cal-h" for="cal-tx">Notes</label><div class="cal-txw"><div class="cal-txb" aria-hidden="true"></div><textarea id="cal-tx" class="cal-tx" rows="5" placeholder="Type, or write with the S Pen in this box. Select words to highlight them." spellcheck="true">${esc(r.tx || "")}</textarea></div><div class="cal-hxbar" role="toolbar" aria-label="Highlight the selected words" hidden><span class="cal-hxbar__t">Highlight</span>${HX.map((n, i) => `<button type="button" class="cal-hxsw" data-hx="${i + 1}" aria-label="${n}" title="${n}"></button>`).join("")}<button type="button" class="cal-hxno" data-hx="0" title="Take the highlight off the selected words">Clear</button><button type="button" class="cal-hxtd" data-a="note-todo" title="Add the selected words to this day's to-do list">${I.todo}To-do</button></div><div class="cal-note__row"><button type="button" class="cal-btn2" data-a="read">${I.text}Turn my writing into text</button><span class="cal-saved" role="status"></span></div></div>
<div class="cal-blk cal-log"></div>
<div class="cal-blk cal-paperset"><span class="cal-h">Paper</span><div class="cal-segs">${BGS.map(([b, n]) => `<button type="button" data-bg="${b}" aria-pressed="${bg === b}">${n}</button>`).join("")}</div><div class="cal-segs"><button type="button" data-a="taller">Add space</button><button type="button" data-a="shorter"${hg > 1 ? "" : " disabled"}>Less space</button></div></div>
</div>
<div class="cal-frame cal-frame--paper"><div class="cal-sheet cal-paper" data-bg="${bg}" style="--hg:${hg}"></div></div>
</div>`;
    }
    // The parts of the day page that change while you type or as you study
    function refreshSide() {
        if (!S || S.v !== "d") return;
        const k = ymd(S.d), t = today(), n = daysBetween(t, S.d), w = S.sec.querySelector(".cal-dh__when");
        if (w) {
            const ex = nextExam(), exD = ex && ex.k > k ? daysBetween(S.d, parseDay(ex.k)) : -1;
            w.textContent = (n === 0 ? "Today" : n === -1 ? "Yesterday" : n === 1 ? "Tomorrow" : n < 0 ? -n + " days ago" : "In " + n + " days") + (exD > 0 && n >= 0 ? " · " + exD + " day" + (exD === 1 ? "" : "s") + " before " + (ex.lb || "the exam") : "");
            w.classList.toggle("is-past", n < 0);
        }
        const log = S.sec.querySelector(".cal-log");
        if (log) log.innerHTML = logHtml(k);
        todoDraw();
    }
    function logHtml(k) {
        const s = studyOf(k), acts = actList(k), future = parseDay(k) > today();
        const tiles = [["Flashcards", s.c ? s.c + (s.c ? ` <small>${Math.round((s.ok / Math.max(1, s.c)) * 100)}% right</small>` : "") : "0"], ["Questions", String(s.q)], ["Problems", String(s.p)], ["Study time", s.m ? hm(s.m) : "0 min"]];
        let h = `<span class="cal-h">What you did</span>`;
        if (future) return h + '<p class="cal-muted">This day hasn\'t come yet. It fills in by itself as you study.</p>';
        h += `<div class="cal-tiles">${tiles.map(([a, b]) => `<div class="cal-tile"><b>${b}</b><span>${a}</span></div>`).join("")}</div>`;
        // What you studied: every notebook, chapter, deck and problem of the day, each a link back to it
        const st = studiedOf(s, acts);
        if (st.length) h += `<details class="cal-act cal-act--st" open><summary>What you studied <span class="cal-act__n">${st.length}</span></summary><ul>${st.slice(0, 80).map((x) => `<li><a href="${esc(x.p)}">${esc(x.ti)}</a><small>${esc(x.what.join(", "))}</small>${x.t ? `<small class="cal-act__at">${esc(new Date(x.t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))}</small>` : ""}</li>`).join("")}</ul></details>`;
        const groups = Object.keys(ACT).filter((kind) => kind !== "open").map((kind) => [kind, acts.filter((x) => x.k === kind).sort((a, b) => b.t - a.t)]).filter((g) => g[1].length);
        if (groups.length) h += groups.map(([kind, l]) => `<details class="cal-act"><summary>${ACT[kind]} <span class="cal-act__n">${l.length}</span></summary><ul>${l.slice(0, 60).map((x) => `<li><a href="${esc(x.p)}">${esc(x.ti || nameOf(x.p))}</a>${x.n > 1 ? ` <small>×${x.n}</small>` : ""}<small class="cal-act__at">${esc(new Date(x.t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))}</small></li>`).join("")}</ul></details>`).join("");
        if (!st.length && !groups.length && !(s.c + s.q + s.p + s.m)) h += '<p class="cal-muted">Nothing recorded on this day.</p>';
        if (s.m === 0 && (s.c + s.q + s.p) > 0) h += '<p class="cal-muted cal-small">Study time comes from the study clock on this device.</p>';
        return h;
    }
    function studiedOf(s, acts) {
        const by = new Map(), WHAT = { cards: (n) => plural(n, "card"), prob: () => "problem", read: () => "read", qb: (n) => plural(n, "question"), open: () => "opened" };
        const ORDER = ["cards", "qb", "prob", "read", "open"];
        const add = (p, k, n, t, ti) => {
            if (!WHAT[k]) return;
            const key = String(p).replace(/[?#].*$/, "");
            const e = by.get(key) || { p, ti: "", ks: {}, t: 0 };
            e.ks[k] = Math.max(e.ks[k] || 0, +n || 1);
            e.t = Math.max(e.t, t || 0);
            e.ti = e.ti || (St().title ? St().title(key) : "") || ti || "";
            by.set(key, e);
        };
        (s.w || []).forEach((x) => add(x.p, x.k, x.n, x.t));
        // What was pinned to this day (pages read, problems, questions) and pages opened here
        acts.forEach((x) => add(x.p, x.k, x.n, x.t, x.ti));
        return [...by.values()].map((e) => {
            if (e.ks.read) delete e.ks.open;
            e.what = ORDER.filter((k) => e.ks[k]).map((k) => WHAT[k](e.ks[k]));
            if (!e.ti) e.ti = nameOf(e.p);
            return e;
        }).sort((a, b) => b.t - a.t);
    }
    const nameOf = (p) => decodeURIComponent(String(p).replace(/^\/locked\//, "").replace(/\/$/, "").replace(/#[qac]=/, " › ").replace(/\//g, " › ").replace(/-/g, " "));

    // ── Taps ──
    function onClick(e) {
        if (S && e.target.matches && e.target.matches("[data-td-a='done']")) { tdAct(e.target.closest("[data-td]"), "done"); return; }
        const b = e.target.closest("button, a");
        if (!b || !S || !S.sec.contains(b)) return;
        if (b.dataset.tdA) { tdAct(b.closest("[data-td]"), b.dataset.tdA); return; }
        if (b.dataset.tdTo !== undefined) { const li = b.closest("[data-td]"); if (!b.dataset.tdTo) { const p = b.closest(".cal-tdmv"); if (p) p.remove(); } else if (li) tdMoveTo(li.dataset.td, b.dataset.tdTo); return; }
        if (b.dataset.go) { e.preventDefault(); const [v, k] = b.dataset.go.split("/"); const w = fromHash("#cal=" + v + "/" + k); if (w) go(w.v, w.d, "push"); return; }
        if (b.dataset.v) { go(b.dataset.v, S.d, "push"); return; }
        if (b.dataset.tag !== undefined) { setTag(b.dataset.tag); return; }
        if (b.dataset.hx !== undefined) { hxApply(+b.dataset.hx); return; }
        if (b.dataset.bg) { setDay((r) => { r.bg = b.dataset.bg; }); const p = S.sec.querySelector(".cal-paper"); if (p) p.dataset.bg = b.dataset.bg; S.sec.querySelectorAll(".cal-paperset [data-bg]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); return; }
        const a = b.dataset.a;
        if (!a) return;
        if (a !== "menu") menu(false);
        if (a === "close") {
            // Came from a page: go back to it, at the same spot, once the note is saved
            if (S.from && window.__calGoBack) { const s = S; b.classList.add("is-busy"); Promise.resolve(saveNow(s)).then(() => { if (S === s) window.__calGoBack(); }); return; }
            close();
        }
        else if (a === "prev") step(-1);
        else if (a === "next") step(1);
        else if (a === "today") go(S.v, today(), "replace");
        else if (a === "jump" || a === "pick") jump();
        else if (a === "menu") menu(b.getAttribute("aria-expanded") !== "true");
        else if (a === "search") search();
        else if (a === "note-todo") {
            const ta = S.body.querySelector(".cal-tx"), x = ta ? ta.value.slice(Math.min(ta.selectionStart, ta.selectionEnd), Math.max(ta.selectionStart, ta.selectionEnd)) : "";
            if (!x.trim()) toast("Select some words in your note first.");
            else tdAdd(x).then(() => { toast("Added to the to-do list."); if (ta) ta.setSelectionRange(ta.selectionEnd, ta.selectionEnd); hxBar(); });
        }
        else if (a === "png") picture("png");
        else if (a === "pdf") picture("pdf");
        else if (a === "erase") { if (S.ink && S.ink.count()) S.ink.clear(); else toast("Nothing is drawn on this page."); }
        else if (a === "taller" || a === "shorter") {
            const r0 = rec(ymd(S.d)), hg = Math.max(1, Math.min(12, (r0.hg || 2) + (a === "taller" ? 1 : -1)));
            if (a === "shorter" && S.ink && S.ink.count()) { /* writing near the bottom stays saved; it shows again with more space */ }
            setDay((r) => { r.hg = hg; });
            const p = S.sec.querySelector(".cal-paper");
            if (p) p.style.setProperty("--hg", hg);
            const less = S.sec.querySelector('[data-a="shorter"]');
            if (less) less.disabled = hg <= 1;
            if (S.ink) S.ink.layout();
        }
        else if (a === "read") readWriting();
    }
    function menu(on) {
        if (!S) return;
        const m = S.sec.querySelector(".cal-menu"), b = S.sec.querySelector('[data-a="menu"]');
        m.hidden = !on; b.setAttribute("aria-expanded", String(!!on));
        if (on) { const f = m.querySelector("button"); if (f) f.focus({ preventScroll: true }); }
    }
    function onDocClick(e) { if (S && !e.target.closest(".cal-menu, [data-a='menu']")) menu(false); }
    function jump() {
        const inp = S.sec.querySelector(".cal-jump");
        inp.value = ymd(S.d);
        inp.onchange = () => { const d = parseDay(inp.value); if (d) go(S.v, d, "replace"); };
        try { if (inp.showPicker) { inp.showPicker(); return; } } catch (e) { /* not from this gesture */ }
        inp.focus(); inp.click();
    }

    // ── To-do list of a day: td [{id, t, x, d (done time), mv (moved to that day), del, o (the day it was first put on),
    // p (the study page it came from)}]. Removing keeps a {id, t, del} record, so sync doesn't bring it back. Unfinished
    // to-dos of past days move to today by themselves; a copy keeps the same root id with the day it moved to, so two
    // devices that move the same to-do make the same copy.
    const tdLive = (r) => (r.td || []).filter((x) => !x.del && !x.mv);
    const tdLeft = (r) => tdLive(r).filter((x) => !x.d).length;
    const tdNewId = () => "td-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const tdCopyId = (id, k, taken) => { const base = id.replace(/-c\d{8}(-[a-z0-9]{2})?$/, "") + "-c" + k.replace(/-/g, ""); return taken.has(base) ? base + "-" + Math.random().toString(36).slice(2, 4) : base; };
    // Moves to-dos (from: [{k, id}]) to day `to`: marked moved where they were, added to `to`
    async function tdMove(from, to) {
        if (!from.length) return false;
        const now = Date.now(), byYear = new Map(), copies = [];
        from.forEach((f) => { const y = +f.k.slice(0, 4); if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(f); });
        for (const [y, l] of byYear) {
            const res = await St().update(y, (c) => {
                l.forEach((f) => {
                    const r = c.d[f.k], x = r && (r.td || []).find((e) => e.id === f.id);
                    if (!x || x.del || x.mv || x.d) return;
                    x.mv = to; x.t = now; r.t = now;
                    copies.push({ id: x.id, x: x.x, o: x.o || f.k, p: x.p });
                });
                return c;
            });
            if (res && S) S.docs.set(y, res);
        }
        if (!copies.length) return false;
        const ty = +to.slice(0, 4);
        const res = await St().update(ty, (c) => {
            const r = Object.assign({}, c.d[to] || {}), td = (r.td || []).slice(), taken = new Set(td.map((e) => e.id));
            copies.forEach((e) => {
                const id = tdCopyId(e.id, to, taken);
                taken.add(id);
                const q = { id, t: now, x: e.x, o: e.o };
                if (e.p) q.p = e.p;
                td.push(q);
            });
            r.td = td; r.t = now; c.d[to] = r;
            return c;
        });
        if (res && S) S.docs.set(ty, res);
        return true;
    }
    // Unfinished to-dos of days before today come along to today (once a day, when the calendar opens or the day turns)
    async function carry() {
        const t = ymd(today());
        if (S.carried === t) return false;
        S.carried = t;
        const from = [];
        S.docs.forEach((doc) => Object.keys(doc.d).forEach((k) => { if (k < t) (doc.d[k].td || []).forEach((x) => { if (!x.del && !x.mv && !x.d) from.push({ k, id: x.id }); }); }));
        if (!from.length) return false;
        const moved = await tdMove(from, t);
        if (moved && S) toast(plural(from.length, "unfinished to-do") + " moved to today.");
        return moved;
    }
    function todoDraw() {
        const box = S && S.v === "d" && S.sec.querySelector(".cal-todo");
        if (!box) return;
        const k = ymd(S.d), r = rec(k), live = tdLive(r), open = live.filter((x) => !x.d), done = live.filter((x) => x.d);
        const away = (r.td || []).filter((x) => !x.del && x.mv);
        const fmtK = (dk) => { const dd = parseDay(dk); return dd ? fmt(dd, { day: "numeric", month: "short" }) : dk; };
        const li = (x) => {
            const meta = [];
            if (x.o && x.o !== k) meta.push(`Carried from ${esc(fmtK(x.o))}`);
            if (x.p) { const nm = (St().title && St().title(x.p.replace(/[?#].*$/, ""))) || nameOf(x.p); meta.push(`From <a href="${esc(x.p)}">${esc(nm)}</a>`); }
            return `<li class="cal-td${x.d ? " is-done" : ""}" data-td="${esc(x.id)}"><label class="cal-td__c"><input type="checkbox" data-td-a="done"${x.d ? " checked" : ""}><span class="cal-td__x">${esc(x.x)}</span></label><span class="cal-td__b"><button type="button" class="cal-td__ib" data-td-a="move" aria-label="Move to another day" title="Move to another day">${I.move}</button><button type="button" class="cal-td__ib" data-td-a="del" aria-label="Delete this to-do" title="Delete">${I.del}</button></span>${meta.length ? `<small class="cal-td__m">${meta.join(" · ")}</small>` : ""}</li>`;
        };
        const focus = document.activeElement && box.contains(document.activeElement) && document.activeElement.matches(".cal-tdin");
        const typed = focus ? document.activeElement.value : "";
        box.innerHTML = `<span class="cal-h">To-do${open.length ? ` <span class="cal-act__n">${open.length}</span>` : ""}</span>${live.length ? `<ul class="cal-tdl">${open.concat(done).map(li).join("")}</ul>` : ""}<form class="cal-tdadd"><input class="cal-tdin" type="text" maxlength="500" placeholder="Add a to-do" aria-label="Add a to-do" enterkeyhint="done" autocomplete="off"><button type="submit" class="cal-tdgo" aria-label="Add">Add</button></form>${away.length ? `<p class="cal-muted cal-small">${away.length === 1 ? "1 to-do" : away.length + " to-dos"} moved to ${away.map((x) => `<button type="button" class="cal-lnk" data-go="d/${esc(x.mv)}">${esc(fmtK(x.mv))}</button>`).filter((v, i, a) => a.indexOf(v) === i).join(", ")}</p>` : ""}`;
        if (focus) { const i = box.querySelector(".cal-tdin"); i.value = typed; i.focus(); }
    }
    function tdEdit(fn) {
        return setDay((r) => { r.td = (r.td || []).map((x) => Object.assign({}, x)); fn(r.td); }).then(() => { if (S) { todoDraw(); drawChips(); } });
    }
    function tdAdd(text, page) {
        const x = String(text || "").trim().replace(/\s+/g, " ").slice(0, 500);
        if (!x) return Promise.resolve();
        const k = ymd(S.d);
        return tdEdit((td) => { const e = { id: tdNewId(), t: Date.now(), x, o: k }; if (page) e.p = page; td.push(e); });
    }
    function tdAct(li, a) {
        const id = li.dataset.td, k = ymd(S.d);
        if (a === "done") { const on = li.querySelector("input").checked; li.classList.toggle("is-done", on); tdEdit((td) => { const x = td.find((e) => e.id === id); if (x) { x.t = Date.now(); if (on) x.d = Date.now(); else delete x.d; } }); }
        else if (a === "del") { tdEdit((td) => { const i = td.findIndex((e) => e.id === id); if (i >= 0) td[i] = { id, t: Date.now(), del: 1 }; }).then(() => toast("To-do deleted.")); }
        else if (a === "move") tdMovePanel(li);
    }
    // Move a to-do: a small panel under it with Tomorrow, Next Monday and a date field. Picking any of them takes it off
    // this day at once and puts it on that day. The date field stays on the page while its picker is open (a field that
    // was taken away when the picker opened never got the picked date).
    function tdMovePanel(li) {
        const old = S.sec.querySelector(".cal-tdmv");
        if (old) { const mine = old.closest("[data-td]") === li; old.remove(); if (mine) return; }
        const k = ymd(S.d), t = today(), base = S.d > t ? S.d : t, nx = addD(base, 1), mon = addD(monday(base), 7);
        const short = (d) => fmt(d, { weekday: "short", day: "numeric", month: "short" });
        const p = document.createElement("div");
        p.className = "cal-tdmv";
        p.setAttribute("role", "group");
        p.setAttribute("aria-label", "Move this to-do to another day");
        p.innerHTML = `<span class="cal-tdmv__h">Move to</span><button type="button" data-td-to="${ymd(nx)}">${same(nx, addD(t, 1)) ? "Tomorrow" : "Next day"}<small>${esc(short(nx))}</small></button>${ymd(mon) !== ymd(nx) ? `<button type="button" data-td-to="${ymd(mon)}">Next Monday<small>${esc(short(mon))}</small></button>` : ""}<label class="cal-tdmv__d"><span>Pick a date</span><input type="date" class="cal-tdmv__in" aria-label="Pick a date to move it to"></label><button type="button" class="cal-tdmv__x" data-td-to="">Cancel</button>`;
        li.appendChild(p);
        const inp = p.querySelector("input");
        const pick = () => { const to = inp.value; if (parseDay(to) && to !== k) tdMoveTo(li.dataset.td, to); };
        inp.addEventListener("change", pick);
        inp.addEventListener("input", pick);
        const f = p.querySelector("button");
        if (f) f.focus({ preventScroll: true });
        p.scrollIntoView({ block: "nearest" });
    }
    function tdMoveTo(id, to) {
        const k = ymd(S.d), d = parseDay(to), panel = S.sec.querySelector(".cal-tdmv");
        if (panel) panel.remove();
        if (!d || to === k) return;
        const li = S.sec.querySelector(`[data-td="${CSS.escape(id)}"]`);
        if (li) li.classList.add("is-leaving"); // gone from this day straight away; saved just after
        tdMove([{ k, id }], to).then((ok) => {
            if (!S) return;
            todoDraw(); drawChips();
            toast(ok ? "Moved to " + fmt(d, { weekday: "short", day: "numeric", month: "short" }) + "." : "That to-do could not be moved. Try again.");
        });
    }

    // ── Saving a day ──
    function setDay(fn) {
        const k = ymd(S.d), y = S.d.getFullYear();
        const doc = S.docs.get(y);
        if (doc) { const r = Object.assign({}, doc.d[k] || {}); fn(r); r.t = Date.now(); doc.d[k] = r; }
        return St().update(y, (c) => { const r = Object.assign({}, c.d[k] || {}); fn(r); r.t = Date.now(); c.d[k] = r; return c; }).then((res) => { if (res && S) S.docs.set(y, res); return res; });
    }
    function setTag(tg) {
        const k = ymd(S.d);
        setDay((r) => { if (tg) r.tg = tg; else delete r.tg; });
        S.sec.querySelectorAll(".cal-tg").forEach((x) => x.setAttribute("aria-checked", String(x.dataset.tag === tg)));
        const lb = S.sec.querySelector(".cal-lb");
        if (lb) { lb.hidden = !tg && !lb.value; lb.placeholder = tg === "exam" ? "Which exam? (for the countdown)" : "Label (optional)"; if (tg === "exam" && !lb.value) lb.focus(); }
        drawChips(); refreshSide();
        void k;
    }
    function onInput(e) {
        if (!S) return;
        if (e.target.matches(".cal-tx:not(.cal-read__tx)")) { hxShift(e.target.value); hxDraw(); hxBar(); }
        if (e.target.matches(".cal-tx, .cal-lb")) {
            const sv = S.sec.querySelector(".cal-saved");
            if (sv) sv.textContent = "Saving…";
            clearTimeout(S.saveT);
            S.saveT = setTimeout(() => saveNow(S), 700);
        }
    }
    function onChange(e) { if (S && e.target.matches(".cal-tx, .cal-lb")) saveNow(S); }
    function saveNow(s) {
        if (!s || s.v !== "d") return;
        clearTimeout(s.saveT); s.saveT = 0;
        const tx = s.sec.querySelector(".cal-tx"), lb = s.sec.querySelector(".cal-lb");
        if (!tx) return;
        const k = ymd(s.d), y = s.d.getFullYear(), doc = s.docs.get(y), cur = (doc && doc.d[k]) || {};
        const nt = tx.value, nl = lb ? lb.value.trim() : cur.lb || "";
        const nh = s.hx && s.hx.length && nt ? s.hx.map((x) => x.slice()) : null, hs = JSON.stringify(nh || []);
        if ((cur.tx || "") === nt && (cur.lb || "") === nl && JSON.stringify(cur.hx || []) === hs) { const sv = s.sec.querySelector(".cal-saved"); if (sv && sv.textContent) sv.textContent = "Saved"; return; }
        if (doc) { doc.d[k] = Object.assign({}, cur, { tx: nt, lb: nl, t: Date.now() }); if (nh) doc.d[k].hx = nh; else delete doc.d[k].hx; }
        return St().update(y, (c) => { const r = Object.assign({}, c.d[k] || {}); if (nt) r.tx = nt; else delete r.tx; if (nl) r.lb = nl; else delete r.lb; if (nh) r.hx = nh; else delete r.hx; r.t = Date.now(); c.d[k] = r; return c; }).then((res) => {
            if (res) { s.docs.set(y, res); const sv = s.sec.querySelector(".cal-saved"); if (sv && S === s) { sv.textContent = "Saved"; setTimeout(() => { if (sv.textContent === "Saved") sv.textContent = ""; }, 1600); } if (S === s) drawChips(); }
        });
    }

    // ── Highlighter for the typed note: [start, end, colour 1..5] ranges kept with the day (hx), drawn as marks on a layer
    // behind the transparent text box, laid out exactly like it, so the words stay a plain textarea (keyboard, S Pen
    // handwriting, spellcheck) and the colours sit under them. The colour row shows only while words are selected.
    function noteSetup() {
        const ta = S.body.querySelector(".cal-tx");
        if (!ta) return;
        const r = rec(ymd(S.d));
        S.txv = ta.value;
        S.hx = Array.isArray(r.hx) ? r.hx.filter((x) => Array.isArray(x) && x[0] < x[1] && x[1] <= ta.value.length).map((x) => x.slice()) : [];
        if (S.txRo) S.txRo.disconnect();
        S.txRo = window.ResizeObserver ? new ResizeObserver(() => hxDraw()) : null;
        if (S.txRo) S.txRo.observe(ta);
        hxDraw(); hxBar();
    }
    function hxDraw() {
        const ta = S && S.body.querySelector(".cal-tx"), b = ta && ta.previousElementSibling;
        if (!b || !b.matches(".cal-txb")) return;
        ta.parentElement.classList.toggle("has-hx", S.hx.length > 0);
        if (!S.hx.length) { if (b.firstChild) b.textContent = ""; return; }
        const cs = getComputedStyle(ta);
        ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "wordSpacing", "tabSize", "textTransform", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth"].forEach((p) => { b.style[p] = cs[p]; });
        // room for the text box's own scrollbar, so the words wrap at the same place
        const sb = ta.offsetWidth - ta.clientWidth - (parseFloat(cs.borderLeftWidth) || 0) - (parseFloat(cs.borderRightWidth) || 0);
        if (sb > 0) b.style.paddingRight = (parseFloat(cs.paddingRight) || 0) + sb + "px";
        const t = ta.value, f = document.createDocumentFragment();
        let at = 0;
        S.hx.forEach(([a, z, c]) => {
            if (a > at) f.appendChild(document.createTextNode(t.slice(at, a)));
            const m = document.createElement("mark");
            m.className = "cal-hx cal-hx--" + c;
            m.textContent = t.slice(a, z);
            f.appendChild(m);
            at = z;
        });
        f.appendChild(document.createTextNode(t.slice(at) + "\n "));
        b.textContent = "";
        b.appendChild(f);
        b.scrollTop = ta.scrollTop;
    }
    function onTxScroll(e) { if (e.target.matches && e.target.matches(".cal-tx")) { const b = e.target.previousElementSibling; if (b && b.matches(".cal-txb")) b.scrollTop = e.target.scrollTop; } }
    // the text changed: move, grow or shrink the highlights with it (one changed stretch, found from both ends)
    function hxShift(nv) {
        const ov = S.txv || "";
        S.txv = nv;
        if (!S.hx.length || ov === nv) return;
        let p = 0;
        const lo = ov.length, ln = nv.length;
        while (p < lo && p < ln && ov.charCodeAt(p) === nv.charCodeAt(p)) p++;
        let q = 0;
        while (q < lo - p && q < ln - p && ov.charCodeAt(lo - 1 - q) === nv.charCodeAt(ln - 1 - q)) q++;
        const oe = lo - q, ne = ln - q, dl = ln - lo;
        const mS = (x) => (x < p ? x : x >= oe ? x + dl : ne);
        const mE = (x) => (x <= p ? x : x >= oe ? x + dl : p);
        S.hx = S.hx.map(([a, z, c]) => [mS(a), mE(z), c]).filter(([a, z]) => z > a);
    }
    function hxApply(c) {
        const ta = S && S.body.querySelector(".cal-tx");
        if (!ta) return;
        const a = Math.min(ta.selectionStart, ta.selectionEnd), z = Math.max(ta.selectionStart, ta.selectionEnd);
        if (z <= a) { toast("Select some words in your note first."); return; }
        S.txv = ta.value;
        const out = [];
        S.hx.forEach(([x, y, k]) => { if (y <= a || x >= z) out.push([x, y, k]); else { if (x < a) out.push([x, a, k]); if (y > z) out.push([z, y, k]); } });
        if (c >= 1 && c <= 5) out.push([a, z, c]);
        out.sort((m, n) => m[0] - n[0]);
        S.hx = out.reduce((l, x) => { const w = l[l.length - 1]; if (w && w[2] === x[2] && w[1] >= x[0]) w[1] = Math.max(w[1], x[1]); else l.push(x); return l; }, []);
        hxDraw();
        if (c) ta.setSelectionRange(z, z); // the colour shows at once, not hidden under the selection
        hxBar();
        saveNow(S);
    }
    // show the colour row while words in the note are selected; Clear only when the selection touches a highlight
    function hxBar() {
        if (!S) return;
        const bar = S.body.querySelector(".cal-hxbar"), ta = S.body.querySelector(".cal-tx");
        if (!bar || !ta) return;
        const a = Math.min(ta.selectionStart, ta.selectionEnd), z = Math.max(ta.selectionStart, ta.selectionEnd);
        const show = document.activeElement === ta && z > a;
        if (bar.hidden === show) bar.hidden = !show;
        const no = bar.querySelector(".cal-hxno");
        if (no) no.hidden = !S.hx.some(([x, y]) => x < z && y > a);
    }

    // ── Search the calendar: typed notes, writing turned into text and labels, every year ──
    async function search() {
        if (document.querySelector(".cal-dlg")) return;
        const el = dialog("Search the calendar", `<input type="search" class="nsr__in" placeholder="Search notes and labels on every day" aria-label="Search the calendar" autocomplete="off" spellcheck="false"><p class="ldb__msg" role="status">Opening your notes...</p><ul class="nsr__list cal-res"></ul>`);
        const input = el.querySelector("input"), list = el.querySelector("ul"), m = el.querySelector(".ldb__msg");
        input.focus();
        const items = [];
        for (const y of St().years()) {
            const doc = await St().read(y);
            Object.keys(doc.d).forEach((k) => { const r = doc.d[k]; const td = (r.td || []).filter((x) => !x.del && !x.mv).map((x) => x.x).join("\n"); if (r.tx || r.lb || r.tg || td) items.push({ k, text: [r.tx || "", td].filter(Boolean).join("\n"), lb: r.lb || "", tg: r.tg || "" }); });
        }
        if (!el.isConnected) return;
        items.sort((a, b) => (a.k < b.k ? 1 : -1));
        const draw2 = () => {
            const toks = input.value.toLowerCase().split(/\s+/).filter(Boolean);
            if (!toks.length) { list.innerHTML = ""; m.textContent = items.length ? plural(items.length, "day") + " with notes. Type a word." : "No notes yet. Notes you type or turn from writing show up here."; return; }
            const hits = items.filter((it) => { const hay = (it.text + " " + it.lb + " " + (it.tg ? TAGS[it.tg][0] : "")).toLowerCase(); return toks.every((x) => hay.includes(x)); }).slice(0, 100);
            m.textContent = hits.length ? plural(hits.length, "day") + (hits.length === 100 ? " (the first 100)" : "") : "Nothing found.";
            list.innerHTML = hits.map((it) => { const low = it.text.toLowerCase(), i = Math.max(0, low.indexOf(toks[0]) - 50), sn = (i ? "…" : "") + it.text.slice(i, i + 180) + (it.text.length > i + 180 ? "…" : ""); return `<li><a href="#cal=d/${it.k}" data-k="${it.k}"><span class="nsr__k">${esc(fmt(parseDay(it.k), { weekday: "short", day: "numeric", month: "short", year: "numeric" }))}</span>${it.lb || it.tg ? ` <span class="nsr__p">${esc(it.lb || TAGS[it.tg][0])}</span>` : ""}<span class="nsr__t">${mark(sn, toks)}</span></a></li>`; }).join("");
        };
        input.addEventListener("input", draw2);
        list.addEventListener("click", (e) => { const a = e.target.closest("[data-k]"); if (!a) return; e.preventDefault(); el.__close(); go("d", parseDay(a.dataset.k), "push"); });
        draw2();
    }
    const mark = (t, toks) => { let h = esc(t); toks.forEach((x) => { h = h.replace(new RegExp("(" + esc(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi"), "\u0001$1\u0002"); }); return h.replace(/\u0001/g, "<mark>").replace(/\u0002/g, "</mark>"); };
    function dialog(title, inner, cls) {
        const prev = document.activeElement;
        const el = document.createElement("div");
        el.className = "kb-help ldb cal-dlg" + (cls ? " " + cls : "");
        el.innerHTML = `<div class="pal__scrim"></div><div class="kb-help__box ldb__box" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><div class="kb-help__head"><h2>${esc(title)}</h2><button type="button" class="fc__x" aria-label="Close">&times;</button></div><div class="ldb__body">${inner}</div></div>`;
        document.body.appendChild(el);
        const onKey2 = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); el.__close(); } };
        el.__close = () => { el.remove(); document.removeEventListener("keydown", onKey2, true); if (el.__onClose) el.__onClose(); if (prev && prev.isConnected) prev.focus({ preventScroll: true }); };
        document.addEventListener("keydown", onKey2, true);
        el.querySelector(".pal__scrim").addEventListener("click", () => el.__close());
        el.querySelector(".fc__x").addEventListener("click", () => el.__close());
        return el;
    }

    // ── Turn my writing into text: a picture of the writing on this day's page (or what the lasso picked) is read by the AI ──
    function writingPng() {
        const sheet = S.body.querySelector(".cal-sheet");
        if (!S.ink || !sheet || !S.ink.count()) return "";
        const W = sheet.getBoundingClientRect().width, H = sheet.getBoundingClientRect().height, k = Math.min(2, 1600 / Math.max(1, W));
        const cv = document.createElement("canvas");
        cv.width = Math.round(W * k); cv.height = Math.round(H * k);
        const g = cv.getContext("2d");
        g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
        g.scale(k, k);
        if (!S.ink.drawTo(g, { ink: "#111111", picked: true })) return "";
        // Cut to the writing, with a margin
        const px = g.getImageData(0, 0, cv.width, cv.height).data;
        let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1;
        for (let y = 0; y < cv.height; y += 2) for (let x = 0; x < cv.width; x += 2) { if (px[(y * cv.width + x) * 4] < 200) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        if (x1 < 0) return "";
        const m = 24;
        x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(cv.width, x1 + m); y1 = Math.min(cv.height, y1 + m);
        const sc = Math.min(1, 2000 / Math.max(x1 - x0, y1 - y0)), out = document.createElement("canvas");
        out.width = Math.max(32, Math.round((x1 - x0) * sc)); out.height = Math.max(32, Math.round((y1 - y0) * sc));
        const g2 = out.getContext("2d");
        g2.fillStyle = "#fff"; g2.fillRect(0, 0, out.width, out.height);
        g2.drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, out.width, out.height);
        return out.toDataURL("image/png");
    }
    function readWriting() {
        if (!S || S.v !== "d") return;
        const png = writingPng();
        if (!png) { toast("Write on the page with the Pen first. Then tap this to turn it into text."); return; }
        const picked = S.ink.picked();
        const el = dialog("Turn my writing into text", `<p class="ldb__p">A picture of ${picked ? "the writing you picked with the lasso" : "the writing on this page"} goes to Gemini (or Groq), with your own key, to read it. Nothing else is sent.</p><img class="cal-read__img" alt="Your writing" src="${png}"><div class="cal-read__out" hidden><textarea class="cal-tx cal-read__tx" rows="6" aria-label="The text it read"></textarea></div><p class="ldb__msg" role="status"></p><div class="cal-read__row"><button type="button" class="lib-tool cal-read__go">Read my writing</button><button type="button" class="lib-tool cal-read__add" hidden>Add to notes</button><button type="button" class="lib-tool cal-read__copy" hidden>Copy</button><button type="button" class="lib-tool cal-read__keys" hidden>Add an AI key</button></div>`, "cal-read");
        const m = el.querySelector(".ldb__msg"), goB = el.querySelector(".cal-read__go"), add = el.querySelector(".cal-read__add"), cp = el.querySelector(".cal-read__copy"), out = el.querySelector(".cal-read__out"), ta = el.querySelector(".cal-read__tx"), keys = el.querySelector(".cal-read__keys");
        let ctl = null;
        el.__onClose = () => { if (ctl) ctl.abort(); };
        goB.addEventListener("click", async () => {
            if (!window.__aiVision) { m.textContent = "Reading writing isn't available here."; return; }
            goB.disabled = true; m.textContent = "Reading your writing…"; ctl = new AbortController();
            const r = await window.__aiVision(png, "Transcribe the handwriting in this picture into plain text, exactly as written. Keep the line breaks and the order (top to bottom, left to right). Write lists as lists. Leave out drawings, arrows and crossed-out words. Don't add anything of your own: reply with the text only.", { signal: ctl.signal });
            if (!el.isConnected) return;
            goB.disabled = false;
            if (r.stop) return;
            if (r.msg === "nokey") { m.textContent = "Reading writing needs a free AI key (Gemini reads handwriting best)."; keys.hidden = false; return; }
            if (r.msg) { m.textContent = r.msg; return; }
            out.hidden = false; ta.value = r.text.replace(/^```[a-z]*\n?|\n?```$/g, "").trim(); add.hidden = false; cp.hidden = false; goB.textContent = "Read again";
            m.textContent = "Read by " + r.by + ". Fix anything it got wrong, then add it to the day's notes.";
        });
        keys.addEventListener("click", () => { el.__close(); if (window.__aiKeys) window.__aiKeys(); });
        cp.addEventListener("click", () => { if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(() => { m.textContent = "Copied."; }, () => {}); });
        add.addEventListener("click", () => {
            const tx = S && S.sec.querySelector(".cal-tx:not(.cal-read__tx)");
            if (!tx || !ta.value.trim()) return;
            tx.value = (tx.value.trim() ? tx.value.replace(/\s+$/, "") + "\n\n" : "") + ta.value.trim();
            hxShift(tx.value); hxDraw();
            saveNow(S);
            el.__close();
            toast("Added to this day's notes.");
        });
    }

    // ── Save as picture or PDF: the view as it looks, with the writing on it ──
    // The page is painted onto a canvas from what is on screen: boxes, borders and text, then the paper, the crossed-out
    // days and the drawing. A PDF is that picture, printed (the browser's print offers Save as PDF).
    function paintView() {
        const fr = S.body.querySelector(S.v === "d" ? ".cal-day" : ".cal-frame"), sheet = S.body.querySelector(".cal-sheet");
        if (!fr || !sheet) return null;
        const title = S.sec.querySelector(".cal-title__t").textContent;
        const R = fr.getBoundingClientRect(), pad = 24, head = 56, k = Math.min(2.5, Math.max(1.5, 2600 / Math.max(1, R.width)));
        const cv = document.createElement("canvas");
        cv.width = Math.round((R.width + pad * 2) * k); cv.height = Math.round((R.height + pad * 2 + head) * k);
        if (cv.width * cv.height > 40e6) return null;
        const g = cv.getContext("2d");
        g.scale(k, k);
        const cs = getComputedStyle(document.body), bg = cs.backgroundColor || "#fff", fg = cs.color || "#111";
        g.fillStyle = bg; g.fillRect(0, 0, cv.width / k, cv.height / k);
        g.fillStyle = fg; g.font = `600 22px ${cs.fontFamily}`; g.textBaseline = "middle"; g.fillText(title, pad, pad + 16);
        const ox = pad - R.left, oy = pad + head - R.top;
        const rr = (x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
        const clear = (c) => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
        const walk = (el, clip) => {
            if (el.nodeType !== 1 || el.hidden) return;
            const st = getComputedStyle(el);
            if (st.display === "none" || st.visibility === "hidden") return;
            const b = el.getBoundingClientRect();
            if (!b.width && !b.height && st.display !== "contents") return;
            const rad = parseFloat(st.borderTopLeftRadius) || 0;
            g.save();
            if (clip) { g.beginPath(); g.rect(clip.left + ox, clip.top + oy, clip.width, clip.height); g.clip(); }
            if (el.matches(".cal-hx")) { g.fillStyle = st.backgroundColor; for (const q of el.getClientRects()) g.fillRect(q.left + ox, q.top + oy, q.width, q.height); } // a highlight, line by line
            else if (!clear(st.backgroundColor)) { g.fillStyle = st.backgroundColor; rr(b.left + ox, b.top + oy, b.width, b.height, rad); g.fill(); }
            ["Top", "Right", "Bottom", "Left"].forEach((s) => {
                const w = parseFloat(st["border" + s + "Width"]) || 0, c = st["border" + s + "Color"];
                if (!w || clear(c) || st["border" + s + "Style"] === "none") return;
                g.fillStyle = c;
                if (s === "Top") g.fillRect(b.left + ox, b.top + oy, b.width, w);
                else if (s === "Bottom") g.fillRect(b.left + ox, b.bottom + oy - w, b.width, w);
                else if (s === "Left") g.fillRect(b.left + ox, b.top + oy, w, b.height);
                else g.fillRect(b.right + ox - w, b.top + oy, w, b.height);
            });
            if (el.matches(".cal-paper")) paperLines(g, b, ox, oy, el.dataset.bg);
            if (el.matches(".is-past.cal-d")) { g.strokeStyle = st.getPropertyValue("--x") || "rgba(128,128,128,.45)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(b.left + ox + 3, b.bottom + oy - 3); g.lineTo(b.right + ox - 3, b.top + oy + 3); g.stroke(); }
            if (el.matches(".is-today.cal-d")) { g.strokeStyle = st.getPropertyValue("--accent") || "#3b82f6"; g.lineWidth = 2; rr(b.left + ox + 1, b.top + oy + 1, b.width - 2, b.height - 2, rad); g.stroke(); }
            if (el.matches("textarea, input[type=text]") && el.value) {
                g.fillStyle = st.color; g.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; g.textBaseline = "top";
                const lh = parseFloat(st.lineHeight) || parseFloat(st.fontSize) * 1.4, px = parseFloat(st.paddingLeft) || 0, py = parseFloat(st.paddingTop) || 0, maxW = b.width - px * 2;
                let y = b.top + oy + py;
                el.value.split("\n").forEach((line) => { let cur = ""; line.split(/(\s+)/).forEach((w) => { if (g.measureText(cur + w).width > maxW && cur) { g.fillText(cur, b.left + ox + px, y); y += lh; cur = w.trimStart(); } else cur += w; }); g.fillText(cur, b.left + ox + px, y); y += lh; });
            }
            g.restore();
            const clipNext = st.overflow !== "visible" || st.overflowX !== "visible" ? b : clip;
            for (const c of el.childNodes) {
                if (c.nodeType === 3 && c.nodeValue.trim()) {
                    const r = document.createRange();
                    g.save();
                    if (clipNext) { g.beginPath(); g.rect(clipNext.left + ox, clipNext.top + oy, clipNext.width, clipNext.height); g.clip(); }
                    g.fillStyle = st.color; g.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; g.textBaseline = "middle";
                    // word by word, where the browser put each word
                    const t = c.nodeValue;
                    let i = 0;
                    t.split(/(\s+)/).forEach((w) => { if (w.trim()) { r.setStart(c, i); r.setEnd(c, i + w.length); const q = r.getClientRects()[0]; if (q && q.width) g.fillText(w, q.left + ox, q.top + q.height / 2 + oy); } i += w.length; });
                    g.restore();
                } else if (c.nodeType === 1 && !c.matches("svg, .cal-sheet ~ *")) walk(c, clipNext);
            }
        };
        walk(fr, null);
        // the writing, then sticky notes
        const sb = sheet.getBoundingClientRect();
        g.save(); g.translate(sb.left + ox, sb.top + oy);
        if (S.ink) {
            S.ink.drawTo(g);
            S.ink.notesNow().forEach((n) => { g.fillStyle = n.c; g.fillRect(n.x, n.y, n.w, 80); g.fillStyle = "#1f2937"; g.font = `13px ${cs.fontFamily}`; g.textBaseline = "top"; String(n.t).split("\n").slice(0, 5).forEach((l, j) => g.fillText(l.slice(0, 60), n.x + 8, n.y + 8 + j * 16)); });
        }
        g.restore();
        return cv;
    }
    function paperLines(g, b, ox, oy, bg) {
        const s = b.width / UNIT, c = "rgba(128,128,128,.28)";
        g.save(); g.beginPath(); g.rect(b.left + ox, b.top + oy, b.width, b.height); g.clip();
        g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 1;
        if (bg === "lines") for (let y = 40 * s; y < b.height; y += 40 * s) { g.beginPath(); g.moveTo(b.left + ox, b.top + oy + y); g.lineTo(b.right + ox, b.top + oy + y); g.stroke(); }
        if (bg === "grid") { for (let y = 32 * s; y < b.height; y += 32 * s) { g.beginPath(); g.moveTo(b.left + ox, b.top + oy + y); g.lineTo(b.right + ox, b.top + oy + y); g.stroke(); } for (let x = 32 * s; x < b.width; x += 32 * s) { g.beginPath(); g.moveTo(b.left + ox + x, b.top + oy); g.lineTo(b.left + ox + x, b.bottom + oy); g.stroke(); } }
        if (bg === "dots") for (let y = 32 * s; y < b.height; y += 32 * s) for (let x = 32 * s; x < b.width; x += 32 * s) { g.beginPath(); g.arc(b.left + ox + x, b.top + oy + y, 1.3, 0, 7); g.fill(); }
        g.restore();
    }
    function fileName() { return "calendar-" + (S.v === "y" ? "year" : S.v === "m" ? "month" : S.v === "w" ? "week" : "day") + "-" + keyOf(S.v, S.d); }
    function picture(kind) {
        if (!S) return;
        if (S.ink && S.ink.isOn()) S.ink.setOn(false);
        const cv = paintView();
        if (!cv) { toast("This page is too big to save as one picture."); return; }
        cv.toBlob((blob) => {
            if (!blob || !S) return;
            const url = URL.createObjectURL(blob);
            if (kind === "png") {
                const a = document.createElement("a");
                a.href = url; a.download = fileName() + ".png";
                document.body.appendChild(a); a.click(); a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 30000);
                toast("Saved as a picture.");
                return;
            }
            const box = document.createElement("div");
            box.className = "cal-print";
            box.innerHTML = `<img alt="" src="${url}">`;
            document.body.appendChild(box);
            document.documentElement.classList.add("cal-printing");
            const was = document.title;
            document.title = fileName();
            const done = () => { window.removeEventListener("afterprint", done); document.title = was; document.documentElement.classList.remove("cal-printing"); box.remove(); URL.revokeObjectURL(url); };
            window.addEventListener("afterprint", done);
            const img = box.querySelector("img");
            const run = () => { toast("Pick Save as PDF in the print window."); setTimeout(() => { window.print(); if (!("onafterprint" in window)) setTimeout(done, 1000); }, 60); };
            if (img.complete) run(); else img.onload = run;
        }, "image/png");
    }
})();
