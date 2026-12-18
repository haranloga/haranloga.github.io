// Playgrounds: a ```playground block (JSON) becomes a small interactive figure:
// controls (sliders, choices, a step player) feed named values worked out with a
// tiny safe expression language, and views (a 2D point map, a matrix heatmap,
// bars, tables, text) redraw on every change. Generic on purpose: the page
// supplies the numbers and words, this file only draws them.
//
// Loaded on demand by enhanceProse (components.js) when a page has a block.
// No eval, no innerHTML from the page: every label goes in with textContent.
(() => {
    "use strict";
    if (window.__playground) return;
    const MAX_SRC = 20000, MAX_EXPR = 2000, MAX_N = 4096, MAX_DIM = 64;

    // ── Expression language ──────────────────────────────────────────────
    // numbers, 'strings', [arrays], names, f(calls), x[i], unary - !,
    // ^ * / + -, comparisons, && ||, a ? b : c. Arithmetic works element by
    // element on arrays (a number spreads over an array).
    function lex(src) {
        const out = [];
        let i = 0;
        while (i < src.length) {
            const c = src[i];
            if (/\s/.test(c)) { i++; continue; }
            const num = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(src.slice(i));
            if (num) { out.push({ t: "n", v: parseFloat(num[0]) }); i += num[0].length; continue; }
            const id = /^[A-Za-z_]\w*/.exec(src.slice(i));
            if (id) { out.push({ t: "id", v: id[0] }); i += id[0].length; continue; }
            if (c === "'" || c === '"') {
                let j = i + 1, s = "";
                while (j < src.length && src[j] !== c) { if (src[j] === "\\" && j + 1 < src.length) j++; s += src[j++]; }
                if (j >= src.length) throw new Error("unclosed string");
                out.push({ t: "s", v: s }); i = j + 1; continue;
            }
            const op = /^(?:&&|\|\||==|!=|<=|>=|[-+*/^()[\],?:<>!])/.exec(src.slice(i));
            if (op) { out.push({ t: "op", v: op[0] }); i += op[0].length; continue; }
            throw new Error("unexpected '" + c + "'");
        }
        return out;
    }
    const BIN = { "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 4, "<=": 4, ">": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "^": 8 };
    function parse(src) {
        if (typeof src === "number") return { k: "n", v: src };
        src = String(src);
        if (src.length > MAX_EXPR) throw new Error("expression too long");
        const tk = lex(src);
        let p = 0;
        const peek = () => tk[p], isOp = (v) => tk[p] && tk[p].t === "op" && tk[p].v === v;
        const want = (v) => { if (!isOp(v)) throw new Error("expected '" + v + "'"); p++; };
        function list(end) {
            const items = [];
            if (isOp(end)) { p++; return items; }
            for (;;) { items.push(expr()); if (isOp(",")) { p++; continue; } want(end); return items; }
        }
        function atom() {
            const t = tk[p++];
            if (!t) throw new Error("unexpected end");
            let n;
            if (t.t === "n") n = { k: "n", v: t.v };
            else if (t.t === "s") n = { k: "s", v: t.v };
            else if (t.t === "id") n = isOp("(") ? (p++, { k: "call", f: t.v, a: list(")") }) : { k: "id", v: t.v };
            else if (t.v === "(") { n = expr(); want(")"); }
            else if (t.v === "[") n = { k: "arr", a: list("]") };
            else if (t.v === "-" || t.v === "!") n = { k: "un", op: t.v, a: unary() };
            else throw new Error("unexpected '" + t.v + "'");
            while (isOp("[")) { p++; const ix = expr(); want("]"); n = { k: "ix", a: n, i: ix }; }
            return n;
        }
        function unary() { return atom(); }
        function bin(min) {
            let l = unary();
            for (;;) {
                const t = peek();
                if (!t || t.t !== "op" || !(t.v in BIN) || BIN[t.v] < min) return l;
                p++;
                const r = bin(t.v === "^" ? BIN[t.v] : BIN[t.v] + 1); // ^ is right associative
                l = { k: "bin", op: t.v, a: l, b: r };
            }
        }
        function expr() {
            const c = bin(1);
            if (!isOp("?")) return c;
            p++; const a = expr(); want(":"); const b = expr();
            return { k: "if", c, a, b };
        }
        const e = expr();
        if (p < tk.length) throw new Error("unexpected '" + tk[p].v + "'");
        return e;
    }

    const isArr = Array.isArray;
    function size(v) { return isArr(v) ? v.reduce((s, x) => s + size(x), 1) : 1; }
    function guard(v) { if (size(v) > MAX_N) throw new Error("value too large"); return v; }
    function zip(a, b, f) {
        if (isArr(a) && isArr(b)) { if (a.length !== b.length) throw new Error("sizes differ (" + a.length + " and " + b.length + ")"); return a.map((x, i) => zip(x, b[i], f)); }
        if (isArr(a)) return a.map((x) => zip(x, b, f));
        if (isArr(b)) return b.map((y) => zip(a, y, f));
        return f(a, b);
    }
    const map1 = (a, f) => (isArr(a) ? a.map((x) => map1(x, f)) : f(a));
    const num = (x, what) => { if (typeof x !== "number") throw new Error((what || "value") + " must be a number"); return x; };
    const mat = (m) => (isArr(m) && isArr(m[0]) ? m : null);
    function dot(a, b) {
        if (!isArr(a) || !isArr(b) || a.length !== b.length) throw new Error("dot needs two vectors of the same length");
        return a.reduce((s, x, i) => s + num(x) * num(b[i]), 0);
    }
    function transpose(m) { if (!mat(m)) throw new Error("T needs a matrix"); return m[0].map((_, j) => m.map((r) => r[j])); }
    function matmul(a, b) {
        if (!isArr(a) || !isArr(b)) throw new Error("matmul needs arrays");
        if (!mat(a)) return matmul([a], b)[0];             // vector times matrix
        if (!mat(b)) return a.map((r) => dot(r, b));         // matrix times vector
        const bt = transpose(b);
        if (a[0].length !== b.length) throw new Error("matmul sizes do not fit (" + a[0].length + " vs " + b.length + ")");
        return a.map((r) => bt.map((c) => dot(r, c)));
    }
    function softmax(v) {
        if (mat(v)) return v.map(softmax);
        if (!isArr(v) || !v.length) throw new Error("softmax needs a vector");
        const m = Math.max(...v.map((x) => num(x)));
        if (m === -Infinity) return v.map(() => 0);
        const e = v.map((x) => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0);
        return e.map((x) => x / s);
    }
    const fmtNum = (x, d) => {
        if (x === -Infinity) return "−∞";
        if (x === Infinity) return "∞";
        if (!Number.isFinite(x)) return "?";
        const r = Number(x.toFixed(d == null ? 3 : d));
        return (Object.is(r, -0) ? 0 : r).toString().replace(/^-/, "−");
    };
    function show(v, d) {
        if (typeof v === "number") return fmtNum(v, d);
        if (typeof v === "boolean") return v ? "yes" : "no";
        if (isArr(v)) return "[" + v.map((x) => show(x, d)).join(", ") + "]";
        return String(v);
    }
    const FN = {
        dot, matmul, softmax, T: transpose,
        exp: (a) => map1(a, (x) => Math.exp(num(x))),
        sqrt: (a) => map1(a, (x) => Math.sqrt(num(x))),
        abs: (a) => map1(a, (x) => Math.abs(num(x))),
        log: (a) => map1(a, (x) => Math.log(num(x))),
        round: (a, n) => map1(a, (x) => Number(num(x).toFixed(n == null ? 0 : num(n)))),
        sum: (a) => (isArr(a) ? a.reduce((s, x) => s + (isArr(x) ? FN.sum(x) : num(x)), 0) : num(a)),
        max: (...a) => Math.max(...(a.length === 1 && isArr(a[0]) ? a[0] : a).map((x) => num(x))),
        min: (...a) => Math.min(...(a.length === 1 && isArr(a[0]) ? a[0] : a).map((x) => num(x))),
        argmax: (a) => { if (!isArr(a)) throw new Error("argmax needs a vector"); return a.indexOf(Math.max(...a)); },
        len: (a) => (isArr(a) || typeof a === "string" ? a.length : 1),
        norm: (a) => Math.sqrt(dot(a, a)),
        angle: (a, b) => { const n = Math.sqrt(dot(a, a) * dot(b, b)); return n ? Math.acos(Math.max(-1, Math.min(1, dot(a, b) / n))) * 180 / Math.PI : 0; },
        pick: (i, ...opts) => { if (!opts.length) throw new Error("pick needs options"); const k = Math.max(0, Math.min(opts.length - 1, Math.round(num(i, "pick index")))); return opts[k]; },
        row: (m, i) => { if (!mat(m)) throw new Error("row needs a matrix"); return m[num(i)]; },
        col: (m, j) => { if (!mat(m)) throw new Error("col needs a matrix"); return m.map((r) => r[num(j)]); },
        range: (n) => { n = Math.min(MAX_DIM, Math.max(0, Math.floor(num(n)))); return Array.from({ length: n }, (_, i) => i); },
        zeros: (r, c) => (c == null ? Array(Math.min(MAX_DIM, r)).fill(0) : Array.from({ length: Math.min(MAX_DIM, r) }, () => Array(Math.min(MAX_DIM, c)).fill(0))),
        causal: (n) => { n = Math.min(MAX_DIM, Math.floor(num(n))); return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (j <= i ? 1 : 0))); },
        ones: (r, c) => map1(FN.zeros(r, c), () => 1),
        mask: (s, m) => zip(s, m, (x, k) => (k ? x : -Infinity)), // keep where m is 1, -∞ elsewhere
        mix: (w, vs) => matmul(w, vs),                              // weights times rows: a weighted average
        lerp: (a, b, t) => zip(zip(a, b, (x, y) => y - x), a, (d, x) => x + d * num(t)),
        fixed: (x, n) => show(x, num(n == null ? 2 : n)),
        pct: (x, n) => map1(x, (v) => (v === 0 && n == null ? "0%" : (num(v) * 100).toFixed(n == null ? 1 : num(n)) + "%")),
        str: (x, n) => show(x, n == null ? undefined : num(n)),
        clamp: (x, a, b) => map1(x, (v) => Math.max(num(a), Math.min(num(b), num(v)))),
        if: (c, a, b) => (c ? a : b),
    };
    const OPS = {
        "+": (a, b) => (typeof a === "string" || typeof b === "string" ? show(a) + show(b) : num(a) + num(b)),
        "-": (a, b) => num(a) - num(b), "*": (a, b) => num(a) * num(b), "/": (a, b) => num(a) / num(b),
        "^": (a, b) => Math.pow(num(a), num(b)),
        "<": (a, b) => num(a) < num(b), "<=": (a, b) => num(a) <= num(b), ">": (a, b) => num(a) > num(b), ">=": (a, b) => num(a) >= num(b),
    };
    function evaluate(n, env) {
        switch (n.k) {
            case "n": case "s": return n.v;
            case "id":
                if (n.v === "true") return true;
                if (n.v === "false") return false;
                if (n.v === "inf") return Infinity;
                if (!env.has(n.v)) throw new Error("unknown name '" + n.v + "'");
                return env.get(n.v);
            case "arr": return guard(n.a.map((x) => evaluate(x, env)));
            case "ix": {
                const a = evaluate(n.a, env), i = num(evaluate(n.i, env), "index");
                if (!isArr(a) && typeof a !== "string") throw new Error("only arrays can be indexed");
                const k = Math.floor(i < 0 ? a.length + i : i);
                if (k < 0 || k >= a.length) throw new Error("index " + i + " is outside 0.." + (a.length - 1));
                return a[k];
            }
            case "un": { const a = evaluate(n.a, env); return n.op === "!" ? !a : map1(a, (x) => -num(x)); }
            case "if": return evaluate(n.c, env) ? evaluate(n.a, env) : evaluate(n.b, env);
            case "bin": {
                if (n.op === "&&") return evaluate(n.a, env) && evaluate(n.b, env);
                if (n.op === "||") return evaluate(n.a, env) || evaluate(n.b, env);
                const a = evaluate(n.a, env), b = evaluate(n.b, env);
                if (n.op === "==") return show(a) === show(b);
                if (n.op === "!=") return show(a) !== show(b);
                if (n.op === "+" && (typeof a === "string" || typeof b === "string")) return show(a) + show(b);
                return guard(zip(a, b, OPS[n.op]));
            }
            case "call": {
                if (!Object.prototype.hasOwnProperty.call(FN, n.f)) throw new Error("unknown function '" + n.f + "'");
                if (n.f === "if") return evaluate(n.a[0], env) ? evaluate(n.a[1], env) : evaluate(n.a[2], env);
                return guard(FN[n.f](...n.a.map((x) => evaluate(x, env))));
            }
        }
        throw new Error("bad expression");
    }

    // ── Drawing ──────────────────────────────────────────────────────────
    const SVG = "http://www.w3.org/2000/svg";
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const sv = (tag, attrs) => { const e = document.createElementNS(SVG, tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); return e; };
    const COLORS = ["accent", "blue", "green", "orange", "purple", "red", "gray", "teal"];
    const colorOf = (c) => (COLORS.includes(c) ? c : "accent");
    const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mix = (pct, base) => `color-mix(in srgb, var(--accent) ${pct}%, ${base || "transparent"})`;

    let styled = false;
    function style() {
        if (styled || document.getElementById("pg-style")) return;
        styled = true;
        const s = document.createElement("style");
        s.id = "pg-style";
        s.textContent = `
.pg{--pg-r:14px;margin:2rem 0;border:1px solid var(--border);border-radius:var(--pg-r);background:linear-gradient(180deg,${mix(7, "var(--bg-elev)")},var(--bg-elev) 9rem);padding:1.1rem 1.2rem 1.2rem;font-size:var(--fs-sm,.92rem);box-shadow:var(--shadow-sm,none)}
.pg__head{display:flex;align-items:center;gap:.55rem;flex-wrap:wrap;margin:0 0 .2rem}
.pg__badge{font-size:.66rem;font-weight:750;letter-spacing:.09em;text-transform:uppercase;color:var(--accent);background:${mix(13)};padding:.18rem .55rem;border-radius:999px}
.pg__t{font-weight:680;margin:0;font-size:1.04rem}
.pg__hint{color:var(--fg-muted);margin:.15rem 0 .85rem;font-size:.86rem}
.pg__ctl{display:flex;flex-wrap:wrap;gap:.7rem 1.4rem;align-items:center;margin-bottom:1rem;padding:.7rem .8rem;border:1px solid var(--border);border-radius:12px;background:var(--bg)}
.pg__reset{margin-left:auto;padding:.3rem .75rem;min-height:2rem;font-size:.8rem}
.pg__c{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}
.pg__c--steps{flex-basis:100%}
.pg__lab{color:var(--fg-muted);font-size:.8rem;font-weight:600}
.pg__seg{display:inline-flex;flex-wrap:wrap;border:1px solid var(--border-strong,var(--border));border-radius:999px;overflow:hidden;background:var(--bg-elev)}
.pg__seg button{border:0;background:transparent;color:var(--fg);padding:.4rem .85rem;font:inherit;font-size:.84rem;cursor:pointer;min-height:2.2rem;transition:background-color .2s,color .2s}
.pg__seg button+button{border-left:1px solid var(--border)}
.pg__seg button:hover{background:${mix(10)}}
.pg__seg button[aria-pressed="true"]{background:var(--accent);color:#fff;font-weight:600}
.pg__seg button.pg-done{background:${mix(16)}}
.pg button:focus-visible,.pg input[type=range]:focus-visible{outline:2px solid var(--focus-ring,var(--accent));outline-offset:2px}
.pg__btn{border:1px solid var(--border-strong,var(--border));background:var(--bg-elev);color:var(--fg);border-radius:999px;padding:.4rem .95rem;font:inherit;font-size:.84rem;cursor:pointer;min-height:2.2rem;display:inline-flex;align-items:center;gap:.35rem}
.pg__btn:hover{border-color:var(--accent)}
.pg__btn--go{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600;min-width:6.2rem;justify-content:center}
.pg__btn:disabled{opacity:.45;cursor:default}
.pg__player{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;width:100%}
.pg__prog{flex:1 1 8rem;height:6px;border-radius:999px;background:var(--border);overflow:hidden;min-width:6rem}
.pg__prog i{display:block;height:100%;background:var(--accent);border-radius:999px;transition:width .4s ease}
.pg__stepno{font-size:.8rem;color:var(--fg-muted);font-variant-numeric:tabular-nums}
.pg input[type=range]{width:min(15rem,58vw);accent-color:var(--accent);height:1.6rem}
.pg__out{font-family:var(--font-mono);font-size:.84rem;min-width:3.4rem;font-weight:600;color:var(--accent)}
.pg__views{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:.9rem;align-items:start}
.pg__v{min-width:0;border:1px solid var(--border);border-radius:12px;background:var(--bg);padding:.75rem .8rem}
.pg__v--wide{grid-column:1/-1}
.pg__v--text{border:0;border-left:3px solid var(--accent);border-radius:4px 12px 12px 4px;background:${mix(7, "var(--bg)")}}
.pg__vt{font-size:.72rem;color:var(--fg-muted);margin:0 0 .5rem;text-transform:uppercase;letter-spacing:.07em;font-weight:700}
.pg__txt{margin:.15rem 0;line-height:1.6}
.pg__txt b{font-weight:680;color:var(--fg)}
.pg__plot{width:100%;max-width:27rem;height:auto;display:block;margin:0 auto;overflow:visible;touch-action:manipulation}
.pg__plot text{font-family:var(--font-sans);font-size:12px;fill:var(--fg)}
.pg__plot .pg-bg{fill:${mix(3, "var(--bg)")};stroke:var(--border)}
.pg__plot .pg-grid{stroke:var(--border);stroke-width:1;stroke-dasharray:2 4}
.pg__plot .pg-ax{stroke:var(--fg-muted);stroke-width:1.4}
.pg__plot .pg-axh{fill:var(--fg-muted)}
.pg__plot .pg-tick{fill:var(--fg-muted);font-size:10.5px;font-variant-numeric:tabular-nums}
.pg__plot .pg-axt{font-size:12.5px;font-weight:650}
.pg__plot .pg-pt{transition:transform .6s cubic-bezier(.3,1.25,.5,1)}
.pg__plot .pg-dot{fill:var(--pgc);stroke:var(--bg);stroke-width:2.5}
.pg__plot .pg-ghost .pg-dot{fill:var(--bg);stroke:var(--pgc);stroke-width:2;stroke-dasharray:3 2}
.pg__plot .pg-ghost .pg-lbl{fill:var(--fg-muted)}
.pg__plot .pg-lbl{font-weight:600;paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round;transition:opacity .2s}
.pg__plot .pg-vec{stroke:var(--pgc);stroke-width:2.2;fill:none;opacity:.55;transition:d .6s cubic-bezier(.3,1.25,.5,1)}
.pg__plot .pg-mv{stroke:var(--pgc);stroke-width:2.4;fill:none;stroke-dasharray:6 5;transition:d .6s ease}
.pg__plot .pg-head{fill:var(--pgc);transition:d .6s ease}
.pg-c-accent{--pgc:var(--accent)}.pg-c-blue{--pgc:#2563eb}.pg-c-green{--pgc:#16a34a}.pg-c-orange{--pgc:#ea580c}.pg-c-purple{--pgc:#9333ea}.pg-c-red{--pgc:#dc2626}.pg-c-gray{--pgc:#6b7280}.pg-c-teal{--pgc:#0d9488}
/* dark theme: the same hues, lighter, so text and lines stay readable on the dark page */
[data-theme="dark"] .pg-c-blue{--pgc:#60a5fa}[data-theme="dark"] .pg-c-green{--pgc:#4ade80}[data-theme="dark"] .pg-c-orange{--pgc:#fb923c}[data-theme="dark"] .pg-c-purple{--pgc:#c084fc}[data-theme="dark"] .pg-c-red{--pgc:#f87171}[data-theme="dark"] .pg-c-gray{--pgc:#a1a1aa}[data-theme="dark"] .pg-c-teal{--pgc:#2dd4bf}
.pg__tbl{border-collapse:separate;border-spacing:3px;font-size:.84rem;width:auto;margin:0 auto}
.pg__tbl th,.pg__tbl td{border:0;padding:.38rem .6rem;text-align:center;border-radius:7px;white-space:nowrap}
.pg__tbl thead th{font-weight:650;color:var(--fg-muted);font-size:.76rem;background:transparent}
.pg__tbl tbody th{font-weight:650;text-align:right;background:transparent}
.pg__tbl td{font-family:var(--font-mono);background:var(--bg-elev);transition:background-color .35s,color .35s,box-shadow .35s}
.pg__tbl tr.pg-hl th{color:var(--accent)}
.pg__tbl tr.pg-hl td{box-shadow:inset 0 0 0 2px var(--accent)}
.pg__tbl td.pg-hc,.pg__tbl th.pg-hc{box-shadow:inset 0 0 0 2px var(--accent)}
.pg__tbl thead th.pg-hc{color:var(--accent);box-shadow:none}
.pg__tbl td.pg-m{color:var(--fg-muted);font-family:var(--font-sans);font-size:.74rem;background:repeating-linear-gradient(45deg,var(--bg-elev) 0 6px,var(--border) 6px 7px)}
.pg__tbl td.pg-pend{color:var(--fg-muted);opacity:.55}
.pg__corner{font-size:.7rem;color:var(--fg-muted);font-weight:500}
.pg__scroll{overflow-x:auto;max-width:100%}
.pg__bars{display:grid;grid-template-columns:auto 1fr auto;gap:.5rem .7rem;align-items:center;font-size:.86rem}
.pg__bars>span:first-child,.pg__bars>span:nth-child(3n+1){font-weight:600}
.pg__bar{height:.95rem;border-radius:999px;background:var(--bg-elev);border:1px solid var(--border);overflow:hidden}
.pg__bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,color-mix(in srgb,var(--pgc,var(--accent)) 70%,#fff),var(--pgc,var(--accent)));transition:width .55s cubic-bezier(.3,1.2,.5,1)}
.pg__cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,8.5rem),1fr));gap:.6rem}
.pg__card{border:1px solid var(--border);border-radius:12px;padding:.65rem .7rem;text-align:center;background:var(--bg-elev);transition:box-shadow .3s,border-color .3s,transform .3s}
.pg__card.pg-on{border-color:var(--pgc);box-shadow:0 0 0 2px color-mix(in srgb,var(--pgc) 35%,transparent);transform:translateY(-2px)}
.pg__card p{margin:0}
.pg__card-t{font-weight:700;color:var(--pgc)}
.pg__card-s,.pg__card-w{font-family:var(--font-mono);font-size:.78rem;color:var(--fg-muted);margin-top:.2rem!important}
.pg__card-v{font-family:var(--font-mono);font-size:1.25rem;font-weight:700;margin-top:.35rem!important;color:var(--fg)}
.pg__card-v.pg-pend{color:var(--fg-muted);opacity:.5}
.pg__plot .pg-arc{fill:none;stroke:var(--fg-muted);stroke-width:1.3}
.pg__plot .pg-arct{fill:var(--fg-muted);font-size:11px;font-weight:600}
.pg__plot .pg-lead{stroke:var(--fg-muted);stroke-width:1;opacity:.7}
.pg__plot .pg-guide{stroke:var(--pgc);stroke-width:1.2;stroke-dasharray:3 3;opacity:.55;fill:none}
.pg-compact .pg__tbl{font-size:.74rem;border-spacing:2px}
.pg-compact .pg__tbl th,.pg-compact .pg__tbl td{padding:.3rem .38rem}
.pg__scroll.pg-more{background:linear-gradient(90deg,transparent 85%,${mix(10, "transparent")}) right/3rem 100% no-repeat}
.pg__tbl td.pg-t-on{background:${mix(30, "var(--bg-elev)")};color:var(--fg);font-family:var(--font-sans)}
.pg__tbl td.pg-t-good{background:color-mix(in srgb,#16a34a 22%,var(--bg-elev));font-family:var(--font-sans)}
.pg__tbl td.pg-t-warn{background:transparent;color:var(--danger,#dc2626);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--danger,#dc2626) 60%,transparent);font-family:var(--font-sans);font-weight:650}
.pg__tbl td.pg-t-off{background:transparent;color:var(--fg-muted);box-shadow:inset 0 0 0 1px var(--border);font-family:var(--font-sans)}
.pg__tbl td.pg-t-muted{background:transparent;color:var(--fg-muted);font-family:var(--font-sans)}
.pg__flow{display:flex;align-items:stretch;justify-content:center;gap:.4rem;flex-wrap:wrap}
.pg__flow-i{flex:1 1 7rem;max-width:15rem;text-align:center;padding:.35rem .4rem}
.pg__flow-i p{margin:0}
.pg__flow-l{font-size:.74rem;color:var(--fg-muted);font-weight:600}
.pg__flow-v{font-weight:700;font-size:1rem;color:var(--pgc,var(--fg));margin-top:.15rem!important}
.pg__flow-ar{align-self:center;color:var(--fg-muted);font-size:1.2rem}
.pg__v--flow{background:transparent;border-style:dashed}
.pg__card--text{text-align:left}
.pg__card-b{font-size:.84rem;line-height:1.5;margin-top:.35rem!important;color:var(--fg)}
.pg__card-b:empty,.pg__card-s:empty,.pg__card-w:empty,.pg__card-v:empty{display:none}
.pg .md-math--ok{color:inherit}
.pg__tbl td.pg-long,.pg__tbl th.pg-long{white-space:normal;text-align:left;min-width:8.5rem;max-width:22rem;font-family:var(--font-sans);line-height:1.4}
.pg__tbl td[class*="pg-t-"]{border-radius:999px;font-size:.78rem;font-weight:650;white-space:nowrap}
.pg__tbl td.pg-word{font-family:var(--font-sans)}
.pg [hidden]{display:none!important}
.pg__err{color:var(--danger);font-size:.84rem;margin:.5rem 0 0}
@media (max-width:520px){.pg{padding:.9rem .8rem 1rem}.pg__ctl{padding:.6rem}.pg__seg button{padding:.4rem .65rem}.pg__flow-ar{transform:rotate(90deg);flex-basis:100%;text-align:center}.pg__flow-i{max-width:none}}
@media (prefers-reduced-motion:reduce){.pg *{transition:none!important}}`;
        document.head.appendChild(s);
    }

    // **bold**, $maths$ and {expr} in a line of text, built with text nodes only (maths is typeset by window.__math)
    function richText(box, tpl, env) {
        // {expr} is worked out (quotes and nested braces respected); inside $maths$ braces belong to LaTeX. A value may itself
        // contain $maths$, which is then typeset like the rest
        const src0 = String(tpl);
        let t = "";
        for (let i = 0; i < src0.length;) {
            const c = src0[i];
            if (c === "$") { const j = src0.indexOf("$", i + 1); if (j > i + 1 && !src0.slice(i, j).includes("\n")) { t += src0.slice(i, j + 1); i = j + 1; continue; } }
            if (c === "{") {
                let d = 0, q = null, j = i;
                for (; j < src0.length; j++) { const ch = src0[j]; if (q) { if (ch === q) q = null; continue; } if (ch === "'" || ch === "\"") q = ch; else if (ch === "{") d++; else if (ch === "}" && !--d) break; }
                if (j < src0.length) { try { t += show(evaluate(parse(src0.slice(i + 1, j)), env)); } catch (e) { t += "⚠"; } i = j + 1; continue; }
            }
            t += c;
            i++;
        }
        const put = (host, s) => s.split(/(\$[^$\n]+?\$)/).forEach((x) => {
            if (!x) return;
            if (/^\$[^$\s][^$]*\$/.test(x) && window.__math) host.append(window.__math.span(x.slice(1, -1), false));
            else host.append(document.createTextNode(x));
        });
        t.split(/(\*\*[^*]+\*\*)/).forEach((s) => {
            if (!s) return;
            if (/^\*\*[^*]+\*\*$/.test(s)) { const b = el("b"); put(b, s.slice(2, -2)); box.append(b); }
            else put(box, s);
        });
        if (window.__math && box.querySelector(".md-math")) window.__math.typeset(box);
    }
    // A label that may hold $maths$ (table heads, row names, flow steps)
    function label(node, s) { node.replaceChildren(); richText(node, s == null ? "" : String(s), new Map()); }

    // A path with CSS d (animates in Chromium) and the attribute (every browser)
    function setD(p, d) { p.setAttribute("d", d); p.style.d = `path("${d}")`; }

    // Label placement: try spots around each point, keep inside the plot and off other labels and dots
    function place(cands, w, box, taken) {
        let best = null, bestBad = Infinity;
        for (const c of cands) {
            const x0 = c.a === "start" ? c.x : c.a === "end" ? c.x - w : c.x - w / 2, y0 = c.y - 11, r = { x0, y0, x1: x0 + w, y1: y0 + 14 };
            let bad = 0;
            if (r.x0 < box.x0 || r.x1 > box.x1 || r.y0 < box.y0 || r.y1 > box.y1) bad += 10;
            for (const t of taken) if (r.x0 < t.x1 && r.x1 > t.x0 && r.y0 < t.y1 && r.y1 > t.y0) bad += t.dot ? 3 : 5;
            if (bad < bestBad) { best = { c, r, bad }; bestBad = bad; }
            if (!bad) break;
        }
        return best;
    }

    function plotView(v, env, box) {
        const W = 380, H = 340, L = 48, R = 16, T = 14, B = 46;
        const lo = v.min != null ? v.min : 0, hi = v.max != null ? v.max : 1;
        const X = (x) => L + ((x - lo) / (hi - lo)) * (W - L - R), Y = (y) => H - B - ((y - lo) / (hi - lo)) * (H - T - B);
        let svg = box.firstChild && box.firstChild.tagName === "svg" ? box.firstChild : null;
        if (!svg) {
            svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, class: "pg__plot", role: "img" });
            const grid = sv("g");
            grid.append(sv("rect", { x: X(lo), y: Y(hi), width: X(hi) - X(lo), height: Y(lo) - Y(hi), rx: 6, class: "pg-bg" }));
            const step = v.step || (hi - lo) / 4;
            for (let t = lo; t <= hi + 1e-9; t += step) {
                if (t > lo + 1e-9) grid.append(sv("line", { x1: X(t), y1: Y(lo), x2: X(t), y2: Y(hi), class: "pg-grid" }), sv("line", { x1: X(lo), y1: Y(t), x2: X(hi), y2: Y(t), class: "pg-grid" }));
                const tx = sv("text", { x: X(t), y: Y(lo) + 16, "text-anchor": "middle", class: "pg-tick" }); tx.textContent = fmtNum(t, 2);
                grid.append(tx);
                if (t > lo + 1e-9) { const ty = sv("text", { x: X(lo) - 8, y: Y(t) + 3.5, "text-anchor": "end", class: "pg-tick" }); ty.textContent = fmtNum(t, 2); grid.append(ty); }
            }
            // axes with arrow heads, a little past the last tick
            const ex = X(hi) + 10, ey = Y(hi) - 10;
            grid.append(sv("line", { x1: X(lo), y1: Y(lo), x2: ex, y2: Y(lo), class: "pg-ax" }), sv("path", { d: `M${ex + 6},${Y(lo)} l-8,-4 v8z`, class: "pg-axh" }));
            grid.append(sv("line", { x1: X(lo), y1: Y(lo), x2: X(lo), y2: ey, class: "pg-ax" }), sv("path", { d: `M${X(lo)},${ey - 6} l-4,8 h8z`, class: "pg-axh" }));
            const xc = "pg-c-" + colorOf(v.xColor || "blue"), yc = "pg-c-" + colorOf(v.yColor || "green");
            const xl = sv("text", { x: (X(lo) + X(hi)) / 2, y: H - 6, "text-anchor": "middle", class: "pg-axt " + xc, style: "fill:var(--pgc)" }); xl.textContent = (v.x || "x") + " →";
            const yl = sv("text", { x: 0, y: 0, "text-anchor": "middle", class: "pg-axt " + yc, style: "fill:var(--pgc)", transform: `translate(14 ${(Y(lo) + Y(hi)) / 2}) rotate(-90)` }); yl.textContent = (v.y || "y") + " →";
            grid.append(xl, yl);
            svg.append(grid, sv("g", { class: "pg-angs" }), sv("g", { class: "pg-vecs" }), sv("g", { class: "pg-arrows" }), sv("g", { class: "pg-pts" }));
            box.replaceChildren(svg);
        }
        // vectors from the origin (optional per point) and arrows between positions
        const vecs = svg.querySelector(".pg-vecs"), ag = svg.querySelector(".pg-arrows"), pg = svg.querySelector(".pg-pts");
        const pts = (v.points || []).map((p) => {
            const on = !p.show || evaluate(parse(p.show), env);
            const at = on ? evaluate(parse(p.at), env) : null;
            const ghost = typeof p.ghost === "string" ? !!evaluate(parse(p.ghost), env) : !!p.ghost; // a fixed flag or an expression
            return { p, at: isArr(at) && at.length >= 2 ? at : null, ghost };
        });
        const ox = X(Math.max(lo, Math.min(hi, 0))), oy = Y(Math.max(lo, Math.min(hi, 0)));
        pts.forEach(({ p, at }, i) => {
            let path = vecs.children[i];
            if (!path) { path = sv("path", { class: "pg-vec" }); vecs.append(path); }
            path.setAttribute("class", "pg-vec pg-c-" + colorOf(p.color));
            const want = p.vector && at;
            path.style.display = want ? "" : "none";
            if (want) setD(path, `M${ox},${oy} L${X(num(at[0]))},${Y(num(at[1]))}`);
        });
        // angle arcs at the origin between two vectors, with the angle in degrees
        const angs = svg.querySelector(".pg-angs");
        (v.angles || []).forEach((an, i) => {
            let g = angs.children[i];
            if (!g) { g = sv("g"); g.append(sv("path", { class: "pg-arc" }), sv("text", { class: "pg-arct", "text-anchor": "middle" })); angs.append(g); }
            const on = !an.show || evaluate(parse(an.show), env);
            const a = on ? evaluate(parse(an.a), env) : null, b = on ? evaluate(parse(an.b), env) : null;
            const ok = isArr(a) && isArr(b) && Math.hypot(num(a[0]), num(a[1])) > 1e-9 && Math.hypot(num(b[0]), num(b[1])) > 1e-9;
            g.style.display = ok ? "" : "none";
            if (!ok) return;
            const t1 = Math.atan2(Y(num(a[1])) - oy, X(num(a[0])) - ox), t2 = Math.atan2(Y(num(b[1])) - oy, X(num(b[0])) - ox);
            const rr = an.r || 34, deg = FN.angle(a, b);
            if (deg < 1) { g.style.display = "none"; return; }
            const p1 = [ox + rr * Math.cos(t1), oy + rr * Math.sin(t1)], p2 = [ox + rr * Math.cos(t2), oy + rr * Math.sin(t2)];
            let d = t2 - t1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
            setD(g.firstChild, `M${p1[0]},${p1[1]} A${rr},${rr} 0 0 ${d > 0 ? 1 : 0} ${p2[0]},${p2[1]}`);
            const tm = t1 + d / 2;
            g.lastChild.setAttribute("x", ox + (rr + 14) * Math.cos(tm));
            g.lastChild.setAttribute("y", oy + (rr + 14) * Math.sin(tm) + 4);
            g.lastChild.textContent = Math.round(deg) + "°";
        });
        const arrows = (v.arrows || []).map((a) => {
            const on = !a.show || evaluate(parse(a.show), env);
            return { a, from: on ? evaluate(parse(a.from), env) : null, to: on ? evaluate(parse(a.to), env) : null };
        });
        arrows.forEach(({ a, from, to }, i) => {
            let g = ag.children[i];
            if (!g) { g = sv("g"); g.append(sv("path", { class: "pg-mv" }), sv("path", { class: "pg-head" })); ag.append(g); }
            g.setAttribute("class", "pg-c-" + colorOf(a.color));
            const ok = isArr(from) && isArr(to);
            const x1 = ok ? X(num(from[0])) : 0, y1 = ok ? Y(num(from[1])) : 0, x2 = ok ? X(num(to[0])) : 0, y2 = ok ? Y(num(to[1])) : 0;
            const len = Math.hypot(x2 - x1, y2 - y1);
            g.style.display = ok && len > 12 ? "" : "none";
            if (!ok || len <= 12) return;
            const ux = (x2 - x1) / len, uy = (y2 - y1) / len, tx = x2 - ux * 9, ty = y2 - uy * 9, bx = tx - ux * 9, by = ty - uy * 9;
            setD(g.firstChild, `M${x1},${y1} L${bx},${by}`);
            setD(g.lastChild, `M${tx},${ty} L${bx - uy * 5.5},${by + ux * 5.5} L${bx + uy * 5.5},${by - ux * 5.5}Z`);
        });
        // points, then their labels placed where they fit
        const area = { x0: X(lo) + 2, x1: W - 2, y0: 0, y1: Y(lo) - 3 };
        const taken = pts.filter((q) => q.at).map(({ at }) => { const x = X(num(at[0])), y = Y(num(at[1])); return { x0: x - 8, x1: x + 8, y0: y - 8, y1: y + 8, dot: 1 }; });
        const desc = [];
        // labels of solid points first, ghosts last, so the important ones get the best spots
        const order = pts.map((q, i) => i).sort((a, b) => (pts[a].ghost ? 1 : 0) - (pts[b].ghost ? 1 : 0));
        for (const i of order) {
            const { p, at, ghost } = pts[i];
            let g = pg.children[i];
            if (!g) {
                for (let k = pg.children.length; k <= i; k++) {
                    const ng = sv("g", { class: "pg-pt" });
                    ng.append(sv("circle", { r: 7, cx: 0, cy: 0, class: "pg-dot" }), sv("text", { class: "pg-lbl" }));
                    pg.append(ng);
                }
                g = pg.children[i];
            }
            g.setAttribute("class", "pg-pt pg-c-" + colorOf(p.color) + (ghost ? " pg-ghost" : ""));
            g.style.display = at ? "" : "none";
            if (!at) continue;
            g.querySelector(".pg-dot").setAttribute("r", p.size || (ghost ? 6 : 7.5));
            const px = X(num(at[0])), py = Y(num(at[1]));
            g.style.transform = `translate(${px}px,${py}px)`;
            // dashed guides from the point to both axes, so its coordinates can be read off
            let gd = g.querySelector(".pg-guide");
            if (p.guides && !gd) { gd = sv("path", { class: "pg-guide" }); g.prepend(gd); }
            if (gd) { gd.style.display = p.guides ? "" : "none"; if (p.guides) gd.setAttribute("d", `M0,0 H${X(lo) - px} M0,0 V${Y(lo) - py}`); }
            const full = p.label ? show(evaluate(parse(p.label), env)) : "";
            const t = g.querySelector(".pg-lbl");
            if (full) {
                // spots around the dot, near ones first; a label that still collides drops its [numbers] or (note), then hides
                const spots = (w, d) => {
                    const c = [];
                    if (p.dx != null || p.dy != null) c.push({ x: px + (p.dx || 0), y: py + (p.dy || 0), a: p.anchor || "start" });
                    c.push({ x: px + 11, y: py - 9, a: "start" }, { x: px - 11, y: py - 9, a: "end" }, { x: px + 11, y: py + 17, a: "start" }, { x: px - 11, y: py + 17, a: "end" }, { x: px, y: py - 14, a: "middle" }, { x: px, y: py + 23, a: "middle" },
                        { x: px + 13, y: py + 4, a: "start" }, { x: px - 13, y: py + 4, a: "end" }, { x: px, y: py - 28, a: "middle" }, { x: px - 11, y: py - 24, a: "end" }, { x: px + 11, y: py - 24, a: "start" }, { x: px, y: py + 37, a: "middle" });
                    // further out, joined to the dot by a thin leader line
                    for (const dy of [-40, -56, -72, 44, 60]) c.push({ x: px - 14, y: py + dy, a: "end", far: 1 }, { x: px + 14, y: py + dy, a: "start", far: 1 }, { x: px, y: py + dy, a: "middle", far: 1 });
                    for (const dx of [40, 70]) c.push({ x: px - dx, y: py + 4, a: "end", far: 1 }, { x: px + dx, y: py + 4, a: "start", far: 1 });
                    return place(c, w, area, taken);
                };
                const short = full.replace(/\s*[[(][^\])]*[\])]\s*$/, "").trim();
                let lab = full, best = spots(full.length * 6.7 + 4);
                if (best.bad && short && short !== full) { const b2 = spots(short.length * 6.7 + 4); if (b2.bad < best.bad) { lab = short; best = b2; } }
                const hide = best.bad >= 5 && ghost; // a faded point's label gives way
                t.textContent = hide ? "" : lab;
                let ld = g.querySelector(".pg-lead");
                if (!ld) { ld = sv("line", { class: "pg-lead" }); g.insertBefore(ld, t); }
                ld.style.display = !hide && best.c.far ? "" : "none";
                if (!hide && best.c.far) { const lx = best.c.a === "end" ? best.r.x1 - px + 2 : best.c.a === "start" ? best.r.x0 - px - 2 : best.c.x - px, ly = Math.max(best.r.y0, Math.min(best.r.y1, py)) - py - (best.c.a === "middle" ? (best.c.y < py ? -2 : 12) : 4); const len = Math.hypot(lx, ly) || 1; ld.setAttribute("x1", (lx / len) * 9); ld.setAttribute("y1", (ly / len) * 9); ld.setAttribute("x2", lx); ld.setAttribute("y2", ly); }
                if (!hide) {
                    taken.push(best.r);
                    t.setAttribute("x", best.c.x - px);
                    t.setAttribute("y", best.c.y - py);
                    t.setAttribute("text-anchor", best.c.a);
                }
                desc.push(full + " at " + show(at, 2));
            } else t.textContent = "";
        }
        svg.setAttribute("aria-label", (v.title ? v.title + ": " : "") + desc.join("; "));
    }

    function cellText(x, v) {
        if (x === -Infinity && v.masked) return v.masked;
        if (typeof x !== "number") return show(x);
        return v.pct ? FN.pct(x, v.digits) : fmtNum(x, v.digits);
    }
    function heat(td, x, v, max) {
        if (!v.heat || typeof x !== "number" || !Number.isFinite(x)) { td.style.backgroundColor = ""; td.style.color = ""; return; }
        const a = Math.max(0, Math.min(1, max ? Math.abs(x) / max : 0));
        td.style.backgroundColor = mix(Math.round(8 + a * 82), "var(--bg-elev)");
        td.style.color = a > 0.5 ? "#fff" : "";
    }
    // A table that is updated in place when its shape is unchanged, so colours fade instead of jumping
    function grid(box, head, nRows, nCols) {
        let tbl = box.querySelector("table");
        if (!tbl || tbl.dataset.shape !== nRows + "x" + nCols) {
            tbl = el("table", "pg__tbl");
            tbl.dataset.shape = nRows + "x" + nCols;
            if (head) { const th = el("thead"), tr = el("tr"); for (let j = 0; j <= nCols; j++) tr.append(el("th")); th.append(tr); tbl.append(th); }
            const tb = el("tbody");
            for (let i = 0; i < nRows; i++) { const tr = el("tr"); tr.append(el("th")); for (let j = 0; j < nCols; j++) tr.append(el("td")); tb.append(tr); }
            tbl.append(tb);
            const sc = el("div", "pg__scroll"); sc.append(tbl);
            box.replaceChildren(sc);
        }
        return tbl;
    }
    function matrixView(v, env, box) {
        const m = evaluate(parse(v.value), env);
        const M = mat(m) ? m : [m];
        const nc = isArr(M[0]) ? M[0].length : 1;
        const rows = v.rows || M.map((_, i) => String(i)), cols = v.cols || Array.from({ length: nc }, (_, j) => String(j));
        const hl = v.highlight != null ? evaluate(parse(v.highlight), env) : -1;
        const hc = v.highlightCol != null ? evaluate(parse(v.highlightCol), env) : -1;
        const masked = v.mask ? evaluate(parse(v.mask), env) : null;
        const flat = [].concat(...M).filter((x) => typeof x === "number" && Number.isFinite(x));
        const max = v.scale != null ? v.scale : Math.max(1e-9, ...flat.map(Math.abs));
        const tbl = grid(box, true, M.length, nc);
        const hr = tbl.tHead.rows[0];
        hr.cells[0].replaceChildren(el("span", "pg__corner", v.corner || ""));
        for (let j = 0; j < nc; j++) { const t = cols[j] != null ? cols[j] : String(j); if (hr.cells[j + 1].dataset.t !== t) { label(hr.cells[j + 1], t); hr.cells[j + 1].dataset.t = t; } hr.cells[j + 1].className = j === hc ? "pg-hc" : ""; }
        M.forEach((r, i) => {
            const tr = tbl.tBodies[0].rows[i];
            tr.className = i === hl ? "pg-hl" : "";
            const rt = rows[i] != null ? rows[i] : String(i);
            if (tr.cells[0].dataset.t !== rt) { label(tr.cells[0], rt); tr.cells[0].dataset.t = rt; }
            (isArr(r) ? r : [r]).forEach((x, j) => {
                const td = tr.cells[j + 1];
                const off = masked && mat(masked) && !masked[i][j];
                td.className = (off || x === -Infinity ? "pg-m" : "") + (j === hc ? " pg-hc" : "");
                td.textContent = off ? v.masked || "masked" : cellText(x, v);
                if (off) { td.style.backgroundColor = ""; td.style.color = ""; } else heat(td, x, v, max);
            });
        });
    }
    function tableView(v, env, box) {
        const rs = v.rows || [];
        const nc = Math.max(1, ...rs.map((r) => r.length)) - 1;
        const tbl = grid(box, !!v.head, rs.length, nc);
        const hl = v.highlight != null ? evaluate(parse(v.highlight), env) : -1;
        const hc = v.highlightCol != null ? evaluate(parse(v.highlightCol), env) : -1;
        if (v.head) { const hr = tbl.tHead.rows[0]; for (let j = 0; j <= nc; j++) { const t = v.head[j] || ""; if (hr.cells[j].dataset.t !== t) { label(hr.cells[j], t); hr.cells[j].dataset.t = t; } hr.cells[j].className = j === hc ? "pg-hc" : ""; } }
        // tones: an expression giving one word per cell (on, off, warn, muted, good), for tables of words rather than numbers
        const tones = v.tones ? evaluate(parse(v.tones), env) : null;
        rs.forEach((r, i) => {
            const tr = tbl.tBodies[0].rows[i];
            tr.className = i === hl ? "pg-hl" : "";
            r.forEach((c, j) => {
                const val = evaluate(parse(c), env);
                const txt = typeof val === "number" ? fmtNum(val, v.digits) : show(val, v.digits);
                const cell = tr.cells[j];
                cell.textContent = txt;
                const tone = tones && isArr(tones[i]) ? String(tones[i][j - 1] || "") : "";
                if (j) cell.className = (txt === "·" || txt === "…" ? "pg-pend" : "") + (j === hc ? " pg-hc" : "") + (/^(on|off|warn|muted|good)$/.test(tone) ? " pg-t-" + tone : "") + (txt.length > 22 ? " pg-long" : "") + (/[A-Za-z]{3,}/.test(txt) && !/^[[\d-]/.test(txt) ? " pg-word" : "");
                else cell.classList.toggle("pg-long", txt.length > 22);
            });
        });
    }
    // One card per item: a title, a line or two of working, and a big result (each an expression)
    function cardsView(v, env, box) {
        const items = v.items || [];
        let g = box.firstChild && box.firstChild.classList && box.firstChild.classList.contains("pg__cards") ? box.firstChild : null;
        if (!g || g.childElementCount !== items.length) {
            g = el("div", "pg__cards");
            items.forEach(() => { const c = el("div", "pg__card"); c.append(el("p", "pg__card-t"), el("p", "pg__card-s"), el("p", "pg__card-w"), el("p", "pg__card-v"), el("p", "pg__card-b")); g.append(c); });
            box.replaceChildren(g);
        }
        const txt = (e) => (e == null ? "" : show(evaluate(parse(e), env), v.digits));
        items.forEach((it, i) => {
            const c = g.children[i];
            c.className = "pg__card pg-c-" + colorOf(it.color) + (it.highlight && evaluate(parse(it.highlight), env) ? " pg-on" : "");
            c.children[0].textContent = txt(it.title);
            c.children[1].textContent = txt(it.sub);
            c.children[2].textContent = txt(it.work);
            const val = txt(it.value);
            c.children[3].textContent = val;
            c.children[3].classList.toggle("pg-pend", val === "·" || val === "");
            const body = it.body == null ? "" : txt(it.body);
            if (c.children[4].dataset.t !== body) { c.children[4].dataset.t = body; c.children[4].replaceChildren(); richText(c.children[4], body, new Map()); }
            c.classList.toggle("pg__card--text", !!body);
        });
    }
    // A line of steps joined by arrows, e.g. sender → receiver → meaning: each item a label and an expression
    function flowView(v, env, box) {
        const items = v.items || [];
        let row = box.firstChild && box.firstChild.classList && box.firstChild.classList.contains("pg__flow") ? box.firstChild : null;
        if (!row || row.dataset.n !== String(items.length)) {
            row = el("div", "pg__flow");
            row.dataset.n = items.length;
            items.forEach((it, i) => {
                if (i) row.append(el("span", "pg__flow-ar", "→"));
                const c = el("div", "pg__flow-i");
                const l = el("p", "pg__flow-l"); label(l, it.label || "");
                c.append(l, el("p", "pg__flow-v"));
                row.append(c);
            });
            box.replaceChildren(row);
        }
        [...row.querySelectorAll(".pg__flow-i")].forEach((c, i) => {
            const it = items[i];
            c.className = "pg__flow-i pg-c-" + colorOf(it.color);
            const val = it.value == null ? "" : show(evaluate(parse(it.value), env));
            const vEl = c.lastChild;
            if (vEl.dataset.t !== val) { vEl.dataset.t = val; vEl.replaceChildren(); richText(vEl, val, new Map()); }
        });
    }
    function barsView(v, env, box) {
        const vals = evaluate(parse(v.value), env);
        if (!isArr(vals)) throw new Error("bars need a vector");
        const labels = v.labels || vals.map((_, i) => String(i));
        const max = v.max != null ? v.max : Math.max(1e-9, ...vals.map((x) => Math.abs(num(x))));
        let g = box.firstChild && box.firstChild.classList && box.firstChild.classList.contains("pg__bars") ? box.firstChild : null;
        if (!g || g.childElementCount !== vals.length * 3) {
            g = el("div", "pg__bars pg-c-" + colorOf(v.color));
            vals.forEach(() => { const b = el("div", "pg__bar"); b.append(el("i")); g.append(el("span"), b, el("span", "pg__out")); });
            box.replaceChildren(g);
        }
        vals.forEach((x, i) => {
            const n = num(x);
            g.children[i * 3].textContent = labels[i];
            g.children[i * 3 + 1].firstChild.style.width = Math.max(0, Math.min(100, (Math.abs(n) / max) * 100)) + "%";
            g.children[i * 3 + 2].textContent = v.pct ? FN.pct(n, v.digits) : fmtNum(n, v.digits);
        });
        g.setAttribute("role", "img");
        g.setAttribute("aria-label", labels.map((l, i) => l + " " + g.children[i * 3 + 2].textContent).join(", "));
    }

    function build(pre, cfg) {
        if (!cfg || typeof cfg !== "object") throw new Error("the block must be a JSON object");
        const fig = el("figure", "pg");
        fig.dataset.pg = "1";
        const head = el("div", "pg__head");
        head.append(el("span", "pg__badge", cfg.badge ? String(cfg.badge) : "Try it"));
        if (cfg.title) head.append(el("p", "pg__t", String(cfg.title)));
        fig.append(head);
        if (cfg.hint) { const h = el("p", "pg__hint"); richText(h, cfg.hint, new Map()); fig.append(h); }
        const state = new Map();
        const ctl = el("div", "pg__ctl");
        let timer = 0, onStop = null;
        const stop = () => { if (timer) { clearInterval(timer); timer = 0; } if (onStop) onStop(); };
        const updaters = [], ctlShow = [];
        for (const c of cfg.controls || []) {
            if (!c || !/^[A-Za-z_]\w*$/.test(c.id || "") || FN[c.id]) throw new Error("each control needs an id like 'w'");
            const box = el("div", "pg__c" + (c.type === "steps" ? " pg__c--steps" : ""));
            if (c.label) box.append(el("span", "pg__lab", String(c.label)));
            if (c.type === "slider") {
                const min = +c.min || 0, max = c.max != null ? +c.max : 1, stp = c.step != null ? +c.step : (max - min) / 100;
                state.set(c.id, c.value != null ? +c.value : min);
                const inp = el("input");
                Object.assign(inp, { type: "range", min, max, step: stp, value: state.get(c.id) });
                inp.setAttribute("aria-label", String(c.label || c.id));
                const out = el("output", "pg__out");
                const fmt = () => (c.pct ? FN.pct(state.get(c.id), 0) : fmtNum(state.get(c.id), 2));
                out.textContent = fmt();
                inp.addEventListener("input", () => { stop(); state.set(c.id, +inp.value); out.textContent = fmt(); draw(); });
                updaters.push(() => { inp.value = state.get(c.id); out.textContent = fmt(); });
                box.append(inp, out);
            } else if (c.type === "choice" || c.type === "steps") {
                const opts = (c.options || []).map(String);
                if (!opts.length) throw new Error("'" + c.id + "' needs options");
                const steps = c.type === "steps", n = opts.length;
                state.set(c.id, Math.max(0, Math.min(n - 1, +c.value || 0)));
                const seg = el("div", "pg__seg");
                seg.setAttribute("role", "group");
                seg.setAttribute("aria-label", String(c.label || c.id));
                const go = (i) => { state.set(c.id, i); sync(); draw(); };
                const btns = opts.map((o, i) => {
                    const b = el("button", "", (steps ? i + 1 + ". " : "") + o);
                    b.type = "button";
                    b.addEventListener("click", () => { stop(); go(i); });
                    seg.append(b);
                    return b;
                });
                let prev, next, play, bar, no;
                const sync = () => {
                    const k = state.get(c.id);
                    btns.forEach((b, i) => { b.setAttribute("aria-pressed", String(i === k)); if (steps) b.classList.toggle("pg-done", i < k); });
                    if (steps) {
                        prev.disabled = k <= 0;
                        next.disabled = k >= n - 1;
                        bar.style.width = ((k + 1) / n) * 100 + "%";
                        no.textContent = "Step " + (k + 1) + " of " + n;
                        if (!timer) play.textContent = k >= n - 1 ? "↻ Replay" : "▶ Play";
                    }
                };
                box.append(seg);
                if (steps) {
                    // The step player always steps, also with reduced motion: the steps are the content
                    const row = el("div", "pg__player");
                    prev = el("button", "pg__btn", "◀ Back"); prev.type = "button";
                    play = el("button", "pg__btn pg__btn--go", "▶ Play"); play.type = "button";
                    next = el("button", "pg__btn", "Next ▶"); next.type = "button";
                    const prog = el("div", "pg__prog"); bar = el("i"); prog.append(bar);
                    no = el("span", "pg__stepno");
                    no.setAttribute("aria-live", "polite");
                    prev.addEventListener("click", () => { stop(); go(Math.max(0, state.get(c.id) - 1)); });
                    next.addEventListener("click", () => { stop(); go(Math.min(n - 1, state.get(c.id) + 1)); });
                    play.addEventListener("click", () => {
                        if (timer) { stop(); return; }
                        stop();
                        if (state.get(c.id) >= n - 1) go(0);
                        onStop = () => { onStop = null; sync(); };
                        play.textContent = "❚❚ Pause";
                        const tick = () => {
                            if (!fig.isConnected || state.get(c.id) >= n - 1) { stop(); return; }
                            go(state.get(c.id) + 1);
                            if (state.get(c.id) >= n - 1) stop();
                        };
                        timer = setInterval(tick, Math.max(500, +c.ms || 1600));
                    });
                    row.append(prev, play, next, prog, no);
                    box.append(row);
                }
                sync();
                updaters.push(sync);
            } else throw new Error("unknown control type '" + c.type + "'");
            if (c.show) ctlShow.push({ box, e: parse(c.show) }); // a control that only matters in some states hides in the others
            ctl.append(box);
        }
        if (cfg.reset !== false && (cfg.controls || []).length) {
            const init = new Map(state);
            const r = el("button", "pg__btn", "↺ Reset");
            r.type = "button";
            r.addEventListener("click", () => { stop(); init.forEach((v, k) => state.set(k, v)); updaters.forEach((u) => u()); draw(); });
            r.classList.add("pg__reset");
            head.append(r); // top right of the figure, out of the controls
        }
        if (ctl.childElementCount) fig.append(ctl);
        // Named values, worked out in order; each may use the controls and the ones above it
        const lets = Object.entries(cfg.let || {}).map(([k, src]) => {
            if (!/^[A-Za-z_]\w*$/.test(k) || FN[k]) throw new Error("bad name '" + k + "'");
            return [k, parse(src)];
        });
        const views = el("div", "pg__views");
        const vs = (cfg.views || []).map((v) => {
            const wide = v.wide != null ? !!v.wide : v.type === "text" || v.type === "flow" || v.type === "cards";
            const wrap = el("div", "pg__v" + (wide ? " pg__v--wide" : "") + (v.type === "text" ? " pg__v--text" : "") + (v.type === "flow" ? " pg__v--flow" : ""));
            wrap.dataset.type = v.type;
            if (v.title) wrap.append(el("p", "pg__vt", String(v.title)));
            const body = el("div");
            wrap.append(body);
            views.append(wrap);
            return { v, wrap, body, show: v.show ? parse(v.show) : null };
        });
        fig.append(views);
        const err = el("p", "pg__err");
        err.hidden = true;
        fig.append(err);
        let draw = function () {
            const env = new Map(state);
            try {
                for (const [k, e] of lets) env.set(k, evaluate(e, env));
                ctlShow.forEach((c) => { c.box.hidden = !evaluate(c.e, env); });
                for (const x of vs) {
                    const on = !x.show || evaluate(x.show, env);
                    x.wrap.hidden = !on;
                    if (!on) continue;
                    const v = x.v;
                    if (v.type === "plot") plotView(v, env, x.body);
                    else if (v.type === "matrix") matrixView(v, env, x.body);
                    else if (v.type === "table") tableView(v, env, x.body);
                    else if (v.type === "bars") barsView(v, env, x.body);
                    else if (v.type === "cards") cardsView(v, env, x.body);
                    else if (v.type === "flow") flowView(v, env, x.body);
                    else if (v.type === "text") {
                        const p = el("div");
                        [].concat(v.text || []).forEach((line) => { const q = el("p", "pg__txt"); richText(q, line, env); p.append(q); });
                        x.body.replaceChildren(p);
                    } else throw new Error("unknown view type '" + v.type + "'");
                }
                err.hidden = true;
            } catch (e) {
                err.textContent = "Playground error: " + e.message;
                err.hidden = false;
            }
        };
        // A table that does not fit its column takes the whole row; if it still does not fit, its text gets smaller; only then it scrolls
        let fitQ = 0;
        const fit = () => {
            fitQ = 0;
            vs.forEach((x) => {
                if (x.wrap.hidden || !/^(table|matrix)$/.test(x.v.type)) return;
                const sc = x.body.querySelector(".pg__scroll");
                if (!sc) return;
                const want = x.v.wide;
                x.wrap.classList.toggle("pg__v--wide", !!want);
                x.wrap.classList.remove("pg-compact");
                if (sc.scrollWidth > sc.clientWidth + 1 && !want) x.wrap.classList.add("pg__v--wide");
                if (sc.scrollWidth > sc.clientWidth + 1) x.wrap.classList.add("pg-compact");
                sc.classList.toggle("pg-more", sc.scrollWidth > sc.clientWidth + 1);
            });
        };
        const fitSoon = () => { if (!fitQ) fitQ = requestAnimationFrame(fit); };
        const draw0 = draw;
        draw = () => { draw0(); fitSoon(); };
        if (window.ResizeObserver) new ResizeObserver(fitSoon).observe(views);
        draw();
        pre.replaceWith(fig);
        fitSoon();
        return fig;
    }

    function render(scope) {
        const blocks = [...(scope || document).querySelectorAll("pre > code.language-playground")];
        if (!blocks.length) return 0;
        style();
        let n = 0;
        for (const code of blocks) {
            const pre = code.parentElement;
            if (!pre || !pre.isConnected) continue;
            const src = code.textContent;
            try {
                if (src.length > MAX_SRC) throw new Error("the block is too long");
                build(pre, JSON.parse(src));
                n++;
            } catch (e) {
                const p = el("p", "pg__err", "Playground error: " + e.message);
                pre.before(p);
            }
        }
        return n;
    }

    window.__playground = { render, parse, evaluate: (src, vars) => evaluate(parse(src), new Map(Object.entries(vars || {}))), show };
})();
