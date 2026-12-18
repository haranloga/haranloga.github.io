// The code runner's JavaScript and TypeScript worker (classic worker). Each test runs the whole solution again in a
// fresh function, so one test can't change the next. TypeScript is turned into JavaScript by Sucrase (MIT,
// /vendor/sucrase/), loaded the first time it is needed. A run that never ends is stopped by the page, which ends
// this worker and starts a new one.
"use strict";
const SUCRASE = new URL("../sucrase/sucrase.js", self.location).href;
const CACHE = "coderun-js-1";
const MAX_OUT = 20000;
let tsReady = null;
// Sucrase from this worker's own copy when it has one (offline), else the network (then kept)
const loadTs = () => tsReady || (tsReady = (async () => {
    let text = null, c = null;
    try { c = self.caches ? await caches.open(CACHE) : null; const hit = c && await c.match(SUCRASE); if (hit) text = await hit.text(); } catch (e) { /* no cache */ }
    if (text == null) {
        const r = await fetch(SUCRASE, { credentials: "same-origin" });
        if (!r.ok) throw new Error("net");
        text = await r.text();
        if (c) c.put(SUCRASE, new Response(text, { headers: { "Content-Type": "text/javascript" } })).catch(() => {});
    }
    const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    try { importScripts(url); } finally { URL.revokeObjectURL(url); }
    if (typeof self.sucraseTransform !== "function") throw new Error("TypeScript could not load");
})().catch((e) => { tsReady = null; throw e; }));

// ── Linked lists and trees, as LeetCode writes them ──
const PRELUDE = [
    "class ListNode { constructor(val, next) { this.val = val === undefined ? 0 : val; this.next = next === undefined ? null : next; } }",
    "class TreeNode { constructor(val, left, right) { this.val = val === undefined ? 0 : val; this.left = left === undefined ? null : left; this.right = right === undefined ? null : right; } }",
];
const isList = (v) => v && typeof v === "object" && "val" in v && "next" in v && !Array.isArray(v);
const isTree = (v) => v && typeof v === "object" && "val" in v && "left" in v && "right" in v && !Array.isArray(v);
const listOf = (n) => { const out = []; const seen = new Set(); while (n && out.length < 10000) { if (seen.has(n)) { out.push("(cycle)"); break; } seen.add(n); out.push(n.val); n = n.next; } return out; };
const treeOf = (r) => {
    const out = [], q = [r];
    let i = 0;
    while (i < q.length && out.length < 20000) { const n = q[i++]; if (!n) { out.push(null); continue; } out.push(n.val); q.push(n.left, n.right); }
    while (out.length && out[out.length - 1] === null) out.pop();
    return out;
};
const buildList = (vals, L) => { let h = null; for (let i = vals.length - 1; i >= 0; i--) h = new L(vals[i], h); return h; };
const buildTree = (vals, T) => {
    if (!vals.length || vals[0] == null) return null;
    const root = new T(vals[0]), q = [root];
    let i = 1;
    while (q.length && i < vals.length) {
        const n = q.shift();
        if (i < vals.length && vals[i] != null) { n.left = new T(vals[i]); q.push(n.left); }
        i++;
        if (i < vals.length && vals[i] != null) { n.right = new T(vals[i]); q.push(n.right); }
        i++;
    }
    return root;
};
// Plain data to compare and show: lists and trees become arrays, Maps and Sets become arrays or objects
const plain = (v, d = 0) => {
    if (d > 40) return "…";
    if (isList(v)) return listOf(v);
    if (isTree(v)) return treeOf(v);
    if (Array.isArray(v) || ArrayBuffer.isView(v)) return Array.from(v, (x) => plain(x, d + 1));
    if (v instanceof Set) return [...v].map((x) => plain(x, d + 1));
    if (v instanceof Map) return Object.fromEntries([...v].map(([k, x]) => [String(k), plain(x, d + 1)]));
    if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v).slice(0, 200)) o[k] = plain(v[k], d + 1); return o; }
    return v;
};
const same = (a, b) => {
    if (typeof a === "number" && typeof b === "number") return a === b || (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
    if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
        const ka = Object.keys(a), kb = Object.keys(b);
        return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k]));
    }
    return a === b || (a == null && b == null);
};
const sortKey = (v) => JSON.stringify(v);
const canon = (v) => (Array.isArray(v) ? v.map(canon).sort((x, y) => (sortKey(x) < sortKey(y) ? -1 : sortKey(x) > sortKey(y) ? 1 : 0)) : v);
// Short text for a value, like a console would print it
const show = (v, n = 300) => {
    let s;
    if (v === undefined) s = "undefined";
    else if (typeof v === "string") s = JSON.stringify(v);
    else if (typeof v === "bigint") s = v + "n";
    else if (typeof v === "function") s = "[function " + (v.name || "anonymous") + "]";
    else if (typeof v === "number" && !Number.isFinite(v)) s = String(v);
    else { try { s = JSON.stringify(v, (k, x) => (typeof x === "bigint" ? x + "n" : x === undefined ? null : typeof x === "number" && !Number.isFinite(x) ? String(x) : x)); } catch (e) { s = String(v); } }
    if (s === undefined) s = String(v);
    return s.length > n ? s.slice(0, n) + "…" : s;
};
const fmt = (v) => (typeof v === "string" ? v : show(plain(v), 2000));

// ── Reading a test line: earlier statements; the call; the expected value after == or === ──
// Top-level positions only (outside brackets, strings, template literals and comments)
function scan(src, at) {
    const out = [];
    let depth = 0;
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (c === '"' || c === "'" || c === "`") { const q = c; i++; while (i < src.length && src[i] !== q) { if (src[i] === "\\") i++; i++; } continue; }
        if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
        if (c === "/" && src[i + 1] === "*") { i = src.indexOf("*/", i + 2); if (i < 0) break; i++; continue; }
        if ("([{".includes(c)) depth++;
        else if (")]}".includes(c)) depth--;
        else if (depth === 0) { const r = at(src, i); if (r) { out.push([i, r]); i += r - 1; } }
    }
    return out;
}
// A test line without its comment at the end ("f(1) == 2 // edge case")
function noComment(src) {
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (c === '"' || c === "'" || c === "`") { const q = c; i++; while (i < src.length && src[i] !== q) { if (src[i] === "\\") i++; i++; } continue; }
        if (c === "/" && src[i + 1] === "/") return src.slice(0, i);
    }
    return src;
}
function splitTest(line) {
    let src = noComment(line).trim().replace(/;\s*$/, "");
    src = src.replace(/^assert\s*\(([\s\S]*)\)$/, "$1").replace(/^assert\s+/, "");
    const semis = scan(src, (s, i) => (s[i] === ";" ? 1 : 0)).map((x) => x[0]);
    let pre = "";
    if (semis.length) { const k = semis[semis.length - 1]; pre = src.slice(0, k + 1); src = src.slice(k + 1).trim(); }
    const eqs = scan(src, (s, i) => {
        if (s[i] !== "=" || s[i + 1] !== "=") return 0;
        if (i > 0 && "!=<>".includes(s[i - 1])) return 0;
        return s[i + 2] === "=" ? 3 : 2;
    });
    let call = src, expect = null;
    if (eqs.length === 1) { call = src.slice(0, eqs[0][0]).trim(); expect = src.slice(eqs[0][0] + eqs[0][1]).trim(); }
    // f(args) or obj.method(args): the callee and the argument list, so arguments can be turned into lists and trees
    let callee = null, args = null, obj = null, meth = null;
    if (/\)$/.test(call)) {
        let depth = 0, open = -1;
        for (let i = call.length - 1; i >= 0; i--) {
            const c = call[i];
            if (c === ")" || c === "]" || c === "}") depth++;
            else if (c === "(" || c === "[" || c === "{") { depth--; if (depth === 0) { open = i; break; } }
        }
        if (open > 0) {
            callee = call.slice(0, open).trim();
            args = call.slice(open + 1, -1);
            if (!/^[\w$.\s()]+$/.test(callee) || /^(new|typeof|await)\b/.test(callee) && !/\./.test(callee)) callee = null;
            else {
                const dots = scan(callee, (s, i) => (s[i] === "." ? 1 : 0)).map((x) => x[0]);
                if (dots.length) { const d = dots[dots.length - 1]; obj = callee.slice(0, d).trim(); meth = callee.slice(d + 1).trim(); if (!/^[A-Za-z_$][\w$]*$/.test(meth)) { obj = meth = null; callee = null; } }
            }
        }
    }
    return { pre, call, expect, callee, args, obj, meth };
}

// ── Running ──
let base = -1; // where line 1 of a new Function body shows in an error's stack
const lineOf = (e) => {
    const st = String((e && e.stack) || "");
    const m = /, <anonymous>:(\d+):(\d+)\)/.exec(st) || /<anonymous>:(\d+):(\d+)/.exec(st) || /> (?:Function|eval):(\d+):(\d+)/.exec(st);
    return m ? +m[1] : 0;
};
const probe = () => { if (base < 0) { try { new Function("throw new Error('probe')")(); } catch (e) { base = lineOf(e) || 3; } } return base; };
const names = (code) => {
    const set = new Set();
    const re = /\b(?:function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:const|let|var|class)\s+([A-Za-z_$][\w$]*))/g;
    let m;
    while ((m = re.exec(code))) set.add(m[1] || m[2]);
    return set;
};
const topFns = (code) => {
    const out = [];
    const re = /^(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|^(?:export\s+)?(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/gm;
    let m;
    while ((m = re.exec(code))) out.push(m[1] || m[2]);
    return out;
};
const methodsOf = (code, cls) => {
    const at = code.search(new RegExp("\\bclass\\s+" + cls + "\\b"));
    if (at < 0) return [];
    const body = code.slice(code.indexOf("{", at) + 1);
    const out = [];
    let depth = 0, line = "";
    for (const ch of body) {
        if (ch === "{") { if (depth === 0) { const m = /(?:^|[\s;}])(?:static\s+)?(?:async\s+)?\*?\s*([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*$/.exec(line); if (m && !/^(constructor|if|for|while|switch|catch|function)$/.test(m[1])) out.push(m[1]); } depth++; line = ""; }
        else if (ch === "}") { if (depth === 0) break; depth--; line = ""; }
        else if (depth === 0) line += ch;
    }
    return out;
};

let out = "";
const pr = (...a) => { if (out.length < MAX_OUT) out += a.map(fmt).join(" ") + "\n"; };
const fakeConsole = { log: pr, info: pr, warn: pr, error: pr, debug: pr, trace: pr, dir: (v) => pr(v), table: (v) => pr(v), assert: (c, ...a) => { if (!c) pr("Assertion failed:", ...a); }, time() {}, timeEnd() {}, group: pr, groupEnd() {}, clear() {}, count() {} };

function errInfo(e, pl, n) {
    const msg = (e && e.name ? e.name + ": " + e.message : String(e)).slice(0, 400);
    let line = 0, where = "";
    const l = lineOf(e);
    if (l) { const ln = l - probe() + 1 - pl; if (ln >= 1 && ln <= n) { line = ln; where = "code"; } else where = "test"; }
    if (e instanceof RangeError && /call stack/i.test(e.message)) return { line, where, msg: "RangeError: the function called itself too many times (no base case, or the input is too deep)" };
    return { line, where, msg };
}

async function runOne(code, test, anyOrder, kinds) {
    const res = { ok: null, got: null, exp: null, out: "", ms: 0, err: null, note: "" };
    out = "";
    const decl = names(code);
    const pre = PRELUDE.filter((p) => !decl.has(/class (\w+)/.exec(p)[1]));
    const pl = pre.length;
    let t = null;
    if (test != null) {
        try { t = splitTest(test); } catch (e) { res.err = { line: 0, where: "test", msg: "This test line can't be read" }; res.ok = false; return res; }
    }
    // A test that calls a name the code doesn't define: Solution's method of that name, or the one function written
    let alias = "";
    if (t) {
        const want = new Set();
        const re = /(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g;
        let m;
        const testSrc = t.pre + " " + t.call + " " + (t.expect || "");
        while ((m = re.exec(testSrc))) want.add(m[2]);
        const meths = methodsOf(code, "Solution"), fns = topFns(code);
        for (const w of want) {
            if (decl.has(w) || w in self || /^(new|typeof|Math|Number|String|Array|Object|JSON|Set|Map|BigInt|parseInt|parseFloat|ListNode|TreeNode|console)$/.test(w)) continue;
            if (decl.has("Solution") && meths.includes(w)) alias += "const " + w + " = (...a) => new Solution()." + w + "(...a);\n";
            else if (decl.has("Solution") && meths.length === 1) alias += "const " + w + " = (...a) => new Solution()." + meths[0] + "(...a);\n";
            else if (!decl.has("Solution") && fns.length === 1) alias += "const " + w + " = " + fns[0] + ";\n";
        }
    }
    const aliasNames = new Set();
    alias.replace(/const (\w+) =/g, (_, n) => aliasNames.add(n));
    // the parameters' kinds (from TypeScript types or JSDoc), so [1,2,3] becomes a linked list where the code wants one
    const kindsFor = (name) => (kinds && kinds[name]) || null;
    const body = pre.join("\n") + "\n" + code + "\n;" + alias +
        "return async (__t) => {\n" +
        (t ? t.pre + "\n" : "") +
        (t ? "const __call = () => (" + (t.callee && t.obj ? "(() => { const __o = (" + t.obj + "); return __t.conv(__o && __o.constructor ? __o.constructor.name : '', " + JSON.stringify(t.meth) + ", [" + t.args + "], ListNode, TreeNode).then((__a) => __o[" + JSON.stringify(t.meth) + "](...__a)); })()" : t.callee ? "__t.conv('', " + JSON.stringify(t.callee) + ", [" + t.args + "], ListNode, TreeNode).then((__a) => (" + t.callee + ")(...__a))" : "(" + t.call + ")") + ");\n" : "const __call = () => undefined;\n") +
        "const __exp = () => (" + (t && t.expect ? t.expect : "undefined") + ");\n" +
        "return { call: __call, exp: __exp, L: ListNode, T: TreeNode };\n};";
    let fn;
    try {
        fn = new Function("console", "print", body);
    } catch (e) {
        res.err = { line: 0, where: "code", msg: (e.name || "SyntaxError") + ": " + e.message, syntax: 1 };
        res.ok = false;
        return res;
    }
    let lastArgs = null;
    const conv = async (cls, name, args, L, T) => {
        const k = kindsFor(name) || kindsFor((cls ? cls + "." : "") + name) || [];
        return (lastArgs = args.map((a, i) => {
            const want = k[i];
            if (!Array.isArray(a)) return a;
            if (want === "list") return buildList(a, L);
            if (want === "tree") return buildTree(a, T);
            if (want === "lists") return a.map((x) => (Array.isArray(x) ? buildList(x, L) : x));
            return a;
        }));
    };
    const t0 = performance.now();
    try {
        const run = await fn(fakeConsole, pr);
        const h = await run({ conv });
        let got;
        if (t) got = await h.call();
        // the first argument as passed, to check a solution that changes it in place (and returns nothing)
        const first = lastArgs ? lastArgs[0] : undefined;
        res.ms = Math.round((performance.now() - t0) * 100) / 100;
        if (t) {
            const exp = t.expect != null ? await h.exp() : undefined;
            let pg = plain(got);
            const pe = plain(exp);
            // an empty linked list or tree comes back as null, which LeetCode writes as []
            if (pg == null && Array.isArray(pe) && pe.length === 0) pg = [];
            res.got = show(pg);
            if (t.expect != null) {
                if (got === undefined && pe !== undefined && first !== undefined) { pg = plain(first); res.got = show(pg); res.note = "inplace"; }
                let ok = same(pg, pe);
                if (!ok && anyOrder) ok = same(canon(pg), canon(pe));
                res.ok = !!ok;
                res.exp = show(pe);
            }
        }
    } catch (e) {
        res.ms = Math.round((performance.now() - t0) * 100) / 100;
        res.err = errInfo(e, pl, code.split("\n").length);
        res.ok = false;
    }
    res.out = out.length > MAX_OUT ? out.slice(0, MAX_OUT) + "\n… (more output was cut)" : out;
    return res;
}

self.onmessage = async (ev) => {
    const m = ev.data || {};
    try {
        // module syntax has no place in one function: "export function f" runs as "function f"
        let code = String(m.code || "").replace(/^(\s*)export\s+(?:default\s+)?(?=(?:async\s+)?(?:function|class|const|let|var|abstract|interface|type|enum)\b)/gm, "$1");
        let line = m.line == null ? null : String(m.line);
        if (m.lang === "typescript") {
            await loadTs();
            try { code = self.sucraseTransform(code); } catch (e) { self.postMessage({ id: m.id, ok: true, data: { ok: false, err: { line: (e && e.loc && e.loc.line) || 0, where: "code", msg: "SyntaxError: " + String(e.message || e).replace(/\s*\(\d+:\d+\)$/, ""), syntax: 1 }, out: "" } }); return; }
            if (line != null) { try { line = self.sucraseTransform(line).trim(); } catch (e) { /* plain JavaScript test */ } }
        }
        let data;
        if (m.op === "warm") data = null;
        else if (m.op === "file") data = Object.assign(await runOne(code, null, false, m.kinds), { note: "file" });
        else data = await runOne(code, line, !!m.anyOrder, m.kinds);
        self.postMessage({ id: m.id, ok: true, data });
    } catch (e) {
        self.postMessage({ id: m.id, ok: false, error: String(e && e.message) === "net" ? "net" : "fail", msg: String((e && e.message) || e).slice(0, 600) });
    }
};
