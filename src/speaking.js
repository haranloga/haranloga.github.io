// Speaking Lab and the language journeys on /locked/speaking/. SPEAKING-LAB.md has the whole
// story; in short:
//
// The two lab scripts are meganotes' own (src/vendor/meganotes/speaking-lab.js and lang-lab.js), copied unchanged by
// `node scripts/speaking-lab.cjs sync`, so a feature added in meganotes arrives here with the next sync. In meganotes
// they talk to its server on this PC ("/api/..."). Here there is no server, so this file answers those requests in the
// browser, with the same answers:
//
//   /api/attack-tree/speaking-lab, lang-lab   saved progress: the encrypted, synced keys speak:lab and speak:lang
//   content/speaking-lab/<file>                 the lesson pages, from the page's own encrypted bundle
//   /api/lang/index, /api/lang/pack/<t>/<m>     the language lessons (made from the Anki decks), from the bundle
//   /api/lang/media/<t>/<id>                    pictures and sounds: /locked/speaking/m/<t>/<id>.bin, decrypted here
//   /api/speaking/analyse                       speech to text: Groq Whisper (__aiTranscribe); the recording is kept in
//                                               this browser only (IndexedDB "speak-audio"), never synced
//   /api/speaking/audio/<id>, delete-audio      that recording
//   /api/speaking/coach, roleplay               feedback and the mock interviewer: the Ask AI chain (__aiStream) with
//                                               meganotes' own instructions (copied from its server.js by the sync)
//   /api/tts/status, /api/tts                   "not here": the lab then reads aloud with the browser's own voice
//
// Never edit the files in src/vendor/meganotes/: change meganotes and sync, or change this file.
(function () {
    "use strict";
    if (window.__renderSpeaking) return;

    const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { "Content-Type": "application/json" } });
    const text = (t, status) => new Response(t, { status: status || 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    const MEDIA_TYPE = { mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp" };
    const TABS = [["speaking-lab", "Speaking Lab"], ["english", "English"], ["sinhala", "Sinhala"], ["chinese", "Chinese"]];

    let B = null; // the decrypted bundle: { md, lang: { index, packs }, media: { track: { id: ext } }, prompts }

    // ── Recordings: this browser only ─────────────────────────────────────
    let dbP = null;
    function db() {
        if (!dbP) dbP = new Promise((ok, no) => {
            const r = indexedDB.open("speak-audio", 1);
            r.onupgradeneeded = () => r.result.createObjectStore("a");
            r.onsuccess = () => ok(r.result);
            r.onerror = () => no(r.error);
        });
        return dbP;
    }
    const idb = (mode, fn) => db().then((d) => new Promise((ok, no) => {
        const t = d.transaction("a", mode), st = t.objectStore("a"), req = fn(st);
        t.oncomplete = () => ok(req && req.result);
        t.onerror = () => no(t.error);
        t.onabort = () => no(t.error);
    }));
    const audioPut = (id, blob) => idb("readwrite", (st) => st.put(blob, id));
    const audioGet = (id) => idb("readonly", (st) => st.get(id)).catch(() => null);
    const audioDel = (id) => idb("readwrite", (st) => st.delete(id)).catch(() => null);
    const okId = (s) => (/^[a-z0-9]{6,40}$/.test(String(s || "")) ? String(s) : null);

    // ── Media: decrypted once per page, kept as blob URLs ─────────────────
    const urls = new Map();
    function mediaUrl(track, id) {
        const k = track + "/" + id;
        if (urls.has(k)) return urls.get(k);
        const ext = B && B.media && B.media[track] && B.media[track][id];
        const p = !ext ? Promise.resolve(null) : window.__lockedBytes("/locked/speaking/m/" + track + "/" + id + ".bin").then((buf) => (buf ? URL.createObjectURL(new Blob([buf], { type: MEDIA_TYPE[ext] || "application/octet-stream" })) : null));
        urls.set(k, p);
        return p;
    }
    const takeUrls = new Map();
    function takeUrl(id) {
        if (takeUrls.has(id)) return takeUrls.get(id);
        const p = audioGet(id).then((b) => (b ? URL.createObjectURL(b) : null));
        takeUrls.set(id, p);
        return p;
    }
    const MEDIA_RE = /^\/api\/lang\/media\/([a-z]{2,20})\/([a-f0-9]{16})$/, TAKE_RE = /^\/api\/speaking\/audio\/([a-z0-9]{6,40})$/;
    const resolveSrc = (src) => {
        let p;
        try { p = new URL(src, location.href).pathname; } catch (e) { return null; }
        let m = MEDIA_RE.exec(p);
        if (m) return mediaUrl(m[1], m[2]);
        m = TAKE_RE.exec(p);
        if (m) return takeUrl(m[1]);
        return null;
    };
    // <img src="/api/lang/media/..."> and <audio src="/api/speaking/audio/..."> written by the lab: given their blob URL
    function fixMedia(root) {
        root.querySelectorAll("img[src^='/api/'], audio[src^='/api/'], source[src^='/api/']").forEach((el) => {
            const src = el.getAttribute("src"), p = resolveSrc(src);
            if (!p) return;
            el.removeAttribute("src");
            el.dataset.spSrc = src;
            p.then((u) => { if (u && el.dataset.spSrc === src) el.src = u; else if (!u && el.tagName === "IMG") el.hidden = true; });
        });
    }
    // new Audio("/api/lang/media/...") plays once the file is decrypted
    const RealAudio = window.Audio;
    function SpAudio(src) {
        const a = new RealAudio();
        const p = src ? resolveSrc(src) : null;
        if (!p) { if (src) a.src = src; return a; }
        const ready = p.then((u) => { if (u) a.src = u; return u; });
        a.play = () => ready.then((u) => (u ? HTMLMediaElement.prototype.play.call(a) : Promise.reject(new Error("no sound"))));
        return a;
    }
    SpAudio.prototype = RealAudio.prototype;

    // ── The AI parts: meganotes' instructions, the Ask AI chain ───────────
    const clip = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
    const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
    const list3 = (v) => (Array.isArray(v) ? v : []).map((x) => str(x, 400)).filter(Boolean).slice(0, 3);
    const scoresOf = (o, keys) => { const out = {}; let any = false; for (const k of keys) { const v = Number(o && o[k]); if (Number.isFinite(v)) { out[k] = Math.max(0, Math.min(100, Math.round(v))); any = true; } } return any ? out : null; };
    const levelOf = (o) => { const c = String((o && o.cefr) || "").toUpperCase().match(/\b(A1|A2|B1|B2|C1|C2)\b/); return c ? { cefr: c[1], note: String((o && o.note) || "").trim().slice(0, 300) } : null; };
    let aiBusy = false;
    async function askJson(system, prompt) {
        if (!window.__aiStream) throw new Error("The AI is not available on this page.");
        const r = await window.__aiStream(system + "\n\n---\n\n" + prompt + "\n\nAnswer with the ONE JSON object only.", { deep: true });
        if (r.msg === "nokey") throw new Error("Add a free Groq or Gemini key first: tap Ask AI on any page and add one.");
        if (r.msg || r.stop) throw new Error(r.msg || "Stopped.");
        const raw = String(r.text || ""), a = raw.indexOf("{"), b = raw.lastIndexOf("}");
        try { if (a >= 0 && b > a) return JSON.parse(raw.slice(a, b + 1)); } catch (e) { /* not the shape asked for */ }
        throw new Error("The AI gave an unreadable answer. Try again.");
    }
    async function coach(body) {
        const t = String((body && body.text) || "").trim().slice(0, 12000);
        if (t.split(/\s+/).length < 8) return json({ error: "There is too little speech in this take to comment on." }, 400);
        const prompt = [
            clip(body.title, 200) ? "Lesson: " + clip(body.title, 200) : "Free practice (no lesson).",
            clip(body.focus, 800) ? "Technique the speaker was practising: " + clip(body.focus, 800) : "",
            clip(body.script, 4000) ? "Sample answer they were working from (they may say it in their own words):\n" + clip(body.script, 4000) : "",
            "Transcript of the take:\n" + t,
        ].filter(Boolean).join("\n\n");
        const out = await askJson(B.prompts.coach, prompt);
        return json({ success: true, coach: {
            summary: str(out.summary, 600), structure: str(out.structure, 600), clearer: str(out.clearer, 6000), next: str(out.next, 400),
            fixes: (Array.isArray(out.fixes) ? out.fixes : []).slice(0, 8).map((f) => ({ said: str(f && f.said, 300), better: str(f && f.better, 300), why: str(f && f.why, 200) })).filter((f) => f.said && f.better),
            scores: scoresOf(out.scores, ["grammar", "vocabulary", "clarity", "structure"]), level: levelOf(out.level),
        } });
    }
    async function roleplay(body) {
        const scenario = clip(body.scenario, 400) || "A first interview for a job";
        const turns = (Array.isArray(body.turns) ? body.turns : []).slice(0, 12).map((t) => ({ q: clip(t && t.q, 1500), a: clip(t && t.a, 4000) })).filter((t) => t.q);
        const finish = !!body.finish, left = Math.max(0, Math.min(12, Number(body.left) || 0));
        if (finish && !turns.some((t) => t.a.split(" ").length >= 3)) return json({ error: "There are no spoken answers to comment on yet." }, 400);
        const talk = turns.map((t, i) => "Question " + (i + 1) + ": " + t.q + "\nAnswer " + (i + 1) + ": " + (t.a || "(no answer was heard)")).join("\n\n");
        const prompt = finish ? "Scenario: " + scenario + "\n\n" + talk
            : "Scenario: " + scenario + "\n\n" + (turns.length ? "The conversation so far:\n" + talk + "\n\n" + (left <= 1 ? "This will be your LAST question: make it a good closing one." : "You have about " + left + " questions left.") : "The conversation is starting now: greet them briefly and ask your first question.");
        const o = await askJson(finish ? B.prompts.rpFeedback : B.prompts.rp, prompt);
        if (finish) return json({ success: true, feedback: { summary: str(o.summary, 800), strengths: list3(o.strengths), improve: list3(o.improve), best: str(o.best, 500), weakest: str(o.weakest, 700), scores: scoresOf(o.scores, ["answers", "structure", "grammar", "vocabulary"]), level: levelOf(o.level) } });
        if (!str(o.question, 600)) return json({ error: "The AI did not ask a question. Try again." }, 500);
        return json({ success: true, react: str(o.react, 400), question: str(o.question, 600) });
    }
    let speakBusy = false;
    async function analyse(u, init) {
        const id = okId(u.searchParams.get("id"));
        if (!id) return json({ error: "No take id" }, 400);
        const blob = init && init.body instanceof Blob ? init.body : new Blob([init && init.body ? init.body : ""], { type: (init && init.headers && (init.headers["Content-Type"] || init.headers["content-type"])) || "audio/webm" });
        if (blob.size < 2000) return json({ error: "The recording is empty" }, 400);
        if (speakBusy) return json({ error: "Another take is being analysed. Try again when it finishes." }, 429);
        speakBusy = true;
        try {
            if (await audioGet(id)) return json({ error: "That take id is already used" }, 409);
            try { await audioPut(id, blob); } catch (e) { /* the take is still analysed; it just can't be played again */ }
            const mine = String(u.searchParams.get("words") || "").replace(/[^\p{L}\p{N} ,.'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 400);
            const model = u.searchParams.get("model");
            if (!window.__aiTranscribe) { await audioDel(id); return json({ error: "Speech to text is not available on this page. Reload it." }, 500); }
            const r = await window.__aiTranscribe(blob, { prompt: (mine ? mine + ". " : "") + B.prompts.filler, big: model === "medium" });
            if (r.msg) { await audioDel(id); return json({ error: r.msg === "nokey" ? "Add a free Groq key first: tap Ask AI on any page and add one." : r.msg }, 500); }
            return json({ success: true, id, text: r.text, words: r.words, duration: r.duration, model: r.model });
        } finally { speakBusy = false; }
    }

    // ── Saved progress ─────────────────────────────────────────────────────
    const STATE = { "speaking-lab": "lab", "lang-lab": "lang" };
    async function state(name, init) {
        if (!init || !init.method || init.method === "GET") {
            const r = await window.__speakStore.get(name);
            return r.ok ? json(r.data || {}) : json({ error: "Your saved progress could not be opened (locked, or saved under another password)." }, 503);
        }
        let body;
        try { body = JSON.parse(String(init.body || "")); } catch (e) { return json({ error: "Not saved: unreadable" }, 400); }
        return (await window.__speakStore.set(name, body)) ? json({ success: true }) : json({ error: "Not saved. Unlock the library and try again." }, 503);
    }

    // ── The requests the lab makes ─────────────────────────────────────────
    async function answer(u, init) {
        const p = u.pathname, method = (init && init.method) || "GET";
        let m;
        if ((m = /^\/api\/attack-tree\/(speaking-lab|lang-lab)$/.exec(p))) return state(STATE[m[1]], init);
        if ((m = /\/content\/speaking-lab\/([a-z0-9._-]+)$/.exec(p))) return B.md[m[1]] != null ? text(B.md[m[1]]) : text("", 404);
        if (p === "/api/lang/index") return json({ success: true, tracks: (B.lang.index && B.lang.index.tracks) || {} });
        if ((m = /^\/api\/lang\/pack\/([a-z]{2,20})\/(\d{1,3})$/.exec(p))) { const k = B.lang.packs[m[1]] && B.lang.packs[m[1]][m[2]]; return k ? json(k) : json({ error: "That month has not been added to the site yet." }, 404); }
        if ((m = MEDIA_RE.exec(p))) { const u2 = await mediaUrl(m[1], m[2]); return u2 ? fetchReal(u2) : new Response("", { status: 404 }); }
        if (p === "/api/tts/status") return json({ success: true, available: false });
        if (p === "/api/tts") return json({ error: "The natural voice runs on the PC only. The browser's voice reads it here." }, 503);
        if (p === "/api/speaking/analyse" && method === "POST") return analyse(u, init);
        if ((m = TAKE_RE.exec(p))) { const b = await audioGet(m[1]); return b ? new Response(b, { headers: { "Content-Type": b.type || "audio/webm" } }) : json({ error: "The recording of this take is not on this device" }, 404); }
        if (p === "/api/speaking/delete-audio") { let id = null; try { id = okId(JSON.parse(String(init.body || "{}")).id); } catch (e) { id = null; } if (!id) return json({ error: "No take id" }, 400); const had = !!(await audioGet(id)); await audioDel(id); return json({ success: true, removed: had }); }
        if (p === "/api/speaking/coach" || p === "/api/speaking/roleplay") {
            if (aiBusy) return json({ error: "The AI is still answering the last request. Try again when it finishes." }, 429);
            aiBusy = true;
            try { const body = JSON.parse(String((init && init.body) || "{}")) || {}; return await (p.endsWith("coach") ? coach(body) : roleplay(body)); }
            catch (e) { return json({ error: (e && e.message) || "The AI could not answer" }, 500); }
            finally { aiBusy = false; }
        }
        if (p.startsWith("/api/")) return json({ error: "Not available on the website" }, 404);
        return null;
    }
    const realFetch = window.fetch.bind(window);
    const fetchReal = (u) => realFetch(u);
    function ours(url) {
        let u;
        try { u = new URL(url, location.href); } catch (e) { return null; }
        if (u.origin !== location.origin) return null;
        return u.pathname.startsWith("/api/") || /\/content\/speaking-lab\//.test(u.pathname) ? u : null;
    }

    // ── The page ───────────────────────────────────────────────────────────
    function el(tag, attrs, kids) {
        const e = document.createElement(tag);
        Object.keys(attrs || {}).forEach((k) => { if (attrs[k] != null) e.setAttribute(k, attrs[k]); });
        (kids || []).forEach((k) => e.append(k));
        return e;
    }
    function loadScript(src) {
        return new Promise((ok, no) => {
            const had = document.querySelector('script[data-sp="' + src + '"]');
            if (had) { // fetched early by the locked page (study.js jsEarly), maybe still on its way
                if (had.dataset.bad) return no();
                if (had.dataset.ok || !had.dataset.early) return ok();
                had.addEventListener("load", () => ok(), { once: true });
                had.addEventListener("error", () => no(), { once: true });
                return;
            }
            const me = document.querySelector('script[src*="/components.js"]');
            const v = me && me.src.indexOf("?") > 0 ? me.src.slice(me.src.indexOf("?")) : "";
            const s = document.createElement("script");
            s.src = src + v;
            s.dataset.sp = src;
            s.onload = ok;
            s.onerror = no;
            document.head.appendChild(s);
        });
    }

    window.__renderSpeaking = function (out, raw, root) {
        try { B = JSON.parse(raw); } catch (e) { B = null; }
        out.textContent = "";
        if (!B || !B.md || !B.lang || !B.prompts) { out.append(el("p", null, ["The Speaking Lab could not be read. Build it again with scripts/speaking-lab.cjs."])); return; }
        B.lang.packs = B.lang.packs || {};
        B.media = B.media || {};
        if (root) root.classList.add("is-speaking");
        if (!document.prerendering) try { localStorage.setItem("sp-there", "1"); } catch (e) { /* blocked */ } // the bank's switch shows Speaking Lab at once

        // What the lab scripts expect from meganotes' app
        window.fetch = function (input, init) {
            const u = ours(typeof input === "string" ? input : input && input.url);
            if (!u) return realFetch(input, init);
            return answer(u, init || (typeof input === "object" ? { method: input.method } : undefined)).then((r) => r || realFetch(input, init));
        };
        window.Audio = SpAudio;
        window.loadWidgetState = async (url) => {
            const m = /\/api\/attack-tree\/(speaking-lab|lang-lab)$/.exec(String(url || ""));
            if (!m) return { ok: false, data: null };
            return window.__speakStore.get(STATE[m[1]]);
        };
        window.showToast = (msg) => { if (window.__toast) window.__toast(msg); };
        window.appConfirm = (msg, o) => {
            o = o || {};
            return window.__askYes ? window.__askYes({ title: o.title || "Are you sure?", text: msg || "", ok: o.confirmLabel || "Delete", danger: o.danger !== false }).then((x) => !!x) : Promise.resolve(window.confirm(msg));
        };
        window.showWidgetLoadError = (box, retry) => {
            box.textContent = "";
            const b = el("button", { type: "button", class: "btn" }, ["Try again"]);
            b.addEventListener("click", () => { if (typeof retry === "function") retry(); else location.reload(); });
            box.append(el("div", { class: "sp-err" }, [el("p", null, ["Your saved progress could not be opened, so nothing is shown (an empty lab could be saved over it). Unlock the library, then try again."]), b]));
        };

        const nav = el("nav", { class: "sp-tabs", "aria-label": "Speaking Lab" });
        const stage = el("div", { class: "sp-stage" });
        const note = el("p", { class: "sp-note" });
        // The question bank's section switch, with Speaking Lab on: the bank and the lab read as one place (src/qbank.js
        // segSection). Its counts are the ones the bank last showed on this device.
        let segN = {};
        try { segN = JSON.parse(localStorage.getItem("qb-seg-n") || "{}") || {}; } catch (e) { segN = {}; }
        const segOne = (href, label, n, cls) => el("a", { href, class: cls || null }, [label, el("span", { class: "qb-seg__n" }, [n > 0 ? Number(n).toLocaleString() : ""])]);
        const seg = el("div", { class: "qb-seg sp-seg", role: "group", "aria-label": "Section" }, [
            segOne("/locked/questions/#s=main", "All rounds", segN.main, "pr-tab"), // opened ahead of time (study.js __warmTabs)
            segOne("/locked/questions/#s=ai", "AI engineer", segN.ai),
            el("a", { class: "qb-seg__sp", href: "#speaking-lab", "aria-current": "page" }, [el("span", { "aria-hidden": "true" }, ["🎙"]), "Speaking Lab"]),
        ]);
        // The trail (window.__crumbs, study.js): Library › Question bank › Speaking Lab, one back button on phones
        const crumbs = window.__crumbs ? window.__crumbs([{ t: "Library", href: "/locked/" }, { t: "Question bank", href: "/locked/questions/" }, { t: "Speaking Lab" }])
            : el("nav", { class: "bk-crumbs", "aria-label": "Breadcrumb" }, [el("a", { href: "/locked/questions/" }, ["Question bank"])]);
        out.append(crumbs, seg, nav, note, stage);
        TABS.forEach(([id, label]) => nav.append(el("a", { href: "#" + id, "data-tab": id }, [label])));
        // The Ask AI keys and calls (__aiStream, __aiTranscribe) are set up by the page notes code (study.js
        // __highlights). It gets an empty hidden box, so the lab's own screens are not made highlightable.
        if (window.__highlights && !window.__aiStream) { const aiBox = el("div", { hidden: "", "data-sp-ai": "" }); out.append(aiBox); try { window.__highlights(aiBox, { path: "/locked/speaking/" }); } catch (e) { /* the lab still works; only the AI parts say they are not available */ } }

        const view = () => { const h = location.hash.replace(/^#/, "").replace(/^speaking-lab\//, ""); return TABS.some((t) => t[0] === h) ? h : "speaking-lab"; };
        const draw = () => {
            const v = view();
            nav.querySelectorAll("a").forEach((a) => { if (a.dataset.tab === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
            const track = v === "speaking-lab" ? "" : v;
            const months = track && B.lang.index && B.lang.index.tracks && B.lang.index.tracks[track] ? Object.keys(B.lang.index.tracks[track].months || {}).length : 0;
            note.textContent = track ? (months ? "Lessons from your Anki decks. Progress is saved with your notes and synced." : "No month of " + v + " has been added yet.") : "Record an answer and see how it sounded. Recordings stay on this device; scores and feedback are saved with your notes.";
            stage.textContent = "";
            stage.append(track ? el("div", { class: "ll-app", "data-track": track }) : el("div", { class: "sl-app" }));
            document.title = TABS.find((t) => t[0] === v)[1] + " · Speaking Lab";
            // meganotes' lang-lab.js looks for new boxes when its app says a page loaded (speaking-lab.js watches by itself)
            window.dispatchEvent(new CustomEvent("page:loaded", { detail: { sectionId: v, title: document.title } }));
            if (window.__recent) window.__recent.note({ u: location.pathname + "#" + v, n: TABS.find((t) => t[0] === v)[1], w: "Speaking Lab", k: "page" });
        };
        // ── Pen and Paper: each screen of the lab is a page of its own ──
        // The lab changes screens without changing the address (the journey, a day's part, a take, a card), so one pen
        // for the whole page showed what you wrote on one screen on every other. Instead each screen gets its own ink key,
        // named from what the screen shows: /locked/speaking/<tab>/<screen>/. The Speaking Lab journey's first month keeps
        // the page's own key (/locked/speaking/), where ink written before this change was saved. The Paper tab keeps one
        // set of sheets per tab. (The question bank does the same per answer: src/qbank.js penFor.)
        let lastOpen = ""; // the take opened last: its result screen gets its own key
        stage.addEventListener("click", (e) => { const o = e.target.closest && e.target.closest("[data-open]"); if (o) lastOpen = o.getAttribute("data-open") || ""; }, true);
        const txt = (s) => { const e = stage.querySelector(s); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; };
        const hash = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = (Math.imul(x, 33) ^ s.charCodeAt(i)) >>> 0; return x.toString(36); };
        const on = (s) => { const e = stage.querySelector(s); return e ? e.getAttribute(s.replace(/^\[([a-z-]+)\].*$/, "$1")) || "" : ""; };
        // null while the lab is still opening (nothing to write on yet)
        function screenKey() {
            const v = view();
            if (v === "speaking-lab") {
                if (!stage.querySelector(".sl-top")) return null;
                const tab = stage.querySelector(".sl-tabs .on");
                if (tab) {
                    if (tab.getAttribute("data-go") !== "home") return "speaking-lab/" + (tab.getAttribute("data-go") || "x");
                    const first = stage.querySelector("[data-track]"), tr = on("[data-track].on"), m = on("[data-month].on");
                    return (!tr || !first || tr === first.getAttribute("data-track")) && (!m || m === "1") ? "" : "speaking-lab/home-" + hash(tr + "|" + m);
                }
                if (stage.querySelector(".sl-res")) return "speaking-lab/take-" + hash(lastOpen || txt(".sl-band") + "|" + txt(".sl-h"));
                const pill = stage.querySelector(".sl-pill.on[data-lesson]");
                if (pill && pill.getAttribute("data-lesson")) return "speaking-lab/" + hash(pill.getAttribute("data-lesson"));
                if (stage.querySelector(".sl-rev")) return "speaking-lab/" + hash("review|" + txt(".sl-band .k"));
                return "speaking-lab/" + hash(txt(".sl-band .k") + "|" + txt(".sl-band b") + "|" + txt(".sl-card h3"));
            }
            const ll = stage.querySelector(".ll-app > .ll");
            if (!ll || (ll.children.length === 1 && ll.querySelector(":scope > .ll-empty") && /^Loading/.test(txt(".ll-empty")))) return null;
            if (!stage.querySelector('[data-go="home"]')) { const m = on("[data-month].on"); return v + (m && m !== "1" ? "/m" + m : ""); }
            return v + "/" + hash(txt(".ll-band .k") + "|" + txt(".ll-band b") + "|" + txt(".ll-band .n"));
        }
        let pen = null, penKey;
        const rough = window.__rough ? window.__rough(stage, { path: "/locked/speaking/" }) : null;
        function penFor() {
            if (!out.isConnected) return;
            const k = screenKey();
            if (k === null || (k === penKey && pen)) return;
            penKey = k;
            if (pen) { try { pen.cleanup(); } catch (e) { /* gone */ } pen = null; }
            if (window.__ink) pen = window.__ink(stage, { path: "/locked/speaking/" + (k ? k + "/" : ""), main: true });
            if (rough) rough.setPath("/locked/speaking/" + (view() === "speaking-lab" ? "" : view() + "/"));
        }
        let penT = 0;
        new MutationObserver(() => { fixMedia(stage); clearTimeout(penT); penT = setTimeout(penFor, 80); }).observe(stage, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "class"] });
        // Moves between the lab's tabs and screens slide like page changes (window.__viewSwap, components.js): a tab to the
        // right comes in from the right, Back and Home slide the other way. The lab's own screens change without the
        // address, so a tap on one of its way-finding buttons is held for a frame while the old screen is pictured, then
        // given back to the lab (its own handlers run as they always do). Taps on anything inside such a row (delete,
        // play, say) are left alone.
        const tabIx = (v) => TABS.findIndex((t) => t[0] === v);
        let shownTab = view();
        const onHash = () => {
            if (!out.isConnected) { window.removeEventListener("hashchange", onHash); return; }
            if (!(/^#(speaking-lab|english|sinhala|chinese)/.test(location.hash) || !location.hash)) return;
            const v = view(), was = shownTab;
            shownTab = v;
            if (v === was || !window.__viewSwap) { draw(); window.scrollTo(0, 0); return; }
            window.__viewSwap(draw, { dir: window.__viewSwap.dir() || (tabIx(v) > tabIx(was) ? "next" : "prev"), root: stage });
        };
        const NAVS = "[data-go], [data-lesson], [data-track], [data-month], [data-day], [data-open]";
        let replaying = false;
        stage.addEventListener("click", (e) => {
            if (replaying || !e.isTrusted || !window.__viewSwap || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            const t = e.target.closest && e.target.closest(NAVS);
            if (!t || !stage.contains(t)) return;
            const inner = e.target.closest("button, a, input, select, textarea, [data-del], [data-au], [data-say], [data-snd]");
            if (inner && inner !== t && t.contains(inner)) return;
            if (document.documentElement.classList.contains("ink-on")) return; // the pen is out: taps write
            e.preventDefault();
            e.stopImmediatePropagation();
            const g = t.getAttribute("data-go");
            const dir = g === "home" ? "prev" : t.matches("[data-track], [data-month]") ? "swap" : "next";
            window.__viewSwap(() => { replaying = true; try { t.click(); } finally { replaying = false; } }, { dir, scroll: false, root: stage });
        }, true);
        window.addEventListener("hashchange", onHash);
        // Locking the library forgets the decrypted media
        window.addEventListener("pagehide", () => { urls.forEach((p) => p.then((u) => u && URL.revokeObjectURL(u))); takeUrls.forEach((p) => p.then((u) => u && URL.revokeObjectURL(u))); });

        draw();
        Promise.all([loadScript("/vendor/meganotes/speaking-lab.js"), loadScript("/vendor/meganotes/lang-lab.js")])
            .then(() => { try { performance.mark("sp:scripts"); } catch (e) { /* old browser */ } window.dispatchEvent(new CustomEvent("page:loaded", { detail: { sectionId: view() } })); })
            .catch(() => { stage.textContent = "The Speaking Lab could not load. Check the connection and reload the page."; });
    };
})();
