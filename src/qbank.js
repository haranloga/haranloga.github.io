// The interview question bank page (/locked/questions/). components.js loads
// this file only on that page, after the page is unlocked, and calls
// window.__renderQuestions(out, json, root) with the JSON that
// scripts/question-bank.cjs locked into it (see QUESTION-BANK.md).
//
// Everything is built with DOM calls and textContent: question text, company
// and role names never go through innerHTML. Your progress (practised, nailed,
// starred) is kept by id in "qb:state" through LS, so backup and sync carry it.
// Choices about the view (section, sort) are device-only, in "qb-prefs".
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
        const status = (id) => (state.p[id] && +state.p[id][0]) || 0;
        const starred = (id) => !!(state.p[id] && state.p[id][2]);
        function setStatus(id, s, star) {
            const cur = state.p[id] || [0, 0, 0];
            state.p[id] = [s == null ? +cur[0] || 0 : s, Date.now(), star == null ? (cur[2] ? 1 : 0) : (star ? 1 : 0)];
            write(STATE_KEY, state);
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

        // Routes: #s=<sec> (rounds), #t=<sec> (tracking), #r=<sec>/<round slug>
        function route() {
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
            wrap.textContent = "";
            if (rt.page === "round") { if (view.at !== rt.round) { view.at = rt.round; view.rq = ""; } drawRound(rt.round); }
            else { drawHome(rt.page); }
        }

        // ── Shared pieces ──────────────────────────────────────────────────
        function counts(list) {
            let p = 0, n = 0;
            list.forEach((q) => { const s = status(q.pid); if (s === 2) n++; else if (s === 1) p++; });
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
        function card(q, showRound, num) {
            const s = status(q.pid);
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
                onclick: (e) => { setStatus(q.pid, status(q.pid) === val ? 0 : val); refreshCard(e.currentTarget.closest(".qb-q"), q, showRound, num); },
            }, label);
            const star = h("button", {
                type: "button", class: "qb-act qb-act--star", "aria-pressed": String(starred(q.pid)), "aria-label": starred(q.pid) ? "Unstar" : "Star", title: starred(q.pid) ? "Unstar" : "Star to come back to it",
                onclick: (e) => { setStatus(q.pid, null, !starred(q.pid)); refreshCard(e.currentTarget.closest(".qb-q"), q, showRound, num); },
            }, "★");
            const copy = h("button", {
                type: "button", class: "qb-act", title: "Copy the question",
                onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(q.title).then(() => toast("Question copied"), () => toast("Copy did not work here")); },
            }, "Copy");
            const src = q.url ? h("a", { class: "qb-act qb-act--src", href: q.url, target: "_blank", rel: "noopener noreferrer", title: "Open where this question came from" }, "Source") : null;

            return h("li", { class: "qb-q" + (s === 2 ? " is-nailed" : s === 1 ? " is-practised" : ""), "data-id": q.id },
                top,
                h("p", { class: "qb-q__t", text: q.title }),
                meta, coBox, roles,
                h("div", { class: "qb-q__act" }, mark(1, "Practised"), mark(2, "Nailed"), star, copy, src));
        }
        function refreshCard(li, q, showRound, num) {
            if (!li) return;
            const next = card(q, showRound, num);
            li.replaceWith(next);
            const tally = wrap.querySelector("[data-tally]");
            if (tally && tally.__update) tally.__update();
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
                    (view.status === "todo" && !status(q.pid)) ||
                    (view.status === "practised" && status(q.pid) === 1) ||
                    (view.status === "nailed" && status(q.pid) === 2) ||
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
            if (!wrap.isConnected) { window.removeEventListener("hashchange", onHash); return; }
            if (/^#(s|t|r)=|^$/.test(location.hash)) { draw(); window.scrollTo(0, 0); }
        };
        window.addEventListener("hashchange", onHash);
        // Progress changed in another tab or by sync: redraw the numbers and cards
        if (typeof LS !== "undefined" && LS && LS.watch) {
            const unw = LS.watch((k, remote) => {
                if (!wrap.isConnected) { if (unw) unw(); return; }
                if (k !== STATE_KEY || !remote) return;
                const s = read(STATE_KEY, null);
                if (s && s.p) { state = s; if (!wrap.contains(document.activeElement) || document.activeElement === document.body) draw(); }
            });
        }
        draw();
    };
})();
