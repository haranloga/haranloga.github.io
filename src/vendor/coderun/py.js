// The code runner's Python worker (module worker). Loads Pyodide (CPython 3.14 for WebAssembly, MPL-2.0, files in
// /vendor/pyodide/) once, keeps its own copy of the files in Cache Storage so later starts and offline use need no
// download, and answers {id, op, ...} messages from vendor/coderun/ui.js with JSON text from the harness below.
// A run that never ends can't be interrupted here (that needs SharedArrayBuffer, which GitHub Pages can't turn on):
// the page ends this worker and starts a new one.
const VER = "314.0.8";
const BASE = new URL("../pyodide/v" + VER + "/", self.location).href;
const CACHE = "coderun-pyodide-" + VER; // never "locked-...": sw.js deletes those
const realFetch = self.fetch.bind(self);
const SIZES = { "pyodide.asm.wasm.gz": 3542444, "python_stdlib.zip": 2545550, "pyodide-lock.json": 119077, "pyodide.asm.mjs": 1250259, "pyodide.mjs": 17721 };
const TOTAL = Object.values(SIZES).reduce((a, b) => a + b, 0);
const got = {};
let lastTell = 0;
const tell = (force) => {
    const now = Date.now();
    if (!force && now - lastTell < 120) return;
    lastTell = now;
    const n = Object.values(got).reduce((a, b) => a + b, 0);
    self.postMessage({ type: "status", stage: "download", loaded: Math.min(n, TOTAL), total: TOTAL });
};
let cacheP = null;
const cache = () => cacheP || (cacheP = (self.caches ? caches.open(CACHE) : Promise.reject(new Error("no cache"))).catch(() => null));
// One file, from this worker's own copy when it has one, else the network (then kept). Counts the bytes as they come.
async function file(name) {
    const url = BASE + name;
    const c = await cache();
    let r = c ? await c.match(url).catch(() => null) : null;
    const fromNet = !r;
    if (!r) {
        r = await realFetch(url, { credentials: "same-origin" });
        if (!r.ok) throw new Error("Couldn't download " + name + " (" + r.status + ")");
    }
    const parts = [];
    let n = 0;
    if (r.body && r.body.getReader) {
        const rd = r.body.getReader();
        for (;;) {
            const { done, value } = await rd.read();
            if (done) break;
            parts.push(value); n += value.length; got[name] = n; tell();
        }
    } else { const b = new Uint8Array(await r.arrayBuffer()); parts.push(b); n = b.length; }
    got[name] = Math.max(n, SIZES[name] || 0); tell(true);
    const bytes = new Uint8Array(n);
    let at = 0;
    for (const p of parts) { bytes.set(p, at); at += p.length; }
    if (fromNet && c) c.put(url, new Response(bytes, { headers: { "Content-Type": r.headers.get("Content-Type") || "application/octet-stream" } })).catch(() => {});
    return bytes;
}
async function gunzip(bytes) {
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes; // the server already unpacked it
    const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(s).arrayBuffer());
}
// Pyodide asks for its wasm, standard library and lock file with fetch(): answered from the copy above
self.fetch = async (input, init) => {
    const u = String(input && input.url ? input.url : input);
    if (u.startsWith(BASE)) {
        const name = u.slice(BASE.length).split(/[?#]/)[0];
        if (name === "pyodide.asm.wasm") return new Response(await gunzip(await file("pyodide.asm.wasm.gz")), { headers: { "Content-Type": "application/wasm" } });
        if (name === "python_stdlib.zip" || name === "pyodide-lock.json") return new Response(await file(name), { headers: { "Content-Type": name.endsWith(".json") ? "application/json" : "application/zip" } });
    }
    return realFetch(input, init);
};
// A script module: the usual import (quick, uses the browser's cache), else this worker's own copy (offline)
async function mod(name) {
    try {
        const c = await cache();
        const hit = c ? await c.match(BASE + name).catch(() => null) : null;
        if (hit) {
            got[name] = SIZES[name]; tell();
            const url = URL.createObjectURL(new Blob([await hit.arrayBuffer()], { type: "text/javascript" }));
            try { return await import(url); } finally { URL.revokeObjectURL(url); }
        }
    } catch (e) { /* fall through to the network */ }
    const m = await import(BASE + name);
    got[name] = SIZES[name]; tell();
    // keep a copy for next time (and offline)
    cache().then((c) => c && realFetch(BASE + name).then((r) => r.ok && c.put(BASE + name, r))).catch(() => {});
    return m;
}
let py = null, api = null, loading = null;
async function boot() {
    tell(true);
    const [{ loadPyodide }, asm] = await Promise.all([mod("pyodide.mjs"), mod("pyodide.asm.mjs")]);
    self.postMessage({ type: "status", stage: "start" });
    py = await loadPyodide({ indexURL: BASE, createPyodideModule: asm.default, stdout: () => {}, stderr: () => {}, fullStdLib: false });
    py.runPython(HARNESS);
    const g = py.globals;
    api = { check: g.get("api_check"), run: g.get("api_run"), trace: g.get("api_trace"), file: g.get("api_file"), names: g.get("api_names") };
    self.postMessage({ type: "status", stage: "ready" });
}
const ready = () => loading || (loading = boot().catch((e) => { loading = null; throw e; }));
self.onmessage = async (ev) => {
    const m = ev.data || {};
    try {
        await ready();
        let out = null;
        if (m.op === "warm") out = "null";
        else if (m.op === "check") out = api.check(m.code);
        else if (m.op === "names") out = api.names(m.code);
        else if (m.op === "file") out = api.file(m.code);
        else if (m.op === "run") out = api.run(m.code, m.line, !!m.anyOrder);
        else if (m.op === "trace") out = api.trace(m.code, m.line || "", m.max || 3000);
        self.postMessage({ id: m.id, ok: true, data: JSON.parse(out) });
    } catch (e) {
        const msg = String((e && e.message) || e);
        // Python itself broke (it can't go on after this): the page ends this worker and the next run starts afresh
        const dead = !!(e && e.pyodide_fatal_error) || /Maximum call stack size exceeded|fatal error/i.test(msg);
        self.postMessage({ id: m.id, ok: false, error: dead ? "crash" : /fetch|download|network|Load failed|import/i.test(msg) && !py ? "net" : "fail", msg: msg.slice(0, 600) });
    }
};

// The harness itself (Python)
const HARNESS = String.raw`# The code runner's Python side: runs a solution against test lines and records a line by line trace.
# Everything here runs inside a Web Worker (Pyodide); results go back as JSON text.
import sys, io, ast, json, time, math, traceback, builtins, linecache, types, gc

PRELUDE = (
    "from typing import *\n"
    "import collections, heapq, bisect, math, itertools, functools, string, re, random, operator, sys\n"
    "from collections import *\nfrom heapq import *\nfrom bisect import *\nfrom itertools import *\n"
    "from functools import *\nfrom math import inf, gcd, sqrt, ceil, floor, log2, comb, perm, isqrt\n"
)
MAX_OUT = 20000
SRC = "<solution>"
TST = "<test>"


class CapOut(io.StringIO):
    """Printed output, kept only up to a little past MAX_OUT: a loop that prints forever would otherwise fill the
    memory before the page ends the worker."""

    def write(self, s):
        room = MAX_OUT + 1000 - self.tell()
        if room <= 0:
            return len(s)
        return super().write(s if len(s) <= room else s[:room]) and len(s)


# Nodes and the solution's own objects are kept here until the run ends, then freed one at a
# time by teardown(): Pyodide can't free a long chain in one go (see teardown).
HOLD = []
HOLD_MAX = 300000


def hold(o):
    if len(HOLD) < HOLD_MAX:
        HOLD.append(o)
    return o


def held_new(c, *a, **k):
    if (a or k) and c.__init__ is object.__init__:
        raise TypeError(c.__name__ + "() takes no arguments")
    return hold(object.__new__(c))


class ListNode:
    def __init__(self, val=0, next=None):
        hold(self)
        self.val = val
        self.next = next

    def __eq__(self, other):
        if isinstance(other, ListNode):
            return list_of(self) == list_of(other)
        if isinstance(other, list):
            return list_of(self) == other
        return NotImplemented

    __hash__ = object.__hash__

    def __repr__(self):
        return "ListNode" + short(list_of(self, 50))


class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        hold(self)
        self.val = val
        self.left = left
        self.right = right

    def __eq__(self, other):
        if isinstance(other, TreeNode):
            return tree_of(self) == tree_of(other)
        if isinstance(other, list):
            return tree_of(self) == other
        return NotImplemented

    __hash__ = object.__hash__

    def __repr__(self):
        return "TreeNode" + short(tree_of(self, 50))


def list_of(node, cap=10000):
    out, seen = [], set()
    while node is not None and len(out) < cap:
        if id(node) in seen:
            out.append("...cycle")
            break
        seen.add(id(node))
        out.append(node.val)
        node = node.next
    return out


def tree_of(root, cap=10000):
    out, q, i = [], [root], 0
    while i < len(q) and len(out) < cap:
        n = q[i]
        i += 1
        if n is None:
            out.append(None)
            continue
        out.append(n.val)
        q.append(n.left)
        q.append(n.right)
    while out and out[-1] is None:
        out.pop()
    return out


def build_list(vals):
    head = cur = None
    for v in vals:
        n = ListNode(v)
        if head is None:
            head = cur = n
        else:
            cur.next = n
            cur = n
    return head


def build_tree(vals):
    if not vals or vals[0] is None:
        return None
    root = TreeNode(vals[0])
    q, i = [root], 1
    for node in q:
        if i >= len(vals):
            break
        if i < len(vals) and vals[i] is not None:
            node.left = TreeNode(vals[i])
            q.append(node.left)
        i += 1
        if i < len(vals) and vals[i] is not None:
            node.right = TreeNode(vals[i])
            q.append(node.right)
        i += 1
    return root


def plain(v, depth=0):
    """A value as plain data, for comparing and showing: nodes become lists."""
    if depth > 40:
        return v
    if isinstance(v, ListNode):
        return list_of(v)
    if isinstance(v, TreeNode):
        return tree_of(v)
    if isinstance(v, tuple):
        return [plain(x, depth + 1) for x in v]
    if isinstance(v, list):
        return [plain(x, depth + 1) for x in v]
    return v


def same(a, b, depth=0):
    if depth > 60:
        return a == b
    if isinstance(a, bool) or isinstance(b, bool):
        return a == b and type(a) == type(b) if (isinstance(a, bool) and isinstance(b, bool)) else a == b
    if isinstance(a, float) or isinstance(b, float):
        if isinstance(a, (int, float)) and isinstance(b, (int, float)):
            if math.isnan(a) and math.isnan(b):
                return True
            return math.isclose(a, b, rel_tol=1e-6, abs_tol=1e-6)
        return False
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        return len(a) == len(b) and all(same(x, y, depth + 1) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same(a[k], b[k], depth + 1) for k in a)
    try:
        return bool(a == b)
    except Exception:
        return False


def canon(v):
    """Lists in a fixed order, at every level, for answers that may come in any order."""
    if isinstance(v, (list, tuple)):
        items = [canon(x) for x in v]
        try:
            return sorted(items, key=lambda x: (repr(type(x)), x))
        except TypeError:
            return sorted(items, key=repr)
    return v


def short(v, n=80):
    try:
        if isinstance(v, str):
            s = repr(v)
        elif isinstance(v, (list, tuple, set, frozenset, dict)) or type(v).__name__ == "deque":
            s = clip_repr(v, n)
        else:
            s = repr(v)
    except Exception as e:
        s = "<" + type(v).__name__ + ">"
    if len(s) > n:
        s = s[: n - 1] + "…"
    return s


def clip_repr(v, n, depth=0):
    """A repr that stops early: big lists and dicts are cut, never walked whole."""
    if depth > 4:
        return "…"
    budget = n
    if isinstance(v, dict):
        parts, used = [], 2
        for k in v:
            p = short_inner(k, depth) + ": " + short_inner(v[k], depth)
            parts.append(p)
            used += len(p) + 2
            if used > budget:
                parts.append("…")
                break
        return "{" + ", ".join(parts) + "}"
    if isinstance(v, (set, frozenset)):
        if not v:
            return "set()"
        parts, used = [], 2
        for k in v:
            p = short_inner(k, depth)
            parts.append(p)
            used += len(p) + 2
            if used > budget:
                parts.append("…")
                break
        return "{" + ", ".join(parts) + "}"
    open_, close = ("(", ")") if isinstance(v, tuple) else ("[", "]")
    parts, used = [], 2
    for x in v:
        p = short_inner(x, depth)
        parts.append(p)
        used += len(p) + 2
        if used > budget:
            parts.append("…")
            break
    body = ", ".join(parts)
    if isinstance(v, tuple) and len(v) == 1:
        body += ","
    s = open_ + body + close
    if type(v).__name__ == "deque":
        s = "deque(" + s + ")"
    return s


def short_inner(x, depth):
    if isinstance(x, (list, tuple, dict, set, frozenset)) or type(x).__name__ == "deque":
        return clip_repr(x, 60, depth + 1)
    if isinstance(x, (ListNode, TreeNode)):
        return repr(x)
    try:
        s = repr(x)
    except Exception:
        s = "<" + type(x).__name__ + ">"
    return s if len(s) <= 40 else s[:39] + "…"


def shape(v):
    """What the step view can draw: a row of cells, a grid or a table of keys."""
    try:
        if isinstance(v, (list, tuple)) or type(v).__name__ == "deque":
            items = list(v) if len(v) <= 60 else None
            if items is None:
                return None
            if items and all(isinstance(r, list) for r in items) and len(items) <= 14 and all(len(r) <= 16 for r in items) and any(items):
                if all(not isinstance(c, (list, dict, set, tuple)) for r in items for c in r):
                    return {"g": [[short_inner(c, 9)[:12] for c in r] for r in items]}
            if all(not isinstance(c, (list, dict, set)) for c in items):
                return {"a": [short_inner(c, 9)[:16] for c in items]}
        if isinstance(v, dict) and len(v) <= 24:
            return {"m": [[short_inner(k, 9)[:20], short_inner(x, 9)[:30]] for k, x in v.items()]}
        if isinstance(v, ListNode):
            return {"l": [short_inner(c, 9)[:12] for c in list_of(v, 30)]}
    except Exception:
        return None
    return None


def kind_of(ann):
    s = ann if isinstance(ann, str) else repr(ann)
    if "ListNode" in s:
        return "L"
    if "TreeNode" in s:
        return "T"
    return ""


LIST_NAMES = {"head", "l1", "l2", "list1", "list2", "headA", "headB"}
TREE_NAMES = {"root", "root1", "root2", "subRoot"}


def convert_args(fn, args):
    """Lists in the test become ListNode or TreeNode where the solution asks for one (LeetCode style)."""
    try:
        import inspect
        params = list(inspect.signature(fn).parameters.values())
    except (TypeError, ValueError):
        return args
    out = []
    for i, a in enumerate(args):
        p = params[i] if i < len(params) else None
        k = ""
        if p is not None:
            if p.annotation is not p.empty:
                k = kind_of(p.annotation)
            elif p.name in LIST_NAMES:
                k = "L"
            elif p.name in TREE_NAMES:
                k = "T"
        if k and isinstance(a, list):
            build = build_list if k == "L" else build_tree
            if a and all(isinstance(x, list) for x in a) and k == "L":
                a = [build_list(x) for x in a]
            else:
                a = build(a)
        out.append(a)
    return out


def ret_kind(fn):
    try:
        import inspect
        r = inspect.signature(fn).return_annotation
        return "" if r is inspect.Signature.empty else kind_of(r)
    except (TypeError, ValueError):
        return ""


def wrap(fn):
    def call(*args, **kw):
        return fn(*convert_args(fn, list(args)), **kw)
    call.__wrapped_target__ = fn
    return call


def no_input(*a, **k):
    raise RuntimeError("input() can't be used here: pass the values to your function in a test instead")


def new_ns():
    return {"__name__": "__main__", "__builtins__": builtins, "ListNode": ListNode, "TreeNode": TreeNode, "input": no_input}


def teardown():
    """Free the solution's objects one at a time. Freeing a long linked list or a deep tree
    in one go recurses once per node, which overflows the WebAssembly stack from about
    5,000 nodes and leaves Python unusable. Emptying every object's attributes while a list
    still holds them all, then dropping the list, frees each node on its own."""
    keep = []
    for o in gc.get_objects():
        t = type(o)
        if t is ListNode or t is TreeNode or (t.__module__ == "__main__" and t not in OWN_TYPES and not isinstance(o, type)):
            keep.append(o)
    for o in keep:
        try:
            d = getattr(o, "__dict__", None)
            if type(d) is dict:
                d.clear()
            for c in type(o).__mro__:
                sl = vars(c).get("__slots__", ())
                for n in ((sl,) if isinstance(sl, str) else sl):
                    if n not in ("__dict__", "__weakref__"):
                        try:
                            object.__delattr__(o, n)
                        except Exception:
                            pass
        except Exception:
            pass
    keep.clear()
    HOLD.clear()


def hold_classes(ns, base):
    """The solution's own classes keep their objects in HOLD too, so a long chain of them that
    the solution lets go of halfway is freed only by teardown()."""
    todo = [v for k, v in ns.items() if k not in base and isinstance(v, type)]
    seen = set()
    while todo:
        t = todo.pop()
        if id(t) in seen or t.__module__ != "__main__" or t in OWN_TYPES:
            continue
        seen.add(id(t))
        todo.extend(v for v in vars(t).values() if isinstance(v, type))
        if t.__new__ is object.__new__:
            try:
                t.__new__ = held_new
            except (TypeError, AttributeError):
                pass


def fresh_ns(code):
    ns = new_ns()
    exec(compile(PRELUDE, "<prelude>", "exec"), ns)
    base = set(ns)
    linecache.cache[SRC] = (len(code), None, code.splitlines(True), SRC)
    try:
        exec(compile(code, SRC, "exec"), ns)
    except BaseException:
        teardown()
        raise
    hold_classes(ns, base)
    return ns, base


def user_functions(ns, base):
    return [k for k, v in ns.items() if k not in base and isinstance(v, types.FunctionType) and getattr(v, "__code__", None) and v.__code__.co_filename == SRC and not k.startswith("_")]


def bind_names(ns, base, names):
    """Names the test calls: Solution's methods (a fresh Solution for each test), or the one function written."""
    sol = ns.get("Solution")
    inst = None
    meths = []
    if isinstance(sol, type):
        meths = [k for k, v in vars(sol).items() if callable(v) and not k.startswith("_")]
        if meths:
            try:
                inst = sol()
            except Exception:
                inst = None
    if inst is not None:
        for m in meths:
            if m not in ns or m in base:
                ns[m] = wrap(getattr(inst, m))
    fns = user_functions(ns, base)
    for n in names:
        if n in ns and n not in base:
            if isinstance(ns[n], types.FunctionType) and ns[n].__code__.co_filename == SRC:
                ns[n] = wrap(ns[n])
            continue
        if n in dir(builtins) or n in ("true", "false", "null"):
            continue
        if inst is not None and len(meths) == 1:
            ns[n] = wrap(getattr(inst, meths[0]))
        elif inst is None and len(fns) == 1:
            ns[n] = wrap(ns[fns[0]])
    ns.setdefault("true", True)
    ns.setdefault("false", False)
    ns.setdefault("null", None)
    return meths if inst is not None else fns


def called_names(tree):
    out = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            out.append(node.func.id)
    return out


def err_info(e):
    tb = traceback.extract_tb(e.__traceback__)
    line, where = 0, ""
    for fr in tb:
        if fr.filename == SRC:
            line, where = fr.lineno, "code"
        elif fr.filename == TST and not line:
            where = "test"
    if isinstance(e, SyntaxError) and e.filename == SRC:
        line, where = e.lineno or 0, "code"
    msg = type(e).__name__ + ": " + str(e)
    if isinstance(e, SyntaxError):
        msg = type(e).__name__ + ": " + (e.msg or "invalid syntax")
    if isinstance(e, RecursionError):
        msg = "RecursionError: the function called itself too many times (no base case, or the input is too deep)"
    return {"line": line, "where": where, "msg": msg[:400]}


def check(code):
    """Compile only: a syntax error with its line, or None."""
    try:
        compile(code, SRC, "exec")
        return None
    except SyntaxError as e:
        return err_info(e)


def split_test(line):
    tree = ast.parse(line, TST, "exec")
    if not tree.body:
        return None
    *pre, last = tree.body
    expect = None
    if isinstance(last, ast.Assert):
        last = ast.Expr(last.test)
    if isinstance(last, ast.Expr) and isinstance(last.value, ast.Compare) and len(last.value.ops) == 1 and isinstance(last.value.ops[0], ast.Eq):
        expect = last.value.comparators[0]
        last = ast.Expr(last.value.left)
    if not isinstance(last, ast.Expr):
        pre.append(last)
        last = None
    return tree, pre, last, expect


def run_one(code, line, any_order=False):
    out = CapOut()
    res = {"ok": None, "got": None, "exp": None, "out": "", "ms": 0, "err": None, "note": ""}
    old = sys.stdout, sys.stderr
    try:
        try:
            parts = split_test(line)
        except SyntaxError as e:
            res["err"] = {"line": 0, "where": "test", "msg": "This test line isn't valid Python: " + (e.msg or "")}
            res["ok"] = False
            return res
        if parts is None:
            return None
        tree, pre, last, expect = parts
        sys.stdout = sys.stderr = out
        try:
            ns, base = fresh_ns(code)
        except BaseException as e:
            if isinstance(e, (KeyboardInterrupt, SystemExit)) and not isinstance(e, SystemExit):
                raise
            res["err"] = err_info(e)
            res["ok"] = False
            return res
        bind_names(ns, base, called_names(tree))
        t0 = time.perf_counter()
        try:
            if pre:
                exec(compile(ast.Module(pre, []), TST, "exec"), ns)
            got = None
            first_arg = None
            if last is not None:
                v = last.value
                if isinstance(v, ast.Call) and not v.keywords and not any(isinstance(a, ast.Starred) for a in v.args):
                    fn = eval(compile(ast.Expression(v.func), TST, "eval"), ns)
                    args = [eval(compile(ast.Expression(a), TST, "eval"), ns) for a in v.args]
                    target = getattr(fn, "__wrapped_target__", None)
                    if target is not None:
                        args = convert_args(target, args)
                        got = target(*args)
                        # an empty linked list or tree comes back as None, which LeetCode writes as []
                        if got is None and ret_kind(target):
                            got = []
                    else:
                        got = fn(*args)
                    first_arg = args[0] if args else None
                else:
                    got = eval(compile(ast.Expression(v), TST, "eval"), ns)
            res["ms"] = round((time.perf_counter() - t0) * 1000, 2)
            res["got"] = short(plain(got), 300) if last is not None else None
            if expect is not None:
                exp = eval(compile(ast.Expression(expect), TST, "eval"), ns)
                pg, pe = plain(got), plain(exp)
                # a solution that changes its input in place (and returns None) is checked on that input
                if got is None and pe is not None and first_arg is not None and isinstance(plain(first_arg), list):
                    pg = plain(first_arg)
                    res["got"] = short(pg, 300)
                    res["note"] = "inplace"
                ok = same(pg, pe)
                if not ok and any_order:
                    ok = same(canon(pg), canon(pe))
                res["ok"] = bool(ok)
                res["exp"] = short(pe, 300)
        except BaseException as e:
            if isinstance(e, KeyboardInterrupt):
                raise
            res["ms"] = round((time.perf_counter() - t0) * 1000, 2)
            res["err"] = err_info(e)
            res["ok"] = False
    finally:
        sys.stdout, sys.stderr = old
        teardown()
        s = out.getvalue()
        res["out"] = s if len(s) <= MAX_OUT else s[:MAX_OUT] + "\n… (more output was cut)"
    return res


class StepLimit(Exception):
    pass


def peek(v):
    """What a step shows of a value. A linked list or tree is read only as far as the view shows (about 60 nodes),
    because the step view looks at every variable on every step: walking a 20,000 node list each time took seconds."""
    if isinstance(v, ListNode):
        return list_of(v, 60)
    if isinstance(v, TreeNode):
        return tree_of(v, 60)
    return v


def trace(code, line, max_steps=3000):
    """Every line the solution runs, with the variables that changed at each step."""
    out = CapOut()
    steps = []
    res = {"steps": steps, "out": "", "err": None, "cut": False, "got": None}
    old = sys.stdout, sys.stderr
    keys = {}
    last = {}
    counter = [0]
    base_names = set()

    def snap(frame, top):
        loc = frame.f_locals
        d = {}
        seen = set()
        for k in list(loc.keys())[:60]:
            if k.startswith("__") or (top and k in base_names):
                continue
            v = loc[k]
            if isinstance(v, (types.ModuleType, type)) or (isinstance(v, (types.FunctionType, types.BuiltinFunctionType)) and top):
                continue
            seen.add(k)
            if k == "self" and hasattr(v, "__dict__") and not isinstance(v, (ListNode, TreeNode)):
                for a, av in list(vars(v).items())[:12]:
                    if not callable(av):
                        d["self." + a] = av
                continue
            d[k] = v
        return d

    def tracer(frame, event, arg):
        co = frame.f_code
        if co.co_filename != SRC:
            return None if event == "call" else tracer
        if frame.f_lineno == 0 or (event == "call" and co.co_name == "<module>"):
            return tracer
        fid = id(frame)
        if event == "call":
            counter[0] += 1
            keys[fid] = counter[0]
            last[keys[fid]] = {}
        if fid not in keys:
            counter[0] += 1
            keys[fid] = counter[0]
            last[keys[fid]] = {}
        key = keys[fid]
        top = co.co_name == "<module>"
        cur = snap(frame, top)
        prev = last.get(key, {})
        ch = {}
        for k, v in cur.items():
            r = short(peek(v))
            p = prev.get(k)
            if p is None or p[0] != r:
                s = shape(v)
                ch[k] = [r, s] if s else [r]
        gone = [k for k in prev if k not in cur]
        last[key] = {k: (v[0],) for k, v in ch.items()}
        for k in cur:
            if k not in ch:
                last[key][k] = prev[k]
        st = {"l": frame.f_lineno, "e": event[0], "f": key, "n": co.co_name, "o": out.tell()}
        if ch:
            st["v"] = ch
        if gone:
            st["x"] = gone
        if event == "return":
            st["rv"] = short(peek(arg))
            keys.pop(fid, None)
        if event == "exception":
            st["ex"] = (arg[0].__name__ + ": " + str(arg[1]))[:200]
        steps.append(st)
        if len(steps) >= max_steps:
            raise StepLimit()
        return tracer

    try:
        sys.stdout = sys.stderr = out
        try:
            if line and line.strip():
                parts = split_test(line)
            else:
                parts = None
        except SyntaxError as e:
            res["err"] = {"line": 0, "where": "test", "msg": "This test line isn't valid Python: " + (e.msg or "")}
            return res
        try:
            if parts is None:
                ns = new_ns()
                exec(compile(PRELUDE, "<prelude>", "exec"), ns)
                base_names.update(ns)
                linecache.cache[SRC] = (len(code), None, code.splitlines(True), SRC)
                compiled = compile(code, SRC, "exec")
                sys.settrace(tracer)
                try:
                    exec(compiled, ns)
                finally:
                    sys.settrace(None)
            else:
                tree, pre, last_e, expect = parts
                ns, base = fresh_ns(code)
                base_names.update(base)
                bind_names(ns, base, called_names(tree))
                if pre:
                    exec(compile(ast.Module(pre, []), TST, "exec"), ns)
                if last_e is not None:
                    sys.settrace(tracer)
                    try:
                        got = eval(compile(ast.Expression(last_e.value), TST, "eval"), ns)
                    finally:
                        sys.settrace(None)
                    res["got"] = short(plain(got), 300)
        except StepLimit:
            res["cut"] = True
        except BaseException as e:
            if isinstance(e, KeyboardInterrupt):
                raise
            res["err"] = err_info(e)
    finally:
        sys.settrace(None)
        sys.stdout, sys.stderr = old
        teardown()
        s = out.getvalue()
        res["out"] = s if len(s) <= MAX_OUT else s[:MAX_OUT]
    return res


def run_file(code):
    """No tests: run the whole file and show what it prints."""
    out = CapOut()
    res = {"ok": None, "got": None, "exp": None, "out": "", "ms": 0, "err": None, "note": "file"}
    old = sys.stdout, sys.stderr
    t0 = time.perf_counter()
    try:
        sys.stdout = sys.stderr = out
        try:
            ns = fresh_ns(code)
        except BaseException as e:
            if isinstance(e, KeyboardInterrupt):
                raise
            res["err"] = err_info(e)
            res["ok"] = False
    finally:
        res["ms"] = round((time.perf_counter() - t0) * 1000, 2)
        sys.stdout, sys.stderr = old
        teardown()
        ns = None
        s = out.getvalue()
        res["out"] = s if len(s) <= MAX_OUT else s[:MAX_OUT] + "\n… (more output was cut)"
    return res


def fn_names(code):
    """The names a test can call: Solution's methods, else the top-level functions."""
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return []
    for n in tree.body:
        if isinstance(n, ast.ClassDef) and n.name == "Solution":
            return [f.name for f in n.body if isinstance(f, ast.FunctionDef) and not f.name.startswith("_")]
    return [n.name for n in tree.body if isinstance(n, ast.FunctionDef) and not n.name.startswith("_")]


def api_file(code):
    return json.dumps(run_file(code))


def api_names(code):
    return json.dumps(fn_names(code))


def api_check(code):
    return json.dumps(check(code))


def api_run(code, line, any_order):
    return json.dumps(run_one(code, line, bool(any_order)))


def api_trace(code, line, max_steps):
    return json.dumps(trace(code, line, int(max_steps)))


# the runner's own classes, which teardown() leaves alone
OWN_TYPES = frozenset(v for v in list(globals().values()) if isinstance(v, type))
`;
