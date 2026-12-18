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

    let styled = false;
    function style() {
        if (styled || document.getElementById("pg-style")) return;
        styled = true;
        const s = document.createElement("style");
        s.id = "pg-style";
        s.textContent = `
.pg{margin:1.75rem 0;border:1px solid var(--border);border-radius:var(--radius);background:var(--bg-elev);padding:1rem 1.1rem 1.1rem;font-size:var(--fs-sm,.92rem)}
.pg__t{font-weight:650;margin:0 0 .15rem;font-size:1rem}
.pg__hint{color:var(--fg-muted);margin:0 0 .75rem;font-size:.85rem}
.pg__ctl{display:flex;flex-wrap:wrap;gap:.6rem 1.2rem;align-items:center;margin-bottom:.85rem}
.pg__c{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}
.pg__lab{color:var(--fg-muted);font-size:.82rem}
.pg__seg{display:inline-flex;border:1px solid var(--border-strong,var(--border));border-radius:var(--radius-pill,999px);overflow:hidden}
.pg__seg button{border:0;background:transparent;color:var(--fg);padding:.35rem .8rem;font:inherit;font-size:.84rem;cursor:pointer;min-height:2rem}
.pg__seg button+button{border-left:1px solid var(--border)}
.pg__seg button[aria-pressed="true"]{background:var(--accent);color:#fff}
.pg__seg button:focus-visible,.pg__btn:focus-visible,.pg input[type=range]:focus-visible{outline:2px solid var(--focus-ring,var(--accent));outline-offset:2px}
.pg__btn{border:1px solid var(--border-strong,var(--border));background:var(--bg);color:var(--fg);border-radius:var(--radius-pill,999px);padding:.35rem .9rem;font:inherit;font-size:.84rem;cursor:pointer;min-height:2rem}
.pg input[type=range]{width:min(16rem,60vw);accent-color:var(--accent)}
.pg__out{font-family:var(--font-mono);font-size:.84rem;min-width:3.5rem}
.pg__views{display:flex;flex-wrap:wrap;gap:1rem;align-items:flex-start}
.pg__v{flex:1 1 16rem;min-width:0}
.pg__v--wide{flex-basis:100%}
.pg__vt{font-size:.8rem;color:var(--fg-muted);margin:0 0 .35rem;text-transform:uppercase;letter-spacing:.04em}
.pg__txt{margin:.2rem 0;line-height:1.55}
.pg__txt b{font-weight:650}
.pg__plot{width:100%;max-width:22rem;height:auto;display:block;overflow:visible}
.pg__plot text{font-family:var(--font-sans);font-size:11px;fill:var(--fg)}
.pg__plot .pg-ax{stroke:var(--fg-muted);stroke-width:1.2}
.pg__plot .pg-grid{stroke:var(--border);stroke-width:1}
.pg__plot .pg-tick{fill:var(--fg-muted);font-size:10px}
.pg__plot .pg-pt{transition:transform .55s var(--ease-spring,ease)}
.pg__plot .pg-arrow{stroke-width:2;stroke-dasharray:5 4;fill:none}
.pg__plot .pg-ghost{opacity:.4}
.pg-c-accent{--pgc:var(--accent)}.pg-c-blue{--pgc:#2563eb}.pg-c-green{--pgc:#16a34a}.pg-c-orange{--pgc:#ea580c}.pg-c-purple{--pgc:#9333ea}.pg-c-red{--pgc:#dc2626}.pg-c-gray{--pgc:#6b7280}.pg-c-teal{--pgc:#0d9488}
.pg__plot circle{fill:var(--pgc)}.pg__plot .pg-arrow{stroke:var(--pgc)}.pg__plot .pg-head{fill:var(--pgc)}
.pg__tbl{border-collapse:collapse;font-size:.84rem;width:auto;margin:0}
.pg__tbl th,.pg__tbl td{border:1px solid var(--border);padding:.3rem .55rem;text-align:center}
.pg__tbl th{font-weight:600;background:var(--bg)}
.pg__tbl td{font-family:var(--font-mono);transition:background-color .3s}
.pg__tbl tr.pg-hl th{color:var(--accent)}
.pg__tbl tr.pg-hl td{box-shadow:inset 0 0 0 1px var(--accent)}
.pg__tbl td.pg-m{color:var(--fg-subtle,var(--fg-muted));font-family:var(--font-sans);font-size:.75rem;background:repeating-linear-gradient(45deg,transparent 0 6px,var(--border) 6px 7px)}
.pg__scroll{overflow-x:auto;max-width:100%}
.pg__bars{display:grid;grid-template-columns:auto 1fr auto;gap:.35rem .6rem;align-items:center;font-size:.84rem}
.pg__bar{height:.8rem;border-radius:4px;background:var(--border);overflow:hidden}
.pg__bar i{display:block;height:100%;background:var(--pgc,var(--accent));transition:width .45s ease}
.pg__err{color:var(--danger);font-size:.84rem;margin:.4rem 0 0}
.pg__steps{display:flex;gap:.4rem;flex-wrap:wrap}
@media (prefers-reduced-motion:reduce){.pg__plot .pg-pt,.pg__bar i,.pg__tbl td{transition:none}}`;
        document.head.appendChild(s);
    }

    // **bold** and {expr} in a line of text, built with text nodes only
    function richText(box, tpl, env) {
        const t = String(tpl).replace(/\{([^{}]*)\}/g, (m, src) => {
            try { return show(evaluate(parse(src), env)).replace(/\*/g, "×"); } catch (e) { return "⚠"; }
        });
        t.split(/(\*\*[^*]+\*\*)/).forEach((s) => {
            if (!s) return;
            if (/^\*\*[^*]+\*\*$/.test(s)) box.append(el("b", "", s.slice(2, -2)));
            else box.append(document.createTextNode(s));
        });
    }

    function plotView(v, env, box, prev) {
        const W = 300, H = 300, pad = 34;
        const pts = (v.points || []).map((p) => ({ p, at: evaluate(parse(p.at), env) }));
        const arrows = (v.arrows || []).filter((a) => !a.show || evaluate(parse(a.show), env)).map((a) => ({ a, from: evaluate(parse(a.from), env), to: evaluate(parse(a.to), env) }));
        const lo = v.min != null ? v.min : 0, hi = v.max != null ? v.max : 1;
        const X = (x) => pad + ((x - lo) / (hi - lo)) * (W - pad - 12), Y = (y) => H - pad - ((y - lo) / (hi - lo)) * (H - pad - 12);
        let svg = prev && prev.tagName === "svg" ? prev : null;
        if (!svg) {
            svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, class: "pg__plot", role: "img" });
            const grid = sv("g");
            const step = v.step || (hi - lo) / 4;
            for (let t = lo; t <= hi + 1e-9; t += step) {
                grid.append(sv("line", { x1: X(t), y1: Y(lo), x2: X(t), y2: Y(hi), class: "pg-grid" }), sv("line", { x1: X(lo), y1: Y(t), x2: X(hi), y2: Y(t), class: "pg-grid" }));
                const tx = sv("text", { x: X(t), y: Y(lo) + 14, "text-anchor": "middle", class: "pg-tick" }); tx.textContent = fmtNum(t, 2);
                const ty = sv("text", { x: X(lo) - 6, y: Y(t) + 3, "text-anchor": "end", class: "pg-tick" }); ty.textContent = fmtNum(t, 2);
                grid.append(tx, ty);
            }
            grid.append(sv("line", { x1: X(lo), y1: Y(lo), x2: X(hi), y2: Y(lo), class: "pg-ax" }), sv("line", { x1: X(lo), y1: Y(lo), x2: X(lo), y2: Y(hi), class: "pg-ax" }));
            const xl = sv("text", { x: X(hi), y: Y(lo) + 28, "text-anchor": "end" }); xl.textContent = (v.x || "x") + " →";
            const yl = sv("text", { x: X(lo) - 4, y: Y(hi) - 4, "text-anchor": "start" }); yl.textContent = "↑ " + (v.y || "y");
            grid.append(xl, yl);
            svg.append(grid, sv("g", { class: "pg-arrows" }), sv("g", { class: "pg-pts" }));
        }
        const ag = svg.querySelector(".pg-arrows");
        ag.replaceChildren();
        for (const { a, from, to } of arrows) {
            if (!isArr(from) || !isArr(to)) continue;
            const g = sv("g", { class: "pg-c-" + colorOf(a.color) });
            const x1 = X(from[0]), y1 = Y(from[1]), x2 = X(to[0]), y2 = Y(to[1]);
            const len = Math.hypot(x2 - x1, y2 - y1);
            if (len < 2) continue;
            const ux = (x2 - x1) / len, uy = (y2 - y1) / len, ex = x2 - ux * 8, ey = y2 - uy * 8;
            g.append(sv("line", { x1, y1, x2: ex, y2: ey, class: "pg-arrow" }));
            g.append(sv("path", { d: `M${x2},${y2} L${ex - uy * 5},${ey + ux * 5} L${ex + uy * 5},${ey - ux * 5}Z`, class: "pg-head" }));
            ag.append(g);
        }
        const pg = svg.querySelector(".pg-pts");
        const desc = [];
        pts.forEach(({ p, at }, i) => {
            const visible = !p.show || evaluate(parse(p.show), env);
            let g = pg.children[i];
            if (!g) {
                g = sv("g", { class: "pg-pt" });
                g.append(sv("circle", { r: p.size || 6, cx: 0, cy: 0 }), sv("text", { x: 9, y: -8 }));
                pg.append(g);
            }
            g.setAttribute("class", "pg-pt pg-c-" + colorOf(p.color) + (p.ghost ? " pg-ghost" : ""));
            g.style.display = visible && isArr(at) ? "" : "none";
            if (!visible || !isArr(at)) return;
            const lab = p.label ? show(evaluate(parse(p.label), env)) : "";
            g.lastChild.textContent = lab;
            if (p.dx != null) g.lastChild.setAttribute("x", p.dx);
            if (p.dy != null) g.lastChild.setAttribute("y", p.dy);
            if (p.anchor) g.lastChild.setAttribute("text-anchor", p.anchor);
            g.style.transform = `translate(${X(num(at[0]))}px,${Y(num(at[1]))}px)`;
            if (lab) desc.push(lab + " at " + show(at, 2));
        });
        svg.setAttribute("aria-label", (v.title ? v.title + ": " : "") + desc.join("; "));
        if (svg !== prev) box.replaceChildren(svg);
    }

    function cellText(x, v) {
        if (x === -Infinity && v.masked) return v.masked;
        if (typeof x !== "number") return show(x);
        return v.pct ? FN.pct(x, v.digits) : fmtNum(x, v.digits);
    }
    function heat(td, x, v, max) {
        if (!v.heat || typeof x !== "number" || !Number.isFinite(x)) { td.style.backgroundColor = ""; return; }
        const a = Math.max(0, Math.min(1, max ? Math.abs(x) / max : 0));
        td.style.backgroundColor = `color-mix(in srgb, var(--accent) ${Math.round(a * 70)}%, transparent)`;
        td.style.color = a > 0.55 ? "#fff" : "";
    }
    function matrixView(v, env, box) {
        const m = evaluate(parse(v.value), env);
        const M = mat(m) ? m : [m];
        const rows = v.rows || M.map((_, i) => String(i)), cols = v.cols || M[0].map((_, j) => String(j));
        const hl = v.highlight != null ? evaluate(parse(v.highlight), env) : -1;
        const masked = v.mask ? evaluate(parse(v.mask), env) : null;
        const flat = [].concat(...M).filter((x) => typeof x === "number" && Number.isFinite(x));
        const max = v.scale != null ? v.scale : Math.max(1e-9, ...flat.map(Math.abs));
        const tbl = el("table", "pg__tbl");
        const head = el("tr");
        head.append(el("th", "", v.corner || ""));
        cols.forEach((c) => head.append(el("th", "", c)));
        const th = el("thead"); th.append(head); tbl.append(th);
        const tb = el("tbody");
        M.forEach((r, i) => {
            const tr = el("tr", i === hl ? "pg-hl" : "");
            tr.append(el("th", "", rows[i] != null ? rows[i] : String(i)));
            (isArr(r) ? r : [r]).forEach((x, j) => {
                const off = masked && mat(masked) && !masked[i][j];
                const td = el("td", off || x === -Infinity ? "pg-m" : "", off ? v.masked || "masked" : cellText(x, v));
                if (!off) heat(td, x, v, max);
                tr.append(td);
            });
            tb.append(tr);
        });
        tbl.append(tb);
        const sc = el("div", "pg__scroll"); sc.append(tbl);
        box.replaceChildren(sc);
    }
    function tableView(v, env, box) {
        const tbl = el("table", "pg__tbl");
        if (v.head) { const tr = el("tr"); v.head.forEach((h) => tr.append(el("th", "", h))); const th = el("thead"); th.append(tr); tbl.append(th); }
        const tb = el("tbody");
        const hl = v.highlight != null ? evaluate(parse(v.highlight), env) : -1;
        (v.rows || []).forEach((r, i) => {
            const tr = el("tr", i === hl ? "pg-hl" : "");
            r.forEach((c, j) => {
                const val = evaluate(parse(c), env);
                tr.append(el(j === 0 ? "th" : "td", "", typeof val === "number" ? fmtNum(val, v.digits) : show(val, v.digits)));
            });
            tb.append(tr);
        });
        tbl.append(tb);
        const sc = el("div", "pg__scroll"); sc.append(tbl);
        box.replaceChildren(sc);
    }
    function barsView(v, env, box) {
        const vals = evaluate(parse(v.value), env);
        if (!isArr(vals)) throw new Error("bars need a vector");
        const labels = v.labels || vals.map((_, i) => String(i));
        const max = v.max != null ? v.max : Math.max(1e-9, ...vals.map((x) => Math.abs(num(x))));
        let g = box.firstChild && box.firstChild.classList && box.firstChild.classList.contains("pg__bars") ? box.firstChild : null;
        if (!g || g.childElementCount !== vals.length * 3) {
            g = el("div", "pg__bars pg-c-" + colorOf(v.color));
            vals.forEach((_, i) => { const b = el("div", "pg__bar"); b.append(el("i")); g.append(el("span", "", labels[i]), b, el("span", "pg__out")); });
            box.replaceChildren(g);
        }
        vals.forEach((x, i) => {
            const n = num(x);
            g.children[i * 3].textContent = labels[i];
            g.children[i * 3 + 1].firstChild.style.width = Math.max(0, Math.min(100, (Math.abs(n) / max) * 100)) + "%";
            g.children[i * 3 + 2].textContent = v.pct ? FN.pct(n, v.digits) : fmtNum(n, v.digits);
        });
        g.setAttribute("aria-label", labels.map((l, i) => l + " " + g.children[i * 3 + 2].textContent).join(", "));
        g.setAttribute("role", "img");
    }

    function build(pre, cfg) {
        if (!cfg || typeof cfg !== "object") throw new Error("the block must be a JSON object");
        const fig = el("figure", "pg");
        fig.dataset.pg = "1";
        if (cfg.title) fig.append(el("p", "pg__t", String(cfg.title)));
        if (cfg.hint) { const h = el("p", "pg__hint"); richText(h, cfg.hint, new Map()); fig.append(h); }
        const state = new Map();
        const ctl = el("div", "pg__ctl");
        let timer = 0;
        const stop = () => { if (timer) { clearInterval(timer); timer = 0; } };
        const updaters = [];
        for (const c of cfg.controls || []) {
            if (!c || !/^[A-Za-z_]\w*$/.test(c.id || "") || FN[c.id]) throw new Error("each control needs an id like 'w'");
            const box = el("div", "pg__c");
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
                state.set(c.id, Math.max(0, Math.min(opts.length - 1, +c.value || 0)));
                const seg = el("div", "pg__seg");
                seg.setAttribute("role", "group");
                seg.setAttribute("aria-label", String(c.label || c.id));
                const btns = opts.map((o, i) => {
                    const b = el("button", "", (c.type === "steps" ? i + 1 + ". " : "") + o);
                    b.type = "button";
                    b.addEventListener("click", () => { stop(); state.set(c.id, i); sync(); draw(); });
                    seg.append(b);
                    return b;
                });
                const sync = () => btns.forEach((b, i) => b.setAttribute("aria-pressed", String(i === state.get(c.id))));
                sync();
                updaters.push(sync);
                box.append(seg);
                if (c.type === "steps") {
                    const play = el("button", "pg__btn", "▶ Play");
                    play.type = "button";
                    play.addEventListener("click", () => {
                        stop();
                        state.set(c.id, 0); sync(); draw();
                        if (reduced()) { state.set(c.id, opts.length - 1); sync(); draw(); return; }
                        timer = setInterval(() => {
                            if (!fig.isConnected || state.get(c.id) >= opts.length - 1) return stop();
                            state.set(c.id, state.get(c.id) + 1); sync(); draw();
                        }, +c.ms || 1400);
                    });
                    box.append(play);
                }
            } else throw new Error("unknown control type '" + c.type + "'");
            ctl.append(box);
        }
        if (cfg.reset !== false && (cfg.controls || []).length) {
            const init = new Map(state);
            const r = el("button", "pg__btn", "Reset");
            r.type = "button";
            r.addEventListener("click", () => { stop(); init.forEach((v, k) => state.set(k, v)); updaters.forEach((u) => u()); draw(); });
            ctl.append(r);
        }
        if (ctl.childElementCount) fig.append(ctl);
        // Named values, worked out in order; each may use the controls and the ones above it
        const lets = Object.entries(cfg.let || {}).map(([k, src]) => {
            if (!/^[A-Za-z_]\w*$/.test(k) || FN[k]) throw new Error("bad name '" + k + "'");
            return [k, parse(src)];
        });
        const views = el("div", "pg__views");
        const vs = (cfg.views || []).map((v) => {
            const wrap = el("div", "pg__v" + (v.wide ? " pg__v--wide" : ""));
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
        function draw() {
            const env = new Map(state);
            try {
                for (const [k, e] of lets) env.set(k, evaluate(e, env));
                for (const x of vs) {
                    const on = !x.show || evaluate(x.show, env);
                    x.wrap.hidden = !on;
                    if (!on) continue;
                    const v = x.v;
                    if (v.type === "plot") plotView(v, env, x.body, x.body.firstChild);
                    else if (v.type === "matrix") matrixView(v, env, x.body);
                    else if (v.type === "table") tableView(v, env, x.body);
                    else if (v.type === "bars") barsView(v, env, x.body);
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
        }
        draw();
        pre.replaceWith(fig);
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
