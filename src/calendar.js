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
        age: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9"/></svg>',
        edit: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
        review: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
        pin: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 3 3v2H7v-2l3-3z"/><path d="M12 15v5"/></svg>',
        up: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14l6-6 6 6"/></svg>',
        down: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 10l6 6 6-6"/></svg>',
        grip: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
        tpl: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
        clock: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
        x: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
        side: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M14.5 4.5v15M17 9h1M17 12h1M17 15h1"/></svg>',
        plus: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
        page: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/></svg>',
        mic: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
        stop: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
        play: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
        gear: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
        redo: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
        bell: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
        folder: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/></svg>',
    };

    // ── Where you are: the view and its date, kept in the address (#cal=<view>/<date>) ──
    const fromHash = (h) => {
        // #cal=f (every folder), #cal=f/<id> or f/none (one folder), #cal=n/<id> (one page): shown in place of a view, which
        // stays the last calendar view you used underneath
        const f = /^#?cal=(?:f(?:\/(f[a-z0-9]{4,16}|none))?|n\/(n[a-z0-9]{4,16}))$/.exec(String(h || ""));
        if (f) { const fv = f[2] ? { k: "n", id: f[2] } : String(h).replace(/^#?cal=/, "").startsWith("f/") ? { k: "f", id: f[1] === "none" ? "" : f[1] } : { k: "home" }; return { v: fromHash("#cal").v, d: today(), fv }; }
        // #cal=t: today's day page, full screen (the tab bar's Today)
        if (/^#?cal=t$/.test(String(h || ""))) return { v: "d", d: today(), focus: true };
        const m = /^#?cal(?:=([dwmyr])\/([\d-]{4,10}))?$/.exec(String(h || ""));
        if (!m) return null;
        const v = m[1] || (VIEWS.some((x) => x[0] === lsGet("cal-view", "")) ? lsGet("cal-view", "m") : "m");
        let d = null;
        if (m[2]) d = v === "y" ? (/^\d{4}$/.test(m[2]) ? new Date(+m[2], today().getFullYear() === +m[2] ? today().getMonth() : 0, 1) : null) : v === "m" ? (/^\d{4}-\d{2}$/.test(m[2]) ? parseDay(m[2] + "-01") : null) : parseDay(m[2]);
        return { v, d: d || today() };
    };
    // r: the review of a week, kept under its Monday like the week
    const keyOf = (v, d) => (v === "y" ? String(d.getFullYear()) : v === "m" ? ym(d) : v === "w" || v === "r" ? ymd(monday(d)) : ymd(d));
    const hashOf = (v, d) => "#cal=" + v + "/" + keyOf(v, d);

    let S = null; // the open calendar
    // One of the calendar and Sketch Studio shows at a time: whichever opens closes the other (left open, one changed
    // out of sight behind the other)
    const skAway = () => { if (window.__sketch && window.__sketch.close && document.querySelector(".sk")) { window.__sketch.close(); if (S) S.host.hidden = true; } };
    window.__calClose = () => { if (S) close(false); };
    // The calendar button while the calendar is open: back to today, in the view you are in
    window.__calToday = () => { if (!S) return false; skAway(); go(S.v, today(), "replace"); if (S && S.fm) fmSet("", true); window.scrollTo(0, 0); return true; }; // the Calendar tab: the usual view, out of the full screen
    // The tab bar's Folders while the calendar is open: every folder (already there: back to the top)
    window.__calFolders = () => { if (!S) return false; skAway(); if (!S.fv || S.fv.k !== "home") goF({ k: "home" }, "push"); else window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return true; };
    // The tab bar marks what the calendar shows: Calendar for a view, Folders for the folders and their pages
    // (html.cal-fv-on, so a bar drawn again marks the same tab)
    const tabsMark = () => {
        const f = !!(S && S.fv);
        document.documentElement.classList.toggle("cal-fv-on", f);
        document.querySelectorAll(".app-tabs__cal").forEach((x) => { if (f) x.removeAttribute("aria-current"); else x.setAttribute("aria-current", "page"); });
        document.querySelectorAll(".app-tabs__fold").forEach((x) => { if (f) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
    };
    window.__calendar = function (host, spec) {
        const want = fromHash(spec && spec.charAt(0) === "#" ? spec : "#" + (spec || "cal")) || fromHash("#cal");
        skAway();
        if (S && S.sec.isConnected) {
            if (want.fv) goF(want.fv, "replace");
            else if (want.focus) { const m = S.v === "d" && !S.fv && S.fm ? S.fm : fmLast(); go("d", want.d, "replace"); fmSet(m); }
            else { go(want.v, want.d, "replace"); if (S && S.fm) fmSet("", true); } // the Calendar tab: the usual view, never the full screen
            return;
        }
        if (!St() || !St().ready()) return;
        open(host, want);
    };

    function open(host, want) {
        const sec = document.createElement("section");
        sec.className = "cal";
        sec.setAttribute("aria-label", "Calendar");
        sec.innerHTML = `<div class="cal-bar">
<div class="cal-bar__top"><button type="button" class="cal-ib cal-back" data-a="close" aria-label="Back to the library" title="Back to the library">${I.back}</button><button type="button" class="cal-title" data-a="jump" title="Go to a date"><span class="cal-title__t"></span><span class="cal-title__c" aria-hidden="true">&#9662;</span></button><input class="cal-jump" type="date" tabindex="-1" aria-hidden="true"><div class="cal-tools"><button type="button" class="cal-btn2 cal-rvbtn" data-a="review" hidden></button><button type="button" class="cal-ib cal-fold" data-a="folders" aria-label="Folders" title="Folders">${I.folder}</button><button type="button" class="cal-ib cal-fsbtn" data-a="fs" aria-label="Full screen day (F)" aria-pressed="false" title="Full screen: plan, notes and pages (F)" hidden>${TL_EXPAND}</button><button type="button" class="cal-ib" data-a="search" aria-label="Search the calendar" title="Search the calendar">${I.find}</button><button type="button" class="cal-ib cal-qbtn" data-a="quick" aria-label="Quick add (N)" title="Quick add (N)">${I.plus}</button><button type="button" class="cal-ib cal-ulbtn" data-a="ul" aria-pressed="false" aria-label="Up next beside the calendar" title="Up next beside the calendar">${I.side}</button><button type="button" class="cal-ib" data-a="menu" aria-label="More" aria-haspopup="menu" aria-expanded="false" title="More">${I.more}</button><div class="cal-menu" role="menu" hidden><button type="button" role="menuitem" data-a="add">New study block</button><button type="button" role="menuitem" data-a="quick">Quick add</button><button type="button" role="menuitem" data-a="agenda">Up next</button><button type="button" role="menuitem" data-a="wx">Weather</button><button type="button" role="menuitem" data-a="folders">Folders</button><button type="button" role="menuitem" data-a="pick">Go to a date</button><button type="button" role="menuitem" data-a="age">Age counter</button><button type="button" role="menuitem" data-a="png">Save as picture</button><button type="button" role="menuitem" data-a="pdf">Save as PDF</button><button type="button" role="menuitem" data-a="erase">Erase all drawing here</button></div></div></div>
<div class="cal-bar__row"><div class="cal-seg" role="tablist" aria-label="View">${VIEWS.map(([v, n]) => `<button type="button" role="tab" data-v="${v}" aria-selected="false">${n}</button>`).join("")}</div><div class="cal-nav"><button type="button" class="cal-ib" data-a="prev" aria-label="Previous">${I.prev}</button><button type="button" class="cal-today" data-a="today">Today</button><button type="button" class="cal-ib" data-a="next" aria-label="Next">${I.next}</button></div></div>
<div class="cal-chips"></div>
</div><div class="cal-body"></div>`;
        host.hidden = true;
        host.after(sec);
        sec.style.setProperty("--cal-vw", calVw() + "px");
        document.documentElement.classList.add("cal-open");
        document.querySelectorAll(".app-tabs__cal, .cal-btn").forEach((x) => x.setAttribute("aria-current", "page"));
        // The library's own pen steps aside while the calendar is open (one page pen at a time), and comes back after
        const held = window.__pagePen;
        if (held) held.api.cleanup();
        S = { sec, host, held, from: null, body: sec.querySelector(".cal-body"), v: want.v, d: want.d, ink: null, penOn: false, docs: new Map(), acts: new Map(), prac: new Map(), drawn: new Set(), study: {}, day: ymd(today()), seq: 0, saveT: 0, offs: [], dirty: new Set(), per: null, notes: null, me: null, fv: null, fvUi: {}, hst: history.state && typeof history.state === "object" && !history.state.__lg ? Object.assign({}, history.state) : null };
        // only the Today tab opens the full screen; the Calendar tab and a reload open the usual day page
        if (S.v === "d" && want.focus) S.fsWant = { m: fmLast() };
        sec.addEventListener("click", onClick);
        sec.addEventListener("input", onInput);
        sec.addEventListener("change", onChange);
        sec.addEventListener("submit", (e) => { const fv = e.target.closest("[data-fvf]"); if (fv && S) { e.preventDefault(); fvSubmit(fv); return; } const f = e.target.closest(".cal-tdadd"); if (!f || !S) return; e.preventDefault(); const i = f.querySelector(".cal-tdin"); const v = i.value; i.value = ""; tdAdd(v).then(() => { const n = S && S.sec.querySelector(".cal-tdin"); if (n) n.focus(); }); });
        sec.addEventListener("keydown", (e) => { if ((e.key === "Enter" && e.target.matches("[data-go]")) || ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-wbk], [data-wpr]"))) { e.preventDefault(); e.target.click(); } });
        document.addEventListener("keydown", onKey);
        window.addEventListener("popstate", onPop);
        window.addEventListener("hashchange", onPop);
        window.addEventListener("resize", onResize);
        document.addEventListener("visibilitychange", onVis);
        document.addEventListener("click", onDocClick, true);
        document.addEventListener("selectionchange", hxBar);
        sec.addEventListener("scroll", onTxScroll, true);
        sec.addEventListener("toggle", (e) => { if (S && S.fvUi && e.target.matches && e.target.matches(".cal-fv__tps")) S.fvUi.tps = e.target.open; }, true); // your templates stay open or shut while you work
        // the plan sits above the pen's layer, so the pen's touches on its hours come here first: they are the plan's
        sec.addEventListener("pointerdown", (e) => {
            if (!S || !S.ink || !S.ink.brush || !S.ink.isOn() || !e.target.closest || !e.target.closest(".cal-tl__sc")) return;
            const b = S.ink.brush(e);
            if (e.pointerType === "touch" && Date.now() - (S.ppPenAt || 0) < 300) b.palm = true;
            if (e.pointerType === "pen") S.ppPenAt = Date.now();
            if (planPass(e, b)) { e.stopPropagation(); S.ppEat = Date.now(); }
        }, true);
        sec.addEventListener("click", (e) => { if (S && S.ppEat && Date.now() - S.ppEat < 1500 && e.target.closest && e.target.closest(".cal-tl__sc")) { e.preventDefault(); e.stopPropagation(); S.ppEat = 0; } }, true);
        sec.addEventListener("pointerdown", gDown);
        sec.addEventListener("pointermove", gMove, { passive: false });
        sec.addEventListener("pointerup", (e) => gUp(e, false));
        sec.addEventListener("pointercancel", (e) => gUp(e, true));
        sec.addEventListener("lostpointercapture", (e) => { const g = S && S.g; if (g && g.sw && g.sw.id === e.pointerId) gUp(e, true); });
        sec.addEventListener("wheel", gWheel, { passive: false });
        // the pen's layer lies over the page while it is on, so writing on the plan is followed from the document
        const ppM = (e) => { if (S && S.pp) ppMove(e); }, ppU = (e) => { if (S && S.pp) ppUp(e, false); }, ppC = (e) => { if (S && S.pp) ppUp(e, true); };
        document.addEventListener("pointermove", ppM, { capture: true, passive: false });
        document.addEventListener("pointerup", ppU, true);
        document.addEventListener("pointercancel", ppC, true);
        window.addEventListener("wheel", ppWheel, { capture: true, passive: false });
        const s0 = S, penMo = new MutationObserver(() => ppPenSync());
        penMo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        S.offs.push(() => { document.removeEventListener("pointermove", ppM, { capture: true }); document.removeEventListener("pointerup", ppU, true); document.removeEventListener("pointercancel", ppC, true); window.removeEventListener("wheel", ppWheel, { capture: true }); penMo.disconnect(); if (s0.pp && s0.pp.ro) s0.pp.ro.disconnect(); });
        sec.addEventListener("click", gEat, true);
        // A colour tap must not take the focus or the selection away from the note
        sec.addEventListener("pointerdown", (e) => { if (e.target.closest(".cal-hxbar button")) e.preventDefault(); });
        sec.addEventListener("mousedown", (e) => { if (e.target.closest(".cal-hxbar button")) e.preventDefault(); });
        // Changes made here (the note being saved, the pen's own strokes, what you did) never rebuild the page: the pen keeps
        // its own sheet up to date, and a rebuild in the middle of writing took the pen away. Only a change from another tab
        // or device, or study counts from another page, draws the view again.
        const un = St().watch((k, remote) => {
            if (!S) return;
            if (k.startsWith("ink:/locked/calendar/") && k === "ink:" + S.path) return;
            // writing on a day's plan: only that day's writing is read again, and only when it came from elsewhere
            if (k.startsWith("calpen:")) {
                const p = S.pp;
                if (remote && p && p.k === k.slice(7)) p.chain = p.chain.then(() => St().penRead(p.k)).then((d) => { if (!S || S.pp !== p || !d) return; const live = p.cur; p.d = d; p.bad = false; if (!live) ppRender(); });
                return;
            }
            if (!remote && (k.startsWith("cal:") || k.startsWith("ink:/locked/calendar/"))) return;
            // What is read once is kept while you move between days and views; a change from elsewhere is read again
            if (/^cal:\d{4}$/.test(k)) S.docs.delete(+k.slice(4));
            if (k === "cal:periods") { S.per = null; S.perBad = false; }
            if (k === "cal:notes") { S.notes = null; S.notesBad = false; }
            if (k === "cal:me") { S.me = null; S.meBad = false; }
            if (k.startsWith("cards-log:") || k.startsWith("nc:") || k === "qb:state") S.studyAt = 0;
            if (!remote && k.startsWith("calact:")) { clearTimeout(S.sT); S.sT = setTimeout(() => { if (S) { S.acts.delete(k.slice(7)); draw(true); } }, 1500); return; }
            if (k.startsWith("calact:")) S.acts.delete(k.slice(7));
            if (k.startsWith("calprac:")) S.prac.delete(k.slice(8));
            clearTimeout(S.wT); S.wT = setTimeout(() => { if (S && !busyTyping() && !S.dirty.size) draw(true); }, 350);
        });
        if (un) S.offs.push(un);
        S.offs.push(St().onLock(() => close(false)));
        fromSet();
        // Opened ahead of time (the calendar button prepares it while you press it): the page you came from is only known
        // once it is shown
        if (document.prerendering) { const onShow = () => { if (S && S.sec === sec) fromSet(); }; document.addEventListener("prerenderingchange", onShow, { once: true }); S.offs.push(() => document.removeEventListener("prerenderingchange", onShow)); }
        aiReady();
        clock();
        if (want.fv) goF(want.fv, "replace", null, true); else go(want.v, want.d, "replace");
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
        if (VC) vcStop();
        if (vcAudio) { vcAudio.pause(); vcAudio = null; }
        if (s.ink) s.ink.cleanup();
        if (s.fbRo) s.fbRo.disconnect();
        document.documentElement.classList.remove("cal-focus");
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
        document.querySelectorAll(".app-tabs__cal, .app-tabs__fold, .cal-btn").forEach((x) => x.removeAttribute("aria-current"));
        document.documentElement.classList.remove("cal-fv-on");
        if (s.held && s.held.box.isConnected && window.__ink) window.__ink(s.held.box, s.held.opt);
        if (back !== false && /^#cal/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
        if (window.__libShow) window.__libShow(); // the library, when the calendar opened before it was drawn
        window.scrollTo(0, 0);
    }

    // The width the calendar can use: the window, less the tab bar when it stands on the left or right
    const calVw = () => { const b = document.body, cs = getComputedStyle(b); return Math.max(280, document.documentElement.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)); };
    // ── Moving around ──
    function go(v, d, how, from, quiet) {
        if (!S) return;
        const ofv = S.fv;
        const changed = !!ofv || v !== S.v || keyOf(v, d) !== keyOf(S.v, S.d);
        const ov = S.v, ok = keyOf(S.v, S.d), od = S.d;
        if (changed) saveNow(S);
        if (v !== S.v || ofv) { S.toTop = true; S.fm = ""; S.fsWant = null; } // another view opens at its top (the day's weather card and tags), not where the last one was scrolled to
        S.follow = false; // you moved: midnight no longer moves the view for you
        S.v = v; S.d = d; S.fv = null;
        if (v !== "r") lsSet("cal-view", v); // #cal alone opens the last calendar view, never the review
        setHash(hashOf(v, d), how);
        // from a folder or a page back to the calendar: it shrinks back
        if (ofv) return paint(quiet ? "" : "wider", from, ov, od, quiet, () => null);
        paint(changed && !quiet ? moveKind(ov, ok, v, keyOf(v, d)) : "", from, ov, od, quiet);
    }
    function setHash(h, how) {
        // Each view you step into is one more entry in the tab's history (calN counts them), so the back button can go
        // straight back past them to the page you came from
        // A dialog that has just closed may still have its back-gesture entry on top ({__lg} from the layers code). Never
        // copy that mark onto a view's entry, or the layers code takes our entry for its own and steps back over it (a
        // note opened from Folders went straight back to the month). Our view takes that leftover entry's place instead,
        // so one back press still leaves the view.
        if (location.hash !== h) {
            const raw = history.state && typeof history.state === "object" ? history.state : {};
            const left = !!raw.__lg && !document.querySelector(".cal-dlg");
            // the layers entry carries only its mark, so the last state of ours (calBack, calN) stands for it
            const st = Object.assign({}, raw.__lg ? S.hst || {} : raw);
            delete st.__lg;
            if (how === "push") st.calN = (+st.calN || 0) + 1;
            if (raw.__lg && !left && how !== "push") st.__lg = 1; // a dialog is still open: its entry stays its own
            S.hst = Object.assign({}, st); delete S.hst.__lg;
            if (how === "push" && !left) history.pushState(st, "", h);
            else history.replaceState(st, "", h);
        }
    }
    const step = (n, quiet) => { const { v, d } = S; go(v, nextOf(v, d, n), "replace", null, quiet); };
    function onPop() {
        if (!S) return;
        if (!/^#cal/.test(location.hash)) { close(false); return; }
        if (history.state && typeof history.state === "object" && !history.state.__lg) S.hst = Object.assign({}, history.state);
        const w = fromHash(location.hash);
        if (w && w.fv) { if (!fvSame(w.fv, S.fv)) { const was = S.fv, ro = rankOf(S.v, was), rn = rankOf(S.v, w.fv); saveNow(S); S.fvUi = {}; S.fv = w.fv; paint(rn > ro ? "deeper" : rn < ro ? "wider" : "next", null, S.v, S.d, false, () => fvCell(was)); } return; }
        if (w && S.fv) { const was = S.fv; saveNow(S); S.fv = null; S.v = w.v; S.d = w.d; paint("wider", null, w.v, w.d, false, () => null); void was; return; }
        if (w && (w.v !== S.v || keyOf(w.v, w.d) !== keyOf(S.v, S.d))) { const ov = S.v, ok = keyOf(S.v, S.d), od = S.d; saveNow(S); S.v = w.v; S.d = w.d; paint(moveKind(ov, ok, w.v, keyOf(w.v, w.d)), null, ov, od); }
    }
    // ── How a move looks (window.__viewMove, the shared helper in study.js) ──
    // The next or previous period slides in from that side; a smaller period (year > month > week > day) grows out of the
    // cell that was tapped, a bigger one shrinks back into the cell the old view stood for. The bar, the site header, the tab
    // bar and the Pen button stay put. Never while the pen is on or a text box has the focus (the caret and the pen's layer
    // must not jump); what was typed is saved before (go() and onPop() call saveNow first).
    const RANK = { y: 0, m: 1, w: 2, r: 2.5, d: 3 };
    const moveKind = (ov, ok, v, k) => (ov === v ? (k > ok ? "next" : "prev") : RANK[v] > RANK[ov] ? "deeper" : "wider");
    // The cell that stands for a smaller period in the view shown now (a week has none in a month: that move only scales)
    function cellFor(inner, d) {
        const b = S.body.querySelector(".cal-sheet") || S.body; // the sheet, not the agenda beside it
        if (inner === "d") { const c = b.querySelector(`[data-go="d/${ymd(d)}"]`); return c || null; }
        if (inner === "m") { const c = b.querySelector(`[data-go="m/${ym(d)}"]`); return c ? c.closest(".cal-ym") || c : null; }
        return null;
    }
    const zoomEl = (el) => (el && el.matches && el.matches(".cal-ym__t") ? el.closest(".cal-ym") || el : el);
    const shown = (el) => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
    function paint(kind, from, ov, od, quiet, cellFn) {
        const s = S, ghost = from && from.classList && from.classList.contains("cal-ghost") ? from : null;
        const unGhost = () => { if (ghost) ghost.remove(); };
        // a swipe has already slid the new period in: it is only drawn for real, with no second movement
        if (quiet) { unGhost(); s.vt = true; return draw(false).finally(() => { s.vt = false; }); }
        if (!kind || !window.__viewMove || penOn() || busyTyping() || document.querySelector(".cal-dlg")) { unGhost(); return draw(false); }
        const named = [];
        const name = (el, n) => { if (el) { el.style.viewTransitionName = n; named.push(el); } };
        const clear = () => { named.forEach((el) => { el.style.viewTransitionName = ""; }); };
        if (kind === "deeper") { const z = ghost || zoomEl(from) || (s.fv ? fvCell(s.fv) : cellFor(s.v, s.d)); if (shown(z)) name(z, "cal-zoom"); }
        else if (kind === "wider") name(s.body, "cal-zoom");
        return window.__viewMove(async () => {
            s.vt = true;
            unGhost();
            if (kind === "deeper" && named.length) { named.forEach((el) => { el.style.viewTransitionName = ""; }); named.length = 0; name(s.body, "cal-zoom"); }
            try { await draw(false); } finally { s.vt = false; }
            if (S !== s) return;
            if (kind === "wider") { clear(); named.length = 0; const c = cellFn ? cellFn() : cellFor(ov, od); if (shown(c)) name(c, "cal-zoom"); }
        }, { cls: "cal-vt cal-vt--" + kind, after: clear });
    }
    // ── Swipe and pinch on the sheet (touch only) ──
    // A sideways swipe moves to the next or previous period: the sheet follows the finger with the next period beside it, and
    // past a quarter of the width (or a quick flick) it goes on, otherwise it springs back. Two fingers pinched together go
    // to the bigger period (day > week > month > year); spread apart, they go into the cell under the fingers. Ctrl and the
    // wheel (a trackpad pinch) do the same on a computer. Only a finger: the S Pen writes and a mouse selects. Never while
    // the pen is on, a text box has the focus, text is selected, near the screen's edges (the phone's back gesture), on a
    // row that scrolls sideways, or in a dialog. A mostly upright drag scrolls the page as usual (touch-action: pan-y).
    const G_ZONE = ".cal-frame, .cal-dh", G_NO = "input, textarea, select, [contenteditable], .cal-pgmenu, .cal-tdmv, .cal-hxbar, .cal-pages, .cal-nhead";
    const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
    const sideScrolls = (el, stop) => { for (let n = el; n && n !== stop; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true; return false; };
    const selected = () => { const x = window.getSelection && window.getSelection(); return !!(x && !x.isCollapsed && String(x).trim()); };
    const inkLayers = () => [...document.querySelectorAll(".ink-cv:not(.ink-cv--panel), .ink-notes:not(.ink-notes--panel)")];
    function gestFree() { return !!(S && !S.fv && !penOn() && !busyTyping() && !selected() && !document.querySelector(".cal-dlg") && !S.tdMoving); }
    // Puts the sheet back (now, or with a spring); content drawn anew (gone=true) just drops what the gesture added
    function gestReset(gone, spring) {
        if (!S) return;
        const b = S.body, els = [b].concat(inkLayers());
        const peek = b.querySelector(":scope > .cal-peek");
        if (gone || !spring || reduced()) {
            els.forEach((el) => { el.style.transition = ""; el.style.transform = ""; el.style.transformOrigin = ""; el.style.opacity = ""; });
            if (peek) peek.remove();
            S.sec.classList.remove("is-swiping");
            return;
        }
        els.forEach((el) => { el.style.transition = "transform 0.24s var(--ease-spring, ease-out), opacity 0.2s ease"; el.style.transform = ""; el.style.opacity = ""; });
        const s = S;
        setTimeout(() => { if (S !== s) return; els.forEach((el) => { el.style.transition = ""; el.style.transformOrigin = ""; }); if (peek) peek.remove(); if (!s.g || !s.g.sw) s.sec.classList.remove("is-swiping"); }, 260);
    }
    // What the next or previous period looks like, drawn beside the sheet while it is swiped
    function peekHtml(n) {
        const keep = S.d;
        S.d = nextOf(S.v, keep, n);
        try {
            if (S.v === "d") { const d = S.d; return `<div class="cal-peek__day"><div class="cal-dh"><span class="cal-dh__big">${d.getDate()}</span><span class="cal-dh__t"><b>${esc(fmt(d, { weekday: "long" }))}</b><span>${esc(fmt(d, { month: "long", year: "numeric" }))}</span></span></div><div class="cal-sheet cal-paper" data-bg="${esc((rec(ymd(d)).bg) || "lines")}" style="--hg:2"></div></div>`; }
            const h = S.v === "y" ? yearHtml() : S.v === "m" ? monthHtml() : S.v === "r" ? reviewHtml() : weekHtml();
            const t = document.createElement("template");
            t.innerHTML = h;
            const f = t.content.querySelector(".cal-frame");
            return f ? f.outerHTML : "";
        } finally { S.d = keep; }
    }
    function peekSet(dir) {
        const b = S.body;
        let pk = b.querySelector(":scope > .cal-peek");
        if (pk && +pk.dataset.dir === dir) return;
        if (!pk) { pk = document.createElement("div"); pk.className = "cal-peek"; pk.setAttribute("aria-hidden", "true"); pk.inert = true; b.appendChild(pk); }
        pk.dataset.dir = String(dir);
        pk.innerHTML = peekHtml(dir);
    }
    function gDown(e) {
        if (!S || e.pointerType !== "touch" || !e.target.closest) return;
        const zone = e.target.closest(G_ZONE);
        const g = S.g || (S.g = { pts: new Map() });
        if (e.isPrimary) { g.pts.clear(); g.pz = null; g.sw = null; } // a finger that lifted outside the calendar is not still down
        if (!zone || !S.body.contains(zone) || zone.closest(".cal-peek")) return;
        g.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (g.pts.size === 2 && gestFree()) { // the second finger: a pinch, whatever the first was doing
            if (g.sw && g.sw.axis === "x") gestReset(false);
            g.sw = null;
            const [a, c] = [...g.pts.values()], br = S.body.getBoundingClientRect();
            const cx = (a.x + c.x) / 2, cy = (a.y + c.y) / 2;
            g.pz = { d0: Math.hypot(a.x - c.x, a.y - c.y) || 1, cx, cy, sc: 1 };
            S.body.style.transformOrigin = (cx - br.left) + "px " + (cy - br.top) + "px";
            return;
        }
        if (g.pts.size > 2) { gestReset(false, true); g.pz = null; g.sw = null; return; }
        if (g.pts.size !== 1 || !e.isPrimary || !gestFree()) return;
        if (e.clientX < 20 || e.clientX > document.documentElement.clientWidth - 20) return; // the phone's own back gesture
        if (e.target.closest(G_NO) || sideScrolls(e.target, S.body)) return;
        g.sw = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, axis: null, dx: 0, vx: 0, lt: e.timeStamp, lx: e.clientX, w: S.body.getBoundingClientRect().width || 1 };
    }
    function gMove(e) {
        const g = S && S.g;
        if (!g || !g.pts.has(e.pointerId)) return;
        g.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (g.pz && g.pts.size === 2) {
            const [a, c] = [...g.pts.values()];
            let sc = Math.hypot(a.x - c.x, a.y - c.y) / g.pz.d0;
            const can = sc < 1 ? S.v !== "y" : S.v !== "d"; // nothing bigger than a year, nothing smaller than a day: only a little give
            if (!can) sc = 1 + (sc - 1) * 0.2;
            sc = Math.max(0.55, Math.min(1.7, sc));
            g.pz.sc = sc;
            S.body.style.transform = "scale(" + sc.toFixed(3) + ")";
            S.body.style.opacity = String(sc < 1 ? Math.max(0.55, 1 - (1 - sc) * 0.9) : 1);
            if (e.cancelable) e.preventDefault();
            return;
        }
        const sw = g.sw;
        if (!sw || e.pointerId !== sw.id) return;
        const dx = e.clientX - sw.x0, dy = e.clientY - sw.y0;
        if (!sw.axis) {
            if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
            if (Math.abs(dx) < Math.abs(dy) * 1.2 || !gestFree()) { g.sw = null; return; } // upright: the page scrolls
            sw.axis = "x";
            S.sec.classList.add("is-swiping");
            try { S.body.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
        }
        const dir = dx < 0 ? 1 : -1;
        peekSet(dir);
        const dt = Math.max(1, e.timeStamp - sw.lt);
        sw.vx = 0.7 * ((e.clientX - sw.lx) / dt) + 0.3 * sw.vx; sw.lt = e.timeStamp; sw.lx = e.clientX; sw.dx = dx;
        const t = "translateX(" + dx.toFixed(1) + "px)";
        S.body.style.transform = t;
        inkLayers().forEach((el) => { el.style.transform = t; });
    }
    function gUp(e, cancel) {
        const g = S && S.g;
        if (!g || !g.pts.has(e.pointerId)) return;
        g.pts.delete(e.pointerId);
        if (g.pz) {
            if (g.pts.size) return; // the second finger lifts too before it counts
            const pz = g.pz;
            g.pz = null;
            g.eat = Date.now();
            if (!cancel && pz.sc < 0.78 && S.v !== "y") { pinchTo(-1, pz); return; }
            if (!cancel && pz.sc > 1.3 && S.v !== "d") { pinchTo(1, pz); return; }
            gestReset(false, true);
            return;
        }
        const sw = g.sw;
        if (!sw || e.pointerId !== sw.id) return;
        g.sw = null;
        if (sw.axis !== "x") return;
        g.eat = Date.now(); // the finger that swiped doesn't also tap the cell it ended on
        const dir = sw.dx < 0 ? 1 : -1;
        const go1 = !cancel && (Math.abs(sw.dx) > sw.w * 0.25 || (Math.abs(sw.vx) > 0.45 && Math.abs(sw.dx) > 30 && Math.sign(sw.vx) === Math.sign(sw.dx)));
        if (!go1 || !gestFree()) { gestReset(false, true); return; }
        saveNow(S);
        const s = S, gap = 24, to = "translateX(" + (dir > 0 ? -(sw.w + gap) : sw.w + gap) + "px)";
        if (reduced()) { step(dir, true); return; }
        [s.body].concat(inkLayers()).forEach((el) => { el.style.transition = "transform 0.18s cubic-bezier(0.2, 0.7, 0.2, 1)"; el.style.transform = to; });
        setTimeout(() => { if (S === s) step(dir, true); }, 170);
    }
    // One level per pinch: out to the bigger period, or into the cell under the fingers
    function pinchTo(n, pz) {
        const order = ["y", "m", "w", "d"], i = order.indexOf(S.v === "r" ? "w" : S.v);
        if (n < 0) { go(order[i - 1], S.d, "push"); return; }
        let el = document.elementFromPoint(pz.cx, pz.cy), d = S.d, from = null;
        el = el && el.closest ? el : null;
        const cell = el && (el.closest("[data-go^='d/']") || (el.closest(".cal-ym") && el.closest(".cal-ym").querySelector("[data-go^='m/']")));
        if (cell && S.body.contains(cell)) {
            const k = cell.dataset.go.slice(2), dd = cell.dataset.go.charAt(0) === "m" ? parseDay(k + "-01") : parseDay(k);
            if (dd) { d = dd; from = S.v === "y" ? cell.closest(".cal-ym") || cell : cell; }
        }
        go(order[i + 1], d, "push", from);
    }
    // Ctrl and the wheel, or a trackpad pinch, on the sheet: one level for each movement
    function gWheel(e) {
        if (!S || !e.ctrlKey || !e.target.closest || !e.target.closest(G_ZONE) || !S.body.contains(e.target)) return;
        e.preventDefault(); // the browser zooms everywhere else, not here
        const g = S.g || (S.g = { pts: new Map() });
        if (g.wDone) { clearTimeout(g.wT); g.wT = setTimeout(() => { g.wDone = false; g.wSum = 0; }, 350); return; }
        g.wSum = (g.wSum || 0) + e.deltaY;
        clearTimeout(g.wT); g.wT = setTimeout(() => { g.wSum = 0; g.wDone = false; }, 350);
        if (!gestFree()) return;
        if (g.wSum <= -60 && S.v !== "d") { g.wDone = true; pinchTo(1, { cx: e.clientX, cy: e.clientY }); }
        else if (g.wSum >= 60 && S.v !== "y") { g.wDone = true; pinchTo(-1, {}); }
    }
    function gEat(e) { const g = S && S.g; if (g && g.eat && Date.now() - g.eat < 400 && S.body.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } }

    // A clock on the minute: the age counter goes on, and at midnight (or when the tablet wakes on a new day) the crossed-out
    // days, Today and the title move on by themselves. A view that showed today's day, week, month or year follows to the
    // new one (after you stop typing or writing, so nothing you do is taken away); a view you went to yourself stays.
    function clock() {
        if (!S) return;
        clearTimeout(S.tickT);
        const now = new Date(), t = ymd(today());
        ageDraw(now);
        tlNow();
        if (S.day !== t) rollover(t);
        else if (S.follow && !S.fv && !busyTyping() && !penOn()) { S.follow = false; go(S.v, today(), "replace"); }
        S.tickT = setTimeout(clock, 60000 - (now.getTime() % 60000) + 50);
    }
    function rollover(t) {
        const old = parseDay(S.day), nowD = parseDay(t);
        S.day = t;
        if (S.fv) { drawChips(); return; } // folders and pages are not about any day
        if (old && keyOf(S.v, S.d) === keyOf(S.v, old) && keyOf(S.v, nowD) !== keyOf(S.v, old)) {
            if (busyTyping() || penOn()) { S.follow = true; draw(true); return; }
            go(S.v, nowD, "replace");
            return;
        }
        draw(true);
    }
    function onVis() { if (S && document.visibilityState === "visible") clock(); }
    const busyTyping = () => { const a = document.activeElement; return !!(a && S && S.sec.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== "date"); };
    const penOn = () => !!(S && S.ink && S.ink.isOn());

    function onKey(e) {
        if (!S || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "Escape" && pgMenu(false)) { e.preventDefault(); return; }
        if (e.key === "Escape" && S.fm && S.v === "d" && !penOn() && !document.querySelector(".cal-dlg, .kb-help, .pal, .fc")) { e.preventDefault(); fmSet(""); return; }
        if (e.key === "Escape" && S.body.querySelector(".cal-pnote.is-full") && !document.querySelector(".cal-dlg")) { e.preventDefault(); pnFull(false); return; }
        const a = document.activeElement, typing = !!(a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable));
        const busy = penOn() || document.querySelector(".kb-help, .pal, .fc, .cal-dlg, .ai-card:not([hidden])");
        // in Folders, Esc closes an open form (even while typing in it), then goes up a level
        if (S.fv && e.key === "Escape" && !busy && (!typing || (a.closest && a.closest(".cal-fv__form")))) { if (fvEsc(typing)) { e.preventDefault(); return; } }
        if (typing) return;
        if (busy) return; // the pen and dialogs keep their own keys
        const k = e.key;
        if (k === "n" || k === "N") { e.preventDefault(); quickOpen(); return; }
        if (k === "u" || k === "U") { e.preventDefault(); agendaOpen(); return; }
        if (S.fv) { if (/^[dwmy]$/i.test(k)) { e.preventDefault(); go(k.toLowerCase(), S.d, "push"); } return; }
        if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); step(k === "ArrowLeft" ? -1 : 1); }
        else if (k === "t" || k === "T") { e.preventDefault(); go(S.v, today(), "replace"); }
        else if ((k === "f" || k === "F") && S.v === "d") { e.preventDefault(); fmSet(S.fm ? "" : fmLast()); }
        else if (/^[123]$/.test(k) && S.v === "d") { e.preventDefault(); fmSet(FM[+k - 1]); }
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
    // Practice sessions (questions, coding problems, Speaking Lab), logged by the study pages in calprac:<YYYY-MM>
    async function pracOf(m) {
        if (!S.prac.has(m)) S.prac.set(m, St().practice ? await St().practice(m) : { v: 1, d: {} });
        return S.prac.get(m);
    }
    const pracList = (k) => { const a = S.prac.get(k.slice(0, 7)); return ((a && a.d[k]) || []).filter((x) => !x.del); };
    const pracMin = (l) => l.reduce((n, x) => n + Math.max(1, Math.round(x.a / 60)), 0);
    const PRAC_NAME = { q: "Question", c: "Coding problem", sp: "Speaking Lab" };
    const rec = (k) => { const y = +k.slice(0, 4), d = S.docs.get(y); return (d && d.d[k]) || {}; };
    // Study counts of a day: what the library shows now, or what was kept for it when that was more
    const studyOf = (k) => {
        const live = S.study[k] || { c: 0, ok: 0, q: 0, p: 0, m: 0, r: 0 }, y = +k.slice(0, 4), d = S.docs.get(y), kept = (d && d.lg[k]) || {};
        return { c: Math.max(live.c, kept.c || 0), ok: Math.max(live.ok, kept.ok || 0), q: Math.max(live.q, kept.q || 0), p: Math.max(live.p, kept.p || 0), m: live.m || 0, r: live.r || 0, w: live.w || [] };
    };
    const actList = (k) => { const a = S.acts.get(k.slice(0, 7)); return (a && a.d[k]) || []; };
    const activeDay = (k) => { const s = studyOf(k); return s.c + s.q + s.p > 0 || s.m >= 5 || s.r >= 5 || actList(k).length > 0; };
    const level = (k) => { const s = studyOf(k), n = s.c / 10 + s.q + s.p + actList(k).length + Math.max(s.m, s.r) / 20; return n <= 0 ? 0 : n < 3 ? 1 : n < 8 ? 2 : n < 16 ? 3 : 4; };

    // The three shared records: notes of each year, month and week (cal:periods), folders and their notes (cal:notes) and
    // your birthday (cal:me). Read once while the calendar is open, again after a change from another tab or device. One
    // saved under another password reads as null: shown, but not changed here (a save would put over it).
    async function sharedLoad() {
        const one = async (name, k) => { if (S[k] || S[k + "Bad"]) return; const d = await St().doc(name); if (!S) return; if (d) S[k] = d; else S[k + "Bad"] = true; };
        await Promise.all([one("periods", "per"), one("notes", "notes"), one("me", "me")]);
    }
    const perKey = () => S.v + "/" + keyOf(S.v, S.d);
    const perRec = (pk) => (S.per && S.per.p[pk]) || {};
    const notesLive = () => (S.notes ? S.notes.n.filter((x) => !x.del) : []);
    const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
    // Pinned folders first, in their own order, then the rest by name
    const foldersLive = () => (S.notes ? S.notes.f.filter((x) => !x.del).sort((a, b) => (a.pin ? 0 : 1) - (b.pin ? 0 : 1) || (a.pin ? (a.po || 0) - (b.po || 0) : 0) || byName(a.n, b.n)) : []);
    const pinnedLive = () => foldersLive().filter((f) => f.pin);
    const tplsLive = () => (S.notes && S.notes.tp ? S.notes.tp.filter((x) => !x.del).sort((a, b) => byName(a.ti, b.ti)) : []);
    const folderOf = (id) => (id && S.notes ? S.notes.f.find((x) => x.id === id && !x.del) : null) || null;
    const noteById = (id) => (S.notes ? S.notes.n.find((x) => x.id === id && !x.del) : null) || null;
    const notesIn = (fid) => notesLive().filter((x) => (fid ? x.f === fid && folderOf(fid) : !folderOf(x.f))).sort((a, b) => (a.d === b.d ? (a.id < b.id ? -1 : 1) : a.d < b.d ? 1 : -1));
    const NEW_ID = (c) => c + Date.now().toString(36).slice(-7) + Math.random().toString(36).slice(2, 6);
    // Changes the folders and notes: here at once, then saved (null when it could not be)
    async function notesSet(fn) {
        if (S.notesBad) { toast("Your folders were saved under another password. Unlock with that one to change them."); return null; }
        if (S.notes) { const c = JSON.parse(JSON.stringify(S.notes)); fn(c); S.notes = c; }
        const s = S, res = await St().docSet("notes", (c) => { fn(c); return c; });
        if (res && S === s) S.notes = res;
        if (!res && S === s) { S.notes = null; S.notesBad = false; toast("That change could not be saved. Try again."); } // read again, so nothing unsaved shows
        return res;
    }
    const putRec = (list, e) => { const i = list.findIndex((x) => x.id === e.id); if (i >= 0) list[i] = e; else list.push(e); };
    // The years and months a view reads (its own, and the weeks that spill over its edges)
    function needs(v, d) {
        const years = new Set([d.getFullYear()]), months = new Set();
        if (v === "w" || v === "r") { const a = monday(d); years.add(a.getFullYear()); years.add(addD(a, 6).getFullYear()); months.add(ym(a)); months.add(ym(addD(a, 6))); }
        else if (v === "y") for (let i = 0; i < 12; i++) months.add(d.getFullYear() + "-" + p2(i + 1));
        else if (v === "m") { const a = monday(new Date(d.getFullYear(), d.getMonth(), 1)); months.add(ym(a)); months.add(ym(d)); months.add(ym(addD(a, 41))); years.add(a.getFullYear()); years.add(addD(a, 41).getFullYear()); }
        else months.add(ym(d));
        return { years, months };
    }
    const nextOf = (v, d, n) => (v === "d" ? addD(d, n) : v === "w" || v === "r" ? addD(d, 7 * n) : v === "m" ? addM(d, n) : new Date(d.getFullYear() + n, d.getMonth(), 1));
    // The periods either side are read ahead in a quiet moment, so a swipe shows them filled in
    function warmNext() {
        if (!S) return;
        const s = S, run = () => {
            if (S !== s) return;
            [-1, 1].forEach((n) => { const w = needs(s.v, nextOf(s.v, s.d, n)); w.years.forEach((y) => { docOf(y).catch(() => {}); }); w.months.forEach((m) => { actOf(m).catch(() => {}); pracOf(m).catch(() => {}); }); });
        };
        if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 1500 }); else setTimeout(run, 400);
    }
    async function load() {
        const { v, d } = S, nd = needs(v, d), years = new Set([today().getFullYear() - 1, today().getFullYear(), today().getFullYear() + 1, ...nd.years]), months = nd.months;
        // the streak looks back from today
        const t = today();
        months.add(ym(t)); months.add(ym(addM(t, -1)));
        St().years().forEach((y) => years.add(y)); // a page carried forward from an older year still shows
        await Promise.all([...years].map(docOf).concat([...months].map(actOf), [...months].map((m) => pracOf(m).catch(() => null)), [sharedLoad()]));
        // Study counts look through every deck and book: worked out again at most every 20 seconds, or when they changed
        if (!S.studyAt || Date.now() - S.studyAt > 20000) { S.study = St().study(); S.studyAt = Date.now(); }
        S.drawn = St().drawn();
        S.drawnD = new Set([...S.drawn].map((p) => (/^\/locked\/calendar\/d\/(\d{4}-\d{2}-\d{2})\/p[a-z0-9]+\/$/.exec(p) || [])[1]).filter(Boolean));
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
        rescueOnce();
        ulDraw();
        if (S.fv) return fvDraw(keep); // a folder or a page is shown in place of the view
        const { v, d, sec } = S;
        sec.dataset.v = v;
        sec.querySelectorAll(".cal-seg [data-v]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.v === (v === "r" ? "w" : v))));
        const rv = sec.querySelector('[data-a="review"]');
        if (rv) { rv.hidden = v !== "w" && v !== "r"; rv.innerHTML = v === "r" ? I.back + "<span>Week</span>" : I.review + "<span>Review</span>"; rv.setAttribute("aria-label", v === "r" ? "Back to the week" : "Review this week"); }
        const t = today();
        // As Fantastical writes it: the month in bold and the year in the accent colour; a week also says which week of the
        // year it is
        const yr = (y) => `<em class="cal-title__y">${y}</em>`;
        sec.querySelector(".cal-title__t").innerHTML = v === "y" ? yr(d.getFullYear()) : v === "m" ? `<b>${esc(MONTH[d.getMonth()])}</b> ${yr(d.getFullYear())}` : v === "w" ? `<span class="cal-title__wk">Week ${isoWeek(d)}</span> ${esc(weekShort(monday(d)))}` : v === "r" ? "Review: " + esc(weekTitle(monday(d))) : `<span class="cal-title__l">${esc(fmt(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</span><span class="cal-title__s">${esc(fmt(d, { weekday: "short", day: "numeric", month: "short" }))} ${yr(d.getFullYear())}</span>`; // the short one on a phone
        const isNow = v === "y" ? d.getFullYear() === t.getFullYear() : v === "m" ? ym(d) === ym(t) : v === "w" || v === "r" ? same(monday(d), monday(t)) : same(d, t);
        sec.querySelector(".cal-today").classList.toggle("is-now", isNow);
        drawChips(); tabsMark();
        const path = v === "d" ? pagePath(keyOf(v, d)) : St().path(v, keyOf(v, d));
        const sameView = keep && S.ink && S.path === path;
        // Typing in the day's note: only the parts around it are drawn again
        // Typing in the day's note, or writing with the pen: only the parts around them are drawn again
        if (sameView && (busyTyping() || penOn())) { refreshSide(); return; }
        const body = S.body;
        const was = penOn() || S.penOn;
        // The sheet is made anew below, so the pen is too (a pen left on the old sheet hid its own button)
        if (S.ink) { S.ink.cleanup(); S.ink = null; }
        if (S.dirty.size) saveNow(S); // what was typed on the page being replaced is saved first
        if (VC && !(v === "d" && VC.k === ymd(d))) vcStop(); // a recording belongs to its day
        body.innerHTML = v === "y" ? yearHtml() : v === "m" ? monthHtml() : v === "w" ? weekHtml() : v === "r" ? reviewHtml() : dayHtml();
        gestReset(true); // a swipe or pinch that led here leaves the new view where it belongs
        body.classList.remove("cal-in");
        if (!keep && !S.vt) { void body.offsetWidth; body.classList.add("cal-in"); } // a new view eases in (a moving one is blended instead)
        S.path = path;
        sec.dataset.shown = hashOf(v, d); // which view the page shows now (a test waits for it after a change of address)
        refreshSide();
        noteSetup();
        if (v === "d") pagesDraw();
        if (v === "m" || v === "w") miniDraw();
        wxKick();
        if (v === "d") vcDraw();
        if (S.toTop) { S.toTop = false; window.scrollTo({ top: 0, behavior: "instant" }); }
        else if (v === "w" && !keep) wkScroll();
        fit();
        const sheet = body.querySelector(".cal-sheet");
        if (sheet && window.__ink) {
            S.ink = window.__ink(sheet, Object.assign({ path, scratch: true, unit: UNIT }, ppOpts()));
            if (S.ink && was) S.ink.setOn(true);
        }
        S.penOn = false;
        { const fb = sec.querySelector(".cal-fsbtn"); if (fb) fb.hidden = v !== "d" || !!S.fv; }
        fsApply();
        fsRestore();
        keepCounts();
        warmNext();
    }
    function weekShort(a) {
        const b = addD(a, 6), mo = (x) => fmt(x, { month: "short" });
        return a.getMonth() === b.getMonth() ? a.getDate() + " – " + b.getDate() + " " + mo(a) + " " + a.getFullYear() : a.getDate() + " " + mo(a) + " – " + b.getDate() + " " + mo(b) + " " + b.getFullYear();
    }
    function weekTitle(a) {
        const b = addD(a, 6);
        if (a.getMonth() === b.getMonth()) return a.getDate() + " – " + b.getDate() + " " + MONTH[a.getMonth()] + " " + a.getFullYear();
        return fmt(a, { day: "numeric", month: "short" }) + " – " + fmt(b, { day: "numeric", month: "short" }) + " " + b.getFullYear();
    }
    function drawChips() {
        const box = S.sec.querySelector(".cal-chips"), n = streak(), ex = nextExam();
        // a streak shows once there is one; with none yet the row stays clear
        let h = ageChip(new Date()) + (n ? `<span class="cal-chip cal-chip--streak is-on" title="Days in a row you studied">${I.flame}${plural(n, "day")}</span>` : "");
        if (ex) { const left = daysBetween(today(), parseDay(ex.k)); h += `<button type="button" class="cal-chip cal-chip--exam" data-go="d/${ex.k}" title="${esc(fmt(parseDay(ex.k), { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}">${I.flag}${esc(ex.lb || "Exam")} ${left === 0 ? "today" : left === 1 ? "tomorrow" : "in " + left + " days"}</button>`; }
        // on a phone the bar's row has no room for the Review button, so it is the first chip there instead
        if (!S.fv && (S.v === "w" || S.v === "r")) h = `<button type="button" class="cal-chip cal-chip--rv" data-a="review" aria-label="${S.v === "r" ? "Back to the week" : "Review this week"}">${S.v === "r" ? I.back + "Week" : I.review + "Review"}</button>` + h;
        const up = S.fv ? null : upNext();
        if (up) h += `<button type="button" class="cal-chip cal-chip--next${up.b.s <= new Date().getHours() * 60 + new Date().getMinutes() ? " is-now" : ""}" data-a="agenda" style="--tg:${up.b.tg ? TAGS[up.b.tg][1] : "var(--accent)"}" title="Up next">${I.clock}<span>${esc(up.txt)}</span></button>`;
        pinnedLive().slice(0, 4).forEach((f) => { h += `<button type="button" class="cal-chip cal-chip--fold" data-a="nt-folder" data-f="${esc(f.id)}" title="${esc("Open the folder " + f.n)}">${I.folder}<span>${esc(f.n)}</span></button>`; });
        box.innerHTML = h;
    }
    // ── Your age, live: years, months, days, hours and minutes since your birthday (cal:me, encrypted with your notes and
    // synced like them; never in the site's code). Months count from the same day of the month, or its last day when the
    // month is shorter (born on the 31st or on 29 February). Without a time of birth it counts from midnight.
    function ageParts(bs, bt, now) {
        const b = parseDay(bs);
        if (!b) return null;
        const tm = /^(\d{2}):(\d{2})$/.exec(bt || ""), hh = tm ? +tm[1] : 0, mi = tm ? +tm[2] : 0;
        const birth = new Date(b.getFullYear(), b.getMonth(), b.getDate(), hh, mi);
        if (now < birth) return null;
        const at = (n) => { const y = birth.getFullYear(), m = birth.getMonth() + n, last = new Date(y, m + 1, 0).getDate(); return new Date(y, m, Math.min(birth.getDate(), last), hh, mi); };
        let months = (now.getFullYear() - birth.getFullYear()) * 12 + now.getMonth() - birth.getMonth();
        while (months > 0 && at(months) > now) months--;
        const a = at(months);
        let days = 0;
        while (days < 40 && new Date(a.getFullYear(), a.getMonth(), a.getDate() + days + 1, hh, mi) <= now) days++;
        const d0 = new Date(a.getFullYear(), a.getMonth(), a.getDate() + days, hh, mi), mins = Math.max(0, Math.floor((now - d0) / 60000));
        return { y: Math.floor(months / 12), m: months % 12, d: days, h: Math.min(23, Math.floor(mins / 60)), min: mins % 60, days: Math.floor((now - birth) / 864e5) };
    }
    window.__calendar.age = ageParts; // for tests
    const ageText = (a) => a.y + "y " + a.m + "m " + a.d + "d " + a.h + "h " + p2(a.min) + "m";
    const ageWords = (a) => [plural(a.y, "year"), plural(a.m, "month"), plural(a.d, "day"), plural(a.h, "hour"), plural(a.min, "minute")].join(", ");
    function ageChip(now) {
        const me = S.me;
        if (!me || me.off) return "";
        if (!me.b) return ""; // set from More > Age counter, so the bar holds no reminder
        const a = ageParts(me.b, me.bt, now);
        if (!a) return `<button type="button" class="cal-chip cal-chip--age" data-a="age">${I.age}Check your birthday</button>`;
        return `<button type="button" class="cal-chip cal-chip--age" data-a="age" aria-label="You are ${esc(ageWords(a))} old. Change your birthday" title="${esc(a.days.toLocaleString())} days lived. Make today count."><span aria-hidden="true">${I.age}</span><span class="cal-age__t" aria-hidden="true">${esc(ageText(a))}</span></button>`;
    }
    function ageDraw(now) {
        const c = S && S.sec.querySelector(".cal-chip--age:not(.is-empty)");
        if (!c || !S.me || !S.me.b) return;
        const a = ageParts(S.me.b, S.me.bt, now);
        if (!a) return;
        const t = c.querySelector(".cal-age__t");
        if (t) t.textContent = ageText(a);
        c.setAttribute("aria-label", "You are " + ageWords(a) + " old. Change your birthday");
        c.title = a.days.toLocaleString() + " days lived. Make today count.";
    }
    function ageDlg() {
        if (document.querySelector(".cal-dlg")) return;
        const me = S.me || {}, max = ymd(today());
        const el = dialog("Age counter", `<form class="cal-agef" novalidate><p class="ldb__p">Your age shows at the top of the calendar in years, months, days, hours and minutes, and goes on by itself. Your birthday is kept with your notes, encrypted with your library password and synced like them. It is never put in the site's code.</p><label class="cal-agef__l">Birthday <input type="date" class="nsr__in cal-age-d" min="1900-01-01" max="${max}" value="${esc(me.b || "")}" required></label><label class="cal-agef__l">Time of birth <small>(optional, for the hours)</small> <input type="time" class="nsr__in cal-age-t" value="${esc(me.bt || "")}"></label><label class="ldb__rem"><input type="checkbox" class="cal-age-off"${me.off ? " checked" : ""}> Hide the counter (keep my birthday)</label><p class="ldb__msg" role="status"></p><div class="cal-segs"><button type="submit" aria-pressed="true">Save</button>${me.b ? '<button type="button" class="cal-age-rm">Remove my birthday</button>' : ""}</div></form>`, "cal-dlg--age");
        const f = el.querySelector("form"), d = el.querySelector(".cal-age-d"), t = el.querySelector(".cal-age-t"), off = el.querySelector(".cal-age-off"), m = el.querySelector(".ldb__msg"), rm = el.querySelector(".cal-age-rm");
        const save = (o) => {
            if (S.meBad) { m.textContent = "Your birthday was saved under another password. Unlock with that one to change it."; return; }
            const s = S;
            St().docSet("me", () => Object.assign({ v: 1, t: Date.now() }, o)).then((res) => {
                if (!res) { m.textContent = "It could not be saved. Try again."; return; }
                if (S !== s) return;
                S.me = res;
                drawChips();
                el.__close();
                toast(o.b ? (o.off ? "Saved. The counter is hidden." : "Saved. Your age counts on at the top.") : "Your birthday is removed.");
            });
        };
        f.addEventListener("submit", (e) => {
            e.preventDefault();
            const b = d.value;
            if (!parseDay(b) || b < "1900-01-01") { m.textContent = "Pick a date from 1900 on."; d.focus(); return; }
            if (b > ymd(today())) { m.textContent = "That date hasn't come yet. Pick your birthday."; d.focus(); return; }
            const o = { b };
            if (t.value && /^\d{2}:\d{2}$/.test(t.value)) { o.bt = t.value; if (b === ymd(today()) && t.value > new Date().toTimeString().slice(0, 5)) { m.textContent = "That time hasn't come yet today."; t.focus(); return; } }
            if (off.checked) o.off = 1;
            save(o);
        });
        if (rm) rm.addEventListener("click", () => save({}));
        requestAnimationFrame(() => d.focus());
    }
    // Sheets keep their shape on every screen; on a wide, short screen a sheet is only as wide as fits the height
    const RATIO = { y: 1000 / 766, m: 1000 / 858 };
    function fit() {
        if (!S) return;
        // the page's width without a scrollbar: 100vw counts the scrollbar on a computer and the calendar ran past the edge
        S.sec.style.setProperty("--cal-vw", calVw() + "px");
        const bar = S.sec.querySelector(".cal-bar"), bh = bar ? bar.offsetHeight : 64;
        S.sec.style.setProperty("--cal-bar-h", bh + "px");
        const fr = S.body.querySelector(".cal-frame"), r = RATIO[S.v];
        if (!fr || fr.classList.contains("cal-frame--paper")) return;
        // On a wide screen the whole year or month fits under the bar without scrolling
        const room = window.innerHeight - 61 - bh - 16;
        fr.style.maxWidth = r && window.innerWidth > window.innerHeight * 1.05 ? Math.max(600, Math.round(room * r)) + "px" : "";
    }
    function onResize() { if (!S) return; clearTimeout(S.fitT); S.fitT = setTimeout(() => { if (!S) return; ulDraw(); fit(); if (S.fm === "pages") fmTop(); if (S.ink) S.ink.layout(); }, 60); }

    const tagStyle = (r) => (r.tg ? ` style="--tg:${TAGS[r.tg][1]}"` : "");
    const dayClass = (day, t, extra) => {
        const k = ymd(day), r = rec(k);
        return "cal-d" + (day < t ? " is-past" : "") + (same(day, t) ? " is-today" : "") + (r.tg ? " has-tag tg-" + r.tg : "") + (extra || "");
    };
    function yearHtml() {
        const y = S.d.getFullYear(), t = today();
        let h = `<div class="cal-frame"><div class="cal-sheet cal-year${heatOn() ? " is-heat" : ""}">`;
        for (let mo = 0; mo < 12; mo++) {
            const first = new Date(y, mo, 1), start = monday(first);
            h += `<div class="cal-ym${y === t.getFullYear() && mo === t.getMonth() ? " is-now" : ""}"><button type="button" class="cal-ym__t" data-go="m/${y}-${p2(mo + 1)}">${esc(MONTH[mo])}</button><div class="cal-ym__g">${WD_NARROW.map((w) => `<span class="cal-ym__w">${esc(w)}</span>`).join("")}`;
            for (let i = 0; i < 42; i++) {
                const day = addD(start, i);
                if (day.getMonth() !== mo) { h += '<span class="cal-ym__x"></span>'; continue; }
                const k = ymd(day), r = rec(k), lv = level(k);
                h += `<button type="button" class="${dayClass(day, t, " cal-ym__d")}"${tagStyle(r)} data-go="d/${k}" aria-label="${esc(fmt(day, { weekday: "long", day: "numeric", month: "long" }) + (r.tg ? ", " + TAGS[r.tg][0] : "") + (r.lb ? ", " + r.lb : ""))}"><span class="cal-n">${day.getDate()}</span>${lv ? `<i class="cal-lv" data-l="${lv}"></i>` : ""}</button>`.replace('<button type="button" ', `<button type="button" data-h="${lv}" `);
            }
            h += "</div></div>";
        }
        return h + "</div></div>" + yearFoot(y) + pnoteHtml();
    }
    // ── The year as a heatmap of study: each day coloured by how much was studied (cal-heat), with the year's totals ──
    const heatOn = () => { try { return localStorage.getItem("cal-heat") === "1"; } catch (e) { return false; } };
    function yearSum(y) {
        const t = today();
        let days = 0, min = 0, run = 0, best = 0;
        for (let d = new Date(y, 0, 1); d.getFullYear() === y && d <= t; d = addD(d, 1)) {
            const k = ymd(d), s = studyOf(k);
            if (level(k)) { days++; run++; if (run > best) best = run; } else run = 0;
            min += Math.max(s.m, s.r);
        }
        return { days, min, best };
    }
    function yearFoot(y) {
        const heat = heatOn();
        const seg = `<div class="cal-yseg" role="group" aria-label="Colour the days by"><button type="button" data-a="heat" data-heat="0" aria-pressed="${!heat}">Tags</button><button type="button" data-a="heat" data-heat="1" aria-pressed="${heat}">Study heatmap</button></div>`;
        if (!heat) return `<div class="cal-yfoot">${seg}${legendHtml()}</div>`;
        const s = yearSum(y), fut = y > today().getFullYear();
        const sum = fut ? "This year hasn't started yet." : !s.days ? "No study recorded this year yet." : [plural(s.days, "day") + " studied", s.min ? hm(s.min) + " on the study clock" : "", s.best > 1 ? "longest run " + plural(s.best, "day") : ""].filter(Boolean).join(" · ");
        return `<div class="cal-yfoot">${seg}<p class="cal-legend cal-heatleg" aria-hidden="true"><span>Less</span>${[0, 1, 2, 3, 4].map((l) => `<i class="cal-hm" data-h="${l}"></i>`).join("")}<span>More</span></p><p class="cal-ysum">${esc(sum)}</p></div>`;
    }
    function monthHtml() {
        const d = S.d, t = today(), first = new Date(d.getFullYear(), d.getMonth(), 1), start = monday(first);
        let h = `<div class="cal-frame"><div class="cal-sheet cal-month"><div class="cal-mh">${WD_SHORT.map((w) => `<span>${esc(w)}</span>`).join("")}</div><div class="cal-mg">`;
        for (let i = 0; i < 42; i++) {
            const day = addD(start, i), k = ymd(day), r = rec(k), s = studyOf(k), lv = level(k), out = day.getMonth() !== d.getMonth();
            const nt = tdLeft(r);
            const pl = bkLive(r).reduce((n, b) => n + Math.max(0, b.e - b.s), 0);
            const bits = [pl ? (pl >= 60 ? Math.round(pl / 6) / 10 + "h" : pl + "m") + " plan" : "", nt ? plural(nt, "to-do") : "", s.c ? s.c + " cards" : "", s.q ? s.q + " Q" : "", s.p ? s.p + " code" : ""].filter(Boolean).join(" · ");
            const first = (r.tx || "").split("\n").find((x) => x.trim()) || "";
            // the day's study blocks, a coloured dot and the title each, as a calendar app lists events in a month
            const bl = bkLive(r), evs = bl.length ? `<span class="cal-md__evs">${bl.slice(0, 3).map((b) => `<span class="cal-md__ev" style="--tg:${bkColor(b)}"><i></i>${esc(b.ti || (b.tg ? TAGS[b.tg][0] : "Study block"))}</span>`).join("")}${bl.length > 3 ? `<span class="cal-md__more">+${bl.length - 3} more</span>` : ""}</span>` : "";
            h += `<button type="button" class="${dayClass(day, t, " cal-md" + (out ? " is-out" : ""))}"${tagStyle(r)} data-go="d/${k}" aria-label="${esc(fmt(day, { weekday: "long", day: "numeric", month: "long" }) + (r.tg ? ", " + TAGS[r.tg][0] : "") + (r.lb ? ", " + r.lb : ""))}"><span class="cal-md__top"><span class="cal-n">${day.getDate() === 1 && out ? esc(fmt(day, { month: "short" })) + " " : ""}${day.getDate()}</span>${wxMini(k, true)}${(S.drawn.has(St().path("d", k)) || (S.drawnD && S.drawnD.has(k))) ? `<span class="cal-md__pen" title="Has a drawing">${I.pen}</span>` : ""}</span>${r.tg || r.lb ? `<span class="cal-md__tag">${esc(r.lb || TAGS[r.tg][0])}</span>` : ""}${first ? `<span class="cal-md__tx">${esc(first)}</span>` : ""}${evs}${bits ? `<span class="cal-md__st">${esc(bits)}</span>` : ""}${lv ? `<i class="cal-lv" data-l="${lv}"></i>` : ""}</button>`;
        }
        h += "</div></div>";
        // beside each row, on the sheet's left edge: the week's number, which opens its review
        h += `<div class="cal-wks">${[0, 1, 2, 3, 4, 5].map((i) => { const a = addD(start, i * 7); return `<button type="button" class="cal-wk" data-go="r/${ymd(a)}" style="--i:${i}" aria-label="${esc("Week " + isoWeek(a) + ": review the week of " + fmt(a, { day: "numeric", month: "long" }))}" title="${esc("Week " + isoWeek(a) + " of " + a.getFullYear() + ": tap to review it")}">${isoWeek(a)}</button>`; }).join("")}<span class="cal-wkh" aria-hidden="true" title="Week of the year">Wk</span></div>`;
        return fxWrap(h + "</div>" + pnoteHtml() + legendHtml());
    }
    // The week's number as calendars print it (ISO 8601: weeks start on Monday, week 1 holds the year's first Thursday)
    function isoWeek(d) {
        const th = addD(monday(d), 3), y1 = new Date(th.getFullYear(), 0, 1);
        return 1 + Math.floor(daysBetween(y1, th) / 7);
    }
    // ── Week: the hours down the side and a column for each day, as Fantastical draws it ──
    // The day's name and number on top (tap: the day page), a row for the day's colour, label and to-dos, then the study
    // blocks and practice sessions at their real times, with a red line at the time now. Tap an empty hour for a new block,
    // tap a block to change it (bkOpen). Every size is in cqw of the sheet (the hour is 7cqw), so a drawing on the week
    // stays on the same hour on the phone, the tablet and a computer.
    function weekHtml() {
        const a = monday(S.d), t = today(), tk = ymd(t), now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
        const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addD(a, i));
        let head = `<button type="button" class="cal-wg__wk" data-go="r/${ymd(a)}" title="Review this week" aria-label="${esc("Week " + isoWeek(a) + ": review this week")}"><small>Week</small>${isoWeek(a)}</button>`;
        let top = `<span class="cal-wg__ad" aria-hidden="true">all-day</span>`;
        let cols = "";
        days.forEach((day) => {
            const k = ymd(day), r = rec(k), l = bkLive(r), pl = pracList(k), cs = bkCols(l.concat(pl).sort((p, q) => p.s - q.s || p.e - q.e)), left = tdLeft(r);
            head += `<button type="button" class="${dayClass(day, t, " cal-wg__d")}"${tagStyle(r)} data-go="d/${k}" aria-label="${esc(fmt(day, { weekday: "long", day: "numeric", month: "long" }))}"><span class="cal-wg__w">${esc(WD_SHORT[(day.getDay() + 6) % 7])}</span><span class="cal-n">${day.getDate()}</span>${wxMini(k)}</button>`;
            top += `<div class="cal-wg__top">${r.tg || r.lb ? `<button type="button" class="cal-ev cal-ev--pill" data-go="d/${k}"${tagStyle(r)}>${esc(r.lb || TAGS[r.tg][0])}</button>` : ""}${left ? `<button type="button" class="cal-ev cal-ev--td" data-go="d/${k}" title="${esc(plural(left, "to-do") + " left")}">${I.todo}${left}</button>` : ""}</div>`;
            cols += `<div class="cal-wg__col${k === tk ? " is-today" : ""}${day < t ? " is-past" : ""}" data-wcol="${k}">${l.map((b) => wbHtml(k, b, cs.get(b.id))).join("")}${pl.map((x) => wpHtml(k, x, cs.get(x.id))).join("")}${k === tk ? `<i class="cal-wg__now" style="--s:${nowM}" aria-hidden="true"></i>` : ""}${wxSunLines(k)}</div>`;
        });
        let hrs = "";
        for (let i = 1; i < 24; i++) hrs += `<span style="--s:${i * 60}">${esc(new Date(2000, 0, 1, i).toLocaleTimeString([], { hour: "numeric" }))}</span>`;
        const h = `<div class="cal-frame"><div class="cal-sheet cal-wg"><div class="cal-wg__stick"><div class="cal-wg__head">${head}</div><div class="cal-wg__alld">${top}</div></div><div class="cal-wg__body"><div class="cal-wg__hrs" aria-hidden="true">${hrs}</div>${cols}</div></div></div>`;
        return fxWrap(h + pnoteHtml() + legendHtml());
    }
    const TZ_DEF = "cal-tz-default"; // a time zone name, not private
    const zoneCity = (z) => String(z || "").split("/").pop().replace(/_/g, " ");
    const bkColor = (b) => (b.tg ? TAGS[b.tg][1] : "var(--accent)");
    function wbHtml(k, b, col) {
        const c = col || { c: 0, n: 1 }, name = b.ti || (b.tg ? TAGS[b.tg][0] : "Study block");
        return `<div class="cal-wg__b${b.e - b.s < 45 ? " is-tiny" : ""}" role="button" tabindex="0" data-wbk="${esc(b.id)}" data-k="${k}" style="--s:${b.s};--e:${b.e};--c:${c.c};--n:${c.n};--tg:${bkColor(b)}" aria-label="${esc(name + ", " + tlSpan(b) + (b.tz ? " " + zoneCity(b.tz) + " time" : "") + (b.al != null ? ", alarm on" : ""))}"><b>${b.al != null ? I.bell : ""}${esc(name)}</b><small>${esc(tlTime(b.s) + (b.tz ? " " + zoneCity(b.tz) : ""))}</small></div>`;
    }
    function wpHtml(k, x, col) {
        const c = col || { c: 0, n: 1 }, name = x.ti || PRAC_NAME[x.k];
        return `<div class="cal-wg__b cal-wg__p${x.e - x.s < 45 ? " is-tiny" : ""}" role="button" tabindex="0" data-wpr="${esc(x.id)}" data-k="${k}" style="--s:${x.s};--e:${x.e};--c:${c.c};--n:${c.n}" aria-label="${esc("Practised: " + name + ", " + tlSpan(x))}"><b>${esc(name)}</b></div>`;
    }
    // The week opens at the time now (or 07:00 on another week), as a calendar app does, not at midnight
    function wkScroll() {
        const g = S && S.body.querySelector(".cal-wg__body");
        if (!g || S.vt) return;
        const a = monday(S.d), isNow = same(a, monday(today())), hh = g.offsetHeight / 24;
        const first = [0, 1, 2, 3, 4, 5, 6].map((i) => bkLive(rec(ymd(addD(a, i))))).flat().sort((p, q) => p.s - q.s)[0];
        const h0 = isNow ? Math.max(0, new Date().getHours() - 1) : first ? Math.max(0, Math.floor(first.s / 60) - 1) : 7;
        const head = S.body.querySelector(".cal-wg__head"), bar = S.sec.querySelector(".cal-bar");
        const y = g.getBoundingClientRect().top + window.scrollY + h0 * hh - 61 - (bar ? bar.offsetHeight : 0) - (head ? head.offsetHeight : 0) - 8;
        window.scrollTo({ top: Math.max(0, y), behavior: "instant" }); // the page scrolls smoothly; this jump should not
    }
    // Tap on an empty hour of the week: a new block there (an hour long, from the half hour tapped), named in its dialog.
    // Nothing is kept until Save, so a stray tap leaves nothing behind.
    function wgTap(col, e) {
        const r = col.getBoundingClientRect(), m = Math.floor(((e.clientY - r.top) / r.height) * 1440 / 30) * 30;
        const s = Math.max(0, Math.min(1380, m));
        bkNew(col.dataset.wcol, s, Math.min(1440, s + 60));
    }
    function bkNew(k, s, e) {
        const b = { id: bkNewId(), s, e };
        bkOpen(k, b.id, true, b);
    }
    // ── The agenda: Today, Tomorrow and the days after, one list, as Fantastical shows beside its calendar ──
    // Each day's colour and label, study blocks with their times (tap: change it), to-dos (tick them here) and the exam
    // countdown. Beside the month and week from 1000 px wide; under the sheet on a phone.
    function fxAgendaHtml() {
        const t = today(), v = S.v, a = v === "w" ? monday(S.d) : new Date(S.d.getFullYear(), S.d.getMonth(), 1);
        const end = v === "w" ? addD(a, 7) : new Date(a.getFullYear(), a.getMonth() + 1, 1);
        const start = t >= a && t < end ? t : a;
        let h = "", n = 0;
        for (let i = 0; i < 14 && n < 7; i++) {
            const day = addD(start, i), k = ymd(day), r = rec(k), l = bkLive(r), td = tdLive(r);
            const items = [];
            if (r.tg || r.lb) items.push(`<button type="button" class="cal-fa__pill" data-go="d/${k}"${tagStyle(r)}>${esc(r.lb || TAGS[r.tg][0])}</button>`);
            l.forEach((b) => items.push(`<div class="cal-fa__it" role="button" tabindex="0" data-wbk="${esc(b.id)}" data-k="${k}" style="--tg:${bkColor(b)}"><i aria-hidden="true"></i><span><small>${esc(tlSpan(b).replace(" to ", " – ") + (b.tz ? ", " + zoneCity(b.tz) + " time" : ""))}${b.al != null ? " " + I.bell : ""}</small><b>${esc(b.ti || (b.tg ? TAGS[b.tg][0] : "Study block"))}</b></span></div>`));
            td.forEach((x) => items.push(`<label class="cal-fa__td${x.d ? " is-done" : ""}"><input type="checkbox" data-agtd="${esc(x.id)}" data-k="${k}"${x.d ? " checked" : ""}><span>${esc(x.x)}</span></label>`));
            const rel = same(day, t) ? "Today" : same(day, addD(t, 1)) ? "Tomorrow" : same(day, addD(t, -1)) ? "Yesterday" : fmt(day, { weekday: "long" });
            if (!items.length && i > 1) continue;
            n++;
            h += `<section class="cal-fa__day${same(day, t) ? " is-today" : ""}"><button type="button" class="cal-fa__h" data-go="d/${k}"><b>${esc(rel.toUpperCase())}</b> ${esc(fmt(day, { day: "numeric", month: "short" }))}${wxMini(k)}${wxWarn(k).length ? `<span class="cal-wx__warnic" title="${esc(wxWarn(k).map((w) => w[2]).join(". "))}">⚠️</span>` : ""}</button>${items.length ? items.join("") : `<p class="cal-fa__none">${n === 1 ? "Nothing planned. Tap + for a study block." : "Nothing planned."}</p>`}</section>`;
        }
        return `<div class="cal-fagenda" aria-label="Agenda">${h}</div>`;
    }
    // The month and week sit beside a small month and the agenda on a wide screen; on a phone the agenda comes under them
    const fxWrap = (main) => `<div class="cal-fx"><aside class="cal-fx__side"><div class="cal-blk cal-mini"></div>${fxAgendaHtml()}</aside><div class="cal-fx__main">${main}</div></div>`;
    // Ticking a to-do in the agenda (on any day, not only the one open)
    function agTd(inp) {
        const k = inp.dataset.k, id = inp.dataset.agtd, on = inp.checked;
        inp.closest(".cal-fa__td").classList.toggle("is-done", on);
        updDay(k, (r) => { r.td = (r.td || []).map((x) => Object.assign({}, x)); const x = r.td.find((e) => e.id === id); if (x) { x.t = Date.now(); if (on) x.d = Date.now(); else delete x.d; } });
    }
    // ── The review of a week (#cal=r/<Monday>): totals first, a bar for each day, what you studied, a few lines looking back ──
    function reviewHtml() {
        const a = monday(S.d), t = today(), days = [0, 1, 2, 3, 4, 5, 6].map((i) => addD(a, i));
        const tot = { m: 0, c: 0, ok: 0, q: 0, p: 0, dn: 0, all: 0, pl: 0, pm: 0, pq: 0, pc: 0, ps: 0 }, per = [];
        days.forEach((day) => {
            const k = ymd(day), s = studyOf(k), r = rec(k), td = tdLive(r);
            const pr = pracList(k), pmin = pracMin(pr);
            tot.pm += pmin; pr.forEach((x) => { if (x.k === "q") tot.pq++; else if (x.k === "c") tot.pc++; else tot.ps++; });
            s.m = Math.max(s.m, pmin); // practice is study time too (the study clock usually counted it already)
            tot.m += s.m; tot.c += s.c; tot.ok += s.ok; tot.q += s.q; tot.p += s.p; tot.all += td.length; tot.dn += td.filter((x) => x.d).length; tot.pl += bkTotal(bkLive(r));
            per.push({ day, k, s, lv: level(k), fut: day > t });
        });
        const st = reviewStudied(days);
        const fut = a > t, none = !fut && !tot.m && !tot.c && !tot.q && !tot.p && !tot.all && !tot.pm && !st.length && !per.some((x) => x.lv);
        const pw = [tot.pq && plural(tot.pq, "question"), tot.pc && plural(tot.pc, "problem"), tot.ps && plural(tot.ps, "lab session")].filter(Boolean).join(", ");
        const tiles = [
            ["Study time", tot.m ? hm(tot.m) : "0 min", tot.pl ? hm(tot.pl) + " planned" : ""],
            ["Flashcards", String(tot.c), tot.c ? Math.round((tot.ok / Math.max(1, tot.c)) * 100) + "% right" : ""],
            ["Problems", String(tot.p), tot.q ? plural(tot.q, "question") : ""],
            ["To-dos done", tot.all ? tot.dn + " of " + tot.all : "0", ""],
        ];
        if (tot.pm) tiles.splice(2, 0, ["Practice", hm(tot.pm), pw]);
        const maxM = Math.max(...per.map((x) => x.s.m)), byTime = maxM > 0;
        const bars = per.map((x) => {
            const v = byTime ? x.s.m / maxM : x.lv / 4, lab = x.fut ? "" : x.s.m ? hm(x.s.m) : x.lv ? plural(x.s.c + x.s.q + x.s.p, "thing") : "0";
            const al = fmt(x.day, { weekday: "long", day: "numeric", month: "long" }) + (x.fut ? ", still to come" : ", " + (x.s.m ? hm(x.s.m) + " of study" : "no study time") + (x.s.c ? ", " + plural(x.s.c, "card") : "") + (x.s.p ? ", " + plural(x.s.p, "problem") : ""));
            return `<li><button type="button" class="cal-rv__b${x.k === ymd(t) ? " is-today" : ""}${x.fut ? " is-fut" : ""}" data-go="d/${x.k}" style="--h:${Math.round(v * 100)}%" aria-label="${esc(al)}"><span class="cal-rv__col" aria-hidden="true"><i></i></span><b>${esc(fmt(x.day, { weekday: "short" }))}</b><small>${esc(lab)}</small></button></li>`;
        }).join("");
        let h = `<div class="cal-frame cal-review"><div class="cal-rv">`;
        h += `<div class="cal-tiles cal-rv__tiles">${tiles.map(([n, v, x]) => `<div class="cal-tile"><b>${esc(v)}</b><span>${esc(n)}</span>${x ? `<small>${esc(x)}</small>` : ""}</div>`).join("")}</div>`;
        h += `<div class="cal-rv__sec"><span class="cal-h">${byTime ? "Study time each day" : "Study each day"}</span><ul class="cal-rv__bars">${bars}</ul></div>`;
        if (fut) h += `<p class="cal-rv__calm">This week hasn't started yet. It fills in by itself as you study.</p>`;
        else if (none) h += `<p class="cal-rv__calm">Nothing was logged this week. A quiet week is fine too. This page fills in by itself as you study.</p>`;
        if (st.length) h += reviewStudiedHtml(st, days);
        h += `</div></div>`;
        const pk = perKey(), r = perRec(pk);
        h += `<div class="cal-blk cal-note cal-pnote cal-rv__note"><label class="cal-h" for="cal-tx">Looking back on this week</label><div class="cal-txw"><div class="cal-txb" aria-hidden="true"></div><textarea id="cal-tx" class="cal-tx cal-ptx" data-pk="${esc(pk)}" rows="4" placeholder="What went well, what got in the way, and what to change next week." spellcheck="true"${S.perBad ? " readonly" : ""}>${esc(r.tx || "")}</textarea></div>${hxBarHtml(false)}<div class="cal-note__row"><span class="cal-saved" role="status">${S.perBad ? "Saved under another password: read only" : ""}</span></div></div>`;
        return h;
    }
    // Every page studied in the week, with the days it was studied on (one line each, however many days)
    function reviewStudied(days) {
        const by = new Map();
        days.forEach((day, di) => {
            const k = ymd(day), wd = fmt(day, { weekday: "short" });
            pracList(k).forEach((e) => {
                const key = String(e.p).replace(/[?]/g, "");
                const x = by.get(key) || { p: e.p, ti: e.ti || PRAC_NAME[e.k], days: [], di: [], ks: {}, t: 0 };
                if (!x.days.includes(wd)) { x.days.push(wd); x.di.push(di); }
                x.ks.pm = (x.ks.pm || 0) + Math.max(1, Math.round(e.a / 60));
                x.t = Math.max(x.t, e.t || 0);
                by.set(key, x);
            });
            studiedOf(studyOf(k), actList(k)).forEach((e) => {
                const key = String(e.p).replace(/[?#].*$/, "");
                const x = by.get(key) || { p: e.p, ti: e.ti, days: [], di: [], ks: {}, t: 0 };
                if (!x.days.includes(wd)) { x.days.push(wd); x.di.push(di); }
                Object.keys(e.ks).forEach((kk) => { x.ks[kk] = kk === "cards" || kk === "qb" ? (x.ks[kk] || 0) + e.ks[kk] : 1; });
                x.t = Math.max(x.t, e.t || 0);
                by.set(key, x);
            });
        });
        return [...by.values()].map((x) => {
            const w = [];
            const wk = [];
            if (x.ks.pm) { w.push(hm(x.ks.pm) + " practised"); wk.push("pm"); }
            if (x.ks.cards) { w.push(plural(x.ks.cards, "card")); wk.push("cards"); }
            if (x.ks.qb) { w.push(plural(x.ks.qb, "question")); wk.push("qb"); }
            if (x.ks.prob) { w.push("problem"); wk.push("prob"); }
            if (x.ks.read) { w.push("read"); wk.push("read"); }
            else if (x.ks.open) { w.push("opened"); wk.push("open"); }
            x.what = w;
            x.wk = wk;
            return x;
        }).sort((p, q) => q.days.length - p.days.length || q.t - p.t);
    }
    // What you studied, set out by where it lives: one card per book, notebook or part of the library, with its chapters
    // or pages under it, the days of the week it was studied on and what was done there
    const RV_PLACE = { questions: "Question bank", speaking: "Speaking Lab", calendar: "Calendar", cheatsheet: "Cheat sheet", scratch: "Scratch pages", rough: "Rough paper" };
    const cap1 = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
    function reviewGroups(st) {
        const by = new Map();
        st.forEach((x) => {
            const rest = String(x.p).replace(/^\/locked\/?/, ""), seg = rest.split(/[\/#?]/)[0] || "";
            const home = "/locked/" + (seg ? seg + "/" : "");
            const g = by.get(seg) || { seg, home, ti: "", items: [], self: null, di: new Set(), ks: {}, t: 0, n: 0 };
            const isHome = !rest.slice(seg.length).replace(/^\//, "");
            if (isHome) g.self = x; else g.items.push(x);
            x.di.forEach((d) => g.di.add(d));
            x.wk.forEach((k) => { g.ks[k] = (g.ks[k] || 0) + 1; });
            g.t = Math.max(g.t, x.t || 0);
            by.set(seg, g);
        });
        return [...by.values()].map((g) => {
            const lib = St().title ? St().title(g.home) : "";
            const fromItem = (g.items.find((x) => / › /.test(x.ti)) || {}).ti;
            g.ti = RV_PLACE[g.seg] || lib || (g.self && g.self.ti && !/ › /.test(g.self.ti) ? g.self.ti : "") || (fromItem ? fromItem.split(" › ")[0] : "") || cap1(nameOf(g.home)) || "Library";
            // a chapter's own name, without its book's name in front
            g.items.forEach((x) => { const parts = String(x.ti).split(" › "); x.sub = cap1(parts.length > 1 && parts[0].trim().toLowerCase() === g.ti.trim().toLowerCase() ? parts.slice(1).join(" › ") : x.ti); });
            g.items.sort((a, b) => b.di.length - a.di.length || b.t - a.t);
            return g;
        }).sort((a, b) => b.di.size - a.di.size || (b.items.length + (b.self ? 1 : 0)) - (a.items.length + (a.self ? 1 : 0)) || b.t - a.t);
    }
    const RV_K = { pm: "practice", cards: "cards", qb: "questions", prob: "problem", read: "read", open: "opened" };
    function reviewStudiedHtml(st, days) {
        const wds = days.map((d) => fmt(d, { weekday: "narrow" })), wdl = days.map((d) => fmt(d, { weekday: "long" }));
        const strip = (set) => `<span class="cal-rvg__wk" role="img" aria-label="${esc("Studied on " + [...set].sort().map((i) => wdl[i]).join(", "))}">${wds.map((n, i) => `<i class="${set.has(i) ? "is-on" : ""}">${esc(n)}</i>`).join("")}</span>`;
        const badges = (x) => x.wk.map((k, i) => `<em class="cal-rvg__k cal-rvg__k--${k}">${esc(x.what[i])}</em>`).join("");
        const row = (x, name) => `<li class="cal-rvg__it"><a href="${esc(x.p)}">${esc(name)}</a><span class="cal-rvg__meta"><span class="cal-rvg__days">${x.di.slice().sort().map((i) => `<i title="${esc(wdl[i])}">${esc(fmt(days[i], { weekday: "short" }))}</i>`).join("")}</span>${badges(x)}</span></li>`;
        const gs = reviewGroups(st);
        const pages = st.length;
        let h = `<div class="cal-rv__sec cal-rvg"><div class="cal-rvg__hd"><span class="cal-h">What you studied</span><span class="cal-muted cal-small">${esc(plural(gs.length, "place") + " · " + plural(pages, "page"))}</span></div><ul class="cal-rv__st">`;
        gs.slice(0, 40).forEach((g, gi) => {
            const n = g.items.length + (g.self ? 1 : 0);
            const sum = Object.keys(RV_K).filter((k) => g.ks[k]).map((k) => `<em class="cal-rvg__k cal-rvg__k--${k}">${esc(RV_K[k])}</em>`).join("");
            const hue = [...g.seg].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 17);
            const mark = `<span class="cal-rvg__ic" style="--hu:${hue}" aria-hidden="true">${esc(g.ti.trim().charAt(0).toUpperCase() || "·")}</span>`;
            if (!g.items.length) {
                // one page only (a notebook, a deck, the lab): one row with its link
                const x = g.self;
                h += `<li class="cal-rvg__g is-one">${mark}<div class="cal-rvg__body"><div class="cal-rvg__top"><a class="cal-rvg__t" href="${esc(x.p)}">${esc(g.ti)}</a>${strip(g.di)}</div><span class="cal-rvg__meta">${badges(x)}</span></div></li>`;
                return;
            }
            const items = g.items.slice(0, 8), more = g.items.slice(8);
            h += `<li class="cal-rvg__g"><details${gi < 6 ? " open" : ""}><summary>${mark}<span class="cal-rvg__top"><span class="cal-rvg__t">${esc(g.ti)}<small>${esc(plural(n, g.seg === "questions" ? "question" : "page"))}</small></span>${strip(g.di)}</span><span class="cal-rvg__sum">${sum}</span></summary><ul class="cal-rvg__l">`;
            if (g.self) h += row(g.self, g.seg === "questions" || g.seg === "speaking" ? "Overview" : "Book home");
            h += items.map((x) => row(x, x.sub)).join("");
            if (more.length) h += `<li class="cal-rvg__more"><details><summary>${esc(plural(more.length, "more page"))}</summary><ul class="cal-rvg__l">${more.map((x) => row(x, x.sub)).join("")}</ul></details></li>`;
            h += `</ul></details></li>`;
        });
        h += `</ul>${gs.length > 40 ? `<p class="cal-muted cal-small">And ${esc(plural(gs.length - 40, "more place"))}.</p>` : ""}</div>`;
        return h;
    }
    const legendHtml = () => `<p class="cal-legend">${Object.keys(TAGS).map((k) => `<span><i style="--tg:${TAGS[k][1]}"></i>${TAGS[k][0]}</span>`).join("")}<span><i class="cal-legend__lv"></i>Study done</span></p>`;

    // The colour row of a typed note: shown while words in it are selected
    const hxBarHtml = (todo) => `<div class="cal-hxbar" role="toolbar" aria-label="Highlight the selected words" hidden><span class="cal-hxbar__t">Highlight</span>${HX.map((n, i) => `<button type="button" class="cal-hxsw" data-hx="${i + 1}" aria-label="${n}" title="${n}"></button>`).join("")}<button type="button" class="cal-hxno" data-hx="0" title="Take the highlight off the selected words">Clear</button>${todo ? `<button type="button" class="cal-hxtd" data-a="note-todo" title="Add the selected words to this day's to-do list">${I.todo}To-do</button>` : ""}</div>`;
    // Notes of the year, month or week on screen, under its sheet (cal:periods). Each period has its own: what is typed
    // for 2026 is not on 2027, and December's is not on January.
    function pnoteHtml() {
        const pk = perKey(), r = perRec(pk), v = S.v, d = S.d;
        const what = v === "y" ? String(d.getFullYear()) : v === "m" ? MONTH[d.getMonth()] + " " + d.getFullYear() : "the week of " + fmt(monday(d), { day: "numeric", month: "short" });
        return `<div class="cal-blk cal-note cal-pnote"><label class="cal-h" for="cal-tx">Notes for ${esc(what)}</label><div class="cal-txw"><div class="cal-txb" aria-hidden="true"></div><textarea id="cal-tx" class="cal-tx cal-ptx" data-pk="${esc(pk)}" rows="3" placeholder="Goals, plans or anything for ${esc(what)}. Type, or write with the S Pen in this box. You can also draw on the ${v === "y" ? "year" : v === "m" ? "month" : "week"} above with the Pen." spellcheck="true"${S.perBad ? " readonly" : ""}>${esc(r.tx || "")}</textarea></div>${hxBarHtml(false)}<div class="cal-note__row"><button type="button" class="cal-btn2" data-a="read">${I.text}Turn my writing into text</button><button type="button" class="cal-btn2 cal-pfull" data-a="pfull" aria-pressed="false">${TL_EXPAND}<span>Full screen</span></button><span class="cal-saved" role="status">${S.perBad ? "Saved under another password: read only" : ""}</span></div></div>`;
    }
    // The notes of the week, month or year full screen (Esc or the button closes it): the same box, so typing, the S Pen's
    // writing, highlights and saving work as they do in the page
    function pnFull(on) {
        const n = S && S.body.querySelector(".cal-pnote");
        if (!n) return;
        n.classList.toggle("is-full", !!on);
        const b = n.querySelector('[data-a="pfull"]');
        if (b) { b.setAttribute("aria-pressed", String(!!on)); b.innerHTML = (on ? TL_SHRINK : TL_EXPAND) + `<span>${on ? "Close full screen" : "Full screen"}</span>`; }
        const ta = n.querySelector(".cal-tx");
        if (ta && on) ta.focus({ preventScroll: true });
        else if (b) b.focus({ preventScroll: true });
    }
    function dayHtml() {
        const d = S.d, k = ymd(d), r = rec(k), bg = r.bg || "lines", hg = r.hg || 2;
        return `<div class="cal-day">
<div class="cal-side">
<div class="cal-dh cal-dh--main"><span class="cal-dh__big">${d.getDate()}</span><span class="cal-dh__t"><b>${esc(fmt(d, { weekday: "long" }))}</b><span>${esc(fmt(d, { month: "long", year: "numeric" }))}</span><span class="cal-dh__when"></span></span></div>
<div class="cal-blk cal-wx" aria-label="Weather" hidden></div>
<div class="cal-blk cal-mini"></div>
<div class="cal-blk"><div class="cal-tags" role="radiogroup" aria-label="Colour for this day"><button type="button" role="radio" class="cal-tg" data-tag="" aria-checked="${!r.tg}">None</button>${Object.keys(TAGS).map((t) => `<button type="button" role="radio" class="cal-tg" data-tag="${t}" style="--tg:${TAGS[t][1]}" aria-checked="${r.tg === t}">${TAGS[t][0]}</button>`).join("")}</div>
<input class="cal-lb" data-k="${k}" type="text" maxlength="80" placeholder="${r.tg === "exam" ? "Which exam? (for the countdown)" : "Label (optional)"}" aria-label="Label for this day" value="${esc(r.lb || "")}"${r.tg || r.lb ? "" : " hidden"}></div>
<div class="cal-blk cal-tl"></div>
<div class="cal-blk cal-todo"></div>
<div class="cal-blk cal-note"><label class="cal-h" for="cal-tx">Notes</label><div class="cal-txw"><div class="cal-txb" aria-hidden="true"></div><textarea id="cal-tx" class="cal-tx" data-k="${k}" rows="5" placeholder="Type, speak with Voice note, or write with the S Pen in this box. Select words to highlight them." spellcheck="true">${esc(r.tx || "")}</textarea></div>${hxBarHtml(true)}<div class="cal-note__row"><button type="button" class="cal-btn2 cal-vc__rec" data-vc="rec" aria-pressed="${VC && VC.k === k ? "true" : "false"}">${I.mic}<span>Voice note</span></button><button type="button" class="cal-btn2" data-a="read">${I.text}Turn my writing into text</button><span class="cal-saved" role="status"></span></div><div class="cal-vc" data-k="${k}"></div></div>
<div class="cal-blk cal-log"></div>
<div class="cal-blk cal-paperset"><span class="cal-h">Paper</span><div class="cal-segs">${BGS.map(([b, n]) => `<button type="button" data-bg="${b}" aria-pressed="${bg === b}">${n}</button>`).join("")}</div><div class="cal-segs"><button type="button" data-a="taller">Add space</button><button type="button" data-a="shorter"${hg > 1 ? "" : " disabled"}>Less space</button></div></div>
</div>
<div class="cal-frame cal-frame--paper"><div class="cal-pages"></div><div class="cal-sheet cal-paper" data-bg="${bg}" style="--hg:${hg}"></div></div>
</div>`;
    }
    // The parts of the day page that change while you type or as you study
    function refreshSide() {
        if (!S || S.v !== "d" || S.fv) return;
        const k = ymd(S.d), t = today(), n = daysBetween(t, S.d), w = S.sec.querySelector(".cal-dh__when");
        if (w) {
            const ex = nextExam(), exD = ex && ex.k > k ? daysBetween(S.d, parseDay(ex.k)) : -1;
            w.textContent = (n === 0 ? "Today" : n === -1 ? "Yesterday" : n === 1 ? "Tomorrow" : n < 0 ? -n + " days ago" : "In " + n + " days") + (exD > 0 && n >= 0 ? " · " + exD + " day" + (exD === 1 ? "" : "s") + " before " + (ex.lb || "the exam") : "");
            w.classList.toggle("is-past", n < 0);
        }
        const log = S.sec.querySelector(".cal-log");
        if (log) log.innerHTML = logHtml(k);
        miniDraw();
        tlDraw();
        todoDraw();
    }
    function logHtml(k) {
        const s = studyOf(k), acts = actList(k), future = parseDay(k) > today();
        const tiles = [["Flashcards", s.c ? s.c + (s.c ? ` <small>${Math.round((s.ok / Math.max(1, s.c)) * 100)}% right</small>` : "") : "0"], ["Questions", String(s.q)], ["Problems", String(s.p)], ["Study time", s.m ? hm(s.m) : "0 min"], ["Reading", s.r ? hm(s.r) : "0 min"]];
        let h = `<span class="cal-h">What you did</span>`;
        if (future) return h + '<p class="cal-muted">This day hasn\'t come yet. It fills in by itself as you study.</p>';
        h += `<div class="cal-tiles">${tiles.map(([a, b]) => `<div class="cal-tile"><b>${b}</b><span>${a}</span></div>`).join("")}</div>`;
        // What you studied: every notebook, chapter, deck and problem of the day, each a link back to it
        const st = studiedOf(s, acts);
        if (st.length) h += `<details class="cal-act cal-act--st" open><summary>What you studied <span class="cal-act__n">${st.length}</span></summary><ul>${st.slice(0, 80).map((x) => `<li><a href="${esc(x.p)}">${esc(x.ti)}</a><small>${esc(x.what.join(", "))}</small>${x.t ? `<small class="cal-act__at">${esc(new Date(x.t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))}</small>` : ""}</li>`).join("")}</ul></details>`;
        const groups = Object.keys(ACT).filter((kind) => kind !== "open").map((kind) => [kind, acts.filter((x) => x.k === kind).sort((a, b) => b.t - a.t)]).filter((g) => g[1].length);
        if (groups.length) h += groups.map(([kind, l]) => `<details class="cal-act"><summary>${ACT[kind]} <span class="cal-act__n">${l.length}</span></summary><ul>${l.slice(0, 60).map((x) => `<li><a href="${esc(x.p)}">${esc(x.ti || nameOf(x.p))}</a>${x.n > 1 ? ` <small>×${x.n}</small>` : ""}<small class="cal-act__at">${esc(new Date(x.t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))}</small></li>`).join("")}</ul></details>`).join("");
        if (!st.length && !groups.length && !(s.c + s.q + s.p + s.m + s.r)) h += '<p class="cal-muted">Nothing recorded on this day.</p>';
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
        if (S) {
        const fmb = e.target.closest("[data-fmb]");
        if (fmb && S.sec.contains(fmb)) { e.preventDefault(); fmSet(fmb.dataset.fmb); return; }
        const wxb = e.target.closest("[data-wx]");
        if (wxb && S.sec.contains(wxb)) { e.preventDefault(); const w = wxb.dataset.wx; if (w === "set") wxDlg(); else if (w === "more") { lsSet("cal-wx-more", wxMore() ? "" : "1"); wxPaint(); const m = S.body.querySelector(".cal-wx__more"); if (m) m.focus(); } else if (w === "refresh") { wxb.classList.add("is-busy"); wxLoad(true).then(() => { wxb.classList.remove("is-busy"); wxAfter(); }); } return; }
        const vcb = e.target.closest("[data-vc]");
        if (vcb && S.sec.contains(vcb)) { e.preventDefault(); vcClick(vcb); return; }
        }
        if (S && e.target.matches && e.target.matches("[data-td-a='done']")) { tdAct(e.target.closest("[data-td]"), "done"); return; }
        if (S && e.target.matches && e.target.matches("[data-agtd]")) { agTd(e.target); return; }
        // the week's grid and the agenda: a block opens its dialog, an empty hour starts a new block there
        const wb = S && !penOn() && e.target.closest && e.target.closest("[data-wbk], [data-wpr], [data-wcol]");
        if (wb && S.sec.contains(wb) && !e.target.closest("button, a, label")) {
            if (wb.dataset.wbk) bkOpen(wb.dataset.k, wb.dataset.wbk);
            else if (wb.dataset.wpr) prOpen(wb.dataset.k, wb.dataset.wpr);
            else wgTap(wb, e);
            return;
        }
        const b = e.target.closest("button, a");
        if (!b || !S || !S.sec.contains(b)) return;
        if (b.dataset.fv) { fvAct(b.dataset.fv, b); return; }
        if (b.dataset.ag && b.closest(".cal-ul")) { const k = b.dataset.ag, id = b.dataset.agb; go2(k); if (id) bkFocusSoon(k, id); return; }
        if (b.dataset.tdA) { tdAct(b.closest("[data-td]"), b.dataset.tdA); return; }
        if (b.dataset.pg !== undefined) { pgSelect(b.dataset.pg); return; }
        if (b.dataset.tdTo !== undefined) { const li = b.closest("[data-td]"); if (!b.dataset.tdTo) { const p = b.closest(".cal-tdmv"); if (p) p.remove(); } else if (li) tdMoveTo(li.dataset.td, b.dataset.tdTo); return; }
        if (b.dataset.go) { e.preventDefault(); const [v, k] = b.dataset.go.split("/"); if (v === "n" || v === "f") { goF(v === "n" ? { k: "n", id: k } : { k: "f", id: k || "" }, "push", b); return; } const w = fromHash("#cal=" + v + "/" + k); if (w) { go(w.v, w.d, "push", b); if (b.dataset.wbk) bkFocusSoon(k, b.dataset.wbk); } return; }
        if (b.dataset.v) { S.toTop = true; go(b.dataset.v, S.d, "push"); return; } // Day, Week, Month, Year: each opens at its top
        if (b.dataset.tag !== undefined) { setTag(b.dataset.tag); return; }
        if (b.dataset.hx !== undefined) { hxApply(+b.dataset.hx); return; }
        if (b.dataset.bg) { setPaper((r) => { r.bg = b.dataset.bg; }); const p = S.sec.querySelector(".cal-paper"); if (p) p.dataset.bg = b.dataset.bg; S.sec.querySelectorAll(".cal-paperset [data-bg]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); return; }
        const a = b.dataset.a;
        if (!a) return;
        if (a.startsWith("pg-")) { pgAct(a, b); return; }
        if (a.startsWith("nt-")) { ntAct(a, b); return; }
        if (a !== "menu") menu(false);
        if (a === "close") {
            // Came from a page: go back to it, at the same spot, once the note is saved
            if (S.from && window.__calGoBack) { const s = S; b.classList.add("is-busy"); Promise.resolve(saveNow(s)).then(() => { if (S === s) window.__calGoBack(); }); return; }
            close();
        }
        else if (a === "prev") step(-1);
        else if (a === "next") step(1);
        else if (a === "today") go(S.v, today(), S.fv ? "push" : "replace");
        else if (a === "jump" || a === "pick") { if (!S.fv) jump(); }
        else if (a === "menu") menu(b.getAttribute("aria-expanded") !== "true");
        else if (a === "search") search();
        else if (a === "add") { const k = S.v === "d" ? ymd(S.d) : S.v === "w" && !same(monday(S.d), monday(today())) ? ymd(monday(S.d)) : ymd(today()); const n = new Date(), m = k === ymd(today()) ? Math.min(1380, Math.ceil((n.getHours() * 60 + n.getMinutes()) / 30) * 30) : 9 * 60; bkNew(k, m, Math.min(1440, m + 60)); }
        else if (a === "quick") quickOpen();
        else if (a === "wx") wxDlg();
        else if (a === "agenda") agendaOpen();
        else if (a === "ul") { try { localStorage.setItem("cal-ul", ulOn() ? "0" : "1"); } catch (err) { /* private mode */ } ulDraw(); fit(); if (S.ink) S.ink.layout(); }
        else if (a === "heat") { try { localStorage.setItem("cal-heat", b.dataset.heat === "1" ? "1" : "0"); } catch (err) { /* private mode */ } draw(true); }
        else if (a === "folders") { if (!S.fv || S.fv.k !== "home") goF({ k: "home" }, "push", S.fv ? null : b); }
        else if (a === "review") go(S.v === "r" ? "w" : "r", S.d, "push");
        else if (a === "age") ageDlg();
        else if (a === "note-todo") {
            const ta = S.body.querySelector(".cal-tx"), x = ta ? ta.value.slice(Math.min(ta.selectionStart, ta.selectionEnd), Math.max(ta.selectionStart, ta.selectionEnd)) : "";
            if (!x.trim()) toast("Select some words in your note first.");
            else tdAdd(x).then(() => { toast("Added to the to-do list."); if (ta) ta.setSelectionRange(ta.selectionEnd, ta.selectionEnd); hxBar(); });
        }
        else if (a === "png") picture("png");
        else if (a === "pdf") picture("pdf");
        else if (a === "erase") { if (S.fv && S.fv.k !== "n") toast("Open a page to erase its drawing."); else if (S.ink && S.ink.count()) S.ink.clear(); else toast("Nothing is drawn on this page."); }
        else if (a === "taller" || a === "shorter") {
            const r0 = paperRec(), hg = Math.max(1, Math.min(12, (r0.hg || 2) + (a === "taller" ? 1 : -1)));
            // writing near the bottom stays saved when the page gets shorter; it shows again with more space
            setPaper((r) => { r.hg = hg; });
            const p = S.sec.querySelector(".cal-paper");
            if (p) p.style.setProperty("--hg", hg);
            const less = S.sec.querySelector('[data-a="shorter"]');
            if (less) less.disabled = hg <= 1;
            if (S.ink) S.ink.layout();
        }
        else if (a === "read") readWriting();
        else if (a === "fs") fmSet(S.fm ? "" : fmLast());
        else if (a === "fs-close") fmSet("");
        else if (a === "pfull") { const n = S.body.querySelector(".cal-pnote"); pnFull(!(n && n.classList.contains("is-full"))); }
    }
    function menu(on) {
        if (!S) return;
        const m = S.sec.querySelector(".cal-menu"), b = S.sec.querySelector('[data-a="menu"]');
        m.hidden = !on; b.setAttribute("aria-expanded", String(!!on));
        if (!on) return;
        // Always inside the screen: under the ⋯ button, moved left or made to scroll when there is no room (on a narrow
        // phone the tools used to wrap to the left and the menu ran off the screen's left edge)
        const tools = m.parentElement, r = b.getBoundingClientRect(), tr = tools.getBoundingClientRect(), vw = document.documentElement.clientWidth;
        const tabs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tabs-h")) || 0;
        const w = Math.min(260, vw - 16), x = Math.max(8, Math.min(r.right - w, vw - w - 8));
        m.style.width = w + "px";
        m.style.left = Math.round(x - tr.left) + "px";
        m.style.right = "auto";
        m.style.maxHeight = Math.max(160, window.innerHeight - r.bottom - tabs - 16) + "px";
        const f = m.querySelector("button"); if (f) f.focus({ preventScroll: true });
    }
    function onDocClick(e) {
        if (!S) return;
        if (!e.target.closest(".cal-menu, [data-a='menu']")) menu(false);
        if (!e.target.closest(".cal-pgmenu, [data-a='pg-menu']")) pgMenu(false);
    }
    // The page's menu opens in the browser's top layer (a popover), so it is above the drawing on the paper, the sticky
    // notes and every other layer, and placed beside its ⋯ button by hand: under it, or above it when there is no room
    // below, always inside the screen between the calendar's bar and the tab bar. Without popovers it opens in the page.
    const PM_TOP = typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;
    let pmOff = null;
    function pmPlace() {
        const m = S && S.sec.querySelector(".cal-pgmenu"), b = S && S.sec.querySelector('[data-a="pg-menu"]');
        if (!m || m.hidden || !b || !b.isConnected) return;
        const r = b.getBoundingClientRect(), cs = getComputedStyle(document.documentElement), bar = S.sec.querySelector(".cal-bar");
        const tabs = parseFloat(cs.getPropertyValue("--tabs-h")) || 0, vw = document.documentElement.clientWidth, vh = window.innerHeight;
        const top0 = Math.max(8, bar ? bar.getBoundingClientRect().bottom + 6 : 8), bot0 = vh - tabs - 8;
        // the ⋯ button went under the bar or off the screen: the menu goes with it
        if (r.bottom < top0 - 6 || r.top > bot0) { pgMenu(false, true); return; }
        const w = Math.min(300, vw - 16);
        m.style.setProperty("--pm-w", w + "px");
        m.style.setProperty("--pm-mh", Math.max(160, bot0 - top0) + "px");
        const h = Math.min(m.scrollHeight, bot0 - top0);
        let y = r.bottom + 4;
        if (y + h > bot0) y = r.top - 4 - h >= top0 ? r.top - 4 - h : Math.max(top0, bot0 - h);
        const x = Math.max(8, Math.min(r.right - w, vw - w - 8));
        m.style.setProperty("--pm-x", Math.round(x) + "px");
        m.style.setProperty("--pm-y", Math.round(y) + "px");
    }
    function pgMenu(on, quiet) {
        const m = S && S.sec.querySelector(".cal-pgmenu"), b = S && S.sec.querySelector('[data-a="pg-menu"]');
        if (pmOff && !on) { pmOff(); pmOff = null; }
        if (!m || m.hidden === !on) return false;
        m.hidden = !on; if (b) b.setAttribute("aria-expanded", String(!!on));
        const top = PM_TOP && m.hasAttribute("popover");
        if (top) { try { if (on) m.showPopover(); else if (m.matches(":popover-open")) m.hidePopover(); } catch (e) { /* closed already */ } }
        if (on) {
            if (top) {
                pmPlace();
                let raf = 0;
                const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; pmPlace(); }); };
                window.addEventListener("scroll", soon, { passive: true, capture: true });
                window.addEventListener("resize", soon);
                if (window.visualViewport) window.visualViewport.addEventListener("resize", soon);
                pmOff = () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", soon, { capture: true }); window.removeEventListener("resize", soon); if (window.visualViewport) window.visualViewport.removeEventListener("resize", soon); };
            }
            const f = m.querySelector("button"); if (f) f.focus({ preventScroll: true });
            // low on a phone it would open under the tab bar: brought up into sight (a popover places itself instead)
            if (!top) m.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        } else if (b && m.contains(document.activeElement) && !quiet) b.focus({ preventScroll: true });
        return true;
    }
    function jump() {
        const inp = S.sec.querySelector(".cal-jump");
        inp.value = ymd(S.d);
        inp.onchange = () => { const d = parseDay(inp.value); if (d) go(S.v, d, "replace"); };
        try { if (inp.showPicker) { inp.showPicker(); return; } } catch (e) { /* not from this gesture */ }
        inp.focus(); inp.click();
    }

    // ── To-do list of a day: td [{id, t, x, d (done time), mv (moved to that day), del, o (the day it was first put on),
    // p (the study page it came from), pin (moved to a past day by hand: not carried over)}]. Removing keeps a {id, t, del} record, so sync doesn't bring it back. Unfinished
    // to-dos of past days move to today by themselves; a copy keeps the same root id with the day it moved to, so two
    // devices that move the same to-do make the same copy.
    const tdLive = (r) => (r.td || []).filter((x) => !x.del && !x.mv);
    const tdLeft = (r) => tdLive(r).filter((x) => !x.d).length;
    const tdNewId = () => "td-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const tdRoot = (id) => String(id || "").replace(/-c\d{8}(-[a-z0-9]{2})?$/, ""); // the to-do a copy was made from
    const tdCopyId = (id, k, taken) => { const base = id.replace(/-c\d{8}(-[a-z0-9]{2})?$/, "") + "-c" + k.replace(/-/g, ""); return taken.has(base) ? base + "-" + Math.random().toString(36).slice(2, 4) : base; };
    // Moves to-dos (from: [{k, id}]) to day `to`: marked moved where they were, added to `to`
    async function tdMove(from, to, byHand) {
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
                // Moved back to a day it once left: the old "moved to ..." record there is closed, so the day no longer
                // says it was moved away (kept as a deletion, so sync doesn't bring the note back)
                const root = tdRoot(e.id);
                td.forEach((o, i) => { if (o.mv && !o.del && tdRoot(o.id) === root) td[i] = { id: o.id, t: now, del: 1 }; });
                const id = tdCopyId(e.id, to, taken);
                taken.add(id);
                const q = { id, t: now, x: e.x, o: e.o };
                if (e.p) q.p = e.p;
                // Put on a past day by hand: it stays there (the daily carry-over would otherwise bring it straight back)
                if (byHand && to < ymd(today())) q.pin = 1;
                td.push(q);
            });
            r.td = td; r.t = now; c.d[to] = r;
            return c;
        });
        if (res && S) S.docs.set(ty, res);
        return true;
    }
    // Pages, names and folder pages that a sync hid before it was fixed (St().rescue): looked for once on this device, in
    // a quiet moment after the calendar opens; what comes back is said once. It only adds, never removes.
    function rescueOnce() {
        if (!S || S.rescued || !St().rescue || document.prerendering) return;
        S.rescued = true;
        try { if (localStorage.getItem("cal-rescue-1") || (navigator.webdriver && !localStorage.getItem("cal-rescue-test"))) return; } catch (e) { return; }
        const s = S;
        setTimeout(() => {
            if (S !== s) return;
            St().rescue().then((r) => {
                if (!r) return; // locked: looked for again next time
                try { localStorage.setItem("cal-rescue-1", String(Date.now())); } catch (e) { /* blocked */ }
                const msg = window.__calRescueSaid ? window.__calRescueSaid(r) : "";
                if (!msg || S !== s) return;
                S.docs.clear(); S.notes = null; S.notesBad = false;
                draw(true);
                toast(msg);
            }, () => {});
        }, 2500);
    }
    // Unfinished to-dos of days before today come along to today (once a day, when the calendar opens or the day turns)
    async function carry() {
        const t = ymd(today());
        if (S.carried === t) return false;
        S.carried = t;
        const from = [];
        S.docs.forEach((doc) => Object.keys(doc.d).forEach((k) => { if (k < t) (doc.d[k].td || []).forEach((x) => { if (!x.del && !x.mv && !x.d && !x.pin) from.push({ k, id: x.id }); }); }));
        if (!from.length) return false;
        const moved = await tdMove(from, t);
        if (moved && S) toast(plural(from.length, "unfinished to-do") + " moved to today.");
        return moved;
    }
    function todoDraw() {
        const box = S && S.v === "d" && S.sec.querySelector(".cal-todo");
        if (!box) return;
        const k = ymd(S.d), r = rec(k), live = tdLive(r), open = live.filter((x) => !x.d), done = live.filter((x) => x.d);
        // "Moved to ..." only for to-dos that are still away: not one that came back to this day since, and only the
        // latest day each one went to
        const here = new Set(live.map((x) => tdRoot(x.id)));
        const away = (r.td || []).filter((x) => !x.del && x.mv && !here.has(tdRoot(x.id)));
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
    // ── Small month beside the day page ──
    // Any date of the month one tap away, arrows to other months without leaving the day, today ringed, the shown day
    // filled, a dot on days with something on them. In the side column from 1000 px; below that a button under the day's
    // title opens it (kept open or shut on this device, localStorage cal-mini). Arrow keys move inside it, Enter opens.
    const miniOpen = () => { try { return localStorage.getItem("cal-mini") === "1"; } catch (e) { return false; } };
    function miniHas(k) {
        const r = rec(k);
        if (r.tx || r.tg || r.lb || tdLive(r).length || bkLive(r).length) return true;
        return level(k) > 0;
    }
    function miniDraw(focusK) {
        const box = S && /^[dmw]$/.test(S.v) && S.sec.querySelector(".cal-mini");
        if (!box) return;
        const shown = ymd(S.d);
        if (!S.mini || S.mini.for !== shown) S.mini = { for: shown, m: new Date(S.d.getFullYear(), S.d.getMonth(), 1) };
        // keep the keyboard where it was: a redraw, or the day a key opened
        let focusA = null;
        if (!focusK) { const a = document.activeElement; if (a && box.contains(a)) { focusK = a.dataset.mini || null; focusA = a.dataset.miniA || null; } }
        if (!focusK && S.miniFocus === shown) focusK = shown;
        S.miniFocus = null;
        const m0 = S.mini.m, y = m0.getFullYear(), mo = m0.getMonth(), t = today(), tk = ymd(t);
        // what the month shows has to be read first when it is another year or month than the day's
        const need = [];
        if (!S.docs.has(y)) need.push(docOf(y));
        if (!S.acts.has(ym(m0))) need.push(actOf(ym(m0)));
        if (need.length) { const s = S; Promise.all(need).then(() => { if (S === s) miniDraw(focusK); }, () => {}); }
        const first = monday(m0), inM = new Date(y, mo + 1, 0).getDate();
        const sel = shown.slice(0, 7) === ym(m0) ? shown : null;
        const fk = focusK || sel || ym(m0) + "-01";
        let rows = "";
        const weeks = Math.ceil((daysBetween(first, m0) + inM) / 7);
        for (let w = 0; w < weeks; w++) {
            rows += '<div class="cal-mini__r" role="row">';
            for (let i = 0; i < 7; i++) {
                const day = addD(first, w * 7 + i), k = ymd(day), out = day.getMonth() !== mo;
                const r = rec(k), dot = !out && miniHas(k);
                rows += `<button type="button" role="gridcell" class="cal-mini__d${out ? " is-out" : ""}${k === tk ? " is-today" : ""}${k === shown ? " is-sel" : ""}${day < t ? " is-past" : ""}" data-mini="${k}" tabindex="${k === fk ? 0 : -1}" aria-selected="${k === shown}"${k === tk ? ' aria-current="date"' : ""} aria-label="${esc(fmt(day, { weekday: "long", day: "numeric", month: "long" }) + (dot ? ", has notes or plans" : ""))}"${r.tg ? ` style="--tg:${TAGS[r.tg][1]}"` : ""}>${day.getDate()}${dot ? '<i aria-hidden="true"></i>' : ""}</button>`;
            }
            rows += "</div>";
        }
        const open = miniOpen();
        box.classList.toggle("is-open", open);
        box.innerHTML = `<button type="button" class="cal-mini__tog" data-mini-a="tog" aria-expanded="${open}">${open ? "Hide the month" : "Show the month"}</button><div class="cal-mini__in"><div class="cal-mini__h"><button type="button" class="cal-ib cal-mini__nav" data-mini-a="-1" aria-label="Previous month">${I.prev || "&lsaquo;"}</button><b class="cal-mini__t" aria-live="polite">${esc(MONTH[mo] + " " + y)}</b><button type="button" class="cal-ib cal-mini__nav" data-mini-a="1" aria-label="Next month">${I.next || "&rsaquo;"}</button></div><div class="cal-mini__g" role="grid" aria-label="${esc(MONTH[mo] + " " + y)}"><div class="cal-mini__r" role="row">${WD_SHORT.map((x) => `<span role="columnheader" aria-label="${esc(x)}">${esc(x.slice(0, 2))}</span>`).join("")}</div>${rows}</div></div>`;
        const fb = focusK ? box.querySelector(`[data-mini="${focusK}"]`) : focusA ? box.querySelector(`[data-mini-a="${focusA}"]`) : null;
        if (fb) fb.focus({ preventScroll: true });
        if (!box.dataset.wired) { box.dataset.wired = "1"; miniWire(box); }
    }
    function miniWire(box) {
        const moveM = (n, k) => { if (!S || !S.mini) return; S.mini.m = new Date(S.mini.m.getFullYear(), S.mini.m.getMonth() + n, 1); miniDraw(k); };
        box.addEventListener("click", (e) => {
            const a = e.target.closest("[data-mini-a]"), d = e.target.closest("[data-mini]");
            if (a) {
                if (a.dataset.miniA === "tog") { const on = !miniOpen(); try { if (on) localStorage.setItem("cal-mini", "1"); else localStorage.removeItem("cal-mini"); } catch (err) { /* storage blocked */ } miniDraw(); const t2 = box.querySelector(".cal-mini__tog"); if (t2) t2.focus({ preventScroll: true }); return; }
                moveM(+a.dataset.miniA);
                return;
            }
            if (d) { const day = parseDay(d.dataset.mini); if (day && d.dataset.mini !== ymd(S.d)) { if (e.detail === 0) S.miniFocus = d.dataset.mini; go("d", day, "push", null); } }
        });
        box.addEventListener("keydown", (e) => {
            const b = e.target.closest && e.target.closest("[data-mini]");
            if (!b || e.ctrlKey || e.metaKey || e.altKey) return;
            const day = parseDay(b.dataset.mini), MV = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
            let to = null;
            if (MV[e.key] != null) to = addD(day, MV[e.key]);
            else if (e.key === "Home") to = addD(day, -((day.getDay() + 6) % 7));
            else if (e.key === "End") to = addD(day, 6 - ((day.getDay() + 6) % 7));
            else if (e.key === "PageUp" || e.key === "PageDown") to = addM(day, e.key === "PageUp" ? -1 : 1);
            else return;
            e.preventDefault();
            const k = ymd(to);
            if (to.getMonth() !== S.mini.m.getMonth() || to.getFullYear() !== S.mini.m.getFullYear()) { S.mini.m = new Date(to.getFullYear(), to.getMonth(), 1); miniDraw(k); return; }
            box.querySelectorAll("[data-mini]").forEach((x) => { x.tabIndex = x.dataset.mini === k ? 0 : -1; });
            const nb = box.querySelector(`[data-mini="${k}"]`);
            if (nb) nb.focus({ preventScroll: true });
        });
    }
    // ── Study timeline on the day page ──
    // The day's hours (all 24, opening at 06:00 or the time now) with study blocks on them: drag down the hours to make
    // one (snapped to 15 minutes), drag it to move it, drag its top or bottom edge to change its length, tap it to give it
    // a title, a note and a colour. A finger holds for a moment first, so a normal swipe still scrolls; the S Pen and a
    // mouse drag at once. Blocks that overlap sit side by side. Kept as bk on the day in cal:<year> (calClean in study.js).
    const TL_HH = 44, TL_SNAP = 15, TL_HOLD = 380;
    const bkNewId = () => "bk" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const bkLive = (r) => (r.bk || []).filter((b) => !b.del).sort((a, b) => a.s - b.s || a.e - b.e);
    const tlTime = (m) => { const d = new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60); return m >= 1440 ? "24:00" : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
    const tlSpan = (b) => tlTime(b.s) + " to " + tlTime(b.e);
    const tlSnap = (m) => Math.max(0, Math.min(1440, Math.round(m / TL_SNAP) * TL_SNAP));
    // minutes of time covered by the blocks (two that overlap count once)
    function bkTotal(l) {
        let sum = 0, end = -1;
        l.forEach((b) => { if (b.e <= end) return; sum += b.e - Math.max(b.s, end); end = b.e; });
        return sum;
    }
    // Columns for blocks that overlap: each run of overlapping blocks shares out the width
    function bkCols(l) {
        const out = new Map();
        let run = [], end = -1;
        const flush = () => { const cols = []; run.forEach((b) => { let c = cols.findIndex((e) => e <= b.s); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = b.e; out.set(b.id, { c }); }); run.forEach((b) => { out.get(b.id).n = cols.length; }); run = []; };
        l.forEach((b) => { if (b.s >= end && run.length) flush(); run.push(b); end = Math.max(end, b.e); });
        if (run.length) flush();
        return out;
    }
    function bkEdit(k, fn) {
        const y = +k.slice(0, 4), doc = S.docs.get(y);
        const ch = (r0) => { const r = Object.assign({}, r0 || {}); r.bk = (r.bk || []).map((x) => Object.assign({}, x)); fn(r.bk); if (!r.bk.length) delete r.bk; r.t = Date.now(); return r; };
        if (doc) doc.d[k] = ch(doc.d[k]);
        const s = S;
        return St().update(y, (c) => { c.d[k] = ch(c.d[k]); return c; }).then((res) => { if (res && S === s) S.docs.set(y, res); if (S === s) { if (S.v === "d") tlDraw(); else if (!S.fv) draw(true); drawChips(); } if (!res) toast("The plan could not be saved. Try again."); return res; });
    }
    const bkPut = (k, b) => bkEdit(k, (l) => { const i = l.findIndex((x) => x.id === b.id); const e = Object.assign({}, b, { t: Date.now() }); if (i >= 0) l[i] = e; else l.push(e); });
    function bkHtml(b, col) {
        const top = (b.s / 60) * TL_HH, h = Math.max(((b.e - b.s) / 60) * TL_HH, 11), c = col || { c: 0, n: 1 };
        const tiny = b.e - b.s < 45;
        const name = b.ti || (b.tg ? TAGS[b.tg][0] : "Study block");
        return `<div class="cal-tl__b${tiny ? " is-tiny" : ""}" role="button" tabindex="0" data-bk="${esc(b.id)}" style="top:${top}px;height:${h}px;--c:${c.c};--n:${c.n}${b.tg ? ";--tg:" + TAGS[b.tg][1] : ""}" aria-label="${esc(name + ", " + tlSpan(b) + (b.tx ? ", " + b.tx : ""))}"><i class="cal-tl__rz cal-tl__rz--s" data-rz="s" aria-hidden="true"></i><span class="cal-tl__bt"><b>${esc(name)}</b><span>${esc(tlSpan(b))}</span></span><i class="cal-tl__rz cal-tl__rz--e" data-rz="e" aria-hidden="true"></i></div>`;
    }
    // A practice session on the timeline: drawn by the app (a dashed outline), not dragged; a tap shows what it was
    function prHtml(x, col) {
        const top = (x.s / 60) * TL_HH, h = Math.max(((x.e - x.s) / 60) * TL_HH, 11), c = col || { c: 0, n: 1 }, mins = Math.max(1, Math.round(x.a / 60));
        const name = x.ti || PRAC_NAME[x.k];
        return `<div class="cal-tl__b cal-tl__p cal-tl__p--${x.k}${x.e - x.s < 45 ? " is-tiny" : ""}" role="button" tabindex="0" data-pr="${esc(x.id)}" style="top:${top}px;height:${h}px;--c:${c.c};--n:${c.n}" aria-label="${esc("Practised: " + name + ", " + tlSpan(x) + ", " + hm(mins) + " active")}"><span class="cal-tl__bt"><b>${esc(name)}</b><span>${esc(PRAC_NAME[x.k] + " · " + hm(mins))}</span></span></div>`;
    }
    function prOpen(k, id) {
        if (document.querySelector(".cal-dlg")) return;
        const x = pracList(k).find((y) => y.id === id);
        if (!x) return;
        const mins = Math.max(1, Math.round(x.a / 60));
        const el = dialog("Practice session", `<div class="cal-prf"><p class="cal-prf__k">${esc(PRAC_NAME[x.k])}</p><p class="cal-prf__t"><a href="${esc(x.p)}">${esc(x.ti || PRAC_NAME[x.k])}</a></p><p class="cal-muted cal-small">${esc(tlSpan(x) + " · " + hm(mins) + " of active practice")}</p><p class="cal-muted cal-small">Logged by itself while you practised. Taking it off the timeline removes it on every device.</p><div class="cal-segs"><a class="cal-prf__go" href="${esc(x.p)}" aria-pressed="true">Open it</a><button type="button" class="cal-pr-del">Remove from timeline</button></div></div>`, "cal-dlg--pr");
        el.querySelector(".cal-pr-del").addEventListener("click", () => {
            el.__close();
            const m = k.slice(0, 7), a = S.prac.get(m);
            if (a && a.d[k]) a.d[k] = a.d[k].map((y) => (y.id === id ? { id, t: Date.now(), del: 1 } : y));
            tlDraw();
            const s = S;
            St().practiceDel(k, id).then((res) => { if (S !== s) return; if (res) { S.prac.set(m, res); toast("Removed from the timeline."); } else { S.prac.delete(m); draw(true); toast("That could not be removed. Try again."); } });
        });
        requestAnimationFrame(() => { const a = el.querySelector(".cal-prf__go"); if (a) a.focus(); });
    }
    function tlDraw() {
        const box = S && S.v === "d" && S.sec.querySelector(".cal-tl");
        if (!box || (S.tlDrag && S.tlDrag.on)) return;
        if (S.pp && (S.pp.cur || S.pp.pan)) { S.pp.redraw = true; return; } // drawn again once the stroke or the finger is lifted
        const k = ymd(S.d), r = rec(k), l = bkLive(r), pl = pracList(k), cols = bkCols(l.concat(pl).sort((a, b) => a.s - b.s || a.e - b.e)), st = studyOf(k), plan = bkTotal(l), pm = pracMin(pl);
        const isToday = k === ymd(today()), future = parseDay(k) > today();
        const sc = box.querySelector(".cal-tl__sc"), keep = sc && box.dataset.k === k ? sc.scrollTop : null;
        const coarse = matchMedia("(hover: none) and (pointer: coarse)").matches;
        let sum = plan ? `${hm(plan)} planned` : "";
        if (!future && (plan || st.m)) sum += (sum ? " · " : "") + `${st.m ? hm(st.m) : "0 min"} studied`;
        if (pm) sum += (sum ? " · " : "") + `${hm(pm)} practised`;
        const pc = plan && !future ? Math.min(100, Math.round((st.m / plan) * 100)) : -1;
        let hrs = "";
        const wh = wxHourMap(k);
        for (let i = 0; i <= 24; i++) hrs += `<div class="cal-tl__hr" style="top:${i * TL_HH}px"><span>${i < 24 ? esc(new Date(2000, 0, 1, i).toLocaleTimeString([], { hour: "numeric" })) : ""}</span>${i < 24 && wh[i] ? `<em class="cal-tl__wx" title="${esc(wxc(wh[i].wc, !wh[i].day).n + ", " + tmp(wh[i].tc) + (wh[i].pp >= 20 ? ", " + wh[i].pp + "% rain" : ""))}">${wxc(wh[i].wc, !wh[i].day).i}${esc(tmp(wh[i].tc))}</em>` : ""}</div>`;
        hrs += wxTlSun(k);
        box.dataset.k = k;
        box.innerHTML = `<div class="cal-tl__h"><span class="cal-h">Plan</span><span class="cal-tl__day">${esc(fmt(S.d, { weekday: "short", day: "numeric", month: "short" }))}</span><span class="cal-tl__sum">${esc(sum)}</span><button type="button" class="cal-tl__pen" data-tl="pen" aria-pressed="${penOn()}" title="Write on the plan with the pen">${I.pen}<span>Write</span></button><button type="button" class="cal-tl__add" data-tl="add" aria-label="Add a study block">+ Block</button><button type="button" class="cal-tl__full" data-tl="full" aria-label="Show the plan full screen" title="Full screen (F)">${TL_EXPAND}</button></div>${pc >= 0 ? `<div class="cal-tl__bar" role="img" aria-label="${pc}% of the planned time studied"><i style="width:${pc}%"></i></div>` : ""}<div class="cal-tl__sc"><div class="cal-tl__g" role="group" aria-label="Study plan for the hours of this day" style="height:${24 * TL_HH}px">${hrs}<div class="cal-tl__lane">${l.map((b) => bkHtml(b, cols.get(b.id))).join("")}${pl.map((x) => prHtml(x, cols.get(x.id))).join("")}</div>${isToday ? '<div class="cal-tl__now" aria-hidden="true"></div>' : ""}<svg class="cal-tl__ink" aria-hidden="true"></svg></div></div><p class="cal-muted cal-small cal-tl__penhint">Write on the hours with the pen. The writing stays with this day. ${coarse ? "A finger scrolls the hours." : "The wheel scrolls the hours."}</p>${l.length || pl.length ? "" : `<p class="cal-muted cal-small cal-tl__hint">${coarse ? "Hold a finger on an hour and drag down to plan a block." : "Click an hour, or drag down the hours, to plan a block."}</p>`}`;
        const sc2 = box.querySelector(".cal-tl__sc");
        tlNow();
        const first = l.concat(pl).sort((a, b) => a.s - b.s)[0];
        const want = keep != null ? keep : ((isToday ? Math.max(0, (new Date().getHours() - 1)) : first ? Math.max(0, Math.floor(first.s / 60) - 1) : 6) * TL_HH);
        sc2.scrollTop = want;
        tlWire(box, k);
        const pst = ppState(k);
        if (pst.ro) pst.ro.disconnect();
        if (window.ResizeObserver) { let w0 = 0; pst.ro = new ResizeObserver((en) => { const w = Math.round(en[0].contentRect.width); if (w && w !== w0) { w0 = w; ppRender(); } }); pst.ro.observe(box.querySelector(".cal-tl__g")); }
        ppRender();
        box.querySelector('[data-tl="pen"]').addEventListener("click", () => { if (!S || !S.ink) return; S.ink.setOn(!S.ink.isOn()); ppPenSync(); });
        box.querySelector('[data-tl="full"]').addEventListener("click", () => fmSet("plan"));
    }
    const TL_EXPAND = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
    const TL_SHRINK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>';
    // ── The day full screen (S.fm): one bar (the day, back and forth, Today, Plan, Notes and Pages, close) and one part of the
    // day under it, the rest put away. Plan: the hours (with the notes beside them on a wide screen), Notes: the to-do list
    // and the notes, Pages: the day's pages to write on. The same boxes as in the day page, so typing, the S Pen, saving and
    // sync work as they do there. F or the bar's button opens it, 1, 2 and 3 switch, Esc or the bar's close button closes
    // it, and the Today tab opens today's straight away.
    const FM = ["plan", "notes", "pages"], FM_N = { plan: "Plan", notes: "Notes", pages: "Pages" };
    function fmSet(m, quiet) {
        if (!S || S.v !== "d" || S.fv) return;
        m = FM.includes(m) ? m : "";
        if (m === (S.fm || "")) return;
        // the plan's writing is as wide as the plan, so on a wide screen the full screen plan keeps the width it had
        const tl = S.sec.querySelector(".cal-tl");
        if (m === "plan" && !S.fm && tl && window.innerWidth >= 1000) { const w = Math.round(tl.getBoundingClientRect().width); if (w > 200) S.sec.style.setProperty("--tlw", w + "px"); }
        if (S.dirty.size) saveNow(S);
        pgMenu(false, true);
        const was = S.fm || "";
        S.fm = m;
        if (!quiet) fsPrefSet(m);
        fsApply();
        if (m === "pages") fmTop();
        if (S.ink) S.ink.layout();
        if (!quiet) { const b = m ? S.sec.querySelector(`.cal-fbar [data-fmb="${m}"]`) : S.sec.querySelector(was === "plan" ? '[data-tl="full"]' : ".cal-fsbtn"); if (b && !b.hidden) b.focus({ preventScroll: true }); }
    }
    // the bar at the top of the window, the part under it in view
    function fmTop() {
        const bar = S && S.sec.querySelector(".cal-fbar");
        if (!bar) return;
        const y = bar.getBoundingClientRect().top + window.scrollY - 61;
        window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    }
    // The part of the full screen last used is remembered, so the Today tab opens on it
    const FS_KEY = "cal-fs";
    function fsPref() { try { const o = JSON.parse(localStorage.getItem(FS_KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
    function fsPrefSet(m) {
        const o = fsPref();
        if (m) o.last = m;
        try { localStorage.setItem(FS_KEY, JSON.stringify({ m: FM.includes(m) ? m : "", last: FM.includes(o.last) ? o.last : "plan" })); } catch (e) { /* private mode */ }
    }
    const fmLast = () => { const o = fsPref(); return FM.includes(o.m) ? o.m : FM.includes(o.last) ? o.last : "plan"; };
    function fsRestore() {
        const w = S && S.fsWant;
        S.fsWant = null;
        if (!w || S.v !== "d" || S.fv || S.fm) return;
        if (FM.includes(w.m)) fmSet(w.m, true);
    }
    // the classes and the full screen's bar as S.fm says (after a new day is drawn too)
    function fsApply() {
        if (!S) return;
        if (S.v !== "d" || S.fv) S.fm = "";
        const m = S.fm || "";
        S.sec.classList.toggle("is-focus", !!m);
        if (m) S.sec.dataset.fm = m; else delete S.sec.dataset.fm;
        document.documentElement.classList.toggle("cal-focus", !!m);
        const fb = S.sec.querySelector(".cal-fsbtn");
        if (fb) fb.setAttribute("aria-pressed", String(!!m));
        let bar = S.sec.querySelector(".cal-fbar");
        if (!m) { if (bar) bar.remove(); if (S.fbRo) { S.fbRo.disconnect(); S.fbRo = null; } return; }
        if (!bar) {
            bar = document.createElement("div");
            bar.className = "cal-fbar";
            bar.setAttribute("role", "toolbar");
            bar.setAttribute("aria-label", "Full screen day");
            S.body.before(bar);
            // the part under the bar fills the rest of the window: the bar's height (one row, or two on a phone) is followed
            if (window.ResizeObserver) { S.fbRo = new ResizeObserver(() => { if (S && bar.isConnected) S.sec.style.setProperty("--fb-h", Math.round(bar.getBoundingClientRect().height) + "px"); }); S.fbRo.observe(bar); }
        }
        const t = today(), n = daysBetween(t, S.d), k = ymd(S.d), np = pagesOf(k).length;
        const when = n === 0 ? "Today" : n === -1 ? "Yesterday" : n === 1 ? "Tomorrow" : fmt(S.d, { year: "numeric" });
        bar.innerHTML = `<div class="cal-fbar__nav"><button type="button" class="cal-ib" data-a="prev" aria-label="The day before" title="The day before (Left arrow)">${I.prev}</button><span class="cal-fbar__day" aria-live="polite"><b>${esc(fmt(S.d, { weekday: "short", day: "numeric", month: "short" }))}</b><small${n === 0 ? ' class="is-now"' : ""}>${esc(when)}</small></span><button type="button" class="cal-ib" data-a="next" aria-label="The day after" title="The day after (Right arrow)">${I.next}</button>${n === 0 ? "" : '<button type="button" class="cal-today cal-fbar__today" data-a="today">Today</button>'}</div><div class="cal-seg cal-fbar__seg" role="tablist" aria-label="Show">${FM.map((x, i) => `<button type="button" role="tab" data-fmb="${x}" aria-selected="${x === m}" title="${FM_N[x]} (${i + 1})">${FM_N[x]}${x === "pages" && np > 1 ? `<span class="cal-fbar__n">${np}</span>` : ""}</button>`).join("")}</div><button type="button" class="cal-ib cal-fbar__x" data-a="fs-close" aria-label="Close full screen (Esc)" title="Close full screen (Esc)">${TL_SHRINK}</button>`;
        S.sec.style.setProperty("--fb-h", Math.round(bar.getBoundingClientRect().height) + "px");
    }
    // the Write button says whether the pen is on, however it was turned on or off
    function ppPenSync() { const b = S && S.sec.querySelector('[data-tl="pen"]'); if (b) b.setAttribute("aria-pressed", String(penOn())); }
    function tlNow() {
        const n = S && S.v === "d" && S.sec.querySelector(".cal-tl__now");
        if (!n) return;
        const d = new Date();
        n.style.top = ((d.getHours() * 60 + d.getMinutes()) / 60) * TL_HH + "px";
    }
    function tlWire(box, k) {
        const g = box.querySelector(".cal-tl__g"), sc = box.querySelector(".cal-tl__sc"), lane = box.querySelector(".cal-tl__lane");
        const minAt = (y) => ((y - g.getBoundingClientRect().top) / TL_HH) * 60;
        let d = null; // the drag: {id, mode new|move|s|e, b block as it was, el, pid, type, x0, y0, off, on, hold timer, a anchor}
        const end = () => { if (d) { clearTimeout(d.hold); cancelAnimationFrame(d.raf); } d = null; S.tlDrag = null; g.classList.remove("is-dragging"); };
        const place = (el, s, e) => { el.style.top = (s / 60) * TL_HH + "px"; el.style.height = Math.max(((e - s) / 60) * TL_HH, 11) + "px"; const t = el.querySelector(".cal-tl__bt span"); if (t) t.textContent = tlTime(s) + " to " + tlTime(e); };
        const start = () => {
            if (!d) return;
            d.on = true;
            S.tlDrag = d;
            g.classList.add("is-dragging");
            if (d.type === "touch") { try { navigator.vibrate && navigator.vibrate(8); } catch (e) { /* not allowed */ } }
            if (d.mode === "new") {
                const el = document.createElement("div");
                el.className = "cal-tl__b is-new";
                el.style.cssText = "--c:0;--n:1";
                el.innerHTML = '<span class="cal-tl__bt"><b>New block</b><span></span></span>';
                lane.appendChild(el);
                d.el = el;
                d.cur = { s: d.a, e: Math.min(1440, d.a + (d.type === "touch" ? 60 : TL_SNAP)) };
                place(el, d.cur.s, d.cur.e);
            } else { d.el.classList.add("is-moving"); d.cur = { s: d.b.s, e: d.b.e }; }
            try { g.setPointerCapture(d.pid); } catch (e) { /* the pointer is gone */ }
            d.raf = requestAnimationFrame(edge);
        };
        // near the top or bottom of the box while dragging, the hours scroll along
        const edge = () => {
            if (!d || !d.on) return;
            const r = sc.getBoundingClientRect(), y = d.ly;
            const v = y < r.top + 28 ? -Math.ceil((r.top + 28 - y) / 4) : y > r.bottom - 28 ? Math.ceil((y - r.bottom + 28) / 4) : 0;
            if (v) { sc.scrollTop += v; follow(); }
            d.raf = requestAnimationFrame(edge);
        };
        const follow = () => {
            if (!d || !d.on) return;
            const m = minAt(d.ly);
            if (d.mode === "new") { const a = d.a, b = tlSnap(m); d.cur = b > a ? { s: a, e: b } : b < a ? { s: b, e: a + TL_SNAP } : { s: a, e: a + TL_SNAP }; d.moved = true; }
            else if (d.mode === "move") { const len = d.b.e - d.b.s; let s0 = tlSnap(m - d.off); s0 = Math.max(0, Math.min(1440 - len, s0)); d.cur = { s: s0, e: s0 + len }; }
            else if (d.mode === "s") d.cur = { s: Math.min(tlSnap(m), d.b.e - TL_SNAP), e: d.b.e };
            else d.cur = { s: d.b.s, e: Math.max(tlSnap(m), d.b.s + TL_SNAP) };
            d.cur.s = Math.max(0, d.cur.s); d.cur.e = Math.min(1440, d.cur.e);
            place(d.el, d.cur.s, d.cur.e);
        };
        g.addEventListener("pointerdown", (e) => {
            if (d || e.button !== 0 || penOn() || !e.isPrimary) return;
            if (e.target.closest(".cal-tl__p")) return; // a practice session: opened by its click
            const bEl = e.target.closest(".cal-tl__b");
            const id = bEl && bEl.dataset.bk, b = id && bkLive(rec(k)).find((x) => x.id === id);
            if (bEl && !b) return;
            const rz = e.target.closest("[data-rz]");
            d = { pid: e.pointerId, type: e.pointerType, x0: e.clientX, y0: e.clientY, ly: e.clientY, mode: b ? (rz ? rz.dataset.rz : "move") : "new", b, el: bEl, id, on: false };
            if (b) d.off = minAt(e.clientY) - b.s;
            else d.a = Math.min(1440 - TL_SNAP, Math.floor(minAt(e.clientY) / TL_SNAP) * TL_SNAP);
            if (e.pointerType === "touch") d.hold = setTimeout(start, TL_HOLD);
        });
        g.addEventListener("pointermove", (e) => {
            if (!d || e.pointerId !== d.pid) return;
            d.ly = e.clientY;
            if (!d.on) {
                const far = Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 6;
                if (d.type === "touch") { if (far) end(); return; } // a finger that moves before the hold is a scroll
                if (!far) return;
                start();
            }
            if (e.cancelable) e.preventDefault();
            follow();
        });
        // a finger (or the S Pen, which Chrome also sends as touches) that has started a drag doesn't scroll the page too
        g.addEventListener("touchmove", (e) => { if (d && d.on && e.cancelable) e.preventDefault(); }, { passive: false });
        g.addEventListener("contextmenu", (e) => { if (d) e.preventDefault(); });
        const up = (e, cancel) => {
            if (!d || e.pointerId !== d.pid) return;
            const x = d;
            end();
            if (!x.on) {
                if (cancel) return;
                if (x.b) bkOpen(k, x.b.id); // a tap on a block opens it
                else if (x.type !== "touch") { const nb = { id: bkNewId(), s: x.a, e: Math.min(1440, x.a + 60) }; bkPut(k, nb).then((res) => { if (res && S) bkOpen(k, nb.id, true); }); } // a click on an hour: an hour's block there
                return;
            }
            if (cancel) { tlDraw(); return; }
            if (x.mode === "new") {
                if (x.el) x.el.remove();
                const nb = { id: bkNewId(), s: x.cur.s, e: x.cur.e };
                if (!x.moved && x.type !== "touch") { nb.e = Math.min(1440, nb.s + 60); }
                bkPut(k, nb).then((res) => { if (res && S) bkOpen(k, nb.id, true); });
                return;
            }
            if (x.cur.s === x.b.s && x.cur.e === x.b.e) { tlDraw(); return; }
            const old = Object.assign({}, x.b);
            bkPut(k, Object.assign({}, x.b, x.cur)).then((res) => { if (res && S) say((x.mode === "move" ? "Moved to " : "Now ") + tlTime(x.cur.s) + " to " + tlTime(x.cur.e) + ".", "Undo", () => { if (S) bkPut(k, old); }); });
        };
        g.addEventListener("pointerup", (e) => up(e, false));
        g.addEventListener("pointercancel", (e) => up(e, true));
        g.addEventListener("click", (e) => { const p = e.target.closest(".cal-tl__p"); if (p) { e.preventDefault(); prOpen(k, p.dataset.pr); } });
        g.addEventListener("keydown", (e) => {
            const pEl = e.target.closest && e.target.closest(".cal-tl__p");
            if (pEl) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); prOpen(k, pEl.dataset.pr); } return; }
            const bEl = e.target.closest && e.target.closest(".cal-tl__b");
            const b = bEl && bkLive(rec(k)).find((x) => x.id === bEl.dataset.bk);
            if (!b) return;
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); bkOpen(k, b.id); return; }
            if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); bkDel(k, b); return; }
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            const n = e.key === "ArrowUp" ? -TL_SNAP : TL_SNAP, len = b.e - b.s;
            // arrows move the block, Shift and the arrows change where it ends
            const nb = e.shiftKey ? Object.assign({}, b, { e: Math.max(b.s + TL_SNAP, Math.min(1440, b.e + n)) }) : Object.assign({}, b, { s: Math.max(0, Math.min(1440 - len, b.s + n)) });
            if (!e.shiftKey) nb.e = nb.s + len;
            bkPut(k, nb).then(() => { const el = S && S.sec.querySelector(`.cal-tl__b[data-bk="${b.id}"]`); if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: "nearest" }); } });
        });
        box.querySelector('[data-tl="add"]').addEventListener("click", () => {
            const l = bkLive(rec(k)), now = new Date();
            // the next free hour: from the time now on today, from the last block or 09:00 on another day
            let s0 = k === ymd(today()) ? Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30 : l.length ? l[l.length - 1].e : 540;
            s0 = Math.min(1380, s0);
            const nb = { id: bkNewId(), s: s0, e: Math.min(1440, s0 + 60) };
            bkPut(k, nb).then((res) => { if (res && S) bkOpen(k, nb.id, true); });
        });
    }
    // ── Alarms on study blocks (al: minutes before the start; 0 at the start). Rung by window.__bkAlarms in study.js on
    // any library page that is open, with a notification when the browser allows one. A web page cannot ring once the
    // browser is closed, so the dialog also offers the block as a calendar file (.ics) with the same alarm for the phone's
    // own calendar app, which rings for sure. The file is made here and saved to the device; nothing is sent anywhere.
    const AL = [["", "No alarm"], ["0", "At the start"], ["5", "5 minutes before"], ["10", "10 minutes before"], ["15", "15 minutes before"], ["30", "30 minutes before"], ["60", "1 hour before"], ["120", "2 hours before"], ["1440", "1 day before"], ["x", "Other..."]];
    // After a block with an alarm is saved: what will ring, and one tap to put it in the phone's own calendar too, which
    // rings with the screen off or the browser closed (a web page cannot)
    function alarmAsk(ics) {
        const say = (m) => { if (!window.__toast) return; if (ics) window.__toast(m + " To ring with the screen off too, add it to your phone's calendar.", "Add to phone calendar", ics); else window.__toast(m); };
        if (!("Notification" in window)) { say("Alarm set. It rings while the library is open on this device."); return; }
        if (Notification.permission === "granted") { say("Alarm set. It rings while the library is open."); return; }
        if (Notification.permission === "denied") { say("Alarm set, but notifications are blocked for this site, so it shows only inside the library."); return; }
        Notification.requestPermission().then((p) => say(p === "granted" ? "Alarm set. It rings while the library is open." : "Alarm set. Without notifications it only shows inside the library."), () => {});
    }
    function bkIcs(k, b) {
        const utc = (t) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
        const st = (m) => (b.tz && window.__bkTime ? utc(window.__bkTime.at(k, m, b.tz)) : k.replace(/-/g, "") + "T" + p2(Math.floor(Math.min(m, 1439) / 60)) + p2(m >= 1440 ? 59 : m % 60) + "00");
        const tx = (x) => String(x || "").replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n");
        const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Study library//Calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
            "UID:" + String(b.id || bkNewId()).replace(/[^\w-]/g, "") + "@study-library", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""), "DTSTART:" + st(b.s), "DTEND:" + st(b.e),
            "SUMMARY:" + tx(b.ti || "Study block")];
        if (b.tx) L.push("DESCRIPTION:" + tx(b.tx));
        if (b.al != null) L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + tx(b.ti || "Study block"), "TRIGGER:-PT" + b.al + "M", "END:VALARM");
        L.push("END:VEVENT", "END:VCALENDAR");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([L.join("\r\n") + "\r\n"], { type: "text/calendar" }));
        a.download = "study-block-" + k + ".ics";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast("Calendar file saved. Open it to add the block to your phone's calendar.");
    }
    function bkDel(k, b) {
        bkEdit(k, (l) => { const i = l.findIndex((x) => x.id === b.id); if (i >= 0) l[i] = { id: b.id, t: Date.now(), del: 1 }; })
            .then((res) => { if (res && S) say("Block deleted.", "Undo", () => { if (S) bkPut(k, Object.assign({}, b)); }); });
    }
    // ── Writing on the day's plan ──
    // The page pen writes on the plan's hours too. That box scrolls inside itself, so its writing is kept apart from the
    // page's, per day, in calpen:<day> (encrypted, synced): each stroke holds the minute it starts at (a), the width the
    // hours were when it was written (W) and its points in half pixels from that line. Drawn again at any width, a word
    // keeps its shape and stays beside the same hour on a phone, the tablet and a computer.
    const PP_GAP = 4000, PP_PAD = 36, PP_MAXPTS = 4000;
    const ppId = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    function ppState(k) {
        if (S.pp && S.pp.k === k) return S.pp;
        if (S.pp && S.pp.ro) S.pp.ro.disconnect();
        S.pp = { k, d: null, bad: false, undo: [], redo: [], cur: null, pan: null, last: null, chain: Promise.resolve(), redraw: false, ro: null, n: 0 };
        const p = S.pp;
        St().penRead(k).then((d) => { if (!S || S.pp !== p) return; p.d = d || { v: 1, s: [] }; p.bad = !d; ppRender(); });
        return p;
    }
    const ppLive = (p) => (p && p.d ? p.d.s.filter((x) => !x.del) : []);
    // a stroke's points on screen, in the hours' own box
    function ppPts(s, W) {
        const k = W / s.W, y0 = (s.a / 60) * TL_HH, out = [];
        for (let i = 0; i < s.p.length; i += 2) out.push([(s.p[i] / 2) * k, y0 + (s.p[i + 1] / 2) * k]);
        return out;
    }
    function ppPath(pts) {
        if (!pts.length) return "";
        const f = (n) => Math.round(n * 10) / 10;
        if (pts.length === 1) return `M${f(pts[0][0])} ${f(pts[0][1])}l0.01 0`;
        let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
        for (let i = 1; i < pts.length - 1; i++) d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f((pts[i][0] + pts[i + 1][0]) / 2)} ${f((pts[i][1] + pts[i + 1][1]) / 2)}`;
        const z = pts[pts.length - 1];
        return d + `L${f(z[0])} ${f(z[1])}`;
    }
    const ppSvgEl = (s, W) => {
        const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
        el.setAttribute("d", ppPath(ppPts(s, W)));
        el.setAttribute("stroke", s.c);
        el.setAttribute("stroke-width", String(Math.max(0.6, s.w * (W / s.W))));
        if (s.h) el.setAttribute("class", "is-hl");
        el.dataset.s = s.id;
        return el;
    };
    function ppHasInk(p) { const box = S && S.sec.querySelector(".cal-tl__ink"), tl = box && box.closest(".cal-tl"); if (tl) tl.classList.toggle("has-ink", ppLive(p).length > 0); }
    function ppRender() {
        const p = S && S.pp, svg = S && S.v === "d" && S.sec.querySelector(".cal-tl__ink");
        if (!p || !svg) return;
        const W = svg.parentNode.clientWidth;
        if (!W) return;
        const hide = new Set(p.cur && p.cur.gone ? p.cur.gone.map((x) => x.id) : []);
        const frag = document.createDocumentFragment();
        ppLive(p).forEach((s) => { if (!hide.has(s.id)) frag.appendChild(ppSvgEl(s, W)); });
        svg.replaceChildren(frag);
        if (p.cur && p.cur.live) svg.appendChild(p.cur.live);
        if (p.cur && p.cur.ec) { p.cur.ec.els = new Map(); svg.querySelectorAll("path[data-s]").forEach((el) => p.cur.ec.els.set(el.dataset.s, el)); } // drawn again while erasing
        ppHasInk(p);
    }
    // where the pen may write: the hours' box on the day page, while nothing is open over it
    function ppHit(e) {
        if (!S || S.v !== "d" || S.fv || document.querySelector(".cal-dlg")) return null;
        const sc = S.sec.querySelector(".cal-tl__sc"), g = sc && sc.querySelector(".cal-tl__g");
        if (!g) return null;
        const r = sc.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
        return { sc, g };
    }
    // opt.pass of the page pen: answers true when the stroke or finger is the plan's
    function planPass(e, brush) {
        // the plan's Write button lies under the pen's layer while the pen is on: a tap there turns the pen off
        const wb = S && S.v === "d" && !S.fv && S.sec.querySelector('[data-tl="pen"]');
        if (wb && e.pointerType !== "touch") {
            const r = wb.getBoundingClientRect();
            if (r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { e.preventDefault(); if (S.ink) S.ink.setOn(false); ppPenSync(); return true; }
        }
        const hit = ppHit(e);
        if (!hit) return false;
        const p = ppState(ymd(S.d));
        if (e.pointerType === "touch") {
            if (brush.palm || p.cur) return true; // a palm next to the pen: nothing happens
            if (p.fling) { cancelAnimationFrame(p.fling); p.fling = 0; }
            p.pan = { id: e.pointerId, y: e.clientY, x: e.clientX, sc: hit.sc, v: [[performance.now(), e.clientY]] };
            return true;
        }
        if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 5) return false;
        // a pen or mouse coming down while a stroke is still open: that stroke ended without the browser saying so (a lost
        // pen-up used to leave the plan's pen and eraser dead)
        if (p.cur) ppUp({ pointerId: p.cur.id }, false);
        if (p.cur) return true;
        // the pen coming down while a finger scrolls the hours: that finger is a palm, and it stops scrolling them
        if (p.pan) p.pan = null;
        e.preventDefault();
        if (!p.d) { toast("The writing on this day is still opening."); return true; }
        if (p.bad) { toast("The writing on this day couldn't be opened, so nothing new is added to it."); return true; }
        const tool = brush.tool;
        if (tool !== "pen" && tool !== "hl" && tool !== "erase") {
            if (!p.told) { p.told = true; toast("On the plan, use the pen, highlighter or eraser."); }
            return true;
        }
        const g = hit.g, gr = g.getBoundingClientRect(), W = Math.round(g.clientWidth);
        if (tool === "erase") { p.cur = { id: e.pointerId, erase: true, g, gone: [], ec: ppEraseList(g), at: null }; ppErase(e.clientX, e.clientY); return true; }
        if (p.d.s.length >= 4000) { toast("This day's plan is full of writing. Erase some to write more."); return true; }
        const t = tool === "hl" ? brush.hl : brush.pen;
        const x = e.clientX - gr.left, y = e.clientY - gr.top;
        // a stroke that comes soon after the last one and next to it belongs to the same word: it shares its line (a)
        const l = p.last, now = Date.now();
        let a = Math.max(0, Math.min(1440, Math.round(((y / TL_HH) * 60) * 10) / 10)), grp = null;
        if (l && tool !== "hl" && !l.h && now - l.at < PP_GAP && l.W === W && l.k === p.k) {
            const b = l.box;
            if (x >= b[0] - PP_PAD && x <= b[2] + PP_PAD && y >= b[1] - PP_PAD && y <= b[3] + PP_PAD && Math.max(b[2], x) - Math.min(b[0], x) < 420) { a = l.a; grp = l.g; }
        }
        const s = { id: ppId(), t: now, a, W, w: Math.max(0.5, Math.min(60, +t.w || 3)), c: /^#[0-9a-f]{6}$/i.test(t.c) ? t.c : "#ef4444", p: [] };
        if (tool === "hl") s.h = 1;
        s.g = grp || s.id;
        const live = document.createElementNS("http://www.w3.org/2000/svg", "path");
        live.setAttribute("stroke", s.c);
        live.setAttribute("stroke-width", String(s.w));
        if (s.h) live.setAttribute("class", "is-hl");
        p.cur = { id: e.pointerId, s, g, live, pts: [], y0: (a / 60) * TL_HH, raf: 0 };
        ppAdd(e.clientX, e.clientY);
        const svg = g.querySelector(".cal-tl__ink");
        if (svg) svg.appendChild(live);
        ppPaint();
        return true;
    }
    function ppAdd(cx, cy) {
        const c = S.pp.cur, gr = c.g.getBoundingClientRect();
        const x = Math.max(0, Math.min(c.s.W, cx - gr.left)), y = cy - gr.top;
        const q = c.pts[c.pts.length - 1];
        if (q && Math.hypot(q[0] - x, q[1] - y) < 0.7) return;
        // a very long stroke goes on: its older points are thinned to every second one (it used to stop following the pen)
        if (c.pts.length >= PP_MAXPTS) { const keep = c.pts.slice(-50); c.pts = c.pts.slice(0, -50).filter((_, i) => i % 2 === 0).concat(keep); c.dh = null; }
        c.pts.push([x, y]);
    }
    // The live stroke's path grows at its end: only the new points are added to it each frame (building the whole path
    // again on every frame slowed a long stroke down)
    function ppPaint() {
        const c = S && S.pp && S.pp.cur;
        if (!c || c.raf) return;
        c.raf = requestAnimationFrame(() => {
            c.raf = 0;
            if (!c.live || !c.pts.length) return;
            const P = c.pts, f = (n) => Math.round(n * 10) / 10;
            if (!c.dh) { c.dh = `M${f(P[0][0])} ${f(P[0][1])}`; c.dq = 0; }
            for (let i = c.dq + 1; i < P.length - 1; i++) { c.dh += `Q${f(P[i][0])} ${f(P[i][1])} ${f((P[i][0] + P[i + 1][0]) / 2)} ${f((P[i][1] + P[i + 1][1]) / 2)}`; c.dq = i; }
            const z = P[P.length - 1];
            c.live.setAttribute("d", P.length === 1 ? c.dh + "l0.01 0" : c.dh + `L${f(z[0])} ${f(z[1])}`);
        });
    }
    // The eraser on the plan: the strokes' points are worked out once when it touches down, with a box round each. Each move
    // tests the line it travelled since the last one (a quick swipe misses nothing), and a stroke it reaches is taken off
    // the drawing at once; nothing else is drawn again until it lifts
    function ppEraseList(g) {
        const p = S.pp, W = g.clientWidth, els = new Map(), list = [];
        const svg = g.querySelector(".cal-tl__ink");
        if (svg) svg.querySelectorAll("path[data-s]").forEach((el) => els.set(el.dataset.s, el));
        ppLive(p).forEach((s) => {
            const P = ppPts(s, W), r = 10 + (s.w * (W / s.W)) / 2;
            let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
            P.forEach(([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
            list.push({ s, P, r, b: [x0 - r, y0 - r, x1 + r, y1 + r] });
        });
        return { list, els };
    }
    const ppSegD = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0; return Math.hypot(ax + t * dx - px, ay + t * dy - py); };
    const ppTouch = (P, ax, ay, bx, by, r) => {
        if (P.length === 1) return ppSegD(P[0][0], P[0][1], ax, ay, bx, by) <= r;
        for (let i = 1; i < P.length; i++) {
            const [cx, cy] = P[i - 1], [dx, dy] = P[i];
            if (ppSegD(cx, cy, ax, ay, bx, by) <= r || ppSegD(dx, dy, ax, ay, bx, by) <= r || ppSegD(ax, ay, cx, cy, dx, dy) <= r || ppSegD(bx, by, cx, cy, dx, dy) <= r) return true;
            const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax), d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx), d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
            if (d1 * d2 < 0 && d3 * d4 < 0) return true;
        }
        return false;
    };
    // cx, cy: where the eraser is now (screen); gr: the hours' box, measured once per move
    function ppErase(cx, cy, gr) {
        const c = S.pp.cur;
        if (!c || !c.ec) return;
        gr = gr || c.g.getBoundingClientRect();
        const x = cx - gr.left, y = cy - gr.top, a = c.at || [x, y];
        c.at = [x, y];
        const lx = Math.min(a[0], x), hx = Math.max(a[0], x), ly = Math.min(a[1], y), hy = Math.max(a[1], y);
        c.ec.list = c.ec.list.filter((e) => {
            if (e.b[2] < lx || e.b[0] > hx || e.b[3] < ly || e.b[1] > hy || !ppTouch(e.P, a[0], a[1], x, y, e.r)) return true;
            c.gone.push(e.s);
            const el = c.ec.els.get(e.s.id);
            if (el) el.remove();
            return false;
        });
    }
    function ppMove(e) {
        const p = S && S.pp;
        if (!p) return;
        if (p.pan && e.pointerId === p.pan.id) {
            const dy = p.pan.y - e.clientY, sc = p.pan.sc, before = sc.scrollTop;
            sc.scrollTop += dy;
            const left = dy - (sc.scrollTop - before); // at the top or end of the hours, the page scrolls on
            if (Math.abs(left) > 0.5) window.scrollBy({ top: left, behavior: "instant" });
            p.pan.y = e.clientY;
            p.pan.v.push([performance.now(), e.clientY]);
            if (p.pan.v.length > 6) p.pan.v.shift();
            return;
        }
        const c = p.cur;
        if (!c || e.pointerId !== c.id) return;
        if (e.cancelable) e.preventDefault();
        const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        if (c.erase) { const gr = c.g.getBoundingClientRect(); (list.length ? list : [e]).forEach((x) => ppErase(x.clientX, x.clientY, gr)); return; }
        (list.length ? list : [e]).forEach((x) => ppAdd(x.clientX, x.clientY));
        ppPaint();
    }
    function ppUp(e, cancel) {
        const p = S && S.pp;
        if (!p) return;
        if (p.pan && e.pointerId === p.pan.id) {
            // a flick goes on a little and slows down, like scrolling the hours with no pen
            const pan = p.pan, v = pan.v, now = performance.now(), a = v.find((q) => now - q[0] < 90) || v[v.length - 1];
            p.pan = null;
            let vel = a && now - a[0] > 5 ? (a[1] - e.clientY) / (now - a[0]) : 0; // px per ms
            if (!cancel && Math.abs(vel) > 0.25 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
                let t0 = now;
                const step = (t) => { const dt = Math.min(32, t - t0); t0 = t; pan.sc.scrollTop += vel * dt; vel *= Math.pow(0.95, dt / 16); p.fling = Math.abs(vel) > 0.02 && pan.sc.isConnected ? requestAnimationFrame(step) : 0; };
                p.fling = requestAnimationFrame(step);
            }
            if (p.redraw) { p.redraw = false; tlDraw(); }
            return;
        }
        const c = p.cur;
        if (!c || e.pointerId !== c.id) return;
        p.cur = null;
        if (c.raf) cancelAnimationFrame(c.raf);
        const k = p.k;
        if (c.erase) {
            if (!c.gone.length) return;
            const ids = new Set(c.gone.map((s) => s.id)), t = Date.now();
            p.d.s = p.d.s.map((s) => (ids.has(s.id) ? { id: s.id, t, del: 1 } : s));
            ppHasInk(p);
            ppUndoPush(p, { t: "del", ss: c.gone });
            ppSave(p, (d) => { d.s = d.s.map((s) => (ids.has(s.id) ? { id: s.id, t, del: 1 } : s)); });
            if (p.redraw) { p.redraw = false; tlDraw(); }
            return;
        }
        if (cancel || !c.pts.length) { if (c.live) c.live.remove(); if (p.redraw) { p.redraw = false; tlDraw(); } return; }
        const s = c.s, flat = [];
        c.pts.forEach(([x, y]) => { flat.push(Math.round(x * 2), Math.round((y - c.y0) * 2)); });
        s.p = flat;
        let b = [Infinity, Infinity, -Infinity, -Infinity];
        c.pts.forEach(([x, y]) => { b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; });
        if (p.last && p.last.g === s.g) b = [Math.min(b[0], p.last.box[0]), Math.min(b[1], p.last.box[1]), Math.max(b[2], p.last.box[2]), Math.max(b[3], p.last.box[3])];
        p.last = { at: Date.now(), g: s.g, a: s.a, W: s.W, h: !!s.h, box: b, k };
        p.d.s.push(s);
        // the live path is swapped for the stroke as it is kept (drawing every stroke of the day again on each pen-up was slow)
        if (c.live && c.live.isConnected) { c.live.replaceWith(ppSvgEl(s, s.W)); ppHasInk(p); } else ppRender();
        ppUndoPush(p, { t: "add", s });
        ppSave(p, (d) => { d.s = d.s.filter((x) => x.id !== s.id); d.s.push(s); });
        if (p.redraw) { p.redraw = false; tlDraw(); }
    }
    function ppUndoPush(p, a) { a.at = Date.now(); p.undo.push(a); if (p.undo.length > 200) p.undo.shift(); p.redo = []; if (S.ink) S.ink.refresh(); }
    // one write at a time for a day, so two quick strokes never save over each other
    // Changes that come while a save is still running go together in the next one (quick strokes are one save, not a queue)
    function ppSave(p, fn) {
        (p.q || (p.q = [])).push(fn);
        if (p.qOn) return;
        p.qOn = true;
        p.chain = p.chain.then(() => { p.qOn = false; const fns = p.q.splice(0); return St().penUpdate(p.k, (d) => { fns.forEach((f) => f(d)); return d; }); }).then((res) => {
            if (!res) { toast("The writing on the plan couldn't be saved. Try again."); return; }
            if (S && S.pp === p && !p.cur) { const mine = new Map(p.d.s.map((x) => [x.id, x])); res.s.forEach((x) => { if (!mine.has(x.id)) mine.set(x.id, x); }); p.d = { v: 1, s: Array.from(mine.values()) }; }
        }).catch(() => toast("The writing on the plan couldn't be saved. Try again."));
    }
    function ppApply(p, a, back) {
        const t = Date.now();
        const add = (a.t === "add") !== back; // undoing a delete adds, undoing an add deletes
        const ss = a.t === "add" ? [a.s] : a.ss;
        const ids = new Set(ss.map((s) => s.id));
        if (add) {
            const fresh = ss.map((s) => Object.assign({}, s, { t }));
            p.d.s = p.d.s.filter((x) => !ids.has(x.id)).concat(fresh);
            ppSave(p, (d) => { d.s = d.s.filter((x) => !ids.has(x.id)).concat(fresh); });
        } else {
            p.d.s = p.d.s.map((x) => (ids.has(x.id) ? { id: x.id, t, del: 1 } : x));
            ppSave(p, (d) => { d.s = d.s.map((x) => (ids.has(x.id) ? { id: x.id, t, del: 1 } : x)); });
        }
        p.last = null;
        ppRender();
    }
    // opt.undo / opt.redo of the page pen: the plan goes first when its own last change is the newer one
    // only the plan on screen: the day page of that very day
    const ppShown = () => { const p = S && S.pp; return p && S.v === "d" && !S.fv && ymd(S.d) === p.k ? p : null; };
    function planUndo(engAt) {
        const p = ppShown();
        if (!p || !p.d || p.cur || !p.undo.length || p.undo[p.undo.length - 1].at < engAt) return false;
        const a = p.undo.pop();
        ppApply(p, a, true);
        a.un = Date.now();
        p.redo.push(a);
        return true;
    }
    function planRedo(engUn) {
        const p = ppShown();
        if (!p || !p.d || p.cur || !p.redo.length || p.redo[p.redo.length - 1].un < engUn) return false;
        const a = p.redo.pop();
        ppApply(p, a, false);
        a.at = Date.now();
        p.undo.push(a);
        return true;
    }
    const planCan = (w) => { const p = ppShown(); return !!(p && (w === "undo" ? p.undo : p.redo).length); };
    // The wheel over the hours scrolls the hours while the pen is on (the pen's layer is over them)
    function ppWheel(e) {
        if (!penOn() || e.ctrlKey) return;
        const hit = ppHit(e);
        if (!hit) return;
        hit.sc.scrollTop += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        e.preventDefault();
    }
    const ppOpts = () => ({ pass: planPass, undo: planUndo, redo: planRedo, can: planCan });
    // A block's title, note, colour and times; a new block opens here with its title ready to type
    // draft: a new block not kept yet (from the week, the agenda or +); it is kept only when Save is pressed
    function bkOpen(k, id, isNew, draft) {
        if (document.querySelector(".cal-dlg")) return;
        const b = draft || bkLive(rec(k)).find((x) => x.id === id);
        if (draft) isNew = true;
        if (!b) return;
        const hhmm = (m) => (m >= 1440 ? "23:59" : p2(Math.floor(m / 60)) + ":" + p2(m % 60));
        const day = parseDay(k), BT = window.__bkTime;
        const alSet = b.al == null ? "" : AL.some((x) => x[0] === String(b.al)) ? String(b.al) : "x";
        const zones = BT ? BT.zones() : [], here = BT ? BT.here() : "";
        // the default zone (picked once, kept on this device) is used for new blocks; an existing block keeps its own.
        // My time follows the device when you travel (09:00 rings at 09:00 where you are); a named zone, even the one
        // you are in now, is a fixed moment that rings at the same instant anywhere
        const tzDef = (() => { try { const z = localStorage.getItem(TZ_DEF) || ""; return zones.includes(z) ? z : ""; } catch (e) { return ""; } })();
        const tzNow = isNew && !(draft && draft.tz) ? tzDef : b.tz || "";
        const el = dialog(isNew ? "New study block" : "Study block", `<form class="cal-bkf" novalidate>
<p class="cal-bkf__day">${esc(day ? fmt(day, { weekday: "long", day: "numeric", month: "long" }) : k)}</p>
<label class="cal-agef__l">Title<input class="nsr__in cal-bk-ti" type="text" maxlength="80" autocomplete="off" placeholder="What you will study" value="${esc(b.ti || "")}"></label>
<div class="cal-bkf__row"><label class="cal-agef__l">From<input class="nsr__in cal-bk-s" type="time" step="300" value="${hhmm(b.s)}"></label><label class="cal-agef__l">To<input class="nsr__in cal-bk-e" type="time" step="300" value="${hhmm(b.e)}"></label></div>
<label class="cal-agef__l">Time zone<select class="nsr__in cal-bk-tz"><option value="">My time (${esc(BT ? BT.city(here) : "this device")})</option>${zones.map((z) => `<option value="${esc(z)}"${tzNow === z ? " selected" : ""}>${esc(z.replace(/_/g, " "))}</option>`).join("")}</select></label>
<label class="cal-bkf__chk"><input type="checkbox" class="cal-bk-tzdef"${tzNow === tzDef ? " checked" : ""}> Use this zone for all new blocks</label>
<p class="cal-muted cal-small cal-bk-tzh" aria-live="polite"></p>
<div class="cal-tags" role="radiogroup" aria-label="Colour"><button type="button" role="radio" class="cal-tg" data-bktg="" aria-checked="${!b.tg}">None</button>${Object.keys(TAGS).map((t) => `<button type="button" role="radio" class="cal-tg" data-bktg="${t}" style="--tg:${TAGS[t][1]}" aria-checked="${b.tg === t}">${esc(TAGS[t][0])}</button>`).join("")}</div>
<fieldset class="cal-bkal"><legend>Alarm</legend>
<div class="cal-bkf__row"><label class="cal-agef__l">When<select class="nsr__in cal-bk-al">${AL.map(([v, n]) => `<option value="${v}"${alSet === v ? " selected" : ""}>${n}</option>`).join("")}</select></label><label class="cal-agef__l cal-bk-alxw"${alSet === "x" ? "" : " hidden"}>Minutes before<input class="nsr__in cal-bk-alx" type="number" inputmode="numeric" min="0" max="1440" step="1" value="${alSet === "x" ? b.al : ""}"></label></div>
<div class="cal-bkf__row cal-bkf__snd"><label class="cal-agef__l">Sound<select class="nsr__in cal-bk-snd">${(BT ? BT.sounds : [["chime", "Chime"]]).map(([v, n]) => `<option value="${v}"${(b.snd || "chime") === v ? " selected" : ""}>${n}</option>`).join("")}</select></label><button type="button" class="cal-btn2 cal-bk-play">Play</button></div>
<p class="cal-muted cal-small cal-bk-alh" aria-live="polite"></p>
</fieldset>
<p class="cal-muted cal-small cal-bkf__alhint">Rings on this device while the library is open, even in the background. To be sure it rings with the browser closed, also add it to your phone's calendar.</p>
<label class="cal-agef__l">Note<textarea class="nsr__in cal-bk-tx" rows="3" maxlength="500" placeholder="A short note (optional)">${esc(b.tx || "")}</textarea></label>
<p class="ldb__msg" role="status"></p>
<div class="cal-segs"><button type="submit" aria-pressed="true">Save</button><button type="button" class="cal-bk-ics" title="A calendar file with this block and its alarm, for your phone's calendar app">Add to phone calendar</button>${isNew ? "" : `<button type="button" class="cal-bk-del">Delete</button>`}</div></form>`, "cal-dlg--bk");
        const f = el.querySelector("form"), m = el.querySelector(".ldb__msg"), q = (c) => el.querySelector(c);
        let tg = b.tg || "";
        el.querySelectorAll("[data-bktg]").forEach((x) => x.addEventListener("click", () => { tg = x.dataset.bktg; el.querySelectorAll("[data-bktg]").forEach((y) => y.setAttribute("aria-checked", String(y === x))); }));
        const toMin = (v) => { const r2 = /^(\d{2}):(\d{2})$/.exec(v || ""); return r2 ? +r2[1] * 60 + +r2[2] : null; };
        // what is in the form now: {s, e, al (null for none), tz, snd}, or a message saying what is missing
        const read = () => {
            const s0 = toMin(q(".cal-bk-s").value);
            let e0 = toMin(q(".cal-bk-e").value);
            if (s0 == null || e0 == null) return "Pick a start and an end time.";
            if (e0 === 1439) e0 = 1440; // 23:59 stands for midnight
            if (e0 <= s0) return "The block has to end after it starts.";
            let al = q(".cal-bk-al").value;
            if (al === "x") { const n = Math.round(+q(".cal-bk-alx").value); if (q(".cal-bk-alx").value === "" || !(n >= 0 && n <= 1440)) return "Type how many minutes before (0 to 1440)."; al = n; }
            return { s: s0, e: e0, al: al === "" ? null : +al, tz: q(".cal-bk-tz").value, snd: q(".cal-bk-snd").value };
        };
        // the hints: what the zone's time is here, and when the alarm rings
        const hint = () => {
            const x = read(), tzh = q(".cal-bk-tzh"), alh = q(".cal-bk-alh");
            q(".cal-bk-alxw").hidden = q(".cal-bk-al").value !== "x";
            if (typeof x === "string" || !BT) { tzh.textContent = ""; alh.textContent = ""; return; }
            const at = BT.at(k, x.s, x.tz), loc = (t) => new Date(t).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" });
            tzh.textContent = x.tz ? hhmm(x.s) + " in " + BT.city(x.tz) + " is " + loc(at) + " your time." : "";
            alh.textContent = x.al == null ? "No alarm." : "Rings " + (x.al ? x.al + " min before, " : "at the start, ") + loc(at - x.al * 60000) + (x.tz ? " your time" : "") + ".";
        };
        ["change", "input"].forEach((t) => f.addEventListener(t, hint));
        hint();
        q(".cal-bk-play").addEventListener("click", () => { if (BT) BT.tone(q(".cal-bk-snd").value); });
        f.addEventListener("submit", (e) => {
            e.preventDefault();
            const x = read();
            if (typeof x === "string") { m.textContent = x; return; }
            const nb = { id: b.id, s: x.s, e: x.e };
            const ti = q(".cal-bk-ti").value.trim(), tx = q(".cal-bk-tx").value.trim();
            if (ti) nb.ti = ti;
            if (tx) nb.tx = tx;
            if (tg) nb.tg = tg;
            if (x.tz) nb.tz = x.tz;
            try { if (q(".cal-bk-tzdef").checked) { if (x.tz) localStorage.setItem(TZ_DEF, x.tz); else localStorage.removeItem(TZ_DEF); } else if (tzDef && x.tz === tzDef) localStorage.removeItem(TZ_DEF); } catch (e2) { /* storage off: the zone is still kept on this block */ }
            if (x.al != null) { nb.al = x.al; if (x.snd && x.snd !== "chime") nb.snd = x.snd; }
            el.__close();
            bkPut(k, nb);
            if (x.al != null) alarmAsk(() => bkIcs(k, Object.assign({}, nb, { ti: nb.ti || "", tx: nb.tx || "" })));
        });
        const del = q(".cal-bk-del");
        if (del) del.addEventListener("click", () => { el.__close(); bkDel(k, b); });
        q(".cal-bk-ics").addEventListener("click", () => {
            const x = read();
            if (typeof x === "string") { m.textContent = x; return; }
            bkIcs(k, Object.assign(x, { id: b.id, ti: q(".cal-bk-ti").value.trim(), tx: q(".cal-bk-tx").value.trim() })); // the same id each time: adding it again updates it
        });
        requestAnimationFrame(() => { const i = q(".cal-bk-ti"); if (i) i.focus(); });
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
        tdMove([{ k, id }], to, true).then((ok) => {
            if (!S) return;
            todoDraw(); drawChips();
            toast(ok ? "Moved to " + fmt(d, { weekday: "short", day: "numeric", month: "short" }) + "." : "That to-do could not be moved. Try again.");
        });
    }

    // ── Pages of a day: the first page (the day's own drawing, named pn) and more pages (pg). A page can be carried to other
    // days: the same page, the same writing, shown there too (a record {id, n, ref: the day it belongs to}), or carried
    // forward to every day after its own (ev, until end) for work that goes on for days. Its writing is kept once, at
    // /locked/calendar/d/<its own day>/<id>/, so writing on it on any day carries on the same page.
    const pgNewId = () => "p" + Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 6);
    function pagesOf(k) {
        const r = rec(k), mine = r.pg || [], seen = new Set(), out = [{ id: "", n: r.pn || "Page 1", o: k }];
        const own = (o, id) => (rec(o).pg || []).find((x) => x.id === id && !x.ref);
        mine.forEach((e) => { if (e.del || e.ref) return; seen.add(e.id); out.push({ id: e.id, n: e.n, o: k, ev: e.ev, end: e.end }); });
        const hide = new Set(mine.filter((e) => e.ref && e.del).map((e) => e.id));
        mine.forEach((e) => {
            if (!e.ref || e.del || seen.has(e.id)) return;
            const src = own(e.ref, e.id);
            if (src && src.del) return; // deleted where it belongs
            seen.add(e.id); out.push({ id: e.id, n: (src && src.n) || e.n, o: e.ref, carried: 1 });
        });
        // carried forward from an earlier day, every day until it is stopped
        S.docs.forEach((doc) => Object.keys(doc.d).sort().forEach((dk) => {
            if (dk >= k) return;
            (doc.d[dk].pg || []).forEach((e) => { if (!e.ev || e.del || e.ref || seen.has(e.id) || hide.has(e.id) || (e.end && e.end < k)) return; seen.add(e.id); out.push({ id: e.id, n: e.n, o: dk, carried: 1, every: 1 }); });
        }));
        return out;
    }
    const pageNow = (k) => { const l = pagesOf(k), id = (S.pgSel || {})[k] || ""; return l.find((p) => p.id === id) || l[0]; };
    const pagePath = (k) => { const p = pageNow(k); return p.id ? St().path("d", p.o) + p.id + "/" : St().path("d", k); };
    // Changes one day's record (any day, not only the open one)
    function updDay(k, fn) {
        const y = +k.slice(0, 4), doc = S.docs.get(y);
        const ch = (r0) => { const r = Object.assign({}, r0 || {}); r.pg = (r.pg || []).map((x) => Object.assign({}, x)); fn(r); if (!r.pg.length) delete r.pg; r.t = Date.now(); return r; };
        if (doc) doc.d[k] = ch(doc.d[k]);
        return St().update(y, (c) => { c.d[k] = ch(c.d[k]); return c; }).then((res) => { if (res && S) S.docs.set(y, res); return res; });
    }
    function pagesDraw() {
        const box = S && S.v === "d" && S.sec.querySelector(".cal-pages");
        if (!box) return;
        const k = ymd(S.d), l = pagesOf(k), cur = pageNow(k);
        const fmtK = (dk) => { const dd = parseDay(dk); return dd ? fmt(dd, { day: "numeric", month: "short" }) : dk; };
        const tab = (p) => `<button type="button" role="tab" class="cal-pg" data-pg="${esc(p.id)}" aria-selected="${p.id === cur.id}"${p.carried ? ` title="${esc((p.every ? "Carried forward every day from " : "Carried here from ") + fmtK(p.o))}"` : ""}>${p.carried ? I.move : ""}<span>${esc(p.n)}</span></button>`;
        const tmr = addD(today() > S.d ? today() : S.d, 1);
        const own = !cur.carried && cur.id, mainP = !cur.id, ev = !!(cur.every || cur.ev);
        const head = `<div class="cal-pgtabs" role="tablist" aria-label="Pages of this day">${l.map(tab).join("")}<button type="button" class="cal-pg cal-pg--add" data-a="pg-add" title="Add a page to this day">+ Page</button></div><button type="button" class="cal-pg cal-pg--more" data-a="pg-menu" aria-haspopup="true" aria-expanded="false" aria-label="This page: rename, move, delete">⋯</button>`;
        box.innerHTML = head + `
<div class="cal-pgmenu" role="group" aria-label="This page" popover="manual" hidden>
<p class="cal-pgmenu__h">${esc(cur.n)}${cur.carried ? `<small>${cur.every ? "Carried forward every day from" : "Carried here from"} ${esc(fmtK(cur.o))}. Writing on it changes it on every day it shows.</small>` : ev ? `<small>Carried forward to every day after this one${cur.end ? ", until " + esc(fmtK(cur.end)) : ""}.</small>` : ""}</p>
<button type="button" data-a="pg-ren">Rename</button>
${mainP ? `<p class="cal-muted cal-small">To carry work over to other days, add a page with + Page and carry that.</p>` : `<button type="button" data-a="pg-to" data-to="${ymd(tmr)}">Carry to ${same(tmr, addD(today(), 1)) ? "tomorrow" : esc(fmt(tmr, { weekday: "short", day: "numeric", month: "short" }))}</button><label class="cal-pgmenu__d"><span>Carry to a day</span><input type="date" class="cal-pgto" aria-label="Pick a day to carry this page to"></label>
${ev && !(cur.ev && cur.end) ? `<button type="button" data-a="pg-stop">${cur.carried ? "Stop carrying it forward after this day" : "Stop carrying it forward"}</button>` : `<button type="button" data-a="pg-ev">Carry it forward to every day</button>`}`}
${own ? `<button type="button" data-a="pg-del" class="is-danger">Delete this page</button>` : cur.carried ? `<button type="button" data-a="pg-hide">Remove from this day</button>` : ""}
</div>`;
        const inp = box.querySelector(".cal-pgto");
        if (inp) {
            const y0 = today().getFullYear();
            inp.min = (y0 - 5) + "-01-01"; inp.max = (y0 + 5) + "-12-31";
            // typing a year digit by digit fires change on the way (0002, 0020...): only a day within five years counts
            inp.addEventListener("change", () => { const d = parseDay(inp.value); if (d && Math.abs(d.getFullYear() - y0) <= 5) pgCarry(inp.value); });
        }
    }
    // A short name typed in the calendar's own dialog: the name, or null when it was closed
    function askName(title, value, ok, label) {
        return new Promise((res) => {
            if (document.querySelector(".cal-dlg")) { res(null); return; }
            let done = false;
            const el = dialog(title, `<form class="cal-namef"><input type="text" class="nsr__in" maxlength="60" aria-label="${esc(label || "Page name")}" autocomplete="off" spellcheck="false"><div class="cal-segs"><button type="submit" aria-pressed="true">${esc(ok)}</button></div></form>`, "cal-dlg--name");
            const f = el.querySelector("form"), inp = el.querySelector("input");
            inp.value = value || "";
            el.__onClose = () => { if (!done) { done = true; res(null); } };
            f.addEventListener("submit", (e) => { e.preventDefault(); const n = inp.value.replace(/\s+/g, " ").trim().slice(0, 60); if (!n) { inp.focus(); return; } done = true; res(n); el.__close(); });
            requestAnimationFrame(() => { inp.focus(); inp.select(); });
        });
    }
    function pgSelect(id) {
        const k = ymd(S.d);
        S.pgSel = Object.assign({}, S.pgSel, { [k]: id });
        draw(true);
    }
    function pgCarry(to) {
        const k = ymd(S.d), p = pageNow(k);
        if (!p.id || !parseDay(to)) return;
        if (to === p.o) { toast("That is the page's own day."); return; }
        updDay(to, (r) => { const i = r.pg.findIndex((x) => x.id === p.id); const e = { id: p.id, t: Date.now(), n: p.n, ref: p.o }; if (i >= 0) r.pg[i] = e; else r.pg.push(e); })
            .then((ok) => { if (!S) return; pagesDraw(); toast(ok ? "Carried to " + fmt(parseDay(to), { weekday: "short", day: "numeric", month: "short" }) + ". It's the same page on both days." : "That page could not be carried. Try again."); });
    }
    function pgAct(a, b) {
        const k = ymd(S.d), p = pageNow(k), m = S.sec.querySelector(".cal-pgmenu");
        if (a === "pg-menu") { pgMenu(m.hidden); return; }
        if (a === "pg-add") {
            askName("New page", "Page " + (pagesOf(k).length + 1), "Add page").then((n) => {
                if (!n || !S || ymd(S.d) !== k) return;
                if (pagesOf(k).length >= 40) { toast("A day holds up to 40 pages."); return; }
                const id = pgNewId();
                updDay(k, (r) => { r.pg.push({ id, t: Date.now(), n }); }).then((ok) => { if (!S) return; if (ok) pgSelect(id); else toast("The page could not be added. Try again."); });
            });
            return;
        }
        if (a === "pg-ren") {
            askName("Rename page", p.n, "Save").then((n) => {
                if (!n || n === p.n || !S) return;
                const done = () => { if (S) pagesDraw(); };
                if (!p.id) updDay(k, (r) => { r.pn = n; }).then(done);
                else updDay(p.o, (r) => { const e = r.pg.find((x) => x.id === p.id && !x.ref); if (e) { e.n = n; e.t = Date.now(); } }).then(done);
            });
            return;
        }
        if (a === "pg-to") { pgCarry(b.dataset.to); return; }
        if (a === "pg-ev" || a === "pg-stop") {
            const ev = a === "pg-ev";
            updDay(p.o, (r) => { const e = r.pg.find((x) => x.id === p.id && !x.ref); if (!e) return; e.t = Date.now(); if (ev) { e.ev = 1; delete e.end; } else if (k <= p.o) { delete e.ev; delete e.end; } else e.end = k; })
                .then(() => { if (!S) return; pagesDraw(); toast(ev ? "This page now shows on every day after " + fmt(parseDay(p.o), { day: "numeric", month: "short" }) + "." : k <= p.o ? "It is no longer carried forward." : "It stops being carried forward after " + fmt(parseDay(k), { day: "numeric", month: "short" }) + "."); });
            return;
        }
        if (a === "pg-hide") {
            updDay(k, (r) => { const i = r.pg.findIndex((x) => x.id === p.id); const e = { id: p.id, t: Date.now(), ref: p.o, del: 1 }; if (i >= 0) r.pg[i] = e; else r.pg.push(e); })
                .then(() => { if (S) pgSelect(""); toast("Removed from this day. It's still on " + fmt(parseDay(p.o), { day: "numeric", month: "short" }) + "."); });
            return;
        }
        if (a === "pg-del") {
            if (!p.id || p.carried) return;
            const has = S.ink && S.ink.count && S.ink.count();
            if (!window.confirm("Delete the page “" + p.n + "”" + (has ? " and everything written on it" : "") + "? It goes from every day it was carried to. This can't be undone.")) return;
            const path = St().path("d", p.o) + p.id + "/";
            updDay(k, (r) => { const i = r.pg.findIndex((x) => x.id === p.id); if (i >= 0) r.pg[i] = { id: p.id, t: Date.now(), del: 1 }; })
                .then(() => { if (St().dropInk) St().dropInk(path); if (S) pgSelect(""); toast("Page deleted."); });
        }
    }

    // ── Folders and their pages (cal:notes: f folders, n pages, tp templates). A page's drawing is at
    // /locked/calendar/n/<id>/ whichever folder it is in.
    const MAX_F = 300, MAX_N = 3000, MAX_TP = 40, MAX_PIN = 12;
    // ── Page templates: a new page can start with some headings and a paper. Only the typed text and the paper are filled
    // in, never a drawing. Your own (cal:notes tp) come after these.
    const TPLS = [
        ["", "Blank", "", ""],
        ["lecture", "Lecture notes", "Topic:\nSpeaker and date:\n\nMain ideas\n- \n\nExamples\n- \n\nQuestions to look up\n- \n\nIn my own words\n", "lines"],
        ["exam", "Exam plan", "Exam:\nDate:\n\nTopics to cover\n- \n\nPractice papers\n- \n\nWeak spots\n- \n\nThe last week\n- \n", "grid"],
        ["problem", "Problem log", "Problem:\nPattern:\n\nFirst idea\n\nWhere I got stuck\n\nWhat fixed it\n\nTime and space\n\nTry it again on:\n", "grid"],
        ["week", "Weekly plan", "Three goals this week\n1. \n2. \n3. \n\nMonday\nTuesday\nWednesday\nThursday\nFriday\nThe weekend\n\nTo look back on\n- \n", "lines"],
    ];
    // "b:<key>" is a built-in one, "u:<id>" one of yours
    function tplGet(key) {
        const k = String(key || "");
        if (k.startsWith("u:")) { const t = tplsLive().find((x) => x.id === k.slice(2)); return t ? { ti: t.ti, tx: t.tx || "", bg: t.bg || "" } : null; }
        const b = TPLS.find((x) => "b:" + x[0] === k) || TPLS[0];
        return { ti: b[1], tx: b[2], bg: b[3], blank: !b[0] };
    }
    const tplPickHtml = () => `<div class="cal-tpl"><span class="cal-agef__l" id="cal-tpl-l">Start from</span><div class="cal-tpl__l" role="radiogroup" aria-labelledby="cal-tpl-l">${TPLS.map((t, i) => `<button type="button" role="radio" class="cal-tpl__b" data-tpl="b:${t[0]}" aria-checked="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(t[1])}</button>`).join("")}${tplsLive().map((t) => `<button type="button" role="radio" class="cal-tpl__b is-mine" data-tpl="u:${esc(t.id)}" aria-checked="false" tabindex="-1" title="One of your templates">${esc(t.ti)}</button>`).join("")}</div></div>`;
    // The picker is a radio group: a tap or the arrow keys pick one
    function tplWire(box, onPick) {
        const g = box.querySelector(".cal-tpl__l");
        if (!g) return () => "b:";
        const all = () => [...g.querySelectorAll(".cal-tpl__b")];
        const pick = (b, focus) => { all().forEach((x) => { const on = x === b; x.setAttribute("aria-checked", String(on)); x.tabIndex = on ? 0 : -1; }); if (focus) b.focus(); if (onPick) onPick(b.dataset.tpl); };
        g.addEventListener("click", (e) => { const b = e.target.closest(".cal-tpl__b"); if (b) pick(b, false); });
        g.addEventListener("keydown", (e) => {
            const l = all(), i = l.indexOf(document.activeElement);
            if (i < 0) return;
            const n = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
            if (!n) return;
            e.preventDefault();
            pick(l[(i + n + l.length) % l.length], true);
        });
        return () => { const b = g.querySelector('[aria-checked="true"]'); return b ? b.dataset.tpl : "b:"; };
    }
    // A page made from a template: its text and paper, and its name for the title when the title was left as it came
    function tplFill(rec, key) {
        const t = tplGet(key);
        if (!t || t.blank) return;
        if (t.tx) rec.tx = t.tx;
        if (t.bg) rec.bg = t.bg;
    }
    // Saves this page's typed text and paper as one of your templates (the same name replaces it)
    async function tplSave(id) {
        if (S.dirty.size) await saveNow(S);
        const n = noteById(id);
        if (!n || !S) return;
        if (!(n.tx || "").trim()) { toast("Type something on this page first. A template keeps the typed text and the paper."); return; }
        const name = await askName("Save as a template", n.ti, "Save template", "Template name");
        if (!name || !S) return;
        const was = tplsLive().find((t) => sameName(t.ti, name));
        if (!was && tplsLive().length >= MAX_TP) { toast("You have " + MAX_TP + " templates, the most the calendar keeps. Delete one in Folders first."); return; }
        const tid = was ? was.id : NEW_ID("t");
        const res = await notesSet((c) => { c.tp = c.tp || []; putRec(c.tp, { id: tid, t: Date.now(), ti: name, tx: n.tx, bg: n.bg || "lines" }); });
        if (res && S) say(was ? "Template " + name + " updated." : "Saved as the template " + name + ". Pick it when you make a new page.");
    }
    async function tplDel(id) {
        const old = tplsLive().find((t) => t.id === id);
        if (!old) return null;
        const res = await notesSet((c) => { c.tp = c.tp || []; const i = c.tp.findIndex((x) => x.id === id); if (i >= 0) c.tp[i] = { id, t: Date.now(), del: 1 }; });
        return res && { old, undo: () => notesSet((c) => { c.tp = c.tp || []; putRec(c.tp, Object.assign({}, old, { t: Date.now() })); }) };
    }
    // ── Pinned folders: first in Folders, and a few as chips in the bar ──
    async function pinSet(id, on) {
        const f = folderOf(id);
        if (!f) return null;
        if (on && !f.pin && pinnedLive().length >= MAX_PIN) { toast("You can pin up to " + MAX_PIN + " folders."); return null; }
        const end = pinnedLive().reduce((m, x) => Math.max(m, x.po || 0), 0) + 1;
        return notesSet((c) => { const x = c.f.find((y) => y.id === id && !y.del); if (!x) return; x.t = Date.now(); if (on) { x.pin = 1; x.po = end; } else { delete x.pin; delete x.po; } });
    }
    // Puts the pinned folders in this order (ids), numbering them again
    function pinOrder(ids) {
        return notesSet((c) => { ids.forEach((id, i) => { const x = c.f.find((y) => y.id === id && !y.del && y.pin); if (x && x.po !== i + 1) { x.po = i + 1; x.t = Date.now(); } }); });
    }
    const sameName = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }) === 0;
    const folderNamed = (n) => foldersLive().find((f) => sameName(f.n, n)) || null;
    const say = (m, label, act) => { if (window.__toast) window.__toast(m, label, act); };
    // Its drawing goes some time after it is deleted, only if nobody brought it back meanwhile
    function dropLater(ids) {
        setTimeout(async () => {
            const doc = await St().doc("notes");
            if (!doc) return;
            ids.forEach((id) => { if (!doc.n.some((x) => x.id === id && !x.del) && St().dropInk) St().dropInk(St().path("n", id)); });
        }, 30000);
    }
    // ── Folders: shared by the whole calendar, not tied to any day. A folder holds pages; a page has a title, typed text,
    // its own paper and its own drawing (/locked/calendar/n/<id>/). They open inside the calendar, in place of the year,
    // month, week or day: #cal=f (every folder), #cal=f/<folder id> (one folder; f/none holds the pages in no folder) and
    // #cal=n/<page id> (one page). A page keeps the day it was made on (d) only so that older copies of the site still keep
    // it; it no longer puts the page on that day.
    const FV_RANK = { home: 4, f: 5, n: 6 };
    const fvHash = (fv) => (fv.k === "home" ? "#cal=f" : fv.k === "f" ? "#cal=f/" + (fv.id || "none") : "#cal=n/" + fv.id);
    const fvSame = (a, b) => !!a && !!b && a.k === b.k && (a.id || "") === (b.id || "");
    const rankOf = (v, fv) => (fv ? FV_RANK[fv.k] : RANK[v]);
    // The card that stands for a folder or a page in the view shown now (a page grows out of it, and shrinks back into it)
    const fvCell = (fv) => (fv && S && fv.k !== "home" ? S.body.querySelector(`[data-fcell="${fv.k === "n" ? "n" : "f"}:${CSS.escape(fv.id || "")}"]`) : null);
    const fvNote = () => (S && S.fv && S.fv.k === "n" ? noteById(S.fv.id) : null);
    const LOOSE = "Loose pages";
    const ago = (t) => {
        if (!t) return "";
        const m = Math.round((Date.now() - t) / 60000), d = new Date(t);
        if (m < 1) return "just now";
        if (m < 60) return plural(m, "minute") + " ago";
        if (m < 1440) return plural(Math.round(m / 60), "hour") + " ago";
        return fmt(d, d.getFullYear() === today().getFullYear() ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
    };
    const byEdit = (a, b) => (b.t || 0) - (a.t || 0);
    const folderEdited = (f) => notesIn(f.id).reduce((m, n) => Math.max(m, n.t || 0), f.t || 0);
    const hasInk = (id) => !!(S.drawn && S.drawn.has(St().path("n", id)));
    // Moves to a folder view (a folder, a page or every folder): one more entry in the tab's history, like a calendar view
    function goF(fv, how, from, plain) {
        if (!S) return;
        const was = S.fv, same = fvSame(fv, was);
        if (!same) { saveNow(S); S.fvUi = {}; }
        S.fv = fv;
        setHash(fvHash(fv), how);
        const ro = rankOf(S.v, was), rn = rankOf(S.v, fv);
        const kind = same || plain ? "" : rn > ro ? "deeper" : rn < ro ? "wider" : "next";
        return paint(kind, from, S.v, S.d, false, kind === "wider" ? () => fvCell(was) : null);
    }
    // Drawn again now with what is in memory (after a change made here)
    function fvRender(focusSel) {
        if (!S || !S.fv) return;
        if (focusSel) S.fvFocus = focusSel;
        fvDraw(false);
    }
    function fvDraw(keep) {
        const s = S, fv = s.fv, sec = s.sec, body = s.body;
        const f = fv.k === "f" && fv.id ? folderOf(fv.id) : null, n = fv.k === "n" ? noteById(fv.id) : null;
        // deleted here or on another device: back to every folder
        if ((fv.k === "f" && fv.id && !f) || (fv.k === "n" && !n)) {
            toast(s.notesBad ? "Your folders were saved under another password. Unlock with that one to open them." : fv.k === "n" ? "That page was deleted." : "That folder was deleted.");
            goF({ k: "home" }, "replace", null, true);
            return;
        }
        sec.dataset.v = fv.k === "n" ? "n" : "f";
        sec.querySelectorAll(".cal-seg [data-v]").forEach((b) => b.setAttribute("aria-selected", "false"));
        const rv = sec.querySelector('[data-a="review"]');
        if (rv) rv.hidden = true;
        sec.querySelector(".cal-title__t").textContent = fv.k === "home" ? "Folders" : fv.k === "f" ? (f ? f.n : LOOSE) : n.ti;
        sec.querySelector(".cal-today").classList.remove("is-now");
        drawChips(); tabsMark();
        const path = n ? St().path("n", n.id) : null;
        const sameView = keep && path && s.path === path && (s.ink || body.querySelector(`.cal-ntx[data-note="${CSS.escape(n.id)}"]`));
        if (sameView) { npRefresh(n); return; } // a change from elsewhere on the open page: only its parts are brought up to date
        if (keep && !path && busyTyping()) return; // typing a folder's name: drawn again after
        const was = penOn() || s.penOn;
        if (s.ink) { s.ink.cleanup(); s.ink = null; }
        if (s.dirty.size) saveNow(s);
        const vals = {}, act = document.activeElement, an = act && body.contains(act) && act.name ? act.name : "";
        if (keep) body.querySelectorAll("input[name]").forEach((i) => { vals[i.name] = i.value; });
        body.innerHTML = fv.k === "home" ? fvHomeHtml() : fv.k === "f" ? fvFolderHtml(f) : npHtml(n);
        body.querySelectorAll("input[name]").forEach((i) => { if (vals[i.name] !== undefined) i.value = vals[i.name]; });
        body.querySelectorAll(".cal-fv__newp").forEach((fm) => tplWire(fm, (key) => { const t = fm.querySelector('[name="newp"]'); if (t && !t.value.trim()) { const tg = tplGet(key); t.placeholder = tg && !tg.blank ? tg.ti : "Untitled page"; } }));
        gestReset(true);
        body.classList.remove("cal-in");
        if (!keep && !s.vt) { void body.offsetWidth; body.classList.add("cal-in"); }
        s.path = path;
        sec.dataset.shown = fvHash(fv);
        noteSetup();
        fit();
        if (n) {
            const sheet = body.querySelector(".cal-sheet");
            if (sheet && window.__ink) { s.ink = window.__ink(sheet, { path, scratch: true, unit: UNIT }); if (s.ink && was) s.ink.setOn(true); }
        }
        s.penOn = false;
        const want = s.fvFocus || (an ? `input[name="${an}"]` : "");
        s.fvFocus = null;
        const el = want && body.querySelector(want);
        if (el) { el.focus({ preventScroll: !!an }); if (el.matches(".cal-fv__form input:not([type=search])") && !an) el.select(); }
    }
    const fvCrumbs = (parts) => `<nav class="cal-crumbs" aria-label="Where you are">${parts.map((p, i) => (i === parts.length - 1 ? `<span class="cal-crumb is-here" aria-current="page">${esc(p[0])}</span>` : `<button type="button" class="cal-crumb" ${p[1]}>${esc(p[0])}</button><span class="cal-crumb__s" aria-hidden="true">›</span>`)).join("")}</nav>`;
    const fvMsg = () => `<p class="cal-fv__msg" role="status"></p>`;
    function folderCard(f) {
        const loose = !f.id, n = loose ? notesIn("").length : notesIn(f.id).length, ed = loose ? notesIn("").reduce((m, x) => Math.max(m, x.t || 0), 0) : folderEdited(f), nm = loose ? LOOSE : f.n;
        return `<li class="cal-fc${f.pin ? " is-pin" : ""}${loose ? " is-loose" : ""}"><button type="button" class="cal-fc__b" data-fv="open" data-id="${esc(f.id)}" data-fcell="f:${esc(f.id)}"><span class="cal-fc__ic" aria-hidden="true">${loose ? I.page : I.folder}</span><span class="cal-fc__n">${esc(nm)}</span><span class="cal-fc__m">${esc(plural(n, "page") + (ed ? " · " + ago(ed) : ""))}</span></button>${loose || S.notesBad ? "" : `<button type="button" class="cal-fc__pin" data-fv="pin" data-id="${esc(f.id)}" aria-pressed="${!!f.pin}" aria-label="${f.pin ? "Unpin " : "Pin "}${esc(nm)}" title="${f.pin ? "Unpin" : "Pin to the top and to the bar"}">${I.pin}</button>`}</li>`;
    }
    function pageRow(n, withFolder) {
        const f = folderOf(n.f), sn = (n.tx || "").replace(/\s+/g, " ").trim().slice(0, 120);
        const meta = [withFolder ? (f ? f.n : LOOSE) : "", "Edited " + ago(n.t), hasInk(n.id) ? "has drawing" : ""].filter(Boolean).join(" · ");
        return `<li><button type="button" class="cal-pr" data-fv="page" data-id="${esc(n.id)}" data-fcell="n:${esc(n.id)}"><span class="cal-pr__ic" aria-hidden="true">${I.page}</span><span class="cal-pr__t">${esc(n.ti)}</span>${sn ? `<span class="cal-pr__sn">${esc(sn)}${(n.tx || "").length > 120 ? "…" : ""}</span>` : ""}<span class="cal-pr__m">${esc(meta)}</span></button></li>`;
    }
    // The form for a new page: a title, what it starts from and (from every folder) which folder it goes in
    function newPageHtml(fid, home) {
        return `<form class="cal-fv__form cal-fv__newp" data-fvf="newp" data-f="${esc(fid || "")}"><label class="cal-agef__l">Title <input type="text" class="nsr__in" name="newp" maxlength="80" placeholder="Untitled page" autocomplete="off"></label>${tplPickHtml()}${home ? `<label class="cal-agef__l">Folder <select class="nsr__in" name="newpf">${noteOpts("", false)}</select></label>` : ""}${fvMsg()}<div class="cal-segs"><button type="submit" aria-pressed="true">Add page</button><button type="button" data-fv="cancel">Cancel</button></div></form>`;
    }
    function fvHomeHtml() {
        const ui = S.fvUi || {}, ro = S.notesBad, fs = foldersLive(), all = notesLive(), tps = tplsLive();
        let h = `<div class="cal-fv cal-fv--home"><div class="cal-fv__head"><div class="cal-fv__ht"><h2 class="cal-fv__h">Folders</h2><p class="cal-fv__sub">Shared by the whole calendar. Make a folder, then add pages to it.</p></div>`;
        if (!ro) h += `<div class="cal-fv__acts"><button type="button" class="cal-fv__btn" data-fv="newf" aria-expanded="${!!ui.newf}">${I.folder}<span>New folder</span></button><button type="button" class="cal-fv__btn is-main" data-fv="newp" aria-expanded="${!!ui.newp}">${I.plus}<span>New page</span></button></div>`;
        h += `</div>`;
        if (ro) h += `<p class="ldb__msg">Your folders were saved under another password. Unlock with that one to change them.</p>`;
        if (ui.newf) h += `<form class="cal-fv__form" data-fvf="newf"><label class="cal-agef__l">Folder name <input type="text" class="nsr__in" name="newf" maxlength="60" placeholder="For example Physics" autocomplete="off"></label>${fvMsg()}<div class="cal-segs"><button type="submit" aria-pressed="true">Make folder</button><button type="button" data-fv="cancel">Cancel</button></div></form>`;
        if (ui.newp) h += newPageHtml("", true);
        if (!fs.length && !all.length) {
            h += `<div class="cal-fv__empty"><span class="cal-fv__eic" aria-hidden="true">${I.folder}</span><b>No folders yet</b><p>Keep pages together by subject, course or project. A folder is not tied to any day.</p>${ro ? "" : `<button type="button" class="cal-fv__btn is-main" data-fv="newf">${I.plus}<span>Make your first folder</span></button>`}</div>`;
            return h + `</div>`;
        }
        if (fs.length + all.length > 6) h += `<input type="search" class="nsr__in cal-fv__q" name="fq" placeholder="Find a folder or page" aria-label="Find a folder or page" autocomplete="off" value="${esc(ui.q || "")}">`;
        return h + `<div class="cal-fv__res">${fvResHtml()}</div>` + (tps.length ? `<details class="cal-fv__tps"${ui.tps ? " open" : ""}><summary>Your templates <span class="cal-act__n">${tps.length}</span></summary><ul class="cal-fv__tpl">${tps.map((t) => `<li><span class="cal-fv__tpn">${I.tpl}<span>${esc(t.ti)}</span><small>${esc(((BGS.find((x) => x[0] === (t.bg || "lines")) || [0, ""])[1]) + " paper")}</small></span>${ro ? "" : `<button type="button" class="cal-td__ib" data-fv="tpdel" data-id="${esc(t.id)}" aria-label="Delete the template ${esc(t.ti)}" title="Delete">${I.del}</button>`}</li>`).join("")}</ul></details>` : "") + `</div>`;
    }
    // Every folder and the recent pages, or what matches the words typed in Find
    function fvResHtml() {
        const ui = S.fvUi || {}, fs = foldersLive(), free = notesIn(""), toks = String(ui.q || "").toLowerCase().split(/\s+/).filter(Boolean);
        if (toks.length) {
            const hit = (s) => { const l = s.toLowerCase(); return toks.every((x) => l.includes(x)); };
            const hf = fs.filter((f) => hit(f.n)), hp = notesLive().filter((n) => hit(n.ti + " " + (n.tx || ""))).sort(byEdit).slice(0, 60);
            if (!hf.length && !hp.length) return `<p class="cal-muted cal-fv__none">Nothing matches.</p>`;
            return (hf.length ? `<h3 class="cal-fv__h3">Folders</h3><ul class="cal-fv__grid">${hf.map(folderCard).join("")}</ul>` : "") + (hp.length ? `<h3 class="cal-fv__h3">Pages</h3><ul class="cal-pl">${hp.map((n) => pageRow(n, true)).join("")}</ul>` : "");
        }
        const pins = fs.filter((f) => f.pin), rest = fs.filter((f) => !f.pin), recent = notesLive().sort(byEdit).slice(0, 6);
        let h = "";
        if (pins.length) h += `<h3 class="cal-fv__h3">${I.pin}Pinned</h3><ul class="cal-fv__grid">${pins.map(folderCard).join("")}</ul>`;
        if (rest.length || free.length) h += `${pins.length ? `<h3 class="cal-fv__h3">All folders</h3>` : ""}<ul class="cal-fv__grid">${rest.map(folderCard).join("")}${free.length ? folderCard({ id: "" }) : ""}</ul>`;
        if (recent.length) h += `<h3 class="cal-fv__h3">Recent pages</h3><ul class="cal-pl">${recent.map((n) => pageRow(n, true)).join("")}</ul>`;
        return h;
    }
    function fvFolderHtml(f) {
        const ui = S.fvUi || {}, ro = S.notesBad, fid = f ? f.id : "", list = notesIn(fid).sort(byEdit), nm = f ? f.n : LOOSE;
        const pins = pinnedLive(), pi = f && f.pin ? pins.findIndex((x) => x.id === f.id) : -1;
        let h = `<div class="cal-fv">${fvCrumbs([["Folders", 'data-fv="home"'], [nm]])}<div class="cal-fv__head"><div class="cal-fv__ht"><h2 class="cal-fv__h"><span class="cal-fv__hic" aria-hidden="true">${f ? I.folder : I.page}</span>${esc(nm)}</h2><p class="cal-fv__sub">${esc(list.length ? plural(list.length, "page") : "No pages yet")}${f ? "" : ". Pages in no folder."}</p></div>`;
        if (!ro) {
            h += `<div class="cal-fv__acts">`;
            if (f) {
                if (pi >= 0 && pins.length > 1) h += `<button type="button" class="cal-fv__ib" data-fv="up" data-id="${esc(f.id)}" aria-label="Move ${esc(nm)} up the pinned folders" title="Move up the pinned folders"${pi === 0 ? " disabled" : ""}>${I.up}</button><button type="button" class="cal-fv__ib" data-fv="down" data-id="${esc(f.id)}" aria-label="Move ${esc(nm)} down the pinned folders" title="Move down the pinned folders"${pi === pins.length - 1 ? " disabled" : ""}>${I.down}</button>`;
                h += `<button type="button" class="cal-fv__btn" data-fv="pin" data-id="${esc(f.id)}" aria-pressed="${!!f.pin}">${I.pin}<span>${f.pin ? "Pinned" : "Pin"}</span></button><button type="button" class="cal-fv__btn" data-fv="ren" data-id="${esc(f.id)}" aria-expanded="${!!ui.ren}">${I.edit}<span>Rename</span></button><button type="button" class="cal-fv__btn is-danger" data-fv="del" data-id="${esc(f.id)}" aria-expanded="${!!ui.del}">${I.del}<span>Delete</span></button>`;
            }
            h += `<button type="button" class="cal-fv__btn is-main" data-fv="newp" aria-expanded="${!!ui.newp}">${I.plus}<span>New page</span></button></div>`;
        }
        h += `</div>`;
        if (f && ui.ren) h += `<form class="cal-fv__form" data-fvf="ren" data-id="${esc(f.id)}"><label class="cal-agef__l">New name <input type="text" class="nsr__in" name="ren" maxlength="60" value="${esc(f.n)}" autocomplete="off"></label>${fvMsg()}<div class="cal-segs"><button type="submit" aria-pressed="true">Save</button><button type="button" data-fv="cancel">Cancel</button></div></form>`;
        if (f && ui.del) h += `<div class="cal-fv__form cal-fv__q2" role="group" aria-label="Delete this folder"><p>Delete the folder “${esc(f.n)}”?${list.length ? " It holds " + plural(list.length, "page") + "." : ""}</p><div class="cal-segs">${list.length ? `<button type="button" data-fv="delkeep" data-id="${esc(f.id)}">Keep the pages</button><button type="button" data-fv="delall" data-id="${esc(f.id)}" class="is-danger">Delete the pages too</button>` : `<button type="button" data-fv="delkeep" data-id="${esc(f.id)}" class="is-danger">Delete</button>`}<button type="button" data-fv="cancel">Cancel</button></div>${list.length ? `<small class="cal-muted">Kept pages go to ${LOOSE}.</small>` : ""}</div>`;
        if (ui.newp) h += newPageHtml(fid, false);
        if (list.length) h += `<ul class="cal-pl">${list.map((n) => pageRow(n, false)).join("")}</ul>`;
        else if (!ui.newp) h += `<div class="cal-fv__empty"><span class="cal-fv__eic" aria-hidden="true">${I.page}</span><b>No pages in ${esc(nm)} yet</b><p>A page holds typed notes and its own paper to write and draw on.</p>${ro ? "" : `<button type="button" class="cal-fv__btn is-main" data-fv="newp">${I.plus}<span>Add the first page</span></button>`}</div>`;
        return h + `</div>`;
    }
    // One page: where it is, its title, its folder, its paper, its typed text and its drawing
    function npHtml(n) {
        const f = folderOf(n.f), ro = S.notesBad, bg = n.bg || "lines", hg = n.hg || 2;
        return `<div class="cal-npage">${fvCrumbs([["Folders", 'data-fv="home"'], [f ? f.n : LOOSE, `data-fv="open" data-id="${esc(f ? f.id : "")}"`], [n.ti]])}
<input type="text" class="cal-nti" data-note="${esc(n.id)}" maxlength="80" value="${esc(n.ti)}" aria-label="Page title" placeholder="Untitled page" autocomplete="off" spellcheck="true"${ro ? " readonly" : ""}>
<div class="cal-nmeta"><label class="cal-nmeta__f"><span class="cal-nmeta__ic" aria-hidden="true">${I.folder}</span><select class="cal-nsel" data-note="${esc(n.id)}" aria-label="Folder of this page"${ro ? " disabled" : ""}>${noteOpts(f ? f.id : "", true)}</select></label><span class="cal-nmeta__t">Edited ${esc(ago(n.t))}</span><span class="cal-saved cal-nsaved" role="status"></span></div>
<div class="cal-ntools cal-paperset"><div class="cal-segs" role="group" aria-label="Paper">${BGS.map(([b, nm]) => `<button type="button" data-bg="${b}" aria-pressed="${bg === b}">${nm}</button>`).join("")}</div><div class="cal-segs"><button type="button" data-a="taller">Add space</button><button type="button" data-a="shorter"${hg > 1 ? "" : " disabled"}>Less space</button></div>${ro ? "" : `<span class="cal-ntools__end"><button type="button" class="cal-lnk" data-a="nt-tpl" data-id="${esc(n.id)}" title="Keep this page's typed text and paper to start new pages from">${I.tpl}Save as template</button><button type="button" class="cal-lnk is-danger" data-fv="pdel" data-id="${esc(n.id)}">${I.del}Delete page</button></span>`}</div>
<textarea class="cal-ntx" data-note="${esc(n.id)}" rows="4" placeholder="Type notes here, or write with the S Pen in this box. Draw on the paper below with the Pen." aria-label="Text of the page" spellcheck="true"${ro ? " readonly" : ""}>${esc(n.tx || "")}</textarea>
<div class="cal-frame cal-frame--paper"><div class="cal-sheet cal-paper" data-bg="${bg}" style="--hg:${hg}"></div></div></div>`;
    }
    // The open page changed elsewhere (another tab or device, or its folder here): its parts follow, the pen stays
    function npRefresh(n) {
        const b = S.body, f = folderOf(n.f), a = document.activeElement;
        const cr = b.querySelector(".cal-crumbs");
        if (cr) cr.outerHTML = fvCrumbs([["Folders", 'data-fv="home"'], [f ? f.n : LOOSE, `data-fv="open" data-id="${esc(f ? f.id : "")}"`], [n.ti]]);
        const ti = b.querySelector(".cal-nti"), tx = b.querySelector(".cal-ntx"), sel = b.querySelector(".cal-nsel"), t = b.querySelector(".cal-nmeta__t");
        if (ti && a !== ti && !S.dirty.has("nt") && ti.value !== n.ti) ti.value = n.ti;
        if (tx && a !== tx && !S.dirty.has("nt") && tx.value !== (n.tx || "")) tx.value = n.tx || "";
        if (sel && a !== sel) sel.innerHTML = noteOpts(f ? f.id : "", true);
        if (t) t.textContent = "Edited " + ago(n.t);
        const p = b.querySelector(".cal-paper"), bg = n.bg || "lines", hg = n.hg || 2;
        if (p && (p.dataset.bg !== bg || p.style.getPropertyValue("--hg") !== String(hg))) { p.dataset.bg = bg; p.style.setProperty("--hg", hg); b.querySelectorAll(".cal-paperset [data-bg]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.bg === bg))); if (S.ink) S.ink.layout(); }
        S.sec.querySelector(".cal-title__t").textContent = n.ti;
    }
    const fvSay = (m) => { const p = S && S.body.querySelector(".cal-fv__msg"); if (p) p.textContent = m; else toast(m); };
    async function fvAct(a, b) {
        const id = b.dataset.id || "", ui = S.fvUi || (S.fvUi = {});
        if (a === "home") { goF({ k: "home" }, "push"); return; }
        if (a === "open") { goF({ k: "f", id }, "push", b); return; }
        if (a === "page") { goF({ k: "n", id }, "push", b); return; }
        if (a === "newf" || a === "newp" || a === "ren" || a === "del") {
            const on = !ui[a];
            S.fvUi = { q: ui.q, tps: ui.tps };
            if (on) S.fvUi[a] = true;
            fvRender(on ? (a === "del" ? ".cal-fv__q2 button" : `.cal-fv__form [name="${a}"]`) : `[data-fv="${a}"]`);
            return;
        }
        if (a === "cancel") { const was = ["newf", "newp", "ren", "del"].find((k) => ui[k]); S.fvUi = { q: ui.q, tps: ui.tps }; fvRender(was ? `.cal-fv__acts [data-fv="${was}"]` : null); return; }
        if (S.notesBad) return;
        if (a === "pin") {
            const f = folderOf(id);
            if (!f) return;
            const res = await pinSet(id, !f.pin);
            if (!res || !S) return;
            fvRender(`[data-fv="pin"][data-id="${CSS.escape(id)}"]`);
            say(f.pin ? "Unpinned " + f.n + "." : "Pinned " + f.n + ". It comes first, and in the bar.", f.pin ? "Undo" : "", f.pin ? () => { if (S) notesSet((c) => { const x = c.f.find((y) => y.id === id && !y.del); if (x) { x.pin = 1; x.po = f.po || 0; x.t = Date.now(); } }).then((r) => { if (r && S) fvRender(); }); } : null);
            return;
        }
        if (a === "up" || a === "down") {
            const ids = pinnedLive().map((f) => f.id), i = ids.indexOf(id), j = i + (a === "up" ? -1 : 1);
            if (i < 0 || j < 0 || j >= ids.length) return;
            ids.splice(j, 0, ids.splice(i, 1)[0]);
            const res = await pinOrder(ids);
            if (!res || !S) return;
            const k = ids.indexOf(id), other = a === "up" ? "down" : "up";
            fvRender(`[data-fv="${(a === "up" && k === 0) || (a === "down" && k === ids.length - 1) ? other : a}"][data-id="${CSS.escape(id)}"]`);
            return;
        }
        if (a === "tpdel") {
            const r = await tplDel(id);
            if (r && S) { S.fvUi.tps = true; fvRender(); say("Template " + r.old.ti + " deleted.", "Undo", () => { if (S) r.undo().then((x) => { if (x && S) fvRender(); }); }); }
            return;
        }
        if (a === "delkeep" || a === "delall") {
            const f = folderOf(id), gone = a === "delall" ? notesIn(id) : [];
            if (!f) return;
            // kept pages keep pointing to the folder, so they read as loose pages now and go back into it on Undo
            const res = await notesSet((c) => {
                const i = c.f.findIndex((x) => x.id === id); if (i >= 0) c.f[i] = { id, t: Date.now(), del: 1 };
                gone.forEach((n) => { const j = c.n.findIndex((x) => x.id === n.id); if (j >= 0) c.n[j] = { id: n.id, t: Date.now(), del: 1 }; });
            });
            if (!res || !S) return;
            goF({ k: "home" }, "replace", null, true);
            say(gone.length ? "Folder and " + plural(gone.length, "page") + " deleted." : "Folder deleted." + (notesIn("").length ? " Its pages are in " + LOOSE + "." : ""), "Undo", () => {
                if (!S) return;
                notesSet((c) => { putRec(c.f, Object.assign({}, f, { t: Date.now() })); gone.forEach((n) => putRec(c.n, Object.assign({}, n, { t: Date.now() }))); }).then((r) => { if (r && S && S.fv) fvRender(); });
            });
            if (gone.length) dropLater(gone.map((n) => n.id));
            return;
        }
        if (a === "pdel") {
            const old = noteById(id);
            if (!old) return;
            await saveNow(S);
            const res = await notesSet((c) => { const j = c.n.findIndex((x) => x.id === id); if (j >= 0) c.n[j] = { id, t: Date.now(), del: 1 }; });
            if (!res || !S) return;
            const back = folderOf(old.f) ? old.f : "";
            goF({ k: "f", id: back }, "replace", null, true);
            say("Page " + old.ti + " deleted.", "Undo", () => { if (!S) return; notesSet((c) => putRec(c.n, Object.assign({}, old, { t: Date.now() }))).then((r) => { if (r && S && S.fv) fvRender(); }); });
            dropLater([id]);
        }
    }
    async function fvSubmit(fm) {
        if (!S || S.notesBad) return;
        const kind = fm.dataset.fvf, val = (n) => ((fm.querySelector(`[name="${n}"]`) || {}).value || "").replace(/\s+/g, " ").trim();
        if (fm.__busy) return;
        if (kind === "newf") {
            const nm = val("newf").slice(0, 60);
            if (!nm) { fvSay("Give the folder a name."); fm.querySelector("input").focus(); return; }
            const was = folderNamed(nm);
            if (was) { fvSay("You already have a folder called " + was.n + "."); fm.querySelector("input").select(); return; }
            if (foldersLive().length >= MAX_F) { fvSay("You have " + MAX_F + " folders, the most the calendar keeps."); return; }
            fm.__busy = true;
            let fid = "";
            const res = await notesSet((c) => { fid = folderIn(c, nm) || ""; });
            fm.__busy = false;
            if (!res || !S || !fid) return;
            S.fvUi = {};
            goF({ k: "f", id: fid }, "push");
            say("Folder " + nm + " made. Add pages to it with New page.");
            return;
        }
        if (kind === "ren") {
            const id = fm.dataset.id, nm = val("ren").slice(0, 60), f = folderOf(id);
            if (!f) return;
            if (!nm) { fvSay("Give the folder a name."); return; }
            if (nm === f.n) { S.fvUi = {}; fvRender('[data-fv="ren"]'); return; }
            const other = folderNamed(nm);
            if (other && other.id !== id) { fvSay("You already have a folder called " + other.n + "."); return; }
            fm.__busy = true;
            const res = await notesSet((c) => { const x = c.f.find((y) => y.id === id && !y.del); if (x) { x.n = nm; x.t = Date.now(); } });
            fm.__busy = false;
            if (!res || !S) return;
            S.fvUi = {};
            fvRender('[data-fv="ren"]');
            say("Renamed to " + nm + ".");
            return;
        }
        if (kind === "newp") {
            if (notesLive().length >= MAX_N) { fvSay("You have " + MAX_N + " pages, the most the calendar keeps. Delete some first."); return; }
            const pick = fm.querySelector(".cal-tpl__b[aria-checked='true']"), tk = pick ? pick.dataset.tpl : "b:", tg = tplGet(tk);
            const sel = fm.querySelector('[name="newpf"]'), fid0 = sel ? sel.value : fm.dataset.f, fid = folderOf(fid0) ? fid0 : "";
            const typed = val("newp").slice(0, 80), ti = typed || (tg && !tg.blank ? tg.ti : "Untitled page"), id = NEW_ID("n");
            fm.__busy = true;
            const res = await notesSet((c) => { const r = { id, t: Date.now(), d: ymd(today()), f: fid, ti }; tplFill(r, tk); c.n.push(r); });
            fm.__busy = false;
            if (!res || !S) return;
            S.fvUi = {};
            S.fvFocus = typed ? ".cal-ntx" : ".cal-nti";
            goF({ k: "n", id }, "push");
        }
    }
    // Esc closes an open form first, then goes up: from a page to its folder, from a folder to every folder
    function fvEsc(typing) {
        const ui = S.fvUi || {}, open = ["newf", "newp", "ren", "del"].find((k) => ui[k]);
        if (open) { fvAct("cancel", { dataset: {} }); return true; }
        if (typing) return false;
        if (S.fv.k === "n") { const n = fvNote(); goF({ k: "f", id: n && folderOf(n.f) ? n.f : "" }, "push"); return true; }
        if (S.fv.k === "f") { goF({ k: "home" }, "push"); return true; }
        return false;
    }
    function ntAct(a, b) {
        if (a === "nt-tpl") { if (b && b.dataset.id) tplSave(b.dataset.id); return; }
        if (a === "nt-folder" && b && b.dataset.f !== undefined) goF({ k: "f", id: b.dataset.f }, "push", b);
    }
    // Makes a folder (or finds the one with that name) inside a change; null when there is no room
    function folderIn(c, name) {
        const was = c.f.find((f) => !f.del && sameName(f.n, name));
        if (was) return was.id;
        if (c.f.filter((f) => !f.del).length >= MAX_F) return null;
        const id = NEW_ID("f");
        c.f.push({ id, t: Date.now(), n: name });
        return id;
    }
    function noteOpts(sel, withNew) {
        return `<option value="">${LOOSE} (no folder)</option>${foldersLive().map((f) => `<option value="${esc(f.id)}"${f.id === sel ? " selected" : ""}>${esc(f.n)}</option>`).join("")}${withNew ? '<option value="+">New folder…</option>' : ""}`;
    }
    // The folder menu on a page
    async function noteFolder(id, value, el) {
        const n = noteById(id);
        if (!n) return;
        const put = (fid, msg) => notesSet((c) => { const x = c.n.find((e) => e.id === id && !e.del); const f2 = fid === null ? folderIn(c, msg) : fid; if (x && f2 !== null) { x.f = f2; x.t = Date.now(); } });
        await saveNow(S);
        if (value === "+") {
            const name = await askName("New folder", "", "Make folder", "Folder name");
            if (!S) return;
            if (!name) { el.value = folderOf(n.f) ? n.f : ""; return; }
            if (!folderNamed(name) && foldersLive().length >= MAX_F) { el.value = folderOf(n.f) ? n.f : ""; toast("You have " + MAX_F + " folders, the most the calendar keeps."); return; }
            const res = await put(null, name);
            if (res && S && S.fv) { npRefresh(noteById(id) || n); toast("Moved to the folder " + name + "."); }
            return;
        }
        if ((folderOf(n.f) ? n.f : "") === value) return;
        const res = await put(value);
        if (res && S && S.fv) { const nn = noteById(id); if (nn) npRefresh(nn); toast(value ? "Moved to " + (folderOf(value) || { n: "" }).n + "." : "Moved to " + LOOSE + "."); }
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
        if (e.target.matches(".cal-fv__q")) { S.fvUi.q = e.target.value; const r = S.body.querySelector(".cal-fv__res"); if (r) r.innerHTML = fvResHtml(); return; }
        const tx = e.target.matches(".cal-tx, .cal-lb"), nt = e.target.matches(".cal-ntx, .cal-nti");
        if (tx || nt) {
            S.dirty.add(tx ? "tx" : "nt");
            const sv = S.sec.querySelector(tx ? ".cal-saved" : ".cal-nsaved");
            if (sv && !(tx && S.perBad && S.v !== "d")) sv.textContent = "Saving…";
            clearTimeout(S.saveT);
            S.saveT = setTimeout(() => saveNow(S), 700);
        }
    }
    function onChange(e) {
        if (!S) return;
        if (e.target.matches(".cal-tx, .cal-lb, .cal-ntx, .cal-nti")) saveNow(S);
        else if (e.target.matches(".cal-nsel")) noteFolder(e.target.dataset.note, e.target.value, e.target);
    }
    // Saves what was typed (only what changed since the last save): the day's note and label, the note of the year, month
    // or week on screen, and the text of a note page. Which day, period or note it belongs to is read from the box itself,
    // so a save made while the view changes never lands on the wrong one.
    function saveNow(s) {
        if (!s) return;
        clearTimeout(s.saveT); s.saveT = 0;
        const dirty = new Set(s.dirty);
        s.dirty.clear();
        const out = [];
        if (dirty.has("tx")) {
            const tx = s.body.querySelector(".cal-tx");
            if (tx && tx.dataset.k) out.push(saveDay(s, tx));
            else if (tx && tx.dataset.pk) out.push(savePeriod(s, tx));
        }
        if (dirty.has("nt")) { const ta = s.body.querySelector(".cal-ntx"); if (ta) out.push(saveNoteTx(s, ta)); }
        return Promise.all(out);
    }
    const saidSaved = (s, sel) => { const sv = s.sec.querySelector(sel); if (sv && S === s) { sv.textContent = "Saved"; setTimeout(() => { if (sv.textContent === "Saved") sv.textContent = ""; }, 1600); } };
    const hxNow = (s, nt) => (s.hx && s.hx.length && nt ? s.hx.map((x) => x.slice()) : null);
    function saveDay(s, tx) {
        const lb = s.body.querySelector(".cal-lb"), k = tx.dataset.k, y = +k.slice(0, 4), doc = s.docs.get(y), cur = (doc && doc.d[k]) || {};
        const nt = tx.value, nl = lb && lb.dataset.k === k ? lb.value.trim() : cur.lb || "";
        const nh = hxNow(s, nt), hs = JSON.stringify(nh || []);
        if ((cur.tx || "") === nt && (cur.lb || "") === nl && JSON.stringify(cur.hx || []) === hs) { saidSaved(s, ".cal-saved"); return null; }
        if (doc) { doc.d[k] = Object.assign({}, cur, { tx: nt, lb: nl, t: Date.now() }); if (nh) doc.d[k].hx = nh; else delete doc.d[k].hx; }
        return St().update(y, (c) => { const r = Object.assign({}, c.d[k] || {}); if (nt) r.tx = nt; else delete r.tx; if (nl) r.lb = nl; else delete r.lb; if (nh) r.hx = nh; else delete r.hx; r.t = Date.now(); c.d[k] = r; return c; }).then((res) => {
            if (res) { s.docs.set(y, res); saidSaved(s, ".cal-saved"); if (S === s) drawChips(); }
        });
    }
    function savePeriod(s, tx) {
        const pk = tx.dataset.pk;
        if (s.perBad) return null;
        const cur = (s.per && s.per.p[pk]) || {}, nt = tx.value, nh = hxNow(s, nt);
        if ((cur.tx || "") === nt && JSON.stringify(cur.hx || []) === JSON.stringify(nh || [])) { saidSaved(s, ".cal-saved"); return null; }
        // an emptied note keeps its record (with its time), so another device's older text doesn't come back with sync
        const mk = () => { const r = { t: Date.now() }; if (nt) r.tx = nt; if (nh) r.hx = nh; return r; };
        if (s.per) s.per.p[pk] = mk();
        return St().docSet("periods", (c) => { c.p[pk] = mk(); return c; }).then((res) => {
            if (res) { s.per = res; saidSaved(s, ".cal-saved"); }
            else if (S === s) { s.per = null; toast("That note could not be saved. Try again."); }
        });
    }
    function saveNoteTx(s, ta) {
        const id = ta.dataset.note, n = s.notes && s.notes.n.find((x) => x.id === id && !x.del);
        if (!n || s.notesBad) return null;
        const v = ta.value.slice(0, 20000), tin = s.body.querySelector(`.cal-nti[data-note="${CSS.escape(id)}"]`);
        // an emptied title keeps the old one (a page always has a name)
        const ti = tin ? tin.value.replace(/\s+/g, " ").trim().slice(0, 80) || n.ti : n.ti;
        if ((n.tx || "") === v && n.ti === ti) { saidSaved(s, ".cal-nsaved"); return null; }
        const res = notesSetOn(s, (c) => { const x = c.n.find((e) => e.id === id && !e.del); if (x) { if (v) x.tx = v; else delete x.tx; delete x.hx; x.ti = ti; x.t = Date.now(); } });
        return res.then((r) => {
            if (!r) return;
            saidSaved(s, ".cal-nsaved");
            if (S === s && s.fv && s.fv.k === "n" && s.fv.id === id) { const nn = noteById(id); if (nn) { const cr = s.body.querySelector(".cal-crumb.is-here"); if (cr) cr.textContent = nn.ti; s.sec.querySelector(".cal-title__t").textContent = nn.ti; const t = s.body.querySelector(".cal-nmeta__t"); if (t) t.textContent = "Edited " + ago(nn.t); } }
        });
    }
    // notesSet for a calendar that may have closed meanwhile (the last save on the way out)
    async function notesSetOn(s, fn) {
        if (S === s) return notesSet(fn);
        return St().docSet("notes", (c) => { fn(c); return c; });
    }
    // A note's paper (lines, grid...) and its height are its own; the day's first page and its pages keep the day's
    function setPaper(fn) {
        const n = fvNote();
        if (n) return notesSet((c) => { const x = c.n.find((e) => e.id === n.id && !e.del); if (x) { fn(x); x.t = Date.now(); } });
        if (S.fv) return null;
        return setDay(fn);
    }
    const paperRec = () => (S.fv ? fvNote() || {} : rec(ymd(S.d)));

    // ── Highlighter for the typed note: [start, end, colour 1..5] ranges kept with the day (hx), drawn as marks on a layer
    // behind the transparent text box, laid out exactly like it, so the words stay a plain textarea (keyboard, S Pen
    // handwriting, spellcheck) and the colours sit under them. The colour row shows only while words are selected.
    function noteSetup() {
        const ta = S.body.querySelector(".cal-tx");
        if (!ta) { S.hx = []; return; }
        const r = ta.dataset.pk ? perRec(ta.dataset.pk) : rec(ymd(S.d));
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
        if (ta.readOnly) return;
        S.dirty.add("tx");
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
        const el = dialog("Search the calendar", `<input type="search" class="nsr__in" placeholder="Search notes, folders and labels" aria-label="Search the calendar" autocomplete="off" spellcheck="false"><p class="ldb__msg" role="status">Opening your notes...</p><ul class="nsr__list cal-res"></ul>`);
        const input = el.querySelector("input"), list = el.querySelector("ul"), m = el.querySelector(".ldb__msg");
        input.focus();
        const items = [];
        for (const y of St().years()) {
            const doc = await St().read(y);
            Object.keys(doc.d).forEach((k) => { const r = doc.d[k]; const td = (r.td || []).filter((x) => !x.del && !x.mv).map((x) => x.x).join("\n"); if (r.tx || r.lb || r.tg || td) items.push({ k, go: "d/" + k, text: [r.tx || "", td].filter(Boolean).join("\n"), lb: r.lb || "", tg: r.tg || "" }); });
        }
        if (!S || !el.isConnected) return;
        await sharedLoad();
        if (!S || !el.isConnected) return;
        // notes of a year, month or week, and notes in folders
        if (S.per) Object.keys(S.per.p).forEach((pk) => { const r = S.per.p[pk]; if (!r.tx) return; const [v, key] = pk.split("/"); const d0 = v === "y" ? new Date(+key, 0, 1) : v === "m" ? parseDay(key + "-01") : parseDay(key); if (!d0) return; items.push({ k: ymd(d0), go: pk, when: v === "y" ? key : v === "m" ? MONTH[d0.getMonth()] + " " + d0.getFullYear() : (v === "r" ? "Review of the week of " : "Week of ") + fmt(d0, { day: "numeric", month: "short", year: "numeric" }), text: r.tx, lb: "", tg: "" }); });
        notesLive().forEach((n) => { const f = folderOf(n.f); items.push({ k: ymd(new Date(n.t || Date.now())), go: "n/" + n.id, when: n.ti, text: n.ti + (n.tx ? "\n" + n.tx : ""), lb: f ? f.n : LOOSE, tg: "" }); });
        foldersLive().forEach((f) => items.push({ k: ymd(new Date(f.t || Date.now())), go: "f/" + f.id, when: "Folder", text: f.n, lb: plural(notesIn(f.id).length, "page"), tg: "" }));
        items.sort((a, b) => (a.k < b.k ? 1 : -1));
        const draw2 = () => {
            const toks = input.value.toLowerCase().split(/\s+/).filter(Boolean);
            if (!toks.length) { list.innerHTML = ""; m.textContent = items.length ? plural(items.length, "place") + " with notes. Type a word." : "No notes yet. Notes you type or turn from writing show up here."; return; }
            const hits = items.filter((it) => { const hay = (it.text + " " + it.lb + " " + (it.tg ? TAGS[it.tg][0] : "")).toLowerCase(); return toks.every((x) => hay.includes(x)); }).slice(0, 100);
            m.textContent = hits.length ? plural(hits.length, "result") + (hits.length === 100 ? " (the first 100)" : "") : "Nothing found.";
            list.innerHTML = hits.map((it) => { const low = it.text.toLowerCase(), i = Math.max(0, low.indexOf(toks[0]) - 50), sn = (i ? "…" : "") + it.text.slice(i, i + 180) + (it.text.length > i + 180 ? "…" : ""); return `<li><a href="#cal=${esc(it.go)}" data-go2="${esc(it.go)}"><span class="nsr__k">${esc(it.when || fmt(parseDay(it.k), { weekday: "short", day: "numeric", month: "short", year: "numeric" }))}</span>${it.lb || it.tg ? ` <span class="nsr__p">${esc(it.lb || TAGS[it.tg][0])}</span>` : ""}<span class="nsr__t">${mark(sn, toks)}</span></a></li>`; }).join("");
        };
        input.addEventListener("input", draw2);
        list.addEventListener("click", (e) => {
            const a = e.target.closest("[data-go2]");
            if (!a || !S) return;
            e.preventDefault(); el.__close();
            const g = a.dataset.go2;
            if (g.startsWith("n/")) { goF({ k: "n", id: g.slice(2) }, "push"); return; }
            if (g.startsWith("f/")) { goF({ k: "f", id: g.slice(2) }, "push"); return; }
            const w = fromHash("#cal=" + g);
            if (w) go(w.v, w.d, "push");
        });
        draw2();
    }
    const mark = (t, toks) => { let h = esc(t); toks.forEach((x) => { h = h.replace(new RegExp("(" + esc(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi"), "\u0001$1\u0002"); }); return h.replace(/\u0001/g, "<mark>").replace(/\u0002/g, "</mark>"); };
    function dialog(title, inner, cls) {
        const prev = document.activeElement;
        // the layers code puts its back-gesture entry on top for this dialog: remember our own state under it
        if (S && history.state && typeof history.state === "object" && !history.state.__lg) S.hst = Object.assign({}, history.state);
        const el = document.createElement("div");
        el.className = "kb-help ldb cal-dlg" + (cls ? " " + cls : "");
        el.innerHTML = `<div class="pal__scrim"></div><div class="kb-help__box ldb__box" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><div class="kb-help__head"><h2>${esc(title)}</h2><button type="button" class="fc__x" aria-label="Close">&times;</button></div><div class="ldb__body">${inner}</div></div>`;
        document.body.appendChild(el);
        const onKey2 = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (el.__esc && el.__esc()) return; el.__close(); } };
        el.__close = () => { el.remove(); document.removeEventListener("keydown", onKey2, true); if (el.__onClose) el.__onClose(); if (prev && prev.isConnected) prev.focus({ preventScroll: true }); };
        document.addEventListener("keydown", onKey2, true);
        el.querySelector(".pal__scrim").addEventListener("click", () => el.__close());
        el.querySelector(".fc__x").addEventListener("click", () => el.__close());
        return el;
    }

    // ── Quick add: one line in your own words ("Revise graphs tomorrow 3 to 5pm #rev", "todo hand in the form fri"),
    // read as you type and shown before it is added. A time makes a study block on that day's plan; no time makes a to-do.
    const QA_WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const QA_MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const QA_MRE = "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)";
    const qaMon = (w) => QA_MON.indexOf(w.slice(0, 3).toLowerCase());
    const QA_TAG = { exam: "exam", exams: "exam", rev: "rev", revise: "rev", revision: "rev", study: "study", rest: "rest", break: "rest", other: "other" };
    function qaParse(text, base) {
        let s = " " + String(text || "").replace(/\s+/g, " ") + " ";
        const out = { kind: "", day: null, s: null, e: null, tg: "", ti: "", dayGiven: false, timeGiven: false };
        const take = (re, fn) => { const m = re.exec(s); if (!m) return false; s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length); fn(m); return true; };
        const t0 = new Date(base.getFullYear(), base.getMonth(), base.getDate()), tdy = today();
        // what it is
        take(/^\s*(to-?do|task|remind me to)\b:?/i, () => { out.kind = "todo"; }) || take(/^\s*(block|study block|plan)\b:?/i, () => { out.kind = "block"; });
        // its colour
        take(/(^|\s)#([a-z]+)(?=\s)/i, (m) => { out.tg = QA_TAG[m[2].toLowerCase()] || ""; });
        // when: the day
        const setDay = (d) => { out.day = d; out.dayGiven = true; };
        take(/\s(?:on\s)?today(?=\s)/i, () => setDay(tdy)) ||
            take(/\s(?:on\s)?(tomorrow|tmrw?|tmr)(?=\s)/i, () => setDay(addD(tdy, 1))) ||
            take(/\s(?:on\s)?(tonight)(?=\s)/i, () => { setDay(tdy); if (out.s == null) out.night = true; }) ||
            take(/\sin\s(\d{1,3})\s(day|days|week|weeks)(?=\s)/i, (m) => setDay(addD(tdy, +m[1] * (/^w/i.test(m[2]) ? 7 : 1)))) ||
            take(/\snext\sweek(?=\s)/i, () => setDay(addD(monday(tdy), 7))) ||
            take(/\s(\d{4})-(\d{2})-(\d{2})(?=\s)/, (m) => { const d = new Date(+m[1], +m[2] - 1, +m[3]); if (!isNaN(d)) setDay(d); }) ||
            take(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, (m) => { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : tdy.getFullYear(); let d = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && d < tdy) d = new Date(y + 1, +m[2] - 1, +m[1]); if (!isNaN(d) && d.getDate() === +m[1]) setDay(d); }) ||
            take(new RegExp("\\s(?:on\\s)?(\\d{1,2})(?:st|nd|rd|th)?\\s(?:of\\s)?" + QA_MRE + "\\.?(?=\\s)", "i"), (m) => { const mi = qaMon(m[2]); let d = new Date(tdy.getFullYear(), mi, +m[1]); if (d < tdy) d = new Date(tdy.getFullYear() + 1, mi, +m[1]); setDay(d); }) ||
            take(new RegExp("\\s(?:on\\s)?" + QA_MRE + "\\.?\\s(\\d{1,2})(?:st|nd|rd|th)?(?=\\s)(?!\\s*(?:am|pm|[:.]\\d))", "i"), (m) => { const mi = qaMon(m[1]); let d = new Date(tdy.getFullYear(), mi, +m[2]); if (d < tdy) d = new Date(tdy.getFullYear() + 1, mi, +m[2]); setDay(d); }) ||
            take(/\s(?:on\s|this\s)?(next\s)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|wed|thurs|thur|thu|fri|sat)(?=\s)/i, (m) => { const w = QA_WD.indexOf(m[2].slice(0, 3).toLowerCase()); let n = (w - tdy.getDay() + 7) % 7; if (m[1] && n === 0) n = 7; setDay(addD(tdy, n)); });
        // when: the time
        const hhmm = (h, mi, ap) => { h = +h; mi = +(mi || 0); if (ap) { ap = ap.toLowerCase(); if (h === 12) h = 0; if (ap[0] === "p") h += 12; } return h * 60 + mi; };
        const range = /\s(?:from\s|at\s)?(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm|a\.m\.|p\.m\.)?\s?(?:-|–|to|till|until)\s?(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm|a\.m\.|p\.m\.)?(?=\s)/i;
        const one = /\s(?:at\s|@\s?)?(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm|a\.m\.|p\.m\.)(?=\s)|\s(?:at\s|@\s?)(\d{1,2})(?:[:.](\d{2}))?(?=\s)|\s(\d{1,2})[:.](\d{2})(?=\s)/i;
        const guess = (h, has) => (!has && +h >= 1 && +h <= 7 ? "pm" : ""); // "at 3" is most likely the afternoon
        const rm = range.exec(s), rangeOk = !!(rm && (rm[2] || rm[3] || rm[5] || rm[6] || /^\s(from|at)\s/i.test(rm[0]) || !/[a-z0-9]/i.test(s.slice(rm.index + rm[0].length)))); // "read 2 to 3 chapters" is no time, "mock exam 9 to 12" is
        if (!(rangeOk && take(range, (m) => {
            let a1 = m[3], a2 = m[6];
            if (!a1 && a2) { const e0 = hhmm(m[4], m[5], a2), s0 = hhmm(m[1], m[2], a2); a1 = s0 <= e0 ? a2 : (a2.toLowerCase()[0] === "p" ? "am" : "pm"); }
            if (!a1 && !a2) { a1 = guess(m[1], false); a2 = guess(m[4], false); if (a1 && !a2 && +m[4] >= 8 && +m[4] < 12) a2 = ""; }
            out.s = hhmm(m[1], m[2], a1); out.e = hhmm(m[4], m[5], a2 || a1);
            if (out.e <= out.s && !a2) out.e += 12 * 60;
            out.timeGiven = true;
        }))) {
            take(one, (m) => { if (m[1]) out.s = hhmm(m[1], m[2], m[3]); else if (m[4]) out.s = hhmm(m[4], m[5], guess(m[4], false)); else out.s = hhmm(m[6], m[7], ""); out.timeGiven = true; }) ||
                take(/\s(?:at\s)?(noon|midday)(?=\s)/i, () => { out.s = 720; out.timeGiven = true; }) ||
                take(/\s(?:in\sthe\s|this\s)?(morning|afternoon|evening)(?=\s)/i, (m) => { out.s = { morning: 540, afternoon: 840, evening: 1080 }[m[1].toLowerCase()]; out.timeGiven = true; });
        }
        if (out.night && out.s == null) { out.s = 1200; out.timeGiven = true; }
        // how long
        take(/\sfor\s(\d+(?:\.\d+)?)\s?(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)(?=\s)/i, (m) => { const n = +m[1] * (/^h/i.test(m[2]) ? 60 : 1); if (out.s != null && n > 0) out.e = out.s + Math.round(n); else if (n > 0) out.len = Math.round(n); out.timeGiven = out.timeGiven || n > 0; });
        if (out.s == null && out.len) out.s = 540;
        if (out.s != null && out.e == null) out.e = out.s + (out.len || 60);
        if (out.s != null) { out.s = Math.max(0, Math.min(1425, out.s)); out.e = Math.max(out.s + 15, Math.min(1440, out.e)); }
        out.ti = s.replace(/\s(on|at|from|by)\s*$/i, " ").replace(/^\s*(on|at)\s/i, " ").replace(/\s+/g, " ").trim().replace(/[,;:]$/, "");
        if (!out.day) out.day = t0;
        if (!out.kind) out.kind = out.s != null ? "block" : "todo";
        if (out.kind === "block" && out.s == null) { out.s = 540; out.e = 600; }
        return out;
    }
    function qaLine(p) {
        const d = p.day, tg = p.tg ? TAGS[p.tg][0] : "";
        const when = fmt(d, { weekday: "short", day: "numeric", month: "short" }) + (d.getFullYear() !== today().getFullYear() ? " " + d.getFullYear() : "");
        if (p.kind === "block") return { k: "Study block", t: p.ti || (tg || "Study block"), w: when + " · " + tlTime(p.s) + " to " + tlTime(p.e) + (tg ? " · " + tg : "") };
        return { k: "To-do", t: p.ti || "", w: when };
    }
    function quickOpen(seed) {
        if (document.querySelector(".cal-dlg") || !S) return;
        const base = S.v === "d" && !S.fv ? S.d : today();
        const el = dialog("Quick add", `<form class="cal-qa" novalidate><input class="nsr__in cal-qa__in" type="text" maxlength="200" autocomplete="off" enterkeyhint="done" aria-label="What and when" placeholder="Revise graphs tomorrow 3 to 5pm #rev"><div class="cal-qa__pv" aria-live="polite"></div><div class="cal-qa__ex"><span class="cal-muted cal-small">Try</span>${["Flashcards today 7pm for 30 min", "Mock exam sat 9 to 12 #exam", "todo email the tutor fri"].map((x) => `<button type="button" class="cal-tpl__b cal-qa__eg">${esc(x)}</button>`).join("")}</div><p class="cal-muted cal-small cal-qa__help">A time puts a study block on that day's plan. Without one it's a to-do. Add #exam, #rev, #study, #rest or #other for a colour.</p><div class="cal-segs"><button type="submit" class="cal-btn2 is-primary cal-qa__go" disabled>Add</button></div></form>`, "cal-qa-dlg");
        const inp = el.querySelector(".cal-qa__in"), pv = el.querySelector(".cal-qa__pv"), go = el.querySelector(".cal-qa__go");
        let cur = null;
        const show = () => {
            const v = inp.value.trim();
            cur = v ? qaParse(v, base) : null;
            go.disabled = !cur || (cur.kind === "todo" && !cur.ti);
            if (!cur) { pv.innerHTML = ""; return; }
            const l = qaLine(cur), col = cur.tg ? TAGS[cur.tg][1] : "var(--accent)";
            pv.innerHTML = `<div class="cal-qa__card${cur.kind === "todo" ? " is-todo" : ""}" style="--tg:${col}"><span class="cal-qa__k">${esc(l.k)}</span><b>${esc(l.t || "Type what it is")}</b><span>${esc(l.w)}</span></div>`;
            go.textContent = cur.kind === "todo" ? "Add to-do" : "Add block";
        };
        inp.addEventListener("input", show);
        el.querySelectorAll(".cal-qa__eg").forEach((b) => b.addEventListener("click", () => { inp.value = b.textContent; show(); inp.focus(); }));
        el.querySelector(".cal-qa").addEventListener("submit", (e) => {
            e.preventDefault();
            if (!cur || go.disabled) return;
            const p = cur, k = ymd(p.day);
            el.__close();
            qaAdd(p, k).then((ok) => {
                if (!S) return;
                if (!ok) { toast("That could not be added. Try again."); return; }
                const l = qaLine(p);
                say((p.kind === "todo" ? "To-do added to " : "Block added to ") + l.w.split(" · ")[0] + ".", S.v === "d" && ymd(S.d) === k ? "" : "Open", () => { if (S) go2(k); });
            });
        });
        if (seed) { inp.value = seed; show(); }
        requestAnimationFrame(() => inp.focus());
    }
    const go2 = (k) => go("d", parseDay(k), "push");
    // once the day page shows, bring one block of its plan into view (the plan scrolls inside itself)
    function bkFocusSoon(k, id, n) {
        setTimeout(() => {
            if (!S) return;
            const x = S.v === "d" && ymd(S.d) === k && !document.documentElement.classList.contains("cal-vt") ? S.sec.querySelector(`.cal-tl__b[data-bk="${CSS.escape(id)}"]`) : null;
            if (!x) { if ((n || 0) < 12) bkFocusSoon(k, id, (n || 0) + 1); return; }
            const sc = x.closest(".cal-tl__sc");
            if (sc) sc.scrollTop = Math.max(0, x.offsetTop - sc.clientHeight / 3);
            x.focus({ preventScroll: true });
        }, 150);
    }
    // the day may be on any year: its record is changed straight in the store
    async function qaAdd(p, k) {
        const y = +k.slice(0, 4), now = Date.now();
        const res = await St().update(y, (c) => {
            const r = Object.assign({}, c.d[k] || {});
            if (p.kind === "block") { const b = { id: bkNewId(), t: now, s: p.s, e: p.e }; if (p.ti) b.ti = p.ti.slice(0, 80); if (p.tg) b.tg = p.tg; r.bk = (r.bk || []).concat([b]); }
            else r.td = (r.td || []).concat([{ id: tdNewId(), t: now, x: p.ti.slice(0, 500), o: k }]);
            r.t = now;
            c.d[k] = r;
            return c;
        });
        if (!res) return false;
        if (S) { S.docs.set(y, res); draw(true); }
        return true;
    }

    // ── Up next: the coming two weeks in one list (exams, study blocks and open to-dos), each a tap from its day ──
    // the coming days' exams, blocks and open to-dos as list items (the years they fall in must be read first)
    function agendaHtml(days) {
        const t = today();
        const nowM = new Date().getHours() * 60 + new Date().getMinutes();
        let h = "", n = 0;
        days.forEach((d) => {
            const i = daysBetween(t, d);
            const k = ymd(d), r = rec(k), bl = bkLive(r).filter((b) => i > 0 || b.e > nowM), td = tdLive(r).filter((x) => !x.d && !x.mv);
            if (!bl.length && !td.length && r.tg !== "exam") return;
            const head = i === 0 ? "Today" : i === 1 ? "Tomorrow" : fmt(d, { weekday: "long" });
            h += `<li class="cal-ag__d"><button type="button" class="cal-ag__h" data-ag="${k}"><b>${esc(head)}</b><span>${esc(fmt(d, { day: "numeric", month: "long" }))}</span>${r.tg ? `<i class="cal-ag__tag" style="--tg:${TAGS[r.tg][1]}">${esc(r.lb || TAGS[r.tg][0])}</i>` : ""}</button><ul>`;
            bl.forEach((b) => { n++; const live = i === 0 && b.s <= nowM && b.e > nowM; h += `<li class="cal-ag__i${live ? " is-now" : ""}" style="--tg:${b.tg ? TAGS[b.tg][1] : "var(--accent)"}"><button type="button" data-ag="${k}" data-agb="${esc(b.id)}"><span class="cal-ag__t">${esc(tlTime(b.s))}<small>${esc(tlTime(b.e))}</small></span><span class="cal-ag__n">${esc(b.ti || (b.tg ? TAGS[b.tg][0] : "Study block"))}${live ? '<em>Now</em>' : ""}</span></button></li>`; });
            td.forEach((x) => { n++; h += `<li class="cal-ag__i is-td"><button type="button" data-ag="${k}"><span class="cal-ag__t" aria-hidden="true">○</span><span class="cal-ag__n">${esc(x.x)}</span></button></li>`; });
            h += `</ul></li>`;
        });
        return { h, n };
    }
    async function agendaOpen() {
        if (document.querySelector(".cal-dlg") || !S) return;
        const t = today(), days = [...Array(15)].map((_, i) => addD(t, i));
        for (const y of new Set(days.map((d) => d.getFullYear()))) await docOf(y);
        if (!S) return;
        const { h, n } = agendaHtml(days);
        const el = dialog("Up next", n || h ? `<ul class="cal-ag">${h}</ul>` : `<p class="cal-muted">Nothing planned for the next two weeks. Press N or the plus button to add a study block or a to-do.</p>`, "cal-ag-dlg");
        el.querySelector(".kb-help__box").insertAdjacentHTML("beforeend", `<div class="cal-segs cal-ag__foot"><button type="button" class="cal-btn2 cal-ag__new">${I.plus} Quick add</button></div>`);
        el.addEventListener("click", (e) => {
            const b = e.target.closest("[data-ag]");
            if (b) { const k = b.dataset.ag, id = b.dataset.agb; el.__close(); go2(k); if (id) bkFocusSoon(k, id); return; }
            if (e.target.closest(".cal-ag__new")) { el.__close(); quickOpen(); }
        });
    }
    // the next block today, for the bar: "In 20 min: Graphs" or "Now: Graphs"
    function upNext() {
        const k = ymd(today()), y = today().getFullYear(), doc = S.docs.get(y);
        if (!doc) return null;
        const m = new Date().getHours() * 60 + new Date().getMinutes();
        const l = bkLive((doc.d[k]) || {}).filter((b) => b.e > m).sort((a, b) => a.s - b.s);
        if (!l.length) return null;
        const b = l[0], name = b.ti || (b.tg ? TAGS[b.tg][0] : "Study block");
        const lead = b.s <= m ? "Now" : b.s - m <= 90 ? "In " + hm(b.s - m) : tlTime(b.s);
        return { k, b, txt: lead + ": " + name };
    }
    // ── Up next beside the week or the month on a wide screen (landscape, 1100 px and wider); cal-ul "0" hides it ──
    const ulWide = () => window.innerWidth > window.innerHeight * 1.05 && calVw() >= 1100;
    const ulOn = () => { try { return localStorage.getItem("cal-ul") !== "0"; } catch (e) { return true; } };
    async function ulDraw() {
        if (!S) return;
        const s = S, sec = s.sec;
        const want = !s.fv && (s.v === "w" || s.v === "m") && ulWide(), show = want && ulOn();
        sec.classList.toggle("ul-want", want);
        sec.classList.toggle("has-ul", show);
        const btn = sec.querySelector(".cal-ulbtn");
        if (btn) btn.setAttribute("aria-pressed", String(show));
        let ul = sec.querySelector(":scope > .cal-ul");
        if (!show) { if (ul) ul.remove(); return; }
        const t = today(), days = [...Array(15)].map((_, i) => addD(t, i));
        for (const y of new Set(days.map((d) => d.getFullYear()))) await docOf(y);
        if (S !== s || !sec.classList.contains("has-ul")) return;
        const { h, n } = agendaHtml(days);
        const html = `<div class="cal-ul__h"><div><b>Up next</b><span>The next two weeks</span></div><button type="button" class="cal-ib" data-a="ul" aria-label="Hide Up next" title="Hide Up next">${I.x}</button></div>${n || h ? `<ul class="cal-ag">${h}</ul>` : `<p class="cal-muted cal-small">Nothing planned for the next two weeks.</p>`}<button type="button" class="cal-btn2 cal-ul__new" data-a="quick">${I.plus}<span>Quick add</span></button>`;
        ul = sec.querySelector(":scope > .cal-ul");
        if (!ul) { ul = document.createElement("aside"); ul.className = "cal-ul"; ul.setAttribute("aria-label", "Up next"); sec.appendChild(ul); }
        if (ul.__h !== html) { ul.innerHTML = html; ul.__h = html; }
    }

    // ── Weather: Open-Meteo (free, no key, no account), hourly for 16 days, air quality for 5 ──
    // Where: the device's location (rounded to about 1 km before it leaves the device; looked at again every 15 minutes
    // the calendar is in use) or a city you pick. Fetched when there is no copy, the copy is over an hour old, or you have
    // moved more than 5 km; the copy is kept encrypted on this device (__wxStore) so it shows offline. Times are the
    // place's own (utc_offset_seconds). Settings in localStorage wx-set (device only): {on, unit c|f, warn, city {lat, lon, n}}.
    // Warnings are worked out from the forecast (thunderstorms, heavy rain or snow, wind gusts, heat, cold, UV, bad air);
    // they are not official alerts. Today's and tomorrow's are notified once (localStorage wx-warned).
    const WX_F = "https://api.open-meteo.com/v1/forecast", WX_A = "https://air-quality-api.open-meteo.com/v1/air-quality", WX_G = "https://geocoding-api.open-meteo.com/v1/search";
    // wx-set (plain, device only) holds only on, unit and warn; the place is kept encrypted (wx:city) and in memory
    // while unlocked (wxCityM: undefined until read, null for Where I am)
    let wxCityM;
    const wxPlain = () => { try { return Object.assign({ on: false, unit: "c", warn: true }, JSON.parse(lsGet("wx-set", "{}")) || {}); } catch (e) { return { on: false, unit: "c", warn: true }; } };
    const wxSet = () => { const o = wxPlain(); delete o.city; o.city = wxCityM || null; return o; };
    const wxSave = (o) => {
        const p = { on: !!o.on, unit: o.unit === "f" ? "f" : "c", warn: !!o.warn };
        lsSet("wx-set", JSON.stringify(p));
        wxCityM = o.city || null;
        if (window.__wxStore && window.__wxStore.setPlace) window.__wxStore.setPlace(wxCityM);
    };
    async function wxCityLoad() {
        if (wxCityM !== undefined) return;
        const old = wxPlain().city;
        if (old && isFinite(old.lat)) { wxSave(Object.assign(wxPlain(), { city: old })); return; } // an older copy kept it plain: moved
        let c = null;
        try { c = window.__wxStore && window.__wxStore.getPlace ? await window.__wxStore.getPlace() : null; } catch (e) { c = null; }
        if (wxCityM === undefined) wxCityM = c && isFinite(c.lat) && isFinite(c.lon) ? { lat: +c.lat, lon: +c.lon, n: String(c.n || "").slice(0, 80) } : null;
    }
    let WX = null, wxBusy = null, wxPosAt = 0, wxRead = false;
    const WXC = { 0: ["Clear", "☀️", "🌙"], 1: ["Mostly clear", "🌤️", "🌙"], 2: ["Partly cloudy", "⛅", "☁️"], 3: ["Cloudy", "☁️"], 45: ["Fog", "🌫️"], 48: ["Freezing fog", "🌫️"], 51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Heavy drizzle", "🌧️"], 56: ["Freezing drizzle", "🌧️"], 57: ["Freezing drizzle", "🌧️"], 61: ["Light rain", "🌦️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"], 66: ["Freezing rain", "🌧️"], 67: ["Freezing rain", "🌧️"], 71: ["Light snow", "🌨️"], 73: ["Snow", "🌨️"], 75: ["Heavy snow", "❄️"], 77: ["Snow grains", "🌨️"], 80: ["Showers", "🌦️"], 81: ["Showers", "🌧️"], 82: ["Violent showers", "⛈️"], 85: ["Snow showers", "🌨️"], 86: ["Heavy snow showers", "❄️"], 95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm with hail", "⛈️"], 99: ["Thunderstorm with heavy hail", "⛈️"] };
    const wxc = (c, night) => { const x = WXC[c] || ["", "🌡️"]; return { n: x[0], i: night && x[2] ? x[2] : x[1] }; };
    const AQI = [[50, "Good", "#16a34a"], [100, "Moderate", "#ca8a04"], [150, "Unhealthy for sensitive groups", "#ea580c"], [200, "Unhealthy", "#dc2626"], [300, "Very unhealthy", "#9333ea"], [1e9, "Hazardous", "#7f1d1d"]];
    const aqiOf = (v) => AQI.find((a) => v <= a[0]);
    const tmp = (c) => (c == null || !isFinite(c) ? "" : Math.round(wxSet().unit === "f" ? c * 9 / 5 + 32 : c) + "°");
    let wxFmt = null, wxFmtZ = "";
    const wxD = (t) => {
        const z = WX && WX.tz;
        if (z && z !== "GMT" && z !== "UTC") {
            try {
                if (wxFmtZ !== z) { wxFmt = new Intl.DateTimeFormat("en-US", { timeZone: z, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }); wxFmtZ = z; }
                const p = {};
                wxFmt.formatToParts(new Date(t * 1000)).forEach((x) => { p[x.type] = x.value; });
                return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute));
            } catch (e) { /* an unknown zone: the offset below */ }
        }
        return new Date((t + ((WX && WX.off) || 0)) * 1000);
    };
    const wxKey = (t) => { const d = wxD(t); return d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate()); };
    const wxMin = (t) => { const d = wxD(t); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
    const wxCache = new Map(); // day -> hours, made once per copy
    function wxDay(k) {
        if (!WX || !WX.d || !Array.isArray(WX.d.time)) return null;
        const D = WX.d, i = D.time.findIndex((t) => wxKey(t) === k);
        if (i < 0) return null;
        return { wc: D.weather_code[i], hi: D.temperature_2m_max[i], lo: D.temperature_2m_min[i], sr: D.sunrise[i] ? wxMin(D.sunrise[i]) : null, ss: D.sunset[i] ? wxMin(D.sunset[i]) : null, pr: D.precipitation_sum[i], pp: D.precipitation_probability_max[i], g: D.wind_gusts_10m_max[i], uv: D.uv_index_max[i] };
    }
    function wxHours(k) {
        if (!WX || !WX.h || !Array.isArray(WX.h.time)) return [];
        const ck = WX.t + "/" + k;
        if (wxCache.has(ck)) return wxCache.get(ck);
        const H = WX.h, A = WX.aq && WX.aq.h, ai = new Map(A && Array.isArray(A.time) ? A.time.map((t, i) => [t, i]) : []), out = [];
        H.time.forEach((t, i) => {
            if (wxKey(t) !== k) return;
            const j = ai.get(t);
            out.push({ t, h: Math.floor(wxMin(t) / 60), tc: H.temperature_2m[i], pp: H.precipitation_probability[i], wc: H.weather_code[i], g: H.wind_gusts_10m[i], uv: H.uv_index[i], day: H.is_day[i], aq: j != null ? A.us_aqi[j] : null });
        });
        wxCache.set(ck, out);
        return out;
    }
    // From the hour it is now at the place, 24 hours on (past midnight too); the first hour of the next day says which day
    function wxNext24() {
        if (!WX || !WX.h || !Array.isArray(WX.h.time)) return [];
        const H = WX.h, A = WX.aq && WX.aq.h, ai = new Map(A && Array.isArray(A.time) ? A.time.map((t, i) => [t, i]) : []), out = [];
        const from = Math.floor(Date.now() / 3600000) * 3600;
        let last = "";
        for (let i = 0; i < H.time.length && out.length < 24; i++) {
            const t = H.time[i];
            if (t < from) continue;
            const j = ai.get(t), key = wxKey(t), h = Math.floor(wxMin(t) / 60);
            out.push({ t, h, now: !out.length, nd: last && key !== last ? wxD(t).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" }) : "", tc: H.temperature_2m[i], pp: H.precipitation_probability[i], wc: H.weather_code[i], g: H.wind_gusts_10m[i], uv: H.uv_index[i], day: H.is_day[i], aq: j != null ? A.us_aqi[j] : null });
            last = key;
        }
        return out;
    }
    const wxHourMap = (k) => { const m = {}; if (wxSet().on) wxHours(k).forEach((x) => { m[x.h] = x; }); return m; };
    // what to look out for on a day: [kind, icon, words]
    function wxWarn(k) {
        if (!wxSet().on) return [];
        const d = wxDay(k), H = wxHours(k), out = [], at = (x) => tlTime(x.h * 60);
        if (!d) return out;
        const storm = H.find((x) => x.wc >= 95);
        if (storm || d.wc >= 95) out.push(["storm", "⛈️", "Thunderstorm" + (storm ? " from about " + at(storm) : "")]);
        if (d.pr >= 20 || H.some((x) => x.wc === 65 || x.wc === 82)) out.push(["rain", "🌧️", "Heavy rain" + (d.pr ? ", about " + Math.round(d.pr) + " mm" : "")]);
        if (H.some((x) => x.wc === 75 || x.wc === 86)) out.push(["snow", "❄️", "Heavy snow"]);
        if (d.g >= 60) out.push(["wind", "💨", "Strong wind, gusts to " + Math.round(d.g) + " km/h"]);
        if (d.hi >= 38) out.push(["heat", "🥵", "Extreme heat, up to " + tmp(d.hi)]);
        else if (d.hi >= 35) out.push(["heat", "🌡️", "Very hot, up to " + tmp(d.hi)]);
        if (d.lo <= -10) out.push(["cold", "🥶", "Severe cold, down to " + tmp(d.lo)]);
        if (d.uv >= 8) out.push(["uv", "🕶️", (d.uv >= 11 ? "Extreme" : "Very high") + " UV (" + Math.round(d.uv) + ")"]);
        const aqMax = Math.max(-1, ...H.map((x) => (x.aq == null ? -1 : x.aq)));
        if (aqMax > 150) out.push(["air", "😷", aqiOf(aqMax)[1] + " air (AQI " + Math.round(aqMax) + ")"]);
        return out;
    }
    // a day's icon and high, for the week's head, the month's cells and the agenda
    function wxMini(k, month) {
        if (!wxSet().on) return "";
        const d = wxDay(k);
        if (!d) return "";
        const c = wxc(d.wc);
        return `<span class="cal-wx__mini${month ? " cal-wx__mini--m" : ""}" title="${esc(c.n + ", " + tmp(d.hi) + " / " + tmp(d.lo) + (d.pp ? ", " + d.pp + "% rain" : ""))}"><i aria-hidden="true">${c.i}</i>${esc(tmp(d.hi))}</span>`;
    }
    function wxSunLines(k) {
        if (!wxSet().on) return "";
        const d = wxDay(k);
        if (!d || d.sr == null) return "";
        return `<i class="cal-wg__sun" style="--s:${d.sr}" title="${esc("Sunrise " + tlTime(d.sr))}" aria-hidden="true"></i><i class="cal-wg__sun is-set" style="--s:${d.ss}" title="${esc("Sunset " + tlTime(d.ss))}" aria-hidden="true"></i>`;
    }
    function wxTlSun(k) {
        if (!wxSet().on) return "";
        const d = wxDay(k);
        if (!d || d.sr == null) return "";
        const one = (m, set) => `<div class="cal-tl__sun${set ? " is-set" : ""}" style="top:${(m / 60) * TL_HH}px" aria-hidden="true"><span>${set ? "🌇 Sunset " : "🌅 Sunrise "}${esc(tlTime(m))}</span></div>`;
        return one(d.sr) + one(d.ss, true);
    }
    function wxPos() {
        return new Promise((res) => {
            if (!navigator.geolocation) { res(null); return; }
            // GPS first (a network guess can be several km out); if GPS gives no answer in time, the quicker guess
            const ok = (p) => res({ lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2), acc: Math.round(p.coords.accuracy || 0) });
            const bad = (e) => res({ err: e && e.code === 1 ? "denied" : "unavailable" });
            navigator.geolocation.getCurrentPosition(ok, (e) => {
                if (e && e.code === 1) { bad(e); return; }
                navigator.geolocation.getCurrentPosition(ok, bad, { enableHighAccuracy: false, timeout: 12000, maximumAge: 15 * 60000 });
            }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 5 * 60000 });
        });
    }
    const WX_R = "https://api.bigdatacloud.net/data/reverse-geocode-client";
    const wxTown = (j) => { if (!j || typeof j !== "object") return ""; const t = String(j.city || j.locality || j.principalSubdivision || "").trim(); return t ? t.slice(0, 60) : ""; };
    const kmTo = (a, b) => { const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
    async function getJ(u) {
        const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000);
        try { const r = await fetch(u, { signal: ac.signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); }
        finally { clearTimeout(t); }
    }
    let wxErr = "";
    function wxLoad(force) {
        if (!wxSet().on) return Promise.resolve(null);
        if (wxBusy) return wxBusy;
        wxBusy = (async () => {
            await wxCityLoad();
            const st = wxSet();
            if (!wxRead) { wxRead = true; if (!WX && window.__wxStore) { const c = await window.__wxStore.get(); if (c && c.v === 1) WX = c; } }
            let place = null;
            if (st.city && isFinite(st.city.lat)) place = { lat: +st.city.lat, lon: +st.city.lon, n: String(st.city.n || ""), src: "city" };
            else if (force || !WX || WX.src !== "gps" || Date.now() - wxPosAt > 15 * 60000) {
                const p = await wxPos();
                wxPosAt = Date.now();
                if (p && !p.err) { place = { lat: p.lat, lon: p.lon, n: WX && WX.src === "gps" && WX.n && kmTo(WX, p) <= 5 ? WX.n : "", src: "gps" }; wxErr = ""; }
                else { wxErr = p && p.err === "denied" ? "denied" : "loc"; if (WX && WX.src === "gps") place = { lat: WX.lat, lon: WX.lon, n: WX.n || "", src: "gps" }; }
            } else place = { lat: WX.lat, lon: WX.lon, n: WX.n, src: WX.src };
            if (!place) return WX;
            const moved = !WX || WX.src !== place.src || kmTo(WX, place) > 5;
            if (!force && !moved && Date.now() - WX.t < 60 * 60000) return WX;
            if (navigator.onLine === false) { if (moved && WX && WX.src !== place.src) WX = null; wxErr = wxErr || "offline"; return WX; }
            try {
                const q = `latitude=${place.lat}&longitude=${place.lon}&timezone=auto&timeformat=unixtime`;
                const [f, a, nm] = await Promise.all([
                    getJ(`${WX_F}?${q}&forecast_days=16&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code,wind_gusts_10m,uv_index,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max,uv_index_max`),
                    getJ(`${WX_A}?${q}&forecast_days=5&current=us_aqi,pm2_5,pm10&hourly=us_aqi`).catch(() => null),
                    place.src === "gps" && !place.n ? getJ(`${WX_R}?latitude=${place.lat}&longitude=${place.lon}&localityLanguage=en`).then(wxTown, () => "") : Promise.resolve(place.n),
                ]);
                if (place.src === "gps") place.n = nm || place.n || "";
                if (!f || !f.hourly || !f.daily) throw new Error("bad");
                WX = { v: 1, t: Date.now(), lat: place.lat, lon: place.lon, n: place.n, src: place.src, tz: String(f.timezone || ""), off: +f.utc_offset_seconds || 0, cur: f.current || null, h: f.hourly, d: f.daily, aq: a && a.hourly ? { cur: a.current || null, h: a.hourly } : null };
                wxCache.clear();
                if (window.__wxStore) window.__wxStore.set(WX);
                if (wxErr !== "denied") wxErr = "";
            } catch (e) { wxErr = "net"; }
            return WX;
        })().finally(() => { wxBusy = null; });
        return wxBusy;
    }
    // after each view is drawn: load if due, then show it (the view is drawn again only when the weather changed)
    let wxHooked = false;
    function wxHook() {
        if (wxHooked) return;
        wxHooked = true;
        try { St().onLock(() => { WX = null; wxRead = false; wxCityM = undefined; wxCache.clear(); wxHooked = false; }); } catch (e) { wxHooked = false; }
        if (wxHook.once) return; // the listeners once per page; only the lock hook comes back after each unlock
        wxHook.once = true;
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S) wxKick(); });
        setInterval(() => { if (S && document.visibilityState === "visible") wxKick(); }, 30 * 60000);
    }
    function wxKick() {
        if (wxSet().on) wxHook();
        if (!S || !wxSet().on) { if (S && S.v === "d") wxPaint(); return; }
        if (S.v === "d") wxPaint();
        wxLoad(false).then(() => {
            if (!S || !WX) { if (S && S.v === "d") wxPaint(); return; }
            if (WX.t !== S.wxT) { S.wxT = WX.t; wxAfter(); wxNotify(); }
            else if (S.v === "d") wxPaint();
        });
    }
    function wxAfter() {
        if (!S || S.fv) return;
        if (S.v === "d") { wxPaint(); tlDraw(); }
        else if ((S.v === "w" || S.v === "m") && !penOn() && !S.penOn && !document.querySelector(".cal-dlg")) draw(true);
    }
    const wxAgo = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : Math.round(m / 60) + " h ago"; };
    // the day's weather opens small (where, now, the warnings); More shows air quality, the sun and the hours, and is remembered
    const wxMore = () => lsGet("cal-wx-more", "") === "1";
    function wxPaint() {
        const box = S && S.v === "d" && S.body.querySelector(".cal-wx");
        if (!box) return;
        const more = wxMore();
        box.classList.toggle("is-more", more);
        const st = wxSet(), k = ymd(S.d), isToday = k === ymd(today()), past = S.d < today();
        if (!st.on) {
            box.hidden = past;
            box.innerHTML = `<button type="button" class="cal-wx__setup" data-wx="set"><span aria-hidden="true">🌤️</span><span><b>Add weather</b><small>Hourly forecast, air quality, sunrise and sunset, and warnings, for where you are.</small></span></button>`;
            return;
        }
        const d = wxDay(k), H = wxHours(k);
        const where = WX ? (WX.src === "city" ? WX.n : "My location" + (WX.n ? " · " + WX.n : isFinite(WX.lat) && isFinite(WX.lon) ? " · " + Math.abs(WX.lat).toFixed(2) + "° " + (WX.lat < 0 ? "S" : "N") + ", " + Math.abs(WX.lon).toFixed(2) + "° " + (WX.lon < 0 ? "W" : "E") : "")) : "";
        const err = wxErr === "denied" ? "Location is blocked for this site. Allow it in the browser's site settings, or pick a city." : wxErr === "loc" ? "Couldn't find where you are just now." : wxErr === "net" ? "Couldn't reach the weather service." : wxErr === "offline" ? "You're offline." : "";
        const head = `<div class="cal-wx__h"><span class="cal-wx__where">📍 ${esc(where || "Weather")}${WX ? `<small>Updated ${esc(wxAgo(WX.t))}</small>` : ""}</span>${WX ? `<button type="button" class="cal-ib cal-wx__btn cal-wx__more" data-wx="more" aria-expanded="${more}" aria-label="${more ? "Less weather" : "More weather: air, sun and the hours"}" title="${more ? "Less weather" : "More weather"}">${more ? I.up : I.down}</button>` : ""}<button type="button" class="cal-ib cal-wx__btn" data-wx="refresh" aria-label="Update the weather" title="Update the weather">${I.redo}</button><button type="button" class="cal-ib cal-wx__btn" data-wx="set" aria-label="Weather settings" title="Weather settings">${I.gear}</button></div>`;
        if (!d) {
            box.hidden = past && !!WX;
            box.innerHTML = head + `<p class="cal-muted cal-small">${esc(err || (WX ? (past ? "No weather for past days." : "The forecast reaches 16 days ahead.") : "Getting the weather…"))}</p>`;
            return;
        }
        box.hidden = false;
        const cur = isToday && WX.cur, c = wxc(cur ? cur.weather_code : d.wc, cur ? !cur.is_day : false);
        const aqNow = isToday && WX.aq && WX.aq.cur && WX.aq.cur.us_aqi != null ? WX.aq.cur.us_aqi : null;
        const aqHrs = H.map((x) => x.aq).filter((x) => x != null), aqv = aqNow != null ? aqNow : aqHrs.length ? Math.max(...aqHrs) : null, aq = aqv != null ? aqiOf(aqv) : null;
        const day = d.sr != null && d.ss != null ? d.ss - d.sr : 0;
        const warn = wxWarn(k);
        const nowH = wxD(Date.now() / 1000).getUTCHours(), hrs = isToday ? wxNext24() : H;
        box.innerHTML = head + `<div class="cal-wx__main"><span class="cal-wx__ic" aria-hidden="true">${c.i}</span><span class="cal-wx__t">${esc(tmp(cur ? cur.temperature_2m : d.hi))}</span><span class="cal-wx__d"><b>${esc(c.n)}</b><small>${cur ? esc("Feels " + tmp(cur.apparent_temperature) + " · ") : ""}H ${esc(tmp(d.hi))} L ${esc(tmp(d.lo))}${d.pp ? esc(" · " + d.pp + "% rain") : ""}</small>${cur ? `<small>${esc("Humidity " + Math.round(cur.relative_humidity_2m) + "% · Wind " + Math.round(cur.wind_speed_10m) + " km/h")}</small>` : ""}</span></div>
<div class="cal-wx__row">${aq ? `<span class="cal-wx__aq" style="--aq:${aq[2]}" title="US air quality index${aqNow != null ? ", now" : ", the day's worst hour"}"><b>AQI ${Math.round(aqv)}</b> ${esc(aq[1])}${isToday && WX.aq.cur && WX.aq.cur.pm2_5 != null ? `<small>PM2.5 ${Math.round(WX.aq.cur.pm2_5)}</small>` : ""}</span>` : ""}${d.sr != null ? `<span class="cal-wx__sun">🌅 ${esc(tlTime(d.sr))}</span><span class="cal-wx__sun">🌇 ${esc(tlTime(d.ss))}</span><span class="cal-wx__sun cal-muted">${esc(Math.floor(day / 60) + "h " + (day % 60) + "m daylight")}</span>` : ""}${d.uv != null ? `<span class="cal-wx__sun">UV ${Math.round(d.uv)}</span>` : ""}</div>
${warn.length ? `<ul class="cal-wx__warn" aria-label="Weather warnings">${warn.map((w) => `<li data-kind="${w[0]}"><span aria-hidden="true">${w[1]}</span>${esc(w[2])}</li>`).join("")}</ul><p class="cal-muted cal-small cal-wx__note">Worked out from the forecast, not an official alert.</p>` : ""}
${hrs.length ? `<div class="cal-wx__hrs" role="list" aria-label="Hour by hour">${hrs.map((x) => { const q = wxc(x.wc, !x.day), a = x.aq != null ? aqiOf(x.aq) : null; return `<div class="cal-wx__hr${x.now ? " is-now" : ""}" role="listitem" aria-label="${esc(tlTime(x.h * 60) + ", " + q.n + ", " + tmp(x.tc) + (x.pp >= 20 ? ", " + x.pp + "% rain" : "") + (a ? ", AQI " + Math.round(x.aq) : ""))}"><small>${esc(x.now ? "Now" : x.nd ? x.nd : tlTime(x.h * 60).replace(":00", ""))}</small><i aria-hidden="true">${q.i}</i><b>${esc(tmp(x.tc))}</b><small class="cal-wx__pp">${x.pp >= 20 ? "💧" + x.pp + "%" : "&nbsp;"}</small>${a ? `<span class="cal-wx__aqd" style="--aq:${a[2]}" aria-hidden="true"></span>` : ""}</div>`; }).join("")}</div>` : ""}
${err ? `<p class="cal-muted cal-small">${esc(err)} Showing the last copy.</p>` : ""}`;
        const strip = box.querySelector(".cal-wx__hrs");
        if (strip && !isToday && H.length > 8) strip.scrollLeft = (strip.scrollWidth / 24) * 7; // other days open at 07:00
    }
    // today's and tomorrow's warnings: one notification each (and a toast), the first time they are seen
    async function wxNotify() {
        const st = wxSet();
        if (!st.warn || !WX) return;
        let seen = {};
        try { seen = JSON.parse(lsGet("wx-warned", "{}")) || {}; } catch (e) { seen = {}; }
        const cut = Date.now() - 3 * 864e5;
        Object.keys(seen).forEach((x) => { if (seen[x] < cut) delete seen[x]; });
        const t = today(), fresh = [];
        [0, 1].forEach((i) => { const k = ymd(addD(t, i)); wxWarn(k).forEach((w) => { const id = k + "/" + w[0]; if (!seen[id]) { seen[id] = Date.now(); fresh.push((i ? "Tomorrow: " : "Today: ") + w[2]); } }); });
        lsSet("wx-warned", JSON.stringify(seen));
        if (!fresh.length) return;
        toast("⚠️ " + fresh.join(". ") + ".");
        try {
            if (window.Notification && Notification.permission === "granted" && navigator.serviceWorker) {
                const reg = await navigator.serviceWorker.getRegistration("/locked/");
                if (reg) reg.showNotification("Weather to watch", { body: fresh.join("\n"), tag: "cal-wx", icon: "/img/app-192.png", data: { url: "/locked/#cal=d/" + ymd(t) } });
            }
        } catch (e) { /* the toast was shown */ }
    }
    async function wxDlg() {
        if (document.querySelector(".cal-dlg")) return;
        await wxCityLoad();
        if (document.querySelector(".cal-dlg") || !S) return;
        const st = wxSet(), first = !st.on;
        const el = dialog("Weather", `<form class="cal-wxf" novalidate>
<label class="cal-wxf__sw"><input type="checkbox" class="cal-wx-on"${st.on || first ? " checked" : ""}> Show the weather in the calendar</label>
<fieldset class="cal-bkal"><legend>Place</legend>
<label class="cal-wxf__r"><input type="radio" name="wxp" value="gps"${st.city ? "" : " checked"}> <span><b>Where I am</b><small>Updates by itself when you go somewhere else</small></span></label>
<label class="cal-wxf__r"><input type="radio" name="wxp" value="city"${st.city ? " checked" : ""}> <span><b>A city</b><small class="cal-wx-cityn">${st.city ? esc(st.city.n) : "Search below"}</small></span></label>
<div class="cal-wxf__q"><input class="nsr__in cal-wx-q" type="search" placeholder="Search a city or town" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search" aria-label="Search a city or town"><button type="button" class="cal-ib cal-wx-pin" title="Keep where I am now as the place (no location needed later)">📍 Pin here</button></div>
<p class="cal-muted cal-small cal-wx-st" role="status" aria-live="polite"></p>
<ul class="cal-wxf__res" role="listbox" aria-label="Cities"></ul>
</fieldset>
<div class="cal-bkf__row"><label class="cal-agef__l">Units<select class="nsr__in cal-wx-u"><option value="c"${st.unit === "c" ? " selected" : ""}>°C</option><option value="f"${st.unit === "f" ? " selected" : ""}>°F</option></select></label><label class="cal-wxf__sw cal-wxf__warn"><input type="checkbox" class="cal-wx-w"${st.warn ? " checked" : ""}> Tell me about bad weather</label></div>
<p class="cal-muted cal-small">From Open-Meteo, free and without an account. Only the place goes there (your location rounded to about 1 km, or the city), nothing else. For Where I am, the town's name comes from BigDataCloud (free, no account), asked only when you have moved more than 5 km. The forecast is kept encrypted on this device.</p>
<p class="ldb__msg" role="status"></p>
<div class="cal-segs"><button type="submit" aria-pressed="true">Save</button></div></form>`, "cal-dlg--wx");
        const q = (c) => el.querySelector(c), m = q(".ldb__msg");
        let city = st.city || null, sT = 0, ac = null, seq = 0;
        const res = q(".cal-wxf__res"), qi = q(".cal-wx-q"), stl = q(".cal-wx-st");
        const near = WX && isFinite(WX.lat) ? WX : null; // to tell same-named places apart: how far each is from the last place
        const pick = (c) => {
            city = c;
            q(".cal-wx-cityn").textContent = city.n;
            el.querySelector('[name="wxp"][value="city"]').checked = true;
            res.innerHTML = ""; res.__l = null; qi.value = ""; stl.textContent = "";
            m.textContent = "";
        };
        // The service matches place names only: "Lyon France" finds nothing, so the words after the name are tried
        // as the country or region instead ("Lyon, France" and "Lyon France" both find Lyon)
        const ask = async (name, sig) => {
            const r = await fetch(`${WX_G}?name=${encodeURIComponent(name)}&count=10&language=en&format=json`, { signal: sig, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
            if (!r.ok) throw new Error("http " + r.status);
            const j = await r.json();
            return (j && Array.isArray(j.results) ? j.results : []).filter((c) => isFinite(c.latitude) && isFinite(c.longitude));
        };
        const fold = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        async function search(now) {
            clearTimeout(sT); sT = 0;
            const v = qi.value.trim().replace(/\s+/g, " ");
            if (v.length < 2) { res.innerHTML = ""; res.__l = null; stl.textContent = v ? "Type at least 2 letters." : ""; return; }
            const run = async () => {
                sT = 0;
                if (ac) ac.abort();
                ac = new AbortController();
                const my = ++seq, sig = ac.signal;
                stl.textContent = "Searching…";
                try {
                    const parts = v.split(/\s*,\s*/).filter(Boolean);
                    let l = await ask(parts.join(", "), sig), rest = parts.slice(1).join(" ");
                    // fewer words for the name, the rest as where it is
                    const w = parts[0].split(" ");
                    for (let n = parts.length > 1 ? w.length : w.length - 1; !l.length && n >= 1; n--) {
                        l = await ask(w.slice(0, n).join(" "), sig);
                        rest = (w.slice(n).join(" ") + " " + parts.slice(1).join(" ")).trim();
                    }
                    if (rest) {
                        const want = fold(rest).split(/\s+/).filter(Boolean);
                        const fit = l.filter((c) => { const hay = fold([c.country, c.admin1, c.admin2, c.country_code].join(" ")); return want.every((x) => hay.includes(x)); });
                        if (fit.length) l = fit;
                    }
                    if (my !== seq) return;
                    l = l.slice(0, 8);
                    res.__l = l;
                    stl.textContent = l.length ? (l.length === 1 ? "1 place. Tap it to use it." : l.length + " places. Tap the one you mean.") : "";
                    res.innerHTML = l.length ? l.map((c, i) => {
                        const far = near ? Math.round(kmTo(near, { lat: c.latitude, lon: c.longitude })) : null;
                        return `<li><button type="button" role="option" data-i="${i}">${esc(c.name)}<small>${esc([c.admin1, c.country].filter(Boolean).join(", ") + (far != null ? " · " + (far < 1 ? "here" : far.toLocaleString() + " km away") : ""))}</small></button></li>`;
                    }).join("") : `<li class="cal-muted cal-small">No place called "${esc(v)}". Check the spelling, or try the nearest town.</li>`;
                } catch (e) {
                    if (e.name === "AbortError" || my !== seq) return;
                    stl.textContent = "";
                    res.innerHTML = `<li class="cal-muted cal-small">${navigator.onLine === false ? "You're offline, so places can't be searched." : "Couldn't search just now. Try again."}</li>`;
                }
            };
            if (now) return run();
            sT = setTimeout(run, 350) || 1;
        }
        qi.addEventListener("input", () => search(false));
        // the phone's Search or Enter key searches (or, with places listed, takes the first); it never saves the form
        qi.addEventListener("keydown", (e) => {
            if (e.key !== "Enter" || e.isComposing) return;
            e.preventDefault();
            e.stopPropagation();
            if (res.__l && res.__l.length && !sT) { res.querySelector("[data-i]").click(); return; }
            search(true);
        });
        res.addEventListener("click", (e) => {
            const b = e.target.closest("[data-i]");
            if (!b || !res.__l) return;
            const c = res.__l[+b.dataset.i];
            if (!c) return;
            const where = [c.name, c.admin1 && c.admin1 !== c.name ? c.admin1 : "", c.country].filter(Boolean);
            pick({ lat: +(+c.latitude).toFixed(2), lon: +(+c.longitude).toFixed(2), n: (where.length > 2 ? [where[0], where[2]] : where).join(", ").slice(0, 80) });
        });
        // where the phone is now, kept as the place: it stays even when location is off or allowed only once
        q(".cal-wx-pin").addEventListener("click", async () => {
            const b = q(".cal-wx-pin");
            b.disabled = true; stl.textContent = "Finding where you are…";
            const p = await wxPos();
            b.disabled = false;
            if (!p || p.err) { stl.textContent = p && p.err === "denied" ? "Location is blocked for this site. Allow it in the browser's site settings, or search a place." : "Couldn't find where you are just now. Try again, or search a place."; return; }
            pick({ lat: p.lat, lon: p.lon, n: "Pinned · " + Math.abs(p.lat).toFixed(2) + "° " + (p.lat < 0 ? "S" : "N") + ", " + Math.abs(p.lon).toFixed(2) + "° " + (p.lon < 0 ? "W" : "E") });
            stl.textContent = "Pinned. Save to keep it.";
        });
        q("form").addEventListener("submit", (e) => {
            e.preventDefault();
            const useCity = el.querySelector('[name="wxp"]:checked').value === "city";
            if (useCity && !city) { m.textContent = res.__l && res.__l.length ? "Tap one of the places in the list first." : "Search for a place and tap it, or choose Where I am."; qi.focus(); return; }
            clearTimeout(sT); if (ac) ac.abort();
            const n = { on: q(".cal-wx-on").checked, unit: q(".cal-wx-u").value === "f" ? "f" : "c", warn: q(".cal-wx-w").checked };
            if (useCity) n.city = city;
            const placeChanged = JSON.stringify(n.city || null) !== JSON.stringify(st.city || null);
            wxSave(n);
            wxCache.clear();
            el.__close();
            if (!n.on) { if (window.__wxStore) window.__wxStore.clear(); WX = null; wxRead = true; if (S) { S.wxT = null; wxAfter(); } return; }
            if (S) S.wxT = null;
            wxLoad(placeChanged || first).then(() => { if (S) { S.wxT = WX && WX.t; wxAfter(); wxNotify(); } });
            if (!placeChanged && !first && S) wxAfter();
        });
    }

    // ── Voice notes on the day page: record, keep the clip on this device, and write it into the day's notes ──
    // The clip is kept encrypted in IndexedDB (__clipStore) and listed under the notes, to play or delete. Its words are
    // written out by Groq's Whisper (__aiTranscribe, the user's own key) and added to the notes with the time; that needs
    // the user's yes once (localStorage vc-ok). Up to 5 minutes a clip. A recording ends if you leave the day.
    let VC = null;
    const mmss = (s) => Math.floor(s / 60) + ":" + p2(Math.floor(s % 60));
    function vcClick(b) {
        const a = b.dataset.vc;
        if (a === "rec") { if (VC) vcStop(); else vcStart(); }
        else if (a === "play") vcPlay(b);
        else if (a === "tx") vcText(b.closest("[data-id]").dataset.id, b);
        else if (a === "del") {
            if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Delete?"; setTimeout(() => { if (b.isConnected) { b.dataset.sure = ""; b.textContent = "Delete"; } }, 3000); return; }
            const id = b.closest("[data-id]").dataset.id;
            window.__clipStore.del(id).then(() => vcDraw());
        }
    }
    async function vcStart() {
        if (!S || S.v !== "d") return;
        if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.__clipStore) { toast("This browser can't record here."); return; }
        if (lsGet("vc-ok", "") !== "1") {
            const el = dialog("Voice notes", `<p class="ldb__p">Speak and it is written into this day's notes. The recording stays on this device, encrypted, and is listed under the notes to play again.</p><p class="ldb__p">To write it out, the recording is sent to Groq with your own key (the same as the Speaking Lab). Nothing else is sent.</p><div class="cal-segs"><button type="button" class="cal-vc-ok" aria-pressed="true">Start recording</button></div>`, "cal-dlg--vc");
            el.querySelector(".cal-vc-ok").addEventListener("click", () => { lsSet("vc-ok", "1"); el.__close(); vcStart(); });
            return;
        }
        const k = ymd(S.d);
        let stream;
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
        catch (e) { toast(e && e.name === "NotAllowedError" ? "The microphone is blocked. Allow it in the browser's site settings." : "Couldn't start the microphone."); return; }
        const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
        let mr;
        try { mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48000 } : undefined); }
        catch (e) { stream.getTracks().forEach((t) => t.stop()); toast("Couldn't record here."); return; }
        const v = { mr, stream, k, chunks: [], t0: Date.now(), timer: 0 };
        VC = v;
        mr.addEventListener("dataavailable", (e) => { if (e.data && e.data.size) v.chunks.push(e.data); });
        mr.addEventListener("stop", () => vcDone(v));
        mr.start(1000);
        v.timer = setInterval(() => { vcBtn(); if (Date.now() - v.t0 >= 5 * 60000) vcStop(); }, 500);
        vcBtn();
    }
    function vcStop() {
        if (!VC) return;
        try { if (VC.mr.state !== "inactive") VC.mr.stop(); } catch (e) { vcDone(VC); }
    }
    function vcBtn() {
        const b = S && S.body.querySelector(".cal-vc__rec");
        if (!b) return;
        const on = !!VC && S.v === "d" && VC.k === ymd(S.d);
        b.setAttribute("aria-pressed", String(on));
        b.classList.toggle("is-rec", on);
        b.innerHTML = on ? `${I.stop}<span>Stop ${mmss((Date.now() - VC.t0) / 1000)}</span>` : `${I.mic}<span>Voice note</span>`;
    }
    async function vcDone(v) {
        if (v.done) return;
        v.done = true;
        clearInterval(v.timer);
        v.stream.getTracks().forEach((t) => t.stop());
        if (VC === v) VC = null;
        vcBtn();
        const dur = (Date.now() - v.t0) / 1000, blob = new Blob(v.chunks, { type: v.mr.mimeType || "audio/webm" });
        if (dur < 1 || blob.size < 1500) { toast("That was too short to keep."); return; }
        const id = await window.__clipStore.put(v.k, blob, dur);
        if (!id) { toast("Couldn't keep the recording. Unlock the library and try again."); return; }
        await vcDraw();
        vcText(id, null, blob);
    }
    // write a clip out and add it to its day's notes (from the recording just made, or again from the list)
    async function vcText(id, btn, blob) {
        const row = () => S && S.body.querySelector(`.cal-vc [data-id="${id}"]`);
        const set = (t) => { const r = row(); if (r) r.querySelector(".cal-vc__st").textContent = t; };
        if (btn) btn.disabled = true;
        set("Writing it out…");
        blob = blob || (await window.__clipStore.get(id));
        if (!blob) { set("Couldn't open this clip."); return; }
        aiReady();
        for (let i = 0; i < 30 && !window.__aiTranscribe; i++) await new Promise((r) => setTimeout(r, 100));
        const r = window.__aiTranscribe ? await window.__aiTranscribe(blob, {}) : { msg: "Speech to text isn't available here. Reload the page." };
        if (btn && btn.isConnected) btn.disabled = false;
        const text = r && r.text ? String(r.text).trim() : "";
        if (!text) {
            set(r && r.msg === "nokey" ? "Kept. Add a free Groq key (Ask AI's key button) to write clips out." : (r && r.msg) || "No words were heard.");
            const rr = row(); if (rr) rr.classList.add("needs-tx");
            return;
        }
        const clip = (await window.__clipStore.list(S ? ymd(S.d) : "")).find((x) => x.id === id);
        const when = clip ? new Date(clip.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
        const ta = S && S.v === "d" && S.body.querySelector(".cal-tx");
        const line = "🎙 " + (when ? when + ": " : "") + text;
        if (ta && clip) {
            ta.value = ta.value.replace(/\s+$/, "") + (ta.value.trim() ? "\n\n" : "") + line;
            ta.dispatchEvent(new Event("input", { bubbles: true }));
            set("Added to the notes.");
            const rr = row(); if (rr) rr.classList.remove("needs-tx");
        } else { set("Written out. Open its day to add it."); }
    }
    async function vcDraw() {
        const box = S && S.v === "d" && S.body.querySelector(".cal-vc");
        if (!box || !window.__clipStore) return;
        const k = box.dataset.k, l = await window.__clipStore.list(k);
        if (!S || !box.isConnected) return;
        box.innerHTML = l.length ? `<span class="cal-h">Voice clips</span><ul class="cal-vc__l">${l.map((x) => `<li data-id="${esc(x.id)}"><button type="button" class="cal-ib cal-vc__play" data-vc="play" aria-label="Play the clip from ${esc(new Date(x.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))}">${I.play}</button><span class="cal-vc__m"><b>${esc(new Date(x.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))}</b><small>${esc(mmss(x.dur))}</small></span><span class="cal-vc__st cal-muted cal-small"></span><button type="button" class="cal-btn2 cal-vc__tx" data-vc="tx">Write out</button><button type="button" class="cal-btn2 cal-vc__del" data-vc="del">Delete</button></li>`).join("")}</ul>` : "";
        vcBtn();
    }
    let vcAudio = null;
    async function vcPlay(b) {
        const id = b.closest("[data-id]").dataset.id;
        if (vcAudio) { const was = vcAudio.__id; vcAudio.pause(); URL.revokeObjectURL(vcAudio.src); vcAudio = null; document.querySelectorAll(".cal-vc__play.is-on").forEach((x) => { x.classList.remove("is-on"); x.innerHTML = I.play; }); if (was === id) return; }
        const blob = await window.__clipStore.get(id);
        if (!blob) { toast("Couldn't open this clip."); return; }
        const a = new Audio(URL.createObjectURL(blob));
        a.__id = id;
        vcAudio = a;
        b.classList.add("is-on");
        b.innerHTML = I.stop;
        a.addEventListener("ended", () => { b.classList.remove("is-on"); b.innerHTML = I.play; URL.revokeObjectURL(a.src); if (vcAudio === a) vcAudio = null; });
        a.play().catch(() => toast("Couldn't play this clip."));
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
        if (!S) return;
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
            m.textContent = "Read by " + r.by + ". Fix anything it got wrong, then add it to the notes.";
        });
        keys.addEventListener("click", () => { el.__close(); if (window.__aiKeys) window.__aiKeys(); });
        cp.addEventListener("click", () => { if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(() => { m.textContent = "Copied."; }, () => {}); });
        // Added to the note of what is on screen: the note page you write on, else the day's, week's, month's or year's note
        add.addEventListener("click", () => {
            const nt = S && S.body.querySelector(".cal-ntx"), tx = nt || (S && S.body.querySelector(".cal-tx"));
            if (!tx || !ta.value.trim()) return;
            if (tx.readOnly) { m.textContent = "These notes were saved under another password, so nothing can be added here."; return; }
            tx.value = (tx.value.trim() ? tx.value.replace(/\s+$/, "") + "\n\n" : "") + ta.value.trim();
            if (!nt) { hxShift(tx.value); hxDraw(); }
            S.dirty.add(nt ? "nt" : "tx");
            saveNow(S);
            el.__close();
            toast(nt ? "Added to this note." : S.v === "d" ? "Added to this day's notes." : "Added to the notes under this " + (S.v === "y" ? "year." : S.v === "m" ? "month." : "week."));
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
    function fileName() { return "calendar-" + (S.v === "y" ? "year" : S.v === "m" ? "month" : S.v === "w" ? "week" : S.v === "r" ? "review" : "day") + "-" + keyOf(S.v, S.d); }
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
