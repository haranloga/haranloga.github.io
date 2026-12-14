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
    const SORTS = [["best", "Best first"], ["companies", "Most companies"], ["recent", "Asked most recently"], ["hard", "Hardest first"]];
    const STATUS = [["all", "All"], ["todo", "To do"], ["practised", "Practised"], ["nailed", "Nailed"], ["starred", "Starred"]];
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
            companies: Array.isArray(q.co) ? q.co.map(String) : [],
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
        const month = String(data.month || "");
        const runs = Array.isArray(data.runs) ? data.runs : [];
        // On the first run every question is new, so "new" means something only from the second month on
        const newOn = runs.length > 1;
        const isNew = (q) => newOn && q.month === month;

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
        };
        const savePref = () => writePref({ sec: view.sec, sort: view.sort });

        // Routes: #s=<sec> (rounds), #t=<sec> (tracking), #r=<sec>/<round slug>, #c=<sec>/<id> (practise a coding question)
        function route() {
            const c = /^#c=(main|ai)\/([0-9a-f]{10})$/.exec(location.hash);
            if (c) {
                const q = qs[c[1]].find((x) => x.id === c[2]) || qs[c[1]].find((x) => x.pid === c[2]);
                if (q && q.code) return { page: "practice", sec: c[1], q };
            }
            const m = /^#(s|t|r)=(main|ai)(?:\/([a-z0-9-]+))?$/.exec(location.hash);
            if (!m) return { page: "home", sec: view.sec };
            const r = m[3] ? rounds[m[2]].find((x) => slug(x) === m[3]) : "";
            if (m[1] === "r" && r) return { page: "round", sec: m[2], round: r };
            return { page: m[1] === "t" ? "tracking" : "home", sec: m[2] };
        }
        const go = (hash) => { if (location.hash !== hash) location.hash = hash; else draw(); };

        const wrap = h("div", { class: "qb" });
        out.appendChild(wrap);

        function draw() {
            const rt = route();
            if (rt.sec !== view.sec) { view.sec = rt.sec; view.role = ""; savePref(); }
            ncCache.clear(); // a NeetCode page may have recorded a solve since
            if (rt.page === "practice" && rt.q.nc) { location.replace(rt.q.nc); return; } // the NeetCode page is its home
            if (rt.page === "practice" && practice && practice.q === rt.q && wrap.contains(practice.el)) { practice.marks(); return; }
            leavePractice();
            wrap.textContent = "";
            if (rt.page === "practice") { drawPractice(rt.q); return; }
            if (rt.page === "round") { if (view.at !== rt.round) { view.at = rt.round; view.rq = ""; } drawRound(rt.round); }
            else { drawHome(rt.page); }
        }

        // ── Shared pieces ──────────────────────────────────────────────────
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
        function segSection() {
            return h("div", { class: "qb-seg", role: "group", "aria-label": "Section" },
                Object.keys(SECTIONS).map((s) => h("button", {
                    type: "button", "aria-pressed": String(s === view.sec),
                    onclick: () => { const rt = route(); go("#" + (rt.page === "tracking" ? "t" : "s") + "=" + s); },
                }, SECTIONS[s], h("span", { class: "qb-seg__n", text: fmt(qs[s].length) }))));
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
                        add(coBox, q.companies.map((c) => h("span", { class: "qb-chip qb-chip--co", text: c })));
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
            const src = q.url ? h("a", { class: "qb-act qb-act--src", href: q.url, target: "_blank", rel: "noopener noreferrer", title: "Open where this question came from" }, "Source") : null;

            return h("li", { class: "qb-q" + (s === 2 ? " is-nailed" : s === 1 ? " is-practised" : ""), "data-id": q.id },
                top,
                h("p", { class: "qb-q__t", text: q.title }),
                meta, coBox, roles,
                h("div", { class: "qb-q__act" }, code, mark(1, "Practised"), mark(2, "Nailed"), star, copy, src));
        }
        function refreshCard(li, q, showRound, num) {
            if (!li) return;
            const next = card(q, showRound, num);
            li.replaceWith(next);
            const tally = wrap.querySelector("[data-tally]");
            if (tally && tally.__update) tally.__update();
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
            wrap.appendChild(h("nav", { class: "qb-crumbs", "aria-label": "Question bank" },
                h("a", { href: "#r=" + q.sec + "/" + slug(q.round), text: "← " + q.round }),
                h("span", { class: "qb-crumbs__pn" }, h("a", { href: "#s=" + q.sec, text: SECTIONS[q.sec] }))));
            let k = kept.get(q.pid);
            if (!k) {
                const el = h("div", { class: "qb-pr prose" });
                el.appendChild(h("h1", { class: "qb-pr__t", text: q.title }));
                const marks = h("div", { class: "qb-pr__marks", role: "group", "aria-label": "Your progress" });
                el.appendChild(h("h2", { id: "question", text: "Question" }));
                el.appendChild(h("p", { text: q.title }));
                const lc = LC_URL.exec(q.url);
                const facts = [
                    q.diff ? "Difficulty: " + q.diff + "." : "",
                    lc ? "LeetCode problem: " + lc[1] + "." : "",
                    q.n ? "Asked at " + plural(q.n, "company", "companies") + (monthName(q.asked) ? ", last in " + monthName(q.asked) : "") + "." : "",
                    q.roles.length ? "Roles: " + q.roles.join(", ") + "." : "",
                ].filter(Boolean);
                if (facts.length) el.appendChild(h("p", { class: "qb-pr__facts", text: facts.join(" ") }));
                el.appendChild(h("h2", { id: "my-work", text: "Your work" }));
                el.appendChild(h("p", { class: "qb-note", text: "Your code, approach and the notes you add from the AI help are saved with this question, on every device you sync." }));
                const r = window.__nc && window.__nc.chapter ? window.__nc.chapter(el, "questions", { slug: q.pid, title: q.title }, { practice: true, link: q.url }) : null;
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

        // ── Home: rounds or tracking ───────────────────────────────────────
        function drawHome(page) {
            const list = qs[view.sec];
            const c = counts(list);
            const nNew = list.filter(isNew).length;
            const hero = h("section", { class: "qb-hero" },
                h("h1", { class: "qb-title", text: "Question bank" }),
                h("p", { class: "qb-sub", text: "The most asked interview questions by round, from your company question banks. " + (month ? "Updated " + monthName(month) + (data.source ? ", from the backup of " + dayName(String(data.source).replace(/^\D*/, "")) : "") + "." : "") }),
                segSection());
            const stats = h("div", { class: "qb-stats", "data-tally": "" });
            stats.__update = () => {
                const k = counts(qs[view.sec]);
                stats.textContent = "";
                const tile = (n, l) => h("div", { class: "qb-stat" }, h("span", { class: "qb-stat__n", text: fmt(n) }), h("span", { class: "qb-stat__l", text: l }));
                add(stats, [tile(k.total, "Questions"), tile(rounds[view.sec].length, "Rounds"), tile(k.p, "Practised"), tile(k.n, "Nailed")]);
                if (newOn) stats.appendChild(tile(nNew, "New this month"));
            };
            stats.__update();
            hero.appendChild(stats);
            wrap.appendChild(hero);

            const tabs = h("div", { class: "qb-tabs", role: "group", "aria-label": "View" },
                h("a", { href: "#s=" + view.sec, "aria-current": page === "home" ? "page" : null, text: "Rounds" }),
                h("a", { href: "#t=" + view.sec, "aria-current": page === "tracking" ? "page" : null, text: "Tracking" }));
            wrap.appendChild(tabs);
            if (page === "tracking") { drawTracking(); return; }

            const results = h("div", { class: "qb-results", hidden: true });
            const grid = h("div", { class: "qb-rounds" });
            wrap.appendChild(searchBox("Search every question, company or role", view.q, (v) => { view.q = v; search(); }));
            wrap.appendChild(results);
            wrap.appendChild(grid);
            function search() {
                const words = wordsOf(view.q);
                results.textContent = "";
                results.hidden = !words.length;
                grid.hidden = !!words.length;
                if (!words.length) return;
                const found = list.filter((q) => matches(q, words));
                results.appendChild(h("p", { class: "qb-count", "aria-live": "polite", text: found.length ? plural(found.length, "question") + " match" + (found.length === 1 ? "es" : "") + (found.length > 100 ? ". The first 100 are shown." : ".") : "No question matches. Try fewer words." }));
                results.appendChild(h("ol", { class: "qb-list" }, found.slice(0, 100).map((q) => card(q, true, q.rank))));
            }
            rounds[view.sec].forEach((r) => {
                const inR = list.filter((q) => q.round === r);
                const topN = inR.filter((q) => !q.pick).length, picks = inR.length - topN;
                const k = counts(inR);
                const fresh = inR.filter(isNew).length;
                const aiN = view.sec === "main" ? inR.filter((q) => q.ai && !q.pick).length : 0;
                grid.appendChild(h("a", { class: "qb-round", href: "#r=" + view.sec + "/" + slug(r) },
                    h("span", { class: "qb-round__head" },
                        h("span", { class: "qb-round__name", text: r }),
                        h("span", { class: "qb-round__n", title: picks ? fmt(topN) + " top questions, and " + fmt(picks) + " more picked for single roles" : "", text: fmt(topN) })),
                    bar(k),
                    h("span", { class: "qb-round__meta" },
                        fmt(k.p) + " practised · " + fmt(k.n) + " nailed",
                        fresh ? h("span", { class: "qb-badge qb-badge--new", text: fresh + " new" }) : null,
                        aiN && aiN < topN ? h("span", { class: "qb-round__ai", text: aiN + " AI" }) : null,
                        picks ? h("span", { text: "+" + fmt(picks) + " by role" }) : null)));
            });
            if (view.q) search();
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

            wrap.appendChild(h("nav", { class: "qb-crumbs", "aria-label": "Question bank" },
                h("a", { href: "#s=" + view.sec, text: "← " + SECTIONS[view.sec] }),
                h("span", { class: "qb-crumbs__pn" },
                    prev ? h("a", { href: "#r=" + view.sec + "/" + slug(prev), title: prev, text: "‹ Previous" }) : null,
                    next ? h("a", { href: "#r=" + view.sec + "/" + slug(next), title: next, text: "Next ›" }) : null)));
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
            const seg = h("div", { class: "qb-seg qb-seg--status", role: "group", "aria-label": "Status" },
                STATUS.map(([v, l]) => h("button", { type: "button", "data-st": v, "aria-pressed": String(view.status === v), onclick: () => { view.status = v; seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.st === v))); list(); } }, l)));
            const sort = h("select", { "aria-label": "Sort", onchange: (e) => { view.sort = e.target.value; savePref(); list(); } },
                SORTS.map(([v, l]) => h("option", { value: v, selected: view.sort === v }, l)));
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
                let shown = all.filter((q) => (view.role ? q.roles.includes(view.role) : !q.pick) && (!view.onlyNew || isNew(q)) && matches(q, words) && (
                    view.status === "all" ||
                    (view.status === "todo" && !statusOf(q)) ||
                    (view.status === "practised" && statusOf(q) === 1) ||
                    (view.status === "nailed" && statusOf(q) === 2) ||
                    (view.status === "starred" && starred(q.pid))));
                const by = {
                    best: (a, b) => a.pos - b.pos,
                    companies: (a, b) => b.n - a.n || a.pos - b.pos,
                    recent: (a, b) => String(b.asked).localeCompare(String(a.asked)) || a.pos - b.pos,
                    hard: (a, b) => (DIFF[b.diff] || 0) - (DIFF[a.diff] || 0) || a.pos - b.pos,
                }[view.sort] || ((a, b) => a.pos - b.pos);
                shown = shown.slice().sort(by);
                ol.textContent = "";
                // Numbered by the ranking: the round's own, or the role's when a role is picked
                const byRole = view.role && view.sort === "best" && view.status === "all" && !view.onlyNew && !words.length;
                add(ol, shown.map((q, i) => card(q, false, byRole ? i + 1 : q.rank)));
                const base = view.role ? all.filter((q) => q.roles.includes(view.role)).length : top.length;
                const filtered = shown.length !== base;
                count.textContent = view.role ? (filtered ? "Showing " + fmt(shown.length) + " of the " : "The ") + fmt(base) + " best " + view.role + " questions in this round" : filtered ? "Showing " + fmt(shown.length) + " of " + fmt(base) : "";
                count.hidden = !count.textContent;
                empty.textContent = "";
                empty.hidden = !!shown.length;
                if (!shown.length) add(empty, [h("p", { text: "No question in this round matches these filters." }), h("button", { type: "button", class: "btn btn-ghost", onclick: () => { view.role = ""; view.status = "all"; view.onlyNew = false; view.rq = ""; draw(); } }, "Show every question")]);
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

        const onHash = () => {
            if (!wrap.isConnected) { window.removeEventListener("hashchange", onHash); leavePractice(); return; }
            if (/^#(s|t|r|c)=|^$/.test(location.hash)) { draw(); window.scrollTo(0, 0); }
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
