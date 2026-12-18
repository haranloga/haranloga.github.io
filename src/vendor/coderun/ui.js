// The code runner: runs the open solution against test lines on this device and steps through Python line by line.
// Loaded by the code editor (study.js, __ncCode) the first time Run or Tests is pressed. Python runs in
// vendor/coderun/py.js (Pyodide), JavaScript and TypeScript in vendor/coderun/js.js, each in a worker, so the page
// never freezes; a test that runs too long ends its worker and a fresh one starts on the next run.
// window.__coderun.mount(host, api) builds the results panel inside the editor and returns its controls.
(function () {
    "use strict";
    if (window.__coderun) return;
    const me = document.currentScript;
    const Q = me && me.src.indexOf("?") > 0 ? me.src.slice(me.src.indexOf("?")) : "";
    const RUNS = { python: "py", javascript: "js", typescript: "js" };
    const LIMIT = { py: 6000, js: 4000 }; // one test, once the language is loaded
    const STEP_MAX = 3000;
    const IDLE_MS = 4 * 60 * 1000; // a worker left unused this long is ended, to give the memory back
    const MAX_TESTS = 40;
    const safe = (f) => { try { return f(); } catch (e) { return undefined; } };

    // ── Small DOM helper: text always goes in as text ──
    const h = (tag, at, ...kids) => {
        const el = document.createElement(tag);
        if (at) for (const k in at) {
            const v = at[k];
            if (v == null || v === false) continue;
            if (k === "class") el.className = v;
            else if (k === "text") el.textContent = v;
            else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
            else el.setAttribute(k, v === true ? "" : v);
        }
        for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
        return el;
    };
    const fmtMs = (ms) => (ms == null ? "" : ms < 1 ? "<1 ms" : ms < 1000 ? Math.round(ms) + " ms" : (ms / 1000).toFixed(1) + " s");
    const mb = (n) => (n / 1048576).toFixed(1) + " MB";

    // ── Workers ──
    class Runner {
        constructor(kind) { this.kind = kind; this.w = null; this.seq = 0; this.wait = new Map(); this.loaded = false; this.listeners = new Set(); this.idleT = 0; this.busy = 0; }
        start() {
            if (this.w) return;
            const url = "/vendor/coderun/" + this.kind + ".js" + Q;
            this.w = this.kind === "py" ? new Worker(url, { type: "module" }) : new Worker(url);
            this.w.onmessage = (ev) => {
                const m = ev.data || {};
                if (m.type === "status") { if (m.stage === "ready") this.loaded = true; this.listeners.forEach((f) => f(m)); return; }
                const p = this.wait.get(m.id);
                if (!p) return;
                this.wait.delete(m.id); clearTimeout(p.t);
                if (m.ok) p.res(m.data);
                else {
                    // a worker whose Python broke can't run again: end it, so the next run starts a fresh one
                    if (m.error === "crash") { const dead = ev.target; Promise.resolve().then(() => { if (this.w === dead) this.kill({ kind: "crash" }); }); }
                    p.rej(Object.assign(new Error(m.msg || "fail"), { kind: m.error || "fail" }));
                }
            };
            this.w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); this.kill({ kind: "crash", message: (e && e.message) || "The runner stopped" }); };
        }
        // ms: the most it may take (0: no limit); past it the worker is ended
        call(msg, ms) {
            this.start();
            clearTimeout(this.idleT);
            this.busy++;
            const id = ++this.seq;
            return new Promise((res, rej) => {
                const p = { res, rej, t: 0 };
                if (ms) p.t = setTimeout(() => { this.wait.delete(id); this.kill({ kind: "slow" }); rej(Object.assign(new Error("slow"), { kind: "slow" })); }, ms);
                this.wait.set(id, p);
                this.w.postMessage(Object.assign({ id }, msg));
            }).finally(() => { this.busy--; this.idle(); });
        }
        idle() { clearTimeout(this.idleT); if (!this.busy && this.w) this.idleT = setTimeout(() => this.kill({ kind: "idle" }), IDLE_MS); }
        kill(why) {
            clearTimeout(this.idleT);
            if (this.w) { this.w.terminate(); this.w = null; }
            this.loaded = false;
            const ps = [...this.wait.values()];
            this.wait.clear();
            ps.forEach((p) => { clearTimeout(p.t); p.rej(Object.assign(new Error((why && why.message) || "stopped"), { kind: (why && why.kind) || "stopped" })); });
        }
    }
    const runners = { py: new Runner("py"), js: new Runner("js") };
    const runner = (lang) => runners[RUNS[lang]];

    // ── Reading the code: the names a test can call, and which arguments are linked lists or trees ──
    const LIST_NAMES = /^(head|l1|l2|list1|list2|headA|headB)$/, TREE_NAMES = /^(root|root1|root2|subRoot)$/;
    const splitTop = (s) => { const out = []; let d = 0, cur = "", q = ""; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { cur += c; if (c === "\\") { cur += s[++i] || ""; } else if (c === q) q = ""; continue; } if (c === '"' || c === "'" || c === "`") { q = c; cur += c; continue; } if ("([{<".includes(c)) d++; else if (")]}>".includes(c)) d--; if (c === "," && d === 0) { out.push(cur); cur = ""; } else cur += c; } if (cur.trim()) out.push(cur); return out; };
    const kindOfType = (ty, name) => {
        ty = String(ty || "");
        if (/ListNode/.test(ty)) return /ListNode\s*(\|\s*null\s*)?\)?\s*\[\]|Array<\s*ListNode/.test(ty) ? "lists" : "list";
        if (/TreeNode/.test(ty)) return "tree";
        if (!ty && LIST_NAMES.test(name)) return "list";
        if (!ty && TREE_NAMES.test(name)) return "tree";
        if (!ty && name === "lists") return "lists";
        return null;
    };
    // { name: [kind of each argument] } for JavaScript and TypeScript (types, else JSDoc, else the usual names)
    const jsKinds = (code) => {
        const out = {};
        const re = /(?:\/\*\*([\s\S]*?)\*\/\s*)?(?:(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?function\s*\*?\s*[\w$]*|^\s*(?:public\s+|private\s+|static\s+|async\s+)*([A-Za-z_$][\w$]*))\s*\(([^)]*)\)/gm;
        let m;
        while ((m = re.exec(code))) {
            const name = m[2] || m[3] || m[4];
            if (!name || /^(if|for|while|switch|catch|return|function|constructor)$/.test(name)) continue;
            const doc = {};
            if (m[1]) m[1].replace(/@param\s*\{([^}]*)\}\s*\[?([\w$]+)/g, (_, ty, n) => { doc[n] = ty; return ""; });
            const ks = splitTop(m[5]).map((p) => { const mm = /^\s*(?:public|private|readonly|\s)*([\w$]+)\??\s*(?::\s*([\s\S]*?))?\s*(?:=[\s\S]*)?$/.exec(p); return mm ? kindOfType(mm[2] || doc[mm[1]], mm[1]) : null; });
            if (ks.some(Boolean)) out[name] = ks;
        }
        return out;
    };
    // The function a test should call: in a Solution class its first method that the others don't call, else the top-level
    // function nothing else calls (helpers are called by the main one), the last such when there are several
    const mainName = (code, lang) => {
        const py = lang === "python";
        const called = (n, body) => new RegExp((py ? "(?:\\bself\\.|[^\\w.$])" : "(?:\\bthis\\.|[^\\w.$])") + n.replace(/\$/g, "\\$") + "\\s*\\(").test(body);
        const pick = (names, body, first) => {
            // the definition itself is taken out first (Python: "def name(", JavaScript: the first "name(" of a method or function)
            const free = names.filter((n) => { const e = n.replace(/\$/g, "\\$"); const rest = py ? body.split(new RegExp("def\\s+" + e + "\\s*\\(")).join(" ") : body.replace(new RegExp("(^|\\n)([ \\t]*(?:export\\s+)?(?:async\\s+)?(?:function\\s*\\*?\\s*|public\\s+|static\\s+)?)" + e + "\\s*\\("), "$1$2 _def_("); return !called(n, rest); });
            const list = free.length ? free : names;
            return list.length ? (first ? list[0] : list[list.length - 1]) : "";
        };
        if (py) {
            const cls = /^class\s+Solution\b[^\n]*:[ \t]*\n((?:[ \t]+[^\n]*\n?|[ \t]*\n)*)/m.exec(code);
            if (cls) { const ms = []; cls[1].replace(/^[ \t]+def\s+([A-Za-z]\w*)\s*\(\s*self/gm, (_, n) => { ms.push(n); return ""; }); const m = pick(ms, cls[1], true); if (m) return m; }
            const fs = []; code.replace(/^def\s+([A-Za-z]\w*)\s*\(/gm, (_, n) => { fs.push(n); return ""; });
            return pick(fs, code, false);
        }
        const at = code.search(/\bclass\s+Solution\b/);
        if (at >= 0) {
            const body = code.slice(at), ms = [];
            body.replace(/^\s+(?:public\s+|async\s+|static\s+)*([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*(?::[^{]*)?\{/gm, (_, n) => { if (!/^(if|for|while|switch|catch|constructor|function)$/.test(n)) ms.push(n); return ""; });
            const m = pick(ms, body, true);
            if (m) return m;
        }
        const fs = [];
        code.replace(/(?:^|\n)(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:^|\n)(?:export\s+)?(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]*)?=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*(?::[^=]*)?=>|[A-Za-z_$][\w$]*\s*=>)/g, (_, a, b) => { fs.push(a || b); return ""; });
        return pick(fs, code, false);
    };
    // LeetCode writes examples in JSON style: true, false and null become Python's True, False and None (outside strings),
    // and Python's spellings become JavaScript's
    const lits = (v, py) => {
        let out = "", q = "";
        for (let i = 0; i < v.length; i++) {
            const c = v[i];
            if (q) { out += c; if (c === "\\") out += v[++i] || ""; else if (c === q) q = ""; continue; }
            if (c === '"' || c === "'") { q = c; out += c; continue; }
            const m = /^[A-Za-z_]\w*/.exec(v.slice(i));
            if (m) { const w = m[0]; out += (py ? { true: "True", false: "False", null: "None" } : { True: "true", False: "false", None: "null" })[w] || w; i += w.length - 1; continue; }
            out += c;
        }
        return out;
    };
    // Test lines: one a line; # or // starts a comment line
    const testLines = (text, lang) => String(text || "").split("\n").map((l) => l.trim()).filter((l) => l && !(lang === "python" ? /^#/ : /^\/\//).test(l)).slice(0, MAX_TESTS);
    const callPart = (line) => { const s = line.replace(/^assert\s+/, ""); let d = 0, q = ""; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === "\\") i++; else if (c === q) q = ""; continue; } if (c === '"' || c === "'" || c === "`") { q = c; continue; } if ("([{".includes(c)) d++; else if (")]}".includes(c)) d--; else if (d === 0 && c === "=" && s[i + 1] === "=" && !"!<>=".includes(s[i - 1] || "")) return s.slice(0, i).trim(); else if (d === 0 && (c === "#" || (c === "/" && s[i + 1] === "/"))) break; } return s.trim(); };

    // The problem's own examples ("Input: nums = [2,7,11,15], target = 9 / Output: [0,1]") as test lines
    const fromProblem = (text, name, lang) => {
        const out = [];
        const t = String(text || "").replace(/\r/g, "");
        const re = /Input\s*:?\s*([\s\S]{1,1200}?)\n?\s*Output\s*:?\s*([^\n]{1,600})/gi;
        let m;
        while ((m = re.exec(t)) && out.length < 10) {
            let inp = m[1].replace(/\n+/g, " ").trim(), outp = m[2].replace(/\s*Explanation[\s\S]*$/i, "").trim();
            if (!inp || !outp) continue;
            const args = splitTop(inp).map((a) => { const mm = /^\s*[A-Za-z_]\w*\s*=\s*([\s\S]+)$/.exec(a); return (mm ? mm[1] : a).trim(); }).filter(Boolean);
            if (!args.length) continue;
            const fix = (v) => lits(v, lang === "python");
            out.push((name || "solve") + "(" + args.map(fix).join(", ") + ") == " + fix(outp));
        }
        return out;
    };

    // ── The panel ──
    function mount(host, api) {
        const S = { pane: "tests", res: [], run: null, file: null, trace: null, step: 0, stale: false, play: 0, speed: 1, tabId: "", loadMsg: "", editing: false, open: false, sizeT: 0 };
        const root = h("div", { class: "cr", role: "region", "aria-label": "Run and test", hidden: true });
        const grip = h("div", { class: "cr-grip", role: "separator", "aria-orientation": "horizontal", "aria-label": "Resize the results", tabindex: "0", title: "Drag to resize" });
        const tabs = h("div", { class: "cr-tabs", role: "tablist", "aria-label": "Results" },
            h("button", { type: "button", role: "tab", "data-p": "tests", "aria-selected": "true" }, "Tests"),
            h("button", { type: "button", role: "tab", "data-p": "out", "aria-selected": "false" }, "Output"),
            h("button", { type: "button", role: "tab", "data-p": "step", "aria-selected": "false" }, "Step through"));
        const sum = h("span", { class: "cr-sum", role: "status", "aria-live": "polite" });
        const stopB = h("button", { type: "button", class: "cr-btn cr-stop", "data-c": "stop", hidden: true }, "Stop");
        const closeB = h("button", { type: "button", class: "cr-ib", "data-c": "close", "aria-label": "Hide the results", title: "Hide (Esc)" }, "×");
        const head = h("div", { class: "cr-head" }, tabs, sum, stopB, closeB);
        const body = h("div", { class: "cr-body" });
        root.append(grip, head, body);
        host.appendChild(root);

        const lang = () => api.lang();
        const canRun = () => !!RUNS[lang()];
        const cur = () => api.tab() || {};
        const tests = () => testLines(cur().tests, lang());

        // Size: a share of the code column, dragged by the grip, kept on this device
        const share = () => { const v = +safe(() => localStorage.getItem("cr-h")); return v >= 0.15 && v <= 0.85 ? v : 0.42; };
        const fit = () => { if (root.hidden) return; const H = host.clientHeight || 600; root.style.height = Math.round(Math.max(130, Math.min(H * 0.85, H * share()))) + "px"; };
        let drag = null;
        grip.addEventListener("pointerdown", (e) => { drag = { y: e.clientY, h: root.offsetHeight }; grip.setPointerCapture(e.pointerId); e.preventDefault(); });
        grip.addEventListener("pointermove", (e) => {
            if (!drag) return;
            const H = host.clientHeight || 600;
            const nh = Math.max(110, Math.min(H * 0.88, drag.h + (drag.y - e.clientY)));
            root.style.height = Math.round(nh) + "px";
        });
        const dragEnd = () => { if (!drag) return; drag = null; const H = host.clientHeight || 600; safe(() => localStorage.setItem("cr-h", String(Math.round((root.offsetHeight / H) * 100) / 100))); };
        grip.addEventListener("pointerup", dragEnd); grip.addEventListener("pointercancel", dragEnd);
        grip.addEventListener("dblclick", () => { safe(() => localStorage.removeItem("cr-h")); fit(); });
        grip.addEventListener("keydown", (e) => { if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return; e.preventDefault(); const H = host.clientHeight || 600; const v = Math.max(0.15, Math.min(0.85, share() + (e.key === "ArrowUp" ? 0.05 : -0.05))); safe(() => localStorage.setItem("cr-h", String(v))); fit(); void H; });
        const ro = window.ResizeObserver ? new ResizeObserver(() => { cancelAnimationFrame(S.sizeT); S.sizeT = requestAnimationFrame(fit); }) : null;
        if (ro) ro.observe(host);

        const show = (pane) => {
            if (pane) S.pane = pane;
            if (root.hidden) { root.hidden = false; S.open = true; host.classList.add("has-cr"); fit(); api.layout && api.layout(); }
            tabs.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.p === S.pane)));
            draw();
        };
        const hide = () => {
            if (root.hidden) return;
            stopPlay();
            root.hidden = true; S.open = false; host.classList.remove("has-cr");
            api.mark({});
            api.layout && api.layout();
            api.focus && api.focus();
        };
        const setSum = (text, tone) => { sum.textContent = text || ""; sum.className = "cr-sum" + (tone ? " is-" + tone : ""); };

        // ── Drawing the panes ──
        const draw = () => {
            body.textContent = "";
            body.dataset.p = S.pane;
            if (!canRun()) {
                body.append(h("div", { class: "cr-empty" }, h("p", { class: "cr-big" }, "Run works for Python, JavaScript and TypeScript."), h("p", null, api.langName() + " can't run in the browser here. Switch this tab's language, or add a tab in one of those, to run tests.")));
                setSum("", "");
                return;
            }
            if (S.pane === "tests") drawTests();
            else if (S.pane === "out") drawOut();
            else drawStep();
        };
        const loadBar = () => {
            if (!S.loadMsg) return null;
            const pct = S.loadPct == null ? null : Math.round(S.loadPct * 100);
            return h("div", { class: "cr-load", role: "status" },
                h("span", { class: "cr-load__t" }, S.loadMsg),
                h("span", { class: "cr-load__bar" + (pct == null ? " is-busy" : "") }, h("span", { style: pct == null ? null : "width:" + pct + "%" })));
        };
        const drawTests = () => {
            const lines = tests();
            const lb = loadBar();
            if (lb) body.append(lb);
            if (S.editing) return drawEdit();
            if (!lines.length) {
                body.append(h("div", { class: "cr-empty" },
                    h("p", { class: "cr-big" }, "No tests yet"),
                    h("p", null, lang() === "python" ? "Write one test a line, like  twoSum([2,7,11,15], 9) == [0,1]" : "Write one test a line, like  twoSum([2,7,11,15], 9) === [0,1]"),
                    h("div", { class: "cr-row" },
                        h("button", { type: "button", class: "cr-btn is-main", "data-c": "fromq" }, "Take the problem's examples"),
                        h("button", { type: "button", class: "cr-btn", "data-c": "ai" }, "Write tests with AI"),
                        h("button", { type: "button", class: "cr-btn", "data-c": "edit" }, "Type my own")),
                    h("p", { class: "cr-dim" }, "Run with no tests runs the whole file and shows what it prints.")));
                return;
            }
            const sameRun = S.res.length === lines.length && S.res.every((r, i) => r.line === lines[i]);
            const ol = h("ol", { class: "cr-list" });
            lines.forEach((line, i) => {
                const r = sameRun ? S.res[i] : null;
                const st = !r ? "wait" : r.state;
                const li = h("li", { class: "cr-t is-" + st, "data-i": i });
                const badge = { pass: "Passed", fail: "Failed", err: "Error", run: "Running", wait: "Not run", slow: "Too slow", skip: "Not run" }[st] || "";
                li.append(h("div", { class: "cr-t__h" },
                    h("span", { class: "cr-dot", "aria-hidden": "true" }),
                    h("span", { class: "sr-only" }, badge + ": "),
                    h("code", { class: "cr-t__q", title: line }, callPart(line)),
                    r && r.ms != null && st !== "run" ? h("span", { class: "cr-t__ms" }, fmtMs(r.ms)) : null,
                    lang() === "python" ? h("button", { type: "button", class: "cr-mini", "data-c": "step", "data-i": i, title: "Step through this test line by line" }, "Step") : null));
                if (r && r.d) {
                    const d = r.d;
                    if (d.err) {
                        li.append(h("div", { class: "cr-t__b cr-err" },
                            d.err.line ? h("button", { type: "button", class: "cr-ln", "data-c": "line", "data-l": d.err.line, title: "Go to line " + d.err.line }, "Line " + d.err.line) : d.err.where === "test" ? h("span", { class: "cr-ln is-test" }, "In the test") : null,
                            h("span", { class: "cr-msg" }, d.err.msg)));
                    } else if (d.exp != null) {
                        li.append(h("div", { class: "cr-t__b cr-cmp" + (r.state === "fail" ? " is-diff" : "") },
                            h("span", { class: "cr-k" }, "Expected"), h("code", null, d.exp),
                            h("span", { class: "cr-k" }, d.note === "inplace" ? "Input after" : "Got"), h("code", null, d.got == null ? "None" : d.got)));
                    } else if (d.got != null) {
                        li.append(h("div", { class: "cr-t__b cr-cmp" }, h("span", { class: "cr-k" }, "Got"), h("code", null, d.got)));
                    }
                    if (st === "slow") li.append(h("div", { class: "cr-t__b cr-err" }, h("span", { class: "cr-msg" }, "Stopped after " + LIMIT[RUNS[lang()]] / 1000 + " s. A loop that never ends, or work that grows too fast for this input?")));
                    if (d.out) li.append(h("details", { class: "cr-t__o" }, h("summary", null, "Printed " + Math.min(999, d.out.split("\n").filter(Boolean).length) + " line" + (d.out.split("\n").filter(Boolean).length === 1 ? "" : "s")), h("pre", null, d.out)));
                }
                ol.append(li);
            });
            body.append(ol);
            const ao = cur().ao === true;
            body.append(h("div", { class: "cr-foot" },
                h("button", { type: "button", class: "cr-btn", "data-c": "edit" }, "Edit tests"),
                h("button", { type: "button", class: "cr-btn", "data-c": "ai" }, "Add tests with AI"),
                h("label", { class: "cr-chk", title: "Count a list as right in any order, like groupings or permutations" }, h("input", { type: "checkbox", "data-c": "ao", checked: ao }), " Order doesn't matter")));
        };
        const drawEdit = () => {
            const ph = lang() === "python" ? "twoSum([2,7,11,15], 9) == [0,1]\ntwoSum([3,3], 6) == [0,1]\n# a line starting with # is a note" : "twoSum([2,7,11,15], 9) === [0,1]\ntwoSum([3,3], 6) === [0,1]\n// a line starting with // is a note";
            const ta = h("textarea", { class: "cr-ta", spellcheck: "false", autocapitalize: "off", autocomplete: "off", autocorrect: "off", wrap: "off", rows: "6", placeholder: ph, "aria-label": "Tests, one a line" });
            ta.value = cur().tests || "";
            ta.addEventListener("input", () => api.setTests(ta.value));
            ta.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); S.editing = false; runAll(); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); S.editing = false; draw(); } });
            body.append(h("div", { class: "cr-edit" },
                h("p", { class: "cr-dim" }, "One test a line: the call, then == and the answer you expect. Without == the line's value is just shown."),
                ta,
                h("div", { class: "cr-row" },
                    h("button", { type: "button", class: "cr-btn is-main", "data-c": "done" }, "Done"),
                    h("button", { type: "button", class: "cr-btn", "data-c": "fromq" }, "Add the problem's examples"),
                    h("button", { type: "button", class: "cr-btn", "data-c": "ai" }, "Add tests with AI"))));
            requestAnimationFrame(() => { if (!api.coarse()) ta.focus(); });
        };
        const drawOut = () => {
            const parts = [];
            if (S.file) parts.push(["", S.file.out || "", S.file.err]);
            else S.res.forEach((r, i) => { if (r.d && (r.d.out || r.d.err)) parts.push(["Test " + (i + 1) + ": " + callPart(r.line), r.d.out || "", r.d.err]); });
            const lb = loadBar();
            if (lb) body.append(lb);
            if (!parts.length) { body.append(h("div", { class: "cr-empty" }, h("p", null, S.run ? "Running..." : "Nothing printed yet. print() or console.log() output shows here after a run."))); return; }
            for (const [title, out, err] of parts) {
                body.append(h("div", { class: "cr-ob" },
                    title ? h("div", { class: "cr-ob__t" }, title) : null,
                    out ? h("pre", { class: "cr-pre" }, out) : null,
                    err ? h("div", { class: "cr-err" }, err.line ? h("button", { type: "button", class: "cr-ln", "data-c": "line", "data-l": err.line }, "Line " + err.line) : null, h("span", { class: "cr-msg" }, err.msg)) : null));
            }
        };

        // ── Running ──
        let runTok = 0;
        const loadWatch = (rn) => {
            const f = (m) => {
                if (m.stage === "download") { S.loadMsg = m.loaded >= m.total * 0.995 ? "Starting Python..." : "Getting Python ready (first time only): " + mb(m.loaded) + " of " + mb(m.total); S.loadPct = m.loaded / m.total; }
                else if (m.stage === "start") { S.loadMsg = "Starting Python..."; S.loadPct = null; }
                else if (m.stage === "ready") { S.loadMsg = ""; S.loadPct = null; }
                if (S.open && S.pane !== "step") { const old = body.querySelector(".cr-load"); const nb = loadBar(); if (old && nb) old.replaceWith(nb); else if (old) old.remove(); else if (nb) body.prepend(nb); }
                else if (S.open && S.pane === "step") drawStep();
            };
            rn.listeners.add(f);
            return () => rn.listeners.delete(f);
        };
        const warm = async (rn, lg) => {
            if (rn.loaded) return;
            if (rn.kind === "py") { S.loadMsg = "Getting Python ready..."; S.loadPct = null; }
            await rn.call({ op: "warm", lang: lg }, 0);
            S.loadMsg = "";
        };
        const failText = (e, rn) => (e.kind === "net" ? (rn.kind === "py" ? "Python couldn't download. Check the connection and run again (it is kept on this device after the first time)." : "TypeScript support couldn't download. Check the connection and run again.") : e.kind === "stopped" ? "Stopped." : e.kind === "crash" ? (/call stack/i.test(String(e.message || "")) ? "Python ran out of room for calls inside calls (a recursion that goes very deep). Run again to start it fresh, or write the recursion as a loop." : "The runner stopped unexpectedly. Run again to start it fresh.") : "Something went wrong: " + String(e.message || "").slice(0, 200));
        const stop = () => {
            const lg = lang();
            S.run = null; runTok++;
            stopPlay();
            const rn = runner(lg);
            if (rn && rn.busy) rn.kill({ kind: "stopped" });
            S.loadMsg = "";
            stopB.hidden = true;
            api.running(false);
        };
        async function runAll() {
            if (!canRun()) { show("tests"); return; }
            if (S.run) return;
            api.flush();
            const lg = lang(), rn = runner(lg), code = api.code();
            const tok = ++runTok;
            S.tabId = cur().id; S.trace = null; S.stale = false; S.file = null; S.editing = false;
            api.mark({});
            let lines = tests();
            // the first Run with no tests takes the problem's examples, when it has some
            if (!lines.length && !cur().tests) {
                const got = fromProblem(api.problem(), mainName(code, lg), lg);
                if (got.length) { api.setTests(got.join("\n")); lines = tests(); api.toast("Took " + got.length + " test" + (got.length === 1 ? "" : "s") + " from the problem's examples. Check the expected answers."); }
            }
            if (cur().ao == null && /\bany order\b/i.test(api.problem())) api.setAo(true);
            const ao = cur().ao === true;
            const kinds = lg === "python" ? null : jsKinds(code);
            S.run = { tok };
            S.res = lines.map((line) => ({ line, state: "wait" }));
            show(lines.length ? (S.pane === "step" ? "tests" : S.pane === "out" ? "out" : "tests") : "out");
            stopB.hidden = false;
            api.running(true);
            const unwatch = loadWatch(rn);
            const done = (text, tone) => { unwatch(); if (tok !== runTok) return; S.run = null; stopB.hidden = true; api.running(false); setSum(text, tone); draw(); };
            try {
                setSum(rn.loaded ? "Running..." : rn.kind === "py" ? "Getting Python ready..." : "Running...", "");
                await warm(rn, lg);
                if (tok !== runTok) return unwatch();
                if (!lines.length) {
                    const t0 = performance.now();
                    let d;
                    try { d = await rn.call({ op: "file", code, lang: lg, kinds }, LIMIT[rn.kind]); }
                    catch (e) { if (tok !== runTok) return unwatch(); if (e.kind !== "slow") throw e; d = { out: "", err: { line: 0, msg: "Stopped after " + LIMIT[rn.kind] / 1000 + " s: a loop that never ends?" } }; }
                    await syntaxLine(d);
                    S.file = d;
                    if (d.err && d.err.line) api.mark({ err: d.err.line });
                    S.pane = "out";
                    return done(d.err ? "Error" + (d.err.line ? " on line " + d.err.line : "") : "Ran in " + fmtMs(performance.now() - t0), d.err ? "bad" : "ok");
                }
                let pass = 0, fail = 0, ms = 0;
                for (let i = 0; i < lines.length; i++) {
                    if (tok !== runTok) return unwatch();
                    S.res[i].state = "run"; redrawRow(i);
                    setSum("Running " + (i + 1) + " of " + lines.length + "...", "");
                    let d, state;
                    try {
                        d = await rn.call({ op: "run", code, line: lines[i], anyOrder: ao, lang: lg, kinds }, LIMIT[rn.kind]);
                        if (!d) { S.res[i].state = "skip"; redrawRow(i); continue; }
                        await syntaxLine(d);
                        state = d.err ? "err" : d.ok === false ? "fail" : "pass";
                    } catch (e) {
                        if (tok !== runTok) return unwatch();
                        if (e.kind !== "slow") throw e;
                        d = {}; state = "slow";
                        if (i < lines.length - 1) { S.loadMsg = rn.kind === "py" ? "Restarting Python after the slow test..." : ""; redrawRow(i); await warm(rn, lg); S.loadMsg = ""; }
                    }
                    S.res[i] = { line: lines[i], state, d, ms: d.ms };
                    ms += d.ms || 0;
                    if (state === "pass") pass++; else fail++;
                    redrawRow(i);
                    // a syntax error is the same for every test: no need to run the rest
                    if (d.err && d.err.where === "code" && /SyntaxError|IndentationError|TabError/.test(d.err.msg)) {
                        for (let j = i + 1; j < lines.length; j++) S.res[j] = { line: lines[j], state: "skip" };
                        fail = lines.length - pass;
                        if (d.err.line) api.mark({ err: d.err.line });
                        return done("Can't run: " + (d.err.line ? "line " + d.err.line + " has a mistake" : "the code has a mistake"), "bad");
                    }
                }
                const firstErr = S.res.find((r) => r.d && r.d.err && r.d.err.line);
                if (firstErr) api.mark({ err: firstErr.d.err.line });
                done(fail ? fail + " of " + lines.length + " failed" : "All " + lines.length + " passed" + (ms ? " · " + fmtMs(ms) : ""), fail ? "bad" : "ok");
            } catch (e) {
                if (tok !== runTok) return unwatch();
                S.loadMsg = "";
                S.res.forEach((r) => { if (r.state === "run") r.state = "wait"; });
                done(failText(e, rn), e.kind === "stopped" ? "" : "bad");
            }
        }
        // JavaScript gives no line for a syntax error: the editor's own check finds it
        const syntaxLine = async (d) => { if (d && d.err && d.err.syntax && !d.err.line) { const p = api.syntax(); if (p) { d.err.line = p.line; if (p.msg) d.err.msg = "SyntaxError: " + p.msg; } } };
        const redrawRow = (i) => { if (S.pane === "tests" && S.open && !S.editing) { const sc = body.scrollTop; draw(); body.scrollTop = sc; const row = body.querySelector('.cr-t[data-i="' + i + '"]'); if (row && S.res[i] && S.res[i].state === "run" && row.scrollIntoView) row.scrollIntoView({ block: "nearest" }); } };

        // ── Step through (Python) ──
        let cps = []; // every 64 steps: the call stack, so any step is built quickly
        const CP = 64;
        const applyStep = (stack, st, pend) => {
            if (pend.pop != null) { const k = stack.findIndex((f) => f.key === pend.pop); if (k >= 0) stack.splice(k, 1); pend.pop = null; }
            let fr = stack.find((f) => f.key === st.f);
            if (!fr) { fr = { key: st.f, name: st.n, vars: {}, order: [], ret: null, line: st.l }; stack.push(fr); }
            fr.line = st.l; fr.ret = null;
            if (st.v) for (const k in st.v) { if (!(k in fr.vars)) fr.order.push(k); fr.vars[k] = st.v[k]; }
            if (st.x) for (const k of st.x) { delete fr.vars[k]; fr.order = fr.order.filter((n) => n !== k); }
            if (st.e === "r") { fr.ret = st.rv == null ? "None" : st.rv; pend.pop = st.f; }
        };
        const cloneStack = (s) => s.map((f) => ({ key: f.key, name: f.name, vars: Object.assign({}, f.vars), order: f.order.slice(), ret: f.ret, line: f.line }));
        const buildCps = (steps) => {
            cps = [];
            const stack = [], pend = { pop: null };
            for (let i = 0; i < steps.length; i++) {
                if (i % CP === 0) cps.push({ stack: cloneStack(stack), pop: pend.pop });
                applyStep(stack, steps[i], pend);
            }
        };
        const stateAt = (i) => {
            const steps = S.trace.steps;
            const c = cps[Math.floor(i / CP)];
            const stack = cloneStack(c.stack), pend = { pop: c.pop };
            for (let j = Math.floor(i / CP) * CP; j <= i; j++) applyStep(stack, steps[j], pend);
            return stack;
        };
        async function trace(i) {
            if (lang() !== "python") { show("step"); return; }
            if (S.run) return;
            api.flush();
            const lines = tests(), code = api.code();
            // i: a test's index, -1 for the whole file, null to pick (the first test that failed, else the first)
            if (i == null) { const f = S.res.findIndex((r) => r.state === "fail" || r.state === "err"); i = lines.length ? Math.max(0, f) : -1; }
            const line = i >= 0 ? lines[i] || "" : "";
            S.traceIdx = i;
            const rn = runners.py, tok = ++runTok;
            S.tabId = cur().id;
            S.run = { tok, trace: 1 }; S.trace = null; S.stale = false; S.traceLine = line;
            stopPlay();
            show("step");
            stopB.hidden = false; api.running(true);
            const unwatch = loadWatch(rn);
            try {
                setSum(rn.loaded ? "Recording each step..." : "Getting Python ready...", "");
                await warm(rn, "python");
                if (tok !== runTok) return unwatch();
                setSum("Recording each step...", "");
                const d = await rn.call({ op: "trace", code, line, max: STEP_MAX }, 9000);
                if (tok !== runTok) return unwatch();
                unwatch();
                S.run = null; stopB.hidden = true; api.running(false);
                S.trace = d; S.src = code.split("\n");
                if (d.steps.length) buildCps(d.steps);
                // start at the first line of the solution that ran (the test's own setup is skipped)
                S.step = 0;
                setSum(d.err && !d.steps.length ? "Error" + (d.err.line ? " on line " + d.err.line : "") : d.steps.length + " step" + (d.steps.length === 1 ? "" : "s") + (d.cut ? " (first " + STEP_MAX + ")" : ""), d.err ? "bad" : "");
                if (d.err && d.err.line && !d.steps.length) api.mark({ err: d.err.line });
                drawStep();
            } catch (e) {
                unwatch();
                if (tok !== runTok) return;
                S.run = null; stopB.hidden = true; api.running(false); S.loadMsg = "";
                S.trace = { steps: [], err: { line: 0, msg: e.kind === "slow" ? "Stopped after 9 s: a loop that never ends? Step through a smaller input." : failText(e, rn) } };
                setSum(e.kind === "slow" ? "Too slow to record" : "Couldn't record", "bad");
                drawStep();
            }
        }
        const stopPlay = () => { if (S.play) { clearInterval(S.play); S.play = 0; const b = body.querySelector('[data-c="play"]'); if (b) { b.textContent = "▶"; b.setAttribute("aria-label", "Play"); } } };
        const go = (i) => {
            if (!S.trace || !S.trace.steps.length) return;
            const n = S.trace.steps.length;
            S.step = Math.max(0, Math.min(n - 1, i));
            if (S.step >= n - 1) stopPlay();
            paintStep();
        };
        const isIdx = (name, v) => /^-?\d+$/.test(v) && /^(i|j|k|l|r|lo|hi|mid|left|right|start|end|p|q|a|b|x|y|idx|index|pos|ptr|slow|fast|top|bottom|m|n|c|col|row|w|s|e)\d*$|^\w{1,2}$/i.test(name);
        const drawShape = (name, cell, prev, idxVars) => {
            const sh = cell[1];
            if (!sh) return null;
            if (sh.a) {
                const pv = prev && prev[1] && prev[1].a;
                const marks = {};
                idxVars.forEach(([n, v]) => { const k = +v; if (k >= 0 && k <= sh.a.length) (marks[k] = marks[k] || []).push(n); });
                const row = h("div", { class: "cr-arr", role: "list", "aria-label": name + ", " + sh.a.length + " items" });
                sh.a.forEach((c, k) => row.append(h("div", { class: "cr-cell" + (pv && pv[k] !== c ? " is-new" : "") + (marks[k] ? " is-ptr" : ""), role: "listitem" }, h("span", { class: "cr-cell__v" }, c), h("span", { class: "cr-cell__i" }, String(k)), marks[k] ? h("span", { class: "cr-cell__p" }, marks[k].slice(0, 3).join(" ")) : null)));
                if (marks[sh.a.length]) row.append(h("div", { class: "cr-cell is-end is-ptr" }, h("span", { class: "cr-cell__v" }, ""), h("span", { class: "cr-cell__i" }, String(sh.a.length)), h("span", { class: "cr-cell__p" }, marks[sh.a.length].slice(0, 3).join(" "))));
                return row;
            }
            if (sh.g) {
                const pg = prev && prev[1] && prev[1].g;
                const t = h("table", { class: "cr-grid" });
                const cols = Math.max(...sh.g.map((r) => r.length));
                t.append(h("tr", null, h("th", null, ""), Array.from({ length: cols }, (_, c) => h("th", null, String(c)))));
                sh.g.forEach((r, ri) => t.append(h("tr", null, h("th", null, String(ri)), r.map((c, ci) => h("td", { class: pg && pg[ri] && pg[ri][ci] !== c ? "is-new" : null }, c)))));
                return h("div", { class: "cr-scroll" }, t);
            }
            if (sh.m) {
                if (!sh.m.length) return null;
                const pm = prev && prev[1] && prev[1].m ? Object.fromEntries(prev[1].m) : null;
                const t = h("table", { class: "cr-map" });
                sh.m.forEach(([k, v]) => t.append(h("tr", { class: pm && pm[k] !== v ? "is-new" : null }, h("th", null, k), h("td", null, v))));
                return h("div", { class: "cr-scroll" }, t);
            }
            if (sh.l) return h("div", { class: "cr-ll" }, sh.l.map((v, k) => [k ? h("span", { class: "cr-ll__a", "aria-hidden": "true" }, "→") : null, h("span", { class: "cr-ll__n" }, v)]), h("span", { class: "cr-ll__a", "aria-hidden": "true" }, "→"), h("span", { class: "cr-ll__z" }, "None"));
            return null;
        };
        let stepBox = null, prevStack = null;
        const drawStep = () => {
            body.textContent = "";
            body.dataset.p = "step";
            if (lang() !== "python") {
                body.append(h("div", { class: "cr-empty" }, h("p", { class: "cr-big" }, "Step through works for Python."), h("p", null, "Run your tests here, or add a Python tab to watch the code line by line.")));
                return;
            }
            const lb = loadBar();
            if (lb) body.append(lb);
            if (!S.trace) {
                const lines = tests();
                const sel = h("select", { class: "cr-sel", "aria-label": "Test to step through", "data-c": "tsel" }, lines.length ? lines.map((l, i) => h("option", { value: String(i) }, callPart(l))) : h("option", { value: "" }, "The whole file"));
                body.append(h("div", { class: "cr-empty" },
                    h("p", { class: "cr-big" }, S.run ? "Recording each step..." : "Watch your code run, one line at a time"),
                    S.run ? null : h("p", null, "See each variable change, the call stack, and what is printed. Up to " + STEP_MAX + " steps."),
                    S.run ? null : h("div", { class: "cr-row" }, sel, h("button", { type: "button", class: "cr-btn is-main", "data-c": "trace" }, "Start"))));
                return;
            }
            const d = S.trace;
            if (!d.steps.length) {
                body.append(h("div", { class: "cr-empty" },
                    d.err ? h("p", { class: "cr-err" }, d.err.line ? h("button", { type: "button", class: "cr-ln", "data-c": "line", "data-l": d.err.line }, "Line " + d.err.line) : null, h("span", { class: "cr-msg" }, d.err.msg)) : h("p", null, "No line of your code ran for this test. Does the test call your function?"),
                    h("div", { class: "cr-row" }, h("button", { type: "button", class: "cr-btn", "data-c": "retrace" }, "Try again"))));
                return;
            }
            const n = d.steps.length;
            const slider = h("input", { type: "range", class: "cr-range", min: "0", max: String(n - 1), value: String(S.step), "aria-label": "Step", "data-c": "slide" });
            const bar = h("div", { class: "cr-sbar" },
                h("button", { type: "button", class: "cr-ib", "data-c": "first", "aria-label": "First step", title: "First step (Home)" }, "⏮"),
                h("button", { type: "button", class: "cr-ib", "data-c": "prev", "aria-label": "Back one step", title: "Back (←)" }, "◀"),
                h("button", { type: "button", class: "cr-ib cr-play", "data-c": "play", "aria-label": "Play", title: "Play or pause (Space)" }, "▶"),
                h("button", { type: "button", class: "cr-ib", "data-c": "next", "aria-label": "Forward one step", title: "Forward (→)" }, "▶│"),
                h("button", { type: "button", class: "cr-ib", "data-c": "last", "aria-label": "Last step", title: "Last step (End)" }, "⏭"),
                slider,
                h("button", { type: "button", class: "cr-mini cr-speed", "data-c": "speed", title: "Playing speed" }, S.speed + "×"),
                h("span", { class: "cr-pos", "aria-live": "off" }));
            stepBox = h("div", { class: "cr-stepv", tabindex: "-1" });
            body.append(bar, S.stale ? h("p", { class: "cr-stale" }, "Your code changed. ", h("button", { type: "button", class: "cr-mini", "data-c": "retrace" }, "Record again")) : null, stepBox);
            prevStack = null;
            paintStep();
        };
        const paintStep = () => {
            const d = S.trace;
            if (!d || !stepBox || !stepBox.isConnected) return;
            const n = d.steps.length, st = d.steps[S.step];
            const stack = stateAt(S.step);
            const prev = S.step > 0 ? stateAt(S.step - 1) : [];
            const pos = body.querySelector(".cr-pos");
            if (pos) pos.textContent = "Step " + (S.step + 1) + " of " + n + (d.cut && S.step === n - 1 ? "+" : "");
            const sl = body.querySelector(".cr-range");
            if (sl && +sl.value !== S.step) sl.value = String(S.step);
            const src = (S.src[st.l - 1] || "").replace(/\s+$/, "");
            const ev = st.e === "c" ? "Calls " + st.n + "()" : st.e === "r" ? st.n + " returns " + (st.rv == null ? "None" : st.rv) : st.e === "e" ? "Error: " + (st.ex || "") : "";
            stepBox.textContent = "";
            stepBox.append(h("div", { class: "cr-sline" + (st.e === "e" ? " is-err" : st.e === "r" ? " is-ret" : "") },
                h("button", { type: "button", class: "cr-ln", "data-c": "line", "data-l": st.l, title: "Show line " + st.l + " in the code" }, "Line " + st.l),
                h("code", { class: "cr-sline__c" }, src.trim() || " "),
                ev ? h("span", { class: "cr-ev" }, ev) : null));
            // innermost call first; the calls that wait for it are listed under it
            const frames = stack.slice().reverse();
            frames.forEach((fr, fi) => {
                const pf = prev.find((p) => p.key === fr.key);
                const changed = st.f === fr.key && st.v ? Object.keys(st.v) : [];
                const card = h("div", { class: "cr-fr" + (fi === 0 ? " is-top" : " is-wait") },
                    h("div", { class: "cr-fr__h" }, h("span", { class: "cr-fr__n" }, fr.name === "<module>" ? "Your file" : fr.name + "()"), fi ? h("span", { class: "cr-fr__w" }, "waiting at line " + fr.line) : null, fr.ret != null ? h("span", { class: "cr-fr__r" }, "returns " + fr.ret) : null));
                if (fi === 0 || frames.length <= 3) {
                    const idxVars = fr.order.filter((k) => fr.vars[k] && isIdx(k, fr.vars[k][0])).map((k) => [k, fr.vars[k][0]]);
                    const list = h("dl", { class: "cr-vars" });
                    if (!fr.order.length) list.append(h("div", { class: "cr-dim" }, "No variables yet"));
                    fr.order.forEach((k) => {
                        const cell = fr.vars[k];
                        if (!cell) return;
                        const pv = pf ? pf.vars[k] : null;
                        const isNew = changed.includes(k);
                        const shapeEl = drawShape(k, cell, pv, idxVars.filter(([n]) => n !== k));
                        list.append(h("div", { class: "cr-var" + (isNew ? " is-new" : "") + (shapeEl ? " has-shape" : "") }, h("dt", null, k), h("dd", null, shapeEl ? null : h("code", null, cell[0]), shapeEl)));
                    });
                    card.append(list);
                }
                stepBox.append(card);
            });
            const out = d.out ? d.out.slice(0, st.o) : "";
            if (out) stepBox.append(h("div", { class: "cr-sout" }, h("div", { class: "cr-ob__t" }, "Printed so far"), h("pre", { class: "cr-pre" }, out)));
            if (S.step === n - 1) {
                if (d.err) stepBox.append(h("div", { class: "cr-err" }, d.err.line ? h("button", { type: "button", class: "cr-ln", "data-c": "line", "data-l": d.err.line }, "Line " + d.err.line) : null, h("span", { class: "cr-msg" }, d.err.msg)));
                else if (d.cut) stepBox.append(h("p", { class: "cr-dim" }, "Stopped recording after " + STEP_MAX + " steps. Step through a smaller input to see the rest."));
                else if (d.got != null) stepBox.append(h("p", { class: "cr-dim" }, "The test's answer: ", h("code", null, d.got)));
            }
            api.mark({ step: st.l, err: st.e === "e" ? st.l : 0 });
        };
        const togglePlay = () => {
            if (S.play) return stopPlay();
            if (!S.trace || !S.trace.steps.length) return;
            if (S.step >= S.trace.steps.length - 1) S.step = 0;
            const b = body.querySelector('[data-c="play"]');
            if (b) { b.textContent = "❚❚"; b.setAttribute("aria-label", "Pause"); }
            S.play = setInterval(() => go(S.step + 1), Math.round(420 / S.speed));
        };

        // ── Tests from the AI ──
        let aiCtl = null;
        const aiTests = async () => {
            if (aiCtl) return;
            if (!window.__aiStream) return api.toast("Ask AI isn't ready on this page.");
            const lg = lang(), code = api.code(), name = mainName(code, lg) || "solve";
            const prob = api.problem();
            const have = tests();
            const L = api.langName();
            const sample = lg === "python" ? name + "([2,7,11,15], 9) == [0,1]" : name + "([2,7,11,15], 9) === [0,1]";
            const prompt = "Write test cases for this coding problem, to run against my " + L + " solution.\n\nThe problem:\n\"\"\"\n" + String(prob || "").slice(0, 3500) + "\n\"\"\"\n\nMy code calls the function " + name + ".\n" + (have.length ? "Tests I already have (do not repeat them):\n" + have.join("\n") + "\n" : "") +
                "\nWrite 6 new tests: the smallest inputs, edge cases (empty input where allowed, one element, duplicates, negatives, the largest values the constraints allow, kept short) and one ordinary case. Work out each expected answer carefully by hand and check it against the problem's rules. " +
                "Each test is one line of " + (lg === "python" ? "Python" : "JavaScript") + ", in exactly this form:\n" + sample + "\nWrite linked lists and trees as plain lists in LeetCode's order, like [1,2,3] or [3,9,20,null,null,15,7]. If several answers are right, give one and add the comment " + (lg === "python" ? "# any order" : "// any order") + " only when order is the only difference.\nAnswer with only one fenced code block holding the test lines, nothing else.";
            aiCtl = new AbortController();
            setSum("Writing tests with AI...", "");
            draw();
            const r = await window.__aiStream(prompt, { mode: "code", signal: aiCtl.signal }).catch(() => ({ msg: "fail" }));
            aiCtl = null;
            if (r.stop) { setSum("", ""); return; }
            if (!r.text) { setSum("", ""); return api.toast(r.msg === "nokey" ? "Add a Groq or Gemini key in Ask AI first (Keys)." : r.msg && r.msg !== "fail" ? String(r.msg).slice(0, 160) : "The AI didn't answer. Try again in a moment."); }
            const m = /```[^\n]*\n([\s\S]*?)```/.exec(r.text);
            const raw = (m ? m[1] : r.text).split("\n").map((l) => l.trim()).filter((l) => l && l.includes("(") && /==/.test(l) && !have.includes(l));
            if (!raw.length) { setSum("", ""); return api.toast("The AI's answer had no tests I could use. Try again."); }
            const add = raw.slice(0, 10);
            const cm = lg === "python" ? "# " : "// ";
            const base = String(cur().tests || "").replace(/\s+$/, "");
            api.setTests((base ? base + "\n" : "") + cm + "from the AI (" + (r.by || "AI") + "): check the expected answers\n" + add.join("\n"));
            setSum("Added " + add.length + " tests", "ok");
            api.toast("Added " + add.length + " tests from the AI. Check each expected answer before you trust it.");
            S.editing = false;
            show("tests");
        };

        // ── Events ──
        root.addEventListener("click", (e) => {
            const t = e.target.closest("[data-p]");
            if (t && tabs.contains(t)) { stopPlay(); S.pane = t.dataset.p; S.editing = false; show(); return; }
            const b = e.target.closest("[data-c]");
            if (!b || b.tagName === "SELECT" || b.type === "range" || b.type === "checkbox") return;
            const c = b.dataset.c;
            if (c === "close") hide();
            else if (c === "stop") { stop(); setSum("Stopped", ""); draw(); }
            else if (c === "edit") { S.editing = true; S.pane = "tests"; draw(); }
            else if (c === "done") { S.editing = false; draw(); }
            else if (c === "fromq") {
                const lg = lang(), got = fromProblem(api.problem(), mainName(api.code(), lg), lg);
                if (!got.length) return api.toast("I couldn't find Input and Output examples in this problem. Type tests, or ask the AI.");
                const have = new Set(tests());
                const add = got.filter((l) => !have.has(l));
                if (!add.length) return api.toast("The problem's examples are already in your tests.");
                const base = String(cur().tests || "").replace(/\s+$/, "");
                api.setTests((base ? base + "\n" : "") + add.join("\n"));
                api.toast("Added " + add.length + " example" + (add.length === 1 ? "" : "s") + " from the problem.");
                draw();
            } else if (c === "ai") aiTests();
            else if (c === "line") { const l = +b.dataset.l; if (l) api.goLine(l); }
            else if (c === "step") trace(+b.dataset.i);
            else if (c === "trace") { const sel = body.querySelector('[data-c="tsel"]'); trace(sel && sel.value !== "" ? +sel.value : -1); }
            else if (c === "retrace") trace(S.traceIdx != null && S.traceIdx < tests().length ? S.traceIdx : null);
            else if (c === "first") { stopPlay(); go(0); }
            else if (c === "last") { stopPlay(); go(Infinity); }
            else if (c === "prev") { stopPlay(); go(S.step - 1); }
            else if (c === "next") { stopPlay(); go(S.step + 1); }
            else if (c === "play") togglePlay();
            else if (c === "speed") { S.speed = S.speed >= 4 ? 0.5 : S.speed * 2; b.textContent = S.speed + "×"; if (S.play) { stopPlay(); togglePlay(); } }
        });
        root.addEventListener("change", (e) => {
            const c = e.target.dataset && e.target.dataset.c;
            if (c === "ao") { api.setAo(e.target.checked); if (S.res.length) runAll(); }
        });
        let slideRaf = 0;
        root.addEventListener("input", (e) => { if (e.target.dataset && e.target.dataset.c === "slide") { stopPlay(); const v = +e.target.value; cancelAnimationFrame(slideRaf); slideRaf = requestAnimationFrame(() => go(v)); } });
        root.addEventListener("keydown", (e) => {
            if (e.target.closest("textarea, input[type=text], select")) return;
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (S.run) stop(); else hide(); return; }
            if (S.pane !== "step" || !S.trace) return;
            const k = e.key;
            if (k === "ArrowRight" || k === "ArrowLeft") { if (e.target.type === "range") return; e.preventDefault(); stopPlay(); go(S.step + (k === "ArrowRight" ? 1 : -1)); }
            else if (k === "Home" || k === "End") { e.preventDefault(); stopPlay(); go(k === "Home" ? 0 : Infinity); }
            else if (k === " " && !e.target.closest("button")) { e.preventDefault(); togglePlay(); }
        });

        return {
            run: () => { S.editing = false; return runAll(); },
            tests: () => { if (!S.open) { S.editing = !tests().length ? false : S.editing; show("tests"); } else if (S.pane === "tests") hide(); else show("tests"); },
            step: () => trace(null),
            toggle: () => (root.hidden ? show() : hide()),
            get open() { return S.open; },
            get busy() { return !!S.run; },
            // the code changed: a recorded trace no longer matches it
            changed() { if (S.trace && !S.stale) { S.stale = true; stopPlay(); if (S.pane === "step" && S.open) drawStep(); } },
            // another solution tab, or another language
            tab() {
                if (S.run) stop();
                stopPlay();
                S.res = []; S.trace = null; S.file = null; S.stale = false; S.editing = false;
                setSum("", "");
                api.mark({});
                if (S.open) draw();
            },
            stop,
            destroy() { stop(); if (ro) ro.disconnect(); root.remove(); host.classList.remove("has-cr"); },
            warm(lg) { const rn = runner(lg); if (rn && !rn.loaded && !rn.busy) rn.call({ op: "warm", lang: lg }, 0).catch(() => {}); },
        };
    }
    window.__coderun = { mount, runners, fromProblem, jsKinds, mainName, testLines, callPart, release() { runners.py.kill({ kind: "idle" }); runners.js.kill({ kind: "idle" }); } };
})();
