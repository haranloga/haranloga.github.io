/* Language journeys (Speaking Lab section → English / Sinhala / Chinese). 2026-11-14.
   <div class="ll-app" data-track="english|sinhala|chinese"></div>

   The lessons come from the user's Anki decks: tools/lang-import/import_month.py turns one month into a lesson pack
   (data/lang/<track>/m<N>.json) and copies its pictures and sounds (data/lang/media). Those stay on this PC and are
   read through /api/lang/*. This page never writes them.
   A month = 4 weeks; days 1 to 6 are lessons (Learn the cards, then a Quiz), day 7 reviews the week.
   Progress is the state blob "lang-lab": { tracks: { <track>: { days: { "m.w.d": { best, last, n, at } }, weak: [card ids] } } }.
   Every open copy of the app holds the whole blob, so a save first reads the newest blob and merges this page's
   track into it (never a blind overwrite: see RUNBOOK "state blob no-store"). */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, kind) => (window.showToast ? window.showToast(m, { kind: kind || "success" }) : console.log(m));
  const STATE_URL = "/api/attack-tree/lang-lab";
  const HUES = ["#8b5cf6", "#3b82f6", "#06b6d4", "#10b981", "#84cc16", "#f59e0b", "#f97316", "#ec4899"];
  const TRACKS = {
    english: { ic: "Aa", c1: "#3b82f6", c2: "#06b6d4", sub: "Words, grammar, idioms and business phrasal verbs", tts: "en" },
    sinhala: { ic: "සි", c1: "#f59e0b", c2: "#ef4444", sub: "Core words and everyday phrases", big: true },
    chinese: { ic: "中", c1: "#ef4444", c2: "#f97316", sub: "HSK words with a sentence, a picture and sound", big: true, tts: "zh" },
  };
  const KIND = { word: "Word", phrase: "Phrase", idiom: "Idiom", grammar: "Grammar" };
  const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const fmt = (s) => esc(s).replace(/\{b\}/g, "<b>").replace(/\{\/b\}/g, "</b>");
  const plain = (s) => String(s || "").replace(/\{\/?b\}/g, "");
  const starsOf = (p) => (p == null ? 0 : p >= 90 ? 3 : p >= 70 ? 2 : 1);
  const starsHtml = (n) => `<span class="ll-stars">${"★".repeat(n)}<i>${"★".repeat(3 - n)}</i></span>`;
  // a grammar card: "Tom{{c1::'s learning}} to play" → the text around the gaps, and the answers
  const cloze = (c) => { const ans = []; const parts = String(c.cloze || "").split(/\{\{c\d+::(.*?)(?:::[^}]*)?\}\}/); const text = []; parts.forEach((p, i) => { if (i % 2) ans.push(plain(p).trim()); else text.push(p); }); return { text, ans }; };
  const clozeMc = (c) => { const k = cloze(c); const ch = (c.choices || []).map((x) => x.trim()); return k.ans.length === 1 && ch.length >= 2 && ch.includes(k.ans[0]) ? { ...k, ch } : null; };

  function injectStyles() {
    if (document.getElementById("ll-css")) return;
    const st = document.createElement("style");
    st.id = "ll-css";
    st.textContent = `
      .main-inner:has(.ll-app) { max-width: 980px; }
      body:has(#content .ll-app) #contentHeader, body:has(#content .ll-app) #prevNextNav, #content:has(> .ll-app) > h1 { display: none !important; }
      .ll { --g: #22c55e; --a: #f59e0b; --r: #ef4444; display: flex; flex-direction: column; gap: 14px; font-size: 13.5px; color: var(--text); container: ll / inline-size; padding-bottom: 72px; }
      .ll button { font: inherit; }
      .ll-hero { display: flex; align-items: center; gap: 14px; padding: 16px 18px; border-radius: 18px; color: #fff; background: linear-gradient(120deg, var(--c1), var(--c2)); box-shadow: 0 10px 30px color-mix(in srgb, var(--c1) 30%, transparent); }
      .ll-hero .ic { width: 54px; height: 54px; flex: none; border-radius: 16px; display: grid; place-items: center; font-size: 26px; font-weight: 800; background: rgba(255,255,255,.2); }
      .ll-hero b { display: block; font-size: 21px; letter-spacing: -.02em; }
      .ll-hero span { font-size: 12.5px; opacity: .9; }
      .ll-hero .bar { height: 7px; border-radius: 999px; background: rgba(255,255,255,.25); margin-top: 7px; overflow: hidden; width: min(100%, 360px); }
      .ll-hero .bar i { display: block; height: 100%; background: #fff; border-radius: 999px; }
      .ll-sp { flex: 1; }
      .ll-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
      .ll-stat { border-radius: 16px; padding: 12px 14px; display: flex; align-items: center; gap: 12px; min-width: 0; border: 1px solid color-mix(in srgb, var(--c) 35%, var(--border)); background: linear-gradient(135deg, color-mix(in srgb, var(--c) 12%, var(--surface)), var(--surface) 70%); }
      .ll-stat .ic { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; font-size: 18px; flex: none; background: color-mix(in srgb, var(--c) 22%, var(--surface-2)); }
      .ll-stat b { display: block; font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; }
      .ll-stat span { color: var(--text-faint); font-size: 12px; }
      .ll-next { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 14px; align-items: center; text-align: left; color: var(--text); cursor: pointer; padding: 14px 18px; border-radius: 18px; border: 1.5px solid var(--c1); background: linear-gradient(120deg, color-mix(in srgb, var(--c1) 22%, var(--surface)), color-mix(in srgb, var(--c2) 12%, var(--surface))); }
      .ll-next:hover { transform: translateY(-1px); }
      .ll-next .k { font-size: 11px; letter-spacing: .09em; text-transform: uppercase; font-weight: 700; color: var(--c1); }
      .ll-next b { grid-column: 1; font-size: 18px; letter-spacing: -.01em; }
      .ll-next .s { grid-column: 1; font-size: 12.5px; color: var(--text-dim); }
      .ll-next .btn { grid-column: 2; grid-row: 1 / span 3; color: #fff; font-weight: 800; padding: 10px 18px; border-radius: 999px; background: linear-gradient(120deg, var(--c1), var(--c2)); white-space: nowrap; }
      .ll-months { display: flex; gap: 8px; flex-wrap: wrap; }
      .ll-months button { font-size: 12.5px; font-weight: 700; color: var(--text-dim); background: var(--surface); border: 1px solid var(--border); border-radius: 999px; padding: 7px 14px; cursor: pointer; display: inline-flex; gap: 8px; align-items: center; }
      .ll-months button span { font-weight: 600; font-size: 11.5px; opacity: .75; }
      .ll-months button.on { color: #fff; border-color: transparent; background: linear-gradient(120deg, var(--c1), var(--c2)); }
      .ll-week { border-radius: 18px; border: 1px solid color-mix(in srgb, var(--h) 38%, var(--border)); background: linear-gradient(180deg, color-mix(in srgb, var(--h) 13%, var(--surface)), var(--surface) 62%); padding: 12px 14px 14px; min-width: 0; }
      .ll-week .wh { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .ll-week .wn { font-size: 10.5px; font-weight: 800; letter-spacing: .1em; color: #fff; background: var(--h); padding: 4px 9px; border-radius: 999px; }
      .ll-week .wh b { font-size: 14px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 62%; }
      .ll-week .wc { font-size: 12px; font-weight: 700; color: var(--h); font-variant-numeric: tabular-nums; }
      .ll-path { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; margin-top: 22px; }
      .ll-node { position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; color: var(--text); background: none; border: 0; padding: 0 2px; cursor: pointer; min-width: 0; }
      .ll-node:nth-child(even) { margin-top: 14px; }
      .ll-node::before { content: ""; position: absolute; top: 25px; right: 50%; width: 100%; height: 4px; border-radius: 4px; background: color-mix(in srgb, var(--h) 22%, var(--surface-2)); transform: rotate(-9deg); }
      .ll-node:nth-child(even)::before { transform: rotate(9deg); top: 18px; }
      .ll-node:first-child::before { display: none; }
      .ll-node.done::before { background: var(--h); }
      .ll-node .dot { position: relative; z-index: 1; width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 18px; color: var(--h); background: var(--surface); border: 3px solid color-mix(in srgb, var(--h) 60%, var(--border)); box-shadow: 0 4px 0 color-mix(in srgb, var(--h) 30%, transparent); transition: transform .12s; }
      .ll-node:hover:not(:disabled) .dot { transform: translateY(-2px) scale(1.05); }
      .ll-node.done .dot { color: #fff; border-color: transparent; background: linear-gradient(145deg, color-mix(in srgb, var(--h) 78%, #fff), var(--h)); box-shadow: 0 4px 0 color-mix(in srgb, var(--h) 55%, #000); }
      .ll-node.review .dot { font-size: 22px; border-style: dashed; }
      .ll-node.review.done .dot { border-style: solid; background: linear-gradient(145deg, #fde047, #f59e0b); box-shadow: 0 4px 0 #b45309; }
      .ll-node.review:not(.done) .dot { filter: grayscale(.7); }
      .ll-node.soon { cursor: default; opacity: .45; }
      .ll-node.cur .dot { border-color: var(--h); box-shadow: 0 0 0 5px color-mix(in srgb, var(--h) 26%, transparent); animation: ll-bob 1.6s ease-in-out infinite; }
      @keyframes ll-bob { 50% { transform: translateY(-4px); } }
      .ll-node .go { position: absolute; z-index: 2; top: -19px; font-size: 9.5px; font-weight: 800; letter-spacing: .08em; color: #fff; background: var(--h); padding: 3px 7px; border-radius: 7px; }
      .ll-node .st { height: 14px; font-size: 11px; font-weight: 700; color: var(--text-faint); }
      .ll-stars { color: #facc15; letter-spacing: 1px; } .ll-stars i { font-style: normal; color: color-mix(in srgb, var(--text) 18%, transparent); }
      .ll-node .lb { font-size: 11.5px; line-height: 1.25; color: var(--text-dim); text-align: center; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: break-word; }
      .ll-node.cur .lb, .ll-node.done .lb { color: var(--text); font-weight: 600; }
      .ll-empty { padding: 22px; border-radius: 16px; border: 1px dashed var(--border); color: var(--text-dim); line-height: 1.6; }
      .ll-empty code { background: var(--surface-2); padding: 2px 6px; border-radius: 6px; }
      /* lesson */
      .ll-top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .ll-pill { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600; border: 1px solid var(--border); background: var(--surface); color: var(--text); padding: 7px 14px; border-radius: 999px; cursor: pointer; }
      .ll-pill:hover:not(:disabled) { border-color: var(--h, var(--accent)); }
      .ll-pill:disabled { opacity: .45; cursor: default; }
      .ll-pill.on { color: var(--h); border-color: var(--h); }
      .ll-pill.primary { color: #fff; border-color: transparent; background: linear-gradient(120deg, var(--h), color-mix(in srgb, var(--h) 55%, #ec4899)); font-weight: 800; padding: 9px 20px; }
      .ll-band { border-radius: 14px; padding: 11px 16px; color: #fff; background: linear-gradient(120deg, var(--h), color-mix(in srgb, var(--h) 55%, #ec4899)); display: flex; align-items: center; gap: 12px; }
      .ll-band .k { display: block; font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; font-weight: 700; opacity: .88; }
      .ll-band b { font-size: 17px; }
      .ll-band .n { font-weight: 800; font-variant-numeric: tabular-nums; background: rgba(255,255,255,.2); padding: 4px 10px; border-radius: 999px; font-size: 12.5px; white-space: nowrap; }
      .ll-prog { height: 8px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
      .ll-prog i { display: block; height: 100%; border-radius: 999px; background: var(--h); transition: width .25s; }
      .ll-card { border-radius: 20px; border: 1px solid color-mix(in srgb, var(--h) 35%, var(--border)); background: var(--surface); padding: 22px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-height: 300px; align-content: start; }
      .ll-card.pic { grid-template-columns: minmax(0, 260px) minmax(0, 1fr); column-gap: 22px; }
      .ll-card img.p { width: 100%; max-height: 300px; object-fit: contain; border-radius: 14px; background: #fff; grid-row: 1 / span 8; align-self: start; }
      .ll-card > * { min-width: 0; }
      .ll-kind { justify-self: start; font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; font-weight: 800; color: var(--h); background: color-mix(in srgb, var(--h) 14%, transparent); padding: 3px 9px; border-radius: 999px; }
      .ll-front { font-size: 34px; font-weight: 700; letter-spacing: -.02em; line-height: 1.2; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .ll-front.big { font-size: 54px; font-weight: 600; letter-spacing: 0; }
      .ll-sub { font-size: 16px; color: var(--text-dim); margin-top: -6px; }
      .ll-sub em { font-style: normal; font-size: 12px; color: var(--text-faint); border: 1px solid var(--border); border-radius: 999px; padding: 1px 8px; margin-left: 8px; }
      .ll-back { font-size: 18px; line-height: 1.5; padding: 10px 14px; border-radius: 12px; background: color-mix(in srgb, var(--h) 10%, var(--bg)); border-left: 4px solid var(--h); }
      .ll-ex { font-size: 15.5px; line-height: 1.65; color: color-mix(in srgb, var(--text) 92%, transparent); padding: 10px 14px; border-radius: 12px; background: var(--bg); border: 1px solid var(--border-soft); }
      .ll-ex b { color: var(--h); }
      .ll-ex small { display: block; color: var(--text-faint); font-size: 13px; }
      .ll-ex > div + div { margin-top: 6px; }
      .ll-au { flex: none; width: 38px; height: 38px; border-radius: 50%; border: 0; cursor: pointer; display: inline-grid; place-items: center; font-size: 16px; color: #fff; background: linear-gradient(145deg, color-mix(in srgb, var(--h) 75%, #fff), var(--h)); vertical-align: middle; }
      .ll-au.sm { width: 28px; height: 28px; font-size: 12px; margin-left: 6px; }
      .ll-au:hover { transform: scale(1.08); }
      .ll-rub { color: var(--text-dim); font-size: 13.5px; }
      .ll-cloze { font-size: 21px; line-height: 1.7; }
      .ll-gap { display: inline-block; min-width: 70px; text-align: center; border-bottom: 3px solid var(--h); padding: 0 8px; margin: 0 3px; font-weight: 700; color: var(--h); }
      .ll-gap.ok { color: var(--g); border-color: var(--g); } .ll-gap.no { color: var(--r); border-color: var(--r); }
      .ll-opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .ll-opt { text-align: left; font-size: 16px; line-height: 1.4; color: var(--text); background: var(--surface); border: 2px solid var(--border); border-radius: 14px; padding: 13px 15px; cursor: pointer; display: flex; gap: 10px; align-items: baseline; min-width: 0; }
      .ll-opt:hover:not(:disabled) { border-color: var(--h); background: color-mix(in srgb, var(--h) 8%, var(--surface)); }
      .ll-opt kbd { flex: none; font: 700 11px/1 var(--mono, monospace); color: var(--text-faint); border: 1px solid var(--border); border-radius: 5px; padding: 3px 5px; }
      .ll-opt small { display: block; color: var(--text-faint); font-size: 12.5px; }
      .ll-opt.big { font-size: 26px; }
      .ll-opt.ok { border-color: var(--g); background: color-mix(in srgb, var(--g) 14%, var(--surface)); }
      .ll-opt.no { border-color: var(--r); background: color-mix(in srgb, var(--r) 12%, var(--surface)); }
      .ll-opt:disabled { cursor: default; }
      .ll-q { font-size: 12px; letter-spacing: .09em; text-transform: uppercase; font-weight: 800; color: var(--text-faint); }
      .ll-prompt { font-size: 24px; font-weight: 600; line-height: 1.35; }
      .ll-prompt.big { font-size: 56px; }
      .ll-fb { padding: 12px 14px; border-radius: 14px; line-height: 1.55; font-size: 14.5px; }
      .ll-fb.ok { background: color-mix(in srgb, var(--g) 13%, var(--surface)); border: 1px solid color-mix(in srgb, var(--g) 40%, var(--border)); }
      .ll-fb.no { background: color-mix(in srgb, var(--r) 11%, var(--surface)); border: 1px solid color-mix(in srgb, var(--r) 40%, var(--border)); }
      .ll-fb b { font-size: 16px; }
      .ll-acts { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; align-items: center; }
      .ll-ring { --p: 0; --c: var(--border); position: relative; width: 140px; height: 140px; border-radius: 50%; display: grid; place-items: center; background: conic-gradient(var(--c) calc(var(--p) * 1%), var(--surface-2) 0); font-weight: 700; font-size: 40px; margin: 0 auto; }
      .ll-ring::before { content: ""; position: absolute; inset: 12px; border-radius: 50%; background: var(--surface); }
      .ll-ring > span { position: relative; text-align: center; } .ll-ring small { display: block; font-size: 12px; color: var(--text-dim); font-weight: 600; }
      .ll-missed { display: grid; gap: 6px; }
      .ll-missed > div { display: flex; gap: 10px; align-items: baseline; padding: 8px 12px; border-radius: 12px; background: var(--bg); border: 1px solid var(--border-soft); line-height: 1.45; }
      .ll-missed b { flex: none; } .ll-missed span { color: var(--text-dim); min-width: 0; }
      .ll-hint { color: var(--text-faint); font-size: 12px; line-height: 1.5; text-align: center; }
      @container ll (max-width: 620px) { .ll-stats { grid-template-columns: 1fr; } .ll-path { grid-template-columns: repeat(4, minmax(0, 1fr)); row-gap: 26px; } .ll-node::before { display: none; } .ll-node:nth-child(even) { margin-top: 0; } .ll-card.pic { grid-template-columns: 1fr; } .ll-card img.p { grid-row: auto; max-height: 200px; } .ll-opts { grid-template-columns: 1fr; } .ll-front { font-size: 28px; } .ll-front.big, .ll-prompt.big { font-size: 42px; } }
      @media (prefers-reduced-motion: reduce) { .ll-node.cur .dot { animation: none; } }
    `;
    document.head.appendChild(st);
  }

  function mount(root) {
    injectStyles();
    const track = root.dataset.track || "english", T = TRACKS[track] || TRACKS.english;
    const S = { idx: null, state: null, month: null, view: "home", packs: new Map(), day: null, i: 0, quiz: null, auto: true, gram: {} };
    root.innerHTML = `<div class="ll" style="--c1:${T.c1};--c2:${T.c2}"><div class="ll-empty">Loading…</div></div>`;
    const box = root.firstElementChild, $ = (s) => box.querySelector(s);
    const mine = () => { const t = S.state.tracks = S.state.tracks || {}; return (t[track] = t[track] || { days: {}, weak: [] }); };
    const months = () => Object.keys((S.idx && S.idx.months) || {}).map(Number).sort((a, b) => a - b);
    const weeksOf = (m) => ((S.idx.months[m] || {}).weeks || []);
    const hueOf = (m, w) => HUES[((m - 1) * 4 + w - 1) % HUES.length];
    const keyOf = (m, w, d) => `${m}.${w}.${d}`;
    const mediaUrl = (id) => `/api/lang/media/${track}/${id}`;

    /* ----- saving: read the newest blob, put this track's progress into it, write it back ----- */
    async function save() {
      try {
        const r = window.loadWidgetState ? await window.loadWidgetState(STATE_URL) : { ok: false };
        if (!r.ok) throw new Error("the saved progress could not be read first");
        const latest = r.data && typeof r.data === "object" ? r.data : {}; latest.tracks = latest.tracks || {};
        const theirs = latest.tracks[track] || { days: {}, weak: [] }, me = mine();
        const days = { ...(theirs.days || {}) };
        Object.entries(me.days).forEach(([k, v]) => { const o = days[k]; days[k] = !o ? v : { best: Math.max(o.best || 0, v.best || 0), n: Math.max(o.n || 0, v.n || 0), last: (v.at || 0) >= (o.at || 0) ? v.last : o.last, at: Math.max(o.at || 0, v.at || 0) }; });
        latest.tracks[track] = { days, weak: me.weak };
        const w = await fetch(STATE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(latest) });
        if (!w.ok) throw new Error(`the app answered ${w.status}`);
        S.state = latest; return true;
      } catch (e) { toast(`Your progress was not saved: ${e.message}`, "error"); return false; }
    }

    /* ----- sound ----- */
    let audio = null;
    function hush() { if (audio) { try { audio.pause(); } catch { /* gone */ } audio = null; } if (window.speechSynthesis) window.speechSynthesis.cancel(); }
    function play(id) { hush(); audio = new Audio(mediaUrl(id)); audio.play().catch(() => {}); }
    function say(text) {
      if (!window.speechSynthesis || !T.tts) return; hush();
      const u = new SpeechSynthesisUtterance(plain(text)); const v = window.speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(T.tts));
      if (!v && T.tts !== "en") return; if (v) { u.voice = v; u.lang = v.lang; } u.rate = 0.9; window.speechSynthesis.speak(u);
    }
    const auBtn = (id, text, sm) => (id ? `<button type="button" class="ll-au ${sm ? "sm" : ""}" data-au="${esc(id)}" title="Hear it">🔊</button>` : text && T.tts && window.speechSynthesis ? `<button type="button" class="ll-au ${sm ? "sm" : ""}" data-say="${esc(plain(text))}" title="Hear it (computer voice)">🔊</button>` : "");

    /* ----- the journey ----- */
    function dayInfo(m, wk, day) {
      const rec = mine().days[keyOf(m, wk.w, day.d)];
      if (day.kind === "review") { const any = wk.days.some((d) => d.kind === "lesson" && d.n); return { st: !any ? "soon" : rec && rec.best >= 80 ? "done" : "open", rec }; }
      return { st: !day.n ? "soon" : rec ? "done" : "open", rec, stars: starsOf(rec ? rec.best : null) };
    }
    function progress() {
      let total = 0, done = 0, cards = 0, cur = null, rev = null, n = 0; const best = [];
      months().forEach((m) => weeksOf(m).forEach((wk) => wk.days.forEach((day) => {
        const di = dayInfo(m, wk, day); if (di.st === "soon") return; total++; n++;
        if (di.st === "done") { done++; if (day.kind === "lesson") { cards += day.n; best.push(di.rec.best); } }
        else if (day.kind === "lesson") { if (!cur) cur = { m, wk, day, n }; } else if (!rev) rev = { m, wk, day, n };
      })));
      return { total, done, cards, cur: cur || rev, avg: best.length ? Math.round(best.reduce((a, b) => a + b, 0) / best.length) : null };
    }
    function homeHtml() {
      const ms = months();
      if (!ms.length) return `<div class="ll-hero"><span class="ic">${T.ic}</span><div><b>${esc((S.idx && S.idx.label) || track)}</b><span>${esc(T.sub)}</span></div></div>
        <div class="ll-empty"><b>No lessons on this PC yet.</b><br>The lessons are built from your Anki decks. Open Anki, then run this in the project folder:<br><code>python tools/lang-import/import_month.py ${esc(track)} 1</code><br>and reload this page. How it works: <code>tools/lang-import/README.md</code>.</div>`;
      const P = progress(); if (S.month == null || !ms.includes(S.month)) S.month = P.cur ? P.cur.m : ms[ms.length - 1];
      const pct = P.total ? Math.round((P.done / P.total) * 100) : 0, cur = P.cur;
      return `<div class="ll-hero"><span class="ic">${T.ic}</span><div style="flex:1;min-width:0"><b>${esc(S.idx.label || track)}</b><span>${esc(T.sub)}</span><div class="bar"><i style="width:${pct}%"></i></div><span>${P.done} of ${P.total} days · ${pct}%</span></div></div>
        <div class="ll-stats">
          <div class="ll-stat" style="--c:#10b981"><span class="ic">✅</span><div><b>${P.done}</b><span>day${P.done === 1 ? "" : "s"} done</span></div></div>
          <div class="ll-stat" style="--c:#06b6d4"><span class="ic">🧠</span><div><b>${P.cards}</b><span>cards learned</span></div></div>
          <div class="ll-stat" style="--c:#eab308"><span class="ic">⭐</span><div><b>${P.avg == null ? "—" : `${P.avg}%`}</b><span>average quiz score</span></div></div>
        </div>
        ${cur ? `<button type="button" class="ll-next" data-day="${keyOf(cur.m, cur.wk.w, cur.day.d)}"><span class="k">${P.done ? "Continue" : "Start"} · day ${cur.n} of ${P.total}</span><b>${esc(cur.day.title)}</b><span class="s">Month ${cur.m} · Week ${cur.wk.w}${cur.day.kind === "lesson" ? ` · ${cur.day.n} cards` : ""}</span><span class="btn">${cur.day.kind === "review" ? "Review ▶" : "Start ▶"}</span></button>` : P.total ? `<div class="ll-empty" style="text-align:center">🎉 Every imported day is done. Import the next month to go on (<code>python tools/lang-import/import_month.py ${esc(track)} ${ms[ms.length - 1] + 1}</code>).</div>` : ""}
        ${ms.length > 1 ? `<div class="ll-months">${ms.map((m) => { let n = 0, d = 0; weeksOf(m).forEach((wk) => wk.days.forEach((day) => { const di = dayInfo(m, wk, day); if (di.st !== "soon") n++; if (di.st === "done") d++; })); return `<button type="button" class="${m === S.month ? "on" : ""}" data-month="${m}">Month ${m}<span>${d}/${n}</span></button>`; }).join("")}</div>` : ""}
        ${weeksOf(S.month).map((wk) => { const D = wk.days.map((day) => dayInfo(S.month, wk, day)), d = D.filter((x) => x.st === "done").length;
          return `<section class="ll-week" style="--h:${hueOf(S.month, wk.w)}"><div class="wh"><span class="wn">WEEK ${wk.w}</span><b title="${esc(wk.theme)}">${esc(wk.theme)}</b><span class="ll-sp"></span><span class="wc">${d}/${wk.days.length}</span></div>
            <div class="ll-path">${wk.days.map((day, i) => { const di = D[i], isCur = cur && cur.m === S.month && cur.wk === wk && cur.day === day, rev = day.kind === "review";
              return `<button type="button" class="ll-node ${di.st}${rev ? " review" : ""}${isCur ? " cur" : ""}" data-day="${keyOf(S.month, wk.w, day.d)}" ${di.st === "soon" ? "disabled" : ""} title="${esc(day.title)}">${isCur ? `<span class="go">START</span>` : ""}<span class="dot">${rev ? "🏆" : di.st === "done" ? "✓" : day.d}</span><span class="st">${rev ? (di.rec ? `${di.rec.best}%` : "") : di.st === "done" ? starsHtml(di.stars) : ""}</span><span class="lb">${esc(day.title)}</span></button>`; }).join("")}</div></section>`; }).join("")}
        <div class="ll-hint">Each day: learn the cards, then a short quiz. Day 7 reviews the week: 80% or more wins the trophy. Nothing is locked.</div>`;
    }

    /* ----- a day ----- */
    async function pack(m) {
      if (!S.packs.has(m)) { const r = await fetch(`/api/lang/pack/${track}/${m}`, { cache: "no-store" }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `The app answered ${r.status}`); S.packs.set(m, j); }
      return S.packs.get(m);
    }
    async function openDay(key) {
      const [m, w, d] = key.split(".").map(Number);
      let p; try { p = await pack(m); } catch (e) { return toast(e.message, "error"); }
      const wk = (p.weeks || []).find((x) => x.w === w), day = wk && wk.days.find((x) => x.d === d); if (!day) return;
      const weekCards = wk.days.flatMap((x) => x.cards || []);
      S.day = { m, w, d, key, kind: day.kind, title: day.title, cards: day.kind === "review" ? weekCards : day.cards, pool: weekCards, hue: hueOf(m, w) };
      S.i = 0; S.gram = {};
      if (day.kind === "review") return startQuiz();
      S.view = "learn"; draw(); top(); autoPlay();
    }
    const top = () => window.scrollTo({ top: 0, behavior: "instant" });
    function autoPlay() { const c = S.view === "learn" && S.day.cards[S.i]; if (c && S.auto && c.audio) play(c.audio); }
    const bandHtml = (right) => `<div class="ll-band"><div style="flex:1;min-width:0"><span class="k">${esc(S.idx.label || track)} · Month ${S.day.m} · Week ${S.day.w}</span><b>${S.day.kind === "review" ? "🏆 " : `Day ${S.day.d}: `}${esc(S.day.title)}</b></div><span class="n">${right}</span></div>`;
    function gapsHtml(c, fill, cls) { const k = cloze(c); return k.text.map((t, i) => `${fmt(t)}${i < k.ans.length ? `<span class="ll-gap ${cls || ""}">${fill ? esc(k.ans[i]) : "&nbsp;"}</span>` : ""}`).join(""); }
    function cardHtml(c) {
      if (c.kind === "grammar") {
        const mc = clozeMc(c), got = S.gram[c.id];
        return `<div class="ll-card"><span class="ll-kind">Grammar${c.topic ? ` · ${esc(c.topic)}` : ""}</span>
          ${c.rubric ? `<div class="ll-rub">${esc(c.rubric)}</div>` : ""}
          <div class="ll-cloze">${gapsHtml(c, got != null, got == null ? "" : got === true || got === "shown" ? "ok" : "no")} ${got != null ? auBtn(c.audio, "", true) : ""}</div>
          ${got == null ? (mc ? `<div class="ll-opts">${mc.ch.map((x, i) => `<button type="button" class="ll-opt" data-gram="${i}"><kbd>${i + 1}</kbd><span>${esc(x)}</span></button>`).join("")}</div>` : `<div><button type="button" class="ll-pill" data-gram="show">Think of the answer, then show it</button></div>`)
            : got === "shown" ? "" : `<div class="ll-fb ${got === true ? "ok" : "no"}">${got === true ? "✓ Right." : `✗ You chose “${esc(got)}”. The answer is <b>${esc(cloze(c).ans.join(", "))}</b>.`}</div>`}
          </div>`;
      }
      return `<div class="ll-card ${c.img ? "pic" : ""}">${c.img ? `<img class="p" src="${mediaUrl(c.img)}" alt="" loading="lazy">` : ""}
        <span class="ll-kind">${esc(KIND[c.kind] || "Card")}${c.topic ? ` · ${esc(c.topic)}` : ""}</span>
        <div class="ll-front ${T.big ? "big" : ""}"><span>${esc(c.front)}</span>${auBtn(c.audio, T.tts === "en" ? c.front : "")}</div>
        ${c.sub || c.pos ? `<div class="ll-sub">${esc(c.sub || "")}${c.pos ? `<em>${esc(c.pos)}</em>` : ""}</div>` : ""}
        <div class="ll-back">${esc(c.back)}</div>
        ${c.ex ? `<div class="ll-ex"><div>${fmt(c.ex)}${auBtn(c.exAudio, T.tts === "en" ? c.ex : "", true)}${c.exSub ? `<small>${esc(c.exSub)}</small>` : ""}${c.exBack ? `<small>${esc(c.exBack)}</small>` : ""}</div>${c.ex2 ? `<div>${fmt(c.ex2)}</div>` : ""}</div>` : ""}
        ${c.extra && c.extra.length ? `<div class="ll-ex">${c.extra.map((x) => `<div>${fmt(x)}</div>`).join("")}</div>` : ""}</div>`;
    }
    function learnHtml() {
      const D = S.day, c = D.cards[S.i], last = S.i === D.cards.length - 1;
      return `<div class="ll-top"><button type="button" class="ll-pill" data-go="home">← Journey</button><span class="ll-sp"></span><button type="button" class="ll-pill ${S.auto ? "on" : ""}" data-a="auto" title="Play each card's sound when it appears">🔊 Auto ${S.auto ? "on" : "off"}</button><button type="button" class="ll-pill" data-a="quiz">Skip to the quiz</button></div>
        ${bandHtml(`${S.i + 1} / ${D.cards.length}`)}
        <div class="ll-prog"><i style="width:${((S.i + 1) / D.cards.length) * 100}%"></i></div>
        ${cardHtml(c)}
        <div class="ll-acts"><button type="button" class="ll-pill" data-a="prev" ${S.i ? "" : "disabled"}>← Back</button><button type="button" class="ll-pill primary" data-a="${last ? "quiz" : "next"}">${last ? "Start the quiz →" : "Next →"}</button></div>
        <div class="ll-hint">Keys: → next, ← back, space plays the sound${c.kind === "grammar" ? ", 1 to 4 choose" : ""}.</div>`;
    }

    /* ----- quiz ----- */
    function buildQuiz() {
      const D = S.day, weak = new Set(mine().weak || []), qs = [];
      const wordy = (x) => x.kind !== "grammar" && x.front && x.back;
      D.cards.filter(wordy).forEach((c) => {
        const types = ["m2f", "f2m"]; if (c.audio) types.push("listen");
        const others = shuffle(D.pool.filter((x) => wordy(x) && x.id !== c.id && x.front !== c.front && x.back !== c.back));
        const pick = others.filter((x) => x.kind === c.kind).concat(others.filter((x) => x.kind !== c.kind)).slice(0, 3);
        if (pick.length < 2) return;
        qs.push({ c, type: types[Math.floor(Math.random() * types.length)], opts: shuffle([c, ...pick]) });
      });
      D.cards.forEach((c) => { const mc = c.kind === "grammar" && clozeMc(c); if (mc) qs.push({ c, type: "cloze", ans: mc.ans[0], opts: shuffle(mc.ch) }); });
      const max = D.kind === "review" ? 20 : 12, sh = shuffle(qs);
      return sh.filter((q) => weak.has(q.c.id)).concat(sh.filter((q) => !weak.has(q.c.id))).slice(0, max);
    }
    function startQuiz() {
      const qs = buildQuiz();
      if (!qs.length) { toast("This day has no cards that can be quizzed.", "error"); S.view = "home"; return draw(); }
      S.quiz = { qs: shuffle(qs), i: 0, right: 0, missed: [], picked: null }; S.view = "quiz"; draw(); top(); quizSound();
    }
    function quizSound() { const q = S.view === "quiz" && S.quiz.qs[S.quiz.i]; if (q && S.quiz.picked == null && (q.type === "listen" || (q.type === "f2m" && S.auto)) && q.c.audio) play(q.c.audio); }
    const optText = (q, o) => (q.type === "cloze" ? o : q.type === "f2m" ? o.back : o.front);
    function quizHtml() {
      const Q = S.quiz, q = Q.qs[Q.i], c = q.c, done = Q.picked != null;
      const right = (o) => (q.type === "cloze" ? o === q.ans : o.id === c.id);
      const ok = done && right(q.opts[Q.picked]);
      const prompt = q.type === "cloze" ? `<span class="ll-q">Choose the right form</span>${c.rubric ? `<div class="ll-rub">${esc(c.rubric)}</div>` : ""}<div class="ll-cloze">${gapsHtml(c, done, done ? (ok ? "ok" : "no") : "")}</div>`
        : q.type === "m2f" ? `<span class="ll-q">Which one means</span><div class="ll-prompt">${esc(c.back)}</div>`
        : q.type === "listen" ? `<span class="ll-q">What do you hear?</span><div><button type="button" class="ll-au" style="width:64px;height:64px;font-size:26px" data-au="${esc(c.audio)}">🔊</button></div>`
        : `<span class="ll-q">What does this mean?</span><div class="ll-prompt ${T.big ? "big" : ""}">${esc(c.front)} ${auBtn(c.audio, T.tts === "en" ? c.front : "", true)}</div>`;
      return `<div class="ll-top"><button type="button" class="ll-pill" data-go="home">← Journey</button><span class="ll-sp"></span><span class="ll-pill" style="cursor:default">✓ ${Q.right} right</span></div>
        ${bandHtml(`Quiz ${Q.i + 1} / ${Q.qs.length}`)}
        <div class="ll-prog"><i style="width:${((Q.i + (done ? 1 : 0)) / Q.qs.length) * 100}%"></i></div>
        <div class="ll-card" style="min-height:0">${prompt}
          <div class="ll-opts">${q.opts.map((o, i) => `<button type="button" class="ll-opt ${T.big && q.type !== "f2m" && q.type !== "cloze" ? "big" : ""} ${done ? (right(o) ? "ok" : i === Q.picked ? "no" : "") : ""}" data-opt="${i}" ${done ? "disabled" : ""}><kbd>${i + 1}</kbd><span>${esc(optText(q, o))}${done && q.type !== "cloze" && q.type !== "f2m" && o.sub ? `<small>${esc(o.sub)} · ${esc(o.back)}</small>` : ""}</span></button>`).join("")}</div>
          ${done ? `<div class="ll-fb ${ok ? "ok" : "no"}">${ok ? "✓ Right." : "✗ Not this time."} ${q.type === "cloze" ? `The answer is <b>${esc(q.ans)}</b>.` : `<b>${esc(c.front)}</b>${c.sub ? ` (${esc(c.sub)})` : ""} = ${esc(c.back)}${auBtn(c.audio, T.tts === "en" ? c.front : "", true)}${c.ex ? `<br>${fmt(c.ex)}${c.exBack ? ` <span style="color:var(--text-faint)">${esc(c.exBack)}</span>` : ""}` : ""}`}</div>` : ""}</div>
        ${done ? `<div class="ll-acts"><button type="button" class="ll-pill primary" data-a="qnext">${Q.i === Q.qs.length - 1 ? "See my score →" : "Continue →"}</button></div>` : ""}
        <div class="ll-hint">Keys: 1 to 4 choose, Enter continues${q.c.audio ? ", space plays the sound" : ""}.</div>`;
    }
    function answer(i) {
      const Q = S.quiz, q = Q.qs[Q.i]; if (Q.picked != null || !q.opts[i]) return;
      Q.picked = i; const ok = q.type === "cloze" ? q.opts[i] === q.ans : q.opts[i].id === q.c.id;
      if (ok) Q.right++; else Q.missed.push(q.c);
      q.ok = ok; draw(); if (q.c.audio && q.type !== "cloze") play(q.c.audio);
    }
    async function finishQuiz() {
      const Q = S.quiz, D = S.day, pct = Math.round((Q.right / Q.qs.length) * 100), me = mine(), old = me.days[D.key];
      me.days[D.key] = { best: Math.max(old ? old.best : 0, pct), last: pct, n: (old ? old.n : 0) + 1, at: Date.now() };
      const good = new Set(Q.qs.filter((q) => q.ok).map((q) => q.c.id)), bad = Q.missed.map((c) => c.id);
      me.weak = [...new Set([...bad, ...(me.weak || []).filter((id) => !good.has(id))])].slice(0, 300);
      Q.pct = pct; Q.newBest = !old || pct > old.best; S.view = "done"; hush(); draw(); top();
      await save();
    }
    function nextDay() {
      const D = S.day; let hit = false, nxt = null;
      months().forEach((m) => weeksOf(m).forEach((wk) => wk.days.forEach((day) => { if (nxt) return; if (hit && dayInfo(m, wk, day).st !== "soon") nxt = keyOf(m, wk.w, day.d); if (m === D.m && wk.w === D.w && day.d === D.d) hit = true; })));
      return nxt;
    }
    function doneHtml() {
      const Q = S.quiz, D = S.day, p = Q.pct, col = p >= 80 ? "var(--g)" : p >= 60 ? "var(--a)" : "var(--r)", nxt = nextDay(), rev = D.kind === "review";
      const seen = new Set(), missed = Q.missed.filter((c) => !seen.has(c.id) && seen.add(c.id));
      return `${bandHtml(rev ? (p >= 80 ? "Week won" : "Review") : "Day done")}
        <div class="ll-card" style="min-height:0;text-align:center">
          <div class="ll-ring" style="--p:${p};--c:${col}"><span>${p}%<small>${Q.right} of ${Q.qs.length}</small></span></div>
          <div style="font-size:22px">${rev ? (p >= 80 ? "🏆" : "") : starsHtml(starsOf(p))}</div>
          <div style="font-size:17px;font-weight:700">${rev ? (p >= 80 ? "You won the week!" : "80% wins the trophy. Try the review again.") : p >= 90 ? "Excellent!" : p >= 70 ? "Good work." : "Done. Run it once more to make it stick."}${Q.newBest && !rev ? "" : ""}</div>
        </div>
        ${missed.length ? `<div class="ll-card" style="min-height:0"><span class="ll-kind" style="--h:var(--r)">Look at these again</span><div class="ll-missed">${missed.map((c) => (c.kind === "grammar" ? `<div><span>${gapsHtml(c, true, "ok")}</span></div>` : `<div><b>${esc(c.front)}</b><span>${c.sub ? `${esc(c.sub)} · ` : ""}${esc(c.back)}</span>${auBtn(c.audio, T.tts === "en" ? c.front : "", true)}</div>`)).join("")}</div>
          <div class="ll-hint" style="text-align:left">They come back first in this week's review.</div></div>` : ""}
        <div class="ll-acts"><button type="button" class="ll-pill" data-a="again">↻ ${rev ? "Review again" : "Quiz again"}</button>${rev ? "" : `<button type="button" class="ll-pill" data-a="relearn">Cards again</button>`}${nxt ? `<button type="button" class="ll-pill primary" data-day="${nxt}">Next day →</button>` : ""}<button type="button" class="ll-pill" data-go="home">Journey</button></div>`;
    }

    function draw() {
      box.style.setProperty("--h", S.day && S.view !== "home" ? S.day.hue : T.c1);
      box.innerHTML = S.view === "learn" ? learnHtml() : S.view === "quiz" ? quizHtml() : S.view === "done" ? doneHtml() : homeHtml();
      box.querySelectorAll("[data-day]").forEach((b) => b.addEventListener("click", () => openDay(b.dataset.day)));
      box.querySelectorAll("[data-month]").forEach((b) => b.addEventListener("click", () => { S.month = Number(b.dataset.month); draw(); }));
      box.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => { hush(); S.view = "home"; draw(); top(); }));
      box.querySelectorAll("[data-au]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); play(b.dataset.au); }));
      box.querySelectorAll("[data-say]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); say(b.dataset.say); }));
      box.querySelectorAll("[data-opt]").forEach((b) => b.addEventListener("click", () => answer(Number(b.dataset.opt))));
      box.querySelectorAll("[data-gram]").forEach((b) => b.addEventListener("click", () => gram(b.dataset.gram)));
      box.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => act(b.dataset.a)));
    }
    function gram(v) {
      const c = S.day.cards[S.i]; if (!c || c.kind !== "grammar" || S.gram[c.id] != null) return;
      if (v === "show") S.gram[c.id] = "shown"; else { const mc = clozeMc(c), pick = mc && mc.ch[Number(v)]; if (pick == null) return; S.gram[c.id] = pick === mc.ans[0] ? true : pick; }
      draw(); if (c.audio) play(c.audio);
    }
    function act(a) {
      if (a === "next" && S.i < S.day.cards.length - 1) { S.i++; draw(); autoPlay(); }
      else if (a === "prev" && S.i > 0) { S.i--; draw(); autoPlay(); }
      else if (a === "auto") { S.auto = !S.auto; if (!S.auto) hush(); draw(); }
      else if (a === "quiz" || a === "again") { hush(); startQuiz(); }
      else if (a === "relearn") { S.i = 0; S.gram = {}; S.view = "learn"; draw(); top(); autoPlay(); }
      else if (a === "qnext") { const Q = S.quiz; if (Q.picked == null) return; if (Q.i === Q.qs.length - 1) return finishQuiz(); Q.i++; Q.picked = null; draw(); quizSound(); }
    }
    // keys, only while this page is the one on screen and no field has the focus
    const onKey = (e) => {
      if (!root.isConnected) { document.removeEventListener("keydown", onKey); hush(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "") || (e.target && e.target.isContentEditable)) return;
      if (S.view === "learn") {
        const c = S.day.cards[S.i];
        if (e.key === "ArrowRight") { e.preventDefault(); act(S.i === S.day.cards.length - 1 ? "quiz" : "next"); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); act("prev"); }
        else if (e.key === " " && c.audio) { e.preventDefault(); play(c.audio); }
        else if (/^[1-4]$/.test(e.key) && c.kind === "grammar") gram(String(Number(e.key) - 1));
      } else if (S.view === "quiz") {
        const q = S.quiz.qs[S.quiz.i];
        if (/^[1-4]$/.test(e.key)) answer(Number(e.key) - 1);
        else if (e.key === "Enter") { e.preventDefault(); act("qnext"); }
        else if (e.key === " " && q.c.audio) { e.preventDefault(); play(q.c.audio); }
      }
    };
    document.addEventListener("keydown", onKey);

    (async () => {
      const [r, idx] = await Promise.all([
        window.loadWidgetState ? window.loadWidgetState(STATE_URL) : Promise.resolve({ ok: false }),
        fetch("/api/lang/index", { cache: "no-store" }).then((x) => x.json()).catch(() => null),
      ]);
      if (!root.isConnected) return;
      // never a saving page over progress that couldn't be read
      if (!r.ok) { if (window.showWidgetLoadError) window.showWidgetLoadError(root, () => mount(root)); else box.innerHTML = `<div class="ll-empty">Couldn't read your progress from the server. Reload the page.</div>`; return; }
      S.state = r.data && typeof r.data === "object" ? r.data : {};
      S.idx = (idx && idx.tracks && idx.tracks[track]) || { label: track[0].toUpperCase() + track.slice(1), months: {} };
      draw();
    })();
  }

  const seen = new WeakSet();
  const mountAll = () => document.querySelectorAll(".ll-app").forEach((el) => { if (!seen.has(el)) { seen.add(el); mount(el); } });
  mountAll();
  window.addEventListener("page:loaded", mountAll);
})();
