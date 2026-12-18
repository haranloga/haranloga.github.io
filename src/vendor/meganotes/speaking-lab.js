/* Speaking Lab (Interview Prep → Communication & Presentation), mounted on <div class="sl-app">. RUNBOOK §40.
   Record an answer or a talk (or pick an audio file), and see how it sounded:
     measured   pace (words per minute, and through the take), pauses, filler words, intonation (how far the
                pitch moves), volume (steady / trailing off), and how much of a sample script was said;
     estimated  unclear words (the recogniser was unsure of them) and whether sentence ends are marked by a pause
                and a falling voice.
   The words come from POST /api/speaking/analyse (tools/transcribe_speech.py, Whisper on this PC, word timings).
   Pitch and loudness are worked out HERE from the recording itself (decodeAudioData), not from the live microphone,
   so they line up with the words exactly and a picked file is analysed the same way.
   Takes are saved in the state blob "speaking-lab" ({ takes: [...] }, newest first); the audio stays on this PC
   (~/.cache/notes-speaking) and is fetched by take id. Scripts and practice items are read from the two Month 1
   pages; nothing here is made up.
   v2 (2026-11-14, "ELSA Speak like UI, easy to use"): three screens instead of one form. Lessons (cards with your
   best score, a streak) → one lesson (the sample, Listen, one big microphone) → the result (a score ring, skill
   bars, what to work on next, the words in green / red / amber). "My progress" lists every take. */
(() => {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /* toast + (when this tab is in the background and the user allowed it) a desktop notification and a soft chime */
  const notify = (m, kind, body) => {
    toast(m, kind);
    try {
      if (window.Notification && Notification.permission === "granted" && document.hidden) { const n = new Notification(m, { body: body || "", tag: "sl-take" }); n.onclick = () => { window.focus(); n.close(); }; }
      const ac = new (window.AudioContext || window.webkitAudioContext)(), o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = kind === "error" ? 330 : 880; g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.12, ac.currentTime + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.45);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.5); o.onended = () => ac.close();
    } catch { /* sound is a nicety */ }
  };
  const toast = (m, kind) => (window.showToast ? window.showToast(m, { kind: kind || "success" }) : console.log(m));
  const confirmBox = (m, o) => (window.appConfirm ? window.appConfirm(m, o) : Promise.resolve(false));
  const STATE_URL = "/api/attack-tree/speaking-lab";
  const KEEP_WORDS = 30;   // the newest takes keep every word's timing; older ones keep their numbers and text
  const MAX_SEC = 600, MIN_SEC = 3;
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const norm = (w) => String(w || "").toLowerCase().replace(/[^a-z0-9']/g, "");
  const median = (a) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const sd = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

  /* ---------- practice items from the month pages ---------- */
  // An item starts at a bold "Part N — …" / "Talk N — …" line; its script is the block-quoted text under it. The
  // technique, the phrases, the audience line and the drill around it are read too (the lesson screen shows them).
  // Month 1 Week 1 keeps the keys it had before the other months existed, so its old takes still belong to it.
  function parseItems(md, tr, month) {
    const out = []; let week = 1, day = "", dayNo = 0, dayTitle = "", cur = null, secs = 0, mode = "";
    const clean = (s) => String(s).replace(/\[[^\]]*\]/g, " ").replace(/[*_`]/g, "").replace(/[“”"]/g, "").replace(/\s+/g, " ").trim();
    const plain = (s) => String(s).replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
    const push = () => { if (cur && cur.script.length) { cur.paras = cur.paras.filter((x) => x.length).map((x) => x.join(" ")); cur.script = clean(cur.script.join(" ")); if (cur.script.split(" ").length >= 12) out.push(cur); } cur = null; mode = ""; };
    for (const raw of String(md || "").split(/\r?\n/)) {
      const l = raw.trim();
      let m;
      if ((m = /^\*\*Week (\d+)\*\*$/.exec(l))) { push(); week = Number(m[1]); day = ""; dayNo = 0; dayTitle = ""; continue; }
      if ((m = /^\*\*(Day (\d+))(?:\s+—\s+(.+?))?\*\*$/.exec(l))) { push(); day = m[1]; dayNo = Number(m[2]); dayTitle = (m[3] || "").replace(/[“”"]/g, ""); continue; }
      if ((m = /~\s*(\d+)[\s-]*minute/i.exec(l)) && !cur) secs = Number(m[1]) * 60;
      if ((m = /^\*\*((?:Part|Talk) \d+ — .+?)\*\*$/.exec(l))) {
        push();
        cur = { key: `${tr.legacy}|${month === 1 && week === 1 ? "" : `m${month}w${week}|`}${day}|${m[1]}`.toLowerCase().replace(/[^a-z0-9|]+/g, "-"), title: m[1].replace(/[“”"]/g, ""),
          track: tr.id, m: month, w: week, d: dayNo, dayTitle, where: `${tr.label} · Month ${month} · Week ${week}${day ? ` · ${day}` : ""}`, target: secs, script: [], paras: [[]], focus: "", vocab: [], drill: "", aud: "" };
        continue;
      }
      if (!cur) continue;
      if ((m = /~\s*(\d+)[\s-]*sec/i.exec(l)) && /^\*\*/.test(l)) cur.target = Number(m[1]);
      if (l.startsWith(">")) { const t = l.replace(/^>\s?/, "").trim(); if (t) { cur.script.push(t); cur.paras[cur.paras.length - 1].push(t); } else if (cur.paras[cur.paras.length - 1].length) cur.paras.push([]); mode = ""; }
      else if (/^---+$/.test(l)) push();
      else if ((m = /^\*\*Technique focus:\*\*\s*(.+)$/.exec(l))) { cur.focus = plain(m[1]); mode = ""; }
      else if ((m = /^\*\*Drill:\*\*\s*(.+)$/.exec(l))) { cur.drill = plain(m[1]); mode = ""; }
      else if ((m = /^\*(Audience.+)\*$/.exec(l))) cur.aud = plain(m[1]);
      else if (/^\*\*(New vocabulary today|Key vocabulary[^*]*):\*\*/.test(l)) { mode = "v"; const rest = plain(l.replace(/^\*\*[^*]+\*\*/, "")); if (rest) rest.split(/\s*[·|;]\s*/).forEach((x) => x && cur.vocab.push(x)); }
      else if (mode === "v" && (m = /^[-*]\s+(.+)$/.exec(l))) cur.vocab.push(plain(m[1]));
      else if (l && /^\*\*/.test(l)) mode = "";
    }
    push();
    return out;
  }
  // The journey map (content/interview-prep/journey.json, made by tools/interview-prep/build-days.py) says which
  // days exist in each track; the lessons themselves come from the month pages.
  const LEGACY = { comm: "Answers", talk: "Talks" };
  async function loadItems() {
    const get = async (f) => { try { const r = await fetch(`content/speaking-lab/${f}`, { cache: "no-cache" }); return r.ok ? await r.text() : ""; } catch { return ""; } };
    let journey = { tracks: [] };
    try { const j = JSON.parse(await get("journey.json")); if (j && Array.isArray(j.tracks)) journey = j; } catch { /* no map: lessons only */ }
    if (!journey.tracks.length) journey.tracks = [{ id: "comm", label: "Communication Skills", page: "month", weeks: [] }, { id: "talk", label: "Public Speaking", page: "presentation-month", weeks: [] }];
    const items = [];
    for (const t of journey.tracks) {
      const months = t.built === false ? [1] : [...new Set(t.weeks.map((w) => w.m))]; if (!months.length) months.push(1);   // a track with no written days has only its Month 1 page
      const mds = await Promise.all(months.map((m) => get(`${t.page}${m}.md`)));
      mds.forEach((md, i) => items.push(...parseItems(md, { id: t.id, label: t.label, legacy: LEGACY[t.id] || t.label }, months[i])));
    }
    for (const t of journey.tracks) {
      if (t.weeks.length) continue;
      const W = new Map();
      items.filter((i) => i.track === t.id).forEach((i) => { const k = `${i.m}.${i.w}`; if (!W.has(k)) W.set(k, { m: i.m, w: i.w, theme: "", days: [] }); const wk = W.get(k); if (!wk.days.some((d) => d.d === i.d)) wk.days.push({ d: i.d, title: i.dayTitle || `Day ${i.d}`, kind: "lesson" }); });
      t.weeks = [...W.values()];
    }
    return { items, journey };
  }

  /* ---------- the voice itself: loudness and pitch every 50 ms, from the recording ---------- */
  async function voiceFrames(blob) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    let buf;
    try { buf = await ctx.decodeAudioData(await blob.arrayBuffer()); } catch { ctx.close().catch(() => {}); return null; }
    ctx.close().catch(() => {});
    // mono, about 16 kHz: enough for a speaking voice and four times less work
    const step = Math.max(1, Math.round(buf.sampleRate / 16000)), sr = buf.sampleRate / step;
    const ch = buf.getChannelData(0), ch2 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
    const n = Math.floor(ch.length / step), x = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < step; k++) { const j = i * step + k; s += ch2 ? (ch[j] + ch2[j]) / 2 : ch[j]; } x[i] = s / step; }
    const hop = Math.round(sr * 0.05), win = Math.min(640, Math.round(sr * 0.04)), lo = Math.floor(sr / 400), hi = Math.ceil(sr / 70);
    const frames = [];
    for (let p = 0, c = 0; p + win + hi < n; p += hop, c++) {
      let e = 0; for (let i = 0; i < win; i++) e += x[p + i] * x[p + i];
      const rms = Math.sqrt(e / win);
      let f0 = 0;
      if (rms > 0.004) { // normalised autocorrelation, best lag between 70 and 400 Hz
        let best = 0, bl = 0;
        for (let lag = lo; lag <= hi; lag++) {
          let s = 0, e2 = 0; for (let i = 0; i < win; i++) { s += x[p + i] * x[p + i + lag]; e2 += x[p + i + lag] * x[p + i + lag]; }
          const r = s / (Math.sqrt(e * e2) || 1);
          if (r > best) { best = r; bl = lag; }
        }
        if (best > 0.72 && bl > lo && bl < hi) f0 = sr / bl;
      }
      frames.push({ t: p / sr, rms, f0 });
      if (c % 400 === 399) await new Promise((r) => setTimeout(r, 0)); // keep the page alive on a long take
    }
    return { frames, duration: buf.duration };
  }

  /* ---------- the numbers ---------- */
  const FILLER_1 = new Set(["um", "umm", "uh", "uhh", "uhm", "er", "erm", "ah", "hmm", "hm", "mm", "mhm", "basically", "actually", "literally", "honestly"]);
  const FILLER_2 = new Set(["you know", "i mean", "kind of", "sort of", "you see", "i guess"]);
  function analyse(words, voice, script, durHint) {
    const W = (words || []).filter((w) => norm(w.w));
    const dur = Math.max((voice && voice.duration) || 0, durHint || 0, W.length ? W[W.length - 1].e : 0);
    const m = { dur, words: W.length };
    m.wpm = dur > 0 ? W.length / (dur / 60) : 0;
    // pauses: the gap between one word's end and the next word's start
    const pauses = [];
    for (let i = 0; i < W.length - 1; i++) { const g = W[i + 1].s - W[i].e; if (g >= 0.6) pauses.push({ i, at: W[i].e, len: g }); }
    m.pauses = pauses.length; m.longPauses = pauses.filter((p) => p.len >= 2).length; m.longest = pauses.reduce((a, p) => Math.max(a, p.len), 0);
    m.pauseTime = pauses.reduce((a, p) => a + p.len, 0);
    const lead = W.length ? W[0].s : 0;
    m.speakRate = dur - m.pauseTime - lead > 1 ? W.length / ((dur - m.pauseTime - lead) / 60) : m.wpm; // pace while actually talking
    // pace through the take, in 15 s steps
    m.pace = [];
    for (let t = 0; t < dur; t += 15) { const end = Math.min(dur, t + 15); if (end - t < 5) break; m.pace.push(Math.round(W.filter((w) => w.s >= t && w.s < end).length / ((end - t) / 60))); }
    // fillers: flags[i] = "f" filler, "r" repeated word, "u" unclear (recogniser unsure)
    const flags = new Array(W.length).fill(""), fill = {};
    const hit = (name, i, n = 1) => { fill[name] = (fill[name] || 0) + 1; for (let k = 0; k < n; k++) flags[i + k] = "f"; };
    for (let i = 0; i < W.length; i++) {
      const a = norm(W[i].w), b = i + 1 < W.length ? norm(W[i + 1].w) : "";
      if (FILLER_2.has(`${a} ${b}`) && !flags[i]) { hit(`${a} ${b}`, i, 2); i++; continue; }
      if (FILLER_1.has(a)) hit(a.replace(/^u+h+m?$/, "uh").replace(/^u+m+$/, "um"), i);
      // "like" only when it is set off by commas (", like,"): the verb and the comparison are not fillers
      else if (a === "like" && (/,$/.test(W[i].w) || (i > 0 && /,$/.test(W[i - 1].w)))) hit("like", i);
    }
    m.fillers = Object.values(fill).reduce((x, y) => x + y, 0); m.fillerList = Object.entries(fill).sort((x, y) => y[1] - x[1]);
    m.fillerRate = dur > 0 ? m.fillers / (dur / 60) : 0;
    m.repeats = 0;
    for (let i = 0; i < W.length - 1; i++) if (!flags[i] && norm(W[i].w).length > 1 && norm(W[i].w) === norm(W[i + 1].w)) { flags[i + 1] = flags[i + 1] || "r"; m.repeats++; }
    m.unclear = [];
    W.forEach((w, i) => { if (!flags[i] && w.p != null && w.p < 0.45 && norm(w.w).length > 2) { flags[i] = "u"; m.unclear.push(w.w.replace(/[.,!?;:]+$/, "")); } });
    // sentences (the recogniser's punctuation)
    const ends = []; W.forEach((w, i) => { if (/[.?!]["')]?$/.test(w.w)) ends.push(i); });
    if (!ends.length || ends[ends.length - 1] !== W.length - 1) ends.push(W.length - 1);
    const lens = ends.map((e, k) => e - (k ? ends[k - 1] : -1));
    m.sentences = W.length ? ends.length : 0; m.sentAvg = mean(lens); m.sentMax = lens.length ? Math.max(...lens) : 0;
    // voice: loudness and pitch of the frames where there is speech
    m.voice = false;
    if (voice && voice.frames.length > 20) {
      const F = voice.frames, floor = F.map((f) => f.rms).sort((a, b) => a - b)[Math.floor(F.length * 0.1)] || 0, gate = Math.max(0.006, floor * 3);
      const loud = F.filter((f) => f.rms >= gate), db = (r) => 20 * Math.log10(Math.max(r, 1e-6));
      const f0s = F.filter((f) => f.f0 > 0 && f.rms >= gate).map((f) => f.f0);
      if (loud.length > 10 && f0s.length > 10) {
        m.voice = true;
        const med = median(f0s), st = f0s.map((f) => 12 * Math.log2(f / med)).filter((v) => Math.abs(v) < 12); // drop octave slips
        m.pitchHz = Math.round(med); m.pitchSd = sd(st);
        const stS = st.slice().sort((a, b) => a - b); m.pitchRange = stS[Math.floor(stS.length * 0.95)] - stS[Math.floor(stS.length * 0.05)];
        const dbs = loud.map((f) => db(f.rms)); m.levelDb = mean(dbs); m.levelSd = sd(dbs); m.peakDb = db(Math.max(...F.map((f) => f.rms)));
        // sentence ends (estimate): is there a pause after it, does the voice fall, does the volume drop away
        let marked = 0, falls = 0, trails = 0, counted = 0, pitched = 0;
        ends.forEach((e, k) => {
          const s0 = W[k ? ends[k - 1] + 1 : 0].s, e1 = W[e].e;
          if (e1 - s0 < 1.5) return;
          counted++;
          if (e === W.length - 1 || W[e + 1].s - e1 >= 0.35) marked++;
          const body = F.filter((f) => f.t >= s0 && f.t < e1 - 0.6 && f.rms >= gate), tail = F.filter((f) => f.t >= e1 - 0.6 && f.t <= e1 && f.rms >= gate);
          const bp = body.filter((f) => f.f0 > 0).map((f) => f.f0), tp = tail.filter((f) => f.f0 > 0).map((f) => f.f0);
          if (bp.length > 5 && tp.length > 2) { pitched++; if (12 * Math.log2(median(tp) / median(bp)) <= -1) falls++; }
          if (body.length > 5 && tail.length > 2 && db(mean(tail.map((f) => f.rms))) - db(mean(body.map((f) => f.rms))) <= -6) trails++;
        });
        m.ends = { counted, marked, falls, pitched, trails };
      }
    }
    // how much of the sample script was said (longest common run of words, in order)
    if (script) {
      const S = script.split(/\s+/).map((w) => ({ w, n: norm(w) })).filter((w) => w.n), T = W.map((w) => norm(w.w));
      const a = S.length, b = T.length, L = new Uint16Array((a + 1) * (b + 1)), at = (i, j) => i * (b + 1) + j;
      for (let i = a - 1; i >= 0; i--) for (let j = b - 1; j >= 0; j--) L[at(i, j)] = S[i].n === T[j] ? L[at(i + 1, j + 1)] + 1 : Math.max(L[at(i + 1, j)], L[at(i, j + 1)]);
      const said = new Array(a).fill(false), saidAt = new Array(a).fill(null);
      for (let i = 0, j = 0; i < a && j < b;) { if (S[i].n === T[j]) { said[i] = true; saidAt[i] = W[j].s; i++; j++; } else if (L[at(i + 1, j)] >= L[at(i, j + 1)]) i++; else j++; }
      m.script = { total: a, said: said.filter(Boolean).length, map: S.map((w, i) => [w.w, said[i] ? 1 : 0, saidAt[i]]) };
      m.match = a ? m.script.said / a : 0;
    }
    return { m, flags, pauses, W };
  }

  /* what each number means. The ranges are the ones speaking coaches commonly give; they are guides, not rules. */
  function verdicts(m) {
    const v = [];
    const add = (id, label, value, tone, note) => v.push({ id, label, value, tone, note });
    const w = Math.round(m.wpm);
    add("pace", "Pace", `${w} <small>wpm</small>`, w >= 130 && w <= 170 ? "good" : w >= 110 && w <= 190 ? "warn" : "bad",
      w < 110 ? "Slow. Most interview answers sit at 130–170 words a minute." : w < 130 ? "A little slow; 130–170 is the usual range." : w <= 170 ? "In the usual 130–170 range." : w <= 190 ? "A little fast; leave a breath after each point." : "Fast. Slow down so each point lands.");
    const fr = m.fillerRate;
    add("fillers", "Filler words", `${m.fillers} <small>${fr ? `· ${fr.toFixed(1)}/min` : ""}</small>`, fr <= 1.5 ? "good" : fr <= 4 ? "warn" : "bad",
      `${m.fillers ? m.fillerList.slice(0, 3).map(([k, n]) => `${k} ×${n}`).join(", ") : "None heard"}. The recogniser misses some, so this is the least there were.`);
    const share = m.dur ? m.pauseTime / m.dur : 0;
    add("pauses", "Pauses", `${m.pauses} <small>${m.longest ? `· longest ${m.longest.toFixed(1)} s` : ""}</small>`, m.longPauses > 2 || share > 0.3 ? "bad" : m.longPauses || (m.dur > 30 && share < 0.04) ? "warn" : "good",
      m.longPauses > 2 ? `${m.longPauses} pauses of 2 s or more: they read as losing the thread.` : m.longPauses ? `${m.longPauses} pause${m.longPauses > 1 ? "s" : ""} of 2 s or more.` : m.dur > 30 && share < 0.04 ? "Almost no pauses: it can sound rushed. Pause after each point." : "Short pauses between points, none too long.");
    if (m.voice) {
      add("pitch", "Intonation", `${m.pitchRange.toFixed(1)} <small>semitones</small>`, m.pitchSd >= 2.2 ? "good" : m.pitchSd >= 1.4 ? "warn" : "bad",
        m.pitchSd >= 2.2 ? `Your pitch moves: it sounds engaged. Around ${m.pitchHz} Hz.` : m.pitchSd >= 1.4 ? "Some movement. Lift the key words a little more." : "Flat: the pitch hardly moves. Stress one word in each sentence.");
      const e = m.ends || {};
      add("volume", "Volume", `±${m.levelSd.toFixed(1)} <small>dB</small>`, m.peakDb < -32 ? "bad" : (e.counted && e.trails / e.counted > 0.4) || m.levelSd > 9 ? "warn" : "good",
        m.peakDb < -32 ? "Very quiet for this microphone: move closer or speak up." : e.counted && e.trails / e.counted > 0.4 ? `You trail off at the end of ${e.trails} of ${e.counted} sentences.` : m.levelSd > 9 ? "Uneven: some parts are much quieter than others." : "Steady from start to finish.");
    }
    if (m.script) { const p = Math.round(m.match * 100); add("match", "Script said", `${p}<small>%</small>`, p >= 90 ? "good" : p >= 70 ? "warn" : "bad", `${m.script.said} of ${m.script.total} words of the sample, in order.`); }
    return v;
  }

  /* One number for a take, ELSA-style: a DELIVERY score made only from the measurements above (pace, fluency =
     fillers + long pauses + repeats, intonation, volume, and how much of the sample was said). It is not a
     pronunciation grade, and the page says so next to the ring. */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (x, x0, x1, y0, y1) => y0 + clamp((x - x0) / (x1 - x0), 0, 1) * (y1 - y0);
  function scores(m) {
    const w = m.wpm || 0, fr = m.fillerRate || 0;
    const pace = w >= 130 && w <= 170 ? 100 : w < 130 ? lerp(w, 80, 130, 30, 100) : lerp(w, 170, 220, 100, 30);
    let flu = fr <= 1.5 ? lerp(fr, 0, 1.5, 100, 88) : fr <= 4 ? lerp(fr, 1.5, 4, 88, 62) : lerp(fr, 4, 10, 62, 25);
    flu -= Math.min(30, (m.longPauses || 0) * 10) + Math.min(9, (m.repeats || 0) * 3) + (m.dur > 30 && m.pauseTime / m.dur < 0.04 ? 8 : 0);
    const parts = [{ id: "pace", label: "Pace", v: pace, w: 0.25 }, { id: "fluency", label: "Fluency", v: clamp(flu, 10, 100), w: 0.4 }];
    if (m.voice) {
      const e = m.ends || {};
      let vol = 100 - (m.levelSd > 9 ? 15 : 0) - (e.counted ? (e.trails / e.counted) * 40 : 0); if (m.peakDb < -32) vol = Math.min(vol, 45);
      parts.push({ id: "pitch", label: "Intonation", v: lerp(m.pitchSd, 0.6, 2.4, 30, 100), w: 0.2 }, { id: "volume", label: "Volume", v: clamp(vol, 10, 100), w: 0.15 });
    }
    if (m.script && m.script.total) { parts.forEach((p) => { p.w *= 0.65; }); parts.push({ id: "match", label: "Script", v: (m.match || 0) * 100, w: 0.35 }); }
    const tw = parts.reduce((a, p) => a + p.w, 0);
    parts.forEach((p) => { p.v = Math.round(p.v); });
    return { total: Math.round(parts.reduce((a, p) => a + p.v * p.w, 0) / tw), parts };
  }
  const tone = (s) => (s >= 80 ? "good" : s >= 60 ? "warn" : "bad");
  const word = (s) => (s >= 85 ? "Excellent" : s >= 70 ? "Good" : s >= 50 ? "Getting there" : "Keep practising");

  function injectStyles() {
    if (document.getElementById("sl-css")) return;
    const st = document.createElement("style");
    st.id = "sl-css";
    st.textContent = `
      .main-inner:has(.sl-app) { max-width: 980px; }
      body:has(#content .sl-app) #contentHeader, body:has(#content .sl-app) #prevNextNav, #content:has(> .sl-app) > h1 { display: none !important; }
      .sl { --g: #22c55e; --a: #f59e0b; --r: #ef4444; padding-bottom: 72px; display: flex; flex-direction: column; gap: 16px; font-size: 13.5px; color: var(--text); container: sl / inline-size; }
      .sl-top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .sl-top h2 { margin: 0 !important; font-size: 21px !important; letter-spacing: -.02em; border: 0 !important; }
      .sl-top h2::after { display: none !important; }
      .sl-top .sub { color: var(--text-faint); font-size: 12.5px; }
      .sl-sp { flex: 1; }
      .sl-tabs { display: inline-flex; padding: 3px; gap: 2px; border-radius: 999px; background: var(--surface); border: 1px solid var(--border); }
      .sl-tabs button { font: inherit; font-size: 12.5px; font-weight: 600; border: 0; background: none; color: var(--text-dim); padding: 6px 14px; border-radius: 999px; cursor: pointer; }
      .sl-tabs button.on { background: var(--accent); color: var(--w-0a0e14-t, #0a0e14); }
      .sl-back { display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 13px; font-weight: 600; border: 1px solid var(--border); background: var(--surface); color: var(--text); padding: 6px 12px; border-radius: 999px; cursor: pointer; }
      .sl-back:hover { border-color: var(--accent); }
      .sl-card { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 16px; min-width: 0; }
      .sl-h { display: flex; align-items: center; gap: 8px; margin: 0 0 10px; font-size: 11px; letter-spacing: .09em; text-transform: uppercase; color: var(--text-dim); font-weight: 700; }
      .sl-h .c { color: var(--text-faint); font-weight: 500; letter-spacing: 0; text-transform: none; font-size: 12px; }
      .sl-hint { color: var(--text-faint); font-size: 12px; line-height: 1.5; }
      .sl-empty { color: var(--text-faint); font-size: 13px; line-height: 1.6; }
      .sl-err { color: var(--r); font-size: 13px; text-align: center; max-width: 520px; }
      /* home */
      .sl-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
      .sl-stat { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 12px 14px; display: flex; align-items: center; gap: 12px; min-width: 0; }
      .sl-stat .ic { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; font-size: 18px; background: var(--surface-2); flex: none; }
      .sl-stat b { display: block; font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; }
      .sl-stat span { color: var(--text-faint); font-size: 12px; }
      .sl-sec { font-size: 11px; letter-spacing: .09em; text-transform: uppercase; color: var(--text-faint); font-weight: 700; margin: 4px 2px -6px; }
      .sl-lessons { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px; }
      .sl-lesson { display: flex; align-items: center; gap: 12px; text-align: left; font: inherit; color: var(--text); background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 12px 14px; cursor: pointer; min-width: 0; transition: border-color .12s, transform .12s, background .12s; }
      .sl-lesson:hover { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 5%, var(--surface)); transform: translateY(-1px); }
      .sl-lesson .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
      .sl-lesson .n { font-weight: 600; font-size: 13.5px; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .sl-lesson .d { color: var(--text-faint); font-size: 12px; }
      .sl-ring { --p: 0; --c: var(--border); position: relative; width: 46px; height: 46px; border-radius: 50%; flex: none; display: grid; place-items: center; background: conic-gradient(var(--c) calc(var(--p) * 1%), var(--surface-2) 0); font-weight: 700; font-size: 13px; font-variant-numeric: tabular-nums; }
      .sl-ring::before { content: ""; position: absolute; inset: 5px; border-radius: 50%; background: var(--surface); }
      .sl-ring > * { position: relative; }
      .sl-ring.good { --c: var(--g); } .sl-ring.warn { --c: var(--a); } .sl-ring.bad { --c: var(--r); }
      .sl-ring.new { color: var(--text-faint); font-size: 16px; }
      .sl-ring.big { width: 148px; height: 148px; font-size: 44px; letter-spacing: -.03em; }
      .sl-ring.big::before { inset: 12px; }
      .sl-ring.big small { display: block; font-size: 12px; font-weight: 600; letter-spacing: 0; color: var(--text-dim); margin-top: -4px; text-align: center; }
      /* practise */
      .sl-stage { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 22px 16px 20px; }
      .sl-stage h3 { margin: 0 !important; font-size: 19px !important; text-align: center; border: 0 !important; }
      .sl-stage .meta { color: var(--text-faint); font-size: 12.5px; margin-top: -10px; text-align: center; }
      .sl-script { width: 100%; max-width: 760px; padding: 16px 18px; border-radius: 14px; background: var(--bg); border: 1px solid var(--border-soft); line-height: 1.8; font-size: 16px; max-height: 260px; overflow: auto; }
      .sl-script.hidden { color: var(--text-faint); font-size: 13.5px; text-align: center; }
      .sl-pills { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
      .sl-listen { display: inline-flex; align-items: center; gap: 4px; }
      .sl-voice { font: inherit; font-size: 12px; border: 1px solid var(--border); background: var(--surface-2); color: var(--muted, #9aa4b2); padding: 5px 8px; border-radius: 999px; cursor: pointer; max-width: 150px; }
      .sl-voice:focus-visible { outline: 2px solid var(--accent); }
      .sl-pill { display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 12.5px; font-weight: 600; border: 1px solid var(--border); background: var(--surface-2); color: var(--text); padding: 6px 13px; border-radius: 999px; cursor: pointer; }
      .sl-pill:hover:not(:disabled) { border-color: var(--accent); }
      .sl-pill:disabled { opacity: .5; cursor: default; }
      .sl-pill.on { border-color: var(--accent); color: var(--accent); }
      .sl-pill.primary { background: var(--accent); border-color: var(--accent); color: var(--w-0a0e14-t, #0a0e14); }
      .sl-mic { position: relative; width: 92px; height: 92px; border-radius: 50%; border: 0; cursor: pointer; display: grid; place-items: center; color: #fff; background: linear-gradient(145deg, color-mix(in srgb, var(--accent) 88%, #fff), var(--accent)); box-shadow: 0 10px 28px color-mix(in srgb, var(--accent) 40%, transparent); transition: transform .12s; }
      .sl-mic:hover:not(:disabled) { transform: scale(1.04); }
      .sl-mic:active:not(:disabled) { transform: scale(.97); }
      .sl-mic:disabled { opacity: .5; cursor: default; box-shadow: none; }
      .sl-mic svg { width: 36px; height: 36px; }
      .sl-mic.on { background: linear-gradient(145deg, color-mix(in srgb, var(--r) 85%, #fff), var(--r)); box-shadow: 0 10px 28px color-mix(in srgb, var(--r) 40%, transparent); }
      .sl-mic.on::after { content: ""; position: absolute; inset: -8px; border-radius: 50%; border: 2px solid var(--r); opacity: .6; animation: sl-pulse 1.3s ease-out infinite; }
      @keyframes sl-pulse { to { inset: -22px; opacity: 0; } }
      @media (prefers-reduced-motion: reduce) { .sl-mic.on::after { animation: none; } .sl-lesson:hover { transform: none; } }
      .sl-time { font: 600 24px/1 var(--mono, monospace); font-variant-numeric: tabular-nums; text-align: center; }
      .sl-time small { display: block; font: 500 12.5px/1.4 var(--sans, sans-serif); color: var(--text-faint); margin-top: 6px; }
      .sl-wave { width: min(100%, 420px); height: 44px; }
      .sl-busy { display: flex; align-items: center; gap: 10px; color: var(--text-dim); }
      .sl-jobbar { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--card, rgba(255,255,255,.04)); font-size: 13px; position: sticky; top: 0; z-index: 5; }
      .sl-jobbar small { color: var(--text-dim); }
      .sl-jobbar.warn { border-color: #f59e0b; flex-wrap: wrap; }
      .sl-jobbar.warn .sl-pill:first-of-type { margin-left: auto; }
      .sl-jobbar.ok { border-color: #22c55e; }
      .sl-jobbar.ok > span:nth-child(2) { flex: 1; }
      .sl-tick { width: 20px; height: 20px; border-radius: 50%; background: #22c55e; display: grid; place-items: center; flex: none; animation: sl-pop .35s ease-out; }
      .sl-tick svg { width: 14px; height: 14px; fill: none; stroke: #0b1a10; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 20; stroke-dashoffset: 0; animation: sl-draw .4s .15s ease-out backwards; }
      @keyframes sl-pop { from { transform: scale(.4); } to { transform: scale(1); } }
      @keyframes sl-draw { from { stroke-dashoffset: 20; } to { stroke-dashoffset: 0; } }
      .sl-jobbar.ok .sl-pill { margin-left: auto; }
      .sl-jobbar.run { border-color: #22c55e; background: color-mix(in srgb, #22c55e 9%, var(--card, rgba(255,255,255,.04))); }
      .sl-jobbar.run .sl-spin { border-color: color-mix(in srgb, #22c55e 30%, transparent); border-top-color: #22c55e; }
      .sl-jobbar.run b { color: #22c55e; }
      .sl-spin { width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--border); border-top-color: var(--accent); animation: sl-s .8s linear infinite; flex: none; }
      @keyframes sl-s { to { transform: rotate(360deg); } }
      .sl-more { width: 100%; max-width: 760px; }
      .sl-more summary { cursor: pointer; color: var(--text-faint); font-size: 12.5px; text-align: center; list-style: none; }
      .sl-more summary::-webkit-details-marker { display: none; }
      .sl-more[open] summary { margin-bottom: 10px; }
      .sl-chk { display: inline-flex; align-items: center; gap: 6px; color: var(--text-dim); font-size: 12.5px; cursor: pointer; }
      .sl input[type=text] { font: inherit; font-size: 14px; color: var(--text); background: var(--surface-2); border: 1px solid var(--border); border-radius: 999px; padding: 8px 14px; width: min(100%, 420px); text-align: center; }
      .sl input[type=text]:focus { outline: none; border-color: var(--accent); }
      /* result */
      .sl-res { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 22px; align-items: center; }
      @container sl (max-width: 620px) { .sl-res { grid-template-columns: 1fr; justify-items: center; } .sl-stats { grid-template-columns: 1fr; } }
      .sl-skills { display: flex; flex-direction: column; gap: 9px; width: 100%; min-width: 0; }
      .sl-skill { display: grid; grid-template-columns: 92px minmax(0, 1fr) 34px; gap: 10px; align-items: center; font-size: 12.5px; }
      .sl-skill .bar { height: 8px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
      .sl-skill .bar i { display: block; height: 100%; border-radius: 999px; }
      .sl-skill.good .bar i { background: var(--g); } .sl-skill.warn .bar i { background: var(--a); } .sl-skill.bad .bar i { background: var(--r); }
      .sl-skill b { text-align: right; font-variant-numeric: tabular-nums; }
      .sl-tips { display: flex; flex-direction: column; gap: 8px; }
      .sl-tip { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: var(--bg); border: 1px solid var(--border-soft); line-height: 1.5; }
      .sl-tip i { width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; flex: none; }
      .sl-tip.good i { background: var(--g); } .sl-tip.warn i { background: var(--a); } .sl-tip.bad i { background: var(--r); }
      .sl-tip b { font-weight: 600; }
      .sl-words { line-height: 2; font-size: 16px; max-height: 340px; overflow: auto; }
      .sl-words span { border-radius: 4px; padding: 1px 1px; }
      .sl-words span[data-t] { cursor: pointer; }
      .sl-words span[data-t]:hover { background: color-mix(in srgb, var(--accent) 16%, transparent); }
      .sl-words span.now { background: color-mix(in srgb, var(--accent) 30%, transparent); }
      .sl-words .ok { color: var(--g); }
      .sl-words .miss { color: var(--r); }
      .sl-words .f, .sl-words .u, .sl-words .r { color: var(--a); }
      .sl-words .u { border-bottom: 1px dashed var(--a); }
      .sl-words em { font-style: normal; font: 600 10.5px/1 var(--mono, monospace); color: var(--text-faint); border: 1px solid var(--border); border-radius: 999px; padding: 1px 6px; margin: 0 3px; white-space: nowrap; }
      .sl-words em.long { color: var(--r); border-color: color-mix(in srgb, var(--r) 50%, transparent); }
      .sl-key { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 10px; font-size: 12px; color: var(--text-faint); }
      .sl-key i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; }
      .sl audio { width: 100%; height: 36px; margin-bottom: 10px; }
      .sl-acts { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
      .sl-facts { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; font-size: 12.5px; color: var(--text-dim); }
      .sl-facts b { color: var(--text); font-variant-numeric: tabular-nums; font-weight: 600; }
      .sl-chart { width: 100%; height: 90px; display: block; }
      .sl details.sl-card > summary { cursor: pointer; font-size: 11px; letter-spacing: .09em; text-transform: uppercase; color: var(--text-dim); font-weight: 700; }
      .sl details.sl-card[open] > summary { margin-bottom: 12px; }
      /* takes */
      .sl-take { display: flex; align-items: center; gap: 12px; padding: 9px 4px; border-bottom: 1px solid var(--border-soft); cursor: pointer; min-width: 0; }
      .sl-take:last-child { border-bottom: 0; }
      .sl-take:hover { background: color-mix(in srgb, var(--accent) 5%, transparent); }
      .sl-take .tx { flex: 1; min-width: 0; }
      .sl-take .n { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .sl-take .d { color: var(--text-faint); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .sl-ring.sm { width: 38px; height: 38px; font-size: 12px; }
      .sl-ring.sm::before { inset: 4px; }
      .sl-x { border: 0; background: none; color: var(--text-faint); cursor: pointer; font-size: 13px; padding: 4px 7px; border-radius: 6px; }
      .sl-x:hover { color: var(--r); background: var(--surface-2); }
      /* journey (v3) */
      .sl-stat { border-color: color-mix(in srgb, var(--c, var(--border)) 35%, var(--border)); background: linear-gradient(135deg, color-mix(in srgb, var(--c, transparent) 12%, var(--surface)), var(--surface) 70%); }
      .sl-stat .ic { background: color-mix(in srgb, var(--c, var(--surface-2)) 22%, var(--surface-2)); }
      .sl-tracks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .sl-track { display: flex; align-items: center; gap: 12px; text-align: left; font: inherit; color: var(--text); padding: 14px; border-radius: 18px; cursor: pointer; min-width: 0; border: 1.5px solid var(--border); background: var(--surface); opacity: .72; transition: opacity .12s, transform .12s, border-color .12s; }
      .sl-track:hover { opacity: 1; transform: translateY(-1px); }
      .sl-track.on { opacity: 1; border-color: var(--c1); background: linear-gradient(135deg, color-mix(in srgb, var(--c1) 26%, var(--surface)), color-mix(in srgb, var(--c2) 16%, var(--surface))); box-shadow: 0 8px 26px color-mix(in srgb, var(--c1) 22%, transparent); }
      .sl-track .ic { width: 46px; height: 46px; flex: none; border-radius: 14px; display: grid; place-items: center; font-size: 22px; background: linear-gradient(135deg, var(--c1), var(--c2)); }
      .sl-track .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .sl-track b { font-size: 15px; letter-spacing: -.01em; }
      .sl-track .tx > span { color: var(--text-dim); font-size: 12px; }
      .sl-track .bar, .sl-week .wb { display: block; height: 7px; border-radius: 999px; background: color-mix(in srgb, var(--text) 10%, transparent); overflow: hidden; margin: 5px 0 2px; }
      .sl-track .bar i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--c1), var(--c2)); }
      .sl-track .n { font-variant-numeric: tabular-nums; }
      .sl-next { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 14px; align-items: center; text-align: left; font: inherit; color: #fff; border: 0; cursor: pointer; padding: 16px 18px; border-radius: 18px; background: linear-gradient(120deg, var(--c1), var(--c2)); box-shadow: 0 10px 30px color-mix(in srgb, var(--c1) 35%, transparent); transition: transform .12s; }
      button.sl-next:hover { transform: translateY(-1px); }
      .sl-next.done { cursor: default; }
      .sl-next .k { font-size: 11px; letter-spacing: .09em; text-transform: uppercase; font-weight: 700; opacity: .85; }
      .sl-next b { grid-column: 1; font-size: 19px; letter-spacing: -.02em; line-height: 1.25; }
      .sl-next .s { grid-column: 1; font-size: 12.5px; opacity: .88; }
      .sl-next .btn { grid-column: 2; grid-row: 1 / span 3; background: #fff; color: #17121f; font-weight: 800; font-size: 13.5px; padding: 10px 18px; border-radius: 999px; white-space: nowrap; }
      .sl-months { display: flex; gap: 8px; flex-wrap: wrap; }
      .sl-months button { font: inherit; font-size: 12.5px; font-weight: 700; color: var(--text-dim); background: var(--surface); border: 1px solid var(--border); border-radius: 999px; padding: 7px 14px; cursor: pointer; display: inline-flex; gap: 8px; align-items: center; }
      .sl-months button span { font-weight: 600; font-size: 11.5px; opacity: .75; font-variant-numeric: tabular-nums; }
      .sl-months button:hover { border-color: var(--c1); color: var(--text); }
      .sl-months button.on { color: #fff; border-color: transparent; background: linear-gradient(120deg, var(--c1), var(--c2)); }
      .sl-week { border-radius: 18px; border: 1px solid color-mix(in srgb, var(--h) 38%, var(--border)); background: linear-gradient(180deg, color-mix(in srgb, var(--h) 13%, var(--surface)), var(--surface) 62%); padding: 12px 14px 14px; min-width: 0; }
      .sl-week.soon { opacity: .6; }
      .sl-week .wh { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .sl-week .wn { font-size: 10.5px; font-weight: 800; letter-spacing: .1em; color: #fff; background: var(--h); padding: 4px 9px; border-radius: 999px; }
      .sl-week .wh b { font-size: 15px; letter-spacing: -.01em; }
      .sl-week .wc { font-size: 12px; font-weight: 700; color: var(--h); font-variant-numeric: tabular-nums; }
      .sl-week .wb { width: 90px; margin: 0; }
      .sl-week .wb i { display: block; height: 100%; border-radius: 999px; background: var(--h); }
      .sl-path { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; margin-top: 22px; }
      .sl-node { position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; font: inherit; color: var(--text); background: none; border: 0; padding: 0 2px; cursor: pointer; min-width: 0; }
      .sl-node:nth-child(even) { margin-top: 14px; }
      .sl-node::before { content: ""; position: absolute; top: 25px; right: 50%; width: 100%; height: 4px; border-radius: 4px; background: color-mix(in srgb, var(--h) 22%, var(--surface-2)); transform: rotate(-9deg); z-index: 0; }
      .sl-node:nth-child(even)::before { transform: rotate(9deg); top: 18px; }
      .sl-node:first-child::before { display: none; }
      .sl-node.done::before { background: var(--h); }
      .sl-node .dot { position: relative; z-index: 1; width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 18px; color: var(--h); background: var(--surface); border: 3px solid color-mix(in srgb, var(--h) 60%, var(--border)); box-shadow: 0 4px 0 color-mix(in srgb, var(--h) 30%, transparent); transition: transform .12s; }
      .sl-node:hover:not(:disabled) .dot { transform: translateY(-2px) scale(1.05); }
      .sl-node:active:not(:disabled) .dot { transform: translateY(2px); box-shadow: none; }
      .sl-node.done .dot { color: #fff; border-color: transparent; background: linear-gradient(145deg, color-mix(in srgb, var(--h) 78%, #fff), var(--h)); box-shadow: 0 4px 0 color-mix(in srgb, var(--h) 55%, #000); }
      .sl-node.review .dot { font-size: 22px; border-style: dashed; }
      .sl-node.review.done .dot { border-style: solid; background: linear-gradient(145deg, #fde047, #f59e0b); box-shadow: 0 4px 0 #b45309; }
      .sl-node.review:not(.done) .dot { filter: grayscale(.7); }
      .sl-node.soon { cursor: default; opacity: .45; }
      .sl-node.soon .dot { border-style: dashed; border-color: var(--border); color: var(--text-faint); box-shadow: none; }
      .sl-node.cur .dot { border-color: var(--h); box-shadow: 0 0 0 5px color-mix(in srgb, var(--h) 26%, transparent), 0 4px 0 color-mix(in srgb, var(--h) 45%, transparent); animation: sl-bob 1.6s ease-in-out infinite; }
      @keyframes sl-bob { 50% { transform: translateY(-4px); } }
      .sl-node .go { position: absolute; z-index: 2; top: -19px; font-size: 9.5px; font-weight: 800; letter-spacing: .08em; color: #fff; background: var(--h); padding: 3px 7px; border-radius: 7px; }
      .sl-node .go::after { content: ""; position: absolute; left: 50%; bottom: -4px; width: 8px; height: 8px; background: var(--h); transform: translateX(-50%) rotate(45deg); }
      .sl-node.part .dot::after { content: ""; position: absolute; inset: -4px; border-radius: 50%; background: conic-gradient(#22c55e calc(var(--pp) * 1%), transparent 0); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px)); mask: radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px)); }
      .sl-node.part .st { color: #22c55e; }
      .sl-node .st { height: 14px; font-size: 11px; font-weight: 700; color: var(--text-faint); font-variant-numeric: tabular-nums; }
      .sl-stars { color: #facc15; letter-spacing: 1px; } .sl-stars i { font-style: normal; color: color-mix(in srgb, var(--text) 18%, transparent); }
      .sl-node .lb { font-size: 11.5px; line-height: 1.25; color: var(--text-dim); text-align: center; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .sl-node.cur .lb, .sl-node.done .lb { color: var(--text); font-weight: 600; }
      @container sl (max-width: 620px) { .sl-tracks { grid-template-columns: 1fr; } .sl-path { grid-template-columns: repeat(4, minmax(0, 1fr)); row-gap: 26px; } .sl-node::before { display: none; } .sl-node:nth-child(even) { margin-top: 0; } .sl-next { grid-template-columns: 1fr; } .sl-next .btn { grid-column: 1; grid-row: auto; justify-self: start; margin-top: 8px; } }
      @media (prefers-reduced-motion: reduce) { .sl-node.cur .dot { animation: none; } }
      /* lesson */
      .sl-band { width: 100%; border-radius: 14px; padding: 12px 16px; color: #fff; background: linear-gradient(120deg, var(--h), color-mix(in srgb, var(--h) 55%, #ec4899)); display: flex; flex-direction: column; gap: 2px; }
      .sl-band .k { font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; font-weight: 700; opacity: .88; }
      .sl-band b { font-size: 18px; letter-spacing: -.02em; }
      .sl-rev { display: flex; flex-direction: column; gap: 12px; }
      .sl-step { width: 100%; max-width: 760px; display: flex; gap: 12px; align-items: flex-start; text-align: left; padding: 12px 14px; border-radius: 14px; line-height: 1.55; border: 1px solid color-mix(in srgb, var(--c) 35%, var(--border)); background: color-mix(in srgb, var(--c) 9%, var(--surface)); }
      .sl-step .n { width: 26px; height: 26px; flex: none; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 13px; color: #fff; background: var(--c); }
      .sl-step .k { font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; font-weight: 800; color: var(--c); margin-bottom: 3px; }
      .sl-step > div { min-width: 0; flex: 1; }
      .sl-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px; }
      .sl-chip { font: inherit; font-size: 13px; font-weight: 600; color: var(--text); border: 1px solid color-mix(in srgb, var(--c) 45%, var(--border)); background: color-mix(in srgb, var(--c) 16%, var(--surface)); padding: 5px 11px; border-radius: 999px; cursor: pointer; text-align: left; }
      .sl-chip:hover { background: color-mix(in srgb, var(--c) 30%, var(--surface)); }
      .sl-stage .sl-script { border-color: color-mix(in srgb, var(--h, var(--border)) 40%, var(--border-soft)); }
      .sl-stage[style] .sl-mic:not(.on) { background: linear-gradient(145deg, color-mix(in srgb, var(--h) 75%, #fff), var(--h)); box-shadow: 0 10px 28px color-mix(in srgb, var(--h) 45%, transparent); }
      .sl-stage .meta:empty { display: none; }
      .sl-opt { display: flex; flex-direction: column; align-items: center; gap: 6px; margin-top: 12px; }
      .sl-opt .k { font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; font-weight: 700; color: var(--text-faint); }
      .sl-delta { display: flex; gap: 8px; flex-wrap: wrap; font-size: 12px; font-weight: 700; }
      .sl-delta span { padding: 3px 9px; border-radius: 999px; background: var(--surface-2); color: var(--text-dim); font-variant-numeric: tabular-nums; }
      .sl-delta .up { color: var(--g); background: color-mix(in srgb, var(--g) 14%, transparent); }
      .sl-delta .down { color: var(--r); background: color-mix(in srgb, var(--r) 14%, transparent); }
      .sl-delta .best { color: #17121f; background: linear-gradient(120deg, #fde047, #f59e0b); }
      .sl-coach { border-color: color-mix(in srgb, #8b5cf6 40%, var(--border)); background: linear-gradient(160deg, color-mix(in srgb, #8b5cf6 10%, var(--surface)), var(--surface) 55%); }
      .sl-coach .sum { margin: 0 0 10px !important; font-size: 14.5px; line-height: 1.55; }
      .sl-fixes { display: flex; flex-direction: column; gap: 6px; }
      .sl-fix { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; padding: 8px 12px; border-radius: 12px; background: var(--bg); border: 1px solid var(--border-soft); line-height: 1.5; }
      .sl-fix .was { color: var(--r); text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--r) 60%, transparent); }
      .sl-fix .arr { color: var(--text-faint); }
      .sl-fix .now { color: var(--g); font-weight: 600; }
      .sl-fix .why { flex-basis: 100%; color: var(--text-faint); font-size: 12px; }
      .sl-step .k .sl-x { padding: 0 4px; font-size: 12px; }
      .sl-ring.mid { width: 84px; height: 84px; font-size: 25px; } .sl-ring.mid::before { inset: 8px; }
      .sl-lvl { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 12px; background: var(--bg); border: 1px solid var(--border-soft); margin-bottom: 10px; font-size: 12.5px; color: var(--text-dim); line-height: 1.45; }
      .sl-lvl b { flex: none; font-size: 17px; color: #fff; background: linear-gradient(120deg, #8b5cf6, #ec4899); padding: 4px 11px; border-radius: 10px; }
      .sl-rp { display: flex; flex-direction: column; gap: 12px; }
      .sl-rp input[type=text] { width: min(100%, 520px); }
      .sl-chat { display: flex; flex-direction: column; gap: 8px; }
      .sl-chat > div { display: flex; gap: 8px; align-items: flex-end; max-width: 86%; }
      .sl-chat > div > span { flex: none; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: var(--surface-2); font-size: 15px; }
      .sl-chat > div > div { padding: 9px 13px; border-radius: 16px; line-height: 1.55; font-size: 14.5px; }
      .sl-chat .q > div { background: color-mix(in srgb, #8b5cf6 16%, var(--surface)); border: 1px solid color-mix(in srgb, #8b5cf6 35%, var(--border)); border-bottom-left-radius: 4px; }
      .sl-chat .q.now > div { background: linear-gradient(120deg, color-mix(in srgb, #8b5cf6 34%, var(--surface)), color-mix(in srgb, #ec4899 22%, var(--surface))); font-size: 16px; }
      .sl-chat .a { align-self: flex-end; }
      .sl-chat .a > div { background: color-mix(in srgb, #06b6d4 14%, var(--surface)); border: 1px solid color-mix(in srgb, #06b6d4 35%, var(--border)); border-bottom-right-radius: 4px; }
      .sl-chat small { display: block; margin-top: 4px; font-size: 11.5px; color: var(--text-faint); font-variant-numeric: tabular-nums; }
      .sl-lines { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; font-size: 15px; }
      .sl-heard { display: grid; grid-template-columns: auto 1fr; gap: 4px 14px; margin-top: 6px; }
      .sl-heard > div { display: contents; }
      .sl-heard b { font-size: 15px; }
      .sl-heard .hit span { color: var(--g); } .sl-heard .pair span { color: var(--r); } .sl-heard .other span, .sl-heard .none span { color: var(--a); }
      /* readable samples (v9) */
      .sl-stage .sl-script:not(.hidden) { max-height: none; overflow: visible; max-width: 720px; padding: 20px 24px; font-size: 17.5px; line-height: 1.75; letter-spacing: .005em; text-wrap: pretty; border-left: 4px solid var(--h, var(--accent)); border-radius: 14px; }
      .sl-script p { margin: 0 0 20px !important; padding-bottom: 18px; border-bottom: 1px dashed var(--border-soft); }
      .sl-script p:last-child { padding-bottom: 0; border-bottom: 0; }
      .sl-stage .sl-script:not(.hidden) { font-weight: 400 !important; color: color-mix(in srgb, var(--text) 90%, transparent); text-align: left; }
      .sl-script .sn { display: block; margin-bottom: 7px; padding-left: 14px; position: relative; }
      .sl-script .sn::before { content: ""; position: absolute; left: 0; top: .78em; width: 5px; height: 5px; border-radius: 50%; background: color-mix(in srgb, var(--h, var(--accent)) 70%, transparent); }
      .sl-script mark.ph { background: color-mix(in srgb, #06b6d4 16%, transparent); color: #67e8f9; font-weight: 600; border-radius: 5px; padding: 0 4px; }
      .sl-script p:last-child { margin-bottom: 0 !important; }
      .sl-script .cue { font-style: normal; display: inline-block; font: 700 10.5px/1.5 var(--sans, sans-serif); letter-spacing: .05em; text-transform: uppercase; color: #f59e0b; background: color-mix(in srgb, #f59e0b 14%, transparent); border: 1px solid color-mix(in srgb, #f59e0b 35%, transparent); border-radius: 6px; padding: 0 6px; margin: 0 3px; vertical-align: 2px; white-space: nowrap; }
      .sl-micbar { position: sticky; bottom: 64px; z-index: 3; display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 12px 26px 10px; border-radius: 28px; background: color-mix(in srgb, var(--surface) 86%, transparent); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: 0 -6px 24px rgba(0, 0, 0, .28); }
      .sl-micbar { flex-direction: row; align-self: flex-end; gap: 14px; padding: 8px 18px 8px 8px; border-radius: 999px; border: 1px solid var(--border); }
      .sl-micbar .sl-mic { width: 60px; height: 60px; flex: none; } .sl-micbar .sl-mic svg { width: 26px; height: 26px; }
      .sl-micbar .sl-time { font-size: 18px; text-align: left; } .sl-micbar .sl-time small { margin-top: 3px; font-size: 11.5px; }
      .sl-micbar .sl-wave { width: 120px; height: 34px; }
      .sl-micbar .sl-busy { padding: 8px 6px 8px 14px; }
      .sl-words { max-height: none; overflow: visible; font-size: 16.5px; line-height: 1.9; text-wrap: pretty; }
      .sl-words .br { display: block; height: 12px; }
      .sl-coach .sl-step, .sl-step { font-size: 14.5px; }
      .sl-won { text-align: center; font-weight: 700; padding: 12px; border-radius: 14px; color: #fff; background: linear-gradient(120deg, #10b981, #06b6d4); }
    `;
    document.head.appendChild(st);
  }

  const MIC = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"/></svg>`;
  const STOP = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/></svg>`;
  const secs = (t) => (t >= 120 ? `${Math.round(t / 60)} min` : `${t} s`);

  // The take-analysis job outlives a mount: leave the section and come back and the bar is still there.
  const SHARED = { job: null, ready: null, pending: null, pendMore: 0, mounts: new Set() };
  /* A take being analysed is first parked in IndexedDB (this browser only, never leaves the PC). If the page is
     reloaded or closed mid-analysis the recording is not lost: next time the Lab opens it offers to analyse it again. */
  const idb = (mode, fn) => new Promise((res) => {
    try {
      const o = indexedDB.open("sl-pending", 1);
      o.onupgradeneeded = () => o.result.createObjectStore("p");
      o.onerror = () => res(null);
      o.onsuccess = () => { try { const tx = o.result.transaction("p", mode), rq = fn(tx.objectStore("p")); tx.oncomplete = () => { o.result.close(); res(rq ? rq.result : true); }; tx.onerror = tx.onabort = () => res(null); } catch { res(null); } };
    } catch { res(null); }
  });
  /* one slot per take (key = the job id) so a new take never replaces an unfinished one that is still waiting */
  const pendPut = (id, v) => idb("readwrite", (st) => st.put(v, id)), pendDel = (id) => idb("readwrite", (st) => st.delete(id));
  const pendReload = async () => { const l = (await idb("readonly", (st) => st.getAll())) || []; const ok = l.filter((x) => x && x.blob && x.pid).sort((a, b) => a.at - b.at); SHARED.pending = ok[0] || null; SHARED.pendMore = Math.max(0, ok.length - 1); SHARED.mounts.forEach((m) => m.bar()); };
  function mount(root) {
    injectStyles();
    // view: "home" (lessons) → "practise" (one lesson, the microphone) → "result" (a take); "progress" = every take
    const S = { state: null, items: [], view: "home", track: "comm", month: null, journey: { tracks: [] }, rv: null, pick: "", topic: "", showScript: true, model: "base.en", rec: null, busy: "", err: "", cur: null, urls: new Map(), speaking: false };
    for (const k of ["job", "ready", "pending"]) Object.defineProperty(S, k, { get: () => SHARED[k], set: (v) => { SHARED[k] = v; }, enumerable: true });
    root.innerHTML = `<div class="sl"><div class="sl-empty">Loading the Speaking Lab…</div></div>`;
    const box = root.firstElementChild, $ = (s) => box.querySelector(s);
    const item = () => S.items.find((i) => i.key === S.pick) || null;
    const takes = () => (S.state && Array.isArray(S.state.takes) ? S.state.takes : []);
    const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const when = (t) => new Date(t).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const go = (view) => { hush(); S.view = view; S.err = ""; draw(); window.scrollTo({ top: 0, behavior: "instant" }); };

    /* Save a change to the shared state. If this Speaking Lab was left meanwhile (a background job finishing later), the
       closure copy is stale: re-read the saved state and apply the change to THAT, never POST the old copy over newer data. */
    async function saveWith(mutate) {
      let st = S.state;
      if (!root.isConnected) {
        try { const r = window.loadWidgetState ? await window.loadWidgetState(STATE_URL) : { ok: false }; if (!r.ok || !r.data) throw new Error("the app could not read your saved data"); st = Array.isArray(r.data.takes) ? r.data : { ...r.data, takes: [] }; }
        catch (e) { toast(`Not saved: ${e.message}`, "error"); return false; }
      }
      mutate(st);
      try {
        const r = await fetch(STATE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(st) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `The app answered ${r.status}`);
        if (st !== S.state) SHARED.mounts.forEach((m) => m.refresh(st));
        return true;
      } catch (e) { toast(`Not saved: ${e.message}`, "error"); return false; }
    }
    async function save() {
      try {
        const r = await fetch(STATE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(S.state) });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `The app answered ${r.status}`);
        return true;
      } catch (e) { toast(`This take was not saved: ${e.message}`, "error"); return false; }
    }

    /* ----- "Listen": natural voice (2026-11-20; user: "is it possible to change more real voice for this") -----
       Kokoro on this PC (server.js /api/tts, tools/tts_kokoro.py): the sample is cut into sentences, each one made
       while the one before plays (~1× real time, so the first one takes a few seconds), cached so a second Listen
       starts at once. If the voice isn't available or fails, the browser's own voice reads the rest (as before). */
    const VOICES = [["am_michael", "Michael · US"], ["am_adam", "Adam · US"], ["af_heart", "Heart · US"], ["af_bella", "Bella · US"], ["bm_george", "George · UK"], ["bf_emma", "Emma · UK"]];
    let ttsOk = null, playTok = 0, playing = null;
    async function natural() {
      if (ttsOk !== null) return ttsOk;
      try { const r = await (await fetch("/api/tts/status", { cache: "no-store" })).json(); ttsOk = !!r.available; } catch { ttsOk = false; }
      return ttsOk;
    }
    function hush() {
      playTok++;
      if (playing) { try { playing.pause(); } catch { /* gone */ } playing = null; }
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      S.speaking = false;
    }
    function browserSay(text, rate, onend) {
      if (!window.speechSynthesis) { if (onend) onend(); return; }
      const u = new SpeechSynthesisUtterance(String(text).replace(/[“”"…]/g, " "));
      const v = window.speechSynthesis.getVoices().find((x) => /^en[-_]/i.test(x.lang) && /natural|online|aria|jenny|guy/i.test(x.name)) || window.speechSynthesis.getVoices().find((x) => /^en[-_]/i.test(x.lang));
      if (v) u.voice = v;
      u.lang = (v && v.lang) || "en-US"; u.rate = rate || 0.95;
      if (onend) u.onend = u.onerror = onend;
      window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
    }
    // pieces of ~40–200 characters (short ones join the next; long ones split at a comma, semicolon or dash). The voice
    // makes speech at about the speed it plays, so a 12 s sentence left a ~3 s gap: shorter pieces keep it ahead,
    // and the first piece is kept under ~80 characters so playback starts in ~3-4 s.
    function sentences(text) {
      const raw = String(text || "").replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim().match(/[^.!?]+(?:[.!?]+["”’)]*|$)\s*/g) || [];
      const out = [];
      for (let t of raw.map((x) => x.trim()).filter(Boolean)) {
        if (out.length && out[out.length - 1].length < 40) t = out.pop() + " " + t; // a short one rides with the next
        for (let max = out.length ? 200 : 80; t.length > max; max = 200) {
          const cut = Math.max(t.lastIndexOf(", ", max), t.lastIndexOf("; ", max), t.lastIndexOf(" — ", max), t.lastIndexOf(" - ", max));
          const at = cut > 40 ? cut + 1 : (t.lastIndexOf(" ", max) > 40 ? t.lastIndexOf(" ", max) : max);
          out.push(t.slice(0, at).trim()); t = t.slice(at).replace(/^[—-]\s*/, "").trim();
        }
        out.push(t);
      }
      if (out.length > 1 && out[out.length - 1].length < 40 && out[out.length - 2].length + out[out.length - 1].length < 200) {
        const last = out.pop(); out[out.length - 1] += " " + last; // a short closing line joins the one before
      }
      return out.filter(Boolean);
    }
    const voiceOf = () => (VOICES.some((v) => v[0] === S.state.voice) ? S.state.voice : VOICES[0][0]);
    const make = (text) => fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, voice: voiceOf(), speed: 1 }) })
      .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok || !j.url) throw new Error(j.error || `The app answered ${r.status}`); return j.url; });
    // plays the parts in order, asking for the next two while one plays; stops when hush() bumps playTok
    async function playParts(parts, tok, onDone) {
      const urls = []; const want = (i) => { if (i < parts.length && !urls[i]) { urls[i] = make(parts[i]); urls[i].catch(() => {}); } return urls[i]; };
      for (let i = 0; i < parts.length; i++) {
        want(i); want(i + 1); want(i + 2);
        let url;
        try { url = await urls[i]; } catch (e) {
          if (tok !== playTok) return;
          toast(`Natural voice failed (${e.message}), the browser voice reads the rest`, "error"); ttsOk = null;
          if (S.speaking === "loading") { S.speaking = true; draw(); }
          return browserSay(parts.slice(i).join(" "), 0.95, onDone);
        }
        if (tok !== playTok) return;
        if (S.speaking === "loading") { S.speaking = true; draw(); }
        await new Promise((res) => { const a = new Audio(url); playing = a; a.onended = a.onerror = res; a.play().catch(res); });
        if (tok !== playTok) return;
      }
      playing = null; onDone();
    }
    async function listen() {
      const it = item(); if (!it) return;
      if (S.speaking) { hush(); return draw(); }
      const tok = ++playTok;
      const done = () => { if (tok !== playTok) return; S.speaking = false; if (S.view === "practise" && !S.rec) draw(); };
      S.speaking = "loading"; draw();
      if (!(await natural())) { if (tok !== playTok) return; S.speaking = true; draw(); return browserSay(it.script, 0.95, done); }
      if (tok !== playTok) return;
      playParts(sentences(it.script), tok, done);
    }
    // a phrase chip / role-play line: same voice, one short request
    async function say(text) {
      hush(); const tok = playTok;
      if (!(await natural())) { if (tok === playTok) browserSay(text, 0.9); return; }
      if (tok === playTok) playParts(sentences(text), tok, () => {});
    }

    /* ----- recording ----- */
    function stopTracks() { const r = S.rec; if (!r) return; clearInterval(r.tick); cancelAnimationFrame(r.raf); try { r.stream.getTracks().forEach((t) => t.stop()); } catch { /* gone */ } try { r.ctx.close(); } catch { /* gone */ } }
    async function startRec() {
      S.err = ""; hush();
      if (!navigator.mediaDevices || !window.MediaRecorder) { S.err = "This browser can't record audio here. Open “More options” and use “Analyse a file…”."; return draw(); }
      let stream;
      // no automatic gain: it evens out the loudness this page measures
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { autoGainControl: false, noiseSuppression: true, echoCancellation: false } }); }
      catch (e) { S.err = e && e.name === "NotAllowedError" ? "The microphone is blocked for this site. Allow it from the icon in the address bar, then tap the microphone again." : "No microphone was found. Plug one in or choose one in Windows sound settings."; return draw(); }
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined);
      const chunks = []; mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      const ctx = new (window.AudioContext || window.webkitAudioContext)(), an = ctx.createAnalyser(); an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      const r = S.rec = { stream, mr, chunks, ctx, an, t0: performance.now(), mime: mr.mimeType || mime || "audio/webm", levels: [] };
      mr.onstop = () => finishRec(r);
      mr.start(1000);
      const data = new Float32Array(an.fftSize);
      // setInterval, not rAF: a tab in the background stops rAF, and the clock and the 10-minute stop must go on
      r.tick = setInterval(() => {
        an.getFloatTimeDomainData(data);
        let e = 0; for (let i = 0; i < data.length; i++) e += data[i] * data[i];
        r.levels.push(Math.sqrt(e / data.length)); if (r.levels.length > 60) r.levels.shift();
        const sec = (performance.now() - r.t0) / 1000, t = $(".sl-time b");
        if (t) t.textContent = clock(sec);
        if (sec >= MAX_SEC) stopRec();
      }, 50);
      const paint = () => {
        const c = $(".sl-wave");
        if (c && S.rec === r) {
          const w = c.width = c.clientWidth * 2, h = c.height = c.clientHeight * 2, g = c.getContext("2d");
          g.clearRect(0, 0, w, h);
          g.fillStyle = (getComputedStyle(box).getPropertyValue("--r") || "#f87171").trim() || "#f87171";
          const bw = w / 60;
          r.levels.forEach((v, i) => { const bh = Math.max(6, Math.min(h, v * h * 9)); g.beginPath(); g.roundRect((60 - r.levels.length + i) * bw + bw * 0.25, (h - bh) / 2, bw * 0.5, bh, bw * 0.25); g.fill(); });
          r.raf = requestAnimationFrame(paint);
        }
      };
      draw();
      r.raf = requestAnimationFrame(paint);
    }
    function stopRec() { const r = S.rec; if (r && r.mr.state !== "inactive") { r.sec = (performance.now() - r.t0) / 1000; try { r.mr.stop(); } catch { /* already */ } } }
    async function finishRec(r) {
      stopTracks(); S.rec = null;
      const sec = r.sec || (performance.now() - r.t0) / 1000;
      if (sec < MIN_SEC) { S.err = `That was under ${MIN_SEC} seconds: nothing to analyse. Tap the microphone and speak for longer.`; return draw(); }
      const blob = new Blob(r.chunks, { type: r.mime });
      if (S.view === "rp") return rpAnswer(blob, sec);
      if (S.view === "sound") return soundDone(blob);
      await process(blob, sec);
    }

    /* ----- a recording (from the microphone or a picked file) → a take ----- */
    /* The analysis runs as a background job: S.job. Nothing is locked while it runs (you can open other parts, days,
       progress...). When it finishes the take is saved; if you are still on that lesson its result opens, otherwise a
       "ready" bar offers it. The server analyses one take at a time, so a new take waits for the job to end. */
    const jobBarHtml = () => S.job ? `<div class="sl-jobbar run"><span class="sl-spin"></span><span><b>Analysing…</b> ${esc(S.job.msg)}<small> · ${esc(S.job.label)} · you can keep browsing, it carries on</small></span></div>`
      : S.pending ? `<div class="sl-jobbar warn"><span>⚠ An unfinished take is saved on this PC: <b>${esc(S.pending.label)}</b> (${esc(clock(S.pending.sec || 0))})${SHARED.pendMore ? ` and ${SHARED.pendMore} more` : ""}. It was cut off before it was scored.</span><button type="button" class="sl-pill primary" data-a="pendgo">Analyse it</button><button type="button" class="sl-pill" data-a="pendx">Discard</button></div>`
      : S.ready ? `<div class="sl-jobbar ok"><span class="sl-tick"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg></span><span>Your take is ready: <b>${esc(S.ready.label)}</b> scored ${S.ready.score}</span><button type="button" class="sl-pill primary" data-a="openready">View result</button><button type="button" class="sl-pill" data-a="closeready" title="Clear this and get ready for the next take">Reset</button></div>` : "";
    const refreshJobBar = () => { const slot = $(".sl-jobslot"); if (slot) { slot.innerHTML = jobBarHtml(); wireJobBar(); } };
    function wireJobBar() {
      const pg = $("[data-a=pendgo]"), px = $("[data-a=pendx]");
      if (pg) pg.addEventListener("click", () => { const p = S.pending; if (!p || S.job || S.rec || S.busy) return; S.pending = null; pendDel(p.pid); S.pick = p.key || ""; if (!p.key) S.topic = p.label === "Free practice" ? "" : p.label; S.model = p.model || S.model; S.view = "practise"; process(p.blob, p.sec); });
      if (px) px.addEventListener("click", async () => { if (!(await confirmBox("Discard this unfinished take? The recording is deleted and cannot be brought back.", { title: "Discard the take?", confirmLabel: "Discard", danger: true }))) return; const p = S.pending; S.pending = null; if (p) await pendDel(p.pid); await pendReload(); refreshJobBar(); });
      const o = $("[data-a=openready]"), c = $("[data-a=closeready]");
      if (o) o.addEventListener("click", () => { const r = S.ready; S.ready = null; if (!r || S.rec || S.busy) return refreshJobBar(); S.cur = r.id; S.from = "home"; S.view = "result"; draw(); window.scrollTo({ top: 0, behavior: "instant" }); });
      if (c) c.addEventListener("click", () => { S.ready = null; refreshJobBar(); });
    }
    async function process(blob, sec) {
      if (S.job) { S.err = "The earlier take is still being analysed. You can keep browsing; record the next one when it is ready."; return draw(); }
      const it = item(), id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
      const job = S.job = { id, key: it ? it.key : "", label: it ? (it.dayTitle ? `${it.dayTitle}: ${it.title}` : it.title) : (S.topic.trim() || "Free practice"),
        msg: S.model === "base.en" ? "Listening to your take… about as long as the take itself" : "Listening carefully to your take… a few times the length of the take" };
      S.err = ""; draw();
      try { if (window.Notification && Notification.permission === "default") Notification.requestPermission(); } catch { /* optional */ }
      pendPut(id, { pid: id, blob, sec, key: job.key, label: job.label, model: S.model, at: Date.now() });
      const fail = (msg) => { S.job = null; pendReload(); if (!root.isConnected) { notify(msg, "error"); SHARED.mounts.forEach((m) => m.bar()); return; } if (S.view === "practise" && !S.rec) { S.err = msg; draw(); } else { toast(msg, "error"); refreshJobBar(); } };
      let res = null, voice = null;
      try {
        const [r, v] = await Promise.all([
          fetch(`/api/speaking/analyse?id=${id}&model=${encodeURIComponent(S.model)}&words=${encodeURIComponent((S.state && S.state.vocab) || "")}`, { method: "POST", headers: { "Content-Type": blob.type || "audio/webm" }, body: blob }),
          voiceFrames(blob).catch(() => null),
        ]);
        res = await r.json().catch(() => ({})); voice = v;
        if (!r.ok) throw new Error(res.error || `The app answered ${r.status}`);
      } catch (e) { return fail(/Failed to fetch/i.test(e.message) ? "The app's server didn't answer. It may be restarting; try again in a moment." : e.message); }
      if (!res.words.length) {
        fetch("/api/speaking/delete-audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
        pendDel(id).then(pendReload); return fail("No speech was heard in that recording. Check the microphone and try again.");
      }
      const a = analyse(res.words, voice, it ? it.script : "", sec || res.duration);
      const take = {
        id, at: Date.now(), topic: it ? it.title : (S.topic.trim() || "Free practice"), where: it ? it.where : "", src: it ? it.key : "", target: it ? it.target : 0,
        model: res.model || S.model, text: res.text || "", words: res.words.map((w) => [w.w, w.s, w.e, w.p]),
        m: { ...a.m, script: a.m.script ? { total: a.m.script.total, said: a.m.script.said } : undefined },
      };
      const trim = (st) => st.takes.forEach((t, i) => { if (i >= KEEP_WORDS && t.words) delete t.words; });
      if (!root.isConnected) {
        // the section was left while it ran: merge into the CURRENT saved state (a stale copy must not overwrite
        // anything done since), then tell whichever Speaking Lab is open now
        let st = null;
        try { const r = window.loadWidgetState ? await window.loadWidgetState(STATE_URL) : { ok: false }; if (r.ok && r.data) st = Array.isArray(r.data.takes) ? r.data : { ...r.data, takes: [] }; } catch { /* below */ }
        if (!st) { SHARED.job = null; toast("Your take was heard but not saved: the app couldn't read your takes. Record it again.", "error"); SHARED.mounts.forEach((m) => m.bar()); return; }
        if (!st.takes.some((t) => t.id === id)) st.takes = [take, ...st.takes];
        trim(st);
        SHARED.job = null;
        try { const w = await fetch(STATE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(st) }); if (!w.ok) throw new Error(`The app answered ${w.status}`); }
        catch (e) { toast(`This take was not saved: ${e.message}`, "error"); SHARED.mounts.forEach((m) => m.bar()); return; }
        pendDel(id).then(pendReload);
        SHARED.ready = { id, label: job.label, score: scores(take.m).total };
        notify(`Your take is ready: ${job.label}`, "success", "Open the Speaking Lab to see your score.");
        SHARED.mounts.forEach((m) => m.refresh(st));
        return;
      }
      S.urls.set(id, URL.createObjectURL(blob));
      S.state.takes = [take, ...takes()];
      trim(S.state);
      S.job = null;
      if (await save()) pendDel(id).then(pendReload); // the parked copy is dropped only once the take is really saved
      // still on the lesson it was recorded for (and nothing else going on): open the result as before
      if (S.view === "practise" && !S.rec && !S.busy && (S.pick === job.key)) { S.cur = id; S.view = "result"; draw(); window.scrollTo({ top: 0, behavior: "instant" }); notify(`Your take is ready: ${job.label}`, "success", "Open the Speaking Lab to see your score."); }
      else { S.ready = { id, label: job.label, score: scores(take.m).total }; notify(`Your take is ready: ${job.label}`, "success", "Open the Speaking Lab to see your score."); if (!S.rec && !S.busy && (S.view === "home" || S.view === "progress" || S.view === "practise" || S.view === "review")) draw(); else refreshJobBar(); }
    }

    /* ----- screens ----- */
    const ring = (s, cls) => `<span class="sl-ring ${tone(s)} ${cls || ""}" style="--p:${s}" title="Delivery score ${s} of 100"><span>${s}</span></span>`;
    function stats() {
      const T = takes(), days = new Set(T.map((t) => dayOf(t.at))), today = dayOf(Date.now());
      let streak = 0; const d = new Date(); if (!days.has(today)) d.setDate(d.getDate() - 1);
      while (days.has(dayOf(d))) { streak++; d.setDate(d.getDate() - 1); }
      const week = T.filter((t) => Date.now() - t.at < 7 * 864e5).map((t) => scores(t.m).total);
      return { streak, today: T.filter((t) => dayOf(t.at) === today).length, avg: week.length ? Math.round(mean(week)) : null, todayDone: days.has(today) };
    }
    function takeRow(t, del) {
      const s = scores(t.m).total;
      return `<div class="sl-take" data-open="${esc(t.id)}">${ring(s, "sm")}<div class="tx"><div class="n">${esc(t.topic)}</div><div class="d">${esc([when(t.at), clock(t.m.dur), `${Math.round(t.m.wpm)} wpm`, `${t.m.fillers} filler${t.m.fillers === 1 ? "" : "s"}`].join(" · "))}</div></div>${del ? `<button type="button" class="sl-x" data-del="${esc(t.id)}" title="Delete this take and its recording">✕</button>` : ""}</div>`;
    }
    /* ----- the journey: two tracks, each a path of days grouped in coloured weeks ----- */
    const HUES = ["#8b5cf6", "#3b82f6", "#06b6d4", "#10b981", "#84cc16", "#f59e0b", "#f97316", "#ec4899"];
    const TR = { comm: { ic: "💬", c1: "#8b5cf6", c2: "#ec4899", sub: "Answers and work conversations" }, talk: { ic: "🎤", c1: "#f59e0b", c2: "#ef4444", sub: "Talks and presenting" } };
    const hueOf = (m, w) => HUES[((m - 1) * 4 + w - 1) % HUES.length];
    const track = () => S.journey.tracks.find((t) => t.id === S.track) || S.journey.tracks[0] || null;
    let BEST = null;
    const bestOf = (key) => { if (!BEST) { BEST = new Map(); takes().forEach((t) => { const s = scores(t.m).total; if (t.src && (BEST.has(t.src) ? BEST.get(t.src) : -1) < s) BEST.set(t.src, s); }); } return BEST.has(key) ? BEST.get(key) : null; };
    const lessonsAt = (tid, m, w, d) => S.items.filter((i) => i.track === tid && i.m === m && i.w === w && (d == null || i.d === d));
    const starsOf = (s) => (s == null ? 0 : s >= 80 ? 3 : s >= 60 ? 2 : 1);
    const starsHtml = (n) => `<span class="sl-stars">${"★".repeat(n)}<i>${"★".repeat(3 - n)}</i></span>`;
    // a lesson day is done once each of its lessons has a take; a review day once every lesson of its week has 70+
    function dayInfo(t, wk, day) {
      if (day.kind === "review") { const L = lessonsAt(t.id, wk.m, wk.w), ok = L.filter((i) => (bestOf(i.key) || 0) >= 70).length; return { st: !L.length ? "soon" : ok === L.length ? "done" : "open", L, ok }; }
      const L = lessonsAt(t.id, wk.m, wk.w, day.d), b = L.map((i) => bestOf(i.key));
      if (!L.length) return { st: "soon", L };
      const done = b.every((x) => x != null), avg = done ? Math.round(mean(b)) : null;
      return { st: done ? "done" : "open", L, avg, stars: starsOf(avg), got: b.filter((x) => x != null).length };
    }
    function trackInfo(t) {
      let total = 0, done = 0, cur = null, rev = null, n = 0;
      t.weeks.forEach((wk) => wk.days.forEach((day) => { total++; n++; const di = dayInfo(t, wk, day); if (di.st === "done") done++; else if (di.st === "open") { if (day.kind !== "review") { if (!cur) cur = { wk, day, n }; } else if (!rev) rev = { wk, day, n }; } }));
      return { total, done, cur: cur || rev };
    }
    function openDay(m, w, d) {
      const t = track(); if (!t) return; const wk = t.weeks.find((x) => x.m === m && x.w === w), day = wk && wk.days.find((x) => x.d === d); if (!day) return;
      const di = dayInfo(t, wk, day); if (di.st === "soon") return;
      if (day.kind === "review") { S.rv = { m, w }; return go("review"); }
      S.pick = (di.L.find((i) => bestOf(i.key) == null) || di.L[0]).key; S.showScript = true; go("practise");
    }
    function nodeHtml(t, wk, day, cur) {
      const di = dayInfo(t, wk, day), isCur = !!cur && cur.wk === wk && cur.day === day, rev = day.kind === "review", part = !rev && di.st === "open" && di.got > 0;
      return `<button type="button" class="sl-node ${di.st}${rev ? " review" : ""}${isCur ? " cur" : ""}${part ? " part" : ""}" ${part ? `style="--pp:${Math.round((di.got / di.L.length) * 100)}"` : ""} data-day="${wk.m}.${wk.w}.${day.d}" ${di.st === "soon" ? 'disabled title="This day is not written yet"' : `title="${esc(day.title)}"`}>
        ${isCur ? `<span class="go">${part ? "CONTINUE" : "START"}</span>` : ""}<span class="dot">${rev ? "🏆" : di.st === "done" ? "✓" : day.d}</span>
        <span class="st">${rev ? (di.st === "soon" ? "" : `${di.ok}/${di.L.length}`) : di.st === "done" ? starsHtml(di.stars) : part ? `${di.got}/${di.L.length} done` : ""}</span>
        <span class="lb">${esc(day.title)}</span></button>`;
    }
    function homeHtml() {
      const st = stats(), T = takes(), t = track();
      const infos = S.journey.tracks.map((x) => ({ t: x, i: trackInfo(x) })), me = infos.find((x) => x.t === t) || { i: { total: 0, done: 0, cur: null } };
      if (S.month == null) S.month = me.i.cur ? me.i.cur.wk.m : 1;
      const months = t ? [...new Set(t.weeks.map((w) => w.m))] : [];
      if (months.length && !months.includes(S.month)) S.month = months[0];
      const cur = me.i.cur, c = TR[t && t.id] || TR.comm;
      return `
        <div class="sl-tracks">${infos.map(({ t: x, i }) => { const k = TR[x.id] || TR.comm, pct = i.total ? Math.round((i.done / i.total) * 100) : 0;
          return `<button type="button" class="sl-track ${x === t ? "on" : ""}" data-track="${esc(x.id)}" style="--c1:${k.c1};--c2:${k.c2}"><span class="ic">${k.ic}</span><span class="tx"><b>${esc(x.label)}</b><span>${esc(k.sub)}</span><span class="bar"><i style="width:${pct}%"></i></span><span class="n">${i.done} of ${i.total} days · ${pct}%</span></span></button>`; }).join("")}</div>
        <div class="sl-stats">
          <div class="sl-stat" style="--c:#f97316"><span class="ic">🔥</span><div><b>${st.streak} day${st.streak === 1 ? "" : "s"}</b><span>${st.streak ? (st.todayDone ? "streak, today included" : "streak — practise today to keep it") : "no streak yet"}</span></div></div>
          <div class="sl-stat" style="--c:#06b6d4"><span class="ic">🎙</span><div><b>${st.today}</b><span>take${st.today === 1 ? "" : "s"} today</span></div></div>
          <div class="sl-stat" style="--c:#eab308"><span class="ic">⭐</span><div><b>${st.avg == null ? "—" : st.avg}</b><span>average score, last 7 days</span></div></div>
        </div>
        ${cur ? `<button type="button" class="sl-next" data-day="${cur.wk.m}.${cur.wk.w}.${cur.day.d}" style="--c1:${c.c1};--c2:${c.c2}"><span class="k">${me.i.done ? "Continue your journey" : "Start your journey"} · day ${cur.n} of ${me.i.total}</span><b>${esc(cur.day.title)}</b><span class="s">Month ${cur.wk.m} · Week ${cur.wk.w}${cur.wk.theme ? ` · ${esc(cur.wk.theme)}` : ""}</span><span class="btn">${cur.day.kind === "review" ? "Review ▶" : "Start ▶"}</span></button>`
          : t && me.i.total && me.i.done === me.i.total ? `<div class="sl-next done" style="--c1:${c.c1};--c2:${c.c2}"><span class="k">Journey complete</span><b>🎉 Every day of ${esc(t.label)} is done</b></div>` : ""}
        ${months.length > 1 ? `<div class="sl-months">${months.map((m) => { const W = t.weeks.filter((w) => w.m === m); let n = 0, d = 0; W.forEach((wk) => wk.days.forEach((day) => { n++; if (dayInfo(t, wk, day).st === "done") d++; }));
          return `<button type="button" class="${m === S.month ? "on" : ""}" data-month="${m}" style="--c1:${c.c1};--c2:${c.c2}">Month ${m}<span>${d}/${n}</span></button>`; }).join("")}</div>` : ""}
        ${t ? t.weeks.filter((w) => w.m === S.month).map((wk) => { const D = wk.days.map((day) => dayInfo(t, wk, day)), d = D.filter((x) => x.st === "done").length, soon = D.every((x) => x.st === "soon");
          return `<section class="sl-week ${soon ? "soon" : ""}" style="--h:${hueOf(wk.m, wk.w)}"><div class="wh"><span class="wn">WEEK ${wk.w}</span><b>${esc(wk.theme || "")}</b><span class="sl-sp"></span><span class="wc">${soon ? "coming soon" : `${d}/${wk.days.length}`}</span><span class="wb"><i style="width:${(d / wk.days.length) * 100}%"></i></span></div>
            <div class="sl-path">${wk.days.map((day) => nodeHtml(t, wk, day, cur)).join("")}</div></section>`; }).join("") : ""}
        <div class="sl-lessons"><button type="button" class="sl-lesson" data-lesson=""><span class="sl-ring new"><span>🎧</span></span><span class="tx"><span class="n">Free practice</span><span class="d">Say anything, no script</span></span></button>
          <button type="button" class="sl-lesson" data-go="rp" style="border-color:color-mix(in srgb,#8b5cf6 45%,var(--border))"><span class="sl-ring new"><span>🎭</span></span><span class="tx"><span class="n">Mock interview</span><span class="d">Claude asks, you answer aloud, it replies</span></span></button>
          <button type="button" class="sl-lesson" data-go="sound" style="border-color:color-mix(in srgb,#06b6d4 45%,var(--border))"><span class="sl-ring new"><span>🔤</span></span><span class="tx"><span class="n">Sound drills</span><span class="d">TH, V and W, S and SH… one sound at a time</span></span></button></div>
        ${T.length ? `<div class="sl-card"><div class="sl-h">Recent takes<span class="sl-sp"></span><a href="#" data-go="progress" class="c" style="color:var(--accent);text-decoration:none">See all ${T.length} →</a></div>${T.slice(0, 4).map((x) => takeRow(x)).join("")}</div>` : `<div class="sl-hint" style="text-align:center">Tap the day marked START, read the technique, tap the microphone and speak. Your score and what to fix come back in about the time you spoke.</div>`}`;
    }
    function reviewHtml() {
      const t = track(), wk = t && S.rv && t.weeks.find((x) => x.m === S.rv.m && x.w === S.rv.w); if (!wk) return "";
      const L = lessonsAt(t.id, wk.m, wk.w), ok = L.filter((i) => (bestOf(i.key) || 0) >= 70).length;
      return `<div class="sl-card sl-rev" style="--h:${hueOf(wk.m, wk.w)}"><div class="sl-band"><span class="k">${esc(t.label)} · Month ${wk.m} · Week ${wk.w} review</span><b>${ok === L.length ? "🏆 Week won" : `🏆 ${ok} of ${L.length} at 70 or more`}</b></div>
        <div class="sl-hint">Review day: nothing new. Record each of this week's lessons again. Score 70 or more on all of them to win the week. Start with the lowest.</div>
        <div class="sl-lessons">${L.slice().sort((a, b) => (bestOf(a.key) == null ? -1 : bestOf(a.key)) - (bestOf(b.key) == null ? -1 : bestOf(b.key))).map((i) => { const b = bestOf(i.key);
          return `<button type="button" class="sl-lesson" data-lesson="${esc(i.key)}">${b == null ? `<span class="sl-ring new"><span>›</span></span>` : ring(b)}<span class="tx"><span class="n">${esc(i.dayTitle || i.title)}</span><span class="d">Day ${i.d}${b == null ? " · not recorded yet" : b >= 70 ? " · passed" : " · needs 70"}</span></span></button>`; }).join("")}</div></div>`;
    }
    // one paragraph of a sample: delivery cues ("[Pause 2 seconds]", "[Hook]") become small tags, or are left out
    const paraHtml = (x, it) => {
      const cues = [];
      let t = String(x).replace(/[*_`]/g, "").replace(/[“”"]/g, "").replace(/\s*\[([^\]]{1,80})\]\s*/g, (m, c) => (S.cues === false ? " " : ` \u0001${cues.push(c) - 1}\u0001 `)).replace(/\s+/g, " ").trim();
      // one sentence a line: easier to read aloud and to learn by heart
      return t.split(/(?<=[.?!…])\s+(?=[A-Z'\u0001])/).filter(Boolean).map((sn) => {
        let h = esc(sn);
        // today's phrases, where the sample uses them
        ((it && it.vocab) || []).forEach((v) => { const k = esc(String(v).replace(/[“”"]/g, "").replace(/(\.\.\.|…)/g, " ").trim().split(/\s{2,}| {1}(?=$)/)[0].trim()); if (k.length < 4) return; const at = h.toLowerCase().indexOf(k.toLowerCase()); if (at >= 0 && !/<mark/.test(h.slice(0, at + k.length))) h = `${h.slice(0, at)}<mark class="ph">${h.slice(at, at + k.length)}</mark>${h.slice(at + k.length)}`; });
        return `<span class="sn">${h.replace(/\u0001(\d+)\u0001/g, (m, n) => `<i class="cue">${esc(cues[Number(n)])}</i>`)}</span>`;
      }).join("");
    };
    function practiseHtml() {
      const it = item(), rec = !!S.rec, lock = rec || !!S.busy;
      const parts = it ? lessonsAt(it.track, it.m, it.w, it.d) : [], tl = it && S.journey.tracks.find((x) => x.id === it.track);
      return `<div class="sl-card sl-stage"${it ? ` style="--h:${hueOf(it.m, it.w)}"` : ""}>
          ${it ? `<div class="sl-band"><span class="k">${esc(`${tl ? tl.label : "Practice"} · Month ${it.m} · Week ${it.w}`)}</span><b>Day ${it.d}${it.dayTitle ? `: ${esc(it.dayTitle)}` : ""}</b></div>
            ${parts.length > 1 ? `<div class="sl-pills">${parts.map((p, i) => `<button type="button" class="sl-pill ${p.key === it.key ? "on" : ""}" data-lesson="${esc(p.key)}" title="${esc(p.title)}" ${lock ? "disabled" : ""}>${bestOf(p.key) == null ? "" : "✓ "}${i + 1}</button>`).join("")}</div>` : ""}` : ""}
          ${it && parts.length === 1 && it.dayTitle ? "" : `<h3>${esc(it ? it.title : "Free practice")}</h3>`}
          <div class="meta">${esc(it ? [it.aud, it.target ? `aim for about ${secs(it.target)}` : ""].filter(Boolean).join(" · ") : "Say anything: an answer, a talk, a story")}</div>
          ${it && it.focus ? `<div class="sl-step" style="--c:#8b5cf6"><span class="n">1</span><div><div class="k">Today's technique</div>${esc(it.focus)}</div></div>` : ""}
          ${it && it.vocab.length ? `<div class="sl-step" style="--c:#06b6d4"><span class="n">2</span><div><div class="k">Phrases to use · tap one to hear it</div><div class="sl-chips">${it.vocab.map((v) => `<button type="button" class="sl-chip" data-say="${esc(v)}">${esc(v)}</button>`).join("")}</div></div></div>` : ""}
          ${it ? `<div class="sl-script ${S.showScript ? "" : "hidden"}">${S.showScript ? (it.paras && it.paras.length ? it.paras : [it.script]).map((x) => `<p>${paraHtml(x, it)}</p>`).join("") : "The sample is hidden. Say it from memory."}</div>
            <div class="sl-pills"><span class="sl-listen"><button type="button" class="sl-pill ${S.speaking ? "on" : ""}" data-a="listen" ${lock ? "disabled" : ""}>${S.speaking === "loading" ? "⏳ Preparing voice…" : S.speaking ? "■ Stop" : "🔊 Listen"}</button>${ttsOk === false ? "" : `<select class="sl-voice" data-a="voice" title="Voice (Kokoro, on this PC)" ${lock ? "disabled" : ""}>${VOICES.map(([id, n]) => `<option value="${id}" ${id === voiceOf() ? "selected" : ""}>🗣 ${n}</option>`).join("")}</select>`}</span><button type="button" class="sl-pill" data-a="show" ${lock ? "disabled" : ""}>${S.showScript ? "🙈 Hide the sample" : "👁 Show the sample"}</button>${S.showScript && (it.paras || []).some((x) => /\[[^\]]+\]/.test(x)) ? `<button type="button" class="sl-pill ${S.cues === false ? "" : "on"}" data-a="cues" ${lock ? "disabled" : ""} title="Delivery cues such as Pause and Slow down">🎬 Cues ${S.cues === false ? "off" : "on"}</button>` : ""}</div>`
            : `<input type="text" data-f="topic" maxlength="140" placeholder="What is it about? (optional)" value="${esc(S.topic)}" ${lock ? "disabled" : ""}>`}
          <div class="sl-micbar">${S.busy ? `<div class="sl-busy"><span class="sl-spin"></span>${esc(S.busy)}</div>` : S.job ? `<div class="sl-hint" style="text-align:center">Your last take is being analysed in the background (see the bar above). Open another part or day meanwhile; record again when it is ready.</div>` : `
            <button type="button" class="sl-mic ${rec ? "on" : ""}" data-a="rec" title="${rec ? "Stop and get your score" : "Start speaking"}" aria-label="${rec ? "Stop and get your score" : "Start speaking"}">${rec ? STOP : MIC}</button>
            <div class="sl-time"><b>${rec ? clock((performance.now() - S.rec.t0) / 1000) : "0:00"}</b><small>${rec ? "Speaking… tap to stop and get your score" : "Tap the microphone and speak"}</small></div>
            ${rec ? `<canvas class="sl-wave" aria-hidden="true"></canvas>` : ""}`}</div>
          ${S.err ? `<div class="sl-err">${esc(S.err)}</div>` : ""}
          ${(() => { const mine = it ? takes().filter((t) => t.src === it.key).slice(0, 3) : []; return mine.length && !rec ? `<div class="sl-step" style="--c:#22c55e"><span class="n">✓</span><div style="flex:1;min-width:0"><div class="k">Your earlier takes of this lesson · tap one to open it</div>${mine.map((t) => takeRow(t)).join("")}</div></div>` : ""; })()}
          ${it && it.drill && !rec && !S.busy ? `<div class="sl-step" style="--c:#f59e0b"><span class="n">★</span><div><div class="k">Drill, after your take</div>${esc(it.drill)}</div></div>` : ""}
          ${rec || S.busy ? "" : `<details class="sl-more"><summary>More options</summary><div class="sl-pills">
            <button type="button" class="sl-pill" data-a="file" title="Analyse a recording you already have (webm, m4a, mp3, wav, ogg)">📁 Analyse a file…</button><input type="file" accept="audio/*,.webm,.m4a,.mp3,.wav,.ogg" data-f="file" hidden>
            </div>
            <div class="sl-opt"><span class="k">How carefully to listen</span><div class="sl-pills">${[["base.en", "⚡ Fast", "The quickest: about as long as the take"], ["small.en", "🎯 Better", "Hears accents and names better, about 3 times slower. The first use downloads the model (about 460 MB)"], ["medium", "🏆 Best", "The most accurate, and the slowest: several times the length of the take"]].map(([k, l, tip]) => `<button type="button" class="sl-pill ${S.model === k ? "on" : ""}" data-model="${k}" title="${esc(tip)}">${l}</button>`).join("")}</div></div>
            <div class="sl-opt"><span class="k">My words</span><input type="text" data-f="vocab" maxlength="400" placeholder="Names, places and terms you say: Lyon, Kubernetes, PostgreSQL…" value="${esc((S.state && S.state.vocab) || "")}" title="The recogniser is told these spellings, so your name or home town is not heard as something else"></div>
            <div class="sl-hint" style="text-align:center;margin-top:8px">Everything runs on this PC: the recording never leaves it.</div></details>`}
        </div>`;
    }
    function paceChart(m) {
      const p = m.pace || []; if (p.length < 2) return `<div class="sl-hint">Pace through the take shows for takes of 30 seconds or more.</div>`;
      const W = 600, H = 90, max = Math.max(200, ...p), x = (i) => 8 + (i * (W - 16)) / (p.length - 1), y = (v) => H - 14 - (v / max) * (H - 24);
      return `<svg class="sl-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Words per minute through the take, in 15 second steps">
        <rect x="0" y="${y(170)}" width="${W}" height="${y(130) - y(170)}" fill="var(--g)" opacity=".09"/>
        <polyline points="${p.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/>
        ${p.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" fill="var(--accent)"><title>${clock(i * 15)}–${clock(i * 15 + 15)}: ${v} words a minute</title></circle>`).join("")}</svg>
        <div class="sl-hint">Each dot is 15 seconds. The shaded band is 130–170 words a minute.</div>`;
    }
    /* ----- Coach: Claude reads the TEXT of a take (never the audio) and comments on grammar, wording, structure ----- */
    async function coach() {
      const t = takes().find((x) => x.id === S.cur); if (!t || S.coaching) return;
      const it = S.items.find((i) => i.key === t.src);
      S.coaching = t.id; draw();
      try {
        const r = await fetch("/api/speaking/coach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: t.text, title: t.topic, focus: it ? it.focus : "", script: it ? it.script : "" }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.coach) throw new Error(j.error || `The app answered ${r.status}`);
        const coach = { ...j.coach, at: Date.now() };
        t.coach = coach;
        if (await saveWith((st) => { const x = st.takes.find((y) => y.id === t.id); if (x) x.coach = coach; })) {
          if (!root.isConnected || S.view !== "result" || S.cur !== t.id || document.hidden) notify(`Coach feedback ready: ${t.topic}`, "success", "Open the take to read it.");
        }
      } catch (e) { toast(/Failed to fetch/i.test(e.message) ? "The app's server didn't answer. Try again in a moment." : e.message, "error"); }
      S.coaching = null;
      if (!S.rec && !S.busy) draw();   // never redraw under a recording that started meanwhile
    }
    function coachHtml(t) {
      const c = t.coach;
      if (!c && String(t.text || "").trim().split(/\s+/).length < 8) return "";   // too little speech to comment on
      if (!c) return `<div class="sl-card sl-coach"><div class="sl-h">✨ Coach<span class="c">grammar, wording and structure of what you said</span></div>
        ${S.coaching === t.id ? `<div class="sl-busy"><span class="sl-spin"></span>Claude is reading what you said… usually under a minute.</div>`
          : `<button type="button" class="sl-pill primary" data-a="coach" ${S.coaching ? "disabled" : ""}>✨ Get feedback on what I said</button>
             <div class="sl-hint" style="margin-top:8px">The score above is about your voice. This looks at your words. It sends the text of this take (not the recording) to Claude through Claude Code on this PC.</div>`}</div>`;
      return `<div class="sl-card sl-coach"><div class="sl-h">✨ Coach<span class="c">grammar, wording and structure · written by Claude from the transcript</span></div>
        ${c.summary ? `<p class="sum">${esc(c.summary)}</p>` : ""}
        ${c.scores ? `<div class="sl-res" style="margin-bottom:12px"><span class="sl-ring mid ${tone(avgOf(c.scores))}" style="--p:${avgOf(c.scores)}"><span>${avgOf(c.scores)}</span></span><div class="sl-skills">${barsHtml(c.scores, { grammar: "Grammar", vocabulary: "Vocabulary", clarity: "Clarity", structure: "Structure" })}<div class="sl-hint">A content score, from Claude's reading of what you said. The ring at the top is your voice.</div></div></div>` : ""}
        ${levelHtml(c.level)}
        ${c.fixes && c.fixes.length ? `<div class="sl-fixes">${c.fixes.map((f) => `<div class="sl-fix"><span class="was">${esc(f.said)}</span><span class="arr">→</span><span class="now">${esc(f.better)}</span>${window.speechSynthesis ? `<button type="button" class="sl-x" data-say="${esc(f.better)}" title="Hear it">🔊</button>` : ""}${f.why ? `<span class="why">${esc(f.why)}</span>` : ""}</div>`).join("")}</div>` : `<div class="sl-tip good"><i></i><div>No grammar or wording slips worth fixing in this take.</div></div>`}
        ${c.structure ? `<div class="sl-step" style="--c:#8b5cf6;max-width:none;margin-top:10px"><span class="n">◆</span><div><div class="k">Structure</div>${esc(c.structure)}</div></div>` : ""}
        ${c.clearer ? `<div class="sl-step" style="--c:#22c55e;max-width:none;margin-top:8px"><span class="n">✓</span><div><div class="k">A clearer way to say the same thing${window.speechSynthesis ? ` <button type="button" class="sl-x" data-say="${esc(c.clearer)}" title="Hear it">🔊</button>` : ""}</div>${esc(c.clearer)}</div></div>` : ""}
        ${c.next ? `<div class="sl-step" style="--c:#f59e0b;max-width:none;margin-top:8px"><span class="n">★</span><div><div class="k">In your next take</div>${esc(c.next)}</div></div>` : ""}
        <div class="sl-hint" style="margin-top:8px">Misheard words in the transcript can mislead this: check a correction against what you really said.</div></div>`;
    }
    function resultHtml(t) {
      const words = (t.words || []).map((w) => ({ w: w[0], s: w[1], e: w[2], p: w[3] }));
      const it = S.items.find((i) => i.key === t.src);
      // the newest takes are worked out again from their words; the voice numbers are kept from when the take was
      // made (they need the audio)
      const a = words.length ? analyse(words, null, it ? it.script : "", t.m.dur) : null;
      const m = a ? { ...t.m, ...a.m, voice: t.m.voice, pitchHz: t.m.pitchHz, pitchSd: t.m.pitchSd, pitchRange: t.m.pitchRange, levelDb: t.m.levelDb, levelSd: t.m.levelSd, peakDb: t.m.peakDb, ends: t.m.ends, script: a.m.script || t.m.script, match: a.m.script ? a.m.match : t.m.match } : t.m;
      const sc = scores(m), v = verdicts(m), e = m.ends;
      // against your earlier takes of the same lesson (or the same free-practice topic)
      const earlier = takes().filter((x) => x.id !== t.id && x.at < t.at && x.src === t.src && (t.src || x.topic === t.topic)).map((x) => scores(x.m).total);
      const delta = earlier.length ? `<div class="sl-delta">${sc.total > Math.max(...earlier) ? `<span class="best">🏅 New best</span>` : ""}<span class="${sc.total >= earlier[0] ? "up" : "down"}">${sc.total >= earlier[0] ? "▲" : "▼"} ${Math.abs(sc.total - earlier[0])} since your last take</span><span>best before: ${Math.max(...earlier)}</span></div>` : "";
      const order = { bad: 0, warn: 1, good: 2 }, tips = v.slice().sort((x, y) => order[x.tone] - order[y.tone]);
      const fix = tips.filter((x) => x.tone !== "good").slice(0, 3), well = tips.filter((x) => x.tone === "good").slice(0, fix.length ? 1 : 2);
      const pauseAfter = new Map((a ? a.pauses : []).map((p) => [p.i, p.len]));
      let sn = 0;
      const brk = (i) => { if (!/[.?!]["”']?$/.test(a.W[i].w)) return ""; sn++; return (pauseAfter.get(i) || 0) >= 0.8 || sn % 3 === 0 ? '<span class="br"></span>' : ""; };
      let sm = 0;
      const sbrk = (w) => { if (!/[.?!]["”']?$/.test(w)) return ""; sm++; return sm % 2 === 0 ? '<span class="br"></span>' : ""; };
      const said = a ? a.W.map((w, i) => `<span data-t="${w.s}" class="${a.flags[i] || (m.script ? "" : "ok")}"${a.flags[i] === "u" ? ` title="The recogniser was unsure of this word (${Math.round(w.p * 100)}%): check how you said it"` : a.flags[i] === "f" ? ' title="Filler"' : a.flags[i] === "r" ? ' title="Repeated"' : ""}>${esc(w.w)}</span>${pauseAfter.has(i) ? `<em class="${pauseAfter.get(i) >= 2 ? "long" : ""}" title="A pause">${pauseAfter.get(i).toFixed(1)} s</em>` : " "}${brk(i)}`).join("") : esc(t.text);
      const audio = S.urls.get(t.id) || `/api/speaking/audio/${encodeURIComponent(t.id)}`;
      const idx = it ? S.items.indexOf(it) : -1, next = idx >= 0 ? S.items[idx + 1] : null;
      return `
        <div class="sl-card">
          <div class="sl-h">${esc(t.topic)} ${starsHtml(starsOf(sc.total))}<span class="c">${esc([t.where, when(t.at), clock(m.dur)].filter(Boolean).join(" · "))}</span></div>
          <div class="sl-res">
            <span class="sl-ring big ${tone(sc.total)}" style="--p:${sc.total}"><span>${sc.total}<small>${word(sc.total)}</small></span></span>
            <div class="sl-skills">${sc.parts.map((p) => `<div class="sl-skill ${tone(p.v)}"><span>${esc(p.label)}</span><span class="bar"><i style="width:${p.v}%"></i></span><b>${p.v}</b></div>`).join("")}
              ${delta}<div class="sl-hint">A delivery score, made from the measurements below. It is not a pronunciation grade.</div></div>
          </div>
        </div>
        <div class="sl-card"><div class="sl-h">${fix.length ? "Work on this next" : "What went well"}</div><div class="sl-tips">
          ${[...fix, ...well].map((x) => `<div class="sl-tip ${x.tone}"><i></i><div><b>${esc(x.label)}:</b> ${esc(x.note)}</div></div>`).join("")}</div></div>
        ${coachHtml(t)}
        ${m.script && m.script.map ? `<div class="sl-card"><div class="sl-h">The sample, word by word<span class="c">${m.script.said} of ${m.script.total} said · tap a green word to hear yourself</span></div>
          <div class="sl-words">${m.script.map.map(([w, ok, at]) => `<span class="${ok ? "ok" : "miss"}"${ok && at != null ? ` data-t="${at}"` : ""}>${esc(w)}</span>${sbrk(w)}`).join(" ")}</div>
          <div class="sl-key"><span><i style="background:var(--g)"></i>said</span><span><i style="background:var(--r)"></i>missed, or said in other words</span></div></div>` : ""}
        <div class="sl-card"><div class="sl-h">What you said<span class="c">${m.words} words${a ? " · tap a word to hear it" : ""}</span></div>
          <audio controls preload="metadata" src="${esc(audio)}"></audio>
          <div class="sl-words">${said}</div>
          ${a ? `<div class="sl-key">${m.script ? "" : `<span><i style="background:var(--g)"></i>clear</span>`}<span><i style="background:var(--a)"></i>filler, repeated or unclear word</span><span><em style="font-style:normal;border:1px solid var(--border);border-radius:999px;padding:0 5px">0.8 s</em> a pause</span></div>` : `<div class="sl-hint" style="margin-top:8px">Word-by-word marks are kept for the newest ${KEEP_WORDS} takes.</div>`}</div>
        ${it && lessonsAt(it.track, it.m, it.w, it.d).every((x) => bestOf(x.key) != null) ? `<div class="sl-won">🎉 Day ${it.d} done${it.dayTitle ? `: ${esc(it.dayTitle)}` : ""}</div>` : ""}
        <div class="sl-acts"><button type="button" class="sl-pill primary" data-a="again">↻ Try again</button>${next ? `<button type="button" class="sl-pill" data-lesson="${esc(next.key)}">Next: ${esc(next.title.length > 34 ? `${next.title.slice(0, 33)}…` : next.title)} →</button>` : ""}<button type="button" class="sl-pill" data-go="home">Journey</button></div>
        <details class="sl-card"><summary>All the numbers</summary>
          ${paceChart(m)}
          <div class="sl-facts" style="margin-top:12px">
            <b>${Math.round(m.wpm)} wpm</b><span>overall; ${Math.round(m.speakRate || m.wpm)} while talking (pauses left out)</span>
            <b>${m.fillers}</b><span>filler words${m.fillers ? `: ${esc(m.fillerList.map(([k, n]) => `${k} ×${n}`).join(", "))}` : ""} (the recogniser misses some: this is the least there were)</span>
            <b>${m.pauses}</b><span>pauses${m.longest ? `, longest ${m.longest.toFixed(1)} s` : ""}${m.longPauses ? `, ${m.longPauses} of 2 s or more` : ""}</span>
            <b>${m.sentences}</b><span>sentences, ${m.sentAvg ? m.sentAvg.toFixed(0) : 0} words on average, longest ${m.sentMax}${m.sentMax > 35 ? " (long: split it)" : ""}</span>
            <b>${m.repeats || 0}</b><span>repeated words</span>
            <b>${(m.unclear || []).length}</b><span>${(m.unclear || []).length ? `unclear words: ${esc(m.unclear.slice(0, 10).join(", "))}${m.unclear.length > 10 ? "…" : ""}` : "unclear words"}</span>
            ${m.voice ? `<b>${m.pitchRange.toFixed(1)} st</b><span>how far your pitch moves, around ${m.pitchHz} Hz</span><b>±${m.levelSd.toFixed(1)} dB</b><span>how much your volume varies</span>` : `<b>—</b><span>intonation and volume couldn't be read from this recording</span>`}
            ${e && e.counted ? `<b>${e.marked}/${e.counted}</b><span>sentence ends followed by a pause (estimate)</span>${e.pitched ? `<b>${e.falls}/${e.pitched}</b><span>sentence ends where your voice falls (estimate)</span>` : ""}` : ""}
          </div>
          <div class="sl-hint" style="margin-top:10px">“Unclear” and the sentence-end lines are estimates: they point at where to listen.</div></details>`;
    }
    function progressHtml() {
      const T = takes();
      if (!T.length) return `<div class="sl-card"><div class="sl-empty">Nothing recorded yet. Your takes are listed here with their scores, so you can see them change from day to day.</div></div>`;
      const pts = T.slice(0, 30).reverse().map((t) => scores(t.m).total), W = 600, H = 110;
      const x = (i) => 10 + (pts.length > 1 ? (i * (W - 20)) / (pts.length - 1) : (W - 20) / 2), y = (v) => H - 12 - (v / 100) * (H - 24);
      return `<div class="sl-card"><div class="sl-h">Your score, take by take<span class="c">oldest to newest, last ${pts.length}</span></div>
          <svg class="sl-chart" style="height:110px" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Delivery score of your last takes">
            <rect x="0" y="${y(100)}" width="${W}" height="${y(80) - y(100)}" fill="var(--g)" opacity=".08"/>
            ${pts.length > 1 ? `<polyline points="${pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/>` : ""}
            ${pts.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.5" fill="var(--accent)"><title>${v}</title></circle>`).join("")}</svg>
          <div class="sl-hint">The shaded band is 80 and above.</div></div>
        <div class="sl-card"><div class="sl-h">All takes<span class="c">${T.length}</span></div>${T.map((t) => takeRow(t, true)).join("")}</div>`;
    }
    /* ----- shared by the mock interview and the sound drills: a recording that is only needed for its text ----- */
    const micHtml = (idle) => { const rec = !!S.rec; return S.busy ? `<div class="sl-busy"><span class="sl-spin"></span>${esc(S.busy)}</div>` : `
      <button type="button" class="sl-mic ${rec ? "on" : ""}" data-a="rec" title="${rec ? "Stop" : "Start speaking"}" aria-label="${rec ? "Stop" : "Start speaking"}">${rec ? STOP : MIC}</button>
      <div class="sl-time"><b>${rec ? clock((performance.now() - S.rec.t0) / 1000) : "0:00"}</b><small>${rec ? "Speaking… tap to stop" : esc(idle)}</small></div>
      ${rec ? `<canvas class="sl-wave" aria-hidden="true"></canvas>` : ""}`; };
    async function hear(blob, useVocab) {
      const id = `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
      const r = await fetch(`/api/speaking/analyse?id=${id}&model=${encodeURIComponent(S.model)}&words=${encodeURIComponent(useVocab ? (S.state.vocab || "") : "")}`, { method: "POST", headers: { "Content-Type": blob.type || "audio/webm" }, body: blob });
      const j = await r.json().catch(() => ({}));
      // only the text was needed: the recording this call just saved is removed again (by its own id)
      fetch("/api/speaking/delete-audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
      if (!r.ok) throw new Error(j.error || `The app answered ${r.status}`);
      return j;
    }
    const netErr = (e) => (/Failed to fetch/i.test(e.message) ? "The app's server didn't answer. It may be restarting; try again in a moment." : e.message);
    const barsHtml = (sc, labels) => Object.keys(labels).filter((k) => sc[k] != null).map((k) => `<div class="sl-skill ${tone(sc[k])}"><span>${labels[k]}</span><span class="bar"><i style="width:${sc[k]}%"></i></span><b>${sc[k]}</b></div>`).join("");
    const avgOf = (sc) => { const v = Object.values(sc || {}).filter((x) => typeof x === "number"); return v.length ? Math.round(mean(v)) : null; };
    const levelHtml = (lv) => (lv && lv.cefr ? `<div class="sl-lvl"><b>${esc(lv.cefr)}</b><span>Level estimate, from the grammar and vocabulary of this text only${lv.note ? `: ${esc(lv.note)}` : ""}</span></div>` : "");

    /* ----- Mock interview: Claude asks aloud, you answer aloud, it reacts and asks again; feedback at the end ----- */
    const RP_SCENES = [
      ["📞", "HR screening call", "A recruiter's first phone screen for a security engineer role: background, motivation, practical details."],
      ["⭐", "Behavioural interview", "A hiring manager asking 'tell me about a time…' questions about teamwork, conflict, mistakes and ownership."],
      ["🛡️", "Security technical interview", "A senior security engineer asking how you would approach real application and cloud security problems, in conversation, no coding."],
      ["🎯", "Why this role, why you", "A hiring manager who wants to know why you want this job and why they should hire you."],
      ["💰", "Offer and salary talk", "A recruiter calling to discuss an offer, your salary expectations and start date."],
      ["☕", "Small talk with a new colleague", "A friendly new teammate chatting with you in the kitchen on your first day."],
    ];
    async function rpNext(finish) {
      const rp = S.rp; if (!rp) return;
      rp.finishing = !!finish;
      S.err = ""; S.busy = finish ? "Claude is writing your feedback… usually under a minute. You can go back: it carries on and you will be told." : rp.turns.length ? "The interviewer is thinking…" : "The interviewer is joining…"; draw();
      try {
        const r = await fetch("/api/speaking/roleplay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario: rp.scenario, turns: rp.turns.map((t) => ({ q: t.q, a: t.a })), left: rp.max - rp.turns.length, finish: !!finish }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `The app answered ${r.status}`);
        if (S.rp !== rp && !finish) return;   // the interview was closed meanwhile (a finishing one carries on: it is saved and you are told)
        if (finish) {
          rp.feedback = j.feedback; rp.state = "done"; rp.q = "";
          const entry = { at: Date.now(), scenario: rp.title, turns: rp.turns, feedback: rp.feedback };
          await saveWith((st) => { st.interviews = [entry, ...(Array.isArray(st.interviews) ? st.interviews : [])].slice(0, 20); });
          if (S.rp !== rp || !root.isConnected || document.hidden) notify(`Interview feedback ready: ${rp.title}`, "success", "Open the Speaking Lab to read it.");
        } else { rp.react = j.react || ""; rp.q = j.question; rp.state = "ask"; }
      } catch (e) { if (S.rp === rp) { S.err = netErr(e); rp.retry = finish ? "finish" : "next"; } else if (finish) notify(`Interview feedback failed: ${netErr(e)}`, "error"); }
      if (S.rp !== rp) return;   // left meanwhile: nothing on screen to update, S.busy was already released
      S.busy = "";
      if (S.view === "rp" && !S.rec) { draw(); if (S.rp === rp && rp.state === "ask" && rp.q && !S.err) say(`${rp.react} ${rp.q}`); }
    }
    async function rpAnswer(blob, sec) {
      const rp = S.rp; if (!rp || !rp.q) return draw();
      S.err = ""; S.busy = "Listening to your answer…"; draw();
      let j;
      try { j = await hear(blob, true); } catch (e) { S.busy = ""; S.err = netErr(e); return draw(); }
      if (S.rp !== rp) { S.busy = ""; return; }
      if (!j.words || !j.words.length) { S.busy = ""; S.err = "No speech was heard in that answer. Check the microphone and answer again."; return draw(); }
      const a = analyse(j.words, null, "", sec || j.duration);
      rp.turns.push({ q: rp.q, react: rp.react || "", a: j.text || "", score: scores(a.m).total, wpm: Math.round(a.m.wpm), fillers: a.m.fillers });
      rp.q = ""; rp.react = "";
      await rpNext(rp.turns.length >= rp.max);
    }
    function rpHtml() {
      const rp = S.rp, past = Array.isArray(S.state.interviews) ? S.state.interviews : [];
      if (!rp) return `<div class="sl-card sl-rp"><div class="sl-band" style="--h:#8b5cf6"><span class="k">Mock interview</span><b>🎭 Claude asks, you answer aloud</b></div>
          <div class="sl-hint">Pick who you are talking to. The interviewer speaks each question, you answer with the microphone, and it reacts to what you said. At the end you get feedback on your answers. Your words (not your voice) go to Claude through Claude Code on this PC.</div>
          <div class="sl-lessons">${RP_SCENES.map(([ic, t, d], i) => `<button type="button" class="sl-lesson" data-rp="${i}"><span class="sl-ring new"><span>${ic}</span></span><span class="tx"><span class="n">${esc(t)}</span><span class="d">${esc(d)}</span></span></button>`).join("")}</div>
          <div class="sl-opt"><span class="k">Or describe your own</span><input type="text" data-f="rpown" maxlength="300" placeholder="e.g. A manager interviewing me for a team lead role" value="${esc(S.rpOwn || "")}"><button type="button" class="sl-pill primary" data-rp="own">Start this one</button></div>
          <div class="sl-opt"><span class="k">How many questions</span><div class="sl-pills">${[3, 5, 8].map((n) => `<button type="button" class="sl-pill ${(S.rpMax || 5) === n ? "on" : ""}" data-rpmax="${n}">${n}</button>`).join("")}</div></div>
          ${S.err ? `<div class="sl-err" style="margin:10px auto 0">${esc(S.err)}</div>` : ""}</div>
        ${past.length ? `<div class="sl-card"><div class="sl-h">Earlier interviews<span class="c">${past.length}</span></div>${past.map((p, i) => { const s = avgOf(p.feedback && p.feedback.scores); return `<div class="sl-take" data-rpopen="${i}">${s == null ? `<span class="sl-ring sm new"><span>›</span></span>` : ring(s, "sm")}<div class="tx"><div class="n">${esc(p.scenario)}</div><div class="d">${esc(`${when(p.at)} · ${p.turns.length} answer${p.turns.length === 1 ? "" : "s"}${p.feedback && p.feedback.level ? ` · ${p.feedback.level.cefr}` : ""}`)}</div></div></div>`; }).join("")}</div>` : ""}`;
      const fb = rp.feedback, tot = fb ? avgOf(fb.scores) : null, lock = !!S.rec || !!S.busy;
      return `<div class="sl-card sl-rp"><div class="sl-band" style="--h:#8b5cf6"><span class="k">Mock interview${rp.state === "done" ? " · finished" : ` · question ${Math.min(rp.turns.length + 1, rp.max)} of ${rp.max}`}</span><b>${esc(rp.title)}</b></div>
          <div class="sl-chat">${rp.turns.map((t) => `<div class="q"><span>🎭</span><div>${t.react ? `${esc(t.react)} ` : ""}${esc(t.q)}</div></div><div class="a"><div>${esc(t.a)}<small>delivery ${t.score} · ${t.wpm} wpm · ${t.fillers} filler${t.fillers === 1 ? "" : "s"}</small></div><span>🙂</span></div>`).join("")}
            ${rp.state === "ask" && rp.q ? `<div class="q now"><span>🎭</span><div>${rp.react ? `${esc(rp.react)} ` : ""}<b>${esc(rp.q)}</b>${window.speechSynthesis ? ` <button type="button" class="sl-x" data-say="${esc(`${rp.react} ${rp.q}`)}" title="Hear it again">🔊</button>` : ""}</div></div>` : ""}</div>
          ${rp.state === "done" ? "" : `<div class="sl-stage" style="padding:8px 0 0">${rp.q || S.busy ? micHtml("Tap the microphone and answer") : ""}
            ${S.err ? `<div class="sl-err">${esc(S.err)}</div>${rp.retry ? `<button type="button" class="sl-pill primary" data-a="rpretry">Try again</button>` : ""}` : ""}
            ${rp.turns.length && !lock ? `<button type="button" class="sl-pill" data-a="rpend">Finish now and get feedback</button>` : ""}</div>`}
        </div>
        ${fb ? `<div class="sl-card sl-coach"><div class="sl-h">✨ Feedback on your answers<span class="c">written by Claude from the transcript</span></div>
          ${fb.summary ? `<p class="sum">${esc(fb.summary)}</p>` : ""}
          ${fb.scores ? `<div class="sl-res" style="margin-bottom:12px"><span class="sl-ring mid ${tone(tot)}" style="--p:${tot}"><span>${tot}</span></span><div class="sl-skills">${barsHtml(fb.scores, { answers: "Answers", structure: "Structure", grammar: "Grammar", vocabulary: "Vocabulary" })}<div class="sl-hint">A content score from Claude's reading of what you said. Your voice is scored on each answer above.</div></div></div>` : ""}
          ${levelHtml(fb.level)}
          ${fb.strengths.length ? `<div class="sl-tips" style="margin-top:10px">${fb.strengths.map((x) => `<div class="sl-tip good"><i></i><div>${esc(x)}</div></div>`).join("")}</div>` : ""}
          ${fb.improve.length ? `<div class="sl-tips" style="margin-top:8px">${fb.improve.map((x) => `<div class="sl-tip warn"><i></i><div>${esc(x)}</div></div>`).join("")}</div>` : ""}
          ${fb.best ? `<div class="sl-step" style="--c:#22c55e;max-width:none;margin-top:10px"><span class="n">✓</span><div><div class="k">Strongest answer</div>${esc(fb.best)}</div></div>` : ""}
          ${fb.weakest ? `<div class="sl-step" style="--c:#f59e0b;max-width:none;margin-top:8px"><span class="n">★</span><div><div class="k">Rebuild this one</div>${esc(fb.weakest)}</div></div>` : ""}</div>` : ""}
        ${lock ? "" : `<div class="sl-acts"><button type="button" class="sl-pill ${rp.state === "done" ? "primary" : ""}" data-a="rpnew">${rp.state === "done" ? "New interview" : "Leave this interview"}</button></div>`}`;
    }

    /* ----- Sound drills: pairs of words that differ in one sound. What is checked is what the speech recogniser
       HEARD ("thin" or "tin"), not a phonetic measurement: it leans toward real words, so it is a hint. ----- */
    const SOUNDS = [
      { k: "th-t", name: "TH as in think", vs: "T", tip: "Put the tip of your tongue lightly between your teeth and blow air over it. For T the tongue taps behind the teeth and stops the air.", w: [["thin", "tin"], ["thank", "tank"], ["thick", "tick"], ["thought", "taught", [], ["taut", "tot"]], ["theme", "team", [], ["teem"]], ["bath", "bat"]] },
      { k: "dh-d", name: "TH as in they", vs: "D", tip: "Same tongue place as think, between the teeth, but with your voice on: you should feel a buzz. For D the tongue is behind the teeth.", w: [["they", "day"], ["then", "den"], ["those", "doze", [], ["dose", "does"]], ["there", "dare", ["their", "theyre", "they're"]], ["breathe", "breed"], ["though", "dough", [], ["doe", "do"]]] },
      { k: "v-w", name: "V as in very", vs: "W", tip: "For V, rest your top teeth on your bottom lip and buzz. For W, round both lips with no teeth touching.", w: [["vest", "west"], ["vine", "wine", [], ["whine"]], ["vet", "wet"], ["verse", "worse"], ["veil", "whale", ["vale"], ["wail"]], ["vow", "wow"]] },
      { k: "p-f", name: "P as in pen", vs: "F", tip: "For P, close both lips and release a small puff of air. For F, top teeth on the bottom lip and a long stream of air.", w: [["pan", "fan"], ["pull", "full"], ["pine", "fine"], ["pool", "fool"], ["pair", "fair", ["pear", "pare"], ["fare"]], ["past", "fast", ["passed"]]] },
      { k: "s-sh", name: "S as in see", vs: "SH", tip: "For S, the tongue is flat just behind the teeth and the lips are spread. For SH, pull the tongue back and round the lips.", w: [["sip", "ship"], ["sell", "shell", ["cell"]], ["save", "shave"], ["sock", "shock"], ["seat", "sheet"], ["sort", "short"]] },
      { k: "z-s", name: "Z as in zoo", vs: "S", tip: "Z is S with your voice on: put a hand on your throat and feel the buzz. With S there is only air.", w: [["zip", "sip"], ["zoo", "sue"], ["prize", "price", ["pries"]], ["eyes", "ice", ["is"]], ["lazy", "lacy"], ["buzz", "bus"]] },
      { k: "i-ee", name: "Short I as in ship", vs: "long EE", tip: "Short I is quick and relaxed, with the mouth a little open. Long EE is longer, with the lips spread as in a smile.", w: [["ship", "sheep"], ["live", "leave"], ["fill", "feel"], ["sit", "seat"], ["slip", "sleep"], ["bit", "beat", [], ["beet"]]] },
      { k: "e-a", name: "E as in bed", vs: "A as in bad", tip: "For E the mouth is half open. For A as in bad, open the jaw wider and spread the lips.", w: [["bed", "bad"], ["men", "man"], ["pen", "pan"], ["send", "sand"], ["met", "mat"], ["guess", "gas"]] },
    ];
    const soundLines = (s) => s.w.map((x) => `Say the word ${x[0]} now.`);
    async function soundDone(blob) {
      const s = SOUNDS.find((x) => x.k === (S.snd && S.snd.key)); if (!s) return draw();
      S.err = ""; S.busy = "Listening to each word…"; draw();
      let j;
      try { j = await hear(blob, false); } catch (e) { S.busy = ""; S.err = netErr(e); return draw(); }
      const tok = (j.words || []).map((w) => norm(w.w)).filter(Boolean);
      if (!tok.length) { S.busy = ""; S.err = "No speech was heard. Check the microphone and try again."; return draw(); }
      // the word that follows each "word" in "Say the word ___ now"; if the count is off, look for the words themselves
      const after = []; tok.forEach((t, i) => { if (t === "word" || t === "words") after.push(tok[i + 1] && tok[i + 1] !== "now" ? tok[i + 1] : ""); });
      let at = 0;
      const rows = s.w.map((x, i) => {
        const good = [x[0], ...(x[2] || [])].map(norm), bad = [x[1], ...(x[3] || [])].map(norm);
        let heard = after.length === s.w.length ? after[i] : "";
        if (after.length !== s.w.length) { for (let p = at; p < tok.length; p++) { if (good.includes(tok[p]) || bad.includes(tok[p])) { heard = tok[p]; at = p + 1; break; } } }
        return { want: x[0], pair: x[1], heard, r: good.includes(heard) ? "hit" : bad.includes(heard) ? "pair" : heard ? "other" : "none" };
      });
      const pct = Math.round((rows.filter((r) => r.r === "hit").length / rows.length) * 100);
      const old = (S.state.sounds && S.state.sounds[s.k]) || { best: 0, n: 0 };
      const sEntry = { best: Math.max(old.best || 0, pct), last: pct, n: (old.n || 0) + 1, at: Date.now() };
      S.snd.rows = rows; S.snd.pct = pct; S.snd.text = j.text || ""; S.busy = "";
      await saveWith((st) => { const o2 = (st.sounds && st.sounds[s.k]) || { best: 0, n: 0 }; st.sounds = { ...(st.sounds || {}), [s.k]: { ...sEntry, best: Math.max(o2.best || 0, pct), n: (o2.n || 0) + 1 } }; });
      if (!root.isConnected || document.hidden) notify(`Sound drill done: ${s.name} ${pct}%`, "success");
      draw();
    }
    function soundHtml() {
      const st = S.state.sounds || {}, s = SOUNDS.find((x) => x.k === (S.snd && S.snd.key));
      if (!s) return `<div class="sl-card sl-rp"><div class="sl-band" style="--h:#06b6d4"><span class="k">Sound drills</span><b>🔤 One sound at a time</b></div>
          <div class="sl-hint">Each drill is six words that change meaning when one sound slips ("thin" becomes "tin"). You say them, and the page shows which word the speech recogniser heard. It is a hint, not a phonetic measurement: the recogniser prefers real words, so a ✓ can be generous and a ✗ is worth listening to.</div>
          <div class="sl-lessons">${SOUNDS.map((x) => { const b = st[x.k]; return `<button type="button" class="sl-lesson" data-snd="${x.k}">${b ? ring(b.best) : `<span class="sl-ring new"><span>›</span></span>`}<span class="tx"><span class="n">${esc(x.name)}</span><span class="d">not ${esc(x.vs)}${b ? ` · best ${b.best}% · ${b.n} tr${b.n === 1 ? "y" : "ies"}` : ""}</span></span></button>`; }).join("")}</div></div>`;
      const rows = S.snd.rows, lock = !!S.rec || !!S.busy;
      return `<div class="sl-card sl-stage" style="--h:#06b6d4"><div class="sl-band"><span class="k">Sound drill · not ${esc(s.vs)}</span><b>${esc(s.name)}</b></div>
          <div class="sl-step" style="--c:#8b5cf6"><span class="n">1</span><div><div class="k">How to make the sound</div>${esc(s.tip)}</div></div>
          <div class="sl-step" style="--c:#06b6d4"><span class="n">2</span><div><div class="k">Say all six lines in one recording, with a short pause between them${window.speechSynthesis ? " · tap a word to hear it" : ""}</div>
            <div class="sl-lines">${s.w.map((x) => `<div>Say the word <button type="button" class="sl-chip" data-say="${esc(x[0])}">${esc(x[0])}</button> now.</div>`).join("")}</div></div></div>
          ${micHtml("Tap the microphone and say the six lines")}
          ${S.err ? `<div class="sl-err">${esc(S.err)}</div>` : ""}
          ${rows && !lock ? `<div class="sl-step" style="--c:${S.snd.pct >= 80 ? "#22c55e" : S.snd.pct >= 50 ? "#f59e0b" : "#ef4444"}"><span class="n">${S.snd.pct >= 80 ? "✓" : "!"}</span><div><div class="k">${S.snd.pct}% heard as the right word</div>
            <div class="sl-heard">${rows.map((r) => `<div class="${r.r}"><b>${esc(r.want)}</b><span>${r.r === "hit" ? "✓ heard" : r.r === "pair" ? `✗ heard as “${esc(r.heard)}”: the sound slipped to ${esc(s.vs)}` : r.r === "other" ? `? heard as “${esc(r.heard)}”` : "– not heard"}</span></div>`).join("")}</div>
            <div class="sl-hint" style="margin-top:6px">The recogniser wrote: ${esc(S.snd.text)}</div></div></div>` : ""}
          ${lock ? "" : `<div class="sl-acts"><button type="button" class="sl-pill" data-snd="">← All sounds</button></div>`}</div>`;
    }
    function draw() {
      BEST = null;
      const cur = takes().find((t) => t.id === S.cur) || null;
      if (S.view === "result" && !cur) S.view = "home";
      const inner = S.view !== "home" && S.view !== "progress";
      box.innerHTML = `
        <div class="sl-top">${inner ? `<button type="button" class="sl-back" data-go="${S.view === "result" && S.from === "progress" ? "progress" : "home"}" ${S.rec || (S.busy && !(S.rp && S.rp.finishing)) ? "disabled" : ""}>← Back</button>` : `<div><h2>Speaking Lab</h2><div class="sub">Speak, get a score, see exactly what to fix.</div></div>`}
          <span class="sl-sp"></span>
          ${inner ? "" : `<div class="sl-tabs"><button type="button" data-go="home" class="${S.view === "home" ? "on" : ""}">Journey</button><button type="button" data-go="progress" class="${S.view === "progress" ? "on" : ""}">My progress</button></div>`}
        </div>
        <div class="sl-jobslot">${jobBarHtml()}</div>
        ${S.view === "home" ? homeHtml() : S.view === "practise" ? practiseHtml() : S.view === "result" ? resultHtml(cur) : S.view === "review" ? reviewHtml() : S.view === "rp" ? rpHtml() : S.view === "sound" ? soundHtml() : progressHtml()}`;
      wire(); wireJobBar();
    }
    function wire() {
      const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
      box.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); if (S.rec || (S.busy && !(S.rp && S.rp.finishing))) return; if (S.busy && S.rp && S.rp.finishing) { S.busy = ""; S.rp = null; } go(b.dataset.go); }));
      box.querySelectorAll("[data-lesson]").forEach((b) => b.addEventListener("click", () => { S.pick = b.dataset.lesson; S.showScript = true; go("practise"); }));
      box.querySelectorAll("[data-track]").forEach((b) => b.addEventListener("click", () => { S.track = b.dataset.track; S.month = null; draw(); }));
      box.querySelectorAll("[data-month]").forEach((b) => b.addEventListener("click", () => { S.month = Number(b.dataset.month); draw(); }));
      box.querySelectorAll("[data-day]").forEach((b) => b.addEventListener("click", () => { const [m, w, d] = b.dataset.day.split(".").map(Number); openDay(m, w, d); }));
      box.querySelectorAll("[data-say]").forEach((b) => b.addEventListener("click", () => say(b.dataset.say)));
      on("[data-a=voice]", "change", (e) => { S.state.voice = e.target.value; save(); const was = !!S.speaking; hush(); draw(); if (was) listen(); });
      on("[data-a=listen]", "click", listen);
      on("[data-a=show]", "click", () => { S.showScript = !S.showScript; draw(); });
      on("[data-a=cues]", "click", () => { S.cues = S.cues === false; draw(); });
      on("[data-f=topic]", "input", (e) => { S.topic = e.target.value; });
      box.querySelectorAll("[data-model]").forEach((b) => b.addEventListener("click", () => { S.model = S.state.model = b.dataset.model; save(); const d = $(".sl-more"); draw(); const n = $(".sl-more"); if (d && d.open && n) n.open = true; }));
      on("[data-f=vocab]", "change", (e) => { S.state.vocab = e.target.value.replace(/\s+/g, " ").trim().slice(0, 400); save(); });
      on("[data-a=coach]", "click", coach);
      // mock interview
      const rpStart = (title, scenario) => { if (S.busy) return; S.rp = { title, scenario, max: S.rpMax || 5, turns: [], q: "", react: "", state: "ask" }; rpNext(false); };
      box.querySelectorAll("[data-rp]").forEach((b) => b.addEventListener("click", () => {
        if (b.dataset.rp === "own") { const t = (S.rpOwn || "").replace(/\s+/g, " ").trim(); if (t.length < 8) { S.err = "Describe who you are talking to in a few words first."; return draw(); } return rpStart(t.length > 60 ? `${t.slice(0, 59)}…` : t, t); }
        const sc = RP_SCENES[Number(b.dataset.rp)]; if (sc) rpStart(sc[1], sc[2]);
      }));
      on("[data-f=rpown]", "input", (e) => { S.rpOwn = e.target.value; });
      box.querySelectorAll("[data-rpmax]").forEach((b) => b.addEventListener("click", () => { S.rpMax = Number(b.dataset.rpmax); draw(); }));
      box.querySelectorAll("[data-rpopen]").forEach((r) => r.addEventListener("click", () => { const p = (S.state.interviews || [])[Number(r.dataset.rpopen)]; if (p) { S.rp = { title: p.scenario, scenario: p.scenario, max: p.turns.length, turns: p.turns, q: "", react: "", state: "done", feedback: p.feedback }; draw(); window.scrollTo({ top: 0, behavior: "instant" }); } }));
      on("[data-a=rpretry]", "click", () => { const rp = S.rp; if (!rp) return; const what = rp.retry; rp.retry = ""; rpNext(what === "finish"); });
      on("[data-a=rpend]", "click", () => { if (S.rp && S.rp.turns.length) { hush(); rpNext(true); } });
      on("[data-a=rpnew]", "click", async () => {
        const rp = S.rp; if (!rp) return;
        if (rp.state !== "done" && rp.turns.length && !(await confirmBox("Leave this interview? Your answers so far are not kept and you get no feedback on them.", { title: "Leave the interview?", confirmLabel: "Leave", danger: true }))) return;
        hush(); S.rp = null; S.err = ""; draw();
      });
      // sound drills
      box.querySelectorAll("[data-snd]").forEach((b) => b.addEventListener("click", () => { hush(); S.err = ""; S.snd = b.dataset.snd ? { key: b.dataset.snd } : null; draw(); window.scrollTo({ top: 0, behavior: "instant" }); }));
      on("[data-a=rec]", "click", () => (S.rec ? stopRec() : startRec()));
      on("[data-a=file]", "click", () => $("[data-f=file]").click());
      on("[data-f=file]", "change", (e) => { const f = e.target.files && e.target.files[0]; if (f) { if (f.size > 110 * 1024 * 1024) { S.err = "That file is over 110 MB. Pick a shorter recording."; draw(); } else process(f, 0); } });
      on("[data-a=again]", "click", () => { const t = takes().find((x) => x.id === S.cur); S.pick = t ? t.src : ""; if (t && !t.src && t.topic !== "Free practice") S.topic = t.topic; go("practise"); });
      const audio = $("audio");
      const spans = [...box.querySelectorAll(".sl-words span[data-t]")];
      spans.forEach((s) => s.addEventListener("click", () => { if (!audio) return; audio.currentTime = Math.max(0, Number(s.dataset.t) - 0.15); audio.play().catch(() => {}); }));
      if (audio) {
        const said = spans.filter((s) => s.closest(".sl-card") === audio.closest(".sl-card")); let last = null, fixing = false;
        // A browser recording (webm) has no length written in it: the bar can't place itself and seeking is
        // unreliable. Jumping far past the end once makes the browser read the file through and learn its length.
        audio.addEventListener("loadedmetadata", () => {
          if (Number.isFinite(audio.duration)) return;
          fixing = true;
          const back = () => { if (!Number.isFinite(audio.duration)) return; audio.removeEventListener("durationchange", back); audio.currentTime = 0; fixing = false; };
          audio.addEventListener("durationchange", back);
          setTimeout(() => { if (fixing) { audio.removeEventListener("durationchange", back); try { audio.currentTime = 0; } catch { /* still loading */ } fixing = false; } }, 4000);
          audio.currentTime = 1e101;
        });
        audio.addEventListener("timeupdate", () => { if (fixing) return; const t = audio.currentTime; let hit = null; for (const s of said) { if (Number(s.dataset.t) <= t + 0.05) hit = s; else break; } if (hit !== last) { if (last) last.classList.remove("now"); if (hit) hit.classList.add("now"); last = hit; } });
        audio.addEventListener("error", () => { const h = document.createElement("div"); h.className = "sl-hint"; h.style.marginBottom = "10px"; h.textContent = "The recording of this take isn't on this PC (it was made on another one, or removed)."; audio.replaceWith(h); }, { once: true });
      }
      box.querySelectorAll("[data-open]").forEach((r) => r.addEventListener("click", (e) => { if (e.target.closest("[data-del]")) return; S.cur = r.dataset.open; S.from = S.view; go("result"); }));
      box.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
        const t = takes().find((x) => x.id === b.dataset.del); if (!t) return;
        if (!(await confirmBox(`Delete the take “${t.topic}” from ${new Date(t.at).toLocaleString()}? Its numbers, text and recording are removed. This can't be undone.`, { title: "Delete this take?", confirmLabel: "Delete take", danger: true }))) return;
        S.state.takes = takes().filter((x) => x.id !== t.id);
        if (S.cur === t.id) S.cur = null;
        if (await save()) fetch("/api/speaking/delete-audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: t.id }) }).catch(() => {});
        draw();
      }));
    }

    const api = { bar: () => refreshJobBar(), refresh: (st) => { if (!root.isConnected) return; if (S.state) S.state = st; if (!S.rec && !S.busy && (S.view === "home" || S.view === "progress")) draw(); else refreshJobBar(); } };
    SHARED.mounts.add(api);
    (async () => {
      const [r, loaded] = await Promise.all([window.loadWidgetState ? window.loadWidgetState(STATE_URL) : Promise.resolve({ ok: false }), loadItems()]);
      if (!root.isConnected) return;
      // never an empty, saving widget over takes that couldn't be read
      if (!r.ok) { if (window.showWidgetLoadError) window.showWidgetLoadError(root, () => mount(root)); else box.innerHTML = `<div class="sl-empty">Couldn't read your takes from the server. Reload the page.</div>`; return; }
      S.state = r.data && Array.isArray(r.data.takes) ? r.data : { ...(r.data || {}), takes: [] };
      S.items = loaded.items; S.journey = loaded.journey;
      if (!SHARED.job && !SHARED.pending) await pendReload();
      if (["base.en", "small.en", "medium"].includes(S.state.model)) S.model = S.state.model;
      // "Practise this in the Speaking Lab" on a month page leaves the lesson to open here
      try {
        const o = JSON.parse(sessionStorage.getItem("slOpen") || "null"); sessionStorage.removeItem("slOpen");
        const L = o ? S.items.filter((i) => i.track === o.track && i.m === o.m && i.w === o.w && i.d === o.d) : [];
        if (L.length) { S.track = o.track; S.pick = (L[o.n] || L[0]).key; S.view = "practise"; }
      } catch { /* the journey opens */ }
      draw();
    })();
    // leaving the page while recording or listening: let go of the microphone and stop the voice
    const gone = new MutationObserver(() => { if (!root.isConnected) { gone.disconnect(); SHARED.mounts.delete(api); hush(); if (S.rec) { S.rec.mr.onstop = null; try { S.rec.mr.stop(); } catch { /* already */ } stopTracks(); S.rec = null; } S.urls.forEach((u) => URL.revokeObjectURL(u)); } });
    gone.observe(document.body, { childList: true, subtree: true });
  }

  window.SpeakingLab = { analyse, verdicts, scores, parseItems, voiceFrames }; // for tests
  const seen = new WeakSet();
  const mountAll = () => document.querySelectorAll(".sl-app").forEach((el) => { if (!seen.has(el)) { seen.add(el); mount(el); } });
  mountAll();
  window.addEventListener("page:loaded", mountAll);
  new MutationObserver(mountAll).observe(document.getElementById("content") || document.body, { childList: true, subtree: true });
})();
