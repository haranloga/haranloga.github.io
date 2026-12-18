// The interview question bank page (/locked/questions/). components.js loads
// this file only on that page, after the page is unlocked, and calls
// window.__renderQuestions(out, json, root) with the JSON that
// scripts/question-bank.cjs locked into it (see QUESTION-BANK.md).
//
// Everything is built with DOM calls and textContent: question text, company
// and role names never go through innerHTML. Your progress (practised, nailed,
// starred) is kept by id in "qb:state" through LS, so backup and sync carry it.
// Choices about the view (section, sort) are device-only, in "qb-prefs".
//
// Coding questions can be practised. One of your NeetCode book's problems opens
// that book's page, so code, notes and re-solves stay in one place, and its
// marks are shared both ways (the newer one shows). Any other coding question
// opens a practice view here (#c=<section>/<id>) with the same code editor,
// AI help and approach notes, from components.js (window.__nc.chapter with the
// book name "questions"), saved under the question's progress id.
//
// Questions with a full answer (scripts/qb-answers.cjs, QUESTION-BANK.md "Full answers")
// open it at #a=<section>/<id>: how the interviewer asks it, the approach, the answer
// with its diagrams (full screen with pinch zoom), the spoken answer, follow-ups,
// related questions, points that score extra and mistakes to avoid. The answer's
// HTML is made by the build from answer files in the private meganotes repository
// and locked inside this page, so it is put in as HTML. Highlights, notes and Ask AI
// work on it, kept per answer (components.js window.__highlights with its own path).
(function () {
    "use strict";

    const KIND = {
        R: ["Reported", "Reported by candidates who were asked it"],
        L: ["LeetCode", "A LeetCode problem companies were reported to ask"],
        G: ["Guide", "From an interview guide for this company"],
        P: ["Practice", "A practice question for this round and role"],
    };
    const STATE_KEY = "qb:state";
    const PREF_KEY = "qb-prefs";
    const SORTS = [["best", "Best first"], ["todo", "To do first"], ["companies", "Most companies"], ["recent", "Asked most recently"], ["hard", "Hardest first"]];
    // Filters for your own marks and for answers: under All roles they also look at the round's role picks
    const MARKS = new Set(["practised", "nailed", "starred", "answered"]);
    const STATUS = [["all", "All"], ["todo", "To do"], ["practised", "Practised"], ["nailed", "Nailed"], ["starred", "Starred"], ["answered", "Answered"]];
    const DIFF = { Easy: 1, Medium: 2, Hard: 3 };
    const PROMPT = "Update the interview question bank on haranloga.github.io by following QUESTION-BANK.md";

    const store = () => (typeof LS !== "undefined" && LS && LS.getItem ? LS : window.localStorage);
    const read = (k, d) => { try { const v = store().getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
    const write = (k, v) => { try { store().setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } };
    const readPref = () => { try { return JSON.parse(localStorage.getItem(PREF_KEY) || "{}") || {}; } catch (e) { return {}; } };
    const writePref = (p) => { try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) { /* blocked */ } };
    const toast = (m) => { if (window.__toast) window.__toast(m); };

    // h("div", {class: "x", onclick: f}, child, "text", [more])
    function h(tag, props) {
        const el = document.createElement(tag);
        if (props) for (const k of Object.keys(props)) {
            const v = props[k];
            if (v == null || v === false) continue;
            if (k === "class") el.className = v;
            else if (k === "text") el.textContent = v;
            else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
            else el.setAttribute(k, v === true ? "" : String(v));
        }
        for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
        return el;
    }
    function add(el, c) {
        if (c == null || c === false) return;
        if (Array.isArray(c)) { c.forEach((x) => add(el, x)); return; }
        el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
    }
    const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const fmt = (n) => Number(n || 0).toLocaleString("en-GB");
    // A company's key: its slug ("Booking.com" -> "booking-com"), so names that differ only in capitals, spaces or punctuation
    // are one company. A name with no Latin letters or digits gets a short hash instead, so it still has a link.
    const coKey = (n) => {
        const t = String(n == null ? "" : n).replace(/\s+/g, " ").trim();
        if (!t) return "";
        const sl = slug(t);
        if (sl) return sl;
        let x = 0;
        for (const ch of t) x = (Math.imul(x, 31) + ch.codePointAt(0)) >>> 0;
        return "u-" + x.toString(36);
    };
    // A question's companies, tidied: spaces trimmed and collapsed, empty names dropped, each company once
    const coList = (a) => {
        const seen = new Set(), out = [];
        (Array.isArray(a) ? a : []).forEach((c) => {
            const n = String(c == null ? "" : c).replace(/\s+/g, " ").trim(), k = coKey(n);
            if (k && !seen.has(k)) { seen.add(k); out.push(n); }
        });
        return out;
    };
    const coIn = (arr, name) => { const k = coKey(name); return arr.some((c) => coKey(c) === k); };
    const plural = (n, w, ws) => fmt(n) + " " + (n === 1 ? w : (ws || w + "s"));
    const okUrl = (u) => typeof u === "string" && /^https?:\/\/[^\s"'<>]+$/i.test(u);
    const NC_PATH = /^\/locked\/(neetcode[a-z0-9-]*)\/(\d+-[a-z0-9-]+)\/$/; // a NeetCode book's problem page
    const LC_URL = /^https:\/\/(?:www\.)?leetcode\.com\/problems\/([a-z0-9-]+)/;
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    function monthName(s) {
        const m = /^(\d{4})-(\d{2})/.exec(String(s || ""));
        return m ? MONTHS[+m[2] - 1] + " " + m[1] : (/^\d{4}$/.test(String(s)) ? String(s) : "");
    }
    function dayName(s) {
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ""));
        return m ? +m[3] + " " + MONTHS[+m[2] - 1] + " " + m[1] : "";
    }

    function clean(q, sec) {
        if (!q || typeof q.i !== "string" || !/^[0-9a-f]{10}$/.test(q.i) || typeof q.t !== "string") return null;
        const ok = (x) => typeof x === "string" && /^[0-9a-f]{10}$/.test(x);
        return {
            id: q.i,
            // Progress id: one per question across both sections and every round, so a mark shows everywhere
            pid: ok(q.g) ? q.g : q.i,
            old: Array.isArray(q.al) ? q.al.filter(ok) : [], // ids a mark may have been saved under before
            sec,
            title: q.t,
            round: String(q.r || "Other"),
            kind: KIND[q.k] ? q.k : "G",
            n: +q.n || 0,
            companies: coList(q.co),
            roles: Array.isArray(q.ro) ? q.ro.map(String) : [],
            asked: String(q.a || ""),
            diff: DIFF[q.d] ? q.d : "",
            url: okUrl(q.u) ? q.u : "",
            ai: !!q.ai,
            month: String(q.m || ""),
            rank: +q.o || 0, // rank in the round's top list, 0 for a role pick
            pos: +q.p || 0, // place in the round's whole ranking, role picks included
            pick: !!q.x, // a role pick: shown when its role is picked
            nc: typeof q.nc === "string" && NC_PATH.test(q.nc) ? q.nc : "", // the same problem in a NeetCode book
            code: String(q.r) === "Coding" || LC_URL.test(String(q.u || "")) || (typeof q.nc === "string" && NC_PATH.test(q.nc)),
        };
    }

    window.__renderQuestions = function (out, json, root) {
        let data;
        try { data = JSON.parse(json); } catch (e) { data = null; }
        out.textContent = "";
        if (!data || !data.sections) { out.appendChild(h("p", { text: "The question bank could not be read. Build it again with scripts/question-bank.cjs." })); return; }
        if (root) root.classList.add("is-qbank");

        const SECTIONS = { main: "All rounds", ai: "AI engineer" };
        const qs = {}, rounds = {};
        for (const sec of Object.keys(SECTIONS)) {
            qs[sec] = (data.sections[sec] || []).map((q) => clean(q, sec)).filter(Boolean);
            const order = (sec === "ai" ? data.aiRounds : data.rounds) || [];
            const present = new Set(qs[sec].map((q) => q.round));
            rounds[sec] = order.filter((r) => present.has(r)).concat([...present].filter((r) => !order.includes(r)));
        }
        // Full answers, by progress id (an older id also finds its answer)
        const ANS = data.answers && typeof data.answers === "object" ? data.answers : {};
        const okAns = (a) => a && typeof a === "object" && Array.isArray(a.s) && a.s.length ? a : null;
        for (const sec of Object.keys(qs)) for (const q of qs[sec]) q.ans = okAns(ANS[q.pid]) || okAns(ANS[q.id]) || q.old.map((x) => okAns(ANS[x])).find(Boolean) || null;
        const month = String(data.month || "");
        const runs = Array.isArray(data.runs) ? data.runs : [];
        // On the first run every question is new, so "new" means something only from the second month on
        const newOn = runs.length > 1;
        const isNew = (q) => newOn && q.month === month;

        // Companies in a section: key -> {key, name, qs, rounds}. Each question is listed once per company (a question in
        // two rounds counts once, under its first round in the round order), and the spelling used most often is shown.
        const coIdx = {};
        function companies(sec) {
            if (coIdx[sec]) return coIdx[sec];
            const m = new Map(), spell = new Map();
            const at = new Map(rounds[sec].map((r, i) => [r, i]));
            const list = qs[sec].slice().sort((a, b) => ((at.get(a.round) || 0) - (at.get(b.round) || 0)) || a.pos - b.pos);
            for (const q of list) for (const c of q.companies) {
                const k = coKey(c);
                let e = m.get(k);
                if (!e) { e = { key: k, name: c, qs: [], pids: new Set(), rounds: [] }; m.set(k, e); spell.set(k, {}); }
                const sp = spell.get(k); sp[c] = (sp[c] || 0) + 1;
                if (e.pids.has(q.pid)) continue;
                e.pids.add(q.pid); e.qs.push(q);
                if (!e.rounds.includes(q.round)) e.rounds.push(q.round);
            }
            for (const [k, e] of m) { const sp = spell.get(k); e.name = Object.keys(sp).sort((a, b) => sp[b] - sp[a] || a.localeCompare(b))[0]; }
            coIdx[sec] = m;
            return m;
        }
        const coHref = (sec, name) => "#k=" + sec + "/" + coKey(name);
        const otherSec = (sec) => (sec === "main" ? "ai" : "main");

        // Progress: {v, p: {id: [s, t, star]}}, s 0 none, 1 practised, 2 nailed
        let state = read(STATE_KEY, null);
        if (!state || typeof state.p !== "object" || !state.p) state = { v: 1, p: {} };
        // Marks saved under an older id (before repeats were joined) move to the question's progress id
        let moved = false;
        for (const sec of Object.keys(qs)) for (const q of qs[sec]) {
            if (state.p[q.pid]) continue;
            const from = [q.id].concat(q.old).filter((x) => x !== q.pid && state.p[x]).sort((a, b) => (+state.p[b][1] || 0) - (+state.p[a][1] || 0))[0];
            if (from) { state.p[q.pid] = state.p[from].slice(); moved = true; }
        }
        if (moved) write(STATE_KEY, state);
        // A NeetCode problem's own record (nc:<book>, kept by components.js): Not yet or With hints counts as practised,
        // Solved or Easy as nailed. Whichever was marked last, here or there, is what shows.
        const ncApi = () => (window.__nc && window.__nc.read && window.__nc.record ? window.__nc : null);
        const ncCache = new Map();
        function ncRec(q) {
            const m = q.nc && NC_PATH.exec(q.nc), api = ncApi();
            if (!m || !api) return null;
            if (!ncCache.has(m[1])) { let p = {}; try { p = api.read(m[1]).p || {}; } catch (e) { /* unreadable */ } ncCache.set(m[1], p); }
            const x = ncCache.get(m[1])[m[2]];
            return x && Number.isFinite(+x.t) ? x : null;
        }
        // When the status (not the star) was last set here: [s, t, star, status time]; older entries have no status time
        const markedAt = (e) => (e ? +e[3] || (+e[0] ? +e[1] || 0 : 0) : 0);
        function statusOf(q) {
            const e = state.p[q.pid], x = ncRec(q);
            if (x && +x.t > markedAt(e)) return +x.g >= 3 ? 2 : 1;
            return (e && +e[0]) || 0;
        }
        const starred = (id) => !!(state.p[id] && state.p[id][2]);
        // Orders for the Sort menu of a round. To do first: not marked, then practised, then nailed.
        const SORT_BY = {
            best: (a, b) => a.pos - b.pos,
            todo: (a, b) => statusOf(a) - statusOf(b) || a.pos - b.pos,
            companies: (a, b) => b.n - a.n || a.pos - b.pos,
            recent: (a, b) => String(b.asked).localeCompare(String(a.asked)) || a.pos - b.pos,
            hard: (a, b) => (DIFF[b.diff] || 0) - (DIFF[a.diff] || 0) || a.pos - b.pos,
        };
        function setStatus(q, s, star) {
            const cur = state.p[q.pid] || [0, 0, 0], now = Date.now();
            state.p[q.pid] = [s == null ? +cur[0] || 0 : s, now, star == null ? (cur[2] ? 1 : 0) : (star ? 1 : 0), s == null ? markedAt(cur) : now];
            write(STATE_KEY, state);
            // A mark here is an attempt in the NeetCode book too (With hints or Solved), so its page and re-solves agree.
            // Taking a mark off here leaves the book's history alone.
            const m = s && q.nc && NC_PATH.exec(q.nc), api = ncApi();
            if (m && api) { try { api.record(m[1], m[2], s === 2 ? 3 : 2, now - 1); } catch (e) { /* not saved there */ } ncCache.delete(m[1]); }
        }

        const pref = readPref();
        const view = {
            sec: SECTIONS[pref.sec] ? pref.sec : "main",
            sort: SORTS.some((s) => s[0] === pref.sort) ? pref.sort : "best",
            status: "all",
            role: "",
            onlyNew: false,
            q: "", // search on the rounds page
            rq: "", // search inside a round
            at: "", // the round on screen
            cq: "", // search on the companies page
            coSort: "n", // companies page order: n (most questions), az, todo (most left to do)
            coAll: false, // the companies page shows every company, not only the first ones
            coAt: "", // the company on screen, and its filters below
            coRound: "",
            kq: "",
            kst: "all",
            curCo: "", // the company page's key, so its chip stands out on the cards
        };
        const savePref = () => writePref({ sec: view.sec, sort: view.sort });
        // My target: the roles and companies you are preparing for, picked once (kept with your progress, so it syncs).
        // The rounds page then opens on the rounds that have questions for them, with the rest under All rounds.
        const TARGET_KEY = "qb:target";
        const target = () => { const t = read(TARGET_KEY, null) || {}; return { roles: Array.isArray(t.roles) ? t.roles.map(String) : [], cos: Array.isArray(t.cos) ? t.cos.map(String) : [] }; };
        const setTarget = (t) => write(TARGET_KEY, { roles: t.roles, cos: t.cos, t: Date.now() });
        const hasTarget = (t) => t.roles.length > 0 || t.cos.length > 0;
        const forTarget = (q, t) => q.roles.some((r) => t.roles.includes(r)) || q.companies.some((c) => coIn(t.cos, c));

        // Routes: #s=<sec> (rounds), #t=<sec> (tracking), #r=<sec>/<round slug>, #c=<sec>/<id> (practise a coding question),
        // #k=<sec> (every company), #k=<sec>/<company key> (one company's questions, by round),
        // #q=<id> (one question's own page: its full answer when it has one; the id is the progress id, the same in every
        // round and section, so a link never changes; #a= is the older form and works the same)
        function route() {
            const a = /^#(?:a|q)=(?:(main|ai)\/)?([0-9a-f]{10})$/.exec(location.hash);
            if (a) {
                const q = findQ(a[2], a[1]);
                if (q) return { page: q.ans ? "answer" : "question", sec: q.sec, q };
                return { page: "gone", sec: view.sec, id: a[2] };
            }
            const c = /^#c=(main|ai)\/([0-9a-f]{10})$/.exec(location.hash);
            if (c) {
                const q = qs[c[1]].find((x) => x.id === c[2]) || qs[c[1]].find((x) => x.pid === c[2]);
                if (q && q.code) return { page: "practice", sec: c[1], q };
            }
            const k = /^#k=(main|ai)(?:\/([a-z0-9-]+))?$/.exec(location.hash);
            if (k) return k[2] ? { page: "company", sec: k[1], key: k[2], co: companies(k[1]).get(k[2]) || null } : { page: "companies", sec: k[1] };
            const m = /^#(s|t|r)=(main|ai)(?:\/([a-z0-9-]+))?$/.exec(location.hash);
            if (!m) return { page: "home", sec: view.sec };
            const r = m[3] ? rounds[m[2]].find((x) => slug(x) === m[3]) : "";
            if (m[1] === "r" && r) return { page: "round", sec: m[2], round: r };
            return { page: m[1] === "t" ? "tracking" : "home", sec: m[2] };
        }
        // A question by any id it has had: its progress id, its own id in a section, or an id it was merged from
        function findQ(id, sec) {
            for (const s2 of sec ? [sec] : [view.sec, view.sec === "main" ? "ai" : "main"]) {
                const q = qs[s2].find((x) => x.pid === id) || qs[s2].find((x) => x.id === id) || qs[s2].find((x) => x.old.includes(id));
                if (q) return q;
            }
            return null;
        }
        const qHref = (q) => "#q=" + q.pid;
        const qUrl = (q) => location.origin + location.pathname + qHref(q);
        function copyText(text, done) {
            const ok = () => toast(done), bad = () => toast("Copy did not work here");
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, bad); else bad();
        }
        const linkBtn = (q) => h("button", {
            type: "button", class: "qb-act qb-act--link", title: "Copy this question's link. Its id is " + q.pid + ": give Claude the link or the id to write or change its answer.",
            onclick: () => copyText(qUrl(q), "Link copied (id " + q.pid + ")"),
        }, h("span", { "aria-hidden": "true", text: "🔗" }), " Link");
        const go = (hash) => { if (location.hash !== hash) location.hash = hash; else draw(); };
        // Previous and next of the same kind (answers, questions in a round, rounds): two buttons with the name of where
        // they go under the word, so each is a 44 px target and says more than an arrow. The way up is the trail above.
        const pager = (label, prev, next) => {
            const one = (x, side) => x
                ? h("a", { href: x.href, class: "qb-pn qb-pn--" + side, "aria-label": x.t + ": " + x.title },
                    h("span", { class: "qb-pn__k", "aria-hidden": "true", text: side === "prev" ? "‹ " + x.t : x.t + " ›" }),
                    h("span", { class: "qb-pn__t", "aria-hidden": "true", text: x.title }))
                : h("span", { class: "qb-pn qb-pn--" + side + " is-off", "aria-hidden": "true" });
            return h("nav", { class: "qb-crumbs qb-pager", "aria-label": label, hidden: prev || next ? null : "" }, one(prev, "prev"), one(next, "next"));
        };

        // A way back to the library from every view of the bank (the header's home button does the same)
        // The trail follows the view (window.__crumbs in study.js): Library › Question bank › round › question. On phones it
        // folds to one button back to the level above, the way the old "← round" link worked.
        const libCrumb = window.__crumbs([{ t: "Library", href: "/locked/", cls: "qb-home" }, { t: "Question bank" }], { cls: "qb-libcrumb" });
        out.appendChild(libCrumb);
        const short = (t) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > 60 ? t.slice(0, 57).trimEnd() + "…" : t; };
        function trail(rt) {
            const sec = rt.sec || view.sec;
            const lib = { t: "Library", href: "/locked/", cls: "qb-home" };
            const bank = { t: "Question bank", href: "#s=main" };
            const secC = sec === "ai" ? [{ t: SECTIONS.ai, href: "#s=ai" }] : [];
            const round = (q) => ({ t: q.round, href: "#r=" + q.sec + "/" + slug(q.round) });
            let items;
            if (rt.page === "home") items = sec === "ai" ? [lib, bank, { t: SECTIONS.ai }] : [lib, { t: "Question bank" }];
            else if (rt.page === "round") items = [lib, bank, ...secC, { t: rt.round }];
            else if (rt.page === "answer" || rt.page === "question") items = [lib, bank, ...secC, round(rt.q), { t: short((rt.q.ans && rt.q.ans.q) || rt.q.title), title: (rt.q.ans && rt.q.ans.q) || rt.q.title }];
            else if (rt.page === "practice") items = [lib, bank, ...secC, round(rt.q), { t: short(rt.q.title), href: qHref(rt.q), title: rt.q.title }, { t: "Practice" }];
            else if (rt.page === "companies") items = [lib, bank, ...secC, { t: "Companies" }];
            else if (rt.page === "company") items = [lib, bank, ...secC, { t: "Companies", href: "#k=" + sec }, { t: (rt.co && rt.co.name) || "Company" }];
            else if (rt.page === "tracking") items = [lib, bank, ...secC, { t: "Tracking" }];
            else items = [lib, bank, { t: "Not found" }];
            window.__crumbs.set(libCrumb, items);
        }
        const wrap = h("div", { class: "qb" });
        out.appendChild(wrap);

        const baseTitle = document.title;
        function draw() {
            const rt = route();
            if (rt.sec !== view.sec) { view.sec = rt.sec; view.role = ""; savePref(); }
            view.curCo = rt.page === "company" ? rt.key : "";
            ncCache.clear(); // a NeetCode page may have recorded a solve since
            if (rt.page === "practice" && rt.q.nc) { location.replace(rt.q.nc); return; } // the NeetCode page is its home
            if (rt.page === "practice" && practice && practice.q === rt.q && wrap.contains(practice.el)) { practice.marks(); return; }
            if ((rt.page === "answer" || rt.page === "question") && answer && answer.q === rt.q && wrap.contains(answer.el)) { answer.marks(); return; }
            leavePractice();
            leaveAnswer();
            wrap.textContent = "";
            swipe = null;
            drawView(rt);
            trail(rt);
            penFor(rt);
            // The tab and the app switcher name what is open, not just "Question bank"
            const qt = rt.q ? (rt.q.ans && rt.q.ans.q) || rt.q.title : rt.round || (rt.co && rt.co.name) || (rt.page === "companies" ? "Companies" : "");
            document.title = (qt ? String(qt).replace(/\s+/g, " ").trim().slice(0, 90) + " · " : "") + baseTitle;
            // Recent pages (the Recent tab): each question, answer, practice and round is a page of its own
            if (window.__recent && rt.page !== "gone") {
                const bank = "Question bank" + (rt.sec === "ai" ? " \u00b7 " + SECTIONS.ai : "");
                const kind = { answer: "Answer", question: "Question", practice: "Practice", round: "Round", tracking: "Tracking", company: "Company", companies: "Companies" }[rt.page];
                const own = rt.page === "answer" || rt.page === "question" || rt.page === "practice" || rt.page === "round" || rt.page === "tracking" || rt.page === "company" || rt.page === "companies";
                window.__recent.note({
                    u: location.pathname + (own ? location.hash : ""),
                    n: qt ? String(qt) : rt.page === "tracking" ? "Tracking" : "Question bank",
                    w: own && kind !== "Tracking" && kind !== "Companies" ? bank + " \u00b7 " + kind : own ? bank : "Library",
                    k: { answer: "answer", question: "question", practice: "practice", round: "round", company: "round", companies: "round" }[rt.page] || "question",
                });
            }
        }
        function drawView(rt) {
            if (rt.page === "practice") { drawPractice(rt.q); return; }
            if (rt.page === "answer") { drawAnswer(rt.q); return; }
            if (rt.page === "question") { drawQuestion(rt.q); return; }
            if (rt.page === "gone") { drawGone(rt.id); return; }
            if (rt.page === "company") { drawCompany(rt); return; }
            if (rt.page === "round") {
                if (view.at !== rt.round) {
                    view.at = rt.round; view.rq = "";
                    // A round opens on your target role when it has questions for it
                    const tr = target().roles.find((r) => qs[view.sec].some((q) => q.round === rt.round && q.roles.includes(r)));
                    view.role = tr || "";
                }
                drawRound(rt.round);
            }
            else { drawHome(rt.page); }
        }

        // ── Pen, rough paper and swipe, as on every locked page ──────────────
        // Each view keeps its own ink and paper: an answer or question under /locked/questions/a/<id>/ (where its
        // highlights are), a practice view under c/<id>/, a round under r/<sec>-<round>/, the rest under the bank itself.
        let pen = null, swipe = null, tsw = null;
        const rough = window.__rough ? window.__rough(wrap, { path: "/locked/questions/" }) : null;
        function penPath(rt) {
            if (rt.q) return "/locked/questions/" + (rt.page === "practice" ? "c/" : "a/") + rt.q.pid + "/";
            if (rt.page === "round") return "/locked/questions/r/" + rt.sec + "-" + slug(rt.round) + "/";
            if (rt.page === "tracking") return "/locked/questions/t/" + rt.sec + "/";
            if (rt.page === "company") return "/locked/questions/k/" + rt.sec + "-" + rt.key + "/";
            return "/locked/questions/";
        }
        function penFor(rt) {
            const p = penPath(rt);
            if (pen) { try { pen.cleanup(); } catch (e) { /* gone */ } pen = null; }
            if (window.__ink) pen = window.__ink(wrap, { path: p, main: true });
            if (rough) rough.setPath(p);
        }
        // On a touch screen, swipe left for the next answer or question and right for the previous one.
        // Not with the S Pen or the Pen on, not from the edges (the phone's own gestures and the Paper tab),
        // nor from code, tables, a diagram being drawn on, or anything that scrolls sideways
        const sideScroll = (el) => {
            for (let n = el; n && n !== wrap; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true;
            return false;
        };
        wrap.addEventListener("touchstart", (e) => {
            const t = e.touches[0];
            const edge = t.clientX < 24 || t.clientX > window.innerWidth - 72;
            const penOn = t.touchType === "stylus" || document.documentElement.classList.contains("ink-on");
            tsw = swipe && e.touches.length === 1 && !edge && !penOn && !e.target.closest("pre, table, .mindmap, .qd-fig.is-drawing, input, textarea, select, .hl-pop, .ai-card, mark.hl, .ce, .qa-toc, .hl-ed") && !sideScroll(e.target) ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
        }, { passive: true });
        wrap.addEventListener("touchend", (e) => {
            if (!tsw || !swipe) return;
            const t = e.changedTouches[0], dx = t.clientX - tsw.x, dy = t.clientY - tsw.y;
            const okSw = Date.now() - tsw.at < 700 && Math.abs(dx) > 90 && Math.abs(dy) < Math.abs(dx) * 0.45;
            tsw = null;
            const sel = window.getSelection();
            if (!okSw || (sel && !sel.isCollapsed)) return;
            const to = dx < 0 ? swipe.next : swipe.prev;
            if (!to) return;
            const hint = h("div", { class: "bk-swipe" + (dx < 0 ? " is-next" : ""), text: (dx < 0 ? "Next: " : "Previous: ") + to.title });
            document.body.appendChild(hint);
            setTimeout(() => { hint.remove(); go(qHref(to)); }, 140);
        }, { passive: true });

        // ── Shared pieces ──────────────────────────────────────────────────
        // A question's companies with the ones in My target first (each list keeps the bank's order)
        function coOrder(q) {
            const t = target().cos;
            return q.companies.filter((c) => coIn(t, c)).concat(q.companies.filter((c) => !coIn(t, c)));
        }
        // A company as a link to its page; the company on screen is marked, and your target's have a dot
        function coChip(sec, c, n) {
            const k = coKey(c);
            return h("a", {
                class: "qb-chip qb-chip--co" + (coIn(target().cos, c) ? " is-mine" : ""), href: "#k=" + sec + "/" + k,
                "aria-current": view.curCo === k ? "page" : null, title: "Every question " + c + " asked",
            }, c, n ? h("span", { class: "qb-chip__n", text: fmt(n) }) : null);
        }
        // "Asked at" on a question's own page: up to 8 companies, the rest behind "+ N more"
        function coLine(q) {
            if (!q.companies.length) return null;
            const MAX = 8, list = coOrder(q);
            const p = h("div", { class: "qb-colinks", role: "group", "aria-label": "Companies that asked it" }, h("span", { class: "qb-colinks__l", text: "Asked at" }));
            add(p, list.slice(0, MAX).map((c) => coChip(q.sec, c)));
            if (list.length > MAX) {
                const more = h("button", { type: "button", class: "qb-chip qb-chip--more", "aria-label": "Show " + plural(list.length - MAX, "more company", "more companies") }, "+" + fmt(list.length - MAX) + " more");
                more.addEventListener("click", () => {
                    const rest = list.slice(MAX).map((c) => coChip(q.sec, c));
                    more.replaceWith(...rest);
                    if (rest[0]) rest[0].focus();
                });
                p.appendChild(more);
            }
            if (q.n > q.companies.length) p.appendChild(h("span", { class: "qb-co__more", text: "and " + plural(q.n - q.companies.length, "more report", "more reports") }));
            return p;
        }
        function counts(list) {
            let p = 0, n = 0;
            list.forEach((q) => { const s = statusOf(q); if (s === 2) n++; else if (s === 1) p++; });
            return { p, n, total: list.length };
        }
        function bar(c) {
            const pct = (x) => (c.total ? (100 * x) / c.total : 0).toFixed(1);
            return h("span", { class: "qb-bar", title: plural(c.n, "nailed", "nailed") + ", " + plural(c.p, "practised", "practised") },
                h("span", { class: "qb-bar__n", style: "width:" + pct(c.n) + "%" }),
                h("span", { class: "qb-bar__p", style: "width:" + pct(c.p) + "%" }));
        }
        // The section switch. Speaking Lab is the third choice: a page of its own (/locked/speaking/), which shows the same
        // switch with Speaking Lab on, so going there and back feels like one place. It shows once that page is published.
        function segSection() {
            try { localStorage.setItem("qb-seg-n", JSON.stringify({ main: qs.main.length, ai: qs.ai.length })); } catch (e) { /* blocked */ }
            const sp = h("a", { class: "qb-seg__sp", href: "/locked/speaking/#speaking-lab", hidden: "" }, h("span", { "aria-hidden": "true", text: "🎙" }), "Speaking Lab");
            // Kept on this device (localStorage), so the link is there from the first frame instead of popping in after a
            // request; checked again once a session in the background, in case the page was taken down
            const there = (() => { try { return localStorage.getItem("sp-there"); } catch (e) { return null; } })();
            if (there === "1") sp.hidden = false;
            const checked = (() => { try { return sessionStorage.getItem("sp-checked"); } catch (e) { return "1"; } })();
            if (!checked && !document.prerendering) fetch("/locked/speaking/", { method: "HEAD", cache: "no-store" }).then((r) => { if (r.status !== 200 && r.status !== 404) return; sp.hidden = !r.ok; try { localStorage.setItem("sp-there", r.ok ? "1" : "0"); sessionStorage.setItem("sp-checked", "1"); } catch (e) { /* blocked */ } }).catch(() => {});
            return h("div", { class: "qb-seg", role: "group", "aria-label": "Section" },
                Object.keys(SECTIONS).map((s) => h("button", {
                    type: "button", "aria-pressed": String(s === view.sec),
                    onclick: () => { const rt = route(); go("#" + (rt.page === "tracking" ? "t" : rt.page === "companies" ? "k" : "s") + "=" + s); },
                }, SECTIONS[s], h("span", { class: "qb-seg__n", text: fmt(qs[s].length) }))), sp);
        }
        function searchBox(placeholder, value, oninput) {
            const input = h("input", { type: "search", placeholder, "aria-label": placeholder, autocomplete: "off", spellcheck: "false", value });
            let t = 0;
            input.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => oninput(input.value), 120); });
            return h("div", { class: "qb-search", role: "search" }, input);
        }
        function matches(q, words) {
            if (!words.length) return true;
            const hay = (q.title + " " + q.round + " " + q.roles.join(" ") + " " + q.companies.join(" ")).toLowerCase();
            return words.every((w) => hay.includes(w));
        }
        const wordsOf = (s) => s.toLowerCase().split(/\s+/).filter(Boolean);

        // ── A question ─────────────────────────────────────────────────────
        const bookName = (path) => { const m = NC_PATH.exec(path); return m ? m[1].replace(/-/g, " ").replace(/^neetcode/, "NeetCode") : ""; };
        function practiseLink(q) {
            const icon = h("span", { "aria-hidden": "true", text: "</>" });
            return q.nc
                ? h("a", { class: "qb-act qb-act--code", href: q.nc, title: "Open it in " + bookName(q.nc) + ", with your code, notes and re-solves there" }, icon, " Practise")
                : h("a", { class: "qb-act qb-act--code", href: "#c=" + q.sec + "/" + q.id, title: "Practise it in the code editor, with hints and AI help" }, icon, " Practise");
        }
        function card(q, showRound, num) {
            const s = statusOf(q);
            const kind = KIND[q.kind];
            const top = h("div", { class: "qb-q__top" },
                num ? h("span", { class: "qb-rank", title: view.role ? "Rank among " + view.role + " questions in " + q.round : "Rank in " + q.round, text: "#" + num }) : null,
                q.ans ? h("span", { class: "qb-badge qb-badge--ans", title: "Has a full answer: approach, answer, what to say, follow-ups" + (q.ans.d ? " and diagrams" : ""), text: "✓ Answered" }) : null,
                q.pick ? h("span", { class: "qb-badge qb-badge--pick", title: "Not in the round's top list, picked as one of the best for these roles", text: "Role pick" }) : null,
                showRound ? h("a", { class: "qb-badge qb-badge--round", href: "#r=" + q.sec + "/" + slug(q.round), text: q.round }) : null,
                h("span", { class: "qb-badge qb-badge--" + q.kind, title: kind[1], text: kind[0] }),
                q.diff ? h("span", { class: "qb-badge qb-diff--" + q.diff.toLowerCase(), text: q.diff }) : null,
                q.ai && q.sec === "main" ? h("span", { class: "qb-badge qb-badge--ai", title: "About AI, LLMs or ML", text: "AI" }) : null,
                isNew(q) ? h("span", { class: "qb-badge qb-badge--new", text: "New" }) : null);

            const coBox = h("div", { class: "qb-co", hidden: true });
            const meta = h("div", { class: "qb-q__meta" });
            if (q.n) {
                const btn = h("button", { type: "button", class: "qb-co__btn", "aria-expanded": "false" }, "Asked at " + plural(q.n, "company", "companies"));
                btn.addEventListener("click", () => {
                    const open = coBox.hidden;
                    if (open && !coBox.firstChild) {
                        add(coBox, coOrder(q).map((c) => coChip(q.sec, c)));
                        if (q.n > q.companies.length) add(coBox, h("span", { class: "qb-co__more", text: "and " + plural(q.n - q.companies.length, "more report", "more reports") }));
                    }
                    coBox.hidden = !open;
                    btn.setAttribute("aria-expanded", String(open));
                });
                meta.appendChild(btn);
            } else meta.appendChild(h("span", { text: "Practice question" }));
            const asked = monthName(q.asked);
            if (asked) meta.appendChild(h("span", { text: "Last asked " + asked }));

            const roles = q.roles.length ? h("div", { class: "qb-q__roles" }, q.roles.map((r) => h("button", {
                type: "button", class: "qb-chip qb-chip--role", "aria-pressed": String(view.role === r), title: "Show only " + r + " questions",
                onclick: () => { view.role = view.role === r ? "" : r; if (route().page === "round") draw(); else go("#r=" + q.sec + "/" + slug(q.round)); },
            }, r))) : null;

            const mark = (val, label) => h("button", {
                type: "button", class: "qb-act qb-act--" + label.toLowerCase(), "aria-pressed": String(s === val),
                onclick: (e) => { setStatus(q, statusOf(q) === val ? 0 : val); refreshCard(e.currentTarget.closest(".qb-q"), q, showRound, num); },
            }, label);
            const star = h("button", {
                type: "button", class: "qb-act qb-act--star", "aria-pressed": String(starred(q.pid)), "aria-label": starred(q.pid) ? "Unstar" : "Star", title: starred(q.pid) ? "Unstar" : "Star to come back to it",
                onclick: (e) => { setStatus(q, null, !starred(q.pid)); refreshCard(e.currentTarget.closest(".qb-q"), q, showRound, num); },
            }, "★");
            const copy = h("button", {
                type: "button", class: "qb-act", title: "Copy the question",
                onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(q.title).then(() => toast("Question copied"), () => toast("Copy did not work here")); },
            }, "Copy");
            const code = q.code ? practiseLink(q) : null;
            const read = q.ans ? h("a", { class: "qb-act qb-act--ans", href: qHref(q), title: "Read the full answer" }, "Read answer") : null;
            const src = q.url ? h("a", { class: "qb-act qb-act--src", href: q.url, target: "_blank", rel: "noopener noreferrer", title: "Open where this question came from" }, "Source") : null;

            return h("li", { class: "qb-q" + (s === 2 ? " is-nailed" : s === 1 ? " is-practised" : "") + (q.ans ? " is-answered" : ""), "data-id": q.id },
                top,
                h("p", { class: "qb-q__t" }, h("a", { href: qHref(q), title: q.ans ? "Open the full answer" : "Open this question on its own page, with Ask AI and notes", text: q.title })),
                meta, coBox, roles,
                h("div", { class: "qb-q__act" }, read, code, mark(1, "Practised"), mark(2, "Nailed"), star, copy, linkBtn(q), src));
        }
        function refreshCard(li, q, showRound, num) {
            if (!li) return;
            const next = card(q, showRound, num);
            li.replaceWith(next);
            const tally = wrap.querySelector("[data-tally]");
            if (tally && tally.__update) tally.__update();
            const seg = wrap.querySelector(".qb-seg--status");
            if (seg && seg.__update) seg.__update();
        }

        // ── Practise a coding question ─────────────────────────────────────
        // The page holds the question as a "Question" section, so the editor's question drawer, its AI help and the notes
        // you add from it all find it. Views are kept for the last few questions, so going back keeps the editor as it was.
        let practice = null;
        const kept = new Map(); // pid -> {el, bar, ce, marks}
        function leavePractice() {
            if (!practice) return;
            const p = practice;
            practice = null;
            if (p.ce && p.ce.close) { try { p.ce.close(true); } catch (e) { /* already gone */ } }
        }
        function practiceMarks(q, box) {
            const fill = () => {
                const s = statusOf(q);
                box.textContent = "";
                const mark = (val, label) => h("button", {
                    type: "button", class: "qb-act qb-act--" + label.toLowerCase(), "aria-pressed": String(s === val),
                    onclick: () => { setStatus(q, statusOf(q) === val ? 0 : val); fill(); },
                }, label);
                add(box, [mark(1, "Practised"), mark(2, "Nailed"), h("button", {
                    type: "button", class: "qb-act qb-act--star", "aria-pressed": String(starred(q.pid)), "aria-label": starred(q.pid) ? "Unstar" : "Star", title: starred(q.pid) ? "Unstar" : "Star to come back to it",
                    onclick: () => { setStatus(q, null, !starred(q.pid)); fill(); },
                }, "★")]);
            };
            fill();
            return fill;
        }
        function drawPractice(q) {
            let k = kept.get(q.pid);
            if (!k) {
                const el = h("div", { class: "qb-pr prose" });
                el.appendChild(h("h1", { class: "qb-pr__t", text: q.title }));
                const marks = h("div", { class: "qb-pr__marks", role: "group", "aria-label": "Your progress" });
                el.appendChild(h("h2", { id: "question", text: "Question" }));
                el.appendChild(h("p", { text: q.title }));
                // A written answer says how the interviewer puts the question: that wording goes in too, so the AI help sees it
                const askPart = q.ans && q.ans.s.find((x) => x && x.k === "ask" && typeof x.h === "string");
                if (askPart) {
                    // Only its words: parsed without being put on the page, so nothing in it loads or runs
                    const said = new DOMParser().parseFromString(askPart.h, "text/html").body.textContent.replace(/\s+/g, " ").trim().slice(0, 1500);
                    if (said) el.appendChild(h("p", { class: "qb-pr__said" }, h("strong", { text: "How the interviewer asks it: " }), said, " ", h("a", { href: qHref(q), text: "Read the full answer" })));
                }
                const lc = LC_URL.exec(q.url);
                const facts = [
                    q.round ? "Round: " + q.round + "." : "",
                    q.diff ? "Difficulty: " + q.diff + "." : "",
                    lc ? "LeetCode problem: " + lc[1] + "." : "",
                    q.n ? "Asked at " + plural(q.n, "company", "companies") + (monthName(q.asked) ? ", last in " + monthName(q.asked) : "") + "." : "",
                    q.roles.length ? "Roles: " + q.roles.join(", ") + "." : "",
                ].filter(Boolean);
                if (facts.length) el.appendChild(h("p", { class: "qb-pr__facts", text: facts.join(" ") }));
                // Paste the full problem here (components.js fills it in and keeps it); the AI help reads it with the rest
                const details = h("div", { class: "nc-pd" });
                el.appendChild(details);
                el.appendChild(h("h2", { id: "my-work", text: "Your work" }));
                el.appendChild(h("p", { class: "qb-note", text: "Your code, approach and the notes you add from the AI help are saved with this question, on every device you sync." }));
                const r = window.__nc && window.__nc.chapter ? window.__nc.chapter(el, "questions", { slug: q.pid, title: q.title }, { practice: true, link: q.url, details }) : null;
                if (r && r.bar) r.bar.after(marks); else el.querySelector("h1").after(marks);
                if (!r || !r.ce) el.insertBefore(h("p", { class: "qb-note", text: "The code editor opens once the library is unlocked. Reload the page if it doesn't show." }), marks.nextSibling);
                k = { el, ce: r && r.ce, marks: practiceMarks(q, marks) };
                kept.set(q.pid, k);
                // Keep the last six; an older one is closed for good (what it holds is saved)
                if (kept.size > 6) { const [old, o] = kept.entries().next().value; kept.delete(old); if (o.ce && o.ce.wipe) { try { o.ce.wipe(); } catch (e) { /* gone */ } } }
            } else { k.marks(); kept.delete(q.pid); kept.set(q.pid, k); } // most recent last
            wrap.appendChild(k.el);
            practice = { q, el: k.el, ce: k.ce, marks: k.marks };
            if (k.ce && k.ce.open) k.ce.open(true);
        }

        // ── A full answer ──────────────────────────────────────────────────
        // Sections fold, the contents bar follows you down the page, follow-ups open one at a time so you can try
        // them first, and "Test yourself" folds the answers away. Diagrams open full screen with pinch zoom.
        const SEC_NAME = { ask: "The question", try: "Try it first", approach: "Approach", answer: "Answer", spoken: "Say it", follow: "Follow-ups", related: "Related", extra: "Extra points", mistakes: "Mistakes", takeaways: "Takeaways", check: "Self-check" };
        // The line under each part's heading, and its icon (24 x 24 line drawings, drawn white on the part's colour)
        const SEC_SUB = { ask: "How it is said in the room", try: "Sketch your answer before you read on", approach: "How to spend the time", answer: "The full answer, step by step", spoken: "What to say out loud", follow: "What they ask next: answer, then open", related: "Practise these next", extra: "Points that lift a good answer", mistakes: "Things not to say", takeaways: "If you remember nothing else", check: "Pick an answer to see why" };
        const SEC_ICON = {
            ask: '<path d="M4 5h16v11H9l-5 4z"/><path d="M9 10h6"/>',
            try: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 7l3 3"/>',
            approach: '<path d="M4 6h10M4 12h16M4 18h7"/><circle cx="18" cy="6" r="2"/><circle cx="15" cy="18" r="2"/>',
            answer: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/>',
            spoken: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
            follow: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17.5h.01"/>',
            related: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
            extra: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
            mistakes: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
            takeaways: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
            check: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12l3 3 5-6"/>',
            more: '<circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/>',
        };
        const secIcon = (k) => { const i = h("span", { class: "qa-sec__ic", "aria-hidden": "true" }); i.innerHTML = '<svg viewBox="0 0 24 24">' + (SEC_ICON[k] || SEC_ICON.more) + "</svg>"; return i; };
        // Parts the "Try it first" gate keeps folded away until you tap Show the answer (or have seen it before)
        const GATED = new Set(["approach", "answer", "spoken", "follow", "extra", "mistakes", "takeaways", "check"]);
        const SEEN_KEY = "qb-seen"; // device only: answers you have already revealed (ids)
        const seenGet = () => { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
        const seenAdd = (pid) => { try { const v = seenGet().filter((x) => x !== pid); v.push(pid); localStorage.setItem(SEEN_KEY, JSON.stringify(v.slice(-500))); } catch (e) { /* private mode */ } };
        let answer = null;
        function leaveAnswer() {
            if (viewer) viewer.close();
            try { if (window.speechSynthesis && window.speechSynthesis.speaking) window.speechSynthesis.cancel(); } catch (e) { /* none */ }
            if (!answer) return;
            const a = answer;
            answer = null;
            a.stop();
        }
        const normT = (t) => String(t || "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9+#]+/g, " ").trim();
        function drawAnswer(q) {
            const A = q.ans;
            const stops = [];
            const sameSec = qs[q.sec].filter((x) => x.ans);
            const order = (x) => rounds[q.sec].indexOf(x.round) * 10000 + x.pos;
            sameSec.sort((a, b) => order(a) - order(b));
            const at = sameSec.indexOf(q), prevA = sameSec[at - 1], nextA = sameSec[at + 1];
            swipe = { prev: prevA, next: nextA };

            wrap.appendChild(pager("Answers", prevA && { href: qHref(prevA), title: prevA.title, t: "Previous answer" }, nextA && { href: qHref(nextA), title: nextA.title, t: "Next answer" }));

            const el = h("article", { class: "qa" });
            // Header: the round, the question, what it takes, your marks
            const facts = [
                q.n && !q.companies.length ? "Asked at " + plural(q.n, "company", "companies") : "", // the names show below as links
                A.tm ? String(A.tm) : "",
                A.lv ? String(A.lv) : "",
                q.diff ? q.diff : "",
            ].filter(Boolean);
            const marks = h("div", { class: "qa-marks", role: "group", "aria-label": "Your progress" });
            const fillMarks = () => {
                const s = statusOf(q);
                marks.textContent = "";
                const mark = (val, label) => h("button", { type: "button", class: "qb-act qb-act--" + label.toLowerCase(), "aria-pressed": String(s === val), onclick: () => { setStatus(q, statusOf(q) === val ? 0 : val); fillMarks(); } }, label);
                add(marks, [mark(1, "Practised"), mark(2, "Nailed"), h("button", {
                    type: "button", class: "qb-act qb-act--star", "aria-pressed": String(starred(q.pid)), "aria-label": starred(q.pid) ? "Unstar" : "Star", title: starred(q.pid) ? "Unstar" : "Star to come back to it",
                    onclick: () => { setStatus(q, null, !starred(q.pid)); fillMarks(); },
                }, "★"), q.code ? practiseLink(q) : null, linkBtn(q),
                q.url ? h("a", { class: "qb-act qb-act--src", href: q.url, target: "_blank", rel: "noopener noreferrer", title: "Open where this question came from" }, "Source") : null]);
                const end = el.querySelector(".qa-end__marks");
                if (end && end !== marks) end.__fill();
            };
            el.appendChild(h("header", { class: "qa-head" },
                h("p", { class: "qb-kicker" }, h("a", { href: "#r=" + q.sec + "/" + slug(q.round), text: q.round }), " · Full answer"),
                h("h1", { class: "qa-title", text: A.q || q.title }),
                facts.length ? h("p", { class: "qa-facts" }, facts.map((f) => h("span", { text: f }))) : null,
                coLine(q),
                marks));
            fillMarks();

            // Contents and study tools, held at the top while you read
            const secs = A.s.filter((x) => x && typeof x.h === "string");
            const toc = h("nav", { class: "qa-toc", "aria-label": "Parts of this answer" });
            const tocList = h("div", { class: "qa-toc__list" });
            const allBtn = h("button", { type: "button", class: "qa-tool", title: "Open or fold every part" });
            const testBtn = h("button", { type: "button", class: "qa-tool qa-tool--test", "aria-pressed": "false", title: "Fold the answers away, try them out loud, then open each part to check" }, "Test yourself");
            toc.appendChild(tocList);
            toc.appendChild(h("div", { class: "qa-toc__tools" }, testBtn, allBtn));
            el.appendChild(toc);

            const body = h("div", { class: "qa-body" });
            // The bank's own wording, only when it says something the title above does not (the same words twice push the answer down)
            const wordsOf = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
            const tw = wordsOf(A.q || q.title), bw = wordsOf(q.title);
            if (bw && bw !== tw && tw.indexOf(bw) < 0) body.appendChild(h("p", { class: "qa-bank" }, h("span", { class: "qa-bank__k", text: "In the bank: " }), h("span", { class: "qa-bank__t", text: q.title })));
            const parts = [];
            secs.forEach((x, i) => {
                const k = SEC_NAME[x.k] ? x.k : "more";
                const id = "qa-" + (k === "more" ? "more-" + i : k);
                const det = h("details", { class: "qa-sec qa-sec--" + k, id, open: true });
                const sum = h("summary", { class: "qa-sec__h" },
                    secIcon(k),
                    h("span", { class: "qa-sec__tt" }, h("h2", { text: x.t }), SEC_SUB[k] ? h("span", { class: "qa-sec__sub", text: SEC_SUB[k] }) : null),
                    x.c ? h("span", { class: "qa-sec__n", text: String(x.c) }) : null,
                    k === "spoken" && A.sp ? h("span", { class: "qa-sec__meta", text: "about " + A.sp + " min out loud" }) : null,
                    h("span", { class: "qa-sec__chev", "aria-hidden": "true" }));
                const box = h("div", { class: "qa-sec__b prose" });
                box.innerHTML = x.h; // made by the build from the answer file, locked inside this page
                det.appendChild(sum);
                det.appendChild(box);
                body.appendChild(det);
                parts.push({ k, id, det, label: SEC_NAME[k] || x.t, count: x.c });
                if (k === "related") drawRelated(box, A.rel, q);
                if (k === "spoken") spokenTools(box, sum);
                if (k === "follow") followTools(box, q.pid);
                if (k === "check") checkTools(box, q.pid, q);
                if (k === "try") box.querySelectorAll('input[type="checkbox"]').forEach((c) => {
                    c.disabled = false; c.setAttribute("aria-label", "Done");
                    // The words go in their own box, so ticking strikes them out and an AI note added under them (in the same item) stays plain
                    const li = c.parentElement;
                    if (!li || li.tagName !== "LI" || li.querySelector(":scope > .qa-try__t")) return;
                    const t = document.createElement("span");
                    t.className = "qa-try__t";
                    [...li.childNodes].forEach((n) => { if (n !== c) t.appendChild(n); });
                    li.appendChild(t);
                });
                if (k === "takeaways") box.querySelectorAll("ol > li").forEach((li, j) => li.setAttribute("data-n", String(j + 1)));
            });
            // Try it first: the answer stays folded away until you tap Show the answer. Once shown, this device
            // remembers it, and Test yourself brings the gate back.
            const tryP = parts.find((p) => p.k === "try");
            let gated = false;
            const setGate = (on) => {
                gated = !!on && !!tryP;
                el.classList.toggle("is-gated", gated);
                parts.forEach((p) => { if (GATED.has(p.k)) { p.det.classList.toggle("is-locked", gated); if (gated) p.det.open = false; } });
            };
            if (tryP) {
                const gate = h("div", { class: "qa-gate" });
                let timer = 0, left = 0;
                const tBtn = h("button", { type: "button", class: "qa-gate__b qa-gate__b--time" }, "Start a 10 minute timer");
                const stopTimer = () => { if (timer) clearInterval(timer); timer = 0; };
                tBtn.addEventListener("click", () => {
                    if (timer) { stopTimer(); tBtn.textContent = "Start a 10 minute timer"; return; }
                    left = 600;
                    const tick = () => {
                        const m = Math.floor(left / 60), sec = left % 60;
                        tBtn.textContent = (left > 0 ? m + ":" + String(sec).padStart(2, "0") + " left · Stop" : "Time is up");
                        if (left <= 0) { stopTimer(); toast("Time is up. Compare your sketch with the answer"); }
                        left--;
                    };
                    tick();
                    timer = setInterval(tick, 1000);
                });
                stops.push(stopTimer);
                const show = h("button", { type: "button", class: "qa-gate__b qa-gate__b--show" }, "Show the answer");
                show.addEventListener("click", () => {
                    stopTimer();
                    setGate(false);
                    seenAdd(q.pid);
                    const first = parts.find((p) => GATED.has(p.k));
                    parts.forEach((p) => { if (GATED.has(p.k)) p.det.open = true; });
                    allLabel();
                    if (first && first.det.scrollIntoView) first.det.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
                });
                add(gate, [h("p", { class: "qa-gate__t", text: "The answer is folded away so you can try it first." }), h("div", { class: "qa-gate__row" }, tBtn, show)]);
                tryP.det.querySelector(".qa-sec__b").appendChild(gate);
                tryP.det.querySelector(".qa-sec__b").appendChild(gradeBox(q, body, stops));
                if (seenGet().indexOf(q.pid) < 0) setGate(true);
                else tryP.det.open = false;
            }
            el.appendChild(body);

            // Contents chips: jump, opening the part if it is folded
            parts.forEach((p) => {
                tocList.appendChild(h("a", { href: "#" + p.id, class: "qa-toc__a qa-toc__a--" + p.k, "data-for": p.id,
                    onclick: (e) => { e.preventDefault(); if (gated && GATED.has(p.k)) { tryP.det.open = true; tryP.det.scrollIntoView({ block: "start" }); toast("Try it first, then tap Show the answer"); return; } p.det.open = true; p.det.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); },
                }, p.label, p.count && p.k === "follow" ? h("span", { class: "qa-toc__n", text: String(p.count) }) : null));
            });
            const dets = () => [...body.querySelectorAll("details")];
            // Parts still behind the try-first gate can't open, so they don't count: Open all then reads Fold all
            const openable = () => dets().filter((d) => !d.classList.contains("is-locked"));
            const allLabel = () => { allBtn.textContent = openable().every((d) => d.open) ? "Fold all" : "Open all"; };
            allBtn.addEventListener("click", () => { const open = !openable().every((d) => d.open); dets().forEach((d) => { if (!(open && d.classList.contains("is-locked"))) d.open = open; }); allLabel(); });
            // A locked part stays shut: opening it points you back to the gate
            body.addEventListener("click", (e) => {
                const sm = e.target.closest(".qa-sec.is-locked > summary");
                if (!sm) return;
                e.preventDefault();
                if (tryP) { tryP.det.open = true; tryP.det.scrollIntoView({ block: "start" }); }
                toast("Try it first, then tap Show the answer");
            });
            body.addEventListener("toggle", allLabel, true);
            allLabel();
            testBtn.addEventListener("click", () => {
                const on = testBtn.getAttribute("aria-pressed") !== "true";
                testBtn.setAttribute("aria-pressed", String(on));
                el.classList.toggle("is-test", on);
                parts.forEach((p) => { p.det.open = !on || p.k === "ask" || p.k === "try"; });
                body.querySelectorAll(".qa-fu").forEach((d) => { d.open = false; });
                if (tryP) setGate(on);
                allLabel();
                if (on) { toast("Answer out loud first, then open each part to check yourself"); if (parts[0].det.scrollIntoView) parts[0].det.scrollIntoView({ block: "start" }); }
            });

            // The part on screen is lit in the contents bar
            const tocLinks = [...tocList.querySelectorAll("a")];
            let io = null;
            if ("IntersectionObserver" in window) {
                const seen = new Map();
                io = new IntersectionObserver((ents) => {
                    ents.forEach((en) => seen.set(en.target.id, en.isIntersecting ? en.boundingClientRect.top : null));
                    const vis = [...seen.entries()].filter((e) => e[1] !== null).sort((a, b) => a[1] - b[1])[0];
                    if (!vis) return;
                    tocLinks.forEach((a) => {
                        const on = a.dataset.for === vis[0];
                        if (on && a.getAttribute("aria-current") !== "true") { a.setAttribute("aria-current", "true"); const l = tocList; if (l.scrollWidth > l.clientWidth) l.scrollTo({ left: a.offsetLeft - 16, behavior: "smooth" }); }
                        else if (!on) a.removeAttribute("aria-current");
                    });
                }, { rootMargin: "-25% 0px -60% 0px" });
                parts.forEach((p) => io.observe(p.det));
                stops.push(() => io.disconnect());
            }
            // The bar sits under the site header, whatever its height
            const setTop = () => { const sh = document.querySelector(".site-header"); el.style.setProperty("--qa-top", (sh && getComputedStyle(sh).position === "sticky" ? sh.offsetHeight : 0) + "px"); };
            setTop();
            window.addEventListener("resize", setTop);
            stops.push(() => window.removeEventListener("resize", setTop));

            // End of the answer: mark it, and go on
            const endMarks = h("div", { class: "qa-end__marks" });
            endMarks.__fill = () => {
                const s = statusOf(q);
                endMarks.textContent = "";
                const mark = (val, label) => h("button", { type: "button", class: "qb-act qb-act--" + label.toLowerCase(), "aria-pressed": String(s === val), onclick: () => { setStatus(q, statusOf(q) === val ? 0 : val); fillMarks(); endMarks.__fill(); } }, label);
                add(endMarks, [mark(1, "Practised"), mark(2, "Nailed")]);
            };
            endMarks.__fill();
            el.appendChild(h("footer", { class: "qa-end" },
                h("p", { class: "qa-end__t", text: "Could you give this answer without looking?" }),
                endMarks,
                nextA ? h("a", { class: "qa-next", href: qHref(nextA) }, h("span", { class: "qa-next__k", text: "Next answer · " + nextA.round }), h("span", { class: "qa-next__t", text: nextA.title })) : null,
                h("p", { class: "qb-note", text: "Select any text to highlight it, add a note or ask the AI about it. Your notes stay with this answer." + (A.u ? " Answer written " + dayName(A.u) + "." : "") }),
                claudeBox(q)));

            wrap.appendChild(el);
            // Diagrams: tap for full screen
            el.querySelectorAll("[data-qd]").forEach((fig, i) => {
                const ink = diagramInk(q.pid, i);
                fig.__ink = ink;
                fig.__pngName = String(q.title || "answer").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").slice(0, 6).join("-") + "-diagram-" + (i + 1);
                stops.push(inkFigure(fig, ink));
                stops.push(diagramFlow(fig, ink)); // a wide diagram top to bottom on a narrow screen
                // a tap opens it full screen, but not while drawing or picking a part, nor at the end of selecting its words
                const open = () => { const sel = window.getSelection && window.getSelection(); if (fig.classList.contains("is-drawing") || fig.classList.contains("is-picking") || fig.classList.contains("is-quiz") || (sel && !sel.isCollapsed && sel.rangeCount && fig.contains(sel.getRangeAt(0).commonAncestorContainer))) return; openDiagram(fig); };
                const btn = fig.querySelector("[data-qd-full]");
                if (btn) btn.addEventListener("click", () => openDiagram(fig, fig.classList.contains("is-drawing")));
                const svg = fig.querySelector("svg");
                if (svg) { svg.setAttribute("tabindex", "0"); svg.addEventListener("click", open); svg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } }); }
            });
            // Copy buttons on code, term pop-ups, as on the other pages
            if (window.__enhanceProse) { try { window.__enhanceProse(body); } catch (e) { /* the page still reads */ } }
            // Highlights, notes and Ask AI, kept per answer. Ask AI is told which question, round and part of the answer it is about
            let hl = null;
            if (window.__highlights) { try { hl = window.__highlights(body, { path: "/locked/questions/a/" + q.pid + "/", context: (x) => answerCtx(q, A, x) }); } catch (e) { hl = null; } }
            stops.push(() => { if (hl && hl.cleanup) { try { hl.cleanup(); } catch (e) { /* gone */ } } });
            // Ask AI about a diagram: the AI gets it as text (boxes, arrows and their labels), and picked parts of its answer
            // can go on the diagram as a note you drag into place
            el.querySelectorAll("[data-qd]").forEach((fig) => diagramAsk(fig, hl));
            stops.push(() => { if (sheet) sheet.close(); });
            answer = { q, el, marks: () => { fillMarks(); }, stop: () => stops.forEach((f) => f()) };
        }
        // What Ask AI is told about the page, read from the open page each time it asks (never stored): the interview
        // question, its round, roles and level, where on the answer the asked text or diagram sits, the words just before a
        // diagram, and the answer's key points, so its answer fits this question. About 2,500 characters at most
        function answerCtx(q, A, el) {
            if (el && el.nodeType !== 1) el = el.parentElement || null; // a selection can start in a text node
            const tx = (n) => (n ? String(n.textContent || "").replace(/\s+/g, " ").trim() : "");
            const L = ["Interview question: " + pClip(A && A.q ? A.q : q.title, 500)];
            if (A && A.q && normT(A.q) !== normT(q.title)) L.push("As the question bank lists it: " + pClip(q.title, 300));
            L.push("Interview round: " + q.round + (q.sec === "ai" ? " (AI engineer questions)" : ""));
            if (q.roles.length) L.push("Roles it is asked for: " + q.roles.slice(0, 6).join(", "));
            if (A && A.lv) L.push("Level: " + pClip(A.lv, 80));
            if (!A && q.companies.length) L.push("Asked at: " + q.companies.slice(0, 6).join(", "));
            if (!A) L.push("They have no written answer for it yet.");
            const sec = el && el.closest ? el.closest("details.qa-sec") : null;
            const h2 = sec && sec.querySelector("summary h2");
            if (h2) L.push("Part of their answer this is in: " + tx(h2));
            const fig = el && el.closest ? el.closest("[data-qd]") : null;
            if (fig) {
                // the heading it sits under and the lines that lead into it say what it is meant to show
                const lead = [];
                let hd = null;
                for (let p = fig.previousElementSibling; p; p = p.previousElementSibling) {
                    if (/^H[1-4]$/.test(p.tagName)) { hd = p; break; }
                    if (p.matches("[data-qd]") || lead.length >= 2) continue;
                    const t = tx(p);
                    if (t) lead.unshift(t);
                }
                if (hd) L.push("The diagram is under the heading: " + pClip(tx(hd).replace(/^\d+\s*/, ""), 160));
                if (lead.length) L.push("Text just before the diagram: " + pClip(lead.join(" "), 600));
            }
            if (A && el) {
                const body = el.closest ? el.closest(".qa-body") : null;
                const pick = (k) => body && body.querySelector(".qa-sec--" + k + " .qa-sec__b");
                const keys = pick("takeaways"), ans = pick("answer");
                const pts = keys ? [...keys.querySelectorAll("li")].map(tx).filter(Boolean) : [];
                if (pts.length) L.push("The answer's key points: " + pClip(pts.map((t, i) => i + 1 + ". " + t).join(" "), 1100));
                else if (ans) L.push("How their answer starts: " + pClip(tx(ans), 1100));
            }
            return { text: L.join("\n").slice(0, 2600), round: q.round };
        }
        // Grade my answer: write your answer, and the AI compares it with this answer's key takeaways, extra points and
        // common mistakes (read from the page, folded or not). What you write stays in this page's memory only; it is
        // sent to the AI provider only when you tap Grade.
        function gradeBox(q, body, stops) {
            const ta = h("textarea", { class: "qa-grade__ta", rows: "6", placeholder: "Write or dictate your answer here, as you would say it in the interview", "aria-label": "Your answer", autocomplete: "off", spellcheck: "true" });
            const go = h("button", { type: "button", class: "qa-gate__b qa-grade__go" }, "Grade my answer");
            const out = h("div", { class: "qa-grade__out prose", "aria-live": "polite" });
            const wrap = h("details", { class: "qa-grade" }, h("summary", { class: "qa-grade__h" }, "Grade my answer"),
                h("p", { class: "qa-grade__t", text: "Write your answer and the AI checks it against this answer's key takeaways, extra points and common mistakes. It is not saved, and it goes to your AI provider only when you tap Grade." }),
                ta, h("div", { class: "qa-gate__row" }, go), out);
            let ctl = null;
            stops.push(() => { if (ctl) ctl.abort(); });
            const textOf = (k) => { const b = body.querySelector(".qa-sec--" + k + " .qa-sec__b"); return b ? b.innerText || b.textContent || "" : ""; };
            const clip = (t, n) => { t = String(t || "").replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(); return t.length > n ? t.slice(0, n) + "..." : t; };
            go.addEventListener("click", async () => {
                const mine = ta.value.trim();
                if (mine.length < 40) { toast("Write a few sentences first"); ta.focus(); return; }
                if (!window.__aiStream) { toast("Unlock the library to use the AI"); return; }
                if (window.__aiReady && !(await window.__aiReady())) { if (window.__aiKeys) window.__aiKeys(); return; }
                if (ctl) ctl.abort();
                ctl = new AbortController();
                go.disabled = true; go.textContent = "Grading...";
                out.textContent = "";
                const prompt = [
                    "You are an interviewer grading a candidate's answer. Grade only against the reference material below; do not invent requirements.",
                    "Interview round: " + (q.round || "") + ". Question: " + (q.title || ""),
                    "Reference key takeaways:\n" + clip(textOf("takeaways"), 2200),
                    "Reference extra points (what lifts an answer):\n" + clip(textOf("extra"), 1500),
                    "Common mistakes:\n" + clip(textOf("mistakes"), 1500),
                    "Candidate's answer:\n" + clip(mine, 4000),
                    "Reply in Markdown with: a score out of 10 on the first line; **Covered** (the takeaways the answer hits); **Missing** (takeaways it misses, most important first); **Mistakes** (any of the common mistakes it makes, or none); **Lift it** (two or three concrete sentences the candidate could add). Keep it under 250 words and quote the candidate's words when pointing at something."
                ].join("\n\n");
                let live = "", raf = 0;
                const draw = () => { raf = 0; out.textContent = ""; if (window.__mdRender) window.__mdRender(out, live); else out.textContent = live; };
                const r = await window.__aiStream(prompt, { signal: ctl.signal, deep: true, onPart: (t) => { live = t; if (!raf) raf = requestAnimationFrame(draw); } }).catch(() => ({ msg: "The AI could not answer. Try again soon." }));
                go.disabled = false; go.textContent = "Grade again";
                if (r && r.stop) return;
                if (r && r.text) { live = r.text + (r.by ? "\n\n*Graded by " + r.by + "*" : ""); draw(); }
                else { out.textContent = r && r.msg === "nokey" ? "Add a free Groq or Gemini key to use this." : (r && r.msg) || "The AI could not answer. Try again soon."; }
            });
            return wrap;
        }
        // What to send Claude to have this question's answer written or changed: the id is what finds it
        function claudeBox(q) {
            const req = "Question bank question " + q.pid + " (" + qUrl(q) + "): \"" + q.title + "\". " +
                (q.ans ? "Change its full answer: " : "Write its full answer, following QUESTION-BANK.md.");
            return h("div", { class: "qa-claude" },
                h("p", { class: "qa-claude__t", text: q.ans ? "To have this answer changed, copy this, add what to change, and send it to Claude:" : "No full answer yet. Copy this and send it to Claude to have one written:" }),
                h("p", { class: "qa-claude__q" }, h("code", { text: req })),
                h("div", { class: "qa-claude__b" },
                    h("button", { type: "button", class: "qb-act", onclick: () => copyText(req, "Copied. Send it to Claude") }, "Copy request"),
                    h("button", { type: "button", class: "qb-act", onclick: () => copyText(q.pid, "Id copied: " + q.pid) }, "Copy id " + q.pid)));
        }

        // A question without a full answer yet, on its own page: its link, Ask AI and notes, marks, and how to get an answer
        function drawQuestion(q) {
            const stops = [];
            const inRound = qs[q.sec].filter((x) => x.round === q.round).sort((a, b) => a.pos - b.pos);
            const at = inRound.indexOf(q), prevQ = inRound[at - 1], nextQ = inRound[at + 1];
            swipe = { prev: prevQ, next: nextQ };
            wrap.appendChild(pager("Questions in this round", prevQ && { href: qHref(prevQ), title: prevQ.title, t: "Previous question" }, nextQ && { href: qHref(nextQ), title: nextQ.title, t: "Next question" }));

            const el = h("article", { class: "qa qa--q" });
            const kind = KIND[q.kind];
            const facts = [
                q.companies.length ? "" : q.n ? "Asked at " + plural(q.n, "company", "companies") : "Practice question", // names show below as links
                monthName(q.asked) ? "Last asked " + monthName(q.asked) : "",
                kind ? kind[0] : "",
                q.diff || "",
            ].filter(Boolean);
            const marks = h("div", { class: "qa-marks", role: "group", "aria-label": "Your progress" });
            const fillMarks = () => {
                const s = statusOf(q);
                marks.textContent = "";
                const mark = (val, label) => h("button", { type: "button", class: "qb-act qb-act--" + label.toLowerCase(), "aria-pressed": String(s === val), onclick: () => { setStatus(q, statusOf(q) === val ? 0 : val); fillMarks(); } }, label);
                add(marks, [mark(1, "Practised"), mark(2, "Nailed"), h("button", {
                    type: "button", class: "qb-act qb-act--star", "aria-pressed": String(starred(q.pid)), "aria-label": starred(q.pid) ? "Unstar" : "Star", title: starred(q.pid) ? "Unstar" : "Star to come back to it",
                    onclick: () => { setStatus(q, null, !starred(q.pid)); fillMarks(); },
                }, "★"), q.code ? practiseLink(q) : null, linkBtn(q),
                q.url ? h("a", { class: "qb-act qb-act--src", href: q.url, target: "_blank", rel: "noopener noreferrer", title: "Open where this question came from" }, "Source") : null]);
            };
            el.appendChild(h("header", { class: "qa-head" },
                h("p", { class: "qb-kicker" }, h("a", { href: "#r=" + q.sec + "/" + slug(q.round), text: q.round }), " · Question " + (at + 1) + " of " + inRound.length),
                h("h1", { class: "qa-title", text: q.title }),
                h("p", { class: "qa-facts" }, facts.map((f) => h("span", { text: f }))),
                coLine(q),
                marks));
            fillMarks();

            // The question itself is page text, so it can be highlighted, noted and asked about like any answer
            const body = h("div", { class: "qa-body" });
            const qText = h("p", { class: "qa-qtext", text: q.title });
            const box = h("div", { class: "qa-sec__b prose" }, qText);
            if (q.roles.length) box.appendChild(h("p", { class: "qa-qmeta" }, h("strong", { text: "Roles: " }), q.roles.join(", ")));
            const askBtn = h("button", { type: "button", class: "qb-act qb-act--ai", title: "Ask the AI about this question: how to approach it, a model answer, follow-ups" }, "Ask AI about it");
            box.appendChild(h("div", { class: "qa-qtools" }, askBtn, h("span", { class: "qa-qtools__t", text: "Or select any words to highlight them, add a note or ask about just that part." })));
            const det = h("details", { class: "qa-sec qa-sec--ask", open: true },
                h("summary", { class: "qa-sec__h" }, h("h2", { text: "The question" }), h("span", { class: "qa-sec__chev", "aria-hidden": "true" })),
                box);
            body.appendChild(det);
            el.appendChild(body);
            el.appendChild(h("footer", { class: "qa-end" },
                claudeBox(q),
                nextQ ? h("a", { class: "qa-next", href: qHref(nextQ) }, h("span", { class: "qa-next__k", text: "Next question · " + q.round }), h("span", { class: "qa-next__t", text: nextQ.title })) : null,
                h("p", { class: "qb-note", text: "Your notes and AI chats on this question stay with it, and are still there once it has a full answer." })));
            wrap.appendChild(el);

            if (window.__enhanceProse) { try { window.__enhanceProse(body); } catch (e) { /* the page still reads */ } }
            let hl = null;
            if (window.__highlights) { try { hl = window.__highlights(body, { path: "/locked/questions/a/" + q.pid + "/", context: () => answerCtx(q, null, null) }); } catch (e) { hl = null; } }
            askBtn.addEventListener("click", () => {
                if (hl && hl.ask) hl.ask(qText);
                else toast("Unlock the library to ask the AI");
            });
            stops.push(() => { if (hl && hl.cleanup) { try { hl.cleanup(); } catch (e) { /* gone */ } } });
            answer = { q, el, marks: () => { fillMarks(); }, stop: () => stops.forEach((f) => f()) };
        }
        function drawGone(id) {
            wrap.appendChild(h("div", { class: "qb-empty" },
                h("p", { text: "No question with the id " + id + " is on this page. It may have been merged into another question or removed in a monthly update." }),
                h("p", null, "Search for it from ", h("a", { href: "#s=" + view.sec, text: "all rounds" }), ", or ask Claude to look up id " + id + " in question-bank/ledger.json.")));
        }

        function drawRelated(box, rel, q) {
            if (!Array.isArray(rel) || !rel.length) return;
            const byText = new Map();
            for (const sec of [q.sec, q.sec === "main" ? "ai" : "main"]) qs[sec].forEach((x) => { const k = normT(x.title); if (!byText.has(k)) byText.set(k, x); });
            const ul = h("ul", { class: "qa-rel" });
            rel.forEach((t) => {
                const x = byText.get(normT(t));
                if (x && x.pid === q.pid) return;
                ul.appendChild(h("li", null,
                    x && x.ans ? h("a", { href: qHref(x) }, h("span", { text: t }), h("span", { class: "qb-badge qb-badge--ans", text: "Full answer" }))
                        : x ? h("a", { href: qHref(x) }, h("span", { text: t }), h("span", { class: "qa-rel__r", text: x.round }))
                            : h("span", { text: t })));
            });
            box.prepend(ul);
        }
        function spokenTools(box, sum) {
            // What you say goes in your own speech bubble
            const bubble = h("div", { class: "qa-bubble" });
            while (box.firstChild) bubble.appendChild(box.firstChild);
            box.appendChild(bubble);
            const text = () => bubble.innerText.replace(/\s+\n/g, "\n").trim();
            const tools = h("div", { class: "qa-say" });
            tools.appendChild(h("button", { type: "button", class: "qb-act", onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(text()).then(() => toast("Copied"), () => toast("Copy did not work here")); } }, "Copy"));
            if ("speechSynthesis" in window && window.SpeechSynthesisUtterance) {
                const btn = h("button", { type: "button", class: "qb-act", "aria-pressed": "false" }, "Read aloud");
                btn.addEventListener("click", () => {
                    const ss = window.speechSynthesis;
                    if (ss.speaking) { ss.cancel(); btn.setAttribute("aria-pressed", "false"); btn.textContent = "Read aloud"; return; }
                    const u = new SpeechSynthesisUtterance(text());
                    u.rate = 1;
                    u.onend = u.onerror = () => { btn.setAttribute("aria-pressed", "false"); btn.textContent = "Read aloud"; };
                    ss.speak(u);
                    btn.setAttribute("aria-pressed", "true");
                    btn.textContent = "Stop";
                });
                tools.appendChild(btn);
            }
            box.prepend(tools);
            sum.addEventListener("click", (e) => { if (e.target.closest(".qa-say")) e.preventDefault(); });
        }
        // Follow-ups: answer out loud, open, then say whether you had it. The count is for this visit only.
        // Your follow-up marks and self-check picks are kept per answer (numbers only, no text), in the synced study data
        const resKey = (pid) => "qb:res:" + pid;
        const resGet = (pid) => { try { const v = JSON.parse(store().getItem(resKey(pid)) || "null"); return v && typeof v === "object" ? { f: v.f && typeof v.f === "object" ? v.f : {}, c: v.c && typeof v.c === "object" ? v.c : {}, t: +v.t || 0 } : { f: {}, c: {}, t: 0 }; } catch (e) { return { f: {}, c: {}, t: 0 }; } };
        const resSet = (pid, fn) => { if (!pid) return; const v = resGet(pid); fn(v); v.t = Date.now(); try { store().setItem(resKey(pid), JSON.stringify(v)); } catch (e) { /* full */ } };
        function followTools(box, pid) {
            const fus = [...box.querySelectorAll(".qa-fu")];
            if (!fus.length) return;
            const rated = new Map();
            const bar = h("div", { class: "qa-meter" });
            const fill = h("span", { class: "qa-meter__fill" });
            const txt = h("span", { class: "qa-meter__t" });
            const draw = () => {
                const got = [...rated.values()].filter((v) => v === 1).length;
                fill.style.width = Math.round((rated.size / fus.length) * 100) + "%";
                txt.textContent = rated.size ? got + " of " + fus.length + " you had · " + (rated.size - got) + " to go over" : "Answer each one out loud, then open it and mark it";
            };
            add(bar, [h("span", { class: "qa-meter__bar" }, fill), txt]);
            box.prepend(bar);
            fus.forEach((d, i) => {
                const a = d.querySelector(".qa-fu__a");
                if (!a) return;
                d.querySelector("summary").prepend(h("span", { class: "qa-fu__n", text: String(i + 1) }));
                const set = (btn, val, save) => {
                    rated.set(i, val);
                    btn.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
                    d.classList.toggle("is-got", val === 1);
                    d.classList.toggle("is-miss", val === 0);
                    if (save) resSet(pid, (v) => { v.f[i] = val; });
                    draw();
                };
                const mk = (val, label) => h("button", { type: "button", class: "qa-rate qa-rate--" + (val ? "yes" : "no"), "aria-pressed": "false", "data-v": String(val), onclick: (e) => set(e.currentTarget, val, true) }, label);
                const row = h("div", { class: "qa-rate__row" }, h("span", { class: "qa-rate__q", text: "Did you have it?" }), mk(1, "Got it"), mk(0, "Not yet"));
                a.appendChild(row);
                const was = pid ? resGet(pid).f[i] : undefined;
                if (was === 0 || was === 1) set(row.querySelector('[data-v="' + was + '"]'), was, false);
            });
            draw();
        }
        // Self-check: pick an option, see whether it was right and why
        function checkTools(box, pid, qq) {
            const qsx = [...box.querySelectorAll("[data-mc]")];
            if (!qsx.length) return;
            const score = h("p", { class: "qa-score" });
            const again = h("button", { type: "button", class: "qa-tool", hidden: true }, "Try again");
            const draw = () => {
                const done = qsx.filter((x) => x.classList.contains("is-done")), right = done.filter((x) => x.classList.contains("is-right")).length;
                score.textContent = done.length ? right + " of " + done.length + " right" + (done.length === qsx.length ? (right === qsx.length ? ". All of them." : ". Read the reasons and try again later.") : "") : qsx.length + " questions. Pick one answer each.";
                again.hidden = !done.length;
            };
            again.addEventListener("click", () => {
                resSet(pid, (v) => { v.c = {}; });
                qsx.forEach((x) => { x.classList.remove("is-done", "is-right", "is-wrong"); x.querySelectorAll(".qa-mc__b").forEach((b) => { b.disabled = false; b.classList.remove("is-pick", "is-ok", "is-bad"); }); const w = x.querySelector(".qa-mc__why"); if (w) { w.hidden = true; const v = w.querySelector(".qa-mc__v"); if (v) v.remove(); } });
                draw();
            });
            const pickIt = (x, b, save) => {
                    const ok = b.dataset.ok === "1";
                    if (save) { const j = qsx.indexOf(x), n = [...x.querySelectorAll(".qa-mc__b")].indexOf(b); resSet(pid, (v) => { v.c[j] = n; }); }
                    x.classList.add("is-done", ok ? "is-right" : "is-wrong");
                    x.querySelectorAll(".qa-mc__b").forEach((o) => { o.disabled = true; if (o.dataset.ok === "1") o.classList.add("is-ok"); });
                    b.classList.add("is-pick");
                    if (!ok) b.classList.add("is-bad");
                    const w = x.querySelector(".qa-mc__why");
                    if (w) { w.hidden = false; w.prepend(h("strong", { class: "qa-mc__v", text: ok ? "Right. " : "Not quite. " })); }
                    // A wrong pick can become a flashcard in your question bank cards, after you look it over
                    if (!ok && w && qq && window.__cardEditor && !w.querySelector(".qa-mc__card")) {
                        const plain = (el) => (el ? (el.innerText || el.textContent || "") : "").replace(/\s+/g, " ").trim();
                        const stem = x.querySelector(".qa-mc__q") ? x.querySelector(".qa-mc__q").cloneNode(true) : null;
                        if (stem) { const n = stem.querySelector(".qa-mc__n"); if (n) n.remove(); }
                        const right = x.querySelector('.qa-mc__b[data-ok="1"]');
                        const why = w.cloneNode(true); why.querySelectorAll(".qa-mc__v, .qa-mc__card").forEach((e) => e.remove());
                        w.appendChild(h("button", { type: "button", class: "qa-tool qa-mc__card", onclick: () => window.__cardEditor({
                            book: "questions",
                            qt: plain(stem) + "\n(" + qq.title + ")",
                            at: plain(right) + (plain(why) ? "\n" + plain(why) : ""),
                            where: "Question bank · " + qq.title,
                            href: "/locked/questions/#q=" + qq.pid
                        }) }, "Make it a flashcard"));
                    }
                    draw();
            };
            qsx.forEach((x) => {
                x.addEventListener("click", (e) => {
                    const b = e.target.closest(".qa-mc__b");
                    if (!b || x.classList.contains("is-done")) return;
                    pickIt(x, b, true);
                });
            });
            // the picks from last time, shown as they were (Try again clears them)
            const was = pid ? resGet(pid).c : {};
            qsx.forEach((x, j) => { const n = was[j]; const b = Number.isInteger(n) ? x.querySelectorAll(".qa-mc__b")[n] : null; if (b) pickIt(x, b, false); });
            const deck = h("button", { type: "button", class: "qa-tool", hidden: true }, "My question cards");
            deck.addEventListener("click", openQCards);
            box.prepend(h("div", { class: "qa-score__row" }, score, again, deck));
            if (window.__customCards) window.__customCards("questions").then((c) => { if (c.length) { deck.hidden = false; deck.textContent = "My question cards (" + c.length + ")"; } }, () => {});
            draw();
        }
        // The cards you made from questions you missed, as one deck
        async function openQCards() {
            if (!window.__flashcards || !window.__customCards) { toast("Unlock the library first"); return; }
            const cards = await window.__customCards("questions").catch(() => []);
            if (!cards.length) { toast("No question cards yet. A wrong self-check answer offers Make it a flashcard."); return; }
            window.__flashcards("questions", "Question bank: my cards", cards, false, () => {}, { scope: null });
        }
        window.__qbCards = openQCards;

        // ── Drawing on a diagram: S Pen, mouse or finger, kept per answer and diagram (window.__qdInk in components.js) ──
        // Strokes are in the diagram's own coordinates, so they stay on the same boxes in the answer and in full screen,
        // at any zoom. The S Pen's side button or eraser end rubs out; a finger scrolls or pans.
        const SVGNS = "http://www.w3.org/2000/svg";
        const INK_C = [["fg", "Ink"], ["#ef4444", "Red"], ["#3b82f6", "Blue"], ["#16a34a", "Green"], ["#f59e0b", "Amber"], ["#8b5cf6", "Purple"]];
        const INK_W = [[2.5, "Thin"], [5, "Medium"], [9, "Thick"]];
        // Tools: [key, label, tip]. A stroke's k is its tool (none for the pen); shapes keep two points, text one point and its words
        const INK_T = [
            ["pen", "Pen", "Draw freehand"],
            ["hl", "Highlight", "A see-through marker, to colour over boxes and labels"],
            ["line", "Line", "A straight line: press, drag, let go"],
            ["arrow", "Arrow", "A straight arrow: press where it starts, let go where it points"],
            ["rect", "Box", "A rectangle: drag from one corner to the other"],
            ["ellipse", "Circle", "A circle or oval: drag across it"],
            ["text", "Text", "Tap where the words go, then type them"],
            ["move", "Move", "Drag a label, a note from Ask AI or anything you drew to another place"],
            ["lasso", "Lasso", "Circle what you drew, labels or notes to select them (a tap picks one), then drag, recolour or delete them together"],
            ["erase", "Eraser", "Rub out. The S Pen's side button or eraser end rubs out with any tool"],
        ];
        const INK_SHAPES = ["line", "arrow", "rect", "ellipse"];
        const INK_ICON = {
            pen: "M4 16l1-4 8-8 3 3-8 8-4 1z",
            hl: "M6 13l5-9 4 2-5 9zM6 13l-1 3 3-1M4 18h12",
            line: "M4 16L16 4",
            arrow: "M4 16L16 4M9 4h7v7",
            rect: "M3.5 5.5h13v9h-13z",
            ellipse: "M3 10a7 5 0 1 0 14 0a7 5 0 1 0-14 0",
            text: "M5 5h10M10 5v11M7.5 16h5",
            move: "M10 2.5v15M2.5 10h15M10 2.5l-2.5 2.5M10 2.5l2.5 2.5M10 17.5l-2.5-2.5M10 17.5l2.5-2.5M2.5 10l2.5-2.5M2.5 10l2.5 2.5M17.5 10l-2.5-2.5M17.5 10l-2.5 2.5",
            erase: "M8.5 16.5L3.5 11.5l7-7 6 6-6 6zM6.5 8.5l6 6M8.5 16.5H17",
            lasso: "M10 3.5c4.4 0 7 1.9 7 4.6s-2.6 4.6-7 4.6c-1.5 0-2.9-.2-4-.6M10 3.5c-4.4 0-7 1.9-7 4.6 0 1.4.8 2.6 2.2 3.4M5.2 11.5c-1 .6-1.5 1.6-1.2 2.6.4 1.3 2 1.8 3.4 1.2M7.4 15.3c-.4 1-.3 1.9.5 2.2",
            undo: "M7 5L3 9l4 4M3 9h9a5 5 0 0 1 0 10H8",
            redo: "M13 5l4 4-4 4M17 9H8a5 5 0 0 0 0 10h4",
        };
        const inkIcon = (k) => {
            const s = document.createElementNS(SVGNS, "svg");
            s.setAttribute("viewBox", "0 0 20 20"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "qd-ic");
            const p = document.createElementNS(SVGNS, "path");
            p.setAttribute("d", INK_ICON[k] || "");
            s.appendChild(p);
            return s;
        };
        const inkPref = () => {
            const d = { c: "#ef4444", w: 2.5, t: "pen", er: "part" };
            try {
                const v = JSON.parse(localStorage.getItem("qd-ink") || "{}") || {};
                return { c: INK_C.some((x) => x[0] === v.c) ? v.c : d.c, w: INK_W.some((x) => x[0] === v.w) ? v.w : d.w, t: INK_T.some((x) => x[0] === v.t && v.t !== "erase") ? v.t : d.t, er: v.er === "stroke" ? "stroke" : "part" };
            } catch (e) { return d; }
        };
        const inkSetPref = (v) => { try { localStorage.setItem("qd-ink", JSON.stringify(Object.assign(inkPref(), v))); } catch (e) { /* blocked */ } };
        const inkUid = () => (Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 12);
        const inkPts = (p) => String(p || "").trim().split(/\s+/).map((x) => x.split(",").map(Number)).filter((x) => x.length === 2 && isFinite(x[0]) && isFinite(x[1]));
        const inkFmt = (a) => a.map((q) => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" ");
        const inkFs = (w) => Math.round(12 + w * 2); // text size for a width: Thin 17, Medium 22, Thick 30
        const hlW = (w) => w * 3 + 6; // the highlighter is wider than the pen at the same setting
        function inkPathD(p) {
            const a = Array.isArray(p) ? p : inkPts(p);
            if (!a.length) return "";
            if (a.length === 1) return "M" + a[0][0] + " " + a[0][1] + "l0.01 0";
            let d = "M" + a[0][0] + " " + a[0][1];
            for (let i = 1; i < a.length - 1; i++) d += "Q" + a[i][0] + " " + a[i][1] + " " + ((a[i][0] + a[i + 1][0]) / 2).toFixed(1) + " " + ((a[i][1] + a[i + 1][1]) / 2).toFixed(1);
            const z = a[a.length - 1];
            return d + "L" + z[0] + " " + z[1];
        }
        const arrowHead = (a, b, w) => {
            const L = Math.max(10, w * 3.2), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), s = 0.45;
            return [[b[0] - L * Math.cos(ang - s), b[1] - L * Math.sin(ang - s)], [b[0] - L * Math.cos(ang + s), b[1] - L * Math.sin(ang + s)]];
        };
        // A shape's outline as polylines (for drawing, rubbing out and hit tests)
        function shapeLines(k, a, w) {
            if (a.length < 2) return [a];
            const p = a[0], q = a[a.length - 1];
            if (k === "line") return [[p, q]];
            if (k === "arrow") { const hd = arrowHead(p, q, w); return [[p, q], [hd[0], q, hd[1]]]; }
            if (k === "rect") return [[p, [q[0], p[1]], q, [p[0], q[1]], p]];
            const cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2, rx = Math.abs(q[0] - p[0]) / 2, ry = Math.abs(q[1] - p[1]) / 2, out = [];
            for (let i = 0; i <= 48; i++) { const t = (i / 48) * Math.PI * 2; out.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); }
            return [out];
        }
        const shapeD = (k, a, w) => {
            if (a.length < 2) return a.length ? "M" + a[0][0] + " " + a[0][1] + "l0.01 0" : "";
            if (k === "ellipse") {
                const p = a[0], q = a[a.length - 1], cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2, rx = Math.max(0.5, Math.abs(q[0] - p[0]) / 2), ry = Math.max(0.5, Math.abs(q[1] - p[1]) / 2);
                return "M" + (cx - rx).toFixed(1) + " " + cy.toFixed(1) + "a" + rx.toFixed(1) + " " + ry.toFixed(1) + " 0 1 0 " + (2 * rx).toFixed(1) + " 0a" + rx.toFixed(1) + " " + ry.toFixed(1) + " 0 1 0 " + (-2 * rx).toFixed(1) + " 0";
            }
            return shapeLines(k, a, w).map((l) => "M" + l.map((q) => q[0].toFixed(1) + " " + q[1].toFixed(1)).join("L")).join("") + (k === "rect" ? "Z" : "");
        };
        // Points along a polyline no further apart than step, so a rubber that passes between two saved points still hits
        const densify = (a, step) => {
            if (a.length < 2) return a.slice();
            const out = [a[0]];
            for (let i = 1; i < a.length; i++) {
                const p = a[i - 1], q = a[i], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
                for (let j = 1; j <= n; j++) out.push([p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n]);
            }
            return out;
        };
        const inkLines = (s, step) => (!s.k || s.k === "hl" ? [densify(inkPts(s.p), step)] : shapeLines(s.k, inkPts(s.p), s.w).map((l) => densify(l, step)));
        // A note from Ask AI is text with a width (bw): it wraps inside a card whose top left corner is its point. Its words
        // are Markdown (older notes are plain text, which reads the same): headings and **bold** lines in bold, lists with
        // their bullets or numbers and a hanging indent, code in a fixed-width font, a small gap between paragraphs. A long
        // note shows its first NOTE_FOLD lines and a Read more row; Read more opens it in place (this device, this visit)
        const noteFs = (w) => Math.round(inkFs(w) * 0.86); // Thin 15, Medium 19, Thick 26
        const NOTE_FOLD = 8, NOTE_PAD = 16, NOTE_LEFT = 22, NOTE_GAP = 16;
        // How far each note card is shown below its saved place (by id), so cards never overlap or touch: worked out on every
        // paint (diagramInk spread), never saved. A note opened with Read more pushes the ones under it down
        const noteDy = new Map();
        const noteAt0 = (s) => { const a = inkPts(s.p)[0] || [0, 0]; return s.bw && s.id && noteDy.has(s.id) ? [a[0], a[1] + noteDy.get(s.id)] : a; };
        const noteOpen = new Set();
        // A line of Markdown as styled runs: **bold**, `code`; links keep their words, other marks are dropped
        const noteRuns = (t) => {
            const out = [];
            String(t || "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").split(/(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__)/).forEach((seg, i) => {
                if (!seg) return;
                if (i % 2) { const c = seg[0] === "`"; out.push({ t: c ? seg.slice(1, -1) : seg.slice(2, -2), b: !c, c }); }
                else out.push({ t: seg.replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,;:!?]|$)/g, "$1$2") });
            });
            return out;
        };
        // A point's lead term ("**Invocation** - When ...", "Invocation, When ...", "Owner: The ..."): kept as lead, and the
        // point's words after it. Only a short lead (up to five words) counts; plain text needs a comma or colon and then a capital
        const leadOf = (blk, plain) => {
            const runs = blk.runs || [], r0 = runs[0];
            if (!r0 || r0.c || runs.length > 400) return blk;
            let lead = "", rest = null;
            if (r0.b && runs.length > 1) {
                const t1 = runs[1].t, m = /^\s*(?:[:,.]|\s[-\u2013\u2014]|[-\u2013\u2014])?\s*/.exec(t1);
                if (!/[:.]\s*$/.test(r0.t) && !/[:,.\-\u2013\u2014]/.test(m[0])) return blk; // "**Cache** keeps ..." is a sentence, not a lead
                lead = r0.t.replace(/[\s:.,]+$/, "").trim();
                rest = [Object.assign({}, runs[1], { t: t1.slice(m[0].length) })].concat(runs.slice(2));
            } else if (plain && !r0.b) {
                const m = /^([A-Z][A-Za-z0-9'\u2019/&+.()\- ]{0,44}?)\s*(?::\s+|,\s+(?=[A-Z])|\s[-\u2013\u2014]\s+)(?=\S)/.exec(r0.t);
                if (!m) return blk;
                lead = m[1].trim();
                rest = [Object.assign({}, r0, { t: r0.t.slice(m[0].length) })].concat(runs.slice(1));
            }
            if (!lead || lead.length > 48 || lead.split(/\s+/).length > 5 || !rest || !rest.some((r) => r.t.trim())) return blk;
            return Object.assign({}, blk, { lead, runs: [{ t: lead + ":", b: true, lead: true }].concat(rest.filter((r) => r.t).map((r, i) => (i ? r : Object.assign({}, r, { t: " " + r.t.replace(/^\s+/, "") })))) });
        };
        // The note as blocks: { k: "h" | "p" | "li" | "code" | "gap", mark, depth, runs, lead? }
        const noteBlocks = (tx) => {
            const out = [];
            let fence = false;
            String(tx || "").replace(/\r/g, "").split("\n").forEach((raw) => {
                if (/^\s*(```|~~~)/.test(raw)) { fence = !fence; return; }
                if (fence) { out.push({ k: "code", runs: [{ t: raw.replace(/\t/g, "    ") || " ", c: true }] }); return; }
                const line = raw.replace(/\s+$/, "");
                if (!line.trim()) { if (out.length && out[out.length - 1].k !== "gap") out.push({ k: "gap" }); return; }
                let m;
                if ((m = line.match(/^\s*#{1,6}\s+(.*)$/)) || (m = line.match(/^\s*\*\*([^*]+)\*\*:?\s*$/))) { out.push({ k: "h", runs: [{ t: m[1].replace(/[*_`]/g, ""), b: true }] }); return; }
                if (/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)) return; // a table's rule line
                if (/^\s*\|.*\|\s*$/.test(line)) { out.push({ k: "p", runs: noteRuns(line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()).filter(Boolean).join("  ·  ")) }); return; }
                const ind = (line.match(/^\s*/)[0].replace(/\t/g, "    ").length >= 2) ? 1 : 0;
                if ((m = line.match(/^\s*[-*+•]\s+(.*)$/))) { out.push(leadOf({ k: "li", mark: "•", depth: ind, runs: noteRuns(m[1]) }, true)); return; }
                if ((m = line.match(/^\s*(\d{1,3}[.)])\s+(.*)$/))) { out.push(leadOf({ k: "li", mark: m[1].replace(")", "."), depth: ind, runs: noteRuns(m[2]) }, true)); return; }
                if ((m = line.match(/^\s*>\s?(.*)$/))) { out.push({ k: "p", q: 1, runs: noteRuns(m[1]) }); return; }
                out.push(leadOf({ k: "p", runs: noteRuns(line.trim()) }, false));
            });
            while (out.length && out[out.length - 1].k === "gap") out.pop();
            return out.length ? out : [{ k: "p", runs: [{ t: "" }] }];
        };
        // How wide a run of text is, in font sizes (estimated: the browser's own measure is not ready while a note is placed)
        const runW = (t, r) => [...t].reduce((a, ch) => a + (r.c ? 0.6 : /[ilIjtf.,:;'!|()\[\]]/.test(ch) ? 0.3 : /[mwMW@%]/.test(ch) ? 0.86 : /[A-Z0-9#&]/.test(ch) ? 0.64 : ch === " " ? 0.28 : 0.53) * (r.b && !r.c ? 1.06 : 1), 0);
        // Lines that fit: each { runs, x (indent), mark?, k }. Words never split unless a word alone is wider than the line
        const noteWrap = (blk, room, fs) => {
            const lines = [];
            const markW = blk.k === "li" ? Math.max(1.1, runW(blk.mark + " ", {}) + 0.25) * fs : 0, x0 = blk.k === "li" ? blk.depth * fs * 1.1 : blk.q ? fs * 0.7 : 0;
            const width = Math.max(fs * 4, room - x0 - markW);
            let cur = [], used = 0;
            const push = () => { lines.push({ runs: cur, x: x0 + markW, k: blk.k, q: blk.q, mark: !lines.length && blk.k === "li" ? { t: blk.mark, x: x0 } : null }); cur = []; used = 0; };
            // A word is one or more pieces with no space between them ("Ledger" and "," when only "Ledger" names a part):
            // it is measured whole, so a word breaks the line the same way whether or not its pieces name parts
            const same = (a, b) => a.b === b.b && a.c === b.c && a.ref === b.ref && !a.lead === !b.lead;
            const addWord = (pcs) => {
                if (pcs.length > 1 && runW(pcs.map((p) => p.t).join(""), pcs[0]) * fs > width) pcs = [{ t: pcs.map((p) => p.t).join(""), b: pcs[0].b, c: pcs[0].c, lead: pcs[0].lead }]; // too long for a line: split as plain text
                let ww = pcs.reduce((a, p) => a + runW(p.t, p) * fs, 0);
                const sp = cur.length && used ? 0.28 * fs : 0;
                if (blk.k !== "code" && used && used + sp + ww > width) push();
                if (pcs.length === 1) {
                    const r = pcs[0];
                    let w = r.t;
                    while (ww > width && w.length > 1) { // one long word (a URL, a long identifier): split it
                        let n = w.length;
                        while (n > 1 && runW(w.slice(0, n), r) * fs > width - used) n--;
                        cur.push({ t: (used && cur.length ? " " : "") + w.slice(0, n), b: r.b, c: r.c, ref: r.ref, lead: r.lead }); push();
                        w = w.slice(n); ww = runW(w, r) * fs;
                    }
                    pcs = [Object.assign({}, r, { t: w })];
                }
                const sp2 = used ? 0.28 * fs : 0;
                pcs.forEach((r, i) => {
                    const lead = !i && used ? " " : "";
                    const last = cur[cur.length - 1];
                    if (last && same(last, r)) last.t += lead + r.t; else cur.push({ t: lead + r.t, b: r.b, c: r.c, ref: r.ref, lead: r.lead });
                });
                used += sp2 + ww;
            };
            if (blk.k === "code") {
                const t = blk.runs[0].t;
                let s = "";
                [...t].forEach((ch) => { if (runW(s + ch, { c: true }) * fs > width) { cur = [{ t: s, c: true }]; push(); s = ""; } s += ch; });
                cur = [{ t: s, c: true }]; push();
                return lines;
            }
            const words = [];
            let glue = false;
            blk.runs.forEach((r) => String(r.t).split(/(\s+)/).forEach((p) => {
                if (!p) return;
                if (/^\s+$/.test(p)) { glue = false; return; }
                const pc = { t: p, b: r.b, c: r.c, ref: r.ref, lead: r.lead };
                if (glue && words.length) words[words.length - 1].push(pc); else words.push([pc]);
                glue = true;
            }));
            words.forEach(addWord);
            if (cur.length || !lines.length) push();
            return lines;
        };
        // ── A note's parts, found by themselves ──
        // A note added from one part's chat keeps that part (pt, its data-qp line) and opens with an "About" line naming it.
        // Every box, arrow and group of the diagram that the note's words name ("Ledger", "Payments service → Risk engine")
        // is underlined in the note: a tap lights that part up on the diagram (and opens it while picking), a mouse or pen
        // over it lights it up too. Only a part's first mention in a note is marked, so the note stays calm to read
        const refEsc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
        // The short name a part goes by ("Ledger", "Payments service → Risk engine"), for the About line
        const refName = (pt) => {
            pt = String(pt || "");
            let m;
            if ((m = pt.match(/^Arrow(?: labelled)?: (.+?) (<->|->) (.+?)(?:: .*)?$/))) return m[1] + (m[2] === "<->" ? " ↔ " : " → ") + m[3].replace(/ \(dashed\)$/, "");
            if (/^Box: /.test(pt)) return pClip0(pt.slice(5).replace(/ \[in [^\]]*\]$/, ""), 60);
            if (/^Group: /.test(pt)) return pClip0(pt.slice(7).replace(/ \(holds .*\)$/, ""), 60);
            if (/^Note: /.test(pt)) return "the note “" + pClip0(pt.slice(6), 40) + "”";
            if (/^My note on the diagram: /.test(pt)) return "my note “" + pClip0(pt.slice(24), 40) + "”";
            return pClip0(pt, 60);
        };
        const pClip0 = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; };
        // What a diagram's parts are called, longest first, arrows before boxes (worked out once per drawing)
        function noteRefs(svg) {
            if (!svg) return null;
            if (svg.__qdRefs) return svg.__qdRefs;
            const out = [], got = new Set();
            out.info = new Map(); // each part's colour class and element (the note's tag takes its colour and icon)
            const add = (pt, src, pri, exact) => { try { out.push({ pt, re: new RegExp(src, exact ? "g" : "gi"), pri }); } catch (e) { /* an odd name */ } };
            svg.querySelectorAll("g.qd-e[data-qp], g.qd-lab[data-qp], g.qd-n[data-qp], g.qd-grp[data-qp]").forEach((el) => {
                const pt = el.getAttribute("data-qp");
                if (!pt || got.has(pt)) return;
                got.add(pt);
                out.info.set(pt, { cls: (/\bqd-c-[a-z]+\b/.exec(el.getAttribute("class") || "") || [""])[0], el });
                let m;
                if ((m = pt.match(/^Arrow: (.+?) (<->|->) (.+?)(?:: .*)?$/))) {
                    const a = m[1].trim(), b = m[3].replace(/ \(dashed\)$/, "").trim(), sep = "\\s*(?:→|->|–>|\u2014>|⟶|=>|↔|<->|to)\\s*", tail = "(?:\\s+(?:arrow|edge|link|call))?";
                    if (a.length < 2 || b.length < 2) return;
                    add(pt, refEsc(a) + sep + refEsc(b) + tail, 3000 + a.length + b.length);
                    if (m[2] === "<->") add(pt, refEsc(b) + sep + refEsc(a) + tail, 3000 + a.length + b.length);
                    return;
                }
                let name = "";
                if (/^Box: /.test(pt)) name = [...el.querySelectorAll("text.qd-l")].map((t) => t.textContent.trim()).filter(Boolean).join(" ") || refName(pt).replace(/ \([^)]*\)$/, "");
                else if (/^Group: /.test(pt)) name = refName(pt);
                name = name.replace(/\s+/g, " ").trim();
                if (name.length < 3 && !/^[A-Z0-9]{2}$/.test(name)) return;
                // a short name in capitals (API, CDN, DB) counts only in capitals, so "api" inside a word or a sentence is left alone
                add(pt, refEsc(name), name.length, /^[A-Z0-9]{2,5}$/.test(name));
            });
            out.sort((x, y) => y.pri - x.pri);
            out.key = out.map((r) => r.pt).join("|").length + ":" + out.length;
            svg.__qdRefs = out;
            return out;
        }
        const isWordCh = (c) => !!c && /[A-Za-z0-9_]/.test(c);
        // Split a block's runs where they name a part: those pieces carry ref (the part's line). seen: parts already marked
        function refRuns(runs, refs, seen) {
            if (!refs || !refs.length || !runs.length) return runs;
            const text = runs.map((r) => r.t).join("");
            const code = [];
            let at = 0;
            runs.forEach((r) => { if (r.c || r.lead) code.push([at, at + r.t.length]); at += r.t.length; }); // never inside code or a lead term
            const hits = [];
            const free = (s, e) => !hits.some((h) => s < h[1] && e > h[0]) && !code.some((c) => s < c[1] && e > c[0]);
            refs.forEach((r) => {
                if (seen.has(r.pt)) return;
                r.re.lastIndex = 0;
                let m;
                while ((m = r.re.exec(text))) {
                    if (!m[0]) { r.re.lastIndex++; continue; }
                    const s = m.index, e = s + m[0].length;
                    if (!isWordCh(text[s - 1]) && !isWordCh(text[e]) && free(s, e)) { hits.push([s, e, r.pt]); seen.add(r.pt); break; }
                }
            });
            if (!hits.length) return runs;
            const out = [];
            at = 0;
            runs.forEach((r) => {
                const s0 = at, e0 = at + r.t.length;
                at = e0;
                const cuts = [s0, e0];
                hits.forEach((h) => { if (h[0] > s0 && h[0] < e0) cuts.push(h[0]); if (h[1] > s0 && h[1] < e0) cuts.push(h[1]); });
                cuts.sort((a, b) => a - b);
                for (let i = 0; i < cuts.length - 1; i++) {
                    if (cuts[i] === cuts[i + 1]) continue;
                    const h = hits.find((x) => cuts[i] >= x[0] && cuts[i + 1] <= x[1]);
                    const piece = Object.assign({}, r, { t: text.slice(cuts[i], cuts[i + 1]) });
                    if (h) piece.ref = h[2];
                    out.push(piece);
                }
            });
            return out;
        }
        const noteCache = new Map();
        // A block's runs cut after its first sentence (a summary up to 220 characters), or null when there is none to cut
        const sentSplit = (runs) => {
            const text = runs.map((r) => r.t).join("");
            const m = /^[\s\S]{12,220}?[.!?](?=\s+["“(]?[A-Z0-9])/.exec(text);
            if (!m || /\b(?:e\.g|i\.e|etc|vs|Mr|Dr|St)\.$/.test(m[0])) return null;
            const n = m[0].length, a = [], b = [];
            let at = 0;
            runs.forEach((r) => {
                const s0 = at, e0 = at + r.t.length;
                at = e0;
                if (e0 <= n) a.push(r);
                else if (s0 >= n) b.push(r);
                else { a.push(Object.assign({}, r, { t: r.t.slice(0, n - s0) })); b.push(Object.assign({}, r, { t: r.t.slice(n - s0) })); }
            });
            if (b.length) b[0] = Object.assign({}, b[0], { t: b[0].t.replace(/^\s+/, "") });
            return [a, b.filter((r) => r.t)];
        };
        // The whole note laid out: lines with their y (baseline, from the card's top), the card's height, its tag and the
        // Read more row. A note about one part (pt) opens with that part's name as a small coloured tag. The first sentence
        // is a short summary, a little larger. Points with a lead term ("Owner: ...") show it in bold. A long note, closed,
        // shows the summary and the first three lead terms (or its first lines); Read more opens the rest in place.
        // refs (noteRefs of the svg it is drawn on) only mark words: the card's size and lines are the same without them
        const noteLayout = (s, refs) => {
            const fs = noteFs(s.w), open = !!(s.id && noteOpen.has(s.id)), key = s.bw + "|" + fs + "|" + (open ? 1 : 0) + "|" + (refs ? refs.key : "") + "|" + (s.pt || "") + "|" + s.tx;
            const hit = noteCache.get(key);
            if (hit) return hit;
            const room = s.bw - NOTE_LEFT - NOTE_PAD, lh = fs * 1.6;
            const seen = new Set(), blocks = noteBlocks(s.tx);
            const b0 = blocks[0];
            if (b0 && b0.k === "h") b0.k = "sum";
            else if (b0 && b0.k === "p" && !b0.q && !b0.lead) {
                const cut = sentSplit(b0.runs);
                if (cut) blocks.splice(0, 1, { k: "sum", runs: cut[0] }, ...(cut[1].length ? [{ k: "p", runs: cut[1] }] : []));
                else if (b0.runs.map((r) => r.t).join("").length <= 220) b0.k = "sum";
            }
            const tag = s.pt ? { pt: s.pt, name: refName(s.pt) } : null;
            if (tag) seen.add(s.pt);
            blocks.forEach((b) => { if (b.k !== "code" && b.runs) b.runs = refRuns(b.runs, refs, seen); });
            const head = tag ? { y: NOTE_PAD - 2, h: Math.round(fs * 1.75) } : null;
            const y0 = head ? head.y + head.h + fs * 0.35 : NOTE_PAD - fs * 0.1;
            const fzOf = (b) => (b.k === "sum" ? fs * 1.06 : b.k === "h" ? fs * 1.03 : fs);
            const all = [], codes = [];
            let y = y0, prev = null, div = null;
            // Room between blocks, so a note reads as paragraphs and points, never one wall of text: a paragraph or a heading
            // gets a clear gap, points a small one (a bigger one when they have lead terms), code its own shaded box
            blocks.forEach((b) => {
                if (b.k === "gap") { prev = prev && prev.k !== "gap" ? Object.assign({}, prev, { gapAfter: 1 }) : prev; return; }
                if (prev) {
                    if (prev.k === "sum") { div = y + lh * 0.3; y += lh * 0.62; }
                    else if (b.k === "h") y += lh * 0.62;
                    else if (b.k === "code" && prev.k === "code") y += 0;
                    else if (b.k === "code" || prev.k === "code") y += lh * 0.5;
                    else if (b.k === "li" && prev.k === "li") y += prev.gapAfter ? lh * 0.4 : (b.lead || prev.lead) ? lh * 0.3 : lh * 0.14;
                    else if (prev.k === "h") y += lh * 0.12;
                    else y += lh * (prev.gapAfter || b.k === "p" ? 0.5 : 0.36);
                }
                const fz = fzOf(b), top = y;
                noteWrap(b, b.k === "sum" ? room * 0.94 : room, fz).forEach((l) => { y += lh * (fz / fs); l.y = y - lh * 0.28; l.fz = fz; all.push(l); });
                if (b.k === "code") { const c = codes[codes.length - 1]; if (c && prev && prev.k === "code") c.y1 = y + lh * 0.08; else codes.push({ y0: top - lh * 0.12, y1: y + lh * 0.08 }); }
                prev = b;
            });
            let lines = all, more = 0, moreTxt = "";
            if (all.length > NOTE_FOLD + 2) {
                if (open) more = -1;
                else {
                    more = 1;
                    const leads = blocks.filter((b) => b.k === "li" && b.lead);
                    const sum = all.filter((l) => l.k === "sum"), sumL = sum.slice(0, 3);
                    if (sum.length > sumL.length) { const l = sumL[2], r = l.runs[l.runs.length - 1]; l.runs = l.runs.slice(0, -1).concat(Object.assign({}, r, { t: r.t.replace(/\s*\S{0,12}$/, "") + "…" })); }
                    if (leads.length >= 2) {
                        // closed: the summary, then the first three points by their lead terms
                        if (sumL.length) div = sumL[sumL.length - 1].y + lh * 0.28 + lh * 0.3;
                        let yy = sumL.length ? sumL[sumL.length - 1].y + lh * 0.28 + lh * 0.62 : y0;
                        const pts = leads.slice(0, 3).map((b) => { const l = noteWrap({ k: "li", mark: b.mark, depth: b.depth, runs: [{ t: b.lead, b: true, lead: true }] }, room, fs)[0]; yy += lh * 1.08; l.y = yy - lh * 0.28; l.fz = fs; return l; });
                        lines = sumL.concat(pts);
                        const n = leads.length - pts.length;
                        moreTxt = n > 0 ? n + " more point" + (n === 1 ? "" : "s") : "the details";
                    } else {
                        lines = all.slice(0, NOTE_FOLD);
                        moreTxt = all.length - NOTE_FOLD + " more lines";
                    }
                }
            }
            let h = (lines.length ? lines[lines.length - 1].y + lh * 0.28 : y) + NOTE_PAD;
            const row = more ? { y: h - NOTE_PAD * 0.3, h: lh * 1.3 } : null;
            if (row) h = row.y + row.h + NOTE_PAD * 0.6;
            // the rule under the summary, only when something follows it; code boxes only for the lines that show
            const lastY = lines.length ? lines[lines.length - 1].y + lh * 0.28 : 0;
            if (div != null && !lines.some((l) => l.k !== "sum" && l.y > div)) div = null;
            const boxes = more > 0 && !lines.some((l) => l.k === "code") ? [] : codes.filter((c) => c.y0 < lastY).map((c) => ({ y0: c.y0, y1: Math.min(c.y1, lastY + lh * 0.08) }));
            const out = { fs, lh, lines, more, moreTxt, row, h, head, tag, div, codes: boxes };
            if (noteCache.size > 300) noteCache.clear();
            noteCache.set(key, out);
            return out;
        };
        const noteH = (s) => noteLayout(s).h;
        const textBox = (s) => {
            const a = noteAt0(s), fs = inkFs(s.w);
            if (s.bw) return [a[0], a[1], a[0] + s.bw, a[1] + noteH(s)];
            return [a[0], a[1] - fs, a[0] + Math.max(1, (s.tx || "").length) * fs * 0.56, a[1] + fs * 0.3];
        };
        const inkBox = (s) => {
            if (s.k === "text") return textBox(s);
            const a = inkPts(s.p);
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            a.forEach((q) => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
            const pad = s.w / 2 + (s.k === "arrow" ? Math.max(10, s.w * 3.2) : 0);
            return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
        };
        // A small copy of a part's own icon (its illustrated icon, logo or line icon), size px square at x, y; arrows and
        // groups get a simple mark of their own
        const SVGNS0 = "http://www.w3.org/2000/svg";
        function miniIcon(info, pt, x, y, size) {
            const g = document.createElementNS(SVGNS0, "g");
            g.setAttribute("class", "qd-ink-tagi");
            g.setAttribute("transform", "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ")");
            const src = info && info.el, art = src && src.querySelector(".qd-ia"), logo = src && src.querySelector("rect.qd-lt + path"), line = src && src.querySelector(".qd-ig");
            const put = (node, unit) => { const c = node.cloneNode(true); c.removeAttribute("id"); c.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id")); c.setAttribute("transform", "scale(" + (size / unit).toFixed(4) + ")"); g.appendChild(c); };
            if (art) put(art, 64);
            else if (logo) put(logo, 24);
            else if (line) { const c = document.createElementNS(SVGNS0, "circle"); c.setAttribute("cx", size / 2); c.setAttribute("cy", size / 2); c.setAttribute("r", size / 2); c.setAttribute("class", "qd-ink-tagd"); g.appendChild(c); put(line, 24 / 0.72); line && g.lastChild.setAttribute("transform", "translate(" + (size * 0.14).toFixed(1) + " " + (size * 0.14).toFixed(1) + ") scale(" + (size * 0.72 / 24).toFixed(4) + ")"); }
            else {
                const p = document.createElementNS(SVGNS0, "path"), u = size;
                p.setAttribute("class", "qd-ink-tagm");
                p.setAttribute("d", /^Arrow/.test(pt) ? "M" + u * 0.12 + " " + u / 2 + "H" + u * 0.86 + "M" + u * 0.6 + " " + u * 0.26 + "L" + u * 0.88 + " " + u / 2 + "L" + u * 0.6 + " " + u * 0.74 : /^Group/.test(pt) ? "M" + u * 0.14 + " " + u * 0.2 + "h" + u * 0.72 + "v" + u * 0.6 + "h" + -u * 0.72 + "Z" : "M" + u / 2 + " " + u * 0.2 + "a" + u * 0.3 + " " + u * 0.3 + " 0 1 0 0.01 0");
                g.appendChild(p);
            }
            return g;
        }
        // After a note is on the page: its tag fits its name, and each part named in it gets a soft pill in that part's
        // colour behind the words (a tap on it lights the part up), measured from the text as drawn
        function notePolish(g) {
            if (!g || !g.classList || !g.classList.contains("qd-ink-n")) return;
            try {
                const tt = g.querySelector(".qd-ink-tagt"), pill = g.querySelector(".qd-ink-tagb");
                if (tt && pill) { const w = tt.getComputedTextLength(); if (w > 0) pill.setAttribute("width", Math.min(+pill.getAttribute("data-max"), +tt.getAttribute("x") - +pill.getAttribute("x") + w + 11).toFixed(1)); }
            } catch (e) { /* not laid out */ }
            const lay = g.querySelector(".qd-ink-pills");
            if (!lay) return;
            g.querySelectorAll(".qd-ink-nt .qd-ink-ref").forEach((sp) => {
                let b = null;
                try { b = sp.getBBox(); } catch (e) { b = null; }
                if (!b || !b.width) return;
                const r = document.createElementNS(SVGNS0, "rect");
                r.setAttribute("x", (b.x - 3).toFixed(1)); r.setAttribute("y", (b.y - 0.5).toFixed(1));
                r.setAttribute("width", (b.width + 6).toFixed(1)); r.setAttribute("height", (b.height + 1).toFixed(1));
                r.setAttribute("rx", "5");
                r.setAttribute("class", "qd-ink-pill " + (sp.getAttribute("data-c") || ""));
                lay.appendChild(r);
                sp.classList.add("has-pill");
            });
        }
        function inkEl(s, refs) {
            if (s.k === "text" && s.bw) {
                const g = document.createElementNS(SVGNS, "g"), a = noteAt0(s), L = noteLayout(s, refs);
                const el = (tag, attrs, cls) => { const e = document.createElementNS(SVGNS, tag); Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k])); if (cls) e.setAttribute("class", cls); return e; };
                const info = (pt) => (refs && refs.info && refs.info.get(pt)) || null;
                const tagInfo = L.tag ? info(L.tag.pt) : null;
                g.setAttribute("class", "qd-ink-n" + (s.c === "fg" ? " qd-ink-n--fg" : "") + (tagInfo && tagInfo.cls ? " qd-ink-n--pt " + tagInfo.cls : ""));
                if (s.id) { g.setAttribute("data-id", s.id); g.setAttribute("tabindex", "0"); g.setAttribute("role", "button"); g.setAttribute("aria-label", "Note: show the parts it is about"); }
                // what Pick a part calls it: the note's own words, the same whatever the layout or Read more shows
                g.setAttribute("data-qp", "My note on the diagram: " + String(s.tx || "").replace(/[*`#>]+/g, "").replace(/\s+/g, " ").trim().slice(0, 260));
                if (s.c !== "fg") g.style.setProperty("--nc", s.c);
                g.appendChild(el("rect", { x: a[0], y: a[1], width: s.bw, height: L.h.toFixed(1), rx: 12 }, "qd-ink-nb"));
                // a strip of the note's colour down its left side, so a card reads as one note at a glance
                g.appendChild(el("rect", { x: (a[0] + 7).toFixed(1), y: (a[1] + 12).toFixed(1), width: 4, height: Math.max(8, L.h - 24).toFixed(1), rx: 2 }, "qd-ink-nbar"));
                if (L.div != null) g.appendChild(el("line", { x1: (a[0] + NOTE_LEFT).toFixed(1), x2: (a[0] + s.bw - NOTE_PAD).toFixed(1), y1: (a[1] + L.div).toFixed(1), y2: (a[1] + L.div).toFixed(1) }, "qd-ink-ndiv"));
                L.codes.forEach((c) => g.appendChild(el("rect", { x: (a[0] + NOTE_LEFT - 6).toFixed(1), y: (a[1] + c.y0).toFixed(1), width: (s.bw - NOTE_LEFT - NOTE_PAD + 12).toFixed(1), height: (c.y1 - c.y0).toFixed(1), rx: 6 }, "qd-ink-ncb")));
                if (L.head) {
                    // the part it is about: its icon and name in a pill of its colour; a tap lights the part up
                    const hh = L.head.h, px = a[0] + NOTE_LEFT - 4, py = a[1] + L.head.y, isz = Math.round(hh * 0.66), tfs = L.fs * 0.86;
                    const maxW = s.bw - (NOTE_LEFT - 4) - NOTE_PAD + 4, roomT = maxW - isz - 22;
                    let name = L.tag.name;
                    while (name.length > 6 && runW(name, { b: true }) * tfs > roomT) name = pClip0(name, name.length - 3);
                    const tg = el("g", {}, "qd-ink-tag" + (tagInfo && tagInfo.cls ? " " + tagInfo.cls : ""));
                    tg.appendChild(el("rect", { x: px.toFixed(1), y: py.toFixed(1), width: Math.min(maxW, isz + 22 + runW(name, { b: true }) * tfs).toFixed(1), height: hh, rx: (hh / 2).toFixed(1), "data-max": maxW.toFixed(1) }, "qd-ink-tagb"));
                    tg.appendChild(miniIcon(tagInfo, L.tag.pt, px + 7, py + (hh - isz) / 2, isz));
                    const tt = el("text", { x: (px + 7 + isz + 6).toFixed(1), y: (py + hh * 0.66).toFixed(1), "font-size": tfs.toFixed(1), "data-ref": L.tag.pt }, "qd-ink-tagt qd-ink-ref");
                    tt.textContent = name;
                    tg.appendChild(tt);
                    g.appendChild(tg);
                }
                g.appendChild(el("g", {}, "qd-ink-pills"));
                const t = el("text", { "font-size": L.fs }, "qd-ink-nt");
                L.lines.forEach((l) => {
                    const y = (a[1] + l.y).toFixed(1), x = a[0] + NOTE_LEFT;
                    if (l.mark) { const m = el("tspan", { x: (x + l.mark.x).toFixed(1), y }, "qd-ink-nm"); m.textContent = l.mark.t; t.appendChild(m); }
                    l.runs.forEach((r, i) => {
                        const cls = (l.k === "h" ? "qd-ink-nh" : "") + (l.k === "sum" ? " qd-ink-sum" : "") + (r.lead ? " qd-ink-lead" : r.b ? " qd-ink-nb6" : "") + (r.c ? " qd-ink-nc" : "") + (l.q ? " qd-ink-nq" : "");
                        const fsz = l.fz && Math.abs(l.fz - L.fs) > 0.05 ? l.fz.toFixed(1) : "";
                        const span = (first, txt, c2) => { const e = el("tspan", first ? { x: (x + l.x).toFixed(1), y } : {}, (cls + (c2 || "")).trim()); if (fsz) e.setAttribute("font-size", fsz); e.textContent = txt; t.appendChild(e); return e; };
                        if (r.ref) {
                            // a part's name: a tspan of its own (its leading space apart, so its pill starts at the word),
                            // which a tap or a pointer over it lights up on the diagram
                            const lead = (/^\s+/.exec(r.t) || [""])[0], ri = info(r.ref);
                            if (lead) span(!i, lead);
                            const rc = ri && ri.cls ? ri.cls : "qd-ink-ref--plain";
                            const e = span(!i && !lead, r.t.slice(lead.length) || " ", " qd-ink-ref " + rc);
                            e.setAttribute("data-ref", r.ref);
                            e.setAttribute("data-c", rc);
                        } else span(!i, r.t || " ");
                    });
                    if (!l.runs.length) { const sp = el("tspan", { x: (x + l.x).toFixed(1), y }); sp.textContent = " "; t.appendChild(sp); }
                });
                g.appendChild(t);
                if (L.row) {
                    // Read more / Show less: a button on the card (a tap toggles it; it is never saved)
                    const r = el("g", { role: "button", tabindex: "0", "data-note": s.id || "", "aria-label": L.more > 0 ? "Read the whole note" : "Show less of the note" }, "qd-ink-more");
                    r.appendChild(el("line", { x1: a[0] + 12, x2: a[0] + s.bw - 12, y1: (a[1] + L.row.y).toFixed(1), y2: (a[1] + L.row.y).toFixed(1) }, "qd-ink-morel"));
                    r.appendChild(el("rect", { x: a[0] + 4, y: (a[1] + L.row.y).toFixed(1), width: s.bw - 8, height: L.row.h.toFixed(1), rx: 8 }, "qd-ink-moreb"));
                    const mt = el("text", { x: a[0] + NOTE_LEFT, y: (a[1] + L.row.y + L.row.h * 0.64).toFixed(1), "font-size": (L.fs * 0.9).toFixed(1) }, "qd-ink-moret");
                    mt.textContent = L.more > 0 ? "Read more ▾  ·  " + L.moreTxt : "Show less ▴";
                    r.appendChild(mt);
                    g.appendChild(r);
                }
                return g;
            }
            if (s.k === "text") {
                const e = document.createElementNS(SVGNS, "text"), a = inkPts(s.p)[0] || [0, 0];
                e.setAttribute("x", a[0]); e.setAttribute("y", a[1]);
                e.setAttribute("class", "qd-ink-t" + (s.c === "fg" ? " qd-ink-t--fg" : ""));
                if (s.c !== "fg") e.setAttribute("fill", s.c);
                e.setAttribute("font-size", inkFs(s.w));
                e.textContent = s.tx || "";
                return e;
            }
            const e = document.createElementNS(SVGNS, "path");
            e.setAttribute("d", !s.k || s.k === "hl" ? inkPathD(s.p) : shapeD(s.k, inkPts(s.p), s.w));
            e.setAttribute("class", "qd-ink" + (s.c === "fg" ? " qd-ink--fg" : "") + (s.k === "hl" || (!s.k && s.w >= 10) ? " qd-ink--mark" : ""));
            if (s.c !== "fg") e.setAttribute("stroke", s.c);
            e.setAttribute("stroke-width", s.w);
            return e;
        }
        const inkCopy = (s) => { const c = { id: s.id, c: s.c, w: s.w, p: s.p }; if (s.k) c.k = s.k; if (s.tx) c.tx = s.tx; if (s.bw) c.bw = s.bw; if (s.pt) c.pt = s.pt; if (s.by) c.by = s.by; if (s.ct) c.ct = s.ct; return c; };
        const inkShift = (s, dx, dy) => Object.assign(inkCopy(s), { p: inkFmt(inkPts(s.p).map((q) => [q[0] + dx, q[1] + dy])) });
        // The diagram's own box (as built), and that box grown down to hold everything drawn below it
        const vbOf = (svg) => {
            let v = svg.getAttribute("data-vb0");
            if (!v) { v = svg.getAttribute("viewBox") || "0 0 100 100"; svg.setAttribute("data-vb0", v); }
            const a = v.split(/[\s,]+/).map(Number);
            return { x: a[0] || 0, y: a[1] || 0, w: a[2] || 100, h: a[3] || 100 };
        };
        const NOTE_MAX = 3000; // a note's words (components.js qdClean keeps the same limit)
        const INK_GROW = 1600; // how far past the diagram's edges a drawing or note may reach (it grows to hold them)
        // The diagram's box grows to hold everything drawn around it, on any side, up to INK_GROW past its own edges, so
        // writing beside or below a diagram is kept and shown. svg.__qdRoom (set while drawing on the answer page) adds
        // empty room below to write in. The page keeps the diagram at the same scale when it grows sideways
        function fitBox(svg, items) {
            const vb = vbOf(svg);
            let x0 = vb.x, y0 = vb.y, x1 = vb.x + vb.w, y1 = vb.y + vb.h;
            items.forEach((s) => {
                if (s.k === "cm") return;
                const b = inkBox(s), pad = s.k === "text" && s.bw ? 8 : 6;
                if (!isFinite(b[0]) || !isFinite(b[3])) return;
                x0 = Math.min(x0, Math.max(vb.x - INK_GROW, b[0] - pad)); y0 = Math.min(y0, Math.max(vb.y - INK_GROW, b[1] - pad));
                x1 = Math.max(x1, Math.min(vb.x + vb.w + INK_GROW, b[2] + pad)); y1 = Math.max(y1, Math.min(vb.y + vb.h + INK_GROW, b[3] + pad));
            });
            if (svg.__qdRoom) y1 = Math.max(y1, Math.min(vb.y + vb.h + INK_GROW, y1 + svg.__qdRoom));
            const same = x0 === vb.x && y0 === vb.y && x1 === vb.x + vb.w && y1 === vb.y + vb.h;
            if (!same) { x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1); }
            const want = same ? svg.getAttribute("data-vb0") : x0 + " " + y0 + " " + (x1 - x0) + " " + (y1 - y0);
            if (svg.getAttribute("viewBox") === want) return;
            svg.setAttribute("viewBox", want);
            let w0 = svg.getAttribute("data-w0");
            if (w0 == null) { w0 = svg.getAttribute("width") || ""; svg.setAttribute("data-w0", w0); }
            if (/^[\d.]+$/.test(w0) && /^[\d.]+$/.test(svg.getAttribute("height") || "")) {
                const k = +w0 / vb.w;
                svg.setAttribute("width", Math.round((x1 - x0) * k));
                svg.setAttribute("height", Math.round((y1 - y0) * k));
            }
            // On the answer page the diagram's width is capped by --qd-w: wider by what was drawn beside it
            const sc = svg.parentElement && svg.parentElement.classList && svg.parentElement.classList.contains("qd-scroll") ? svg.parentElement : null;
            if (sc) {
                if (!sc.hasAttribute("data-qdw0")) sc.setAttribute("data-qdw0", parseFloat(sc.style.getPropertyValue("--qd-w")) || vb.w);
                const q0 = +sc.getAttribute("data-qdw0");
                sc.style.setProperty("--qd-w", Math.round(q0 * (x1 - x0) / vb.w) + "px");
            }
            svg.dispatchEvent(new Event("qd-resize"));
        }
        // How far a box may move: at most INK_GROW past any edge of the diagram (it grows to hold it)
        const clampMove = (b, dx, dy, vb) => {
            const lim = (d, lo, hi) => Math.min(Math.max(d, Math.min(lo, hi)), Math.max(lo, hi));
            return [lim(dx, vb.x - INK_GROW - b[0], vb.x + vb.w + INK_GROW - b[2]), lim(dy, vb.y - INK_GROW - b[1], vb.y + vb.h + INK_GROW - b[3])];
        };
        // One per diagram: its strokes, the svgs that show them, undo and redo, and the pen's handlers
        function diagramInk(pid, n) {
            let all = [], ready = false, pending = 0, failed = false, busy = 0, note = 0, chatN = {}; // chatN: answers in each part's chat ({line: n}), for the markers
            const views = new Set(), undo = [], redo = [], changed = new Set();
            // Comments on parts (k "cm") ride in the same saved list but are never drawn, erased, moved or cleared as ink
            const live = () => all.filter((s) => !s.del && s.k !== "cm");
            const cms = () => all.filter((s) => !s.del && s.k === "cm");
            const layer = (svg) => { let g = svg.querySelector(":scope > g.qd-inkg"); if (!g) { g = document.createElementNS(SVGNS, "g"); g.setAttribute("class", "qd-inkg"); svg.appendChild(g); } return g; };
            // Note cards never overlap or touch: each is shown at least NOTE_GAP below any card above it that it would meet
            // (cards in order of their saved top, so the same ones move on every device). The card being dragged floats free
            let movingId = "";
            const movingIds = new Set(); // notes being dragged with the lasso
            const sel = new Set(); // the lasso's selection (ids of strokes, labels and notes); never saved
            const spread = () => {
                const ns = live().filter((x) => x.k === "text" && x.bw && x.id);
                ns.forEach((x) => noteDy.delete(x.id));
                const placed = [];
                ns.filter((x) => x.id !== movingId && !movingIds.has(x.id)).map((x) => { const a = inkPts(x.p)[0] || [0, 0]; return { x, x0: a[0], x1: a[0] + x.bw, y: a[1], h: noteH(x) }; })
                    .sort((p, q) => p.y - q.y || p.x0 - q.x0)
                    .forEach((o) => {
                        let y = o.y, hit = true, n = 0;
                        while (hit && n++ < 60) {
                            hit = false;
                            for (const f of placed) if (o.x0 < f.x1 + NOTE_GAP && o.x1 > f.x0 - NOTE_GAP && y < f.y + f.h + NOTE_GAP && y + o.h > f.y - NOTE_GAP) { y = f.y + f.h + NOTE_GAP; hit = true; }
                        }
                        if (y - o.y > 0.5) noteDy.set(o.x.id, y - o.y);
                        placed.push({ x0: o.x0, x1: o.x1, y, h: o.h });
                    });
            };
            const paint = (svg) => { spread(); const g = layer(svg), refs = noteRefs(svg); [...g.children].forEach((c) => { if (!c.classList.contains("qd-ink-ring") && !c.classList.contains("is-live")) c.remove(); }); const ring = g.querySelector(".qd-ink-ring, .is-live"); const ls = live(); ls.filter((s) => !noteOpen.has(s.id)).concat(ls.filter((s) => noteOpen.has(s.id))).forEach((s) => { /* a note opened with Read more sits on top of its neighbours */ const e = inkEl(s, refs); if (sel.has(s.id)) e.classList.add("is-sel"); g.insertBefore(e, ring); notePolish(e); }); selDraw(g, ring); noteLinks(svg, g, live()); fitBox(svg, live()); cmMarks(svg, cms(), chatN); if (svg.__nf) noteFocusDraw(svg); };
            // Listeners (the tools and the count) hear about a change once per moment, not once per pointer move
            const tell = () => { if (note) return; note = 1; Promise.resolve().then(() => { note = 0; changed.forEach((f) => f()); }); };
            const paintAll = () => { views.forEach(paint); tell(); };
            // The lasso's selection: its items still there, the box around them, and a dashed frame on every view
            const selItems = () => { const l = live().filter((x) => sel.has(x.id)); if (l.length !== sel.size) { sel.clear(); l.forEach((x) => sel.add(x.id)); } return l; };
            const selBox = () => {
                const l = selItems();
                if (!l.length) return null;
                let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
                l.forEach((x) => { const b = inkBox(x); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); });
                return [x0 - 8, y0 - 8, x1 + 8, y1 + 8];
            };
            function selDraw(g, before) {
                const b = sel.size ? selBox() : null;
                if (!b) return;
                const r = document.createElementNS(SVGNS, "rect");
                r.setAttribute("class", "qd-ink-selbox");
                r.setAttribute("x", b[0].toFixed(1)); r.setAttribute("y", b[1].toFixed(1));
                r.setAttribute("width", (b[2] - b[0]).toFixed(1)); r.setAttribute("height", (b[3] - b[1]).toFixed(1));
                r.setAttribute("rx", "8");
                g.insertBefore(r, before);
            }
            const api = window.__qdInk;
            // Every change is one small step on the saved list, so a stroke from another device is never lost
            const save = (fn) => {
                if (!api) return;
                pending++; failed = false; tell();
                api.update(pid, n, (cur) => { fn(cur.s); return cur; })
                    .then((d) => { if (!d) failed = true; else if (!busy) all = d.s; }, () => { failed = true; })
                    .then(() => { pending--; paintAll(); });
            };
            if (api) api.read(pid, n).then((d) => { if (!busy) all = d.s; ready = true; paintAll(); }).catch(() => { ready = true; tell(); });
            else ready = true; // a preview without the notes store: drawing works, nothing is kept
            // Add some strokes and take others away, in one step (adds keep their ids, so undo and redo restore the same stroke)
            const commit = (adds, dels) => {
                const t = Date.now(), ds = new Set(dels), back = adds.map((s) => Object.assign(inkCopy(s), { t })), as = new Set(back.map((s) => s.id));
                all = all.filter((x) => !as.has(x.id)).map((x) => (ds.has(x.id) && !x.del ? { id: x.id, t, del: 1 } : x)).concat(back);
                paintAll();
                save((l) => { for (let i = l.length - 1; i >= 0; i--) { if (as.has(l[i].id)) l.splice(i, 1); else if (ds.has(l[i].id)) l[i] = { id: l[i].id, t, del: 1 }; } back.forEach((s) => l.push(s)); });
            };
            const record = (a, r) => { undo.push({ a, r }); if (undo.length > 100) undo.shift(); redo.length = 0; };
            let mode0 = inkPref().t;
            const ink = {
                get mode() { return mode0; }, // a tool from INK_T
                set mode(m) { if (m !== "lasso" && sel.size) { sel.clear(); Promise.resolve().then(paintAll); } mode0 = m; },
                count: () => live().length,
                canUndo: () => undo.length > 0,
                canRedo: () => redo.length > 0,
                // "saved", "saving", "error", or "local" in a preview that keeps nothing
                saved: () => (!api ? "local" : failed ? "error" : pending ? "saving" : "saved"),
                onChange: (f) => { changed.add(f); return () => changed.delete(f); },
                show: (svg) => { views.add(svg); paint(svg); if (!svg.isConnected) requestAnimationFrame(() => { if (views.has(svg)) paint(svg); }); /* pills and tag widths need it laid out */ const off = refHover(svg); return () => { views.delete(svg); off(); }; },
                refresh: () => paintAll(),
                // A note card by its id (null when it is gone)
                note: (id) => live().find((x) => x.id === id && x.k === "text" && x.bw) || null,
                // Read more / Show less on a long note: only how it shows here, so nothing is saved and Undo skips it
                toggleNote: (id) => { if (!id || !live().some((x) => x.id === id && x.bw)) return false; if (noteOpen.has(id)) noteOpen.delete(id); else noteOpen.add(id); paintAll(); return noteOpen.has(id); },
                undo: () => { const e = undo.pop(); if (!e) return; commit(e.r, e.a.map((s) => s.id)); redo.push(e); },
                redo: () => { const e = redo.pop(); if (!e) return; commit(e.a, e.r.map((s) => s.id)); undo.push(e); },
                clear: () => { const l = live(); if (!l.length) return; record([], l.map(inkCopy)); commit([], l.map((s) => s.id)); },
                // Comments on one part of the diagram (pt: its line from partLine). Not part of the drawing's Undo: each has
                // its own Edit and Delete in the part's sheet
                comments: () => cms().slice().sort((a, b) => a.ct - b.ct || a.t - b.t),
                // How many answers each part's chat holds (components.js reads the page's chats): markers and cards show them
                chats: () => chatN,
                setChats: (o) => { const nx = o && typeof o === "object" ? o : {}; if (JSON.stringify(nx) === JSON.stringify(chatN)) return; chatN = nx; views.forEach(paint); tell(); },
                ready: () => ready,
                // The lasso's selection: how many, let go, delete them, give them a colour (each one undo step)
                selCount: () => (sel.size ? selItems().length : 0),
                selClear: () => { if (!sel.size) return; sel.clear(); paintAll(); },
                selAll: () => { live().forEach((x) => sel.add(x.id)); paintAll(); },
                selDelete: () => { const l = selItems(); if (!l.length) return 0; record([], l.map(inkCopy)); sel.clear(); commit([], l.map((x) => x.id)); return l.length; },
                selColour: (c) => {
                    const l = selItems().filter((x) => x.c !== c);
                    if (!l.length) return;
                    const next = l.map((x) => Object.assign(inkCopy(x), { c }));
                    record(next.map(inkCopy), l.map(inkCopy));
                    commit(next, []);
                },
                selBox: () => selBox(),
                addComment: (pt, tx, c, by) => {
                    const words = String(tx || "").trim().slice(0, 12000), part = String(pt || "").trim().slice(0, 300);
                    if (!words || !part || !ready) return false;
                    const t = Date.now(), s = { id: inkUid(), t, ct: t, c: c || "fg", w: 2.5, k: "cm", pt: part, tx: words, p: "0,0" };
                    if (by) s.by = String(by).slice(0, 60);
                    commit([s], []);
                    return s.id;
                },
                editComment: (id, tx) => { const s = cms().find((x) => x.id === id), words = String(tx || "").trim().slice(0, 12000); if (!s || !words) return false; commit([Object.assign(inkCopy(s), { tx: words })], []); return true; },
                delComment: (id) => { if (!cms().some((x) => x.id === id)) return false; commit([], [id]); return true; },
                // A note from Ask AI: words that wrap in a box, put where they cover the least of the diagram (one undo step)
                // pt: the part it is about (from that part's chat): the note goes beside that part, says so on its first
                // line, and a thin line joins the two
                addNote: (tx, c, pt) => {
                    const svg = [...views][0];
                    const words = String(tx || "").trim().slice(0, NOTE_MAX);
                    if (!svg || !words || !ready) return false;
                    const vb = vbOf(svg), w = 2.5;
                    const part0 = pt ? String(pt).slice(0, 300) : "";
                    // notes already about this part: the new one joins them, in a column of the same width
                    const sibs = part0 ? live().filter((x) => x.k === "text" && x.bw && x.pt === part0) : [];
                    let bw = sibs.length ? sibs[sibs.length - 1].bw : Math.max(120, Math.min(320, vb.w - 24));
                    const probe = (b) => noteH({ tx: words, bw: b, w, pt: pt ? String(pt).slice(0, 300) : "" });
                    const wMax = Math.max(bw, Math.min(vb.w - 24, 520)); // folded notes stay a readable column, never a banner across the diagram
                    while (!sibs.length && bw < wMax && probe(bw) > vb.h * 0.7) bw = Math.min(wMax, bw + 60); // a long note gets wider before it gets taller
                    const nh = probe(bw);
                    const boxes = [];
                    svg.querySelectorAll("g.qd-n, .qd-grp, rect.qd-elb, text.qd-et, rect.qd-glb, text.qd-gl, text.qd-note").forEach((el) => { try { const r = el.getBBox(); if (r.width && r.height) boxes.push([r.x, r.y, r.x + r.width, r.y + r.height, el.matches(".qd-grp") ? 0.15 : 1]); } catch (x) { /* not drawn */ } });
                    live().forEach((x) => { const b = inkBox(x), m = x.k === "text" && x.bw ? NOTE_GAP : 4; boxes.push([b[0] - m, b[1] - m, b[2] + m, b[3] + m, 1]); }); // other cards keep a clear gap
                    const cover = (x, y) => boxes.reduce((a, b) => a + b[4] * Math.max(0, Math.min(x + bw, b[2]) - Math.max(x, b[0])) * Math.max(0, Math.min(y + nh, b[3]) - Math.max(y, b[1])), 0);
                    // About one part: as close to it as it can be without covering things, just outside the diagram
                    // when it sits at an edge (the diagram grows to hold it); otherwise where it covers the least
                    const part = pt ? String(pt).slice(0, 300) : "", tb = part ? partBox(svg, part) : null;
                    const gap = (x, y) => tb ? Math.hypot(Math.max(0, tb[0] - (x + bw), x - tb[2]), Math.max(0, tb[1] - (y + nh), y - tb[3])) : 0;
                    const outside = (x, y) => x < vb.x || y < vb.y || x + bw > vb.x + vb.w || y + nh > vb.y + vb.h;
                    const score = (x, y) => { const cv = cover(x, y); return { cv, sc: tb ? cv * 6 + gap(x, y) * nh * 0.6 + (outside(x, y) ? bw * nh * 0.12 : 0) : cv }; }; // beside its part, covering other words costs far more than a longer line
                    let best = null;
                    const out = tb ? 1 : 0;
                    const x0 = vb.x + 8 - out * (bw + 16), x1 = Math.max(x0, vb.x + vb.w - bw - 8 + out * (bw + 16)), y0 = vb.y + 8 - out * Math.min(nh + 16, 400), y1 = Math.max(y0, vb.y + vb.h - nh - 8 + out * Math.min(nh + 16, 400));
                    for (let y = y0; y <= y1 + 0.1; y += Math.max(12, (y1 - y0) / 30)) for (let x = x0; x <= x1 + 0.1; x += Math.max(12, (x1 - x0) / 30)) {
                        const o = score(x, y);
                        if (!best || o.sc < best.sc - 1) best = { x, y, sc: o.sc, cv: o.cv };
                    }
                    // Beside its part's other notes: under the lowest of them, or next to one, when that covers almost nothing
                    sibs.forEach((x) => {
                        const b = inkBox(x);
                        [[b[0], b[3] + 12], [b[2] + 12, b[1]], [b[0] - bw - 12, b[1]]].forEach(([cx, cy]) => {
                            const cv = cover(cx, cy);
                            if (cv > bw * nh * 0.03) return;
                            const sc = cv * 6 + gap(cx, cy) * nh * 0.25 + (outside(cx, cy) ? bw * nh * 0.04 : 0) - bw * nh * 0.2;
                            if (!best || sc < best.sc) best = { x: cx, y: cy, sc, cv };
                        });
                    });
                    // Nowhere free inside: under the diagram, where it covers nothing (the diagram grows to hold it)
                    if (!best || best.cv > bw * nh * 0.08) { let bot = vb.y + vb.h; live().forEach((x) => { if (x.k === "text" && x.bw) bot = Math.max(bot, inkBox(x)[3]); }); best = { x: vb.x + 8, y: Math.min(vb.y + vb.h + INK_GROW - nh, bot + 10) }; }
                    const s = { id: inkUid(), t: Date.now(), c: c || "fg", w, k: "text", tx: words, bw: Math.round(bw), p: inkFmt([[best.x, best.y]]) };
                    if (part) s.pt = part;
                    record([inkCopy(s)], []);
                    commit([s], []);
                    return s.id;
                },
            };
            // Pointer handling for one svg: start(e) says whether it took the pointer
            ink.pen = (svg) => {
                let cur = null;
                const toSvg = (x, y) => { const m = svg.getScreenCTM(); if (!m) return null; const p = svg.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(m.inverse()); };
                const scale = () => { const m = svg.getScreenCTM(); return m ? Math.hypot(m.a, m.b) || 1 : 1; };
                const sideErase = (e) => (e.buttons & 32) || e.button === 5 || (e.pointerType === "pen" && (e.buttons & 2));
                // a stroke's lines and box, worked out once per stroke (a stroke changed is a new object, so this stays right)
                const memo = new WeakMap();
                const memoOf = (s) => { let m = memo.get(s); if (!m) memo.set(s, (m = { l: new Map(), b: null })); return m; };
                const boxOf = (s) => { if (s.k === "text") return inkBox(s); const m = memoOf(s); return m.b || (m.b = inkBox(s)); }; // a note's box changes as it opens
                const linesOf = (s, step) => { const m = memoOf(s), k = Math.round(step * 100); let l = m.l.get(k); if (!l) { l = inkLines(s, step); m.l.set(k, l); } return l; };
                const near = (s, pt, r) => {
                    const b = boxOf(s);
                    if (pt.x < b[0] - r || pt.x > b[2] + r || pt.y < b[1] - r || pt.y > b[3] + r) return false;
                    if (s.k === "text") return true;
                    const rr = r + s.w / 2;
                    return linesOf(s, Math.max(1, r / 2)).some((l) => l.some((q) => Math.hypot(q[0] - pt.x, q[1] - pt.y) <= rr));
                };
                // Whole strokes go, or (Part) only what the rubber passes over: the rest of the stroke stays as new pieces
                // A quick swipe moves the rubber far between two pen events: the points in between are rubbed too, so nothing
                // it passed over is missed. The drawing is shown again once per frame, not once per pen event
                const eraseAt = (pt) => {
                    const r = 11 / scale(), a = cur.at || pt, d = Math.hypot(pt.x - a.x, pt.y - a.y), n = Math.min(200, Math.ceil(d / (r * 0.6)));
                    cur.at = pt;
                    for (let i = 1; i < n; i++) eraseOne({ x: a.x + ((pt.x - a.x) * i) / n, y: a.y + ((pt.y - a.y) * i) / n }, r);
                    eraseOne(pt, r);
                };
                const eraseOne = (pt, r) => {
                    const t = Date.now();
                    if (cur.ring) { cur.ring.setAttribute("cx", pt.x); cur.ring.setAttribute("cy", pt.y); cur.ring.setAttribute("r", r); }
                    let hit = false;
                    const gone = (s) => { const i = all.indexOf(s); if (i < 0) return; if (cur.start.has(s.id)) cur.orig.set(s.id, inkCopy(s)); all[i] = { id: s.id, t, del: 1 }; hit = true; };
                    live().forEach((s) => {
                        if (!near(s, pt, r)) return;
                        if (cur.whole || s.k === "text") { gone(s); return; }
                        const rr = r + s.w / 2, pieces = [];
                        let cut = false;
                        linesOf(s, Math.max(0.6, r / 4)).forEach((l) => {
                            let run = [];
                            l.forEach((q) => { if (Math.hypot(q[0] - pt.x, q[1] - pt.y) <= rr) { cut = true; if (run.length > 1) pieces.push(run); run = []; } else run.push(q); });
                            if (run.length > 1) pieces.push(run);
                        });
                        if (!cut) return;
                        gone(s);
                        pieces.forEach((pc) => { const n2 = { id: inkUid(), t, c: s.c, w: s.w, p: inkFmt(pc) }; if (s.k === "hl") n2.k = "hl"; all.push(n2); });
                    });
                    if (hit && !cur.raf) { const c = cur; c.raf = requestAnimationFrame(() => { c.raf = 0; paintAll(); }); }
                };
                // The newest item under the point: notes and labels anywhere in their box, strokes near their line
                const hitOf = (pt) => { const l = live(); for (let i = l.length - 1; i >= 0; i--) if (near(l[i], pt, 9 / scale())) return l[i]; return null; };
                const hitAt = (e) => { if (!ready) return false; const pt = toSvg(e.clientX, e.clientY); return !!(pt && (hitOf(pt) || inSel(pt))); };
                // Inside the lasso's selection box (a little extra for a finger)
                const inSel = (pt) => { if (!sel.size) return false; const b = selBox(), r = 6 / scale(); return !!b && pt.x >= b[0] - r && pt.x <= b[2] + r && pt.y >= b[1] - r && pt.y <= b[3] + r; };
                // Which items a lasso loop holds: most of a stroke's line, or the middle of a label or note
                const inPoly = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1e-9) + a[0]) c = !c; } return c; };
                const lassoed = (poly) => live().filter((x) => {
                    if (x.k === "text") { const b = inkBox(x), pts = [[(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], [b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]; return pts.filter((q) => inPoly(poly, q[0], q[1])).length >= 3 || inPoly(poly, pts[0][0], pts[0][1]) && (b[2] - b[0]) * (b[3] - b[1]) < 900; }
                    const ps = [].concat(...inkLines(x, 4));
                    if (!ps.length) return false;
                    const step = Math.max(1, Math.floor(ps.length / 80));
                    let n = 0, k = 0;
                    for (let i = 0; i < ps.length; i += step) { n++; if (inPoly(poly, ps[i][0], ps[i][1])) k++; }
                    return k / n >= 0.6;
                });
                const start = (e) => {
                    if (cur || !ready) return false;
                    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 5) return false;
                    const pt = toSvg(e.clientX, e.clientY);
                    if (!pt) return false;
                    e.preventDefault();
                    try { svg.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
                    busy++;
                    const pref = inkPref();
                    if (ink.mode === "erase" || sideErase(e)) {
                        const ring = document.createElementNS(SVGNS, "circle");
                        ring.setAttribute("class", "qd-ink-ring");
                        layer(svg).appendChild(ring);
                        cur = { id: e.pointerId, erase: true, whole: pref.er === "stroke", start: new Set(live().map((s) => s.id)), orig: new Map(), ring };
                        eraseAt(pt);
                        return true;
                    }
                    if (ink.mode === "text") { cur = { id: e.pointerId, text: true, pt }; return true; }
                    if (ink.mode === "lasso") {
                        if (inSel(pt)) {
                            // drag the selection: notes shown below their place start from where they show
                            const l = selItems();
                            const s0 = new Map(l.map((x) => { const d0 = x.k === "text" && x.bw ? noteDy.get(x.id) || 0 : 0; return [x.id, d0 ? inkShift(x, 0, d0) : inkCopy(x)]; }));
                            l.forEach((x) => { if (x.k === "text" && x.bw) movingIds.add(x.id); });
                            cur = { id: e.pointerId, selmove: true, s0, b0: selBox(), pt0: pt, dx: 0, dy: 0, vb: vbOf(svg) };
                            return true;
                        }
                        const el = document.createElementNS(SVGNS, "path");
                        el.setAttribute("class", "qd-ink-lasso is-live");
                        layer(svg).appendChild(el);
                        cur = { id: e.pointerId, lasso: true, el, pts: [[pt.x, pt.y]], pt0: pt, min: 1.5 / scale() };
                        return true;
                    }
                    if (ink.mode === "move") {
                        const hit = hitOf(pt);
                        if (!hit) { busy = Math.max(0, busy - 1); return true; } // nothing there: the tap does nothing
                        // a note shown below its saved place (spread) starts the drag from where it shows
                        const d0 = hit.k === "text" && hit.bw ? noteDy.get(hit.id) || 0 : 0;
                        cur = { id: e.pointerId, move: true, s0: d0 ? inkShift(hit, 0, d0) : inkCopy(hit), b0: inkBox(hit), pt0: pt, dx: 0, dy: 0, vb: vbOf(svg) };
                        if (hit.k === "text" && hit.bw) movingId = hit.id;
                        return true;
                    }
                    const k = ink.mode === "pen" ? "" : ink.mode, w = k === "hl" ? hlW(pref.w) : pref.w;
                    const el = inkEl({ p: "", c: pref.c, w, k });
                    el.classList.add("is-live");
                    layer(svg).appendChild(el);
                    cur = { id: e.pointerId, el, c: pref.c, w, k, pts: [[pt.x, pt.y]], min: 0.8 / scale() };
                    el.setAttribute("d", inkPathD(cur.pts));
                    return true;
                };
                const move = (e) => {
                    if (!cur || e.pointerId !== cur.id) return false;
                    e.preventDefault();
                    if (cur.text) return true;
                    if (cur.selmove) {
                        const pt = toSvg(e.clientX, e.clientY);
                        if (!pt) return true;
                        [cur.dx, cur.dy] = clampMove(cur.b0, pt.x - cur.pt0.x, pt.y - cur.pt0.y, cur.vb);
                        cur.s0.forEach((x, id) => { const i = all.findIndex((y) => y.id === id); if (i >= 0) all[i] = Object.assign(inkShift(x, cur.dx, cur.dy), { t: all[i].t }); });
                        paintAll();
                        return true;
                    }
                    if (cur.lasso) {
                        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
                        (evs.length ? evs : [e]).forEach((ev) => { const q = toSvg(ev.clientX, ev.clientY); if (!q) return; const l = cur.pts[cur.pts.length - 1]; if (Math.hypot(q.x - l[0], q.y - l[1]) >= cur.min) cur.pts.push([q.x, q.y]); });
                        cur.el.setAttribute("d", inkPathD(cur.pts) + (cur.pts.length > 2 ? "Z" : ""));
                        return true;
                    }
                    if (cur.move) {
                        const pt = toSvg(e.clientX, e.clientY);
                        if (!pt) return true;
                        [cur.dx, cur.dy] = clampMove(cur.b0, pt.x - cur.pt0.x, pt.y - cur.pt0.y, cur.vb);
                        const i = all.findIndex((x) => x.id === cur.s0.id);
                        if (i >= 0) { all[i] = Object.assign(inkShift(cur.s0, cur.dx, cur.dy), { t: all[i].t }); paintAll(); }
                        return true;
                    }
                    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
                    (evs.length ? evs : [e]).forEach((ev) => {
                        const pt = toSvg(ev.clientX, ev.clientY);
                        if (!pt) return;
                        if (cur.erase) { eraseAt(pt); return; }
                        if (INK_SHAPES.includes(cur.k)) { cur.pts = [cur.pts[0], [pt.x, pt.y]]; return; }
                        const l = cur.pts[cur.pts.length - 1];
                        if (Math.hypot(pt.x - l[0], pt.y - l[1]) >= cur.min) cur.pts.push([pt.x, pt.y]);
                    });
                    if (!cur.erase) cur.el.setAttribute("d", INK_SHAPES.includes(cur.k) ? shapeD(cur.k, cur.pts, cur.w) : inkPathD(cur.pts));
                    return true;
                };
                const addOne = (s) => { record([inkCopy(s)], []); commit([s], []); };
                const end = (e) => {
                    if (!cur || e.pointerId !== cur.id) return false;
                    const c = cur;
                    cur = null;
                    busy = Math.max(0, busy - 1);
                    if (c.erase) {
                        if (c.raf) { cancelAnimationFrame(c.raf); c.raf = 0; }
                        c.ring.remove();
                        const dels = [...c.orig.keys()], adds = live().filter((s) => !c.start.has(s.id)).map(inkCopy);
                        if (dels.length || adds.length) { record(adds, [...c.orig.values()]); commit(adds, dels); } else paintAll();
                        return true;
                    }
                    if (c.selmove) {
                        movingIds.clear();
                        const ids = [...c.s0.keys()];
                        if (Math.abs(c.dx) + Math.abs(c.dy) < 0.5) { c.s0.forEach((x, id) => { const i = all.findIndex((y) => y.id === id); if (i >= 0) all[i] = Object.assign(inkCopy(x), { t: all[i].t }); }); paintAll(); return true; }
                        const moved = ids.map((id) => inkShift(c.s0.get(id), c.dx, c.dy));
                        record(moved.map(inkCopy), [...c.s0.values()]);
                        commit(moved, []);
                        return true;
                    }
                    if (c.lasso) {
                        c.el.remove();
                        const a = c.pts[0], far = c.pts.reduce((m, q) => Math.max(m, Math.hypot(q[0] - a[0], q[1] - a[1])), 0);
                        sel.clear();
                        if (c.pts.length < 4 || far < 8 / scale()) { const hit = hitOf(c.pt0); if (hit) sel.add(hit.id); } // a tap picks one
                        else lassoed(c.pts).forEach((x) => sel.add(x.id));
                        paintAll();
                        return true;
                    }
                    if (c.move) {
                        movingId = "";
                        const i = all.findIndex((x) => x.id === c.s0.id);
                        if (Math.abs(c.dx) + Math.abs(c.dy) < 0.5) { if (i >= 0) all[i] = Object.assign(inkCopy(c.s0), { t: all[i].t }); paintAll(); return true; }
                        const moved = inkShift(c.s0, c.dx, c.dy);
                        record([inkCopy(moved)], [c.s0]);
                        commit([moved], []);
                        return true;
                    }
                    if (c.text) {
                        // Ask after the pointer is let go, so the box doesn't swallow the tap
                        setTimeout(() => {
                            const v = window.prompt("Words to put on the diagram");
                            const words = String(v || "").replace(/\s+/g, " ").trim().slice(0, 200);
                            if (!words) return;
                            const pref = inkPref();
                            addOne({ id: inkUid(), t: Date.now(), c: pref.c, w: pref.w, k: "text", tx: words, p: inkFmt([[c.pt.x, c.pt.y]]) });
                        }, 0);
                        return true;
                    }
                    c.el.remove();
                    if (INK_SHAPES.includes(c.k)) {
                        const a = c.pts[0], b = c.pts[c.pts.length - 1];
                        if (c.pts.length < 2 || Math.hypot(b[0] - a[0], b[1] - a[1]) < 4 / scale()) { paintAll(); return true; } // a tap, not a shape
                    }
                    if (c.pts.length > 4000) c.pts = c.pts.filter((q, i) => i % Math.ceil(c.pts.length / 4000) === 0);
                    const s = { id: inkUid(), t: Date.now(), c: c.c, w: c.w, p: inkFmt(c.pts) };
                    if (c.k) s.k = c.k;
                    addOne(s);
                    return true;
                };
                return { start, move, end, hitAt, busy: () => !!cur };
            };
            return ink;
        }
        // Undo and redo keys go to the newest set of tools on screen (the full screen view's, when it is open), ahead of the page Pen's
        const toolStack = [];
        document.addEventListener("keydown", (e) => {
            const top = toolStack[toolStack.length - 1];
            if (!top || !top.bar.isConnected) return;
            const t = e.target;
            if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
            // the lasso's selection: Delete removes it, Esc lets go, Ctrl+A selects everything drawn on the diagram
            if (top.ink.mode === "lasso" && !e.altKey) {
                if ((e.key === "Delete" || e.key === "Backspace") && !e.ctrlKey && !e.metaKey && top.ink.selCount()) { e.preventDefault(); e.stopImmediatePropagation(); top.ink.selDelete(); return; }
                if (e.key === "Escape" && top.ink.selCount()) { e.preventDefault(); e.stopImmediatePropagation(); top.ink.selClear(); return; }
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a" && top.ink.count()) { e.preventDefault(); e.stopImmediatePropagation(); top.ink.selAll(); return; }
            }
            if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
            const k = e.key.toLowerCase();
            // caught first and kept from the page Pen, which may be on too: one key press undoes one thing
            if (k === "z" && !e.shiftKey) { e.preventDefault(); e.stopImmediatePropagation(); top.ink.undo(); }
            else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); e.stopImmediatePropagation(); top.ink.redo(); }
        }, true);
        // The pen's tools: what to draw with, colour, size, the rubber's kind, undo, redo, clear, and whether it is saved.
        // Built for the answer's caption and for full screen
        function inkTools(ink, extra) {
            const bar = h("div", { class: "qd-tools", role: "toolbar", "aria-label": "Drawing tools" });
            const me = { bar, ink };
            toolStack.push(me);
            const btn = (label, attrs, icon) => h("button", Object.assign({ type: "button", class: "qd-tl" }, attrs), icon ? inkIcon(icon) : null, h("span", { text: label }));
            const fill = () => {
                const pref = inkPref(), m = ink.mode;
                bar.textContent = "";
                const tools = h("div", { class: "qd-tools__row", role: "group", "aria-label": "Tool" });
                INK_T.forEach(([t, name, tip]) => tools.appendChild(btn(name, {
                    class: "qd-tl qd-tl--t", "data-tool": t, title: tip, "aria-label": name, "aria-pressed": String(m === t),
                    onclick: () => { if (t === "erase") ink.mode = m === "erase" ? pref.t : "erase"; else { inkSetPref({ t }); ink.mode = t; } fill(); },
                }, t)));
                const opts = h("div", { class: "qd-tools__row" });
                if (m === "erase") {
                    opts.appendChild(h("span", { class: "qd-tools__l", text: "Rub out" }));
                    [["part", "Just the part I touch"], ["stroke", "Whole strokes"]].forEach(([er, label]) => opts.appendChild(btn(label, {
                        "aria-pressed": String(pref.er === er), "data-er": er, onclick: () => { inkSetPref({ er }); fill(); },
                    })));
                } else if (m === "move") {
                    opts.appendChild(h("span", { class: "qd-tools__l", text: "Drag a note, a label or a drawing. Undo puts it back." }));
                } else if (m === "lasso") {
                    const n = ink.selCount();
                    if (!n) {
                        opts.appendChild(h("span", { class: "qd-tools__l", text: "Circle what to select, or tap one thing." }));
                        if (ink.count()) opts.appendChild(btn("Select all", { onclick: () => ink.selAll() }));
                    } else {
                        opts.appendChild(h("span", { class: "qd-tools__l qd-tools__n", role: "status", text: n + " selected. Drag to move" }));
                        INK_C.forEach(([c, name]) => opts.appendChild(h("button", { type: "button", class: "qd-sw" + (c === "fg" ? " qd-sw--fg" : ""), style: c === "fg" ? null : "--sw:" + c, title: "Make them " + name.toLowerCase(), "aria-label": "Colour: " + name, onclick: () => ink.selColour(c) })));
                        opts.appendChild(h("span", { class: "qd-tools__gap" }));
                        opts.appendChild(btn("Delete", { class: "qd-tl qd-tl--clear", title: "Delete what is selected (Delete key; Undo brings it back)", onclick: () => ink.selDelete() }));
                        opts.appendChild(btn("Let go", { title: "Clear the selection (Esc)", onclick: () => ink.selClear() }));
                    }
                } else {
                    INK_C.forEach(([c, name]) => opts.appendChild(h("button", { type: "button", class: "qd-sw" + (c === "fg" ? " qd-sw--fg" : ""), style: c === "fg" ? null : "--sw:" + c, title: name, "aria-label": name, "aria-pressed": String(pref.c === c), onclick: () => { inkSetPref({ c }); fill(); } })));
                    opts.appendChild(h("span", { class: "qd-tools__gap" }));
                    INK_W.forEach(([w, name]) => opts.appendChild(btn(name, { class: "qd-tl qd-tl--w", "aria-pressed": String(pref.w === w), onclick: () => { inkSetPref({ w }); fill(); } })));
                }
                const st = ink.saved();
                const acts = h("div", { class: "qd-tools__row" },
                    btn("Undo", { disabled: ink.canUndo() ? null : true, title: "Undo (Ctrl+Z)", onclick: () => ink.undo() }, "undo"),
                    btn("Redo", { disabled: ink.canRedo() ? null : true, title: "Redo (Ctrl+Shift+Z)", onclick: () => ink.redo() }, "redo"),
                    btn("Clear all", { class: "qd-tl qd-tl--clear", disabled: ink.count() ? null : true, title: "Rub out everything on this diagram (Undo brings it back)", onclick: () => { if (window.confirm("Clear everything you drew on this diagram? Undo brings it back.")) ink.clear(); } }),
                    h("span", {
                        class: "qd-save qd-save--" + st, role: "status",
                        title: st === "local" ? "This preview has no notes store, so drawings are not kept" : "Kept on this device, encrypted with your library password, and carried by sync and backups",
                        text: { saved: "✓ Saved", saving: "Saving…", error: "Not saved: try again", local: "Not kept in a preview" }[st],
                    }));
                if (extra) acts.appendChild(extra);
                add(bar, [tools, opts, acts]);
            };
            fill();
            const off = ink.onChange(fill);
            return { el: bar, fill, stop: () => { off(); const i = toolStack.indexOf(me); if (i >= 0) toolStack.splice(i, 1); } };
        }
        // Draw mode on a diagram in the answer: pen and mouse draw, a finger scrolls the page
        function inkFigure(fig, ink) {
            const svg = fig.querySelector(".qd-scroll svg"), cap = fig.querySelector(".qd-cap"), scroller = fig.querySelector(".qd-scroll");
            if (!svg || !cap) return () => {};
            const unshow = ink.show(svg);
            const pen = ink.pen(svg);
            let tools = null, pan = null;
            const btn = h("button", { type: "button", class: "qd-full qd-draw", "aria-pressed": "false", title: "Draw on this diagram with the S Pen, a mouse or a finger" }, "Draw");
            cap.insertBefore(btn, cap.querySelector("[data-qd-full]"));
            const count = h("span", { class: "qd-inkn" });
            const setCount = () => { const n = ink.count(); count.textContent = n && !fig.classList.contains("is-drawing") ? "✎ " + n : ""; };
            cap.insertBefore(count, btn);
            const offCount = ink.onChange(setCount);
            const setOn = (on) => {
                if (on && fig.__qdWide) fig.__qdWide(); // strokes are kept in the wide layout's units
                if (on) noteUnfocus(svg);
                fig.classList.toggle("is-drawing", on);
                btn.setAttribute("aria-pressed", String(on));
                btn.textContent = on ? "Done" : "Draw";
                if (on && !tools) { tools = inkTools(ink); fig.appendChild(tools.el); }
                else if (!on && tools) { tools.stop(); tools.el.remove(); tools = null; ink.mode = inkPref().t; }
                // Room to write under the diagram while the pen is on; it goes again if nothing was written there
                const room = on ? Math.round(Math.max(140, Math.min(420, vbOf(svg).h * 0.3))) : 0;
                if ((svg.__qdRoom || 0) !== room) { svg.__qdRoom = room; ink.refresh(); }
                setCount();
            };
            // Read more on a long note opens it in place; Show less folds it again (not while drawing: then the pen writes)
            const more = (e) => {
                // a part's name in a note: light the part up (open it while picking)
                const ref = !fig.classList.contains("is-drawing") && refAt(svg, e);
                if (ref && e.type === "click") {
                    e.preventDefault(); e.stopImmediatePropagation();
                    const pt = ref.getAttribute("data-ref"), el = hotPart(svg, pt, 2400);
                    if (fig.classList.contains("is-picking") && fig.__openPart) fig.__openPart(pt);
                    else if (el) { const r = el.getBoundingClientRect(), sr = scroller ? scroller.getBoundingClientRect() : null; if (r.bottom < 60 || r.top > innerHeight - 40 || (sr && (r.right < sr.left || r.left > sr.right))) el.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }); }
                    return true;
                }
                const r = e.target.closest && e.target.closest(".qd-ink-more");
                if (r && !fig.classList.contains("is-drawing")) {
                    e.preventDefault(); e.stopImmediatePropagation();
                    ink.toggleNote(r.getAttribute("data-note"));
                    return true;
                }
                if (fig.classList.contains("is-drawing") || fig.classList.contains("is-picking") || fig.classList.contains("is-quiz")) return false;
                if (e.type === "keydown" && e.key === "Escape") { if (noteUnfocus(svg)) { e.preventDefault(); e.stopImmediatePropagation(); return true; } return false; }
                // a note card: light up what it is about (a tap anywhere else lets go first, and opens nothing)
                const ng = (e.target.closest && e.target.closest("g.qd-ink-n")) || (!noteOwnTap(svg, e) && noteAt(svg, e));
                if (ng && svg.contains(ng)) {
                    e.preventDefault(); e.stopImmediatePropagation();
                    const els = noteFocus(svg, ink, ng) || [];
                    const el = els[0];
                    if (el) {
                        const pr = el.getBoundingClientRect(), sr = scroller ? scroller.getBoundingClientRect() : null;
                        if (sr && (pr.right < sr.left + 8 || pr.left > sr.right - 8)) scroller.scrollBy({ left: (pr.left + pr.right) / 2 - (sr.left + sr.right) / 2, behavior: "smooth" });
                        if (pr.bottom < 60 || pr.top > innerHeight - 40) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
                    }
                    return true;
                }
                if (e.type === "click" && noteUnfocus(svg)) { e.preventDefault(); e.stopImmediatePropagation(); return true; }
                return false;
            };
            svg.addEventListener("click", more, true);
            svg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " " || e.key === "Escape") more(e); }, true);
            btn.addEventListener("click", () => setOn(!fig.classList.contains("is-drawing")));
            const down = (e) => {
                if (!fig.classList.contains("is-drawing")) return;
                // a finger scrolls, except on something to drag with the Move tool
                if (e.pointerType === "touch" && !((ink.mode === "move" || ink.mode === "lasso") && pen.hitAt(e))) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { svg.setPointerCapture(e.pointerId); } catch (x) { /* gone */ } return; }
                pen.start(e);
            };
            const move = (e) => {
                if (pan && e.pointerId === pan.id) { const dx = e.clientX - pan.x, dy = e.clientY - pan.y; pan.x = e.clientX; pan.y = e.clientY; if (scroller) scroller.scrollLeft -= dx; window.scrollBy(0, -dy); return; }
                pen.move(e);
            };
            const up = (e) => { if (pan && e.pointerId === pan.id) { pan = null; return; } pen.end(e); };
            svg.addEventListener("pointerdown", down);
            svg.addEventListener("pointermove", move);
            svg.addEventListener("pointerup", up);
            svg.addEventListener("pointercancel", up);
            svg.addEventListener("contextmenu", (e) => { if (fig.classList.contains("is-drawing")) e.preventDefault(); });
            setCount();
            fig.__inkSet = setOn;
            // After Ask AI adds a note: Draw opens with Move picked, so the note can be dragged at once
            fig.__inkMove = () => { setOn(true); ink.mode = "move"; if (tools) tools.fill(); };
            return () => { unshow(); offCount(); if (tools) tools.stop(); };
        }

        // ── Top to bottom on a narrow screen ──
        // A wide, flat diagram carries the same diagram laid out top to bottom (scripts/qb-diagram.cjs, figure, in a
        // <template class="qd-alt">). The page shows that one when the wide one would shrink below about 75% to fit and
        // the tall one shows at least 1.3 times as big. The same svg element is kept: only its parts, viewBox and size
        // change, and the drawing and comment layers stay on top. Strokes and notes are kept in the wide layout's units,
        // so a diagram with any drawing or note on it always shows wide, and everything that can draw switches to wide
        // first (fig.__qdWide: Draw here or in full screen, the S Pen in full screen, Add to diagram). Comments are fine:
        // they name their part. It never switches while hiding labels, picking a part, drawing, with a part's card open
        // or in full screen. ⋯ has a button to switch by hand (fig.__qdFlow)
        function flowParts(svg) { return [...svg.childNodes].filter((c) => !(c.nodeType === 1 && c.matches && c.matches("g.qd-inkg, g.qd-cmks"))); }
        function flowSet(svg, L, scroller) {
            const keep = [...svg.childNodes].filter((c) => !flowParts(svg).includes(c));
            svg.textContent = "";
            L.parts.forEach((c) => svg.appendChild(c.cloneNode(true)));
            keep.forEach((c) => svg.appendChild(c)); // the drawing and comment layers on top
            svg.setAttribute("viewBox", L.vb);
            svg.setAttribute("width", L.w);
            svg.setAttribute("height", L.h);
            svg.removeAttribute("data-vb0");
            svg.removeAttribute("data-w0");
            delete svg.__qdRefs;
            if (scroller) { scroller.removeAttribute("data-qdw0"); scroller.style.setProperty("--qd-w", L.w + "px"); }
        }
        function diagramFlow(fig, ink) {
            const tpl = fig.querySelector("template.qd-alt"), svg = fig.querySelector(".qd-scroll svg"), scroller = fig.querySelector(".qd-scroll"), cap = fig.querySelector(".qd-cap");
            const tsvg = tpl && tpl.content ? tpl.content.querySelector("svg") : null;
            if (!tsvg || !svg || !scroller || !ink) return () => {};
            const vb0 = svg.getAttribute("data-vb0") || svg.getAttribute("viewBox"), w0 = svg.getAttribute("data-w0") || svg.getAttribute("width");
            const qw0 = +scroller.getAttribute("data-qdw0") || parseFloat(scroller.style.getPropertyValue("--qd-w")) || +w0 || 0;
            const L = {
                wide: { parts: flowParts(svg).map((c) => c.cloneNode(true)), vb: vb0, w: String(qw0 || w0), h: String(Math.round((qw0 || +w0) * (+(vb0.split(/[\s,]+/)[3]) || 1) / (+(vb0.split(/[\s,]+/)[2]) || 1))) },
                tall: { parts: [...tsvg.childNodes].map((c) => document.importNode(c, true)), vb: tsvg.getAttribute("viewBox"), w: tsvg.getAttribute("width"), h: tsvg.getAttribute("height") },
            };
            if (!L.tall.vb || !(+L.tall.w > 0) || !(+L.wide.w > 0)) return () => {};
            let cur = "wide", forced = "";
            const busy = () => fig.classList.contains("is-quiz") || fig.classList.contains("is-picking") || fig.classList.contains("is-drawing") || (sheet && sheet.fig === fig) || (viewer && viewer.fig === fig);
            const set = (lay) => {
                if (lay === cur) return false;
                noteUnfocus(svg);
                flowSet(svg, L[lay], scroller);
                cur = lay;
                fig.classList.toggle("is-tall", lay === "tall");
                ink.refresh();
                fillBtn();
                fig.dispatchEvent(new Event("qd-flow"));
                return true;
            };
            // How big each one shows across the scroller (1: at its own size)
            const room = () => { const cs = getComputedStyle(scroller); return scroller.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0); };
            const want = () => {
                if (ink.count() > 0 || !ink.ready()) return "wide";
                if (forced) return forced;
                const r = room();
                if (!(r > 0)) return cur;
                const ws = Math.min(1, r / +L.wide.w), ts = Math.min(1, r / +L.tall.w);
                // a little give either side of 75%, so a scroll bar that comes and goes never flips it back and forth
                if (ts < ws * 1.3) return "wide";
                return ws < (cur === "tall" ? 0.78 : 0.75) ? "tall" : "wide";
            };
            const check = () => { if (!fig.isConnected) return; const w = want(); if (w === "wide" && ink.count() > 0) { set("wide"); return; } if (busy()) return; set(w); };
            // Before anything can draw: back to the wide layout (synchronously, so the stroke or note lands in its units)
            fig.__qdWide = () => { if (cur === "tall") set("wide"); };
            fig.__qdFlow = { get: () => cur, parts: (lay) => L[lay], check, set: (lay) => { forced = lay; check(); } };
            const add0 = ink.addNote;
            if (add0) ink.addNote = (...a) => { fig.__qdWide(); return add0(...a); };
            // ⋯ Top to bottom / Side by side
            const btn = h("button", { type: "button", class: "qd-full qd-flow", hidden: true }, "Top to bottom");
            function fillBtn() {
                const inked = ink.count() > 0;
                btn.hidden = false;
                btn.textContent = cur === "tall" ? "Side by side" : "Top to bottom";
                btn.disabled = inked && cur === "wide";
                btn.title = btn.disabled ? "Your drawing and notes are kept on the side by side layout, so this diagram stays that way" : cur === "tall" ? "Show this diagram side by side, as it was drawn" : "Show this diagram top to bottom, to fit a narrow screen";
            }
            btn.addEventListener("click", () => {
                if (btn.disabled) return;
                const to = cur === "tall" ? "wide" : "tall";
                // Hiding labels or picking a part ends first, so the switch can happen
                if (fig.classList.contains("is-quiz")) { const q = cap && cap.querySelector(".qd-quiz"); if (q) q.click(); }
                if (fig.classList.contains("is-picking")) { const p = cap && cap.querySelector(".qd-pick"); if (p) p.click(); }
                if (fig.classList.contains("is-drawing") && fig.__inkSet) fig.__inkSet(false);
                forced = to;
                if (busy()) { forced = ""; return; }
                set(to);
            });
            if (cap) cap.insertBefore(btn, cap.querySelector("[data-qd-full]"));
            fillBtn();
            const offInk = ink.onChange(() => { fillBtn(); check(); });
            let raf = 0;
            const ro = window.ResizeObserver ? new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; check(); }); }) : null;
            if (ro) ro.observe(scroller);
            else { window.addEventListener("resize", check); }
            // Leaving a mode that kept it as it was: look again
            const mo = new MutationObserver(() => { if (!busy()) check(); });
            mo.observe(fig, { attributes: true, attributeFilter: ["class"] });
            check();
            return () => { offInk(); if (ro) ro.disconnect(); else window.removeEventListener("resize", check); mo.disconnect(); cancelAnimationFrame(raf); if (add0) ink.addNote = add0; };
        }

        // ── Parts of a diagram: pick one box, arrow, group or note, ask about it, keep comments on it ──
        // Every part the renderer draws carries data-qp, a line that says what it is ("Box: Cache (Redis) [in Data]",
        // "Arrow: API -> Cache: read through"). A page locked before that existed falls back to the part's own words
        // Comments on the diagram as a whole (from its own chat) are kept under this name; their marker sits at its top right
        const WHOLE = "Whole diagram";
        const PART_SEL = "g.qd-n, g.qd-lab, g.qd-e, g.qd-nt, g.qd-grp, text.qd-note, g.qd-ink-n";
        const pClip = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; };
        function partLine(el) {
            if (!el || !el.getAttribute) return "";
            const qp = el.getAttribute("data-qp");
            if (qp) return pClip(qp, 300);
            const tx = (sel) => [...el.querySelectorAll(sel)].map((t) => t.textContent.trim()).filter(Boolean).join(" ");
            if (el.matches("g.qd-n")) { const sub = tx("text.qd-s"); return pClip("Box: " + tx("text.qd-l") + (sub ? " (" + sub + ")" : ""), 300); }
            if (el.matches("g.qd-lab")) return pClip("Arrow labelled: " + tx("text"), 300);
            if (el.matches("g.qd-grp")) { const t = tx("text"); return t ? pClip("Group: " + t, 300) : ""; }
            if (el.matches("text.qd-note")) return pClip("Note: " + el.textContent, 300);
            if (el.matches("g.qd-ink-n")) return pClip("My note on the diagram: " + el.textContent, 300);
            return ""; // an arrow with no words on an older page: nothing says which one it is
        }
        const partKind = (pt) => (String(pt).match(/^(Box|Arrow|Group|Note|My note)/) || ["", "Part"])[1].replace("Arrow labelled", "Arrow");
        // The part's name without its kind ("Cache (Redis)"), for headings and markers
        const partName = (pt) => String(pt).replace(/^(Box|Arrow labelled|Arrow|Group|Note|My note on the diagram):\s*/, "");
        // The part under a tap: what was touched, or the nearest box, label or arrow within a finger's width. A group only
        // when nothing closer was meant, because its area lies behind everything in it
        function partAt(svg, e, near) {
            const own = (el) => el && svg.contains(el) && partLine(el) ? el : null;
            let hit = own(e.target && e.target.closest ? e.target.closest(PART_SEL) : null);
            if (hit && !hit.matches("g.qd-grp")) return hit;
            let best = null, bd = near || 26;
            const m = svg.getScreenCTM && svg.getScreenCTM();
            svg.querySelectorAll("g.qd-n, g.qd-lab, g.qd-e, g.qd-nt, g.qd-ink-n").forEach((el) => {
                if (!partLine(el)) return;
                try {
                    let d = Infinity;
                    const path = el.matches("g.qd-e") && el.querySelector("path.qd-ep");
                    if (path && path.getTotalLength && m) {
                        const L = path.getTotalLength(), pm = path.getScreenCTM() || m;
                        for (let i = 0; i <= 40; i++) { const q = path.getPointAtLength((L * i) / 40), pt = svg.createSVGPoint(); pt.x = q.x; pt.y = q.y; const r = pt.matrixTransform(pm); d = Math.min(d, Math.hypot(r.x - e.clientX, r.y - e.clientY)); }
                    } else {
                        const r = el.getBoundingClientRect();
                        if (!r.width && !r.height) return;
                        d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
                    }
                    if (d < bd) { bd = d; best = el; }
                } catch (x) { /* not drawn */ }
            });
            return best || hit;
        }
        // The element that stands for a part (its label when an arrow has one, as the label is easier to see and tap)
        function partEl(svg, pt) {
            let found = null;
            for (const el of svg.querySelectorAll(PART_SEL)) { if (partLine(el) !== pt) continue; if (!found || (found.matches("g.qd-e") && el.matches("g.qd-lab"))) found = el; }
            // a comment kept on one of my notes before notes were named by their words: the same words, spaces aside
            if (!found && /^My note on the diagram: /.test(pt)) { const k = (t) => t.replace(/^My note on the diagram: /, "").replace(/[\s*`#>•\d.]+/g, "").slice(0, 120); const want = k(pt); if (want.length > 8) found = [...svg.querySelectorAll("g.qd-ink-n")].find((el) => k(partLine(el)).indexOf(want.slice(0, 60)) === 0) || null; }
            return found;
        }
        // A part's box on the diagram, in the diagram's own units (null when it is not there or not laid out)
        function partBox(svg, pt) {
            const el = pt ? partEl(svg, pt) : null;
            if (!el) return null;
            try { const b = el.getBBox(); if (!b.width && !b.height) return null; return [b.x, b.y, b.x + b.width, b.y + b.height]; } catch (e) { return null; }
        }
        // A thin line from each note that is about one part to that part (drawn behind the notes, never saved)
        function noteLinks(svg, g, items) {
            items.forEach((s) => {
                if (s.k !== "text" || !s.bw || !s.pt) return;
                const pb = partBox(svg, s.pt);
                if (!pb) return;
                const nb = textBox(s), cl = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
                if (nb[0] < pb[2] && nb[2] > pb[0] && nb[1] < pb[3] && nb[3] > pb[1]) return; // on top of its part: no line needed
                const nx = cl((pb[0] + pb[2]) / 2, nb[0] + 10, nb[2] - 10), ny = cl((pb[1] + pb[3]) / 2, nb[1] + 10, nb[3] - 10);
                const px = cl(nx, pb[0], pb[2]), py = cl(ny, pb[1], pb[3]);
                const ex = cl(px, nb[0], nb[2]), ey = cl(py, nb[1], nb[3]);
                if (Math.hypot(px - ex, py - ey) < 6) return;
                const ln = document.createElementNS(SVGNS, "g");
                const inf = (noteRefs(svg) || {}).info, pc = inf && inf.get(s.pt) ? inf.get(s.pt).cls : "";
                ln.setAttribute("class", "qd-ink-link" + (s.c === "fg" ? " qd-ink-link--fg" : "") + (pc ? " qd-ink-link--pt " + pc : ""));
                ln.setAttribute("data-for", s.id || "");
                if (s.c !== "fg") ln.style.setProperty("--nc", s.c);
                const pa = document.createElementNS(SVGNS, "path");
                pa.setAttribute("d", "M" + ex.toFixed(1) + " " + ey.toFixed(1) + "L" + px.toFixed(1) + " " + py.toFixed(1));
                const dot = document.createElementNS(SVGNS, "circle");
                dot.setAttribute("cx", px.toFixed(1)); dot.setAttribute("cy", py.toFixed(1)); dot.setAttribute("r", "3.5");
                ln.appendChild(pa); ln.appendChild(dot);
                g.insertBefore(ln, g.firstChild);
            });
        }
        // The part name in a note under a point: by its box, because browsers do not always hit-test a tspan (a finger gets a few pixels more)
        function refAt(svg, e, pad) {
            const t = e.target && e.target.closest && e.target.closest(".qd-ink-ref");
            if (t) return t;
            const x = e.clientX, y = e.clientY, p = pad == null ? (e.pointerType === "touch" ? 6 : 2) : pad;
            if (x == null) return null;
            let best = null, bd = Infinity;
            svg.querySelectorAll(".qd-ink-ref").forEach((r) => { [...r.getClientRects()].forEach((b) => { if (x < b.left - p || x > b.right + p || y < b.top - p || y > b.bottom + p) return; const d = Math.hypot(Math.max(0, b.left - x, x - b.right), Math.max(0, b.top - y, y - b.bottom)); if (d < bd) { bd = d; best = r; } }); });
            return best;
        }
        // Light a part up: every element that stands for it (an arrow and its label). ms: for how long (0: until told off)
        function hotPart(svg, pt, ms) {
            if (!svg || !pt) return null;
            svg.querySelectorAll(".qd-hot:not(.qd-nfhot)").forEach((el) => el.classList.remove("qd-hot")); // a tapped note's parts stay lit
            clearTimeout(svg.__hotT);
            const els = [...svg.querySelectorAll(PART_SEL)].filter((el) => !el.matches(".qd-ink-n") && partLine(el) === pt);
            if (!els.length) return null;
            void svg.getBoundingClientRect(); // so the light starts again on a second tap
            els.forEach((el) => el.classList.add("qd-hot"));
            if (ms) svg.__hotT = setTimeout(() => els.forEach((el) => { if (!el.classList.contains("qd-nfhot")) el.classList.remove("qd-hot"); }), ms);
            return els.find((el) => el.matches("g.qd-lab")) || els[0];
        }
        // ── A tap on a note card shows what it is about: every part it names (its own part first, then each part named
        // anywhere in it, the folded Read more text too) lights up with a line from the note, and the rest of the diagram
        // dims. A second tap on it, a tap anywhere else on the diagram or Esc lets go. Drawing or picking a part ends it.
        // svg.__nf is the note's id and svg.__nfInk its figure's ink; nothing is saved.
        function noteAt(svg, e) {
            if (!svg || e.clientX == null) return null;
            let hit = null;
            svg.querySelectorAll(":scope > g.qd-inkg > g.qd-ink-n").forEach((g) => {
                const b = g.querySelector(".qd-ink-nb");
                const r = b && b.getBoundingClientRect();
                if (r && r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) hit = g; // the last one drawn is on top
            });
            return hit;
        }
        // On Read more or on a part's name inside a note: those taps do their own thing
        const noteOwnTap = (svg, e) => {
            if (refAt(svg, e)) return true;
            if (e.target && e.target.closest && e.target.closest(".qd-ink-more")) return true;
            if (e.clientX == null) return false;
            return [...svg.querySelectorAll(".qd-ink-more .qd-ink-moreb")].some((b) => { const r = b.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
        };
        function noteParts(svg, s) {
            const out = [];
            if (!s) return out;
            if (s.pt) out.push(s.pt);
            const refs = noteRefs(svg);
            if (refs && refs.length) {
                const seen = new Set(out);
                noteBlocks(s.tx || "").forEach((b) => { if (b.k !== "code" && b.runs) refRuns(b.runs, refs, seen); });
                seen.forEach((pt) => { if (!out.includes(pt)) out.push(pt); });
            }
            return out.filter((pt) => !/^My note on the diagram: /.test(pt) && partEl(svg, pt));
        }
        function noteFocusClear(svg) {
            svg.querySelectorAll(".qd-ink-flink").forEach((n) => n.remove());
            svg.querySelectorAll(".qd-nfhot").forEach((el) => el.classList.remove("qd-nfhot", "qd-hot"));
            svg.querySelectorAll(".qd-ink-n.is-focus").forEach((el) => el.classList.remove("is-focus"));
            svg.classList.remove("qd-nfocus");
        }
        function noteUnfocus(svg) { if (!svg || !svg.__nf) return false; svg.__nf = ""; noteFocusClear(svg); noteReadClose(svg); return true; }
        // ── A tapped note opens in a reader card at the page's own text size, whatever the diagram's scale: its colour, the
        // parts it is about as chips (a tap lights the part up), and the whole note (folded or not) set as paragraphs,
        // points and code. Closed by x, Esc, a second tap on the note or a tap elsewhere on the diagram. Nothing is saved
        let reader = null;
        function noteReadClose(svg) {
            if (!reader || (svg && reader.svg !== svg)) return;
            if (svg) svg.__nf = svg.__nf && svg.__nf === reader.id ? "" : svg.__nf;
            const r = reader;
            reader = null;
            r.el.classList.add("is-out");
            setTimeout(() => r.el.remove(), 160);
        }
        function noteRead(svg, s, pts) {
            if (reader) { reader.el.remove(); reader = null; }
            if (!s) return;
            const box = document.createElement("section");
            box.className = "qd-nread";
            box.setAttribute("role", "dialog");
            box.setAttribute("aria-label", "Note on the diagram");
            if (/^#[0-9a-f]{6}$/i.test(s.c || "")) box.style.setProperty("--nc", s.c);
            const head = document.createElement("div");
            head.className = "qd-nread__h";
            head.title = "Drag to move the card";
            // the grip: drag the card anywhere (the header drags it too), arrow keys move it, a double tap puts it back beside the note
            const grip = document.createElement("button");
            grip.type = "button";
            grip.className = "qd-nread__grip";
            grip.setAttribute("aria-label", "Move the card. Arrow keys move it, Home puts it back beside the note");
            grip.title = "Drag to move. Double tap: back beside the note";
            head.appendChild(grip);
            const ttl = document.createElement("strong");
            ttl.textContent = pts.length ? "Note about" : "Note";
            head.appendChild(ttl);
            const chips = document.createElement("div");
            chips.className = "qd-nread__parts";
            pts.slice(0, 8).forEach((pt) => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "qd-nread__part";
                b.textContent = pClip0(partName(pt), 40);
                b.title = "Show it on the diagram";
                b.addEventListener("click", () => { const el = hotPart(svg, pt, 2600); if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }); } catch (e) { /* old browser */ } } });
                chips.appendChild(b);
            });
            if (pts.length > 8) { const m = document.createElement("span"); m.className = "qd-nread__more"; m.textContent = "+" + (pts.length - 8); chips.appendChild(m); }
            head.appendChild(chips);
            const x = document.createElement("button");
            x.type = "button";
            x.className = "qd-nread__x";
            x.setAttribute("aria-label", "Close the note");
            x.textContent = "×";
            x.addEventListener("click", () => noteUnfocus(svg));
            head.appendChild(x);
            const body = document.createElement("div");
            body.className = "qd-nread__b prose";
            mdInto(body, String(s.tx || ""));
            // the corner handle: drag to resize (arrow keys too); the size is kept on this device for the next card
            const rs = document.createElement("button");
            rs.type = "button";
            rs.className = "qd-nread__rs";
            rs.setAttribute("aria-label", "Resize the card. Arrow keys resize it");
            rs.title = "Drag to resize. Double tap: usual size";
            box.appendChild(head);
            box.appendChild(body);
            box.appendChild(rs);
            const host = svg.closest(".qd-view") || document.body;
            host.appendChild(box);
            reader = { svg, el: box, id: s.id, user: null };
            readerPlace();
            readerHandles(box, head, grip, rs);
            // the page or the diagram scrolls (or the window turns): the card moves to stay clear of the note
            let rf = 0;
            const onMove = () => {
                if (!reader || reader.el !== box) { removeEventListener("scroll", onMove, true); removeEventListener("resize", onMove); return; }
                cancelAnimationFrame(rf);
                rf = requestAnimationFrame(() => {
                    // moved or resized by hand: it stays where it was put, only kept on the screen
                    if (reader.user) { readerPlace(); return; }
                    // only when the card now covers the note, so it does not jump about while the page scrolls
                    const ng = svg.querySelector(`g.qd-ink-n[data-id="${s.id}"]`), a = ng && ng.getBoundingClientRect(), b = box.getBoundingClientRect();
                    if (a && a.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) readerPlace();
                });
            };
            addEventListener("scroll", onMove, { capture: true, passive: true });
            addEventListener("resize", onMove);
            // the diagram left the page (another answer, Lock, the viewer closed): the card goes with it
            const watch = setInterval(() => { if (!reader || reader.el !== box) { clearInterval(watch); return; } if (!svg.isConnected) { clearInterval(watch); noteReadClose(); } }, 700);
            box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); noteUnfocus(svg); } });
        }
        // The reader card kept clear of the note that was tapped: under it where there is room, else beside or above it,
        // so a second tap on the note still reaches it (and lets go). Placed again when the note is drawn again (Read more
        // makes it taller)
        const NR_SZ = "qd-nread-size";
        const nrPref = () => { try { const v = JSON.parse(localStorage.getItem(NR_SZ) || "null"); return v && v.w > 0 && v.h > 0 ? { w: +v.w, h: +v.h } : null; } catch (e) { return null; } };
        const nrRoom = () => {
            const tb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tabs-h")) || 0;
            const vv = window.visualViewport, W = vv ? vv.width : innerWidth, H = (vv ? vv.height : innerHeight) - tb;
            return { W, H, minW: Math.min(260, W - 16), minH: Math.min(150, H - 16) };
        };
        // A card moved or resized by hand: kept whole on the screen, at the size asked for where it fits
        function readerFree() {
            const u = reader.user, box = reader.el, m = nrRoom(), cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
            const w = cl(u.w, m.minW, m.W - 16), h = cl(u.h, m.minH, m.H - 16);
            u.x = cl(u.x, 8, m.W - 8 - w); u.y = cl(u.y, 8, m.H - 8 - h);
            box.classList.add("is-free");
            box.style.width = Math.round(w) + "px"; box.style.height = Math.round(h) + "px"; box.style.maxHeight = "none";
            box.style.left = Math.round(u.x) + "px"; box.style.top = Math.round(u.y) + "px";
        }
        // Move by the grip or the header (not its chips or buttons), resize by the corner; pointer events, so a finger,
        // the S Pen and a mouse all work. A double tap on the grip puts the card back beside its note, on the corner the usual size
        function readerHandles(box, head, grip, rs) {
            let d = null, gTap = 0, rTap = 0;
            const start = (e, kind) => {
                if (e.button > 0 || !reader || reader.el !== box) return;
                const r = box.getBoundingClientRect();
                reader.user = reader.user || { x: r.left, y: r.top, w: r.width, h: r.height };
                d = { id: e.pointerId, kind, x: e.clientX, y: e.clientY, u: Object.assign({}, reader.user), el: e.currentTarget };
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
                box.classList.add("is-drag");
                e.preventDefault();
            };
            const move = (e) => {
                if (!d || e.pointerId !== d.id || !reader || reader.el !== box) return;
                const dx = e.clientX - d.x, dy = e.clientY - d.y;
                if (d.kind === "move") { reader.user.x = d.u.x + dx; reader.user.y = d.u.y + dy; }
                else { reader.user.w = d.u.w + dx; reader.user.h = d.u.h + dy; }
                readerFree();
                e.preventDefault();
            };
            const end = (e) => {
                if (!d || e.pointerId !== d.id) return;
                const still = Math.abs(e.clientX - d.x) < 5 && Math.abs(e.clientY - d.y) < 5, kind = d.kind, el = d.el;
                d = null;
                box.classList.remove("is-drag");
                if (!reader || reader.el !== box) return;
                const now = Date.now();
                if (kind === "size") {
                    if (still && now - rTap < 400) { rTap = 0; try { localStorage.removeItem(NR_SZ); } catch (x) { /* none */ } if (reader.user) { reader.user.w = Math.min(620, nrRoom().W - 20); reader.user.h = Math.min(nrRoom().H * 0.48, 520); readerFree(); } toast("Usual card size"); return; }
                    if (still) { rTap = now; return; }
                    const r = box.getBoundingClientRect();
                    try { localStorage.setItem(NR_SZ, JSON.stringify({ w: Math.round(r.width), h: Math.round(r.height) })); } catch (x) { /* full */ }
                    return;
                }
                if (still) {
                    // a tap on the header that did not move it: nothing changes (a double tap on the grip puts it back)
                    if (el === grip && now - gTap < 400) { gTap = 0; readerReset(); return; }
                    if (el === grip) gTap = now;
                    if (reader.user && !reader.user.moved) { reader.user = null; readerPlace(); }
                    return;
                }
                reader.user.moved = 1;
            };
            const keyMove = (e, kind) => {
                const k = { ArrowRight: [24, 0], ArrowLeft: [-24, 0], ArrowDown: [0, 24], ArrowUp: [0, -24] }[e.key];
                if (kind === "move" && e.key === "Home") { e.preventDefault(); readerReset(); return; }
                if (!k || !reader || reader.el !== box) return;
                e.preventDefault();
                const r = box.getBoundingClientRect();
                reader.user = reader.user || { x: r.left, y: r.top, w: r.width, h: r.height };
                reader.user.moved = 1;
                if (kind === "move") { reader.user.x += k[0]; reader.user.y += k[1]; } else { reader.user.w += k[0]; reader.user.h += k[1]; }
                readerFree();
                if (kind === "size") { const b = box.getBoundingClientRect(); try { localStorage.setItem(NR_SZ, JSON.stringify({ w: Math.round(b.width), h: Math.round(b.height) })); } catch (x) { /* full */ } }
            };
            head.addEventListener("pointerdown", (e) => { if (e.target.closest && e.target.closest("button:not(.qd-nread__grip), .qd-nread__parts")) return; start(e, "move"); });
            head.addEventListener("pointermove", move);
            head.addEventListener("pointerup", end);
            head.addEventListener("pointercancel", end);
            rs.addEventListener("pointerdown", (e) => start(e, "size"));
            rs.addEventListener("pointermove", move);
            rs.addEventListener("pointerup", end);
            rs.addEventListener("pointercancel", end);
            grip.addEventListener("keydown", (e) => keyMove(e, "move"));
            rs.addEventListener("keydown", (e) => keyMove(e, "size"));
        }
        function readerReset() {
            if (!reader) return;
            reader.user = null;
            readerPlace();
            toast("Card back beside the note");
        }
        function readerPlace() {
            if (!reader) return;
            const svg = reader.svg, box = reader.el, s = { id: reader.id };
            if (reader.user) { readerFree(); return; }
            box.classList.remove("is-side", "is-top", "is-free");
            ["width", "left", "top", "maxHeight", "height"].forEach((k) => { box.style[k] = ""; });
            // a size chosen on an earlier card: its width, and its height where the room beside the note allows it
            const pref = nrPref(), room = nrRoom();
            if (pref) { box.style.width = Math.round(Math.max(room.minW, Math.min(pref.w, room.W - 20))) + "px"; box.style.maxHeight = Math.round(Math.max(room.minH, Math.min(pref.h, room.H - 24))) + "px"; }
            const capH = (v) => Math.round(pref ? Math.min(v, Math.max(room.minH, pref.h)) : v);
            try {
                const ng = svg.querySelector(`g.qd-ink-n[data-id="${s.id}"]`), r = ng && ng.getBoundingClientRect();
                const tb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tabs-h")) || 0;
                // a note not on the screen (a key moved to it and the page is still scrolling there): the card keeps its
                // place at the bottom of the screen
                if (r && r.height && r.bottom > 0 && r.top < innerHeight - tb) {
                    const below = innerHeight - tb - r.bottom - 20, above = r.top - 70;
                    const right = innerWidth - r.right - 24, left = r.left - 24, side = Math.max(left, right);
                    const cap = pref ? Math.min(pref.h, room.H - 24) : Math.min(innerHeight * 0.48, 520);
                    if (below >= 170) box.style.maxHeight = capH(Math.min(below, cap)) + "px";
                    else if (side >= 300) {
                        // a wide screen with the note filling its height: the card goes beside the note
                        const w = Math.round(Math.min(side, pref ? Math.max(room.minW, pref.w) : 460)), mh = capH(Math.min(innerHeight - tb - 90, 560));
                        box.classList.add("is-side");
                        box.style.width = w + "px"; box.style.maxHeight = mh + "px";
                        box.style.left = Math.round(right >= left ? r.right + 12 : r.left - 12 - w) + "px";
                        box.style.top = Math.round(Math.max(70, Math.min(r.top, innerHeight - tb - 12 - mh))) + "px";
                    } else if (above >= 170 || above > below) { const ah = capH(Math.max(150, Math.min(above, cap))); box.classList.add("is-top"); box.style.top = Math.max(8, Math.round(r.top - 12 - ah)) + "px"; box.style.maxHeight = ah + "px"; }
                }
            } catch (e) { /* placed by its CSS */ }
        }
        // Draws the tapped note's state again (after the notes are painted again); the parts it found
        function noteFocusDraw(svg) {
            noteFocusClear(svg);
            const ink = svg.__nfInk, s = svg.__nf && ink && ink.note ? ink.note(svg.__nf) : null;
            if (!s) { svg.__nf = ""; noteReadClose(svg); return []; }
            const lay = svg.querySelector(":scope > g.qd-inkg");
            const ng = lay && [...lay.querySelectorAll(":scope > g.qd-ink-n")].find((g) => g.getAttribute("data-id") === s.id);
            if (ng) ng.classList.add("is-focus");
            const pts = noteParts(svg, s), inf = (noteRefs(svg) || {}).info, nb = textBox(s), cl = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
            pts.forEach((pt) => {
                [...svg.querySelectorAll(PART_SEL)].filter((el) => !el.matches(".qd-ink-n") && partLine(el) === pt).forEach((el) => el.classList.add("qd-hot", "qd-nfhot"));
                const pb = partBox(svg, pt);
                if (!pb || !lay) return;
                if (nb[0] < pb[2] && nb[2] > pb[0] && nb[1] < pb[3] && nb[3] > pb[1]) return; // the note is on its part
                const nx = cl((pb[0] + pb[2]) / 2, nb[0] + 10, nb[2] - 10), ny = cl((pb[1] + pb[3]) / 2, nb[1] + 10, nb[3] - 10);
                const px = cl(nx, pb[0], pb[2]), py = cl(ny, pb[1], pb[3]), ex = cl(px, nb[0], nb[2]), ey = cl(py, nb[1], nb[3]);
                if (Math.hypot(px - ex, py - ey) < 6) return;
                const pc = inf && inf.get(pt) ? inf.get(pt).cls : "";
                const ln = document.createElementNS(SVGNS, "g");
                ln.setAttribute("class", "qd-ink-flink" + (pc ? " " + pc : ""));
                const pa = document.createElementNS(SVGNS, "path");
                pa.setAttribute("d", "M" + ex.toFixed(1) + " " + ey.toFixed(1) + "L" + px.toFixed(1) + " " + py.toFixed(1));
                const dot = document.createElementNS(SVGNS, "circle");
                dot.setAttribute("cx", px.toFixed(1)); dot.setAttribute("cy", py.toFixed(1)); dot.setAttribute("r", "4.5");
                ln.appendChild(pa); ln.appendChild(dot);
                lay.insertBefore(ln, lay.firstChild);
            });
            if (pts.length) svg.classList.add("qd-nfocus"); // dim the rest only when the note names something on it
            if (reader && reader.svg === svg && reader.id === s.id) readerPlace();
            return pts;
        }
        // Tap on a note (g.qd-ink-n): lights its parts, or lets go when it was already lit. The parts' elements, for scrolling
        function noteFocus(svg, ink, g) {
            const id = g && g.getAttribute("data-id");
            if (!id || !ink || !ink.note) return null;
            if (svg.__nf === id) { noteUnfocus(svg); return null; }
            noteUnfocus(svg);
            svg.__nf = id; svg.__nfInk = ink;
            void svg.getBoundingClientRect(); // so the light starts again
            const pts = noteFocusDraw(svg);
            if (!svg.__nf) return null;
            // the note in a reader card at a size that reads; with no part named, nothing on the diagram is dimmed
            noteRead(svg, ink.note(id), pts);
            return pts.map((pt) => partEl(svg, pt)).filter(Boolean);
        }

        // A mouse or the S Pen over a part's name in a note lights that part up while it stays there
        function refHover(svg) {
            let cur = "", raf = 0, last = null;
            const off = () => { if (!cur) return; cur = ""; svg.classList.remove("qd-refhov"); svg.querySelectorAll(".qd-hot:not(.qd-nfhot)").forEach((el) => el.classList.remove("qd-hot")); };
            const look = () => {
                raf = 0;
                const e = last;
                if (!e || e.buttons || (svg.closest(".is-drawing"))) { off(); return; }
                const r = refAt(svg, e, 1), pt = r ? r.getAttribute("data-ref") : "";
                svg.classList.toggle("qd-notehov", !pt && !svg.closest(".is-picking") && !!noteAt(svg, e));
                if (pt === cur) return;
                off();
                if (pt) { cur = pt; svg.classList.add("qd-refhov"); hotPart(svg, pt, 0); }
            };
            const move = (e) => { if (e.pointerType === "touch") return; last = e; if (!raf) raf = requestAnimationFrame(look); };
            const leave = () => { last = null; off(); svg.classList.remove("qd-notehov"); };
            svg.addEventListener("pointermove", move);
            svg.addEventListener("pointerleave", leave);
            return () => { svg.removeEventListener("pointermove", move); svg.removeEventListener("pointerleave", leave); if (raf) cancelAnimationFrame(raf); off(); };
        }
        // A small round marker with the number of comments at the top right of each part that has some
        // A part with comments or a chat gets a marker (the count of both), and the part itself opens its card on a tap
        function cmMarks(svg, list, chats) {
            svg.querySelectorAll(":scope > g.qd-cmks").forEach((g) => g.remove());
            svg.querySelectorAll(".qd-has").forEach((el) => el.classList.remove("qd-has"));
            const by = new Map(), cn = new Map(), an = new Map();
            list.forEach((c) => { by.set(c.pt, (by.get(c.pt) || 0) + 1); cn.set(c.pt, (cn.get(c.pt) || 0) + 1); });
            Object.keys(chats || {}).forEach((pt) => { const k = +chats[pt] || 0; if (k > 0) { by.set(pt, (by.get(pt) || 0) + k); an.set(pt, k); } });
            if (!by.size) return;
            svg.querySelectorAll(PART_SEL).forEach((el) => { if (!el.matches(".qd-ink-n") && by.has(partLine(el))) el.classList.add("qd-has"); });
            const g = document.createElementNS(SVGNS, "g");
            g.setAttribute("class", "qd-cmks");
            by.forEach((n, pt) => {
                const el = pt === WHOLE ? null : partEl(svg, pt);
                if (!el && pt !== WHOLE) return;
                let x, y;
                try {
                    if (!el) { const v = vbOf(svg); x = v.x + v.w - 16; y = v.y + 16; } else {
                    const path = el.matches("g.qd-e") && el.querySelector("path.qd-ep");
                    if (path && path.getTotalLength) { const q = path.getPointAtLength(path.getTotalLength() / 2); x = q.x + 12; y = q.y - 12; }
                    else { const b = el.getBBox(); if (!b.width && !b.height) return; x = b.x + b.width - 2; y = b.y + 2; }
                    }
                } catch (e) { return; } // not laid out (a hidden tab, or a test without layout)
                const mk = document.createElementNS(SVGNS, "g");
                mk.setAttribute("class", "qd-cmk");
                mk.setAttribute("data-pt", pt);
                mk.setAttribute("role", "button");
                mk.setAttribute("tabindex", "0");
                const nc = cn.get(pt) || 0, na = an.get(pt) || 0;
                mk.setAttribute("aria-label", [nc ? nc + (nc === 1 ? " comment" : " comments") : "", na ? na + (na === 1 ? " answer in its chat" : " answers in its chat") : ""].filter(Boolean).join(" and ") + " on " + (pt === WHOLE ? "the whole diagram" : partName(pt)));
                if (pt === WHOLE) mk.classList.add("qd-cmk--all");
                if (!nc) mk.classList.add("qd-cmk--chat"); // only a chat: drawn in outline
                mk.setAttribute("transform", "translate(" + Math.round(x) + " " + Math.round(y) + ")");
                const c = document.createElementNS(SVGNS, "circle");
                c.setAttribute("r", "12");
                const t = document.createElementNS(SVGNS, "text");
                t.setAttribute("text-anchor", "middle");
                t.setAttribute("y", "4.5");
                t.textContent = n > 9 ? "9+" : String(n);
                mk.appendChild(c);
                mk.appendChild(t);
                g.appendChild(mk);
            });
            svg.appendChild(g);
        }

        // A tap on a part that has comments or a chat opens its card (no need to pick it first); near: how close counts, in px
        const hasCard = (fig, pt) => { const ink = fig.__ink; return !!(ink && pt && ((ink.chats()[pt] || 0) > 0 || ink.comments().some((c) => c.pt === pt))); };
        const cardAt = (fig, svg, e) => { const el = partAt(svg, e, 12), pt = el && !el.matches(".qd-ink-n") ? partLine(el) : ""; return pt && hasCard(fig, pt) ? pt : ""; };
        let sheet = null;
        const AI_INK = { 1: "#f59e0b", 2: "#16a34a", 3: "#3b82f6", 4: "#db2777", 5: "#8b5cf6" }; // Ask AI's five colours
        const CM_NAMES = ["Yellow", "Green", "Blue", "Pink", "Purple"];
        const cmColour = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "var(--accent)");
        const cmDay = (t) => { const d = new Date(t || Date.now()); return d.toLocaleDateString([], { month: "short", day: "numeric" }) + ", " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
        // A part's card: a small window right beside the part (on the diagram, in full screen too), with two tabs. Comments
        // shows every comment on the part in full (Copy, Ask more, Edit, Delete, and a box to write one). Chat shows the
        // questions and answers saved in the part's own chat, each answer with Save as comment, Copy and Ask about this,
        // plus quick asks and Continue in chat. Under 600px wide it is a sheet from the bottom and the part is moved into
        // view above it. With no part it lists every comment on the diagram. It follows the part when the page scrolls,
        // the view pans or zooms, or the screen turns. want: "comments" or "chat" to open on that tab
        let lastUp = { x: -99, y: -99, t: 0 };
        document.addEventListener("pointerup", (e) => { lastUp = { x: e.clientX, y: e.clientY, t: Date.now() }; }, true);
        const cmNorm = (t) => String(t || "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 12000);
        const mdInto = (el, t) => { if (window.__mdRender) { try { window.__mdRender(el, t); return; } catch (e) { /* plain text below */ } } el.textContent = t; };
        function partSheet(fig, pt, reg, want) {
            const ink = fig.__ink;
            if (!ink) return;
            if (sheet) sheet.close();
            reg = reg || fig.__qdReg || null;
            const inline = fig.querySelector(".qd-scroll svg");
            const curSvg = () => (viewer && viewer.fig === fig ? viewer.svg : inline);
            const mark = (on) => [inline, viewer && viewer.fig === fig ? viewer.svg : null].forEach((g) => {
                if (!g) return;
                g.querySelectorAll(".qd-picked").forEach((x) => x.classList.remove("qd-picked"));
                if (on && pt && pt !== WHOLE) { const el = partEl(g, pt); if (el) el.classList.add("qd-picked"); }
            });
            mark(true);
            const title = ((fig.querySelector(".qd-cap span") || {}).textContent || "Diagram").trim();
            let editing = "", colour = 3, writing = false, draft = "", moved = null, side = "";
            // Size: the usual card, one you resized (kept on this device for the next card), or Bigger (nearly the whole screen)
            const SZ = "qd-ps-size";
            let size = null, big = false, sheetH = 0, sdr = null, dock = false, dockW = 0, dockH = 0, docked = "";
            // pdock: on an upright tablet the card docks under the diagram by default (a floating card there covered most of
            // the diagram, which fills the width); Float in that position is remembered on its own (pd: 0)
            let pdock = true;
            try { const v = JSON.parse(localStorage.getItem(SZ) || "null"); if (v && typeof v === "object") { if (v.w > 0 && v.h > 0) size = { w: +v.w, h: +v.h }; if (v.sh > 0) sheetH = +v.sh; dock = v.dock === 1; if (v.dw > 0) dockW = +v.dw; if (v.dh > 0) dockH = +v.dh; if (v.pd === 0) pdock = false; } } catch (e) { /* none */ }
            // Bigger lasts while the card is open; a phone sheet reopens no taller than most of the screen, so the part still shows above it
            { const vh0 = window.visualViewport ? window.visualViewport.height : window.innerHeight; if (sheetH) sheetH = Math.min(sheetH, Math.round(vh0 * 0.75)); }
            const saveSize = () => { try { localStorage.setItem(SZ, JSON.stringify({ w: size ? Math.round(size.w) : 0, h: size ? Math.round(size.h) : 0, sh: Math.round(sheetH), dock: dock ? 1 : 0, dw: Math.round(dockW), dh: Math.round(dockH), pd: pdock ? 1 : 0 })); } catch (e) { /* full */ } };
            const kind = pt === WHOLE ? "Diagram" : pt ? partKind(pt) : "";
            const what = pt === WHOLE ? "diagram" : (kind || "part").toLowerCase();
            // The part's chat, read when the card opens and again whenever the page's chats change
            const canChat = !!(pt && reg && reg.chat);
            let chat = null, chatBad = false, chatAsk = 0, toEnd = false;
            const myCms = () => ink.comments().filter((c) => !pt || c.pt === pt);
            const nAns = () => (chat ? chat.filter((m) => m.r === "a").length : +(ink.chats()[pt] || 0));
            let tab = !canChat ? "comments" : want === "chat" || want === "comments" ? want : myCms().length ? "comments" : "chat"; // comments first; a part with none opens on its chat and quick asks
            const box = h("section", { class: "qd-ps qd-pop", role: "dialog", "aria-label": pt ? "About " + partName(pt) : "Comments on " + title });
            box.__qd = { fig, pt: pt || "" }; // asking about words picked in here stays in this part's chat (components.js)
            const tip = h("span", { class: "qd-pop__tip", "aria-hidden": "true" });
            const body = h("div", { class: "qd-ps__body", role: canChat ? "tabpanel" : null });
            const foot = h("footer", { class: "qd-ps__foot", hidden: true });
            const tabs = canChat ? h("div", { class: "qd-ps__tabs", role: "tablist", "aria-label": "Show" }) : null;
            const head = h("header", { class: "qd-ps__head" },
                h("div", { class: "qd-ps__tt" },
                    h("p", { class: "qd-ps__k", text: pt ? kind + " · " + title : "All comments · " + title }),
                    h("h2", { class: "qd-ps__t", text: pt === WHOLE ? "The whole diagram" : pt ? partName(pt) : "Comments on this diagram" })),
                h("button", { type: "button", class: "qd-ps__dock", "aria-pressed": "false", "aria-label": "Dock beside the diagram", title: "Dock beside the diagram (D)", onclick: () => setDock(!docked) }, h("span", { class: "qd-ps__docki", "aria-hidden": "true" })),
                h("button", { type: "button", class: "qd-ps__max", "aria-pressed": "false", "aria-label": "Make the card bigger", title: "Bigger card (F)", onclick: () => setBig(!big) }, h("span", { class: "qd-ps__maxi", "aria-hidden": "true" })),
                h("button", { type: "button", class: "qd-ps__x", "aria-label": "Close", title: "Close (Esc)", onclick: () => close() }, "×"));
            // The corner handle: drag to make the card wider and taller (arrow keys too, a double tap goes back to the usual size)
            const rs = h("button", { type: "button", class: "qd-ps__rs", "aria-label": "Resize the card", title: "Drag to resize. Double tap: usual size" });
            // Docked, the panel's inner edge drags it wider (beside) or taller (below)
            const edge = h("button", { type: "button", class: "qd-ps__edge", "aria-label": "Resize the panel", title: "Drag to resize. Double tap: usual size" });
            add(box, [tip, h("div", { class: "qd-ps__grip", "aria-hidden": "true" }), head, tabs, body, foot, rs, edge]);
            // the click that follows the tap which opened the card can land on it (the card may open where the finger was): ignored
            const born = Date.now(), up0 = lastUp;
            box.addEventListener("click", (e) => { if (Date.now() - born < 700 && born - up0.t < 1000 && Math.hypot(e.clientX - up0.x, e.clientY - up0.y) < 14) { e.preventDefault(); e.stopPropagation(); } }, true);
            const anchorRect = () => {
                const g = curSvg();
                if (!g) return null;
                const el = pt && pt !== WHOLE ? partEl(g, pt) : null;
                const r = (el || (viewer && viewer.fig === fig ? viewer.area : g)).getBoundingClientRect();
                return r.width || r.height ? r : null;
            };
            const askRect = () => { const r = anchorRect(); return r || fig.getBoundingClientRect(); };
            const setTab = (t) => { if (t === tab) return; tab = t; writing = false; editing = ""; body.scrollTop = 0; toEnd = t === "chat"; draw(); const b = tabs && tabs.querySelector('[aria-selected="true"]'); if (b) b.focus({ preventScroll: true }); };
            const drawTabs = () => {
                if (!tabs) return;
                tabs.textContent = "";
                [["comments", "Comments", myCms().length], ["chat", "Chat", nAns()]].forEach(([k, label, n]) => {
                    const on = tab === k;
                    tabs.appendChild(h("button", { type: "button", role: "tab", class: "qd-ps__tab", "aria-selected": String(on), tabindex: on ? "0" : "-1", "data-tab": k, onclick: () => setTab(k) },
                        h("span", { text: label }), h("span", { class: "qd-ps__n" + (n ? "" : " is-zero"), text: String(n), "aria-label": n + (k === "chat" ? (n === 1 ? " answer" : " answers") : n === 1 ? " comment" : " comments") })));
                });
            };
            if (tabs) tabs.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setTab(tab === "chat" ? "comments" : "chat"); } });
            // One comment, in full, with its actions (or its edit box)
            const cmCard = (c) => {
                const card = h("article", { class: "qd-cm", style: "--cm-c:" + cmColour(c.c), "data-pt": c.pt });
                if (editing === c.id) {
                    const ta = h("textarea", { class: "qd-cm__ta", rows: "6", maxlength: "12000", "aria-label": "Edit comment" });
                    ta.value = c.tx;
                    add(card, [ta, h("div", { class: "qd-cm__row" },
                        h("button", { type: "button", class: "qd-ps__btn qd-ps__btn--main", onclick: () => { if (ink.editComment(c.id, ta.value)) { editing = ""; toast("Comment saved"); } else toast("A comment can't be empty"); } }, "Save"),
                        h("button", { type: "button", class: "qd-ps__btn", onclick: () => { editing = ""; draw(); } }, "Cancel"))]);
                    setTimeout(() => { try { ta.focus({ preventScroll: true }); } catch (e) { /* gone */ } }, 0);
                    return card;
                }
                const txt = h("div", { class: "qd-cm__b prose" });
                mdInto(txt, c.tx);
                add(card, [txt, h("div", { class: "qd-cm__row" },
                    h("span", { class: "qd-cm__by", text: (c.by || "My note") + " · " + cmDay(c.ct || c.t) }),
                    h("span", { class: "qd-cm__acts" },
                        h("button", { type: "button", class: "qd-cm__act", onclick: (e) => copyText(c.tx, e.currentTarget) }, "Copy"),
                        reg ? h("button", { type: "button", class: "qd-cm__act", title: "Ask a follow-up about this comment in the part's chat", onclick: () => ask("", c.tx, c.pt) }, "Ask more") : null,
                        h("button", { type: "button", class: "qd-cm__act", onclick: () => { editing = c.id; draw(); } }, "Edit"),
                        h("button", { type: "button", class: "qd-cm__act qd-cm__act--del", onclick: () => { if (window.confirm("Delete this comment?")) { ink.delComment(c.id); toast("Comment deleted"); } } }, "Delete")))]);
                return card;
            };
            const drawComments = () => {
                const list = myCms();
                if (!list.length) body.appendChild(h("p", { class: "qd-ps__none", text: pt ? (canChat ? "No comments yet. Keep an answer from the Chat tab with Save as comment, or write your own." : "No comments yet. Write your own below.") : "No comments on this diagram yet. Tap Pick a part, then a box or arrow, to add one." }));
                // Every comment, under the part it is on; a part's chat is one tap away from its name
                const chats = ink.chats(), partHead = (p, on) => {
                    const n = +(chats[p] || 0);
                    return h("div", { class: "qd-ps__ph" },
                        h("button", { type: "button", class: "qd-ps__part", title: "Open this part's card", onclick: () => partSheet(fig, p, reg, on) }, h("span", { text: p === WHOLE ? "Diagram" : partKind(p) }), " " + (p === WHOLE ? "The whole diagram" : partName(p)) + (p === WHOLE || partEl(curSvg(), p) ? "" : " (not on the diagram now)")),
                        n && reg ? h("button", { type: "button", class: "qd-ps__chatn", title: "Its saved chat", onclick: () => partSheet(fig, p, reg, "chat") }, "Chat · " + n) : null);
                };
                let lastPt = "";
                list.forEach((c) => {
                    if (!pt && c.pt !== lastPt) { lastPt = c.pt; body.appendChild(partHead(c.pt, "comments")); }
                    body.appendChild(cmCard(c));
                });
                if (!pt) {
                    const only = Object.keys(chats).filter((p) => +chats[p] > 0 && !list.some((c) => c.pt === p));
                    if (only.length && reg) { body.appendChild(h("p", { class: "qd-ps__h", text: "Parts with only a chat" })); only.forEach((p) => body.appendChild(partHead(p, "chat"))); }
                    return;
                }
                // Your own comment, in one of Ask AI's colours: a button until you want to write, so the card stays short
                if (!writing) { body.appendChild(h("button", { type: "button", class: "qd-ps__write", onclick: () => { writing = true; draw(); } }, "+ Write a comment")); return; }
                const ta = h("textarea", { class: "qd-cm__ta", rows: "3", maxlength: "12000", placeholder: "Write a comment on this " + what + ". Markdown works", "aria-label": "New comment" });
                ta.value = draft;
                ta.addEventListener("input", () => { draft = ta.value; });
                const dots = h("div", { class: "qd-ps__dots", role: "radiogroup", "aria-label": "Colour" }, CM_NAMES.map((n, i) => h("button", { type: "button", role: "radio", class: "qd-ps__dot", style: "--cm-c:" + AI_INK[i + 1], "aria-checked": String(colour === i + 1), "aria-label": n, title: n, onclick: () => { colour = i + 1; dots.querySelectorAll(".qd-ps__dot").forEach((d, j) => d.setAttribute("aria-checked", String(j === i))); } })));
                add(body, h("div", { class: "qd-ps__new" }, ta, h("div", { class: "qd-cm__row" }, dots,
                    h("button", { type: "button", class: "qd-ps__btn", onclick: () => { writing = false; draft = ""; draw(); } }, "Cancel"),
                    h("button", { type: "button", class: "qd-ps__btn qd-ps__btn--main", onclick: () => { if (!ta.value.trim()) return toast("Write something first"); if (ink.addComment(pt, ta.value, AI_INK[colour], "My note")) { writing = false; draft = ""; toast("Comment saved"); } else toast("Comments load in a moment. Try again"); } }, "Add"))));
                setTimeout(() => { try { ta.focus({ preventScroll: true }); } catch (e) { /* gone */ } }, 0);
            };
            // The part's chat as a conversation: your questions on the right, the answers in full under them
            const drawChat = () => {
                const tasks = pt !== WHOLE && reg.partTasks ? reg.partTasks() : [];
                if (tasks.length) add(body, h("div", { class: "qd-ps__chips", role: "group", "aria-label": "Quick asks" }, h("span", { class: "qd-ps__ql", text: "Quick ask" }), tasks.map(([k, label]) => h("button", { type: "button", class: "qd-ps__chip", onclick: () => ask(k) }, label))));
                if (!chat) body.appendChild(h("p", { class: "qd-ps__none", text: chatBad ? "This chat can't be read right now. Continue in chat opens it." : "Loading the chat…" }));
                else if (!chat.length) body.appendChild(h("p", { class: "qd-ps__none", text: "No questions about this " + what + " yet. " + (tasks.length ? "Tap a quick ask, or ask your own in its chat." : "Ask your own in its chat.") }));
                else {
                    const saved = new Set(ink.comments().filter((c) => c.pt === pt).map((c) => cmNorm(c.tx)));
                    const log = h("div", { class: "qd-ch", role: "log", "aria-label": "Saved chat about this " + what });
                    chat.forEach((m) => {
                        if (m.r === "q") {
                            log.appendChild(h("div", { class: "qd-ch__q" + (m.task ? " qd-ch__q--task" : "") },
                                m.quote ? h("p", { class: "qd-ch__quote", text: m.quote }) : null,
                                h("p", { class: "qd-ch__qt", text: m.t || (m.quote ? "About these words" : "Asked as is") }),
                                h("span", { class: "qd-ch__when", text: cmDay(m.ts) })));
                            return;
                        }
                        const b = h("div", { class: "qd-ch__b prose" });
                        mdInto(b, m.t);
                        const has = saved.has(cmNorm(m.t));
                        log.appendChild(h("article", { class: "qd-ch__a" }, b, h("div", { class: "qd-cm__row" },
                            h("span", { class: "qd-cm__by", text: (m.by || "AI") + " · " + cmDay(m.ts) }),
                            h("span", { class: "qd-cm__acts" },
                                h("button", { type: "button", class: "qd-cm__act qd-cm__act--keep" + (has ? " is-done" : ""), disabled: has, title: has ? "Already a comment on this " + what : "Keep this answer as a comment on this " + what, onclick: () => { if (ink.addComment(pt, cmNorm(m.t), AI_INK[3], m.by || "AI answer")) toast("Saved as a comment. It's in the Comments tab"); else toast("Comments load in a moment. Try again"); } }, has ? "Saved ✓" : "Save as comment"),
                                h("button", { type: "button", class: "qd-cm__act", onclick: (e) => copyText(m.t, e.currentTarget) }, "Copy"),
                                h("button", { type: "button", class: "qd-cm__act", title: "Ask a follow-up about this answer", onclick: () => ask("", m.t) }, "Ask about this")))));
                    });
                    body.appendChild(log);
                }
            };
            const drawFoot = () => {
                foot.textContent = "";
                foot.hidden = !(canChat && tab === "chat");
                if (foot.hidden) return;
                add(foot, h("button", { type: "button", class: "qd-ps__btn qd-ps__btn--main qd-ps__go", onclick: () => ask("") }, chat && chat.length ? "Continue in chat" : "Ask in chat"));
            };
            const draw = () => {
                const top = body.scrollTop;
                body.textContent = "";
                drawTabs();
                if (tabs) body.setAttribute("aria-label", tab === "chat" ? "Chat" : "Comments");
                if (pt && !reg && !canChat) body.appendChild(h("p", { class: "qd-ps__none", text: "Unlock the library to ask the AI." }));
                if (tab === "chat") drawChat(); else drawComments();
                drawFoot();
                box.setAttribute("data-tab", tab);
                if (toEnd && chat && chat.length) {
                    // the newest question at the top, so its answer reads from the start
                    toEnd = false;
                    const qs = body.querySelectorAll(".qd-ch__q"), q = qs[qs.length - 1];
                    body.scrollTop = q ? Math.max(0, body.scrollTop + q.getBoundingClientRect().top - body.getBoundingClientRect().top - 8) : body.scrollHeight;
                } else body.scrollTop = top;
                place();
            };
            const loadChat = () => {
                if (!canChat) return;
                const n = ++chatAsk;
                reg.chat(pt).then((m) => {
                    if (n !== chatAsk || !box.isConnected) return;
                    const was = chat ? chat.length : -1, first = was < 0;
                    chat = m || null; chatBad = !m;
                    if (tab === "chat" && chat && chat.length > was && was >= 0 && body.scrollHeight - body.scrollTop - body.clientHeight < 80) toEnd = true; // a new answer while at the end: follow it
                    if (!editing && !writing) draw(); else drawTabs();
                    if (first || toEnd) reveal(); // the card grew: on a phone the part moves up above it again
                }, () => { if (n === chatAsk && box.isConnected) { chatBad = true; if (tab === "chat") draw(); } });
            };
            const onChat = () => { if (box.isConnected) loadChat(); };
            // Opens the chat (a chip sends at once; quote: words the follow-up is about). The card closes, the part stays lit
            function ask(k, quote, about) {
                const p = about || pt, rect = askRect();
                close(true);
                if (!reg) return toast("Unlock the library to ask the AI");
                if (p === WHOLE) reg.open(quote || "");
                else reg.part(p, rect, k, quote || "");
            }
            // Where the card goes: beside the part (right, left, below, above, in that order), inside the screen
            let slid = false, edr = null;
            const DE = document.documentElement;
            function setDocked(sd) {
                if (docked === sd) return;
                docked = sd;
                DE.classList.toggle("qd-dock-r", sd === "r"); DE.classList.toggle("qd-dock-b", sd === "b");
                box.classList.toggle("qd-ps--dock", !!sd); box.classList.toggle("qd-ps--dock-r", sd === "r"); box.classList.toggle("qd-ps--dock-b", sd === "b");
                if (!sd) { DE.style.removeProperty("--qd-dw"); DE.style.removeProperty("--qd-dh"); }
                // the page and the full-screen view changed size: the pen layer and the view measure again, then the part comes into sight
                requestAnimationFrame(() => { if (box.isConnected) { window.dispatchEvent(new Event("resize")); requestAnimationFrame(reveal); } });
                // in landscape the page's margin slides over 0.2 s, so look again once it has settled
                setTimeout(() => { if (box.isConnected && docked === sd) { window.dispatchEvent(new Event("resize")); reveal(); } }, 320);
            }
            function place() {
                if (!box.isConnected) return;
                const de = document.documentElement, vv = window.visualViewport;
                const vw = de.clientWidth, vh = vv ? vv.height : window.innerHeight, vt = vv ? vv.offsetTop : 0;
                const narrow = vw < 600;
                // Docked: a panel at the side in landscape, along the bottom in portrait (a card made Bigger floats there); a phone keeps its sheet
                const sd = narrow ? "" : vw > vh ? (dock ? "r" : "") : dock || (pdock && !big) ? "b" : "";
                if (sd) big = false;
                box.classList.toggle("qd-pop--sheet", narrow);
                box.classList.toggle("qd-ps--big", big);
                setDocked(sd);
                const mx = box.querySelector(".qd-ps__max");
                if (mx) { mx.setAttribute("aria-pressed", String(big)); mx.setAttribute("aria-label", big ? "Usual card size" : "Make the card bigger"); mx.title = big ? "Usual size (F)" : "Bigger card (F)"; }
                const dk = box.querySelector(".qd-ps__dock");
                if (dk) { dk.setAttribute("aria-pressed", String(!!sd)); dk.setAttribute("aria-label", sd ? "Float the card again" : "Dock beside the diagram"); dk.title = sd ? "Float again (D)" : "Dock beside the diagram (D)"; }
                if (sd) {
                    // the page (or the full-screen diagram) moves over to make room, so the panel covers nothing
                    const w = Math.round(Math.max(300, Math.min(dockW || Math.min(460, Math.max(320, vw * 0.4)), vw - 320)));
                    const hh = Math.round(Math.max(200, Math.min(dockH || Math.min(560, Math.max(240, vh * 0.45)), vh - 200)));
                    if (!edr) { DE.style.setProperty("--qd-dw", w + "px"); DE.style.setProperty("--qd-dh", hh + "px"); }
                    box.style.left = box.style.top = box.style.width = box.style.height = box.style.maxHeight = "";
                    box.style.bottom = sd === "b" ? Math.max(0, window.innerHeight - vh - vt) + "px" : ""; // above the keyboard
                    tip.hidden = true; box.setAttribute("data-side", "");
                    return;
                }
                if (narrow) {
                    // the phone's sheet: Bigger fills the screen, a dragged height stays, else its usual height
                    box.style.width = ""; box.style.left = ""; box.style.top = "";
                    if (!sdr) box.style.height = big ? Math.round(vh - 8) + "px" : sheetH ? Math.round(Math.max(180, Math.min(vh - 8, sheetH))) + "px" : "";
                    box.style.maxHeight = box.style.height ? "none" : "";
                    box.style.bottom = Math.max(0, window.innerHeight - vh - vt) + "px"; tip.hidden = true; return; // above the keyboard
                }
                box.style.bottom = "";
                // the bottom tab bar (phones and touch tablets), or its handle when hidden, stays clear of the card;
                // in full screen the diagram covers the bar, and Bigger fills the screen over it
                let tabs = 0;
                const tb = !big && !(viewer && viewer.fig === fig) && document.querySelector(".app-tabs");
                if (tb && getComputedStyle(tb).display !== "none") tabs = Math.max(0, Math.round(vt + vh - tb.getBoundingClientRect().top));
                const L = 8, T = 8 + vt, R = vw - 8, B = vt + vh - 8 - Math.min(tabs, 120);
                if (big) { box.style.width = Math.round(Math.min(1100, R - L)) + "px"; box.style.height = Math.round(B - T) + "px"; }
                else if (size) { box.style.width = Math.round(Math.max(300, Math.min(size.w, R - L))) + "px"; box.style.height = Math.round(Math.max(220, Math.min(size.h, B - T))) + "px"; }
                else { box.style.width = ""; box.style.height = ""; }
                box.style.maxHeight = box.style.height ? "none" : "";
                const w = box.offsetWidth, hh = Math.min(box.offsetHeight, B - T);
                const clampX = (x) => Math.max(L, Math.min(R - w, x)), clampY = (y) => Math.max(T, Math.min(B - hh, y));
                let x, y;
                side = "";
                if (big) { x = clampX((vw - w) / 2); y = T; }
                else if (moved) { x = clampX(moved.x); y = clampY(moved.y); }
                else {
                    const r = anchorRect() || { left: vw / 2, right: vw / 2, top: vh / 3, bottom: vh / 3, width: 0, height: 0 };
                    const g = 14, cy = r.top + r.height / 2, cx = r.left + r.width / 2;
                    if (r.right + g + w <= R && r.width < vw * 0.6) { side = "right"; x = r.right + g; y = clampY(cy - Math.min(hh / 2, 60)); }
                    else if (r.left - g - w >= L && r.width < vw * 0.6) { side = "left"; x = r.left - g - w; y = clampY(cy - Math.min(hh / 2, 60)); }
                    else if (r.bottom + g + hh <= B) { side = "below"; y = clampY(r.bottom + g); x = clampX(cx - w / 2); }
                    else if (r.top - g - hh >= T) { side = "above"; y = clampY(r.top - g - hh); x = clampX(cx - w / 2); }
                    else {
                        // nowhere free beside it (a short landscape screen): the card goes to the side away from the part,
                        // and in full screen the diagram moves once so the part sits in the free space next to the card
                        const away = cx < vw / 2;
                        x = away ? R - w : L; y = clampY(B - hh);
                        if (viewer && viewer.fig === fig && !slid) {
                            slid = true;
                            const a = viewer.area.getBoundingClientRect(), fl = away ? a.left : x + w, fr = away ? x : a.right;
                            if (fr - fl > 60) viewer.pan((fl + fr) / 2 - cx, (a.top + a.bottom) / 2 - cy);
                        }
                    }
                    // the tip points at the part
                    if (side === "right" || side === "left") { tip.style.top = Math.max(14, Math.min(hh - 26, cy - y - 6)) + "px"; tip.style.left = ""; }
                    else if (side) { tip.style.left = Math.max(14, Math.min(w - 26, cx - x - 6)) + "px"; tip.style.top = ""; }
                }
                tip.hidden = !side;
                box.setAttribute("data-side", side);
                box.style.left = Math.round(x) + "px";
                box.style.top = Math.round(y) + "px";
            }
            // On a phone the sheet covers the bottom: the part moves up into the space above it (when it opens and after the screen turns); beside a part in full screen, a part out of sight comes back
            const reveal = () => {
                const r = anchorRect();
                if (!r) return;
                const inView = viewer && viewer.fig === fig, a = inView ? viewer.area.getBoundingClientRect() : null;
                if (!box.classList.contains("qd-pop--sheet") && !box.classList.contains("qd-ps--dock-b")) {
                    // beside the part: in full screen, a part that went out of sight (the screen turned) comes back to the middle
                    if (a && (r.right < a.left + 8 || r.left > a.right - 8 || r.bottom < a.top + 8 || r.top > a.bottom - 8)) viewer.pan((a.left + a.right) / 2 - (r.left + r.right) / 2, (a.top + a.bottom) / 2 - (r.top + r.bottom) / 2);
                    // docked at the right: the page got narrower and taller, so the part comes back into sight below the site header
                    else if (!a && docked === "r") {
                        const top = 112, bot = window.innerHeight - 16;
                        if (r.top < top || r.bottom > bot) window.scrollBy({ top: r.top - (top + Math.max(0, (bot - top - r.height) / 3)), behavior: "instant" });
                    }
                    return;
                }
                const free = box.getBoundingClientRect().top - 16, top = (a ? a.top : 0) + 12;
                // in full screen a part pushed off the side (after the screen turns) comes back to the middle too
                const dx = a && (r.left < a.left + 8 || r.right > a.right - 8) ? (a.left + a.right) / 2 - (r.left + r.right) / 2 : 0;
                if (r.bottom <= free && r.top >= top && !dx) return;
                const want = top + Math.max(0, (free - top - r.height) / 3), d = r.bottom <= free && r.top >= top ? 0 : r.top - want;
                if (inView) viewer.pan(dx, -d); else window.scrollBy({ top: d, behavior: "instant" });
            };
            // Drag the card by its top bar to move it off something you want to see
            let drag = null;
            head.addEventListener("pointerdown", (e) => {
                if (e.target.closest("button") || big || docked || box.classList.contains("qd-pop--sheet") || (e.pointerType === "mouse" && e.button !== 0)) return;
                const r = box.getBoundingClientRect();
                drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
                try { head.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
                e.preventDefault();
            });
            head.addEventListener("pointermove", (e) => { if (!drag || e.pointerId !== drag.id) return; moved = { x: e.clientX - drag.dx, y: e.clientY - drag.dy }; place(); });
            const dragEnd = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
            head.addEventListener("pointerup", dragEnd);
            head.addEventListener("pointercancel", dragEnd);
            function setDock(on) {
                const vv = window.visualViewport, vw = document.documentElement.clientWidth, vh = vv ? vv.height : window.innerHeight;
                const upright = vw >= 600 && vh >= vw;
                dock = !!on;
                if (upright) pdock = !!on;
                if (on) big = false;
                saveSize(); place(); reveal();
                toast(on ? (upright ? "Docked under the diagram. Drag its edge to resize" : "Docked beside the diagram. Drag its edge to resize") : "Floating card");
            }
            // The docked panel's inner edge: drag to make it wider or taller, arrow keys too, a double tap for the usual size
            let edTap = 0;
            edge.addEventListener("pointerdown", (e) => {
                if (!docked || (e.pointerType === "mouse" && e.button !== 0)) return;
                const r = box.getBoundingClientRect();
                edr = { id: e.pointerId, x: e.clientX, y: e.clientY, w: r.width, h: r.height, moved: false };
                try { edge.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
                e.preventDefault();
            });
            const edLimit = () => {
                const vw = DE.clientWidth, vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
                return { w: [300, Math.max(300, vw - 320)], h: [200, Math.max(200, vh - 200)] };
            };
            edge.addEventListener("pointermove", (e) => {
                if (!edr || e.pointerId !== edr.id) return;
                if (Math.abs(e.clientX - edr.x) > 3 || Math.abs(e.clientY - edr.y) > 3) edr.moved = true;
                const lim = edLimit();
                if (docked === "r") { dockW = Math.max(lim.w[0], Math.min(lim.w[1], edr.w - (e.clientX - edr.x))); DE.style.setProperty("--qd-dw", Math.round(dockW) + "px"); }
                else { dockH = Math.max(lim.h[0], Math.min(lim.h[1], edr.h - (e.clientY - edr.y))); DE.style.setProperty("--qd-dh", Math.round(dockH) + "px"); }
                e.preventDefault();
            });
            const edEnd = (e) => {
                if (!edr || e.pointerId !== edr.id) return;
                const wasMoved = edr.moved;
                edr = null;
                if (!wasMoved) {
                    const now = Date.now();
                    if (now - edTap < 400) { dockW = 0; dockH = 0; edTap = 0; toast("Usual panel size"); }
                    else { edTap = now; return; }
                }
                saveSize(); place();
                window.dispatchEvent(new Event("resize"));
                requestAnimationFrame(reveal);
            };
            edge.addEventListener("pointerup", edEnd);
            edge.addEventListener("pointercancel", edEnd);
            edge.addEventListener("keydown", (e) => {
                if (!docked) return;
                const lim = edLimit(), r = box.getBoundingClientRect();
                const d = docked === "r" ? { ArrowLeft: 40, ArrowRight: -40 }[e.key] : { ArrowUp: 40, ArrowDown: -40 }[e.key];
                if (!d) return;
                e.preventDefault();
                if (docked === "r") dockW = Math.max(lim.w[0], Math.min(lim.w[1], r.width + d));
                else dockH = Math.max(lim.h[0], Math.min(lim.h[1], r.height + d));
                saveSize(); place(); window.dispatchEvent(new Event("resize"));
            });
            function setBig(on) {
                big = !!on;
                if (!big && box.classList.contains("qd-pop--sheet")) sheetH = 0;
                saveSize(); place(); reveal();
            }
            // Resize from the corner; the card's top left stays where it is
            let rsz = null, rsTap = 0;
            rs.addEventListener("pointerdown", (e) => {
                if (e.pointerType === "mouse" && e.button !== 0) return;
                const r = box.getBoundingClientRect();
                if (big) { big = false; moved = { x: r.left, y: r.top }; }
                else moved = { x: r.left, y: r.top };
                rsz = { id: e.pointerId, x: e.clientX, y: e.clientY, w: r.width, h: r.height };
                try { rs.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
                e.preventDefault();
            });
            rs.addEventListener("pointermove", (e) => {
                if (!rsz || e.pointerId !== rsz.id) return;
                size = { w: rsz.w + e.clientX - rsz.x, h: rsz.h + e.clientY - rsz.y };
                place();
            });
            const rsEnd = (e) => {
                if (!rsz || e.pointerId !== rsz.id) return;
                const still = Math.abs(e.clientX - rsz.x) < 4 && Math.abs(e.clientY - rsz.y) < 4;
                rsz = null;
                // keep the size the card really has (the screen's edges and the smallest size limit it)
                if (size && !big) size = { w: box.offsetWidth, h: box.offsetHeight };
                if (still) {
                    const now = Date.now();
                    if (now - rsTap < 400) { size = null; big = false; rsTap = 0; place(); toast("Usual card size"); }
                    else rsTap = now;
                }
                saveSize();
            };
            rs.addEventListener("pointerup", rsEnd);
            rs.addEventListener("pointercancel", rsEnd);
            rs.addEventListener("keydown", (e) => {
                const k = { ArrowRight: [40, 0], ArrowLeft: [-40, 0], ArrowDown: [0, 40], ArrowUp: [0, -40] }[e.key];
                if (!k) return;
                e.preventDefault();
                const r = box.getBoundingClientRect();
                big = false; moved = { x: r.left, y: r.top };
                size = { w: r.width + k[0], h: r.height + k[1] };
                place(); size = { w: box.offsetWidth, h: box.offsetHeight }; saveSize();
            });
            // On a phone, drag the sheet's top bar up for more room or down for less (well down closes it)
            const sheetDown = (e) => {
                if (!box.classList.contains("qd-pop--sheet") || (e.target.closest && e.target.closest("button"))) return;
                sdr = { id: e.pointerId, y: e.clientY, h: box.getBoundingClientRect().height, el: e.currentTarget };
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
            };
            const sheetMove = (e) => {
                if (!sdr || e.pointerId !== sdr.id) return;
                const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
                big = false;
                sheetH = Math.max(120, Math.min(vh - 8, sdr.h - (e.clientY - sdr.y)));
                box.style.height = Math.round(sheetH) + "px"; box.style.maxHeight = "none";
                e.preventDefault();
            };
            const sheetUp = (e) => {
                if (!sdr || e.pointerId !== sdr.id) return;
                const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight, moved2 = Math.abs(e.clientY - sdr.y) > 6;
                sdr = null;
                if (!moved2) return;
                if (sheetH < 180) { sheetH = 0; saveSize(); close(); return; }
                if (sheetH > vh * 0.9) { big = true; sheetH = 0; }
                saveSize(); place(); reveal();
            };
            box.querySelectorAll(".qd-ps__grip, .qd-ps__head").forEach((el) => {
                el.addEventListener("pointerdown", sheetDown);
                el.addEventListener("pointermove", sheetMove);
                el.addEventListener("pointerup", sheetUp);
                el.addEventListener("pointercancel", sheetUp);
            });
            const off = ink.onChange(() => { if (!editing) draw(); });
            window.addEventListener("qd-chat", onChat);
            const onKey = (e) => {
                if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(".ai-card:not([hidden])")) { e.preventDefault(); close(); return; }
                const t = e.target;
                const plain = !e.ctrlKey && !e.metaKey && !e.altKey && box.contains(t) && !(t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable));
                if (plain && (e.key === "f" || e.key === "F") && !docked) { e.preventDefault(); setBig(!big); }
                else if (plain && (e.key === "d" || e.key === "D") && !box.classList.contains("qd-pop--sheet")) { e.preventDefault(); setDock(!docked); }
            };
            // A tap on the page outside the card and the diagram closes it, unless something is being written in it
            const onDown = (e) => {
                const t = e.target;
                if (!t || !t.closest || box.contains(t) || docked || writing || editing || t.closest(".qd-fig, .qd-view, .ai-card, .hl-tool, .hl-pop, .pal, .toast")) return;
                close();
            };
            let raf = 0;
            const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(); }); };
            document.addEventListener("keydown", onKey);
            document.addEventListener("pointerdown", onDown, true);
            window.addEventListener("scroll", later, true);
            window.addEventListener("resize", later);
            if (window.visualViewport) { window.visualViewport.addEventListener("resize", later); window.visualViewport.addEventListener("scroll", later); }
            function close(keep) {
                if (!sheet || sheet.box !== box) return;
                sheet = null;
                if (fig.__qdFlow) requestAnimationFrame(() => fig.__qdFlow.check());
                off();
                window.removeEventListener("qd-chat", onChat);
                chatAsk++;
                document.removeEventListener("keydown", onKey);
                document.removeEventListener("pointerdown", onDown, true);
                window.removeEventListener("scroll", later, true);
                window.removeEventListener("resize", later);
                if (window.visualViewport) { window.visualViewport.removeEventListener("resize", later); window.visualViewport.removeEventListener("scroll", later); }
                box.remove();
                if (docked) {
                    // the page gets its full width back, unless the next part's card docks again straight away
                    DE.classList.remove("qd-dock-r", "qd-dock-b"); DE.style.removeProperty("--qd-dw"); DE.style.removeProperty("--qd-dh");
                    requestAnimationFrame(() => { if (!DE.classList.contains("qd-dock-r") && !DE.classList.contains("qd-dock-b")) window.dispatchEvent(new Event("resize")); });
                }
                if (!keep) mark(false);
            }
            document.body.appendChild(box);
            sheet = { box, close, place: () => { mark(true); place(); }, reveal, fig, pt };
            toEnd = tab === "chat";
            draw();
            loadChat();
            reveal();
            place();
            head.querySelector(".qd-ps__x").focus({ preventScroll: true });
        }

        // The Ask AI button on a diagram's caption, Pick a part, and the comments. Its description comes with the page
        // (data-qd-desc); a page locked before that existed falls back to the diagram's title and its boxes, from the svg's label
        const chatFigs = new Set();
        window.addEventListener("qd-chat", () => { chatFigs.forEach((f) => { if (!f.isConnected) chatFigs.delete(f); else f.__chatSync(); }); });
        function diagramAsk(fig, hl, ctx) {
            const cap = fig.querySelector(".qd-cap"), svg = fig.querySelector(".qd-scroll svg");
            if (!cap || !svg || cap.querySelector(".qd-ask")) return;
            const title = ((cap.querySelector("span") || {}).textContent || "Diagram").trim();
            const desc = fig.getAttribute("data-qd-desc") || ("Diagram: " + title + "\n" + (svg.getAttribute("aria-label") || ""));
            const ink = fig.__ink;
            const reg = hl && hl.diagram ? hl.diagram(fig, { title, desc, add: (t, c, pt) => {
                if (!ink || !ink.addNote) return false;
                const id = ink.addNote(t, AI_INK[c] || "fg", pt && pt !== WHOLE ? pt : "");
                if (!id) return false;
                if (fig.__inkMove) fig.__inkMove();
                fig.scrollIntoView({ block: "nearest", behavior: "smooth" });
                return true;
            }, comment: (p, t, c, by) => {
                if (!ink || !ink.addComment) return false;
                return !!ink.addComment(p, t, AI_INK[c] || "fg", by);
            } }) : null;
            fig.__qdReg = reg;
            // How many answers each part's chat holds, read again whenever this page's chats change
            fig.__chatSync = () => { if (!reg || !reg.chatCounts || !ink || !ink.setChats || !fig.isConnected) return; reg.chatCounts().then((o) => { if (fig.isConnected) ink.setChats(o); }, () => {}); };
            chatFigs.add(fig);
            fig.__chatSync();
            fig.__askAll = () => { if (reg) reg.open(); else toast("Unlock the library to ask the AI"); };
            const btn = h("button", { type: "button", class: "qd-full qd-ask", title: "Ask AI about this diagram. It reads the boxes, arrows and labels, and knows the question this answer is for" }, "Ask AI");
            btn.addEventListener("click", fig.__askAll);
            const pick = h("button", { type: "button", class: "qd-full qd-pick", "aria-pressed": "false", title: "Tap a box, arrow or note to ask about just that part or keep comments on it" }, "Pick a part");
            const allBtn = h("button", { type: "button", class: "qd-full qd-cms", hidden: true, title: "Every comment on this diagram" });
            const before = cap.querySelector(".qd-draw") || cap.querySelector("[data-qd-full]");
            cap.insertBefore(btn, before);
            cap.insertBefore(pick, before);
            cap.insertBefore(allBtn, before);
            allBtn.addEventListener("click", () => partSheet(fig, "", reg));
            // Fewer buttons: Ask AI and Full screen stay, Pick a part, Draw and the comments count fold behind ⋯
            // (the one in use, Done picking or Done, always shows)
            const more = h("button", { type: "button", class: "qd-full qd-more", "aria-expanded": "false", "aria-label": "More: pick a part, draw, comments", title: "Pick a part, draw on it, see comments" }, "\u22ef");
            cap.insertBefore(more, cap.querySelector("[data-qd-full]"));
            cap.classList.add("has-more");
            // Labels quiz: the words on the boxes and arrows hide; say each one, then tap it to check. Group names stay as hints
            const quiz = h("button", { type: "button", class: "qd-full qd-quiz", "aria-pressed": "false", title: "Hide the labels, name each box and arrow, then tap it to check" }, "Hide labels");
            cap.insertBefore(quiz, more);
            // Save picture: the diagram with what is drawn on it and its notes, as a PNG
            const png = h("button", { type: "button", class: "qd-full qd-png", title: "Save this diagram, with your drawing and notes, as a picture" }, "Save picture");
            cap.insertBefore(png, more);
            png.addEventListener("click", () => { png.disabled = true; diagramSave(svg, fig.__pngName).then(() => { png.disabled = false; }); });
            // Walk through: step along the arrows in the order the answer drew them (a request's path), one at a time. The
            // arrow, its label and its two boxes light up, the earlier steps stay half lit, the rest fades. A bar under the
            // diagram reads each step out; arrows or Previous and Next move, Esc or x ends it. No new data: the order and
            // the names come from the parts' own descriptions (data-qp), so answers built before this work too.
            const walkBtn = h("button", { type: "button", class: "qd-full qd-walkb", "aria-pressed": "false", title: "Step along the arrows one at a time, in the order of the request" }, "Walk through");
            cap.insertBefore(walkBtn, more);
            const curSvg = () => fig.querySelector(".qd-scroll svg") || svg;
            const walkSteps = () => {
                const sv = curSvg(), names = [];
                sv.querySelectorAll("g.qd-n[data-qp]").forEach((g) => {
                    let t = (g.getAttribute("data-qp") || "").replace(/^Box: /, "");
                    const c = [t];
                    const gi = t.lastIndexOf(" [in "); if (gi > 0) { t = t.slice(0, gi); c.push(t); }
                    if (/\)$/.test(t)) { const pi = t.lastIndexOf(" ("); if (pi > 0) c.push(t.slice(0, pi)); }
                    c.forEach((n) => names.push({ n, g }));
                });
                names.sort((a, b) => b.n.length - a.n.length);
                const find = (str, ends) => { for (const x of names) if (str.startsWith(x.n) && (!ends || ends.some((e) => str.slice(x.n.length).startsWith(e)))) return x; return null; };
                const out = [];
                sv.querySelectorAll("g.qd-e[data-qp]").forEach((e) => {
                    const q = (e.getAttribute("data-qp") || "").replace(/^Arrow: /, "");
                    const both = q.includes(" <-> ") && (q.indexOf(" <-> ") < (q.indexOf(" -> ") < 0 ? 1e9 : q.indexOf(" -> ")) || q.indexOf(" -> ") < 0);
                    const sep = both ? " <-> " : " -> ", i = q.indexOf(sep);
                    if (i < 0) return;
                    const a = find(q.slice(0, i), [""]), rest = q.slice(i + sep.length), b = find(rest, [":", " (", ""]);
                    const aName = a ? a.n : q.slice(0, i), bName = b ? b.n : rest.split(":")[0];
                    const after = rest.slice(bName.length);
                    const label = after.startsWith(": ") ? after.slice(2).replace(/ \(dashed\)$/, "") : "";
                    const lab = [...sv.querySelectorAll("g.qd-lab[data-qp]")].find((l) => l.getAttribute("data-qp") === e.getAttribute("data-qp"));
                    out.push({ e, lab, a: a && a.g, b: b && b.g, text: aName + (both ? " \u2194 " : " \u2192 ") + bName, label, dash: /\(dashed\)$/.test(q) });
                });
                return out;
            };
            let walk = null;
            const walkClear = () => { const sv = curSvg(); sv.classList.remove("qd-walking"); sv.querySelectorAll(".qd-wcur, .qd-wdone").forEach((x) => x.classList.remove("qd-wcur", "qd-wdone")); };
            const walkShow = () => {
                if (!walk) return;
                const steps = walk.steps = walkSteps(); // read again: the layout may have turned top to bottom meanwhile
                if (!steps.length) { walkStop(); return; }
                walk.i = Math.max(0, Math.min(steps.length - 1, walk.i));
                walkClear();
                const sv = curSvg(), st = steps[walk.i];
                sv.classList.add("qd-walking");
                steps.forEach((x, j) => { if (j < walk.i) { x.e.classList.add("qd-wdone"); if (x.lab) x.lab.classList.add("qd-wdone"); if (x.a) x.a.classList.add("qd-wdone"); if (x.b) x.b.classList.add("qd-wdone"); } });
                [st.e, st.lab, st.a, st.b].forEach((x) => { if (x) { x.classList.remove("qd-wdone"); x.classList.add("qd-wcur"); } });
                walk.num.textContent = "Step " + (walk.i + 1) + " of " + steps.length;
                walk.what.textContent = st.text;
                walk.lab.textContent = st.label ? st.label + (st.dash ? " (dashed: optional or later)" : "") : st.dash ? "Dashed: optional or later" : "";
                walk.lab.hidden = !walk.lab.textContent;
                walk.prev.disabled = walk.i === 0;
                walk.next.textContent = walk.i === steps.length - 1 ? "From the start" : "Next";
                // keep the step in sight inside the diagram's own scroll, never the page's
                const sc = fig.querySelector(".qd-scroll");
                if (sc && sc.scrollWidth > sc.clientWidth + 2) {
                    const r = st.e.getBoundingClientRect(), sr = sc.getBoundingClientRect();
                    const want = sc.scrollLeft + (r.left + r.width / 2) - (sr.left + sr.width / 2);
                    sc.scrollTo({ left: Math.max(0, want), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
                }
            };
            const walkKey = (e) => {
                if (!walk) return;
                if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); walkGo(1); }
                else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); walkGo(-1); }
                else if (e.key === "Home") { e.preventDefault(); walk.i = 0; walkShow(); }
                else if (e.key === "End") { e.preventDefault(); walk.i = walk.steps.length - 1; walkShow(); }
                else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); walkStop(true); }
            };
            const walkGo = (d) => { if (!walk) return; const n = walk.steps.length; walk.i = d > 0 && walk.i >= n - 1 ? 0 : walk.i + d; walkShow(); };
            function walkStop(focusBtn) {
                if (!walk) return;
                walk.bar.remove(); walk = null;
                walkClear();
                fig.classList.remove("is-walk");
                walkBtn.setAttribute("aria-pressed", "false");
                walkBtn.textContent = "Walk through";
                if (focusBtn) walkBtn.focus({ preventScroll: true });
            }
            fig.__walkStop = walkStop;
            function walkStart() {
                if (walkSteps().length < 1) { toast("This diagram has no arrows to walk along"); return; }
                if (fig.classList.contains("is-quiz")) setQuiz(false);
                if (fig.classList.contains("is-picking")) pick.click();
                if (fig.classList.contains("is-drawing") && fig.__inkSet) fig.__inkSet(false);
                noteUnfocus(curSvg());
                const bar = h("div", { class: "qd-walk", role: "group", "aria-label": "Walk through the diagram" });
                const prev = h("button", { type: "button", class: "qd-walk__b", "aria-label": "Previous step" }, "\u2190 Back");
                const next = h("button", { type: "button", class: "qd-walk__b qd-walk__b--next" }, "Next");
                const x = h("button", { type: "button", class: "qd-walk__x", "aria-label": "End the walk through", title: "End (Esc)" }, "\u00d7");
                const num = h("span", { class: "qd-walk__n" }), what = h("span", { class: "qd-walk__what" }), lab = h("span", { class: "qd-walk__lab" });
                const say = h("div", { class: "qd-walk__say", "aria-live": "polite" }, num, what, lab);
                bar.append(prev, say, next, x);
                prev.addEventListener("click", () => walkGo(-1));
                next.addEventListener("click", () => walkGo(1));
                x.addEventListener("click", () => walkStop(true));
                bar.addEventListener("keydown", walkKey);
                const scroll = fig.querySelector(".qd-scroll");
                scroll.after(bar);
                walk = { bar, prev, next, num, what, lab, i: 0, steps: [] };
                fig.classList.add("is-walk");
                walkBtn.setAttribute("aria-pressed", "true");
                walkBtn.textContent = "End walk";
                walkShow();
                next.focus({ preventScroll: true });
            }
            walkBtn.addEventListener("click", () => { if (walk) walkStop(); else walkStart(); });
            // a tap on a lit arrow, its label or a box jumps to that step
            svg.addEventListener("click", (e) => {
                if (!walk || fig.classList.contains("is-picking") || fig.classList.contains("is-drawing")) return;
                const g = e.target.closest && e.target.closest("g.qd-e, g.qd-lab");
                if (!g) return;
                const j = walk.steps.findIndex((x) => x.e === g || x.lab === g);
                if (j >= 0) { e.preventDefault(); e.stopPropagation(); walk.i = j; walkShow(); }
            }, true);
            // the layout turning top to bottom (or back) draws new arrows: light the same step on them
            fig.addEventListener("qd-flow", () => { if (walk) requestAnimationFrame(walkShow); });
            const quizN = () => { const all = svg.querySelectorAll("g.qd-n, g.qd-lab").length, seen = svg.querySelectorAll("g.qd-n.qd-shown, g.qd-lab.qd-shown").length; quiz.textContent = fig.classList.contains("is-quiz") ? "Show labels · " + seen + " of " + all : "Hide labels"; };
            const setQuiz = (on) => {
                if (on && fig.classList.contains("is-drawing") && fig.__inkSet) fig.__inkSet(false);
                if (on && fig.classList.contains("is-picking")) pick.click();
                if (on && fig.__walkStop) fig.__walkStop();
                fig.classList.toggle("is-quiz", on);
                quiz.setAttribute("aria-pressed", String(on));
                svg.querySelectorAll(".qd-shown").forEach((g) => g.classList.remove("qd-shown"));
                svg.querySelectorAll("g.qd-n, g.qd-lab").forEach((g) => { if (on) { g.setAttribute("tabindex", "0"); g.setAttribute("role", "button"); g.setAttribute("aria-label", "Hidden label: tap to show"); } else { g.removeAttribute("tabindex"); g.removeAttribute("role"); g.removeAttribute("aria-label"); } });
                if (on) toast("Name each box and arrow, then tap it to check");
                quizN();
            };
            quiz.addEventListener("click", () => setQuiz(!fig.classList.contains("is-quiz")));
            const reveal = (e) => {
                if (!fig.classList.contains("is-quiz")) return;
                const g = e.target.closest && e.target.closest("g.qd-n, g.qd-lab");
                if (!g || !svg.contains(g)) return;
                e.preventDefault(); e.stopImmediatePropagation();
                g.classList.toggle("qd-shown");
                g.setAttribute("aria-label", g.classList.contains("qd-shown") ? (g.textContent || "").replace(/\s+/g, " ").trim() : "Hidden label: tap to show");
                quizN();
            };
            svg.addEventListener("click", reveal, true);
            svg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") reveal(e); }, true);
            more.addEventListener("click", () => { const on = !cap.classList.contains("is-more"); cap.classList.toggle("is-more", on); more.setAttribute("aria-expanded", String(on)); if (on) pick.focus({ preventScroll: true }); });
            const fillAll = () => { const n = ink ? ink.comments().length : 0; allBtn.hidden = !n; allBtn.textContent = "💬 " + n; allBtn.setAttribute("aria-label", n + (n === 1 ? " comment" : " comments") + " on this diagram"); };
            if (ink) { ink.onChange(fillAll); fillAll(); }
            // Picking: parts light up under a mouse or pen, a tap opens the part's sheet. Draw and picking take turns
            const setPick = (on) => {
                if (on) { noteUnfocus(svg); if (fig.__walkStop) fig.__walkStop(); }
                fig.classList.toggle("is-picking", on);
                pick.setAttribute("aria-pressed", String(on));
                pick.textContent = on ? "Done picking" : "Pick a part";
                svg.querySelectorAll(PART_SEL).forEach((el) => { if (on && partLine(el)) { el.setAttribute("tabindex", "0"); el.setAttribute("role", "button"); el.setAttribute("aria-label", partLine(el)); } else if (!on) { el.removeAttribute("tabindex"); el.removeAttribute("role"); el.removeAttribute("aria-label"); } });
                if (on) { if (fig.classList.contains("is-drawing") && fig.__inkSet) fig.__inkSet(false); toast("Tap a box, an arrow or a note to ask about it or comment on it"); }
            };
            pick.addEventListener("click", () => setPick(!fig.classList.contains("is-picking")));
            const drawBtn = cap.querySelector(".qd-draw");
            if (drawBtn) drawBtn.addEventListener("click", () => { if (fig.classList.contains("is-drawing")) { setPick(false); if (fig.__walkStop) fig.__walkStop(); } });
            const openPart = (el) => { const pt = partLine(el); if (pt) partSheet(fig, pt, reg); };
            fig.__openPart = (pt) => partSheet(fig, pt, reg);
            fig.__partAt = partAt;
            // A tap (finger or S Pen) opens a part on its pointerup as well as on click, because Chrome makes no
            // click from a tap that comes right after a drag elsewhere (closing the phone sheet by dragging it down).
            // Returns true when it handled the tap.
            const tapPart = (e) => {
                const mk = e.target.closest && e.target.closest(".qd-cmk");
                if (mk) { partSheet(fig, mk.getAttribute("data-pt"), reg); return true; }
                if (fig.classList.contains("is-drawing")) return false;
                if (!fig.classList.contains("is-picking")) {
                    // a note card, or letting go of one: the click does it (inkFigure)
                    if (svg.__nf || (!noteOwnTap(svg, e) && noteAt(svg, e))) return false;
                    // a part with comments or a chat: its card, in place of full screen
                    const pt = cardAt(fig, svg, e);
                    if (pt) { partSheet(fig, pt, reg); return true; }
                    return false;
                }
                const el = partAt(svg, e);
                if (el) openPart(el); else toast("Tap a box, an arrow, its label or a note");
                return true;
            };
            let tapDn = null, tapDone = 0;
            svg.addEventListener("pointerdown", (e) => {
                tapDn = e.pointerType === "mouse" || !e.isPrimary || e.button > 0 ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now() };
            }, true);
            svg.addEventListener("pointercancel", () => { tapDn = null; }, true);
            svg.addEventListener("pointerup", (e) => {
                const d = tapDn; tapDn = null;
                if (!d || d.id !== e.pointerId || Date.now() - d.t > 600 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
                if (tapPart(e)) tapDone = Date.now();
            }, true);
            svg.addEventListener("click", (e) => {
                // the click that follows a tap already handled on pointerup
                if (Date.now() - tapDone < 800) { tapDone = 0; e.stopImmediatePropagation(); return; }
                if (tapPart(e)) e.stopImmediatePropagation();
                else if (fig.classList.contains("is-picking") && !fig.classList.contains("is-drawing")) e.stopImmediatePropagation();
            }, true);
            svg.addEventListener("keydown", (e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                const mk = e.target.closest && e.target.closest(".qd-cmk");
                const el = !mk && fig.classList.contains("is-picking") && e.target.closest && e.target.closest(PART_SEL);
                if (!mk && !el) return;
                e.preventDefault(); e.stopImmediatePropagation();
                if (mk) partSheet(fig, mk.getAttribute("data-pt"), reg); else openPart(el);
            }, true);
        }

        // Full screen diagram: pinch or wheel to zoom, drag to move, double tap to zoom in or back to fit.
        // The Back button closes it too.
        let viewer = null;
        // ── Save a diagram as a picture (PNG): the diagram as it shows now, with everything drawn on it and its notes, on
        // the page's own background, twice the size for a sharp picture (capped so phones keep up). Styles are copied
        // from the page into the copy, because a picture can't read the page's CSS. Buttons and markers stay out
        const PNG_PROPS = ["fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "opacity", "color", "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "word-spacing", "text-anchor", "dominant-baseline", "text-decoration", "paint-order", "visibility", "display", "mix-blend-mode"];
        const PNG_DROP = ".qd-ink-ring, .is-live, .qd-ink-selbox, .qd-cmks, .qd-ink-flink, .qd-ink-lasso, .qd-ink-more, title";
        function diagramPng(svg, name) {
            if (!svg) return Promise.resolve(false);
            const vb = (svg.getAttribute("viewBox") || "0 0 100 100").split(/[\s,]+/).map(Number);
            const w = vb[2] || 100, hgt = vb[3] || 100;
            const scale = Math.max(0.5, Math.min(2, 4096 / Math.max(w, hgt), Math.sqrt(14e6 / (w * hgt))));
            // a note that is lit up dims the rest of the diagram: the picture shows it all, so the light goes off while the
            // styles are copied and comes back after
            const lit = !!svg.__nf;
            if (lit) noteFocusClear(svg);
            const copy = svg.cloneNode(true);
            const from = [svg, ...svg.querySelectorAll("*")], to = [copy, ...copy.querySelectorAll("*")];
            from.forEach((el, i) => {
                const c = to[i];
                if (!c || !(el instanceof Element)) return;
                let cs;
                try { cs = getComputedStyle(el); } catch (e) { return; }
                const st = PNG_PROPS.map((k) => { const v = cs.getPropertyValue(k); return v ? k + ":" + v : ""; }).filter(Boolean).join(";");
                c.setAttribute("style", st);
                c.removeAttribute("class");
                c.removeAttribute("tabindex");
            });
            if (lit) noteFocusDraw(svg);
            copy.querySelectorAll(PNG_DROP).forEach((n) => n.remove());
            // the classes were taken off after their styles were copied: drop what the page hid with CSS
            copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
            copy.setAttribute("width", Math.round(w * scale));
            copy.setAttribute("height", Math.round(hgt * scale));
            copy.style.display = "block";
            copy.style.background = "none";
            const bg = getComputedStyle(document.body).backgroundColor || "#fff";
            const txt = new XMLSerializer().serializeToString(copy);
            const url = URL.createObjectURL(new Blob([txt], { type: "image/svg+xml;charset=utf-8" }));
            return new Promise((res) => {
                const img = new Image();
                img.onload = () => {
                    try {
                        const cv = document.createElement("canvas");
                        cv.width = Math.round(w * scale); cv.height = Math.round(hgt * scale);
                        const g = cv.getContext("2d");
                        g.fillStyle = bg;
                        g.fillRect(0, 0, cv.width, cv.height);
                        g.drawImage(img, 0, 0, cv.width, cv.height);
                        URL.revokeObjectURL(url);
                        cv.toBlob((b) => { cv.width = cv.height = 0; res(b ? savePng(b, name) : false); }, "image/png");
                    } catch (e) { URL.revokeObjectURL(url); res(false); }
                };
                img.onerror = () => { URL.revokeObjectURL(url); res(false); };
                img.src = url;
            });
        }
        // On a phone the share sheet can put it in the gallery; elsewhere (or if sharing fails) it downloads
        function savePng(blob, name) {
            const file = (name || "diagram").replace(/[^\w.-]+/g, "-").slice(0, 60) + ".png";
            const down = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return "saved"; };
            try {
                const f = new File([blob], file, { type: "image/png" });
                if (matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: file }).then(() => "shared", (e) => (e && e.name === "AbortError" ? "cancel" : down()));
            } catch (e) { /* no share sheet */ }
            return down();
        }
        function diagramSave(svg, name) {
            toast("Making the picture…");
            return Promise.resolve(diagramPng(svg, name)).then((r) => {
                if (r === "saved") toast("Picture saved as " + (name || "diagram") + ".png");
                else if (r === "shared") toast("Picture shared");
                else if (!r) toast("Couldn't make the picture on this browser");
                return r;
            }, () => { toast("Couldn't make the picture on this browser"); return false; });
        }
        function openDiagram(fig, drawOn) {
            const svg = fig.querySelector("svg");
            if (!svg || viewer) return;
            noteReadClose(); // a note's reader card from the page would sit over the full screen view
            const vb = (svg.getAttribute("viewBox") || "0 0 100 100").split(/\s+/).map(Number);
            let W = vb[2] || 100, H = vb[3] || 100;
            const cap = fig.querySelector(".qd-cap span");
            const stage = h("div", { class: "qd-stage" });
            const copy = svg.cloneNode(true);
            copy.removeAttribute("tabindex");
            copy.querySelectorAll("g.qd-inkg").forEach((g) => g.remove());
            noteFocusClear(copy); // a note lit on the page starts unlit here
            const ink = fig.__ink || null;
            const unshow = ink ? ink.show(copy) : () => {};
            // Writing or a note past an edge grows the diagram's box: the view keeps its size in step, and what is on
            // screen stays where it is when it grows on the left or at the top
            let ox = vb[0] || 0, oy = vb[1] || 0;
            copy.addEventListener("qd-resize", () => {
                const v = (copy.getAttribute("viewBox") || "").split(/\s+/).map(Number);
                if (!v[2] || !v[3]) return;
                W = v[2]; H = v[3];
                copy.setAttribute("width", W); copy.setAttribute("height", H);
                if (viewer) { tx += (v[0] - ox) * sc; ty += (v[1] - oy) * sc; apply(); }
                ox = v[0]; oy = v[1];
            });
            const pen = ink ? ink.pen(copy) : null;
            let drawing = false, tools = null;
            // Full screen shows the layout the page shows. Before anything can draw here, both go back to the wide layout,
            // the one strokes and notes are kept in (diagramFlow), and the view fits it again
            let copyTall = fig.classList.contains("is-tall");
            function copyWide() {
                if (fig.__qdWide) fig.__qdWide();
                if (!copyTall || !fig.__qdFlow) return false;
                flowSet(copy, fig.__qdFlow.parts("wide"), null);
                copyTall = false;
                const v = (copy.getAttribute("viewBox") || "0 0 100 100").split(/\s+/).map(Number);
                W = v[2] || 100; H = v[3] || 100; ox = v[0] || 0; oy = v[1] || 0;
                copy.setAttribute("width", W); copy.setAttribute("height", H);
                if (ink) ink.refresh();
                if (viewer) fit();
                return true;
            }
            const onFlow = () => { if (fig.__qdFlow && fig.__qdFlow.get() === "wide" && copyTall) copyWide(); };
            fig.addEventListener("qd-flow", onFlow);
            copy.setAttribute("width", W);
            copy.setAttribute("height", H);
            stage.appendChild(copy);
            const zoomLbl = h("span", { class: "qd-zoom", "aria-live": "polite" });
            const box = h("div", { class: "qd-view", role: "dialog", "aria-modal": "true", "aria-label": (cap && cap.textContent) || "Diagram" },
                h("div", { class: "qd-view__bar" },
                    h("span", { class: "qd-view__t", text: (cap && cap.textContent) || "Diagram" }),
                    h("button", { type: "button", class: "qd-btn", "aria-label": "Zoom out", onclick: () => zoomBy(1 / 1.4) }, "−"),
                    zoomLbl,
                    h("button", { type: "button", class: "qd-btn", "aria-label": "Zoom in", onclick: () => zoomBy(1.4) }, "+"),
                    h("button", { type: "button", class: "qd-btn qd-btn--w", onclick: () => fit() }, "Fit"),
                    fig.__askAll ? h("button", { type: "button", class: "qd-btn qd-btn--w qd-btn--ask", title: "Ask AI about this diagram", onclick: () => fig.__askAll() }, "Ask AI") : null,
                    fig.__openPart ? h("button", { type: "button", class: "qd-btn qd-btn--w qd-btn--pick", "aria-pressed": "false", title: "Tap a box, arrow or note to ask about it or comment on it", onclick: () => setPick(!picking) }, "Pick") : null,
                    fig.__openPart ? h("button", { type: "button", class: "qd-btn qd-btn--w qd-btn--cms", hidden: true, title: "Every comment on this diagram", onclick: () => fig.__openPart("") }) : null,
                    ink ? h("button", { type: "button", class: "qd-btn qd-btn--w qd-btn--draw", "aria-pressed": "false", onclick: () => setDraw(!drawing) }, "Draw") : null,
                    h("button", { type: "button", class: "qd-btn qd-btn--w qd-btn--png", title: "Save this diagram, with your drawing and notes, as a picture", onclick: () => diagramSave(fig.querySelector(".qd-scroll svg") || stage.querySelector("svg"), fig.__pngName) }, "Save"),
                    h("button", { type: "button", class: "qd-btn qd-btn--x", "aria-label": "Close", onclick: () => close() }, "×")),
                h("div", { class: "qd-view__area" }, stage),
                h("p", { class: "qd-view__hint", text: ink ? "The S Pen draws with the tool you picked in Draw (its side button rubs out). A finger moves and pinches to zoom. Draw shows the tools and lets a mouse draw too." : "Pinch or scroll to zoom, drag to move, double tap to zoom in." }));
            const area = box.querySelector(".qd-view__area");
            const cmsBtn = box.querySelector(".qd-btn--cms");
            const fillCms = () => { if (!cmsBtn || !ink) return; const n = ink.comments().length; cmsBtn.hidden = !n; cmsBtn.textContent = "💬 " + n; cmsBtn.setAttribute("aria-label", n + (n === 1 ? " comment" : " comments") + " on this diagram"); };
            const offCms = ink ? ink.onChange(fillCms) : () => {};
            fillCms();
            // Pick: a tap on a part (or on a comment marker) opens that part's card right here, over the diagram
            let picking = false, tap = null;
            function setPick(on) {
                picking = on;
                if (on) noteUnfocus(copy);
                box.classList.toggle("is-picking", on);
                const b = box.querySelector(".qd-btn--pick");
                if (b) b.setAttribute("aria-pressed", String(on));
                if (on && drawing) setDraw(false);
            }
            function setDraw(on) {
                if (on) copyWide();
                drawing = on;
                if (on) noteUnfocus(copy);
                if (on && picking) setPick(false);
                box.classList.toggle("is-drawing", on);
                const b = box.querySelector(".qd-btn--draw");
                if (b) b.setAttribute("aria-pressed", String(on));
                if (on && !tools) { tools = inkTools(ink); box.insertBefore(tools.el, area); }
                else if (!on && tools) { tools.stop(); tools.el.remove(); tools = null; ink.mode = inkPref().t; }
                if (document.body.contains(box)) requestAnimationFrame(() => { if (viewer) { clampPan(); apply(); } });
            }
            document.body.appendChild(box);
            document.documentElement.classList.add("qd-open");
            let sc = 1, tx = 0, ty = 0, minSc = 0.2;
            let fitted = true, moveRaf = 0;
            const apply = () => {
                stage.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + sc + ")";
                zoomLbl.textContent = Math.round(sc * 100) + "%";
                // a part's card follows the part as the view moves
                if (!moveRaf && sheet) moveRaf = requestAnimationFrame(() => { moveRaf = 0; if (sheet) sheet.place(); });
            };
            // The diagram can be moved anywhere as long as some of it stays in view, so there is room to write beside it
            const clampPan = () => {
                const r = area.getBoundingClientRect(), w = W * sc, hh = H * sc;
                const kx = Math.max(40, Math.min(w, r.width) * 0.3), ky = Math.max(40, Math.min(hh, r.height) * 0.3);
                tx = Math.min(r.width - kx, Math.max(kx - w, tx));
                ty = Math.min(r.height - ky, Math.max(ky - hh, ty));
            };
            function fit() {
                const r = area.getBoundingClientRect();
                sc = Math.min(r.width / W, r.height / H) * 0.96;
                minSc = sc * 0.5;
                tx = (r.width - W * sc) / 2; ty = (r.height - H * sc) / 2;
                fitted = true;
                apply();
            }
            function zoomAt(f, cx, cy) {
                fitted = false;
                const ns = Math.max(minSc, Math.min(6, sc * f));
                tx = cx - (cx - tx) * (ns / sc); ty = cy - (cy - ty) * (ns / sc); sc = ns;
                clampPan(); apply();
            }
            function zoomBy(f) { const r = area.getBoundingClientRect(); zoomAt(f, r.width / 2, r.height / 2); }
            const pts = new Map();
            let last = null, lastTap = 0, softT = 0;
            const local = (e) => { const r = area.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
            // The S Pen always draws here; a mouse draws in Draw mode; fingers move and zoom
            const inks = (e) => pen && !picking && (e.pointerType === "pen" || (drawing && e.pointerType === "mouse") || (drawing && (ink.mode === "move" || ink.mode === "lasso") && e.pointerType === "touch" && pen.hitAt(e)));
            area.addEventListener("click", (e) => {
                const r = !drawing && ink && e.target.closest && e.target.closest(".qd-ink-more");
                if (r) { e.preventDefault(); ink.toggleNote(r.getAttribute("data-note")); }
            });
            area.addEventListener("pointerdown", (e) => {
                if (!drawing && e.target.closest && e.target.closest(".qd-ink-more")) return; // Read more: its click opens the note
                const mk = !drawing && e.target.closest && e.target.closest(".qd-cmk");
                // a part's name in a note: a tap lights the part up (opens it while picking); a finger may still drag the view
                const ref = !drawing && !mk && refAt(copy, e), rp = ref ? ref.getAttribute("data-ref") : "";
                clearTimeout(softT); // a second tap: the double tap zooms, the card waits
                // a finger or mouse on a part with comments or a chat opens its card (after a moment, so a double tap can still zoom)
                // a note card: what it is about lights up (a tap elsewhere lets go of it first)
                const free = !drawing && !picking && !mk && !ref && !pts.size && !inks(e);
                const nt = free && ink && !noteOwnTap(copy, e) ? noteAt(copy, e) : null, letGo = free && !nt && !!copy.__nf;
                const soft = free && !nt && !letGo ? cardAt(fig, copy, e) : "";
                tap = !pts.size && (mk || picking || ref || soft || nt || letGo) ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), pt: mk ? mk.getAttribute("data-pt") : rp && picking ? rp : picking ? partLine(partAt(copy, e)) : soft, ref: rp, soft: !!soft, note: nt, letGo } : null;
                // the S Pen on the top to bottom layout: the wide one comes back first, and this touch only switches
                if (!ref && inks(e) && !pts.size && copyTall) { e.preventDefault(); copyWide(); toast("Back to the side by side layout, where your writing is kept. Write again"); return; }
                if (!ref && inks(e) && !pts.size && pen.start(e)) return;
                area.setPointerCapture(e.pointerId);
                pts.set(e.pointerId, local(e));
                if (pts.size === 1) {
                    const now = Date.now();
                    if (now - lastTap < 300) { const [x, y] = local(e); const fitSc = Math.min(area.clientWidth / W, area.clientHeight / H) * 0.96; if (sc > fitSc * 1.3) fit(); else zoomAt(2.2, x, y); lastTap = 0; if (tap && (tap.soft || tap.note || tap.letGo)) tap = null; } // a double tap zooms and opens no card
                    else lastTap = now;
                }
                last = null;
            });
            area.addEventListener("pointermove", (e) => {
                if (pen && pen.move(e)) return;
                if (!pts.has(e.pointerId)) return;
                const p = local(e);
                if (pts.size === 1) {
                    const [px, py] = pts.get(e.pointerId);
                    if (p[0] !== px || p[1] !== py) fitted = false;
                    tx += p[0] - px; ty += p[1] - py; clampPan(); apply();
                } else if (pts.size === 2) {
                    const others = [...pts.entries()].filter(([id]) => id !== e.pointerId).map((x) => x[1])[0];
                    const d = Math.hypot(p[0] - others[0], p[1] - others[1]), mid = [(p[0] + others[0]) / 2, (p[1] + others[1]) / 2];
                    if (last) { tx += mid[0] - last.mid[0]; ty += mid[1] - last.mid[1]; zoomAt(d / last.d, mid[0], mid[1]); }
                    last = { d, mid };
                }
                pts.set(e.pointerId, p);
            });
            const up = (e) => {
                if (pen && pen.end(e)) return;
                pts.delete(e.pointerId); last = null;
                const tp = tap;
                tap = null;
                if (e.type !== "pointerup" || !tp || tp.id !== e.pointerId || Math.hypot(e.clientX - tp.x, e.clientY - tp.y) > 10 || Date.now() - tp.t > 700) return;
                if (tp.ref) {
                    const el = hotPart(copy, tp.ref, 2400);
                    if (el && !picking) {
                        // out of sight: bring it to the middle of the view
                        const r = el.getBoundingClientRect(), a = area.getBoundingClientRect();
                        if (r.right < a.left + 20 || r.left > a.right - 20 || r.bottom < a.top + 20 || r.top > a.bottom - 20) { tx += (a.left + a.right) / 2 - (r.left + r.right) / 2; ty += (a.top + a.bottom) / 2 - (r.top + r.bottom) / 2; fitted = false; clampPan(); apply(); }
                        return;
                    }
                }
                if (tp.soft) { const pt = tp.pt; softT = setTimeout(() => { if (viewer && viewer.fig === fig && fig.__openPart) fig.__openPart(pt); }, 280); return; }
                if (tp.letGo) { softT = setTimeout(() => noteUnfocus(copy), 280); return; }
                if (tp.note) {
                    const g = tp.note;
                    softT = setTimeout(() => {
                        if (!viewer || viewer.fig !== fig || drawing || picking) return;
                        const els = noteFocus(copy, ink, g) || [];
                        if (!els.length) return;
                        // the note and its parts out of sight: bring them into the middle of the view
                        const a = area.getBoundingClientRect(), bs = els.concat(g).map((x) => x.getBoundingClientRect());
                        const L = Math.min(...bs.map((b) => b.left)), R = Math.max(...bs.map((b) => b.right)), T = Math.min(...bs.map((b) => b.top)), B = Math.max(...bs.map((b) => b.bottom));
                        if (L < a.left || R > a.right || T < a.top || B > a.bottom) {
                            const one = bs[0], fits = R - L < a.width - 20 && B - T < a.height - 20;
                            const cx = fits ? (L + R) / 2 : (one.left + one.right) / 2, cy = fits ? (T + B) / 2 : (one.top + one.bottom) / 2;
                            tx += (a.left + a.right) / 2 - cx; ty += (a.top + a.bottom) / 2 - cy; fitted = false; clampPan(); apply();
                        }
                    }, 280);
                    return;
                }
                if (tp.pt && fig.__openPart) fig.__openPart(tp.pt);
                else if (picking) toast("Tap a box, an arrow, its label or a note");
            };
            area.addEventListener("pointerup", up);
            area.addEventListener("pointercancel", up);
            area.addEventListener("contextmenu", (e) => { if (pen) e.preventDefault(); });
            area.addEventListener("wheel", (e) => { e.preventDefault(); const [x, y] = local(e); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), x, y); }, { passive: false });
            const onKey = (e) => {
                if (e.target && e.target.closest && e.target.closest("textarea, input, .ai-card, .qd-ps")) { if (e.key !== "Escape") return; }
                if (e.key === "Escape") {
                    if (document.querySelector(".ai-card:not([hidden])")) return; // Ask AI closes first (its own Esc)
                    e.preventDefault(); e.stopImmediatePropagation(); // kept from the page Pen
                    if (sheet) { sheet.close(); return; }
                    if (noteUnfocus(copy)) return; // a lit note lets go first
                    close();
                }
                else if (e.key === "+" || e.key === "=") zoomBy(1.25);
                else if (e.key === "-") zoomBy(0.8);
                else if (e.key === "0") fit();
            };
            document.addEventListener("keydown", onKey, true);
            // The back gesture closes it: the page's layers helper (components.js) watches for .qd-view
            let aw = 0, ah = 0;
            const onResize = () => {
                const r = area.getBoundingClientRect();
                if (!r.width || !r.height || (r.width === aw && r.height === ah)) return;
                if (fitted || !aw) fit();
                else { tx += (r.width - aw) / 2; ty += (r.height - ah) / 2; clampPan(); apply(); }
                aw = r.width; ah = r.height;
                if (sheet) { sheet.place(); if (sheet.reveal) sheet.reveal(); }
            };
            window.addEventListener("resize", onResize);
            // the on-screen keyboard's height, so Ask AI docked under the diagram stays above it (qbank.css --qd-kb)
            const vv = window.visualViewport, root = document.documentElement;
            const onKb = () => { if (!vv) return; const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)); root.style.setProperty("--qd-kb", (kb > 60 ? kb : 0) + "px"); };
            if (vv) { vv.addEventListener("resize", onKb); onKb(); }
            const ro = window.ResizeObserver ? new ResizeObserver(onResize) : null; // Ask AI docking beside it, the keyboard, a turn of the tablet
            if (ro) ro.observe(area);
            const back = document.activeElement;
            function close() {
                if (!viewer) return;
                viewer = null;
                document.removeEventListener("keydown", onKey, true);
                window.removeEventListener("resize", onResize);
                if (ro) ro.disconnect();
                if (vv) vv.removeEventListener("resize", onKb);
                root.style.removeProperty("--qd-kb");
                offCms();
                unshow();
                fig.removeEventListener("qd-flow", onFlow);
                if (tools) tools.stop();
                box.remove();
                document.documentElement.classList.remove("qd-open");
                copy.querySelectorAll(".qd-picked").forEach((x) => x.classList.remove("qd-picked"));
                if (sheet) requestAnimationFrame(() => { if (sheet) sheet.place(); }); // a part's card stays, now beside the diagram on the page
                if (fig.__qdFlow) requestAnimationFrame(() => fig.__qdFlow.check()); // the page may fit the other layout now
                if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
            }
            viewer = { close, fig, svg: copy, area, pan: (dx, dy) => { tx += dx; ty += dy; fitted = false; clampPan(); apply(); } };
            if (ink && drawOn) setDraw(true);
            fit();
            { const r = area.getBoundingClientRect(); aw = r.width; ah = r.height; }
            box.querySelector(".qd-btn--x").focus();
        }

        // ── Home: rounds or tracking ───────────────────────────────────────
        function drawHome(page) {
            const list = qs[view.sec];
            const c = counts(list);
            const nNew = list.filter(isNew).length;
            const srcDay = data.source ? dayName(String(data.source).replace(/^\D*/, "")) : "";
            const hero = h("section", { class: "qb-hero" },
                h("h1", { class: "qb-title", text: "Question bank" }),
                h("p", { class: "qb-sub", text: "The most asked interview questions by round, from your company question banks. " + (month ? "Updated " + monthName(month) + (srcDay ? ", from the backup of " + srcDay : "") + "." : "") }),
                segSection());
            const stats = h("div", { class: "qb-stats", "data-tally": "" });
            stats.__update = () => {
                const k = counts(qs[view.sec]);
                stats.textContent = "";
                const tile = (n, l) => h("div", { class: "qb-stat" }, h("span", { class: "qb-stat__n", text: fmt(n) }), h("span", { class: "qb-stat__l", text: l }));
                add(stats, [tile(k.total, "Questions"), tile(rounds[view.sec].length, "Rounds"), tile(k.p, "Practised"), tile(k.n, "Nailed")]);
                if (newOn) stats.appendChild(tile(nNew, "New this month"));
                const nAns = qs[view.sec].filter((q) => q.ans).length;
                if (nAns) stats.appendChild(tile(nAns, "Full answers"));
            };
            stats.__update();
            hero.appendChild(stats);
            wrap.appendChild(hero);

            const tabs = h("div", { class: "qb-tabs", role: "group", "aria-label": "View" },
                h("a", { href: "#s=" + view.sec, "aria-current": page === "home" ? "page" : null, text: "Rounds" }),
                h("a", { href: "#k=" + view.sec, "aria-current": page === "companies" ? "page" : null, text: "Companies" }),
                h("a", { href: "#t=" + view.sec, "aria-current": page === "tracking" ? "page" : null, text: "Tracking" }));
            wrap.appendChild(tabs);
            if (page === "tracking") { drawTracking(); return; }
            if (page === "companies") { drawCompanies(); return; }

            const tg = target();
            const tgBtn = h("button", { type: "button", class: "qb-tgbtn", "aria-expanded": "false", "aria-controls": "qb-target" }, hasTarget(tg) ? "My target: " + [tg.roles.length ? plural(tg.roles.length, "role") : "", tg.cos.length ? plural(tg.cos.length, "company", "companies") : ""].filter(Boolean).join(", ") : "Set my target");
            const tgBox = h("section", { class: "qb-target", id: "qb-target", hidden: true, "aria-label": "My target" });
            tgBtn.addEventListener("click", () => { const open = tgBox.hidden; tgBox.hidden = !open; tgBtn.setAttribute("aria-expanded", String(open)); if (open) drawTarget(); });
            wrap.appendChild(h("div", { class: "qb-tgrow" }, tgBtn, hasTarget(tg) ? h("span", { class: "qb-tgrow__note", text: "Rounds with questions for your target come first." }) : h("span", { class: "qb-tgrow__note", text: "Pick your roles and companies once, and the bank opens on their rounds." })));
            wrap.appendChild(tgBox);
            function drawTarget() {
                const t = target();
                tgBox.textContent = "";
                const roleN = {}, coN = {};
                list.forEach((q) => { q.roles.forEach((r) => { roleN[r] = (roleN[r] || 0) + 1; }); q.companies.forEach((c) => { coN[c] = (coN[c] || 0) + 1; }); });
                const byN = (o) => Object.keys(o).sort((a, b) => o[b] - o[a] || a.localeCompare(b));
                const toggle = (kind, v, b) => { const tt = target(); const arr = tt[kind]; const i = kind === "cos" ? arr.findIndex((c) => coKey(c) === coKey(v)) : arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); setTarget(tt); b.setAttribute("aria-pressed", String(i < 0)); };
                const chip = (kind, v, n) => { const b = h("button", { type: "button", class: "qb-chip qb-chip--filter", "aria-pressed": String(kind === "cos" ? coIn(t.cos, v) : t[kind].includes(v)) }, v, h("span", { class: "qb-chip__n", text: fmt(n) })); b.addEventListener("click", () => toggle(kind, v, b)); return b; };
                const roles = byN(roleN);
                if (roles.length) { tgBox.appendChild(h("h2", { class: "qb-h qb-h--sm", text: "Roles" })); tgBox.appendChild(h("div", { class: "qb-roles", role: "group", "aria-label": "Roles" }, roles.map((r) => chip("roles", r, roleN[r])))); }
                const cos = byN(coN);
                tgBox.appendChild(h("h2", { class: "qb-h qb-h--sm", text: "Companies" }));
                const coList = h("div", { class: "qb-roles qb-target__cos", role: "group", "aria-label": "Companies" });
                const find = h("input", { type: "search", class: "qb-target__find", placeholder: "Find a company", "aria-label": "Find a company", autocomplete: "off" });
                const showCos = () => {
                    const w = find.value.trim().toLowerCase();
                    const tt = target();
                    const pick = cos.filter((c) => coIn(tt.cos, c) || (w ? c.toLowerCase().includes(w) : false));
                    const rest = w ? [] : cos.filter((c) => !coIn(tt.cos, c)).slice(0, 30);
                    coList.textContent = "";
                    add(coList, pick.concat(rest).slice(0, 80).map((c) => chip("cos", c, coN[c])));
                    if (!coList.children.length) coList.appendChild(h("p", { class: "qb-note", text: "No company by that name in this section." }));
                };
                find.addEventListener("input", showCos);
                tgBox.appendChild(find);
                tgBox.appendChild(coList);
                showCos();
                tgBox.appendChild(h("div", { class: "qb-target__acts" },
                    h("button", { type: "button", class: "btn", onclick: () => { tgBox.hidden = true; draw(); } }, "Done"),
                    h("button", { type: "button", class: "btn btn-ghost", onclick: () => { setTarget({ roles: [], cos: [] }); draw(); } }, "Clear my target")));
            }
            const results = h("div", { class: "qb-results", hidden: true });
            const grid = h("div", { class: "qb-rounds" });
            const restBox = h("details", { class: "qb-allrounds" });
            const restGrid = h("div", { class: "qb-rounds" });
            wrap.appendChild(searchBox("Search every question, company or role", view.q, (v) => { view.q = v; search(); }));
            wrap.appendChild(results);
            wrap.appendChild(grid);
            function search() {
                const words = wordsOf(view.q);
                results.textContent = "";
                results.hidden = !words.length;
                grid.hidden = !!words.length;
                restBox.hidden = !!words.length;
                if (!words.length) return;
                const found = list.filter((q) => matches(q, words));
                const cos = [...companies(view.sec).values()].filter((e) => words.every((w) => e.name.toLowerCase().includes(w))).sort((a, b) => b.qs.length - a.qs.length || a.name.localeCompare(b.name));
                if (cos.length) results.appendChild(h("div", { class: "qb-colinks qb-cofound", role: "group", "aria-label": "Companies" },
                    h("span", { class: "qb-colinks__l", text: cos.length === 1 ? "Company" : "Companies" }),
                    cos.slice(0, 6).map((e) => coChip(view.sec, e.name, e.qs.length)),
                    cos.length > 6 ? h("a", { class: "qb-cofound__all", href: "#k=" + view.sec, onclick: () => { view.cq = view.q; view.coAll = true; } }, "All " + fmt(cos.length) + " \u203a") : null));
                results.appendChild(h("p", { class: "qb-count", "aria-live": "polite", text: found.length ? plural(found.length, "question") + " match" + (found.length === 1 ? "es" : "") + (found.length > 100 ? ". The first 100 are shown." : ".") : "No question matches. Try fewer words." }));
                results.appendChild(h("ol", { class: "qb-list" }, found.slice(0, 100).map((q) => card(q, true, q.rank))));
            }
            let restN = 0;
            rounds[view.sec].forEach((r) => {
                const inR = list.filter((q) => q.round === r);
                const topN = inR.filter((q) => !q.pick).length, picks = inR.length - topN;
                const mine = hasTarget(tg) ? inR.filter((q) => forTarget(q, tg)).length : -1;
                const into = mine === 0 ? (restN++, restGrid) : grid;
                const k = counts(inR);
                const fresh = inR.filter(isNew).length;
                const aiN = view.sec === "main" ? inR.filter((q) => q.ai && !q.pick).length : 0;
                into.appendChild(h("a", { class: "qb-round", href: "#r=" + view.sec + "/" + slug(r) },
                    h("span", { class: "qb-round__head" },
                        h("span", { class: "qb-round__name", text: r }),
                        h("span", { class: "qb-round__n", title: picks ? fmt(topN) + " top questions, and " + fmt(picks) + " more picked for single roles" : fmt(topN) + " questions", text: fmt(topN) + (topN === 1 ? " question" : " questions") })),
                    mine > 0 ? h("span", { class: "qb-round__mine", text: fmt(mine) + " for your target" }) : null,
                    bar(k),
                    h("span", { class: "qb-round__meta" },
                        fmt(k.p) + " practised · " + fmt(k.n) + " nailed",
                        fresh ? h("span", { class: "qb-badge qb-badge--new", text: fresh + " new" }) : null,
                        aiN && aiN < topN ? h("span", { class: "qb-round__ai", text: fmt(aiN) + " about AI" }) : null,
                        picks ? h("span", { title: "Shown when you pick that role in the round", text: fmt(picks) + " more for single roles" }) : null,
                        inR.some((q) => q.ans) ? h("span", { class: "qb-round__ans", text: plural(inR.filter((q) => q.ans).length, "answer") }) : null)));
            });
            if (restN) {
                restBox.appendChild(h("summary", null, "All rounds", h("span", { class: "qb-chip__n", text: fmt(restN) + " more" })));
                restBox.appendChild(restGrid);
                wrap.appendChild(restBox);
            }
            if (view.q) search();
        }

        // ── Companies: every company in the section ───────────────────────
        function drawCompanies() {
            const all = [...companies(view.sec).values()];
            const mine = (e) => coIn(target().cos, e.name);
            const prog = new Map(all.map((e) => [e, counts(e.qs)]));
            const left = (e) => { const k = prog.get(e); return k.total - k.p - k.n; };
            const SORTS_CO = [["n", "Most questions"], ["todo", "Most left to do"], ["az", "A to Z"]];
            if (!SORTS_CO.some((x) => x[0] === view.coSort)) view.coSort = "n";
            const sortSel = h("select", { "aria-label": "Sort companies", onchange: (e) => { view.coSort = e.target.value; show(); } },
                SORTS_CO.map(([v, l]) => h("option", { value: v, selected: view.coSort === v }, l)));
            const bar1 = h("div", { class: "qb-cos__bar" }, searchBox("Find a company", view.cq, (v) => { view.cq = v; view.coAll = false; show(); }), h("label", { class: "qb-sort" }, h("span", { class: "sr-only", text: "Sort" }), sortSel));
            const count = h("p", { class: "qb-count", "aria-live": "polite" });
            const box = h("div", { class: "qb-cos" });
            add(wrap, [bar1, count, box]);
            function row(e) {
                const k = prog.get(e), nAns = e.qs.filter((q) => q.ans).length;
                return h("li", null, h("a", { class: "qb-corow", href: "#k=" + view.sec + "/" + e.key },
                    h("span", { class: "qb-corow__head" },
                        h("span", { class: "qb-corow__name", text: e.name }),
                        mine(e) ? h("span", { class: "qb-corow__mine", title: "In My target", text: "My target" }) : null,
                        h("span", { class: "qb-corow__n", text: plural(e.qs.length, "question") })),
                    bar(k),
                    h("span", { class: "qb-round__meta" },
                        plural(e.rounds.length, "round") + " · " + fmt(k.p + k.n) + " done",
                        nAns ? h("span", { class: "qb-round__ans", text: plural(nAns, "answer") }) : null)));
            }
            function show() {
                const words = wordsOf(view.cq);
                const by = view.coSort === "az" ? (a, b) => a.name.localeCompare(b.name)
                    : view.coSort === "todo" ? (a, b) => left(b) - left(a) || b.qs.length - a.qs.length || a.name.localeCompare(b.name)
                    : (a, b) => b.qs.length - a.qs.length || a.name.localeCompare(b.name);
                // My target's companies first, then the chosen order
                const list = all.filter((e) => words.every((w) => e.name.toLowerCase().includes(w))).sort((a, b) => (mine(b) - mine(a)) || by(a, b));
                const LIM = 40, cut = !view.coAll && !words.length && list.length > LIM + 10;
                box.textContent = "";
                count.textContent = !all.length ? "" : words.length ? (list.length ? plural(list.length, "company", "companies") + " match." : "") : plural(all.length, "company", "companies") + " in " + SECTIONS[view.sec] + (cut ? ", the first " + LIM + " shown." : ".");
                if (list.length) box.appendChild(h("ol", { class: "qb-corows" }, (cut ? list.slice(0, LIM) : list).map(row)));
                if (cut) box.appendChild(h("button", { type: "button", class: "btn btn-ghost qb-cos__all", onclick: () => { view.coAll = true; show(); } }, "Show all " + plural(list.length, "company", "companies")));
                if (!list.length) {
                    const o = otherSec(view.sec), there = [...companies(o).values()].filter((e) => words.every((w) => e.name.toLowerCase().includes(w)));
                    box.appendChild(h("div", { class: "qb-empty" },
                        h("p", { text: !all.length ? "No question in " + SECTIONS[view.sec] + " names a company." : "No company by that name in " + SECTIONS[view.sec] + "." }),
                        words.length && there.length ? h("a", { class: "btn btn-ghost", href: "#k=" + o, onclick: () => { view.coAll = true; } }, "It is in " + SECTIONS[o] + " ›") : null));
                }
            }
            show();
        }

        // ── One company: every question it asked, by round ──────────────────
        function drawCompany(rt) {
            const e = rt.co, o = otherSec(view.sec);
            if (!e) {
                // An old or mistyped link, a company only in the other section, or one dropped by a bank update
                const there = companies(o).get(rt.key);
                wrap.appendChild(h("div", { class: "qb-empty" },
                    h("p", { text: there ? there.name + " is in " + SECTIONS[o] + ", not in " + SECTIONS[view.sec] + "." : "No company with this link in " + SECTIONS[view.sec] + ". The bank may have changed since the link was made." }),
                    there ? h("a", { class: "btn", href: "#k=" + o + "/" + rt.key }, "Open " + there.name) : h("a", { class: "btn", href: "#k=" + view.sec }, "See every company")));
                return;
            }
            if (view.coAt !== e.key) { view.coAt = e.key; view.coRound = ""; view.kq = ""; view.kst = "all"; }
            if (view.coRound && !e.rounds.includes(view.coRound)) view.coRound = "";
            const also = companies(o).get(e.key);
            const tally = h("p", { class: "qb-sub", "data-tally": "" });
            tally.__update = () => { const k = counts(e.qs); tally.textContent = plural(e.qs.length, "question") + " in " + plural(e.rounds.length, "round") + ". " + fmt(k.p) + " practised, " + fmt(k.n) + " nailed."; };
            tally.__update();
            const tBtn = h("button", { type: "button", class: "qb-chip qb-chip--filter qb-cotarget" });
            const tDraw = () => { const on = coIn(target().cos, e.name); tBtn.setAttribute("aria-pressed", String(on)); tBtn.textContent = on ? "✓ In my target" : "+ Add to my target"; tBtn.title = on ? "Take it out of My target" : "Rounds with its questions come first on the rounds page"; };
            tBtn.addEventListener("click", () => { const t = target(); const on = coIn(t.cos, e.name); t.cos = on ? t.cos.filter((c) => coKey(c) !== e.key) : t.cos.concat([e.name]); setTarget(t); tDraw(); toast(on ? e.name + " taken out of My target" : e.name + " added to My target"); });
            tDraw();
            wrap.appendChild(h("section", { class: "qb-hero qb-hero--round" },
                h("p", { class: "qb-kicker", text: SECTIONS[view.sec] + " · Company" }),
                h("h1", { class: "qb-title", text: e.name }),
                tally,
                h("div", { class: "qb-coacts" }, tBtn, also ? h("a", { class: "qb-coalso", href: "#k=" + o + "/" + e.key }, "Also " + plural(also.qs.length, "question") + " in " + SECTIONS[o] + " ›") : null),
                bar(counts(e.qs))));

            // Rounds (only when there is more than one), status, search
            const nIn = (r) => e.qs.filter((q) => q.round === r).length;
            if (e.rounds.length > 1) {
                const chips = h("div", { class: "qb-roles", role: "group", "aria-label": "Round" });
                const chip = (r, label, n) => h("button", {
                    type: "button", class: "qb-chip qb-chip--filter", "aria-pressed": String(view.coRound === r), "data-r": r,
                    onclick: () => { view.coRound = r; chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.r === view.coRound))); list(); },
                }, label, h("span", { class: "qb-chip__n", text: fmt(n) }));
                chips.appendChild(chip("", "All rounds", e.qs.length));
                rounds[view.sec].filter((r) => e.rounds.includes(r)).forEach((r) => chips.appendChild(chip(r, r, nIn(r))));
                wrap.appendChild(chips);
            }
            const seg = h("div", { class: "qb-seg qb-seg--status", role: "group", "aria-label": "Status" },
                STATUS.map(([v, l]) => h("button", { type: "button", "data-st": v, "aria-pressed": String(view.kst === v), onclick: () => { view.kst = v; seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.st === v))); list(); } }, l)));
            wrap.appendChild(h("div", { class: "qb-toolbar" }, seg));
            wrap.appendChild(searchBox("Search " + e.name + " questions", view.kq, (v) => { view.kq = v; list(); }));
            const count = h("p", { class: "qb-count", "aria-live": "polite" });
            const out2 = h("div", { class: "qb-cogroups" });
            const empty = h("div", { class: "qb-empty", hidden: true });
            add(wrap, [count, out2, empty]);
            function list() {
                const words = wordsOf(view.kq);
                const shown = e.qs.filter((q) => (!view.coRound || q.round === view.coRound) && matches(q, words) && (
                    view.kst === "all" ||
                    (view.kst === "todo" && !statusOf(q)) ||
                    (view.kst === "practised" && statusOf(q) === 1) ||
                    (view.kst === "nailed" && statusOf(q) === 2) ||
                    (view.kst === "starred" && starred(q.pid)) ||
                    (view.kst === "answered" && !!q.ans)));
                out2.textContent = "";
                // One group per round, in the bank's round order; answered first, starred next, then the round's ranking
                const order = (a, b) => (!!b.ans - !!a.ans) || (starred(b.pid) - starred(a.pid)) || a.pos - b.pos;
                rounds[view.sec].forEach((r) => {
                    const inR = shown.filter((q) => q.round === r).sort(order);
                    if (!inR.length) return;
                    const one = !!view.coRound || e.rounds.length === 1;
                    if (!one) out2.appendChild(h("h2", { class: "qb-h qb-h--sm qb-cogroup__h" }, h("a", { href: "#r=" + view.sec + "/" + slug(r), title: "Open the round", text: r }), h("span", { class: "qb-chip__n", text: fmt(inR.length) })));
                    out2.appendChild(h("ol", { class: "qb-list" }, inR.map((q) => card(q, false, q.rank))));
                });
                const base = view.coRound ? nIn(view.coRound) : e.qs.length;
                count.textContent = shown.length === base ? "" : "Showing " + fmt(shown.length) + " of " + fmt(base) + ".";
                count.hidden = !count.textContent;
                empty.textContent = "";
                empty.hidden = !!shown.length;
                if (!shown.length) empty.appendChild(h("p", { text: "No " + e.name + " question matches these filters." }));
            }
            list();
        }

        // ── One round ──────────────────────────────────────────────────────
        function drawRound(round) {
            const all = qs[view.sec].filter((q) => q.round === round);
            const top = all.filter((q) => !q.pick);
            const roleCount = {};
            all.forEach((q) => q.roles.forEach((r) => { roleCount[r] = (roleCount[r] || 0) + 1; }));
            const roleList = Object.keys(roleCount).sort((a, b) => roleCount[b] - roleCount[a] || a.localeCompare(b));
            if (view.role && !roleCount[view.role]) view.role = "";
            const coSet = new Set();
            all.forEach((q) => q.companies.forEach((c) => coSet.add(c)));
            const idx = rounds[view.sec].indexOf(round);
            const prev = rounds[view.sec][idx - 1], next = rounds[view.sec][idx + 1];

            wrap.appendChild(pager("Rounds", prev && { href: "#r=" + view.sec + "/" + slug(prev), title: prev, t: "Previous round" }, next && { href: "#r=" + view.sec + "/" + slug(next), title: next, t: "Next round" }));
            const tally = h("p", { class: "qb-sub", "data-tally": "" });
            tally.__update = () => {
                const k = counts(all);
                tally.textContent = "The top " + plural(top.length, "question") + ", best first" + (all.length > top.length ? ", and " + fmt(all.length - top.length) + " more that show when you pick a role" : "") + ". Asked at " + plural(coSet.size, "company", "companies") + ". " + fmt(k.p) + " practised, " + fmt(k.n) + " nailed.";
            };
            tally.__update();
            wrap.appendChild(h("section", { class: "qb-hero qb-hero--round" },
                h("p", { class: "qb-kicker", text: SECTIONS[view.sec] }),
                h("h1", { class: "qb-title", text: round }),
                tally));

            // Roles
            if (roleList.length > 1) {
                const chips = h("div", { class: "qb-roles", role: "group", "aria-label": "Role" });
                const chip = (r, label, n) => h("button", {
                    type: "button", class: "qb-chip qb-chip--filter", "aria-pressed": String(view.role === r),
                    onclick: () => { view.role = view.role === r ? "" : r; list(); chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.role === view.role))); },
                    "data-role": r,
                }, label, h("span", { class: "qb-chip__n", text: fmt(n) }));
                chips.appendChild(chip("", "All roles", top.length));
                roleList.forEach((r) => chips.appendChild(chip(r, r, roleCount[r])));
                wrap.appendChild(chips);
            }

            // Status, new, sort, search
            // Sorts that would not change the order here (no dates, no difficulty, every question at as many companies)
            // are left out, so every choice in the menu does something. A saved choice that this round lacks shows Best first
            // here and is kept for the next round.
            const bestOrder = all.slice().sort(SORT_BY.best).map((q) => q.id).join();
            const sorts = SORTS.filter(([v]) => v === "best" || v === "todo" || all.slice().sort(SORT_BY[v]).map((q) => q.id).join() !== bestOrder);
            const sortNow = () => (sorts.some((x) => x[0] === view.sort) ? view.sort : "best");
            const seg = h("div", { class: "qb-seg qb-seg--status", role: "group", "aria-label": "Status" },
                STATUS.map(([v, l]) => h("button", { type: "button", "data-st": v, "aria-pressed": String(view.status === v), onclick: () => { view.status = v; seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.st === v))); list(); } }, l,
                    v === "answered" || v === "starred" ? h("span", { class: "qb-seg__n", "data-n": v }) : null)));
            const sort = h("select", { "aria-label": "Sort", onchange: (e) => { view.sort = e.target.value; savePref(); list(); } },
                sorts.map(([v, l]) => h("option", { value: v, selected: sortNow() === v }, l)));
            const newBtn = newOn ? h("button", { type: "button", class: "qb-chip qb-chip--filter", "aria-pressed": String(view.onlyNew), onclick: (e) => { view.onlyNew = !view.onlyNew; e.currentTarget.setAttribute("aria-pressed", String(view.onlyNew)); list(); } }, "New this month") : null;
            wrap.appendChild(h("div", { class: "qb-toolbar" }, seg, h("div", { class: "qb-toolbar__r" }, newBtn, h("label", { class: "qb-sort" }, h("span", { class: "sr-only", text: "Sort" }), sort))));
            wrap.appendChild(searchBox("Search this round", view.rq, (v) => { view.rq = v; list(); }));
            const count = h("p", { class: "qb-count", "aria-live": "polite" });
            const ol = h("ol", { class: "qb-list" });
            const empty = h("div", { class: "qb-empty", hidden: true });
            wrap.appendChild(count);
            wrap.appendChild(ol);
            wrap.appendChild(empty);

            function list() {
                const words = wordsOf(view.rq);
                // All roles lists the round's top questions, plus every role pick with a full answer (at the top, like
                // other answered questions). Under the filters for your own marks (Practised, Nailed, Starred) every role
                // pick counts, so a question you marked is never hidden only because it is a role pick.
                const roleQs = view.role ? all.filter((q) => q.roles.includes(view.role)) : all;
                const inView = view.role || MARKS.has(view.status) ? roleQs : all.filter((q) => !q.pick || q.ans);
                let shown = inView.filter((q) => (!view.onlyNew || isNew(q)) && matches(q, words) && (
                    view.status === "all" ||
                    (view.status === "todo" && !statusOf(q)) ||
                    (view.status === "practised" && statusOf(q) === 1) ||
                    (view.status === "nailed" && statusOf(q) === 2) ||
                    (view.status === "starred" && starred(q.pid)) ||
                    (view.status === "answered" && !!q.ans)));
                // Questions with a full answer first, starred ones next, then the chosen order
                const by = SORT_BY[sortNow()] || SORT_BY.best;
                shown = shown.slice().sort((a, b) => (!!b.ans - !!a.ans) || (starred(b.pid) - starred(a.pid)) || by(a, b));
                ol.textContent = "";
                // Numbered by the ranking: the round's own, or the role's when a role is picked
                const roleRank = new Map();
                if (view.role) inView.slice().sort(SORT_BY.best).forEach((q, i) => roleRank.set(q.id, i + 1));
                add(ol, shown.map((q) => card(q, false, view.role ? roleRank.get(q.id) : q.rank)));
                seg.__update = () => seg.querySelectorAll("[data-n]").forEach((el) => {
                    const n = roleQs.filter((q) => (el.dataset.n === "answered" ? !!q.ans : starred(q.pid))).length;
                    el.textContent = n ? fmt(n) : "";
                });
                seg.__update();
                const base = inView.length;
                const filtered = shown.length !== base;
                count.textContent = view.role ? (filtered ? "Showing " + fmt(shown.length) + " of the " : "The ") + fmt(base) + " best " + view.role + " questions in this round" : filtered ? "Showing " + fmt(shown.length) + " of " + fmt(base) + (base > top.length ? " (the top " + fmt(top.length) + " and " + plural(base - top.length, "role pick") + ")" : "") : "";
                count.hidden = !count.textContent;
                empty.textContent = "";
                empty.hidden = !!shown.length;
                if (!shown.length) add(empty, [h("p", { text: view.status === "answered" && !words.length && !view.onlyNew ? "No question in this round has a full answer yet. Copy a question's link and ask Claude to write one." : "No question in this round matches these filters." }), h("button", { type: "button", class: "btn btn-ghost", onclick: () => { view.role = ""; view.status = "all"; view.onlyNew = false; view.rq = ""; draw(); } }, "Show every question")]);
            }
            list();
        }

        // ── Tracking: what was added, what was not, and why ────────────────
        function drawTracking() {
            const left = (data.left && data.left[view.sec]) || {};
            const next = (data.next && data.next[view.sec]) || {};
            const list = qs[view.sec];
            wrap.appendChild(h("p", { class: "qb-note", text: "Every question in the bank has one entry in the record kept in the site's repository (question-bank/ledger.json): on the page, not added and why, or a repeat of a question already on the page. A question is never added twice, and a monthly update adds only questions that are new." }));

            const tbl = h("table", { class: "qb-table" },
                h("thead", null, h("tr", null, ["Round", "Top list", "Role picks", newOn ? "New this month" : null, "Not added", "Unclear", "Taken out", "Repeats"].filter(Boolean).map((t) => h("th", { scope: "col", text: t })))));
            const body = h("tbody");
            rounds[view.sec].forEach((r) => {
                const inR = list.filter((q) => q.round === r);
                const lf = left[r] || {};
                body.appendChild(h("tr", null,
                    h("th", { scope: "row" }, h("a", { href: "#r=" + view.sec + "/" + slug(r), text: r })),
                    h("td", { text: fmt(inR.filter((q) => !q.pick).length) }),
                    h("td", { text: fmt(inR.filter((q) => q.pick).length), title: "Extra questions picked as the best for a single role, shown when you pick that role" }),
                    newOn ? h("td", { text: fmt(inR.filter(isNew).length) }) : null,
                    h("td", { text: fmt(lf["below-cut"]), title: "Asked less often than the questions on the page" }),
                    h("td", { text: fmt(lf.unclear), title: "Too short or too vague to practise" }),
                    h("td", { text: fmt(lf.removed), title: "Taken out after a review" }),
                    h("td", { text: fmt(lf.repeat), title: "Other wordings of a question already on the page" })));
            });
            tbl.appendChild(body);
            wrap.appendChild(h("h2", { class: "qb-h", text: "By round" }));
            wrap.appendChild(h("div", { class: "table-wrap" }, tbl));

            wrap.appendChild(h("h2", { class: "qb-h", text: "Next in line" }));
            wrap.appendChild(h("p", { class: "qb-note", text: "The best questions that did not make the cut, by round. They are the first to come in when a round has room." }));
            rounds[view.sec].forEach((r) => {
                const nx = Array.isArray(next[r]) ? next[r] : [];
                if (!nx.length) return;
                wrap.appendChild(h("details", { class: "qb-next" },
                    h("summary", null, r, h("span", { class: "qb-chip__n", text: fmt(nx.length) })),
                    h("ol", null, nx.map((x) => h("li", null,
                        h("span", { text: String(x.t || "") }),
                        h("span", { class: "qb-next__meta", text: (KIND[x.k] ? KIND[x.k][0] : "") + (x.n ? ", " + plural(+x.n, "company", "companies") : "") + (x.ai && view.sec === "main" ? ", AI" : "") }))))));
            });

            wrap.appendChild(h("h2", { class: "qb-h", text: "Updates" }));
            wrap.appendChild(h("ol", { class: "qb-runs", reversed: true }, runs.slice().reverse().map((r) => h("li", null,
                h("strong", { text: monthName(r.m) }),
                " " + (r.d ? dayName(r.d) + ". " : "") + "Added " + fmt(r.a && r.a.main) + " to All rounds and " + fmt(r.a && r.a.ai) + " to AI engineer" + (r.src ? ", from " + r.src : "") + "."))));
            const miss = data.missing && data.missing[view.sec];
            if (miss) wrap.appendChild(h("p", { class: "qb-note", text: plural(+miss, "question") + " on the record are no longer in the bank, so they are not shown." }));

            wrap.appendChild(h("h2", { class: "qb-h", text: "Monthly update" }));
            wrap.appendChild(h("p", { class: "qb-note", text: "After the question banks are updated, ask Claude, in any account:" }));
            const pre = h("pre", { class: "qb-prompt" }, h("code", { text: PROMPT }));
            wrap.appendChild(h("div", { class: "qb-promptbox" }, pre, h("button", {
                type: "button", class: "btn btn-ghost",
                onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(PROMPT).then(() => toast("Copied"), () => toast("Copy did not work here")); },
            }, "Copy")));
            wrap.appendChild(h("p", { class: "qb-note", text: "Then lock the page on your computer, as QUESTION-BANK.md says." }));
        }

        // A move between views slides like a page change (window.__viewSwap): deeper views come in from the right, Back
        // slides the other way, views of the same level crossfade, and Back returns to where you had scrolled. A hash that
        // keeps the same view (the same answer, practice or round) only redraws its marks, with no animation.
        const DEPTH = { home: 1, tracking: 1, companies: 1, gone: 1, round: 2, company: 2, question: 3, answer: 3, practice: 4 };
        const viewKey = (rt) => [rt.page, rt.sec, rt.q ? rt.q.pid : "", rt.round ? slug(rt.round) : "", rt.key || ""].join("|");
        let shownKey = viewKey(route()), shownDepth = DEPTH[route().page] || 1;
        const onHash = () => {
            if (!wrap.isConnected) { window.removeEventListener("hashchange", onHash); leavePractice(); leaveAnswer(); return; }
            if (!/^#(s|t|r|c|a|q|k)=|^$/.test(location.hash)) return;
            const rt = route(), k = viewKey(rt), d = DEPTH[rt.page] || 1;
            if (k === shownKey) { draw(); return; }
            const back = window.__viewSwap && window.__viewSwap.dir();
            const dir = back || (d > shownDepth ? "next" : d < shownDepth ? "prev" : "swap");
            shownKey = k;
            shownDepth = d;
            if (window.__viewSwap) window.__viewSwap(draw, { dir, root: wrap });
            else { draw(); window.scrollTo(0, 0); }
        };
        window.addEventListener("hashchange", onHash);
        // Progress changed in another tab or by sync: redraw the numbers and cards
        if (typeof LS !== "undefined" && LS && LS.watch) {
            const unw = LS.watch((k, remote) => {
                if (!wrap.isConnected) { if (unw) unw(); return; }
                if (/^nc:/.test(k)) { ncCache.clear(); if (remote && !wrap.contains(document.activeElement)) draw(); return; }
                if (k !== STATE_KEY || !remote) return;
                const s = read(STATE_KEY, null);
                if (s && s.p) { state = s; if (!wrap.contains(document.activeElement) || document.activeElement === document.body) draw(); }
            });
        }
        draw();
    };
})();
