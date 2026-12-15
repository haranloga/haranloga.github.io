const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

class ThemeToggle extends HTMLElement {
    darkIcon = `<%= render("./_icons/moon-line.svg")%>`;
    lightIcon = `<%= render("./_icons/sun-line.svg")%>`;

    connectedCallback() {
        this.style.display = "inline-flex";
        this.render();
    }

    currentTheme() {
        return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    }

    render() {
        const theme = this.currentTheme();
        const next = theme === "dark" ? "light" : "dark";
        this.innerHTML = `<button type="button" class="theme-toggle" aria-label="Switch to ${next} theme" title="Switch to ${next} theme"><i class="icon">${theme === "dark" ? this.darkIcon : this.lightIcon}</i></button>`;
        this.querySelector("button").addEventListener("click", () => {
            document.documentElement.setAttribute("data-theme", next);
            try { localStorage.setItem("theme", next); } catch {}
            this.render();
            this.querySelector("button").focus();
        });
    }
}
customElements.define("theme-toggle", ThemeToggle);

class QuoteLink extends HTMLElement {
    quotesIcon = `<%= render("./_icons/double-quotes-r.svg")%>`;

    static get observedAttributes() {
        return ["href"];
    }

    attributeChangedCallback() {
        this.render();
    }

    connectedCallback() {
        this.style.display = "inline-flex";
        this.render();
    }

    render() {
        this.innerHTML = `<a href="${this.getAttribute("href") || ""}" class="inline-flex items-baseline" style="color: var(--accent); font-size: 12px; transform: translateY(-6px);"><span>[</span><i class="icon" style="width: 12px;">${this.quotesIcon}</i><span>]</span></a>`;
    }
}
customElements.define("q-l", QuoteLink);

// Images still downloading fade in when ready (already-loaded ones are left alone),
// and blocks that start below the fold ease in once as they scroll into view.
// Anything visible on first paint is never hidden, so there's no flash.
const REVEAL = [
    ".proj-card",
    ".post-row",
    ".feature-list > li",
    ".section-head",
    ".topic-grid > *",
    ".tag-index > *",
    ".about-section",
    ".prose > figure",
    ".prose > pre",
    ".prose > table",
    ".prose > .pdf-viewer",
    ".post-footer",
].join(",");

function initMotion() {
    document.querySelectorAll(".proj-card__img, .prose img, .about img").forEach((img) => {
        if (img.complete && img.naturalWidth) return;
        img.classList.add("img-pending");
        const done = () => {
            img.classList.remove("img-pending");
            img.classList.add("img-loaded");
        };
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
    });

    if (!prefersReducedMotion() && "IntersectionObserver" in window) {
        const fold = window.innerHeight;
        const targets = Array.from(document.querySelectorAll(REVEAL)).filter(
            (el) => !el.parentElement.closest(REVEAL) && el.getBoundingClientRect().top > fold
        );
        const io = new IntersectionObserver(
            (entries) => {
                let i = 0;
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    const el = entry.target;
                    io.unobserve(el);
                    const delay = Math.min(i++, 4) * 70;
                    el.style.setProperty("--reveal-delay", delay + "ms");
                    el.classList.add("revealed");
                    // Hand the element back its own transitions once it has settled
                    setTimeout(() => {
                        el.classList.remove("will-reveal", "revealed");
                        el.style.removeProperty("--reveal-delay");
                    }, delay + 700);
                });
            },
            { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
        );
        targets.forEach((el) => {
            el.classList.add("will-reveal");
            io.observe(el);
        });
    }
}

// Copy buttons, long-code collapse and click-to-zoom images for prose in
// scope: the whole page on load, and unlocked content on protected pages
// ── Code colouring in the browser ──
// Posts and books are coloured when they are built (highlight.js). This colours what the build left plain: blocks
// with no language or an unknown one, HTTP requests and responses (often labelled as something else), Ask AI
// answers and notes. It builds text nodes and spans only (never HTML from the code), so nothing in a block can run,
// and copying gives back exactly the same text. Classes are highlight.js's, so the site's colours apply.
const codeColor = (() => {
    const W = (s) => new Set(s.split(" "));
    const KW = {
        shell: W("if then else elif fi for while until do done case esac in function select return exit export local readonly unset source alias"),
        shellB: W("sudo doas time nohup echo printf cd ls cat grep egrep sed awk cut sort uniq head tail wc find xargs curl wget nc ncat nmap ssh scp rsync chmod chown mkdir rm cp mv touch ln tar gzip gunzip zip unzip python python3 pip pip3 node npm npx git docker kubectl systemctl service apt apt-get yum dnf brew make gcc openssl base64 xxd hexdump strings file id whoami ps kill env set which man less more tee tr diff patch ping dig nslookup host ip ifconfig netstat ss iptables mount umount df du free uname hostname crontab jq aws gcloud az terraform"),
        py: W("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case"),
        pyB: W("print len range list dict set tuple str int float bool open enumerate zip map filter sorted reversed sum min max abs any all isinstance type super object input iter next round hash id repr format getattr setattr hasattr self cls heapq collections deque defaultdict Counter"),
        js: W("break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new return super switch this throw try typeof var void while with yield async await of static get set from as interface type enum implements private public protected readonly declare namespace keyof"),
        jsB: W("console window document JSON Math Object Array String Number Boolean Promise Map Set Date RegExp Error Symbol require module process fetch setTimeout parseInt parseFloat"),
        lit: W("true false null undefined NaN Infinity None True False nil"),
        sql: W("select from where and or not insert into values update set delete create alter drop table view index join inner left right outer full cross on as group by order having limit offset union all distinct case when then else end is null like in between exists primary key foreign references default unique with returning desc asc grant revoke begin commit rollback database schema if procedure function trigger declare exec execute top count sum avg min max cast"),
        ps: W("if else elseif foreach for while do until switch function filter param begin process end return break continue try catch finally throw trap in exit"),
        clike: W("auto break case catch char class const continue default delete do double else enum explicit extern float for friend goto if inline int long namespace new operator private protected public register return short signed sizeof static struct switch template this throw try typedef union unsigned using virtual void volatile while bool boolean byte extends final implements import instanceof interface native package super synchronized throws transient abstract func go chan defer fallthrough map range select type var fn let mut impl trait pub use mod crate match loop where async await move ref self Self dyn struct string val fun when object override data sealed internal lateinit companion is in out suspend vector unordered_map std"),
        yaml: W("true false yes no on off null"),
    };
    const LANG = {
        sh: "shell", bash: "shell", zsh: "shell", shell: "shell", console: "shell", ksh: "shell", fish: "shell", dockerfile: "shell", docker: "shell", makefile: "shell",
        ps: "ps", ps1: "ps", pwsh: "ps", powershell: "ps", posh: "ps",
        py: "py", python: "py", python3: "py", py3: "py", ipython: "py",
        js: "js", javascript: "js", jsx: "js", ts: "js", typescript: "js", tsx: "js", node: "js", mjs: "js", cjs: "js",
        json: "json", jsonc: "json", json5: "json", jsonl: "json", ndjson: "json",
        yml: "yaml", yaml: "yaml",
        sql: "sql", mysql: "sql", postgres: "sql", postgresql: "sql", psql: "sql", sqlite: "sql", plsql: "sql", tsql: "sql", mssql: "sql",
        http: "http", https: "http", request: "http", response: "http", rest: "http",
        xml: "xml", html: "xml", svg: "xml", xhtml: "xml", vue: "xml", htm: "xml",
        ini: "ini", toml: "ini", conf: "ini", cfg: "ini", env: "ini", properties: "ini", dotenv: "ini",
        c: "clike", h: "clike", cpp: "clike", "c++": "clike", cc: "clike", hpp: "clike", java: "clike", go: "clike", golang: "clike", rust: "clike", rs: "clike", cs: "clike", csharp: "clike", "c#": "clike", kotlin: "clike", kt: "clike", swift: "clike", php: "clike", scala: "clike", dart: "clike", groovy: "clike",
        diff: "diff", patch: "diff",
    };
    const PLAIN = W("text plaintext plain txt output none nohighlight log");
    const HTTP_START = /^(?:(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|CONNECT|TRACE)\s+\S+(?:\s+HTTP\/\d(?:\.\d)?)?|HTTP\/\d(?:\.\d)?\s+\d{3}\b.*)\s*$/;
    const firstLine = (t) => { const m = t.match(/^\s*([^\r\n]*)/); return m ? m[1] : ""; };
    // What a block with no (or a plain) label most likely is. "strong" means sure enough for a block labelled text
    function guess(t) {
        const s = t.slice(0, 4000), f = firstLine(s), lines = s.split(/\r?\n/).filter((l) => l.trim()).slice(0, 40);
        if (HTTP_START.test(f)) return ["http", true];
        const tr = s.trim();
        if (/^[[{]/.test(tr)) { try { JSON.parse(t.trim()); return ["json", true]; } catch (e) { if (/"[^"\n]+"\s*:/.test(s)) return ["json", true]; } }
        if (/^<(?:[!?a-zA-Z])/.test(tr) && /<\/[a-zA-Z]|\/>/.test(s)) return ["xml", true];
        if (/^\s*(?:select|insert\s+into|update\s+\w+\s+set|delete\s+from|create\s+(?:table|index|view|database)|alter\s+table|drop\s+table|with\s+\w+\s+as)\b/i.test(s)) return ["sql", false];
        if (/^#!.*\b(?:ba|z)?sh\b/.test(s)) return ["shell", false];
        if (/^#!.*python/.test(s)) return ["py", false];
        if (/\b(?:Get|Set|New|Remove|Invoke|Import|Export|Write|Add|Start|Stop|Test|Select|Where|ForEach|Out|Convert(?:To|From))-[A-Z]\w+/.test(s) || /^\s*\$\w+\s*=\s*/m.test(s) && /-[A-Z]\w+\s/.test(s)) return ["ps", false];
        let py = 0, js = 0, sh = 0, yml = 0, cl = 0;
        for (const l of lines) {
            if (/^\s*(?:for|while|if|elif|else|try|except|with)\b[^;{}]*:\s*$|\b(?:return|=|==)\s*(?:True|False|None)\b|\b(?:range|len|enumerate)\(|^\s*(?:def|class)\s+\w+.*:\s*$|^\s*(?:import \w+|from \S+ import )|^\s*(?:elif|except|with)\b.*:\s*$|\bself\.|^\s*print\(/.test(l)) py++;
            if (/\b(?:const|let|var)\s+\w+\s*=|=>|\bfunction\s*\w*\s*\(|console\.log|require\(|^\s*import .* from ['"]|^\s*export\s/.test(l)) js++;
            if (/^\s*(?:\$|#)\s+\w|^\s*(?:sudo|apt(?:-get)?|curl|wget|nc|nmap|cd|ls|cat|grep|echo|export|chmod|pip3?|git|docker|kubectl|ssh|ping|python3?\s+\S+\.py)\b|\s\|\s*(?:grep|awk|sed|sort|head|tail|wc)\b/.test(l)) sh++;
            if (/^\s*(?:- )?[\w.-]+:(?:\s|$)/.test(l) && !/[;{}()]/.test(l)) yml++;
            if (/^\s*#include\b|^\s*(?:public|private|static)\s|;\s*$|^\s*(?:func|fn|package)\s|\b(?:int|void|String)\s+\w+\s*\(/.test(l)) cl++;
        }
        if (!lines.some((l) => /[(){}[\]=;$<>|]/.test(l))) return [null, false]; // prose, a list of words, a tree of names
        const n = Math.max(1, lines.length), best = [["py", py], ["js", js], ["shell", sh], ["yaml", yml], ["clike", cl]].sort((a, b) => b[1] - a[1])[0];
        if (best[1] && (best[1] >= 2 || best[1] / n >= 0.5)) { if (best[0] === "yaml" && best[1] / n < 0.6) return [null, false]; return [best[0], false]; }
        return [null, false];
    }
    // ── Tokenizers: each returns [class, text] pairs whose texts join back to the input exactly ──
    const STR = (q) => new RegExp(q + "(?:[^" + q + "\\\\\\n]|\\\\.)*(?:" + q + "|$)", "y");
    function scan(t, rules, word) {
        const out = []; let i = 0, plain = "";
        const push = (c, s) => { if (!s) return; if (!c) { plain += s; return; } if (plain) { out.push([null, plain]); plain = ""; } out.push([c, s]); };
        while (i < t.length) {
            let hit = false;
            for (const [re, cls] of rules) {
                re.lastIndex = i;
                const m = re.exec(t);
                if (m && m[0].length) { push(typeof cls === "function" ? cls(m[0], t, i + m[0].length) : cls, m[0]); i += m[0].length; hit = true; break; }
            }
            if (hit) continue;
            const wm = /[A-Za-z_$][\w$-]*|\s+|./y; wm.lastIndex = i;
            const w = wm.exec(t)[0];
            push(word ? word(w, t, i + w.length) : null, w); i += w.length;
        }
        if (plain) out.push([null, plain]);
        return out;
    }
    const num = [/(?:0x[\da-fA-F]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/y, "hljs-number"];
    const nextIs = (t, j, re) => { const r = new RegExp("\\s*" + re.source, "y"); r.lastIndex = j; return r.test(t); };
    const kw = (set, b, opts) => (w, t, j) => {
        const k = opts && opts.ci ? w.toLowerCase() : w;
        if (set.has(k)) return "hljs-keyword";
        if (KW.lit.has(w)) return "hljs-literal";
        if (b && b.has(w)) return "hljs-built_in";
        if (/^[A-Za-z_$][\w$]*$/.test(w) && nextIs(t, j, /\(/)) return "hljs-title function_";
        return null;
    };
    const T = {};
    T.json = (t) => scan(t, [[/"(?:[^"\\\n]|\\.)*"?/y, (s, x, j) => (nextIs(x, j, /:/) ? "hljs-attr" : "hljs-string")], [/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y, "hljs-number"], [/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y, "hljs-comment"]],
        (w) => (w === "true" || w === "false" || w === "null" ? "hljs-literal" : null));
    T.py = (t) => scan(t, [[/#[^\n]*/y, "hljs-comment"], [/[rRbBuUfF]{0,2}("""|''')[\s\S]*?(?:\1|$)/y, "hljs-string"], [/[rRbBuUfF]{0,2}(?:"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)/y, "hljs-string"], [/@[\w.]+/y, "hljs-meta"], num],
        (w, t, j) => { if (/^(?:def|class)$/.test(w)) return "hljs-keyword"; return kw(KW.py, KW.pyB)(w, t, j); });
    T.js = (t) => scan(t, [[/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y, "hljs-comment"], [STR('"'), "hljs-string"], [STR("'"), "hljs-string"], [/`(?:[^`\\]|\\[\s\S])*`?/y, "hljs-string"], num], kw(KW.js, KW.jsB));
    T.clike = (t) => scan(t, [[/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y, "hljs-comment"], [/^\s*#\s*\w+[^\n]*/my, "hljs-meta"], [STR('"'), "hljs-string"], [/'(?:[^'\\\n]|\\.){0,8}'/y, "hljs-string"], [/`[^`]*`?/y, "hljs-string"], num], kw(KW.clike, null));
    T.sql = (t) => scan(t, [[/--[^\n]*|#[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y, "hljs-comment"], [/'(?:[^']|'')*'?/y, "hljs-string"], [/"(?:[^"])*"?|`[^`]*`?/y, "hljs-variable"], num], kw(KW.sql, null, { ci: true }));
    T.shell = (t) => {
        let start = true;
        return scan(t, [[/(?:^|\s)#[^\n]*/y, (s) => (/^\s*#!/.test(s) ? "hljs-meta" : "hljs-comment")], [/"(?:[^"\\]|\\[\s\S])*"?/y, "hljs-string"], [/'[^']*'?/y, "hljs-string"], [/\$\{[^}\n]*\}?|\$\(|\$[\w@#?*!$-]+/y, "hljs-variable"],
            [/(?:^|\n)[ \t]*(?:[\w.-]+@[\w.-]+:[^\n$#]*[$#]|[$#❯>%])(?=[ \t])/y, () => { start = true; return "hljs-meta"; }], [/\s--?[A-Za-z][\w-]*/y, "hljs-attr"], num],
            (w) => { if (/\n/.test(w)) { start = true; return null; } if (/^\s+$/.test(w)) return null; if (w === "|" || w === ";" || w === "&") { start = true; return null; }
                const first = start; start = false; if (KW.shell.has(w)) { start = true; return "hljs-keyword"; } if (first && KW.shellB.has(w)) { if (/^(?:sudo|doas|time|nohup)$/.test(w)) start = true; return "hljs-built_in"; } return null; });
    };
    T.ps = (t) => scan(t, [[/<#[\s\S]*?(?:#>|$)/y, "hljs-comment"], [/#[^\n]*/y, "hljs-comment"], [/"(?:[^"`]|`[\s\S])*"?/y, "hljs-string"], [/'(?:[^']|'')*'?/y, "hljs-string"], [/\$(?:\{[^}]*\}?|[\w:]+)/y, "hljs-variable"], [/\[[\w.]+\]/y, "hljs-type"], [/-[A-Za-z]\w*/y, "hljs-attr"], [/\b[A-Z][a-z]+-[A-Z][A-Za-z]+\b/y, "hljs-built_in"], num],
        (w) => (KW.ps.has(w.toLowerCase()) ? "hljs-keyword" : null));
    T.yaml = (t) => scan(t, [[/#[^\n]*/y, "hljs-comment"], [/(?:^|\n)[ \t]*(?:- +)?[\w.$/-]+(?=:(?:[ \t]|$|\n))/y, "hljs-attr"], [/"(?:[^"\\\n]|\\.)*"?|'(?:[^'\n]|'')*'?/y, "hljs-string"], [/[&*][\w-]+|!!?\w+/y, "hljs-meta"], [/^---$|^\.\.\.$/my, "hljs-meta"], num],
        (w) => (KW.yaml.has(w.toLowerCase()) ? "hljs-literal" : null));
    T.ini = (t) => scan(t, [[/(?:^|\n)[ \t]*[;#][^\n]*/y, "hljs-comment"], [/(?:^|\n)[ \t]*\[[^\]\n]*\]?/y, "hljs-section"], [/(?:^|\n)[ \t]*[\w.$-]+(?=[ \t]*[=:])/y, "hljs-attr"], [/"(?:[^"\\\n]|\\.)*"?|'[^'\n]*'?/y, "hljs-string"], num], (w) => (KW.lit.has(w) ? "hljs-literal" : null));
    T.xml = (t) => scan(t, [[/<!--[\s\S]*?(?:-->|$)/y, "hljs-comment"], [/<!\[CDATA\[[\s\S]*?(?:\]\]>|$)/y, "hljs-string"], [/<[!?][^>]*>?/y, "hljs-meta"], [/<\/?[\w:.-]+/y, "hljs-name"], [/\/?>/y, "hljs-name"], [/[\w:.-]+(?==)/y, "hljs-attr"], [/"[^"]*"?|'[^']*'?/y, "hljs-string"], [/&[#\w]+;/y, "hljs-symbol"]]);
    T.diff = (t) => (t.match(/[^\n]*\n|[^\n]+/g) || []).map((l) => [/^\+/.test(l) ? "hljs-addition" : /^-/.test(l) ? "hljs-deletion" : /^@@/.test(l) ? "hljs-meta" : null, l]);
    T.form = (t) => scan(t, [[/[^=&\s]+(?==)/y, "hljs-attr"], [/[=&]/y, "hljs-meta"], [/[^=&\s]+/y, "hljs-string"]]);
    // HTTP: start line, headers, a blank line, then the body coloured as what Content-Type says (or as it looks).
    // Several messages in one block (a request, then its response) each start over. Chunked sizes and multipart
    // boundaries get their own colour. CRLF line ends are kept as they are.
    T.http = (t) => {
        const out = [], lines = t.match(/[^\n]*\n|[^\n]+/g) || [];
        let st = "start", type = "", chunked = false, boundary = "", body = "";
        const flush = () => {
            if (!body) return;
            const ct = type.toLowerCase();
            let lang = /json/.test(ct) ? "json" : /xml|html/.test(ct) ? "xml" : /x-www-form-urlencoded/.test(ct) ? "form" : /javascript/.test(ct) ? "js" : /yaml/.test(ct) ? "yaml" : null;
            if (!lang) lang = guess(body)[0];
            if (boundary || chunked) {
                (body.match(/[^\n]*\n|[^\n]+/g) || []).forEach((l) => {
                    const s = l.replace(/\r?\n$/, "");
                    if (boundary && (s === "--" + boundary || s === "--" + boundary + "--")) out.push(["hljs-meta", l]);
                    else if (boundary && /^[\w-]+:\s/.test(s)) { const c = s.indexOf(":"); out.push(["hljs-attr", l.slice(0, c)], [null, ":"], ["hljs-string", l.slice(c + 1)]); }
                    else if (chunked && /^[\da-fA-F]+(?:;.*)?$/.test(s)) out.push(["hljs-number", l]);
                    else out.push(...(T[lang] && lang !== "http" ? T[lang](l) : [[null, l]]));
                });
            } else out.push(...(lang && lang !== "http" && T[lang] ? T[lang](body) : [[null, body]]));
            body = "";
        };
        for (const l of lines) {
            const s = l.replace(/\r?\n$/, "");
            if (st !== "head" && HTTP_START.test(s)) {
                flush(); st = "head"; type = ""; chunked = false; boundary = "";
                const m = s.match(/^(\S+)(\s+)(\S+)(.*)$/);
                if (/^HTTP\//.test(s)) { const r = s.match(/^(HTTP\/[\d.]+)(\s+)(\d{3})(.*)$/); out.push(["hljs-meta", r[1]], [null, r[2]], ["hljs-number", r[3]], ["hljs-string", r[4]]); }
                else out.push(["hljs-keyword", m[1]], [null, m[2]], ["hljs-string", m[3]], ["hljs-meta", m[4]]);
                out.push([null, l.slice(s.length)]);
                continue;
            }
            if (st === "head") {
                if (!s.trim()) { st = "body"; out.push([null, l]); continue; }
                const c = s.indexOf(":");
                if (c > 0 && /^[\w-]+$/.test(s.slice(0, c))) {
                    const name = s.slice(0, c), val = s.slice(c + 1);
                    if (/^content-type$/i.test(name)) { type = val; const b = val.match(/boundary=("?)([^";]+)\1/i); if (b) boundary = b[2]; }
                    if (/^transfer-encoding$/i.test(name) && /chunked/i.test(val)) chunked = true;
                    out.push(["hljs-attr", name], [null, ":"], ["hljs-string", val + l.slice(s.length)]);
                } else out.push([null, l]);
                continue;
            }
            if (st === "start") { out.push([null, l]); continue; }
            body += l;
        }
        flush();
        return out;
    };
    const MAX = 200000;
    // Colours one <code> or <pre> element in place. lang: its label ("" for none). Returns the language used, or ""
    function colorEl(el, lang) {
        const text = el.textContent;
        if (!text || text.length > MAX) return "";
        let l = (lang || "").toLowerCase().replace(/^language-/, "");
        let kind = LANG[l] || "";
        const plainLabel = !l || PLAIN.has(l) || !kind;
        if (HTTP_START.test(firstLine(text)) && kind !== "http") kind = "http"; // an HTTP message, whatever its label says
        else if (plainLabel) { const [g, strong] = guess(text); if (!g || (l && PLAIN.has(l) && !strong)) return ""; kind = g; }
        if (!T[kind]) return "";
        let toks;
        try { toks = T[kind](text); } catch (e) { return ""; }
        if (toks.map((x) => x[1]).join("") !== text) return ""; // never change what the block says
        const frag = document.createDocumentFragment();
        let c = null, buf = "";
        const put = () => { if (!buf) return; if (c) { const sp = document.createElement("span"); sp.className = c; sp.textContent = buf; frag.appendChild(sp); } else frag.appendChild(document.createTextNode(buf)); buf = ""; };
        toks.forEach(([k, s]) => { if (k !== c) { put(); c = k; } buf += s; });
        put();
        el.textContent = "";
        el.appendChild(frag);
        el.classList.add("cx");
        el.dataset.cx = kind;
        return kind;
    }
    const labelOf = (el) => { const m = (el.className || "").match(/(?:^|\s)language-([\w#+.-]+)/); return m ? m[1] : ""; };
    // Book and post code blocks: only those the build left plain, and HTTP messages it coloured as something else
    function colorBlocks(scope) {
        const list = [...(scope || document).querySelectorAll("pre > code")].filter((c) => !c.classList.contains("cx"));
        let i = 0;
        const step = () => {
            const end = Math.min(list.length, i + 25);
            for (; i < end; i++) {
                const c = list[i], lang = labelOf(c);
                if (/^(?:markmap|terminal|mermaid)$/.test(lang)) continue;
                const coloured = !!c.querySelector("span");
                if (coloured && !(lang !== "http" && HTTP_START.test(firstLine(c.textContent)))) continue;
                colorEl(c, lang);
            }
            if (i < list.length) setTimeout(step, 16);
        };
        step();
    }
    return { colorEl, colorBlocks, guess, tokens: (t, k) => (T[k] ? T[k](t) : [[null, t]]) };
})();
window.__codeColor = codeColor;

// ── Glossary pop-ups (locked pages) ──
// /glossary.json holds short definitions. The first use of each term in a section (between headings) gets a dotted
// underline; hover with a mouse or the S Pen, tap, or focus it and press Enter to see the definition in a small card.
// Never inside code, links, headings, buttons or notes. The words are not changed, so highlights, ink anchors,
// search and copying work as before. Turned off with the card's "Hide term pop-ups" (localStorage gl-off).
const glossary = (() => {
    let terms = null, re = null, loading = null, card = null, cur = null, pinned = false, tOpen = 0, tClose = 0;
    const SKIP = "pre, code, kbd, samp, a, button, input, textarea, select, label, svg, script, style, h1, h2, h3, h4, h5, h6, .gl, .hl-ai, .ce-pins, .hl-tool, .hl-pop, .katex, .mindmap, .mock-bar, .nb-bar, .bk-foot, .locked__answers, .locked__cards, .ai-card, .fc, [contenteditable]";
    const isOff = () => { try { return localStorage.getItem("gl-off") === "1"; } catch (e) { return false; } };
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    function build(data) {
        const list = (data && Array.isArray(data.terms) ? data.terms : []).filter((x) => x && typeof x.t === "string" && typeof x.d === "string" && x.t.length < 60 && x.d.length < 600);
        const names = [];
        list.forEach((x, i) => [x.t].concat(Array.isArray(x.aka) ? x.aka : []).forEach((n) => { if (typeof n === "string" && n.trim().length > 1) names.push({ n: n.trim(), i, cs: !!x.cs }); }));
        names.sort((a, b) => b.n.length - a.n.length);
        terms = { list, byLower: new Map(), byExact: new Map() };
        names.forEach((x) => { terms.byExact.set(x.n, x); if (!terms.byLower.has(x.n.toLowerCase())) terms.byLower.set(x.n.toLowerCase(), x); });
        re = names.length ? new RegExp("(^|[^A-Za-z0-9_])(" + names.map((x) => esc(x.n)).join("|") + ")(?![A-Za-z0-9_])", "gi") : null;
    }
    function load() {
        if (terms) return Promise.resolve(terms);
        if (loading) return loading;
        const sc = document.querySelector('script[src*="/components.js"]');
        const v = sc ? (sc.getAttribute("src").match(/[?&]v=([\w]+)/) || [])[1] : "";
        loading = fetch("/glossary.json" + (v ? "?v=" + v : ""), { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).then((d) => { build(d); return terms; }).catch(() => { loading = null; return null; });
        return loading;
    }
    // Which term a matched piece of text is, or null (an acronym only counts in capitals: "sam" is not SAM)
    function which(s) {
        const ex = terms.byExact.get(s);
        if (ex) return ex.i;
        const lo = terms.byLower.get(s.toLowerCase());
        return lo && !lo.cs ? lo.i : -1;
    }
    // One pass at a time: two passes over the same page would each mark a term's first use
    let queue = Promise.resolve();
    const mark = (scope) => (queue = queue.then(() => markNow(scope)).catch(() => 0));
    async function markNow(scope) {
        if (isOff() || !scope || !scope.querySelectorAll) return 0;
        if (!(await load()) || !re) return 0;
        const roots = scope.matches && scope.matches(".prose") ? [scope] : [...scope.querySelectorAll(".prose")].filter((p) => !p.parentElement || !p.parentElement.closest(".prose"));
        let made = 0;
        for (const root of roots) {
            const jobs = [];
            let seen = new Set();
            const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
                acceptNode: (n) => {
                    if (n.nodeType === 1) {
                        if (/^H[1-3]$/.test(n.tagName)) seen = new Set(); // a new section
                        if (n.classList.contains("gl")) seen.add(+n.dataset.g); // marked by an earlier pass
                        return n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
                    }
                    return n.data.trim().length > 1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
                },
            });
            let n;
            while ((n = w.nextNode())) jobs.push([n, seen]);
            for (const [node, set] of jobs) {
                if (made >= 600) break;
                if (!node.parentNode || !root.contains(node)) continue;
                const text = node.data, cuts = [];
                re.lastIndex = 0;
                let m;
                while ((m = re.exec(text))) {
                    const i = which(m[2]);
                    if (i >= 0 && !set.has(i)) { set.add(i); cuts.push([m.index + m[1].length, m[2].length, i]); }
                    if (m[0].length === 0) re.lastIndex++;
                    else re.lastIndex = m.index + m[1].length + m[2].length;
                }
                if (!cuts.length) continue;
                const frag = document.createDocumentFragment();
                let at = 0;
                cuts.forEach(([s, len, i]) => {
                    if (s > at) frag.appendChild(document.createTextNode(text.slice(at, s)));
                    const sp = document.createElement("span");
                    sp.className = "gl";
                    sp.tabIndex = 0;
                    sp.setAttribute("role", "button");
                    sp.setAttribute("aria-expanded", "false");
                    sp.dataset.g = String(i);
                    sp.textContent = text.slice(s, s + len);
                    frag.appendChild(sp);
                    at = s + len; made++;
                });
                if (at < text.length) frag.appendChild(document.createTextNode(text.slice(at)));
                node.parentNode.replaceChild(frag, node);
            }
        }
        return made;
    }
    function unmark(scope) {
        (scope || document).querySelectorAll("span.gl").forEach((sp) => { const p = sp.parentNode; p.replaceChild(document.createTextNode(sp.textContent), sp); p.normalize(); });
        close(true);
    }
    function place() {
        if (!card || !cur || !cur.isConnected) return close(true);
        const r = cur.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
        const cw = Math.min(340, vw - 16);
        card.style.width = cw + "px";
        const ch = card.offsetHeight || 120;
        const left = Math.max(8, Math.min(vw - cw - 8, r.left + r.width / 2 - cw / 2));
        const below = r.bottom + 8 + ch < vh - 8 || r.top - 8 - ch < 8;
        card.style.left = left + "px";
        card.style.top = (below ? r.bottom + 8 : r.top - 8 - ch) + "px";
        card.classList.toggle("is-above", !below);
    }
    function open(sp, pin) {
        clearTimeout(tClose); clearTimeout(tOpen);
        if (!terms) return;
        const x = terms.list[+sp.dataset.g];
        if (!x) return;
        if (cur && cur !== sp) cur.setAttribute("aria-expanded", "false");
        cur = sp; pinned = !!pin || pinned && card && card.isConnected;
        if (!card) {
            card = document.createElement("div");
            card.className = "gl-card";
            card.id = "gl-card";
            card.setAttribute("role", "dialog");
            card.addEventListener("pointerenter", () => clearTimeout(tClose));
            card.addEventListener("pointerleave", (e) => { if (!pinned && e.pointerType !== "touch") later(); });
            card.addEventListener("click", (e) => {
                const b = e.target.closest && e.target.closest("button");
                if (!b) return;
                if (b.dataset.a === "x") { const f = cur; close(true); if (f) f.focus({ preventScroll: true }); }
                else if (b.dataset.a === "off") {
                    try { localStorage.setItem("gl-off", "1"); } catch (er) { /* blocked */ }
                    unmark(document);
                    if (window.__toast) window.__toast("Term definitions are off. You can turn them back on in the library's Data and backup dialog.");
                }
            });
        }
        card.innerHTML = '<div class="gl-card__head"><b class="gl-card__t"></b><span class="gl-card__c"></span><button type="button" class="gl-card__x" data-a="x" aria-label="Close">&times;</button></div><p class="gl-card__d"></p><button type="button" class="gl-card__off" data-a="off">Hide term pop-ups</button>';
        card.querySelector(".gl-card__t").textContent = x.t;
        card.querySelector(".gl-card__c").textContent = x.c || "";
        card.querySelector(".gl-card__d").textContent = x.d;
        card.setAttribute("aria-label", x.t);
        if (!card.isConnected) document.body.appendChild(card);
        sp.setAttribute("aria-expanded", "true");
        sp.setAttribute("aria-controls", "gl-card");
        place();
    }
    function close(now) {
        clearTimeout(tOpen); clearTimeout(tClose);
        if (cur) cur.setAttribute("aria-expanded", "false");
        if (card) card.remove();
        cur = null; pinned = false;
    }
    const later = () => { clearTimeout(tClose); tClose = setTimeout(() => { if (!pinned) close(); }, 250); };
    const target = (e) => (e.target && e.target.closest ? e.target.closest("span.gl") : null);
    document.addEventListener("pointerover", (e) => {
        const sp = target(e);
        if (!sp || e.pointerType === "touch" || document.documentElement.classList.contains("ink-on")) return;
        clearTimeout(tClose);
        if (cur === sp) return;
        clearTimeout(tOpen); tOpen = setTimeout(() => open(sp, false), 350);
    });
    document.addEventListener("pointerout", (e) => {
        const sp = target(e);
        if (!sp || e.pointerType === "touch" || (e.relatedTarget && sp.contains(e.relatedTarget))) return;
        clearTimeout(tOpen);
        if (cur === sp && !pinned) later();
    });
    document.addEventListener("click", (e) => {
        const sp = target(e);
        if (sp) {
            const sel = window.getSelection && window.getSelection();
            if (sel && !sel.isCollapsed && String(sel).trim()) return; // selecting text for a highlight or Ask AI
            if (cur === sp && pinned) close(); else open(sp, true);
            return;
        }
        if (card && pinned && !(card.contains(e.target))) close();
    });
    document.addEventListener("keydown", (e) => {
        const sp = target(e);
        if (sp && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); if (cur === sp && pinned) close(); else open(sp, true); return; }
        if (e.key === "Escape" && card && card.isConnected) { const f = cur; close(); if (f && document.contains(f)) f.focus({ preventScroll: true }); }
    });
    addEventListener("scroll", () => { if (card && card.isConnected) { if (pinned) place(); else close(); } }, { passive: true, capture: true });
    addEventListener("resize", () => { if (card && card.isConnected) place(); });
    return { mark, unmark, load, which: (s) => (terms ? which(s) : -1), isOff, on: () => { try { localStorage.removeItem("gl-off"); } catch (e) { /* blocked */ } } };
})();
window.__glossary = glossary;

function enhanceProse(scope) {
    codeColor.colorBlocks(scope);
    if (/^\/locked\//.test(location.pathname)) glossary.mark(scope);
    // Copy buttons on code blocks
    scope.querySelectorAll(".prose pre").forEach((pre) => {
        const code = pre.querySelector("code");
        if (!code || code.classList.contains("language-markmap")) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "code-copy-btn";
        btn.textContent = "Copy";
        btn.addEventListener("click", () => {
            navigator.clipboard.writeText(code.innerText).then(() => {
                btn.textContent = "Copied";
                setTimeout(() => { btn.textContent = "Copy"; }, 1500);
            });
        });
        pre.appendChild(btn);
    });

    // A table wider than the text scrolls inside its own box instead of making the page wider than the screen
    // (which made phones and tablets open the page zoomed out)
    scope.querySelectorAll(".prose table").forEach((t) => {
        if (t.closest(".table-wrap, .md-tw, .tbl-wrap, .katex, .ai-card, .fc")) return;
        const w = document.createElement("div");
        w.className = "table-wrap";
        t.before(w);
        w.append(t);
    });

    // Code blocks over 15 lines collapse behind an Expand button; one left
    // expanded auto-collapses again once scrolled fully out of view.
    {
        const LINES_BEFORE_COLLAPSE = 15;
        const io = "IntersectionObserver" in window
            ? new IntersectionObserver((entries) => {
                  entries.forEach((entry) => {
                      if (!entry.isIntersecting) entry.target.collapseCode?.();
                  });
              }, { threshold: 0 })
            : null;

        scope.querySelectorAll(".prose pre").forEach((pre) => {
            const code = pre.querySelector("code");
            if (!code || code.classList.contains("language-markmap")) return;
            const lineCount = code.innerText.replace(/\n$/, "").split("\n").length;
            if (lineCount <= LINES_BEFORE_COLLAPSE) return;

            const style = getComputedStyle(pre);
            const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.6;
            const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
            const collapsedHeight = Math.round(lineHeight * LINES_BEFORE_COLLAPSE + padY);

            pre.classList.add("code-collapsible");
            pre.style.maxHeight = collapsedHeight + "px";

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "code-expand-btn";
            btn.textContent = "Expand";
            pre.collapseCode = () => {
                if (!pre.classList.contains("code-expanded")) return;
                pre.classList.remove("code-expanded");
                pre.style.maxHeight = collapsedHeight + "px";
                btn.textContent = "Expand";
                // Expanding/collapsing shifts every heading below it, so nudge
                // the floating TOC's scroll-spy (it only listens for scroll)
                window.dispatchEvent(new Event("scroll"));
            };
            btn.addEventListener("click", () => {
                const expanded = pre.classList.toggle("code-expanded");
                pre.style.maxHeight = expanded ? "none" : collapsedHeight + "px";
                btn.textContent = expanded ? "Collapse" : "Expand";
                window.dispatchEvent(new Event("scroll"));
            });
            pre.appendChild(btn);
            io?.observe(pre);
        });
    }

    // Click (or Enter/Space on) a post image or the cover to see it full size;
    // Esc, click or scroll closes it. Skips images inside links, which already
    // go somewhere. For a <picture>, the zoom shows the largest srcset file,
    // not the phone-size one the page may have loaded.
    const largestSrc = (img) => {
        const source = img.closest("picture")?.querySelector("source[srcset]");
        if (!source) return img.currentSrc || img.src;
        const best = source.srcset.split(",")
            .map((s) => s.trim().split(/\s+/))
            .map(([url, w]) => ({ url, w: parseInt(w, 10) || 0 }))
            .sort((a, b) => b.w - a.w)[0];
        return best ? new URL(best.url, img.baseURI).href : img.currentSrc || img.src;
    };
    scope.querySelectorAll(".prose img, .post-cover img").forEach((img) => {
        if (img.closest("a")) return;
        img.dataset.zoomable = "";
        img.tabIndex = 0;
        img.setAttribute("role", "button");
        img.setAttribute("aria-label", "Enlarge image" + (img.alt ? ": " + img.alt : ""));
        const open = () => {
            const overlay = document.createElement("div");
            overlay.className = "img-zoom";
            overlay.setAttribute("role", "dialog");
            overlay.setAttribute("aria-modal", "true");
            overlay.setAttribute("aria-label", img.alt || "Image");
            overlay.tabIndex = -1;
            const full = document.createElement("img");
            full.src = largestSrc(img);
            full.alt = img.alt;
            overlay.appendChild(full);
            const close = () => {
                overlay.remove();
                document.removeEventListener("keydown", onKey);
                window.removeEventListener("scroll", close);
                img.focus({ preventScroll: true });
            };
            const onKey = (e) => { if (e.key === "Escape") close(); };
            overlay.addEventListener("click", close);
            document.addEventListener("keydown", onKey);
            window.addEventListener("scroll", close, { passive: true, once: true });
            document.body.appendChild(overlay);
            overlay.focus({ preventScroll: true });
        };
        img.addEventListener("click", open);
        img.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                open();
            }
        });
    });
}
window.__enhanceProse = enhanceProse;

document.addEventListener("DOMContentLoaded", () => {
    // Load-in motion only runs while someone is watching: prerendered pages start it
    // on activation, and pages opened in a background tab skip it entirely
    if (document.prerendering) document.addEventListener("prerenderingchange", initMotion, { once: true });
    else if (document.visibilityState === "visible") initMotion();

    // KaTeX styling is about 22KB and few posts use maths, so it loads only
    // when the page actually contains rendered maths
    if (document.querySelector(".katex")) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/katex.css";
        document.head.appendChild(link);
    }

    enhanceProse(document);

    // Copy-link share button
    document.querySelectorAll("[data-copy-link]").forEach((btn) => {
        btn.addEventListener("click", () => {
            navigator.clipboard.writeText(window.location.href.split("#")[0]).then(() => {
                btn.classList.add("is-copied");
                btn.setAttribute("aria-label", "Link copied");
                setTimeout(() => {
                    btn.classList.remove("is-copied");
                    btn.setAttribute("aria-label", "Copy link");
                }, 1600);
            });
        });
    });

    // Copy the text of another element: <button data-copy-text="#id">
    document.querySelectorAll("[data-copy-text]").forEach((btn) => {
        const label = btn.textContent;
        btn.addEventListener("click", () => {
            const target = document.querySelector(btn.dataset.copyText);
            if (!target || !navigator.clipboard) return;
            navigator.clipboard.writeText(target.innerText.trim()).then(() => {
                btn.textContent = "Copied";
                setTimeout(() => { btn.textContent = label; }, 1600);
            });
        });
    });

    // Share buttons are <button>s so URL-based content blockers don't hide them
    const shareTargets = {
        linkedin: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
        x: (u, t) => `https://x.com/intent/post?url=${u}&text=${t}`,
        hn: (u, t) => `https://news.ycombinator.com/submitlink?u=${u}&t=${t}`,
        reddit: (u, t) => `https://www.reddit.com/submit?url=${u}&title=${t}`,
    };
    document.querySelectorAll("[data-share]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const build = shareTargets[btn.dataset.share];
            if (!build) return;
            window.open(build(btn.dataset.shareUrl || "", btn.dataset.shareText || ""), "_blank", "noopener,width=600,height=640");
        });
    });

    // Back to top
    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "back-to-top";
    backBtn.setAttribute("aria-label", "Back to top");
    backBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';
    document.body.appendChild(backBtn);
    backBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" }));

    // Reading progress for long-form pages
    const progressRoot = document.querySelector("[data-progress]");
    let progressBar = null;
    if (progressRoot) {
        progressBar = document.createElement("div");
        progressBar.className = "reading-progress";
        progressBar.setAttribute("aria-hidden", "true");
        document.body.appendChild(progressBar);
    }

    const onScroll = () => {
        backBtn.classList.toggle("visible", window.scrollY > 600);
        if (progressBar) {
            const top = progressRoot.getBoundingClientRect().top + window.scrollY;
            const span = Math.max(1, progressRoot.offsetHeight - window.innerHeight);
            const progress = Math.min(1, Math.max(0, (window.scrollY - top) / span));
            progressBar.style.transform = `scaleX(${progress})`;
        }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();

    // Typewriter: rotate the words listed in data-words
    document.querySelectorAll(".type-rotate").forEach((el) => {
        let words;
        try { words = JSON.parse(el.dataset.words); } catch { return; }
        if (!Array.isArray(words) || words.length < 2 || prefersReducedMotion()) return;

        const cursor = document.createElement("span");
        cursor.className = "type-cursor";
        cursor.setAttribute("aria-hidden", "true");
        el.after(cursor);
        el.setAttribute("aria-label", words.join(", "));

        let wordIdx = 0;
        let charIdx = words[0].length;
        let deleting = true;
        const TYPE_MS = 60, DELETE_MS = 32, HOLD_MS = 2400, GAP_MS = 300;

        const tick = () => {
            const word = words[wordIdx];
            charIdx += deleting ? -1 : 1;
            el.textContent = word.slice(0, charIdx);
            if (deleting && charIdx <= 0) {
                deleting = false;
                wordIdx = (wordIdx + 1) % words.length;
                return setTimeout(tick, GAP_MS);
            }
            if (!deleting && charIdx >= words[wordIdx].length) {
                deleting = true;
                return setTimeout(tick, HOLD_MS);
            }
            setTimeout(tick, deleting ? DELETE_MS : TYPE_MS);
        };
        setTimeout(tick, HOLD_MS);
    });

    // Filterable lists (Writing, Projects): search + category + tag + sort,
    // mirrored in the URL (?q=&category=&tag=&sort=) so filtered views can be linked
    document.querySelectorAll("[data-listing]").forEach((listing) => {
        const controls = listing.querySelector("[data-listing-controls]");
        const root = listing.querySelector("[data-listing-items]");
        if (!controls || !root) return;
        const items = Array.from(root.querySelectorAll("[data-item]"));
        const groups = Array.from(root.querySelectorAll("[data-group]"));
        const search = controls.querySelector("[data-filter-search]");
        const catButtons = Array.from(controls.querySelectorAll("[data-category]"));
        const typeButtons = Array.from(controls.querySelectorAll("[data-filter-types] [data-type]"));
        const picker = controls.querySelector("[data-tag-picker]");
        const tagButtons = Array.from(controls.querySelectorAll("[data-tag]"));
        const tagSearch = controls.querySelector("[data-tag-search]");
        const tagNone = controls.querySelector("[data-tag-none]");
        const tagPopular = controls.querySelector("[data-tag-popular]");
        const tagAll = Array.from(controls.querySelectorAll("[data-tag-all] [data-tag]"));
        const activeBar = controls.querySelector("[data-active-filters]");
        const countEl = controls.querySelector("[data-result-count]");
        const sortEl = controls.querySelector("[data-sort]");
        const emptyEl = listing.querySelector("[data-listing-empty]");
        const noun = [controls.dataset.noun || "item", controls.dataset.nounPlural || "items"];

        const params = new URLSearchParams(location.search);
        const state = {
            q: params.get("q") || "",
            category: params.get("category") || "",
            tag: params.get("tag") || "",
            type: params.get("type") || "",
            sort: params.get("sort") === "old" ? "old" : "new",
        };
        // Ignore values that don't exist on this page (e.g. an old link)
        if (!catButtons.some((b) => b.dataset.category === state.category)) state.category = "";
        if (!tagButtons.some((b) => b.dataset.tag === state.tag)) state.tag = "";
        if (!typeButtons.some((b) => b.dataset.type === state.type)) state.type = "";

        const labelFor = (buttons, attr, value) => {
            const b = buttons.find((x) => x.dataset[attr] === value);
            return b ? b.dataset.label || value : value;
        };

        const syncUrl = () => {
            const p = new URLSearchParams();
            if (state.q) p.set("q", state.q);
            if (state.category) p.set("category", state.category);
            if (state.tag) p.set("tag", state.tag);
            if (state.type) p.set("type", state.type);
            if (state.sort === "old") p.set("sort", "old");
            const qs = p.toString();
            history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
        };

        const renderActive = () => {
            const chips = [];
            if (state.type) chips.push(["type", "Type", labelFor(typeButtons, "type", state.type)]);
            if (state.category) chips.push(["category", "Category", labelFor(catButtons, "category", state.category)]);
            if (state.tag) chips.push(["tag", "Tag", labelFor(tagButtons, "tag", state.tag)]);
            if (state.q) chips.push(["q", "Search", "“" + state.q + "”"]);
            activeBar.hidden = chips.length === 0;
            activeBar.innerHTML = "";
            chips.forEach(([key, kind, label]) => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "active-chip";
                b.dataset.remove = key;
                b.setAttribute("aria-label", "Remove " + kind.toLowerCase() + " filter " + label);
                b.innerHTML = '<span class="active-chip__kind"></span><span class="active-chip__label"></span><span aria-hidden="true">×</span>';
                b.querySelector(".active-chip__kind").textContent = kind;
                b.querySelector(".active-chip__label").textContent = label;
                activeBar.appendChild(b);
            });
            if (chips.length > 1) {
                const clear = document.createElement("button");
                clear.type = "button";
                clear.className = "text-button";
                clear.dataset.clearFilters = "";
                clear.textContent = "Clear all";
                activeBar.appendChild(clear);
            }
        };

        const applySort = () => {
            const dir = state.sort === "old" ? 1 : -1;
            const byDate = (a, b) => dir * String(a.dataset.date || a.querySelector("[data-date]")?.dataset.date || "").localeCompare(String(b.dataset.date || b.querySelector("[data-date]")?.dataset.date || ""));
            if (groups.length) {
                groups.forEach((g) => {
                    const ul = g.querySelector("ul");
                    Array.from(ul.children).sort(byDate).forEach((li) => ul.appendChild(li));
                });
                groups.sort(byDate).forEach((g) => root.appendChild(g));
            } else {
                items.slice().sort(byDate).forEach((el) => root.appendChild(el.closest("li") || el));
            }
        };

        const apply = () => {
            const terms = state.q.toLowerCase().trim().split(/\s+/).filter(Boolean);
            let visible = 0;
            items.forEach((item) => {
                const haystack = item.dataset.search || "";
                const tags = (item.dataset.tags || "").split("|");
                const match =
                    terms.every((t) => haystack.includes(t)) &&
                    (!state.category || item.dataset.category === state.category) &&
                    (!state.tag || tags.includes(state.tag)) &&
                    (!state.type || (item.dataset.type || "article") === state.type);
                (item.closest("li") || item).hidden = !match;
                if (match) visible++;
            });
            groups.forEach((g) => {
                g.hidden = !g.querySelector("li:not([hidden])");
            });
            const filtered = terms.length || state.category || state.tag || state.type;
            countEl.textContent = filtered
                ? `${visible} of ${items.length} ${items.length === 1 ? noun[0] : noun[1]}`
                : `${items.length} ${items.length === 1 ? noun[0] : noun[1]}`;
            if (emptyEl) emptyEl.hidden = visible !== 0;
            catButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.category === state.category)));
            tagButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tag === state.tag)));
            typeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === state.type)));
            if (picker) picker.classList.toggle("is-active", !!state.tag);
            renderActive();
            syncUrl();
        };

        const clearAll = () => {
            state.q = state.category = state.tag = state.type = "";
            search.value = "";
            apply();
        };

        search.value = state.q;
        if (sortEl) sortEl.value = state.sort;

        search.addEventListener("input", () => {
            state.q = search.value.trim();
            apply();
        });
        search.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                search.value = "";
                state.q = "";
                apply();
                search.blur();
            }
        });

        catButtons.forEach((b) =>
            b.addEventListener("click", () => {
                state.category = b.dataset.category;
                apply();
            })
        );

        typeButtons.forEach((b) =>
            b.addEventListener("click", () => {
                state.type = b.dataset.type;
                apply();
            })
        );

        tagButtons.forEach((b) =>
            b.addEventListener("click", () => {
                state.tag = state.tag === b.dataset.tag ? "" : b.dataset.tag;
                if (picker) picker.open = false;
                apply();
            })
        );

        if (tagSearch) {
            // While searching, hide "Popular" and filter the full list only
            tagSearch.addEventListener("input", () => {
                const q = tagSearch.value.toLowerCase().trim();
                if (tagPopular) tagPopular.hidden = !!q;
                let shown = 0;
                tagAll.forEach((b) => {
                    const hit = !q || (b.dataset.label || "").toLowerCase().includes(q);
                    b.hidden = !hit;
                    if (hit) shown++;
                });
                if (tagNone) tagNone.hidden = shown !== 0;
            });
        }

        if (picker) {
            picker.addEventListener("toggle", () => {
                if (picker.open && tagSearch && window.matchMedia("(pointer: fine)").matches) tagSearch.focus();
            });
            document.addEventListener("click", (e) => {
                if (picker.open && !picker.contains(e.target)) picker.open = false;
            });
            picker.addEventListener("keydown", (e) => {
                if (e.key === "Escape") {
                    picker.open = false;
                    picker.querySelector("summary").focus();
                }
            });
        }

        if (sortEl) {
            sortEl.addEventListener("change", () => {
                state.sort = sortEl.value === "old" ? "old" : "new";
                applySort();
                syncUrl();
            });
        }

        listing.addEventListener("click", (e) => {
            const remove = e.target.closest("[data-remove]");
            if (remove) {
                const key = remove.dataset.remove;
                state[key] = "";
                if (key === "q") search.value = "";
                apply();
                return;
            }
            if (e.target.closest("[data-clear-filters]")) clearAll();
        });

        if (state.sort === "old") applySort();
        apply();
    });

    // "/" or Ctrl/Cmd+K: focus the page's search box, or open Writing's search
    // from any page that has none (posts/index.html focuses it on #search)
    document.addEventListener("keydown", (e) => {
        const slash = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey;
        const cmdK = (e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
        if (!slash && !cmdK) return;
        const active = document.activeElement;
        if (slash && active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)) return;
        e.preventDefault();
        const search = document.querySelector("[data-search-input]");
        if (search) {
            search.focus();
            search.select();
        } else {
            location.href = "/posts/#search";
        }
    });
    // Arriving at, or clicking the header's search icon on, /posts/#search
    const focusSearchFromHash = () => {
        if (location.hash !== "#search") return;
        const search = document.querySelector("[data-search-input]");
        if (search) {
            search.focus();
            history.replaceState(null, "", location.pathname + location.search);
        }
    };
    focusSearchFromHash();
    window.addEventListener("hashchange", focusSearchFromHash);

    // Printing shows collapsed References too
    window.addEventListener("beforeprint", () => {
        document.querySelectorAll("details.references:not(.cite):not([open])").forEach((d) => {
            d.open = true;
            d.dataset.printOpened = "";
        });
    });
    window.addEventListener("afterprint", () => {
        document.querySelectorAll("details.references[data-print-opened]").forEach((d) => {
            d.open = false;
            delete d.dataset.printOpened;
        });
    });

    // Every post heading gets an id, so the TOC and section links can point at it
    const tocRoot = document.querySelector("[data-toc]");
    const headings = tocRoot
        ? Array.from(tocRoot.querySelectorAll(tocRoot.dataset.toc || "h2, h3"))
            .filter((h) => !h.closest(".post-header, .post-footer, [data-toc-skip]"))
        : [];
    const used = new Set();
    headings.forEach((h, i) => {
        if (h.id) { used.add(h.id); return; }
        let id = h.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || `section-${i}`;
        while (used.has(id)) id += "-" + i;
        used.add(id);
        h.id = id;
    });

    // A # beside each prose heading links to that section and copies the link
    headings.forEach((h) => { h.dataset.label = h.textContent.trim(); });
    headings.filter((h) => h.closest(".prose")).forEach((h) => {
        const a = document.createElement("a");
        a.className = "heading-anchor";
        a.href = "#" + h.id;
        a.textContent = "#";
        a.setAttribute("aria-label", "Link to this section");
        a.addEventListener("click", () => {
            const link = window.location.href.split("#")[0] + "#" + h.id;
            navigator.clipboard?.writeText(link).then(() => {
                a.classList.add("is-copied");
                setTimeout(() => a.classList.remove("is-copied"), 1500);
            });
        });
        h.appendChild(a);
    });

    // Floating table of contents with scroll-spy (wide screens only)
    if (tocRoot && window.innerWidth >= 1200) {
        if (headings.length >= 3) {

            const nav = document.createElement("nav");
            nav.className = "toc";
            nav.setAttribute("aria-label", "On this page");
            nav.innerHTML = '<p class="toc__heading">On this page</p>';
            const list = document.createElement("ul");
            let lastTopItem = null;
            let subList = null;
            const topTag = headings[0].tagName;

            headings.forEach((h) => {
                const li = document.createElement("li");
                const a = document.createElement("a");
                a.className = "toc__link";
                a.href = "#" + h.id;
                a.textContent = h.dataset.label;
                li.appendChild(a);
                if (h.tagName !== topTag && lastTopItem) {
                    if (!subList) {
                        subList = document.createElement("ul");
                        lastTopItem.appendChild(subList);
                    }
                    subList.appendChild(li);
                } else {
                    list.appendChild(li);
                    lastTopItem = li;
                    subList = null;
                }
            });
            nav.appendChild(list);
            document.body.appendChild(nav);

            const links = Array.from(nav.querySelectorAll(".toc__link"));
            const spy = () => {
                let current = headings[0].id;
                for (const h of headings) {
                    if (h.getBoundingClientRect().top <= 110) current = h.id;
                }
                links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + current));
            };
            window.addEventListener("scroll", spy, { passive: true });
            spy();
        }
    }
});

// Mind maps: a ```markmap block (an outline of headings and bullets) becomes an
// interactive map. Works in posts and in password-protected pages, where it is
// drawn only after unlocking. d3 and markmap are hosted here (src/vendor/markmap/)
// and loaded only on pages that have a map.
//
// Inline, the page keeps scrolling normally: Ctrl/Cmd + scroll zooms, drag moves
// the map, and on phones a swipe scrolls the page. Full screen hands every
// gesture to the map. A node can link to a section: [Topic](#topic).
(function () {
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const okUrl = (u, img) => (img ? /^(data:image\/|https:|\/)/i : /^(https?:|\/|#)/i).test(u);
    const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = () => window.matchMedia && matchMedia("(pointer: coarse)").matches;

    // Small, safe inline Markdown: code, links, images, bold, italic, strike
    function inline(s) {
        const codes = [];
        s = s.replace(/`([^`]+)`/g, (_, c) => "\u0000" + (codes.push(c) - 1) + "\u0000");
        s = esc(s);
        // URLs may hold one level of brackets, like Wikipedia's Foo_(bar)
        s = s.replace(/!\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (m, a, u) => okUrl(u, true) ? `<img src="${u}" alt="${a}">` : a);
        s = s.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (m, t, u) => okUrl(u) ? `<a href="${u}"${/^https?:/i.test(u) ? ' target="_blank" rel="noopener"' : ""}>${t}</a>` : t);
        s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/__(.+?)__/g, "<strong>$1</strong>");
        s = s.replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, "$1<em>$2</em>");
        s = s.replace(/~~(.+?)~~/g, "<del>$1</del>");
        return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
    }

    // Headings set the level; bullets nest under the last heading by indent.
    // A plain line continues the node above it. "<!-- fold -->" starts a branch closed.
    function parse(text) {
        const root = { content: "", children: [], lvl: -1 };
        const stack = [root];
        let base = 0, last = null;
        for (const raw of String(text).replace(/\r/g, "").split("\n")) {
            if (!raw.trim()) continue;
            let m, lvl, txt;
            if ((m = raw.match(/^\s{0,3}(#{1,6})\s+(.*)$/))) { base = m[1].length; lvl = base * 1000; txt = m[2]; }
            else if ((m = raw.match(/^([ \t]*)(?:[-*+]|\d+[.)])\s+(.*)$/))) { lvl = base * 1000 + 1 + m[1].replace(/\t/g, "    ").length; txt = m[2]; }
            else { if (last) last.content += "<br>" + inline(raw.trim()); continue; }
            let fold = 0;
            txt = txt.replace(/\s*<!--\s*(?:markmap:\s*)?fold\s*-->\s*/i, () => { fold = 1; return ""; });
            txt = txt.replace(/^\[ \]\s+/, "\u2610 ").replace(/^\[[xX]\]\s+/, "\u2611 ");
            if (!txt.trim()) continue;
            while (stack.length > 1 && stack[stack.length - 1].lvl >= lvl) stack.pop();
            const node = { content: inline(txt.trim()), children: [], lvl };
            if (fold) node.payload = { fold: 1 };
            stack[stack.length - 1].children.push(node);
            stack.push(node);
            last = node;
        }
        if (!root.children.length) return null;
        if (root.children.length === 1) return root.children[0];
        root.content = "Overview";
        return root;
    }

    let loading = null;
    function load() {
        if (window.markmap && window.markmap.Markmap) return Promise.resolve(window.markmap);
        const add = (src) => new Promise((ok, bad) => {
            const s = document.createElement("script");
            s.src = src;
            s.onload = ok;
            s.onerror = () => bad(new Error("Could not load " + src));
            document.head.appendChild(s);
        });
        return loading || (loading = (window.d3 ? Promise.resolve() : add("/vendor/markmap/d3.min.js"))
            .then(() => add("/vendor/markmap/markmap-view.js"))
            .then(() => window.markmap)
            .catch((e) => { loading = null; throw e; }));
    }

    function walk(n, fn, depth = 0) { fn(n, depth); (n.children || []).forEach((c) => walk(c, fn, depth + 1)); }
    // Leaves showing at the start, to size the map to its content
    function visibleLeaves(n, depth, maxDepth) {
        const open = n.children && n.children.length && !(n.payload && n.payload.fold) && (maxDepth < 0 || depth < maxDepth);
        return open ? n.children.reduce((s, c) => s + visibleLeaves(c, depth + 1, maxDepth), 0) : 1;
    }

    // Only one map can fill the window at a time
    let filled = null;
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && filled) filled(); });

    async function render(scope) {
        const blocks = [...(scope || document).querySelectorAll("pre > code.language-markmap")];
        if (!blocks.length) return;
        let lib;
        try { lib = await load(); } catch (e) { return; } // the outline stays readable as text
        for (const code of blocks) {
            const pre = code.parentElement;
            if (!pre || !pre.isConnected) continue;
            const data = parse(code.textContent);
            if (!data) continue; // empty: leave the block as it is
            let count = 0;
            walk(data, () => count++);
            const expandLevel = count > 80 ? 3 : -1; // everything open for review, unless huge

            const fig = document.createElement("figure");
            fig.className = "mindmap";
            const hint = coarse() ? "Tap a dot to open or close. Full screen to move and zoom." : "Drag to move. Ctrl + scroll to zoom. Click a dot to open or close.";
            fig.innerHTML = '<div class="mindmap__bar"><span class="mindmap__hint">' + hint + '</span><span class="mindmap__btns" role="toolbar" aria-label="Mind map controls">' +
                '<button type="button" data-act="fit">Fit</button>' +
                '<button type="button" data-act="expand">Expand all</button>' +
                '<button type="button" data-act="collapse">Collapse</button>' +
                '<button type="button" data-act="full" aria-pressed="false">Full screen</button></span></div>' +
                '<div class="mindmap__scroll"><svg class="mindmap__svg" role="img"></svg></div>';
            const sr = document.createElement("div");
            sr.className = "sr-only";
            sr.textContent = code.textContent; // screen readers get the outline as text
            fig.appendChild(sr);
            pre.replaceWith(fig);

            const svg = fig.querySelector("svg");
            const tmp = document.createElement("div");
            tmp.innerHTML = data.content;
            svg.setAttribute("aria-label", "Mind map: " + tmp.textContent.trim());
            // First guess at the height, from the leaves showing
            const fitHeight = () => Math.round(Math.max(220, Math.min(visibleLeaves(data, 0, expandLevel) * 30 + 70, Math.min(620, window.innerHeight * 0.72))));
            svg.style.height = fitHeight() + "px";
            const scroller = fig.querySelector(".mindmap__scroll");

            const mm = lib.Markmap.create(svg, { initialExpandLevel: expandLevel, duration: reduced() ? 0 : 300, maxWidth: 300, paddingX: 10, spacingVertical: 8, zoom: true, pan: false, fitRatio: 0.92 });
            // Then size it to what was drawn: text stays readable (at least 80% on
            // narrow screens, where the map scrolls sideways instead of shrinking)
            // and the box is as tall as the map, within most of the screen
            // Measured from markmap's layout (ready at once), never from the
            // drawing, which is still animating; nothing here waits on an animation
            const size = () => {
                svg.style.width = "100%";
                const { x1, y1, x2, y2 } = mm.state.rect || {};
                const w = x2 - x1, h = y2 - y1;
                if (w > 0 && h > 0) {
                    const cw = scroller.clientWidth;
                    const ratio = 0.92; // markmap's fitRatio
                    let scale = Math.min(1, (cw * ratio) / w);
                    const min = cw < 600 ? 0.8 : 0.6;
                    if (scale < min) { scale = min; svg.style.width = Math.ceil((w * scale) / ratio) + "px"; }
                    svg.style.height = Math.round(Math.max(200, Math.min((h * scale) / ratio + 16, Math.min(620, window.innerHeight * 0.72)))) + "px";
                }
                mm.fit();
                scroller.scrollLeft = 0;
            };
            // Layout finishes a moment after setData starts: wait for it (capped, so
            // a paused tab can't hang this), then size; retry while it's still empty
            const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
            await Promise.race([mm.setData(data).catch(() => {}), pause((reduced() ? 0 : 300) + 400)]);
            for (let i = 0; i < 6; i++) {
                const { x1, x2 } = mm.state.rect || {};
                if (x2 - x1 > 40) break;
                await pause(120);
            }
            size();
            const isFull = () => fig.classList.contains("is-full") || document.fullscreenElement === fig;
            // d3 reads the size from width="100%", which throws once the map is
            // removed (locking again) mid-animation; measure it safely instead
            mm.zoom.extent(() => {
                const r = svg.getBoundingClientRect();
                return [[0, 0], [Math.max(1, r.width), Math.max(1, r.height)]];
            });
            mm.zoom.filter((e) => {
                if (e.button) return false;
                if (isFull()) return true;
                if (e.type === "wheel") return e.ctrlKey || e.metaKey; // plain scroll moves the page
                if (e.type.startsWith("touch")) return false; // a swipe scrolls the page
                return !e.ctrlKey;
            });

            const setFold = async (fold) => {
                walk(mm.state.data, (n, d) => {
                    if (!n.children || !n.children.length) return;
                    n.payload = { ...(n.payload || {}), fold: fold && d >= 1 ? 1 : 0 };
                });
                await mm.renderData();
                if (svg.isConnected) await mm.fit();
            };
            const btnFull = fig.querySelector('[data-act="full"]');
            const sync = () => {
                if (!svg.isConnected) return;
                const on = isFull();
                btnFull.setAttribute("aria-pressed", String(on));
                btnFull.textContent = on ? "Exit full screen" : "Full screen";
                fig.querySelector(".mindmap__hint").textContent = on ? (coarse() ? "Drag to move, pinch to zoom. Tap a dot to open or close." : "Drag to move, scroll to zoom. Esc to exit.") : hint;
                setTimeout(() => { if (svg.isConnected) mm.fit(); }, 80);
            };
            // Fill the window: the fallback where element full screen is missing
            // (iPhone) or refused
            const fill = (on) => {
                fig.classList.toggle("is-full", on);
                document.documentElement.classList.toggle("mindmap-open", on);
                filled = on ? () => fill(false) : null;
                if (!on) setTimeout(() => { if (svg.isConnected) size(); }, 100);
                sync();
                if (on) btnFull.focus();
            };
            const exitFull = () => {
                if (fig.classList.contains("is-full")) fill(false);
                else if (document.fullscreenElement === fig) return document.exitFullscreen().catch(() => {});
                return Promise.resolve();
            };
            fig.addEventListener("click", (e) => {
                // A link to a section leaves full screen first, so the section is visible
                const a = e.target.closest("a[href^='#']");
                if (a && isFull()) {
                    e.preventDefault();
                    exitFull().then(() => setTimeout(() => { location.hash = a.getAttribute("href"); }, 120));
                    return;
                }
                const btn = e.target.closest("button[data-act]");
                if (!btn) return;
                const act = btn.dataset.act;
                if (act === "fit") mm.fit();
                else if (act === "expand") setFold(false);
                else if (act === "collapse") setFold(true);
                else if (act === "full") {
                    if (isFull()) exitFull();
                    else if (fig.requestFullscreen && document.fullscreenEnabled) fig.requestFullscreen().catch(() => fill(true));
                    else fill(true);
                }
            });
            document.addEventListener("fullscreenchange", () => {
                if (document.fullscreenElement === fig || fig.dataset.wasFull) {
                    if (document.fullscreenElement === fig) fig.dataset.wasFull = "1"; else { delete fig.dataset.wasFull; setTimeout(() => { if (svg.isConnected) size(); }, 100); }
                    sync();
                }
            });
        }
    }

    window.__renderMindmaps = render;
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => render(document));
    else render(document);
})();

// ── Local database (the password-protected pages only) ──
// Highlights, reading progress, flashcard schedules, pins and settings are kept
// in a SQLite database inside this browser (OPFS), run by
// /vendor/sqlite/db-worker.js. LS stands in for the part of localStorage those
// features use:
//  - reads come from memory, loaded once when the page unlocks;
//  - a write changes memory at once, is noted in localStorage ("dbq:") so a tab
//    closed a moment later loses nothing, and reaches the database soon after;
//  - tabs share one database: the first tab to open it runs the worker (Web
//    Locks), the others talk to it (BroadcastChannel) and see each other's
//    changes, and a tab takes over when the one running it closes;
//  - where the database cannot run (an old browser, a private window, no
//    storage) LS is plain localStorage, and the next visit that can run it
//    moves those entries across. Older versions kept everything in
//    localStorage, and that is moved across the same way, once.
const LS = (() => {
    const DATA = /^(library-|book-|exam-|hl:|ink[:-]|read-pos$|cards(-log|-day)?:|ccards:|nc(note)?:|ncode:|ncchat:|aichat:|rough:|qb:|cal:|calact:|scratch-list$|fc-settings$)/;
    const OPS = new Set(["dump", "put", "info", "export", "import", "restore", "snap"]);
    const TAB = Math.random().toString(36).slice(2, 10);
    const raw = {
        get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
        set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
        del: (k) => { try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ } },
        keys: () => { try { return Object.keys(localStorage); } catch (e) { return []; } },
    };
    let mode = "pending"; // pending | sqlite | local
    let why = "";
    // Set once the database has worked on this device. If it later cannot start, the data is not in
    // localStorage, so a session that starts from nothing must not be saved over it: changes stay in memory.
    const USED = "ldb-used";
    let volatile = false, vWrites = 0, recovered = false;
    let leader = false, worker = null, chan = null, startP = null, letGo = null, frozeLeader = false;
    let clock = 0;
    const now = () => (clock = Math.max(Date.now(), clock + 1)); // never the same time twice in one tab
    // A change to a key is always later than the value this tab shows for it, even when that value came from a
    // device whose clock is ahead: otherwise the database keeps the old value and the change is silently lost
    const tFor = (k) => (clock = Math.max(now(), (stamp.get(k) || 0) + 1));
    const cache = new Map(); // key -> string, or null once deleted
    const stamp = new Map(); // key -> time of its last change
    const dirty = new Map(); // key -> { k, v, t } not yet confirmed by the database
    const warned = new Set();
    const tell = (key, msg) => { if (warned.has(key)) return; warned.add(key); if (window.__toast) window.__toast(msg); };
    const jw = (k, e) => raw.set("dbq:" + k, JSON.stringify(e));
    const jr = (k) => { try { const e = JSON.parse(raw.get("dbq:" + k)); return e && Number.isFinite(e.t) ? e : null; } catch (e) { return null; } };
    const jclear = (k, t) => { const e = jr(k); if (!e || e.t === t) raw.del("dbq:" + k); };
    const fire = (k, v) => { try { window.dispatchEvent(new StorageEvent("storage", { key: k, newValue: v })); } catch (e) { /* old browser */ } };
    const reasonOf = (e) => String((e && (e.code || e.name)) || "error");

    // ── The worker (only in the tab that holds the lock) ──
    let wid = 0;
    const wpend = new Map();
    const wcall = (op, a) => new Promise((res, rej) => {
        if (!worker) return rej(Object.assign(new Error("The database is not running."), { code: "NOWORKER" }));
        const id = ++wid;
        wpend.set(id, { res, rej });
        worker.postMessage({ id, op, a });
    });
    const stopWorker = () => {
        leader = false;
        if (worker) { worker.terminate(); worker = null; }
        wpend.forEach((p) => p.rej(Object.assign(new Error("The database stopped."), { code: "STOPPED" })));
        wpend.clear();
    };
    const wire = (w) => {
        w.onmessage = (e) => {
            const m = e.data || {}, p = wpend.get(m.id);
            if (!p) return;
            wpend.delete(m.id);
            if (m.ok) p.res(m.r); else p.rej(Object.assign(new Error(m.e.message), { name: m.e.name, code: m.e.code }));
        };
        w.onerror = (e) => { wpend.forEach((p) => p.rej(Object.assign(new Error((e && e.message) || "The database worker failed."), { code: "WORKER" }))); wpend.clear(); };
    };

    // ── Other tabs ──
    let rid = 0;
    const pend = new Map();
    const rpc = (op, a, ms) => leader ? wcall(op, a) : new Promise((res, rej) => {
        if (!chan) return rej(Object.assign(new Error("No database."), { code: "NOCHAN" }));
        const id = TAB + ":" + (++rid);
        const to = setTimeout(() => { pend.delete(id); rej(Object.assign(new Error("The tab that runs the database did not answer."), { code: "TIMEOUT" })); }, ms || 6000);
        pend.set(id, { res: (r) => { clearTimeout(to); res(r); }, rej: (e) => { clearTimeout(to); rej(e); } });
        chan.postMessage({ c: "req", id, from: TAB, op, a });
    });
    const announce = (k, v, t) => { if (chan) chan.postMessage({ c: "chg", from: TAB, k, v, t }); };
    // The saved rows that beat a write (the worker's put answer; an older page answers with a plain count)
    const keptOf = (r) => (r && Array.isArray(r.kept) ? r.kept.filter((x) => Array.isArray(x) && typeof x[0] === "string" && Number.isFinite(+x[2])) : []);
    // Take rows from the database; a row only replaces what this tab has if it is newer
    const merge = (rows) => {
        for (const [k, v, t] of rows) {
            const n = +t || 0;
            if (stamp.has(k) && stamp.get(k) >= n) continue;
            const before = cache.get(k), nv = v == null ? null : v;
            cache.set(k, nv);
            stamp.set(k, n);
            // A tab already showing data tells its page about every change, also for a key it had not read yet
            if (DATA.test(k) && (before !== undefined ? before !== nv : mode === "sqlite" && nv !== null)) fire(k, nv);
        }
    };
    const onMsg = (m, fall) => {
        if (m.c === "chg" && m.from !== TAB && mode === "sqlite" && DATA.test(m.k) && Number.isFinite(m.t)) {
            if ((stamp.get(m.k) || 0) >= m.t) return;
            cache.set(m.k, m.v == null ? null : m.v);
            stamp.set(m.k, m.t);
            fire(m.k, m.v == null ? null : m.v);
            changed(m.k, true);
        } else if (m.c === "req" && leader && OPS.has(m.op)) {
            wcall(m.op, m.a).then(
                (r) => {
                    // Another tab's saved changes: this tab takes them in too (a "chg" it missed while it was in the
                    // background would otherwise leave it showing old progress, such as a library card behind its book)
                    if (m.op === "put" && m.a && Array.isArray(m.a.rows) && mode === "sqlite") {
                        const beat = new Set(keptOf(r).map((x) => x[0]));
                        const rows = m.a.rows.filter((x) => x && typeof x.k === "string" && Number.isFinite(+x.t) && !beat.has(x.k)).map((x) => [x.k, x.v == null ? null : String(x.v), +x.t]);
                        const fresh = rows.filter(([k, , t]) => DATA.test(k) && (stamp.get(k) || 0) < t);
                        merge(rows);
                        merge(keptOf(r));
                        fresh.forEach(([k]) => changed(k, true));
                    }
                    chan.postMessage({ c: "res", id: m.id, to: m.from, ok: true, r });
                },
                (e) => chan.postMessage({ c: "res", id: m.id, to: m.from, ok: false, e: { name: e.name, code: e.code, message: e.message } }));
        } else if (m.c === "res" && m.to === TAB) {
            const p = pend.get(m.id);
            if (!p) return;
            pend.delete(m.id);
            if (m.ok) p.res(m.r); else p.rej(Object.assign(new Error(m.e.message), { name: m.e.name, code: m.e.code }));
        } else if (m.c === "local" && mode === "pending") fall("leader");
        else if (m.c === "reload") location.reload();
    };

    // ── Saving ──
    let timer = 0, flying = null, backoff = 0;
    const schedule = (ms) => { if (!timer) timer = setTimeout(() => { timer = 0; flush(); }, ms); };
    const saveError = (e) => /quota|full/i.test(String((e && e.name) || "") + String((e && e.message) || "")) ? "Could not save: this device's storage is full. Your changes are kept and are saved when there is room."
        : e && e.code === "NEWER" ? "This page is older than your saved data. Reload the page to update it. Your changes are kept."
        : e && e.code === "MIGRATE" ? "The saved data could not be updated to this version yet. Your changes are kept for now."
        : "Could not save to the database on this device yet. Your changes are kept and it will try again.";
    function flush() {
        if (flying) return flying;
        if (!dirty.size || mode !== "sqlite") return Promise.resolve();
        const batch = [...dirty.values()];
        return (flying = rpc("put", { rows: batch.map((r) => ({ k: r.k, v: r.v, t: r.t })) }).then((res) => {
            backoff = 0;
            batch.forEach((r) => { if (dirty.get(r.k) === r) dirty.delete(r.k); jclear(r.k, r.t); if (r.after) r.after(); });
            // A newer saved value beat some of these writes (written elsewhere meanwhile): show that value, here and in
            // the other tabs that heard about the write, so no page shows a change that was not saved
            keptOf(res).forEach(([k, v, t]) => {
                if (dirty.has(k) || !DATA.test(k)) return;
                const nv = v == null ? null : String(v);
                merge([[k, nv, +t]]);
                announce(k, nv, +t);
                changed(k, true);
            });
        }, (e) => {
            backoff = Math.min(60000, (backoff || 1000) * 2);
            tell("save-" + reasonOf(e), saveError(e));
        }).then(() => { flying = null; if (dirty.size) schedule(backoff || 50); }));
    }
    async function flushAll() {
        clearTimeout(timer); timer = 0;
        for (let i = 0; i < 6 && (dirty.size || flying); i++) { await flush(); if (dirty.size) await new Promise((r) => setTimeout(r, 200)); }
        return !dirty.size;
    }
    const lazy = () => { clearTimeout(timer); timer = 0; flush(); };
    addEventListener("pagehide", lazy);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") lazy(); });

    // Entries written while the database was away, and the older localStorage ones, go in once it is back.
    // Newer wins; an old entry only fills a gap.
    // loud: the page is already drawn, so it hears about each value that changes (storage event)
    function replay(loud) {
        const done = [];
        for (const name of raw.keys()) {
            if (name.startsWith("dbq:")) {
                const k = name.slice(4), e = jr(k);
                if (!e || !DATA.test(k)) { raw.del(name); continue; }
                const v = e.l ? raw.get(k) : e.v; // l: the value stayed in localStorage
                if (e.t > (stamp.get(k) || 0)) {
                    const was = cache.get(k);
                    cache.set(k, v == null ? null : v); stamp.set(k, e.t);
                    if (loud && (was === undefined ? null : was) !== (v == null ? null : v)) fire(k, v == null ? null : v);
                    // Other open pages (a library left open in another tab or the app) hear about it too: without this
                    // a tick saved while the database was changing hands reached the database but never their screen
                    if (mode === "sqlite") announce(k, v == null ? null : v, e.t);
                    dirty.set(k, { k, v: v == null ? null : v, t: e.t, after: () => { if (e.l && raw.get(k) === v) raw.del(k); } });
                } else done.push(() => { if (e.l && raw.get(k) === v) raw.del(k); jclear(k, e.t); });
            } else if (DATA.test(name)) {
                const v = raw.get(name);
                if (v == null) continue;
                if (!stamp.has(name)) {
                    cache.set(name, v); stamp.set(name, 1);
                    dirty.set(name, { k: name, v, t: 1, after: () => { if (raw.get(name) === v) raw.del(name); } });
                } else if (cache.get(name) === v) done.push(() => raw.del(name));
            }
        }
        done.forEach((f) => f());
        if (dirty.size) schedule(0);
    }

    // ── Starting ──
    async function lead() {
        worker = new Worker("/vendor/sqlite/db-worker.js", { type: "module" });
        wire(worker);
        await wcall("init");
        const rows = await wcall("dump");
        leader = true;
        merge(rows);
        // Taking over from a page that just closed (or waking up): what it had not saved yet is in the journal
        if (mode === "sqlite") replay(true);
    }
    // The lock is held for as long as this tab runs the database; letGo ends that early (the tab is being frozen)
    const hold = () => new Promise((r) => { letGo = r; });
    let elect = null;
    // A tab that could not get the notes (another tab had them and did not answer) finds them free again.
    // Nothing it showed was real data, so it reloads; if something was typed meanwhile, it asks first.
    function recover() {
        if (recovered) return;
        recovered = true;
        if (!vWrites) (window.__reloadPage || (() => location.reload()))(); // __reloadPage: only the tests set it
        else if (window.__toast) window.__toast("Your notes can be opened again. Reload this page to see them. What you changed here since the warning was not saved.");
    }
    // Phones and tablets freeze a tab or an installed app left in the background. A frozen tab that runs the
    // database cannot answer the others, so it lets go first: its unsaved changes are in the dbq: journal and
    // reach the database from whichever tab runs it next. When it wakes it joins again.
    document.addEventListener("freeze", () => {
        if (!leader) return;
        frozeLeader = true;
        stopWorker();
        if (letGo) { const f = letGo; letGo = null; f(); }
    });
    let rejoin = null; // settles once a woken tab runs the database again, or knows another tab does
    document.addEventListener("resume", () => {
        if (!frozeLeader || !elect) return;
        frozeLeader = false;
        rejoin = new Promise((res) => {
            setTimeout(res, 3000);
            elect(async () => { try { await lead(); if (dirty.size) schedule(0); res(); return true; } catch (e) { stopWorker(); res(); return false; } }, res);
        });
    });
    // A page that was not listening while other pages wrote (opened ahead of time, kept in the back/forward
    // cache, or frozen in the background) reads the database again. Every value that changed fires a storage
    // event, so what the page shows (chapter ticks, book progress, library cards) is redrawn from it.
    let refreshing = null;
    function refresh() {
        if (refreshing) return refreshing;
        return (refreshing = (async () => {
            await start();
            if (mode !== "sqlite" || volatile) return;
            await new Promise((r) => setTimeout(r, 30)); // a "resume" event first starts taking the database back
            if (rejoin) { const p = rejoin; await p; if (rejoin === p) rejoin = null; }
            // The tab that runs the database reads it too: other tabs may have saved changes it never heard about
            try { merge(await rpc("dump", {}, 4000)); } catch (e) { /* the tab that runs it is changing; lead() merges once this one takes over */ }
            replay(true);
        })().finally(() => { refreshing = null; }));
    }
    document.addEventListener("prerenderingchange", () => { refresh(); });
    addEventListener("pageshow", (e) => { if (e.persisted) refresh(); });
    // Shown again after a while in the background (a phone or tablet can pause a tab or the installed app without
    // telling it): read the database again, so progress made in another tab shows here too
    let hiddenAt = 0;
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
        if (hiddenAt && Date.now() - hiddenAt > 15000 && !document.prerendering && /^\/locked\//.test(location.pathname)) refresh();
        hiddenAt = 0;
    });
    document.addEventListener("resume", () => { refresh(); });
    function start() {
        if (startP) return startP;
        return (startP = new Promise((resolve) => {
            let to = 0, to2 = 0;
            const settle = (m, w) => {
                clearTimeout(to); clearTimeout(to2);
                if (mode === "pending") {
                    mode = m; why = w || "";
                    if (m === "sqlite") { raw.set(USED, "1"); replay(); }
                    else if (raw.get(USED)) {
                        volatile = true;
                        tell("volatile", w === "slow" || w === "leader"
                            ? "Your notes are open in another tab or in the installed app, and it isn't answering, so this page can't show or save them yet. Switch to that tab once, or close it: this page then opens them by itself."
                            : "Your saved notes and progress could not be opened right now, so changes in this tab are not saved. Reload the page to try again.");
                    }
                }
                resolve(mode);
            };
            const fall = (w) => { if (mode === "pending") { stopWorker(); settle("local", w); } };
            if (!(window.isSecureContext && window.Worker && navigator.locks && window.BroadcastChannel && navigator.storage && navigator.storage.getDirectory && /^\/locked\//.test(location.pathname))) return settle("local", "unsupported");
            // A page opened ahead of time (prerendered) may have to wait for the visible page to hand over: no deadline until it shows
            // On a device that has saved notes, a tab that does not get them in time first says why and keeps waiting:
            // usually another tab or the installed app has them and is asleep in the background
            const arm = () => {
                if (!raw.get(USED)) { to = setTimeout(() => fall("slow"), 5000); return; }
                to = setTimeout(() => {
                    if (mode !== "pending") return;
                    tell("wait", "Your notes are open in another tab or in the installed app, which isn't answering. Switch to it once, or close it, and this page carries on.");
                    to2 = setTimeout(() => fall("slow"), 30000);
                }, 8000);
            };
            if (document.prerendering) document.addEventListener("prerenderingchange", arm, { once: true }); else arm();
            chan = new BroadcastChannel("locked-db");
            chan.onmessage = (e) => onMsg(e.data || {}, fall);
            // True while this tab runs the database
            const own = async () => {
                try { await lead(); if (mode === "pending") settle("sqlite"); else if (mode === "local") { stopWorker(); if (volatile) recover(); return false; } return true; }
                catch (e) { stopWorker(); if (chan) chan.postMessage({ c: "local", why: reasonOf(e) }); fall(reasonOf(e)); return false; }
            };
            elect = (own2, busy) => navigator.locks.request("locked-db-leader", { ifAvailable: true }, async (lock) => {
                if (lock) { if (await own2()) await hold(); return; }
                if (busy) busy(); // another tab runs it
                // Another tab runs it: ask that tab for the data, and wait to take over if it closes
                navigator.locks.request("locked-db-leader", async () => { if (await own2()) await hold(); });
                // Keep asking while this tab has nothing: a tab asleep in the background answers once it wakes
                for (let i = 0; (mode === "pending" || (volatile && !recovered)) && i < 400; i++) {
                    try {
                        const rows = await rpc("dump", {}, i < 8 ? 600 : 1500);
                        if (mode === "pending") { merge(rows); settle("sqlite"); } else if (volatile) recover();
                        return;
                    } catch (e) { if (i >= 8) await new Promise((r) => setTimeout(r, 1500)); }
                }
            });
            elect(own);
        }));
    }

    // ── Status and backup, for the Data dialog ──
    const storageInfo = async () => {
        const o = {};
        try { o.persisted = await navigator.storage.persisted(); } catch (e) { /* not supported */ }
        try { const e = await navigator.storage.estimate(); o.usage = e.usage; o.quota = e.quota; } catch (e) { /* not supported */ }
        return o;
    };
    async function status() {
        await start();
        const out = { mode, why, volatile, local: mode === "local" && !volatile ? LS.keys().length : 0 };
        if (mode === "sqlite") { try { Object.assign(out, await rpc("info", {}, 6000)); } catch (e) { out.error = reasonOf(e); } out.pending = dirty.size; }
        return Object.assign(out, await storageInfo());
    }
    const needDb = async () => { await start(); if (mode !== "sqlite") throw Object.assign(new Error("The database is not used on this device."), { code: "LOCAL" }); };
    async function exportFile(name) {
        await needDb();
        if (!name) await flushAll();
        const bytes = await rpc("export", name ? { name } : {}, 20000);
        const d = new Date(), pad = (n) => String(n).padStart(2, "0");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.sqlite3" }));
        a.download = "locked-notes-" + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + (name ? "-backup" : "") + ".sqlite3";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        if (!name) try { localStorage.setItem("backup-last", String(Date.now())); localStorage.removeItem("backup-snooze"); } catch (e) { /* blocked */ }
    }
    // Backup reminder: kept on this device only (not part of the data a backup holds)
    const bkNum = (k) => { try { return +localStorage.getItem(k) || 0; } catch (e) { return 0; } };
    const backupEvery = () => { try { const v = localStorage.getItem("backup-every"); return v === null ? 7 : Math.max(0, +v || 0); } catch (e) { return 7; } };
    // Days since the last backup when a reminder is due, otherwise 0
    function backupDue() {
        const every = backupEvery();
        if (!every) return 0;
        const now = Date.now();
        let last = bkNum("backup-last");
        if (!last) {
            last = bkNum("backup-first");
            if (!last) { try { localStorage.setItem("backup-first", String(now)); } catch (e) { /* blocked */ } return 0; } // the clock starts the first time it is checked
        }
        if (now < bkNum("backup-snooze")) return 0;
        const days = Math.floor((now - last) / 864e5);
        return days >= every ? days : 0;
    }
    const backupSet = (days) => { try { localStorage.setItem("backup-every", String(days)); } catch (e) { /* blocked */ } };
    const backupSnooze = (days) => { try { localStorage.setItem("backup-snooze", String(Date.now() + days * 864e5)); } catch (e) { /* blocked */ } };
    // A one-file copy that works on any device, with or without the database: every saved entry, plus the study clock's
    // history and a few display choices that are kept outside the database. Keys, unlock records and the journal are never in it.
    const DEVICE = ["sc-log", "sc-hist", "sc-auto", "pins-full", "pins-open", "ai-color", "theme", "backup-every"];
    const stampName = (ext) => { const d = new Date(), pad = (n) => String(n).padStart(2, "0"); return "locked-notes-" + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + ext; };
    async function jsonCopy() {
        await start();
        if (mode === "sqlite") await flushAll();
        const data = {}, device = {};
        LS.keys().forEach((k) => { const v = LS.getItem(k); if (v != null) data[k] = v; });
        DEVICE.forEach((k) => { const v = raw.get(k); if (v != null) device[k] = v; });
        return { kind: "locked-notes", v: 1, at: new Date().toISOString(), data, device };
    }
    async function exportJson() {
        const o = await jsonCopy();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([JSON.stringify(o)], { type: "application/json" }));
        a.download = stampName(".json");
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        try { localStorage.setItem("backup-last", String(Date.now())); localStorage.removeItem("backup-snooze"); } catch (e) { /* blocked */ }
        return Object.keys(o.data).length;
    }
    // Adds what the file holds; entries the file does not have are kept. Where the database runs, a copy is taken first
    async function importJson(text) {
        let o = null;
        try { o = JSON.parse(text); } catch (e) { /* not JSON */ }
        if (!o || o.kind !== "locked-notes" || !o.data || typeof o.data !== "object") throw Object.assign(new Error("That is not a notes backup file."), { code: "NOTDB" });
        await start();
        if (volatile) throw Object.assign(new Error("Changes can't be saved in this tab right now. Reload the page and try again."), { code: "VOLATILE" });
        if (mode === "sqlite") { try { await rpc("snap", {}, 20000); } catch (e) { /* an older worker: the merge below removes nothing */ } }
        let n = 0;
        try { Object.keys(o.data).forEach((k) => { const v = o.data[k]; if (DATA.test(k) && typeof v === "string" && v.length < 8e6) { LS.setItem(k, v); n++; } }); }
        catch (e) { throw Object.assign(new Error(`This browser's storage is full, so only ${n} item${n === 1 ? " was" : "s were"} restored.`), { code: "FULL" }); }
        const dev = o.device && typeof o.device === "object" ? o.device : {};
        DEVICE.forEach((k) => { if (typeof dev[k] === "string" && dev[k].length < 2e6) raw.set(k, dev[k]); });
        if (mode === "sqlite" && !(await flushAll())) throw Object.assign(new Error("Some entries are not saved yet. Keep this page open a moment, then reload."), { code: "PENDING" });
        if (chan) chan.postMessage({ c: "reload" });
        return n;
    }
    const swap = async (op, a) => {
        await needDb();
        if (!(await flushAll())) throw Object.assign(new Error("Some recent changes are not saved yet. Try again in a moment."), { code: "PENDING" });
        const r = await rpc(op, a, 60000);
        if (chan) chan.postMessage({ c: "reload" });
        return r;
    };

    // A page opened ahead of time (prerendered, so the next chapter shows at once) must not change anything until
    // it is actually shown: "last opened", reading position and the like would otherwise move for a page never read.
    // Its writes wait here and are made when it shows; if it is thrown away, they go with it.
    const held = new Map();
    const holding = (k, v) => {
        if (!document.prerendering) return false;
        if (!held.size) document.addEventListener("prerenderingchange", () => { const all = [...held]; held.clear(); all.forEach(([a, b]) => { try { if (b === null) api.removeItem(a); else api.setItem(a, b); } catch (e) { /* storage full */ } }); }, { once: true });
        held.set(k, v);
        return true;
    };
    // ── For sync: every entry with the time of its last change, and a way to take in changes from another device ──
    const watchers = new Set();
    const changed = (k, remote) => watchers.forEach((f) => { try { f(k, !!remote); } catch (e) { /* a watcher failed */ } });
    // [key, value or null when deleted, time]. Null in a tab that cannot save (sync must not run there).
    async function entries() {
        await start();
        if (volatile) return null;
        if (mode === "sqlite") return [...cache].filter(([k]) => DATA.test(k)).map(([k, v]) => [k, v == null ? null : v, stamp.get(k) || 1]);
        const out = [], seen = new Set();
        raw.keys().forEach((k) => { if (DATA.test(k)) { const v = raw.get(k), e = jr(k); if (v != null) { out.push([k, v, e ? e.t : 1]); seen.add(k); } } });
        raw.keys().forEach((n) => { if (n.startsWith("dbq:")) { const k = n.slice(4), e = jr(k); if (e && DATA.test(k) && !seen.has(k)) out.push([k, null, e.t]); } });
        return out;
    }
    // rows: [key, value or null, time, the time this tab had when sync read it]. A row is skipped when the entry
    // changed here since (the next sync takes it up), so an edit made while syncing is never overwritten.
    async function apply(rows) {
        await start();
        if (volatile) return rows.map((r) => r[0]);
        const skipped = [];
        for (const [k, v0, t, was] of rows) {
            if (!DATA.test(k) || !Number.isFinite(t)) continue;
            const v = v0 == null ? null : String(v0);
            clock = Math.max(clock, t);
            if (mode === "sqlite") {
                if ((stamp.get(k) || (cache.has(k) ? 1 : 0)) !== was) { skipped.push(k); continue; }
                // Later than what is saved here, even when the other device's clock is behind this one's
                const tt = Math.max(t, (stamp.get(k) || 0) + 1);
                cache.set(k, v); stamp.set(k, tt);
                dirty.set(k, { k, v, t: tt });
                jw(k, { t: tt, v });
                announce(k, v, tt);
            } else {
                const e = jr(k), cur = raw.get(k) != null || e ? (e ? e.t : 1) : 0;
                if (cur !== was) { skipped.push(k); continue; }
                if (v == null) raw.del(k); else if (!raw.set(k, v)) throw Object.assign(new Error("This device's storage is full."), { code: "FULL" });
                jw(k, { t, l: 1 });
            }
            fire(k, v);
            changed(k, true); // open editors and chats take in what another device wrote
        }
        if (mode === "sqlite" && dirty.size) schedule(0);
        return skipped;
    }

    const api = {
        ready: start,
        refresh,
        entries, apply,
        watch: (f) => { watchers.add(f); return () => watchers.delete(f); },
        status,
        exportFile,
        exportJson, importJson, jsonCopy,
        backupDue, backupEvery, backupSet, backupSnooze, backupLast: () => bkNum("backup-last"),
        flushAll,
        importFile: async (file) => {
            if (!file || file.size > 256 * 1024 * 1024) throw Object.assign(new Error("That file is too large."), { code: "NOTDB" });
            return swap("import", { bytes: new Uint8Array(await file.arrayBuffer()) });
        },
        restore: (name) => swap("restore", { name }),
        protect: async () => { try { return await navigator.storage.persist(); } catch (e) { return false; } },
        getItem(k) {
            if (held.has(k)) return held.get(k);
            if ((mode !== "sqlite" && !volatile) || !DATA.test(k)) return localStorage.getItem(k);
            const v = cache.get(k);
            return v == null ? null : v;
        },
        setItem(k, v) {
            v = String(v);
            if (holding(k, v)) return;
            if (!DATA.test(k)) return localStorage.setItem(k, v);
            if (volatile) { cache.set(k, v); vWrites++; return; }
            if (mode !== "sqlite") { localStorage.setItem(k, v); jw(k, { t: now(), l: 1 }); changed(k); return; }
            if (cache.get(k) === v) return;
            const t = tFor(k);
            cache.set(k, v); stamp.set(k, t);
            dirty.set(k, { k, v, t });
            jw(k, { t, v });
            announce(k, v, t);
            schedule(250);
            changed(k);
        },
        removeItem(k) {
            if (holding(k, null)) return;
            if (!DATA.test(k)) return localStorage.removeItem(k);
            if (volatile) { cache.set(k, null); return; }
            if (mode !== "sqlite") { localStorage.removeItem(k); jw(k, { t: now(), l: 1 }); changed(k); return; }
            if (!cache.has(k) || cache.get(k) === null) return;
            const t = tFor(k);
            cache.set(k, null); stamp.set(k, t);
            dirty.set(k, { k, v: null, t });
            jw(k, { t, v: null });
            announce(k, null, t);
            schedule(250);
            changed(k);
        },
        keys() {
            if (mode !== "sqlite" && !volatile) return raw.keys().filter((k) => DATA.test(k));
            return [...cache].filter(([k, v]) => v !== null && DATA.test(k)).map(([k]) => k);
        },
    };
    return api;
})();

// ── Data and backup: where the notes live, and a file copy you can keep ──
(function () {
    const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const size = (n) => (n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : n < 1073741824 ? (n / 1048576).toFixed(1) + " MB" : (n / 1073741824).toFixed(1) + " GB");
    const when = (s) => (/^\d{14}$/.test(s || "") ? new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12), +s.slice(12, 14))).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "");
    const KIND = { auto: "Daily copy", "pre-migrate": "Before an update", "pre-import": "Before an import", "pre-restore": "Before a restore", corrupt: "Damaged file, kept aside" };
    const WHY = { unsupported: "this browser does not support it", slow: "it took too long to start", leader: "another tab could not start it", NEWER: "the saved data is newer than this page" };

    window.__openData = function () {
        if (document.querySelector(".ldb")) return;
        const prev = document.activeElement;
        const el = document.createElement("div");
        el.className = "kb-help ldb";
        el.innerHTML = `<div class="pal__scrim"></div><div class="kb-help__box ldb__box" role="dialog" aria-modal="true" aria-labelledby="ldb-h" tabindex="-1"><div class="kb-help__head"><h2 id="ldb-h">Data on this device</h2><button type="button" class="fc__x" aria-label="Close">&times;</button></div><div class="ldb__body"><p class="ldb__p">Loading...</p></div></div>`;
        document.body.appendChild(el);
        const body = el.querySelector(".ldb__body");
        const close = () => { el.remove(); document.removeEventListener("keydown", onKey, true); if (prev && prev.isConnected) prev.focus({ preventScroll: true }); };
        const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
        document.addEventListener("keydown", onKey, true);
        el.querySelector(".pal__scrim").addEventListener("click", close);
        el.querySelector(".fc__x").addEventListener("click", close);
        el.querySelector(".ldb__box").focus();
        const say = (msg, bad) => { const m = body.querySelector(".ldb__msg"); if (m) { m.textContent = msg; m.classList.toggle("is-bad", !!bad); } };
        let busy = false;

        const s0 = { db: false };
        async function draw() {
            const s = await LS.status();
            const db = s0.db = s.mode === "sqlite";
            const rows = [];
            if (db) {
                rows.push(["Stored in", esc(`A SQLite database on this device (version ${s.version}${s.readOnly ? (s.migrateError ? ", read only: the update to a newer version failed, so your data was left as it was" : ", read only: this page is older than the data") : ""}).`)]);
                rows.push(["Saved items", esc(s.rows + (s.pending ? ` (${s.pending} waiting to be saved)` : ""))]);
                rows.push(["Database size", esc(size(s.size || 0))]);
            } else if (s.volatile) {
                rows.push(["Stored in", esc(`Your saved data is safe on this device, but the database could not be opened${s.why ? " (" + (WHY[s.why] || s.why) + ")" : ""}. Changes in this tab are not saved. Reload the page to try again.`)]);
            } else {
                rows.push(["Stored in", esc(`The browser's basic storage, because the database is not available${s.why ? " (" + (WHY[s.why] || s.why) + ")" : ""}. Everything still works. Entries move into the database the next time it can start.`)]);
                if (!s.volatile) rows.push(["Saved items", esc(String(s.local))]);
            }
            if (s.quota) rows.push(["Space", esc(`${size(s.usage || 0)} used by this site, of about ${size(s.quota)} available.`)]);
            if (s.persisted !== undefined) rows.push(["Kept safe", esc(s.persisted ? "Yes. The browser will not clear this data when space runs low." : "Not yet. The browser may clear it if the device runs out of space.")]);
            const bk = (s.backups || []).map((b) => `<li><span><b>${esc(KIND[b.kind] || b.kind)}</b><small>${esc(when(b.at))} &middot; ${size(b.size)}</small></span><span class="ldb__row-acts">${b.kind === "corrupt" ? "" : `<button type="button" class="lib-tool" data-restore="${esc(b.name)}">Restore</button>`}<button type="button" class="lib-tool" data-dl="${esc(b.name)}">Download</button></span></li>`).join("");
            body.innerHTML = `${s.recovered ? `<p class="ldb__p is-bad">The database file was damaged, so ${s.recovered.from ? "the copy from " + esc(when(s.recovered.from)) + " was brought back" : "a new one was started"}.</p>` : ""}
<dl class="ldb__dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>
<div class="ldb__acts">${db ? `<button type="button" class="lib-tool" data-act="export">Download a copy</button>` : ""}${s.volatile ? "" : `<button type="button" class="lib-tool" data-act="json" title="One file with your notes, ink, ticks, flashcards, study time and settings. Restore it on any device">Download for another device</button><button type="button" class="lib-tool" data-act="import">Restore from a file...</button>`}${s.persisted === false ? `<button type="button" class="lib-tool" data-act="protect">Keep this data safe</button>` : ""}</div>
<input type="file" accept=".sqlite3,.sqlite,.db,.json,application/json,application/vnd.sqlite3,application/x-sqlite3" hidden data-file>
<label class="ldb__rem"><input type="checkbox" data-gloss${window.__glossary && !window.__glossary.isOff() ? " checked" : ""}> Show definitions for technical terms</label>
${window.__wake ? `<label class="ldb__rem">Keep the screen on for <select data-wake aria-label="Keep the screen on">${[[0, "off (sleeps as usual)"], [10, "10 minutes"], [30, "30 minutes"], [60, "1 hour"], [120, "2 hours"], [-1, "as long as a page is open"]].map(([v, t]) => `<option value="${v}"${window.__wake.get() === v ? " selected" : ""}>${t}</option>`).join("")}</select> after my last touch</label>` : ""}
${window.__lockIdle ? `<label class="ldb__rem">Lock the library when I'm away for <select data-idle aria-label="Lock when away">${[[0, "never"], [5, "5 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 hour"]].map(([v, t]) => `<option value="${v}"${window.__lockIdle.get() === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>` : ""}
<label class="ldb__rem">Remind me to download a copy <select data-rem aria-label="Backup reminder">${[[7, "every week"], [14, "every 2 weeks"], [30, "every month"], [0, "never"]].map(([v, t]) => `<option value="${v}"${LS.backupEvery() === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>
<p class="ldb__p">${LS.backupLast() ? "Last copy downloaded " + esc(new Date(LS.backupLast()).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })) + "." : "No copy downloaded from this device yet."}</p>
<p class="ldb__msg" role="status"></p>
${bk ? `<p class="kb-help__sub">Automatic copies on this device</p><ul class="ldb__list">${bk}</ul>` : ""}
<p class="kb-help__note">Highlights and notes are encrypted with your password. Reading progress, flashcards and settings are not. A copy keeps both. The file for another device also keeps your study time; restoring it adds to what is here and removes nothing. Clearing this site's data in the browser removes them, so download a copy now and then.</p>
<section class="ldb__sync" data-sync aria-labelledby="ldb-sync-h"></section>`;
            drawSync().catch(() => {});
        }
        // ── Sync across devices (window.__sync, next to the search index) ──
        const SYNC_ERR = {
            TOKEN: "GitHub no longer accepts the token. It has probably expired or been deleted. Your notes are safe here: make a new fine-grained token on GitHub, then tap Change token and paste it.",
            PERM: "The token can't write to this repository. On GitHub, give the token Contents: Read and write for it, or make a new one, then tap Change token.",
            NOREPO: "GitHub can't find the repository with this token. The repository may have been renamed or deleted, or the token no longer includes it. Check it on GitHub, then tap Change token.",
            OFFLINE: "You're offline. Your notes are safe here, and it syncs again when you're back online.",
            NOREACH: "This device can't reach GitHub right now. Check the internet connection. A VPN, an ad blocker, Private DNS or a work or school network can also block api.github.com. Your notes are safe here, and it tries again by itself.",
            NET: "GitHub stopped answering partway through. This is usually a weak connection. Your notes are safe here, and it tries again by itself.",
            BIGUP: "GitHub dropped a large upload, usually because the connection is slow or weak. Try Sync now on Wi-Fi. Your notes are safe here.",
            SLOW: "GitHub took too long to answer, so sync stopped waiting. Your notes are safe here, and it tries again by itself.",
            DOWN: "GitHub is having problems. Your notes are safe here, and it tries again later.",
            RATE: "GitHub asked to wait a while. It tries again later.",
            WRONGKEY: "The copy on GitHub was saved under another password, so it can't be opened here. Nothing was changed on either side.",
            VOLATILE: "This tab can't save right now, so it didn't sync. Reload the page.",
        };
        const syncMsg = (e) => (e && (SYNC_ERR[e.code] || e.msg || e.message)) || "Sync didn't finish.";
        let syncForm = false;
        async function drawSync() {
            const box = body.querySelector("[data-sync]");
            if (!box || !window.__sync) return;
            const st = await window.__sync.state();
            const head = `<p class="kb-help__sub" id="ldb-sync-h">Sync across devices</p>`;
            if (!st.unlocked) { box.innerHTML = head + `<p class="ldb__p">Unlock the library to set up or run sync.</p>`; return; }
            const form = `<div class="ldb__form"><ol class="ldb__steps"><li>On GitHub, make a new <b>private</b> repository, for example notes-sync. Leave it empty.</li><li>Make a <b>fine-grained</b> token (Settings, Developer settings, Personal access tokens, Fine-grained tokens). Repository access: <b>Only select repositories</b>, pick that one. Permissions: <b>Contents: Read and write</b>, nothing else. Pick an expiry date.</li><li>Paste both here. This device keeps the token encrypted with your password.</li></ol>
<label class="ldb__field">Repository <input type="text" data-sy-repo placeholder="owner/notes-sync" autocomplete="off" spellcheck="false" autocapitalize="off"${st.repo ? ` value="${esc(st.repo)}"` : ""}></label>
<label class="ldb__field">Token <input type="password" data-sy-token placeholder="github_pat_..." autocomplete="off" spellcheck="false" autocapitalize="off"></label>
<div class="ldb__acts"><button type="button" class="lib-tool lib-tool--on" data-sy="connect">Connect and sync</button>${st.ready || st.on ? `<button type="button" class="lib-tool" data-sy="cancel">Cancel</button>` : ""}</div></div>`;
            const note = `<p class="kb-help__note">Each device keeps its own full copy. GitHub only gets encrypted files with plain names (s0.bin to sf.bin), so it never sees a title, a page name or a note. When two devices changed the same page, both sets of highlights, ink and cards are kept. Something you deleted on one device while the same page changed on another can come back; delete it again.</p>`;
            if (!st.on || syncForm) {
                box.innerHTML = head + (syncForm ? form : `<p class="ldb__p">Keep your highlights, ink, cards, progress and settings the same on your tablet, phone and computer, through a private GitHub repository of yours.</p><div class="ldb__acts"><button type="button" class="lib-tool" data-sy="setup">Set up sync</button></div>`) + note;
                return;
            }
            if (!st.ready) { syncForm = true; box.innerHTML = head + `<p class="ldb__p is-bad">The sync settings were saved under an older password. Paste the token again.</p>` + form + note; return; }
            const last = st.last ? "Last synced " + new Date(st.last).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) + "." : "Not synced yet.";
            const hi = st.history || {}, fmt = (t) => new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
            const hist = hi.why === "perm" ? `<p class="ldb__p"><small class="ldb__det">GitHub didn't let this token clear the repository's old history, perhaps because of a branch rule. Sync works as before; the history just keeps growing.</small></p>`
                : hi.done ? `<p class="ldb__p"><small class="ldb__det">Old history cleared ${esc(fmt(hi.done))}${hi.was ? " (" + hi.was + " versions)" : ""}. It is cleared again by itself about once a month.</small></p>` : "";
            box.innerHTML = head + `<p class="ldb__p">Syncing with the private repository <b>${esc(st.repo)}</b>. ${esc(st.running ? "Syncing now..." : last)}</p>${st.err && !st.running ? `<p class="ldb__p is-bad">${esc(syncMsg(st.err))}${st.err.at ? ` <small class="ldb__det">(${esc(new Date(st.err.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }))}${st.err.det ? ", " + esc(st.err.det) : ""})</small>` : ""}</p>` : ""}
<div class="ldb__acts"><button type="button" class="lib-tool" data-sy="now"${st.running ? " disabled" : ""}>Sync now</button><button type="button" class="lib-tool" data-sy="token">Change token</button>${st.err && st.err.code === "WRONGKEY" ? `<button type="button" class="lib-tool" data-sy="replace">Replace the GitHub copy</button>` : ""}<button type="button" class="lib-tool" data-sy="forget">Stop syncing here</button></div>` + hist + note;
        }
        const syDone = (r) => r && (r.down || r.up) ? `Synced: ${r.down} change${r.down === 1 ? "" : "s"} brought in${r.joined ? ", " + r.joined + " joined" : ""}, ${r.up} file${r.up === 1 ? "" : "s"} sent.` : "Synced. Everything was already the same.";
        body.addEventListener("click", (e) => {
            const b = e.target.closest("[data-sy]");
            if (!b || !window.__sync) return;
            const a = b.dataset.sy;
            if (a === "setup" || a === "token") { syncForm = true; drawSync(); return; }
            if (a === "cancel") { syncForm = false; drawSync(); return; }
            if (a === "connect") {
                const repo = body.querySelector("[data-sy-repo]").value, token = body.querySelector("[data-sy-token]").value;
                run(async () => { try { const r = await window.__sync.connect(token, repo); syncForm = false; say(syDone(r)); } catch (x) { say(syncMsg(x), true); } await drawSync(); });
                return;
            }
            if (a === "now") run(async () => { try { say(syDone(await window.__sync.now())); } catch (x) { say(syncMsg(x), true); } await drawSync(); });
            if (a === "replace") {
                if (!window.confirm("Replace the copy on GitHub with this device's notes? Changes that only another device made since its last sync are lost, so sync your other devices first if you can. Notes on this device are not changed.")) return;
                run(async () => { try { say(syDone(await window.__sync.replace())); } catch (x) { say(syncMsg(x), true); } await drawSync(); });
            }
            if (a === "forget") {
                if (!window.confirm("Stop syncing on this device? Your notes stay here, and the copy on GitHub stays as it is.")) return;
                window.__sync.forget(); syncForm = false; say("Sync is off on this device. Your notes are still here."); drawSync();
            }
        });

        const run = async (fn, okMsg) => {
            if (busy) return;
            busy = true;
            say("Working...");
            try { await fn(); const m = body.querySelector(".ldb__msg"); if (okMsg || (m && m.textContent === "Working...")) say(okMsg || ""); } // a message the step wrote itself stays
            catch (e) { say((e && e.message) || "Something went wrong.", true); }
            busy = false;
        };
        body.addEventListener("click", (e) => {
            const b = e.target.closest("button");
            if (!b) return;
            if (b.dataset.act === "export") run(() => LS.exportFile(), "Copy downloaded. Keep the file somewhere safe.");
            else if (b.dataset.act === "json") run(async () => { const n = await LS.exportJson(); await draw(); say(`Downloaded ${n} saved item${n === 1 ? "" : "s"}. Restore the file on the other device from this dialog.`); });
            else if (b.dataset.dl) run(() => LS.exportFile(b.dataset.dl), "Downloaded.");
            else if (b.dataset.act === "import") body.querySelector("[data-file]").click();
            else if (b.dataset.act === "protect") run(async () => { const ok = await LS.protect(); await draw(); say(ok ? "Done. This data is now kept safe." : "The browser did not allow it. Installing the app often helps.", !ok); });
            else if (b.dataset.restore) {
                if (!window.confirm("Replace everything on this device with this copy? A copy of what you have now is kept first.")) return;
                run(async () => { await LS.restore(b.dataset.restore); say("Restored. Reloading..."); setTimeout(() => location.reload(), 600); });
            }
        });
        body.addEventListener("change", (e) => {
            const gx = e.target.closest("[data-gloss]");
            if (gx && window.__glossary) { if (gx.checked) { window.__glossary.on(); window.__glossary.mark(document); say("Terms are underlined again: hover, tap or press Enter on one to see what it means."); } else { try { localStorage.setItem("gl-off", "1"); } catch (er) { /* blocked */ } window.__glossary.unmark(document); say("Term definitions are off."); } return; }
            const wk = e.target.closest("[data-wake]");
            if (wk && window.__wake) { window.__wake.set(+wk.value); say(+wk.value > 0 ? "The screen stays on until " + wk.options[wk.selectedIndex].text + " pass with no touch, key, pen or scroll." : +wk.value < 0 ? "The screen stays on while a library page is open and showing." : "The screen sleeps as usual."); return; }
            const idle = e.target.closest("[data-idle]");
            if (idle && window.__lockIdle) { window.__lockIdle.set(+idle.value); say(+idle.value ? "The library locks itself after " + idle.options[idle.selectedIndex].text + " with no touch, key or scroll." : "The library stays unlocked until you lock it or the time you picked at unlock runs out."); return; }
            const rem = e.target.closest("[data-rem]");
            if (rem) { LS.backupSet(+rem.value); say(+rem.value ? "You will be reminded " + rem.options[rem.selectedIndex].text + "." : "Reminders are off."); return; }
            const f = e.target.closest("[data-file]");
            if (!f || !f.files[0]) return;
            const file = f.files[0];
            f.value = "";
            if (/\.json$/i.test(file.name) || file.type === "application/json") {
                if (file.size > 64 * 1024 * 1024) { say("That file is too large.", true); return; }
                if (!window.confirm(`Add everything in "${file.name}" to this device? Items with the same name are replaced by the file's copy, and everything else here is kept.`)) return;
                run(async () => { const n = await LS.importJson(await file.text()); say(`Restored ${n} item${n === 1 ? "" : "s"}. Reloading...`); setTimeout(() => location.reload(), 900); });
                return;
            }
            if (!s0.db) { say("A .sqlite3 copy needs the database, which this browser can't run. Use a .json copy instead.", true); return; }
            if (!window.confirm(`Replace everything on this device with "${file.name}"? A copy of what you have now is kept first.`)) return;
            run(async () => { await LS.importFile(file); say("Restored. Reloading..."); setTimeout(() => location.reload(), 600); });
        });
        draw().catch(() => { body.innerHTML = '<p class="ldb__p is-bad">Could not read the database status.</p>'; });
    };
})();

// Landscape two-pane view: on a tablet held sideways (or any window at least 1000px wide in landscape), Ask AI and the
// flashcards open as a pane on the right instead of over the page, so the chapter stays readable on the left.
// Only classes on <html> change; the layout is in elements.css ("Landscape two-pane view"). Not while the rough paper is open
(function () {
    if (!window.matchMedia || !window.MutationObserver) return;
    const mq = window.matchMedia("(orientation: landscape) and (min-width: 1000px)");
    const root = document.documentElement;
    let raf = 0;
    const sync = () => {
        raf = 0;
        const ai = !!document.querySelector(".ai-card:not([hidden])"), fc = !!document.querySelector(".fc");
        const on = mq.matches && (ai || fc) && !root.classList.contains("rp-open") && !root.classList.contains("ce-on"); // the code editor already has the right side
        if (root.classList.contains("pane-on") !== on) { root.classList.toggle("pane-on", on); window.dispatchEvent(new Event("resize")); } // the ink layer and pins measure again
        root.classList.toggle("pane-ai", on && ai);
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(sync); };
    const start = () => {
        new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
        new MutationObserver(later).observe(root, { attributes: true, attributeFilter: ["class"] });
        if (mq.addEventListener) mq.addEventListener("change", later); else if (mq.addListener) mq.addListener(later);
        sync();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();

// "New version ready": every open page compares its own version (the ?v= on its components.js) with /version.txt,
// which each deploy writes. When they differ, the page offers a one-tap reload. One tab's check is shared with the
// others through localStorage (ver-latest), so a dozen open tabs make one request, and a tab that was asleep or
// offline hears about the update when it wakes. Nothing reloads by itself: a tab may hold an Ask AI answer or a
// note being typed. The reload first saves what is waiting (the notes database and any ink or highlights being
// written). The notes database works across versions (an older tab and a newer one share it safely).
(function () {
    if (!document.querySelector || !window.fetch) return;
    const sc = document.querySelector('script[src*="/components.js?v="]');
    const own = sc && (sc.getAttribute("src").match(/[?&]v=([0-9a-f]{6,40})/) || [])[1];
    if (!own) return; // a page without a version (dev server, tests): nothing to compare
    const KEY = "ver-latest", EVERY = 30 * 60 * 1000, FRESH = 5 * 60 * 1000;
    const rd = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const wr = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* blocked */ } };
    const ss = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { return null; } };
    const latest = () => { try { const o = JSON.parse(rd(KEY) || "null"); return o && /^[0-9a-f]{6,40}$/.test(o.v) && Number.isFinite(o.t) ? o : null; } catch (e) { return null; } };
    let bar = null, checking = false;
    // After a reload that did not bring the new version (the page was still cached), wait before offering it again
    const tried = () => { const t = ss("ver-tried"); if (!t) return false; const [v, at] = t.split(":"); return v && +at && Date.now() - +at < 10 * 60 * 1000 ? v : false; };
    function consider(v) {
        if (!v || v === own) { if (bar) hide(); return; }
        if (ss("ver-later") === v || tried() === v) return;
        show(v);
    }
    function hide() { if (bar) { bar.remove(); bar = null; } }
    function show(v) {
        if (bar) { bar.dataset.v = v; return; }
        if (!document.body) return;
        bar = document.createElement("div");
        bar.className = "ver-bar";
        bar.setAttribute("role", "status");
        bar.dataset.v = v;
        bar.innerHTML = '<span class="ver-bar__t">A new version of this site is ready.</span><button type="button" class="ver-bar__go">Reload</button><button type="button" class="ver-bar__x" aria-label="Not now">&times;</button>';
        const t = bar.querySelector(".ver-bar__t"), go = bar.querySelector(".ver-bar__go");
        bar.querySelector(".ver-bar__x").addEventListener("click", () => { ss("ver-later", bar.dataset.v); hide(); });
        go.addEventListener("click", async () => {
            if (navigator.onLine === false) { t.textContent = "You're offline. Reload once you're back online."; return; }
            go.disabled = true; go.textContent = "Saving";
            try {
                const waits = (window.__saving || []).map((f) => { try { return f(); } catch (e) { return null; } });
                await Promise.race([Promise.all(waits), new Promise((r) => setTimeout(r, 3000))]);
                if (typeof LS !== "undefined" && LS.flushAll) await Promise.race([LS.flushAll(), new Promise((r) => setTimeout(r, 4000))]);
            } catch (e) { /* the journal keeps anything not saved yet, and it goes in on the next start */ }
            go.textContent = "Reloading";
            ss("ver-tried", bar.dataset.v + ":" + Date.now());
            try { await fetch(location.href, { cache: "reload", credentials: "same-origin" }); } catch (e) { /* offline: the reload below still tries */ }
            (window.__reloadPage || (() => location.reload()))();
        });
        document.body.appendChild(bar);
    }
    async function check(force) {
        if (checking || document.prerendering || document.visibilityState === "hidden") return;
        const l = latest();
        // Another tab just looked and found this page's version: nothing to do. A different answer is asked again,
        // because that tab may have looked just before this page was published
        if (!force && l && Date.now() - l.t < FRESH && l.v === own) return consider(l.v);
        if (navigator.onLine === false) { if (l && l.v !== own) consider(l.v); return; } // tapping Reload then says to wait for the connection
        checking = true;
        try {
            const r = await fetch("/version.txt?t=" + Date.now(), { cache: "no-store", credentials: "same-origin" });
            const v = r.ok ? (await r.text()).trim() : "";
            if (/^[0-9a-f]{6,40}$/.test(v)) { const p = latest(); if (!p || p.v !== v || Date.now() - p.t > FRESH / 2) wr(KEY, JSON.stringify({ v, t: Date.now() })); consider(v); }
        } catch (e) { /* offline or blocked: try again later */ } finally { checking = false; }
    }
    // A reload that worked: forget the guard
    const t0 = tried(); if (t0 && t0 === own) ss("ver-tried", null);
    if (t0 && t0 !== own) { // reloaded, still the old page: say so once, then wait
        const say = () => window.__toast && window.__toast("The update hasn't reached this page yet. It will be offered again in a few minutes.");
        setTimeout(say, 1500);
    }
    // Only a new answer counts: the same version with a newer time is another tab's routine look
    addEventListener("storage", (e) => {
        if (e.key !== KEY) return;
        const l = latest(); if (!l) return;
        let was = null; try { was = JSON.parse(e.oldValue || "null"); } catch (x) { /* unreadable */ }
        if (was && was.v === l.v && bar) return;
        if (l.v === own) hide(); else if (!bar) check(true);
    });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    addEventListener("online", () => check(true));
    setInterval(() => check(true), EVERY);
    const go = () => setTimeout(() => check(), 4000);
    if (document.prerendering) document.addEventListener("prerenderingchange", go, { once: true }); else go();
    window.__verCheck = check; // the tests call it
})();

// App shell for the locked library: page changes that slide the right way, a tab bar on phones, and locking after
// you have been away. Pages still load one by one (each is its own encrypted file), but the next chapter is opened
// ahead of time (speculation rules in header.html) and the change is a view transition, so it feels like one app.
(function () {
    if (!document.querySelector || !/^\/locked\//.test(location.pathname)) return;
    const ss = (fn) => { try { return fn(); } catch (e) { return null; } };
    // Which way the chapter moves: next slides in from the right, previous from the left
    window.addEventListener("pageswap", (e) => {
        if (!e.viewTransition || !e.activation || !e.activation.entry) return;
        const to = e.activation.entry.url, href = (sel) => { const a = document.querySelector(sel); return a ? a.href : null; };
        const dir = e.activation.navigationType === "traverse" ? "" : to === href("a[rel~=next]") ? "next" : to === href("a[rel~=prev]") ? "prev" : "";
        ss(() => (dir ? sessionStorage.setItem("vt-dir", dir) : sessionStorage.removeItem("vt-dir")));
        if (dir) ss(() => e.viewTransition.types.add(dir));
    });
    window.addEventListener("pagereveal", (e) => {
        const dir = ss(() => sessionStorage.getItem("vt-dir"));
        ss(() => sessionStorage.removeItem("vt-dir"));
        if (e.viewTransition && (dir === "next" || dir === "prev")) ss(() => e.viewTransition.types.add(dir));
    });
    // Phones: Library, Search, Flashcards (with how many are due) and My notes, always one tap away
    const I = {
        lib: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h4v14H4zM10 5h4v14h-4zM16.5 5.5l3.5 1-3 12.5-3.5-1z"/></svg>',
        find: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>',
        cards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="7" width="13" height="13" rx="2"/><path d="M7.5 4h11a2 2 0 0 1 2 2v11"/></svg>',
        notes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h10l4 4v12H5z"/><path d="M9 12h6M9 16h4"/></svg>',
        cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h2M14 14h2M8 17.2h2"/></svg>',
    };
    window.__appTabs = () => {
        document.querySelectorAll(".app-tabs").forEach((x) => x.remove());
        const home = location.pathname === "/locked/";
        const book = (location.pathname.match(/^\/locked\/([a-z0-9-]+)\//) || [])[1] || "";
        const hasCards = !!document.querySelector(".locked__cards");
        const due = hasCards && book && window.__cardsDue ? window.__cardsDue(book) : 0;
        const nav = document.createElement("nav");
        nav.className = "app-tabs";
        nav.setAttribute("aria-label", "Library tabs");
        nav.innerHTML = `<a class="app-tabs__b${home ? " is-here" : ""}" href="/locked/"${home ? ' aria-current="page"' : ""}>${I.lib}<span>Library</span></a><button type="button" class="app-tabs__b" data-t="find">${I.find}<span>Search</span></button><a class="app-tabs__b app-tabs__cal" href="/locked/#cal">${I.cal}<span>Calendar</span></a>${hasCards ? `<button type="button" class="app-tabs__b" data-t="cards">${I.cards}<span>Cards</span>${due ? `<b class="app-tabs__n" aria-label="${due} due">${due > 99 ? "99+" : due}</b>` : ""}</button>` : `<a class="app-tabs__b" href="/locked/cheatsheet/">${I.cards}<span>Cheat sheet</span></a>`}<button type="button" class="app-tabs__b" data-t="notes">${I.notes}<span>My notes</span></button>`;
        nav.addEventListener("click", (e) => {
            const b = e.target.closest("[data-t]");
            if (!b) return;
            if (b.dataset.t === "find" && window.__openPalette) window.__openPalette();
            else if (b.dataset.t === "cards") { const c = document.querySelector(".locked__cards"); if (c) c.click(); }
            else if (b.dataset.t === "notes" && window.__openNotesSearch) window.__openNotesSearch();
        });
        document.body.appendChild(nav);
        document.body.classList.add("has-tabs");
        // The installed app's Search shortcut opens /locked/#search
        if (location.hash === "#search" && window.__openPalette) { ss(() => history.replaceState(null, "", location.pathname + location.search)); setTimeout(() => window.__openPalette(), 50); }
    };
    // Lock after you have been away: no touch, key or scroll in any tab of the library for the time you pick
    const IDLE = "lock-idle", SEEN = "lock-active";
    const mins = () => Math.max(0, +ss(() => localStorage.getItem(IDLE)) || 0);
    let mark = 0;
    const active = () => { const now = Date.now(); if (now - mark > 15000) { mark = now; ss(() => localStorage.setItem(SEEN, String(now))); } };
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach((t) => document.addEventListener(t, active, { passive: true, capture: true }));
    window.addEventListener("scroll", active, { passive: true });
    const check = () => {
        const m = mins();
        if (!m || document.prerendering || !window.__lockedLockNow || !document.querySelector("[data-locked-content]:not([hidden]) > *")) return;
        const last = Math.max(mark, +ss(() => localStorage.getItem(SEEN)) || 0);
        if (last && Date.now() - last > m * 60000) { window.__lockedLockNow(); if (window.__toast) window.__toast("Locked after " + m + " minutes away"); }
    };
    if (!document.prerendering) active(); else document.addEventListener("prerenderingchange", active, { once: true });
    setInterval(check, 30000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    window.__lockIdle = { get: mins, set: (m) => { ss(() => localStorage.setItem(IDLE, String(Math.max(0, +m || 0)))); active(); } };
})();

// Keep the screen on (/locked/ pages): a screen wake lock while you study, let go after the minutes you pick
// with no touch, key, pen or scroll (localStorage "wake-mins", default 30, 0 = off, -1 = as long as the page is
// open). Taken again at the next touch and whenever the page shows again. Browsers without the Screen Wake Lock
// API simply sleep as before.
(function () {
    if (!/^\/locked\//.test(location.pathname) || !navigator.wakeLock || !navigator.wakeLock.request) return;
    const KEY = "wake-mins";
    const ss = (f) => { try { return f(); } catch (e) { return null; } };
    const mins = () => { const v = ss(() => localStorage.getItem(KEY)); return v === null || v === "" || !Number.isFinite(+v) ? 30 : +v; };
    let lock = null, asking = false, last = Date.now(), timer = 0;
    const release = () => { clearTimeout(timer); timer = 0; const l = lock; lock = null; if (l) l.release().catch(() => {}); };
    const arm = () => {
        clearTimeout(timer); timer = 0;
        const m = mins();
        if (m > 0) timer = setTimeout(() => { if (Date.now() - last >= m * 60000 - 1000) release(); else arm(); }, Math.max(1000, last + m * 60000 - Date.now()));
    };
    const take = async () => {
        if (!mins() || document.prerendering || document.visibilityState !== "visible") return release();
        arm();
        if ((lock && !lock.released) || asking) return;
        asking = true;
        try {
            const l = await navigator.wakeLock.request("screen");
            if (document.visibilityState !== "visible" || !mins()) l.release().catch(() => {});
            else { lock = l; l.addEventListener("release", () => { if (lock === l) lock = null; }); }
        } catch (e) { /* battery saver, or not allowed here: the screen sleeps as usual */ }
        asking = false;
    };
    let seen = 0;
    const touched = () => {
        last = Date.now();
        if (last - seen < 5000 && lock) return; // at most one check every few seconds while it holds
        seen = last;
        take();
    };
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach((t) => document.addEventListener(t, touched, { passive: true, capture: true }));
    window.addEventListener("scroll", touched, { passive: true });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { last = Date.now(); take(); } });
    if (document.prerendering) document.addEventListener("prerenderingchange", () => { last = Date.now(); take(); }, { once: true }); else take();
    window.__wake = {
        get: mins,
        set: (m) => { ss(() => localStorage.setItem(KEY, String(Math.max(-1, Math.round(+m) || 0)))); last = Date.now(); if (mins()) take(); else release(); },
        held: () => !!(lock && !lock.released),
    };
})();

// Library dashboard (/locked/, built by scripts/protect.cjs): the notebooks
// list arrives as JSON inside the decrypted page and is drawn here. Pins,
// filters and "last opened" times stay in this browser (a SQLite database in the browser, see Local database above).
(function () {
    const safe = (fn) => { try { return fn(); } catch (e) { return null; } };
    const load = (k, d) => { const v = safe(() => JSON.parse(LS.getItem(k) || "null")); return v && typeof v === "object" ? v : d; };
    const save = (k, v) => safe(() => LS.setItem(k, JSON.stringify(v)));
    const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    // Shelf colours: distinct hues from a fixed set. The library hands them
    // out in shelf order and remembers them, so notebook pages match
    const PALETTE = [255, 150, 35, 305, 195, 0, 85, 275, 120, 220];
    const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
    // Shelf names come from encrypted front matter, so they are never stored
    // readable on the device: stored data is keyed by a hash of the name
    const shelfKey = (s) => "h" + hash("shelf:" + s).toString(36);
    const hue = (s) => { const m = load("library-hues", {}); const v = m[shelfKey(s)]; return Number.isInteger(v) ? v : PALETTE[hash(s) % PALETTE.length]; };
    const STATUS = { planned: "Planned", "in-progress": "In progress", done: "Done", paused: "Paused" };
    const DUE_DAYS = 14;
    const okSlug = (s) => typeof s === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
    const okUrl = (s) => typeof s === "string" && /^https:\/\/[^\s<>"]+$/.test(s);
    const rel = (t) => {
        if (!t) return "";
        const d = (Date.now() - t) / 864e5;
        if (!(d >= 0)) return "just now";
        if (d < 1 / 24) return "just now";
        if (d < 1) return Math.round(d * 24) + "h ago";
        if (d < 2) return "yesterday";
        if (d < 14) return Math.round(d) + " days ago";
        if (d < 60) return Math.round(d / 7) + " weeks ago";
        return new Date(t).toLocaleDateString(undefined, { month: "short", year: "numeric" });
    };
    const initials = (t) => (String(t).match(/[A-Za-z0-9]+/g) || ["?"]).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    const visits = () => load("library-visits", {});
    // Due: a done notebook not opened for a while, or flashcards whose review day has come
    const isDue = (n, v) => (n.status === "done" && !((v[n.slug] || 0) > Date.now() - DUE_DAYS * 864e5)) || (window.__cardsDue ? window.__cardsDue(n.slug) > 0 : false);

    // Notebook pages call this: remember when it was opened
    window.__libraryVisit = (slug) => {
        if (!okSlug(slug)) return;
        const v = visits();
        v[slug] = Date.now();
        const keep = Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 200);
        save("library-visits", Object.fromEntries(keep));
    };
    window.__libraryHue = hue;
    window.__libraryStatus = STATUS;

    // Highlight query words in text, escaping everything else
    function mark(text, terms) {
        const low = text.toLowerCase();
        const ranges = [];
        terms.forEach((t) => { let i = low.indexOf(t); while (t && i >= 0) { ranges.push([i, i + t.length]); i = low.indexOf(t, i + t.length); } });
        ranges.sort((a, b) => a[0] - b[0]);
        let out = "", at = 0;
        for (const [a, b] of ranges) {
            if (b <= at) continue;
            const s = Math.max(a, at);
            out += esc(text.slice(at, s)) + "<mark>" + esc(text.slice(s, b)) + "</mark>";
            at = b;
        }
        return out + esc(text.slice(at));
    }
    function snippet(text, terms) {
        const low = text.toLowerCase();
        const pos = Math.min(...terms.map((t) => { const i = low.indexOf(t); return i < 0 ? Infinity : i; }));
        if (!isFinite(pos)) return text.slice(0, 140) + (text.length > 140 ? "…" : "");
        const s = Math.max(0, pos - 50);
        return (s ? "…" : "") + text.slice(s, s + 160) + (s + 160 < text.length ? "…" : "");
    }

    const ICON = {
        search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
        pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17v5"/><path d="M9 3h6l-1 6 4 4H6l4-4z"/></svg>',
        grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
        list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>',
        graph: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="9" cy="18" r="2.5"/><path d="M8.3 7.1l7.4 0.8M7 8.3l1.4 7.4M16.4 10l-5.6 6.2"/></svg>',
        book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5"/><path d="M8 7h8"/></svg>',
    };

    // Knowledge graph (library "Graph" layout), in the spirit of Obsidian's
    // graph view: a force layout of notebooks, their topics, tags and the
    // links between notebooks. Canvas for speed; d3 (already vendored for
    // mind maps) does the forces, zoom and drag. Colours follow the shelves.
    let d3Loading = null;
    const loadD3 = () => window.d3 && window.d3.forceSimulation ? Promise.resolve(window.d3) : (d3Loading || (d3Loading = new Promise((ok, bad) => {
        const s = document.createElement("script");
        s.src = "/vendor/markmap/d3.min.js";
        s.onload = () => ok(window.d3);
        s.onerror = () => { d3Loading = null; bad(new Error("Could not load the graph library")); };
        document.head.appendChild(s);
    })));

    function makeGraph(box, href) {
        const coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
        const reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
        const show = Object.assign({ topics: true, tags: true, shelves: false }, load("library-graph", {}));
        box.innerHTML = `<div class="lib-graph__bar">
<label class="lib-graph__find">${ICON.search}<input type="search" placeholder="Highlight in graph" aria-label="Highlight nodes in the graph" autocomplete="off" spellcheck="false"></label>
<div class="lib-graph__toggles" role="group" aria-label="Show in graph">
<button type="button" data-show="topics">Topics</button><button type="button" data-show="tags">Tags</button><button type="button" data-show="shelves">Shelves</button>
</div>
<div class="lib-graph__btns"><button type="button" data-g="fit">Fit</button><button type="button" data-g="full">Full screen</button></div>
</div>
<div class="lib-graph__stage">
<canvas class="lib-graph__canvas" role="img" tabindex="0"></canvas>
<p class="lib-graph__hint">${coarse ? "Tap a node to select it. Pinch to zoom." : "Drag nodes or the background. Ctrl + scroll to zoom. Click a node to select, double-click to open."}</p>
<div class="lib-graph__legend" aria-hidden="true"></div>
<div class="lib-graph__card" hidden></div>
<p class="lib-graph__status" role="status"></p>
</div>`;
        const stage = box.querySelector(".lib-graph__stage");
        const canvas = box.querySelector("canvas");
        const ctx = canvas.getContext("2d");
        const card = box.querySelector(".lib-graph__card");
        const legend = box.querySelector(".lib-graph__legend");
        const find = box.querySelector(".lib-graph__find input");
        const status = box.querySelector(".lib-graph__status");
        const fullBtn = box.querySelector('[data-g="full"]');
        let d3 = null, sim = null, zoomer = null;
        let list = [], nodes = [], links = [], byId = new Map(), adj = new Map();
        let t = { x: 0, y: 0, k: 1 };
        let w = 0, h = 0, dpr = 1;
        let hover = null, selected = null, focus = null, autoFit = true, dragging = false, paused = false;
        const pos = new Map(); // positions kept across rebuilds, so the graph doesn't jump
        let matches = null;

        // Canvas colours: oklch where the browser takes it, else hsl
        ctx.fillStyle = "#000";
        ctx.fillStyle = "oklch(0.6 0.1 200)";
        const oklch = ctx.fillStyle !== "#000000";
        const tint = (hu, a) => {
            const dark = document.documentElement.dataset.theme === "dark";
            return oklch ? `oklch(${dark ? 0.78 : 0.56} ${dark ? 0.12 : 0.15} ${hu} / ${a})` : `hsla(${hu}, 60%, ${dark ? 68 : 44}%, ${a})`;
        };
        const cssVar = (n) => getComputedStyle(box).getPropertyValue(n).trim() || "#888";

        function setStatus(msg) { status.textContent = msg; }

        function build() {
            nodes.forEach((d) => pos.set(d.id, { x: d.x, y: d.y }));
            const map = new Map();
            const ls = [];
            const seen = new Set();
            const add = (id, o) => { if (!map.has(id)) map.set(id, Object.assign({ id }, o)); return map.get(id); };
            const edge = (a, b, kind) => {
                if (a === b || !map.has(a) || !map.has(b)) return;
                const k = a < b ? a + "|" + b : b + "|" + a;
                if (seen.has(k)) return;
                seen.add(k);
                ls.push({ source: a, target: b, kind });
            };
            list.forEach((n) => {
                const nid = "n:" + n.slug, hu = hue(n.shelf);
                add(nid, { type: "notebook", label: n.title, hue: hu, href: href(n), nb: n });
                if (show.shelves) { add("s:" + n.shelf, { type: "shelf", label: n.shelf, hue: hu }); edge(nid, "s:" + n.shelf, "shelf"); }
                // Books: chapters hang off the book, topics off their chapter
                n.chapters.forEach((c, i) => { const id = "c:" + n.slug + "/" + c.slug; add(id, { type: "chapter", label: (i + 1) + ". " + c.title, hue: hu, href: href(n, "", c.slug), nb: n }); edge(nid, id, "topic"); });
                if (show.topics) n.topics.forEach((tp) => {
                    const id = "t:" + n.slug + (tp.ch ? "/" + tp.ch : "") + "#" + tp.id;
                    add(id, { type: "topic", label: tp.title, hue: hu, href: href(n, tp.id, tp.ch), nb: n });
                    edge(tp.ch ? "c:" + n.slug + "/" + tp.ch : nid, id, "topic");
                });
                if (show.tags) n.tags.forEach((g) => { add("g:" + g, { type: "tag", label: "#" + g, tag: g }); edge(nid, "g:" + g, "tag"); });
            });
            list.forEach((n) => n.links.forEach((l) => {
                const from = l.from && map.has("t:" + n.slug + "#" + l.from) ? "t:" + n.slug + "#" + l.from : "n:" + n.slug;
                const tt = "t:" + l.to + (l.ch ? "/" + l.ch : "") + "#" + l.id, tc = "c:" + l.to + "/" + l.ch;
                const to = l.id && map.has(tt) ? tt : l.ch && map.has(tc) ? tc : "n:" + l.to;
                edge(from, to, "link");
            }));
            // Neighbours, for highlighting and the local graph
            const nb = new Map([...map.keys()].map((k) => [k, new Set()]));
            ls.forEach((l) => { nb.get(l.source).add(l.target); nb.get(l.target).add(l.source); });
            // Local graph: the focused node and everything within two steps
            let keep = null;
            if (focus && map.has(focus)) {
                keep = new Set([focus]);
                let ring = [focus];
                for (let depth = 0; depth < 2; depth++) {
                    const next = [];
                    ring.forEach((id) => nb.get(id).forEach((x) => { if (!keep.has(x)) { keep.add(x); next.push(x); } }));
                    ring = next;
                }
            } else focus = null;
            nodes = [...map.values()].filter((d) => !keep || keep.has(d.id));
            links = ls.filter((l) => !keep || (keep.has(l.source) && keep.has(l.target)));
            byId = new Map(nodes.map((d) => [d.id, d]));
            adj = new Map(nodes.map((d) => [d.id, new Set()]));
            links.forEach((l) => { adj.get(l.source).add(l.target); adj.get(l.target).add(l.source); });
            // Size by connections, like Obsidian
            nodes.forEach((d, i) => {
                const deg = adj.get(d.id).size;
                d.r = d.type === "notebook" ? 7 + Math.min(9, Math.sqrt(deg) * 1.6) : d.type === "shelf" ? 11 : d.type === "chapter" ? 5.5 : d.type === "tag" ? 4 + Math.min(5, deg) : 3.5;
                const p = pos.get(d.id);
                if (p && isFinite(p.x)) { d.x = p.x; d.y = p.y; return; }
                // New node: next to a placed neighbour, else on a spiral
                const near = [...adj.get(d.id)].map((x) => pos.get(x)).find((q) => q && isFinite(q.x));
                const a = i * 2.39996, rr = near ? 30 : 12 * Math.sqrt(i + 1);
                d.x = (near ? near.x : 0) + rr * Math.cos(a);
                d.y = (near ? near.y : 0) + rr * Math.sin(a);
            });
            if (selected && !byId.has(selected.id)) selected = null;
            if (selected) selected = byId.get(selected.id);
            hover = null;
            runMatches();
            legendHtml();
            canvas.setAttribute("aria-label", `Knowledge graph: ${list.length} notebook${list.length === 1 ? "" : "s"}, ${nodes.length} nodes, ${links.length} connections${focus ? ", focused on " + byId.get(focus).label : ""}. Use the grid or list layout for a text version.`);
            simulate();
            showCard();
        }

        function simulate() {
            if (sim) sim.stop();
            sim = d3.forceSimulation(nodes)
                .force("link", d3.forceLink(links).id((d) => d.id)
                    .distance((l) => ({ topic: 32, tag: 60, shelf: 95, link: 85 })[l.kind])
                    .strength((l) => ({ topic: 0.9, tag: 0.4, shelf: 0.25, link: 0.45 })[l.kind]))
                .force("charge", d3.forceManyBody().strength((d) => d.type === "notebook" ? -300 : d.type === "shelf" ? -420 : d.type === "tag" ? -90 : -60).distanceMax(520))
                .force("collide", d3.forceCollide((d) => d.r + 3))
                .force("x", d3.forceX(0).strength(0.045))
                .force("y", d3.forceY(0).strength(0.045))
                .on("tick", () => {
                    if (!canvas.isConnected) return sim.stop();
                    if (autoFit) fit(false);
                    draw();
                });
            if (reduced || paused) {
                sim.stop();
                for (let i = 0; i < 300; i++) sim.tick();
                if (autoFit) fit(false);
                draw();
            }
        }

        function resize() {
            const r = stage.getBoundingClientRect();
            if (!r.width) return;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            w = r.width; h = r.height;
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            canvas.style.width = w + "px";
            canvas.style.height = h + "px";
            if (autoFit) fit(false);
            draw();
        }

        function fit(animate, only) {
            const set = only || nodes;
            if (!set.length || !w || !zoomer) return;
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            set.forEach((d) => { x0 = Math.min(x0, d.x - d.r); y0 = Math.min(y0, d.y - d.r); x1 = Math.max(x1, d.x + d.r); y1 = Math.max(y1, d.y + d.r); });
            if (!isFinite(x0)) return;
            const pad = 48;
            const k = Math.max(0.15, Math.min(2.2, Math.min((w - pad * 2) / Math.max(1, x1 - x0), (h - pad * 2) / Math.max(1, y1 - y0))));
            const tr = d3.zoomIdentity.translate(w / 2 - k * (x0 + x1) / 2, h / 2 - k * (y0 + y1) / 2).scale(k);
            const sel = d3.select(canvas);
            if (animate && !reduced) sel.transition().duration(450).call(zoomer.transform, tr);
            else sel.call(zoomer.transform, tr);
        }

        function runMatches() {
            const q = find.value.trim().toLowerCase();
            matches = q ? new Set(nodes.filter((d) => d.label.toLowerCase().includes(q)).map((d) => d.id)) : null;
            find.setAttribute("aria-description", matches ? matches.size + " match" + (matches.size === 1 ? "" : "es") : "");
        }

        function draw() {
            if (!w || !canvas.isConnected) return;
            const fg = cssVar("--fg"), muted = cssVar("--fg-muted"), bg = cssVar("--bg-elev"), accent = cssVar("--accent");
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);
            ctx.translate(t.x, t.y);
            ctx.scale(t.k, t.k);
            const focusNode = hover || selected;
            const lit = focusNode ? new Set([focusNode.id, ...adj.get(focusNode.id)]) : null;
            const dimmed = (id) => (lit && !lit.has(id)) || (matches && !matches.has(id) && !(lit && lit.has(id)));
            // Edges
            links.forEach((l) => {
                const a = l.source, b = l.target;
                const on = lit && (a.id === focusNode.id || b.id === focusNode.id);
                ctx.globalAlpha = on ? 0.95 : (dimmed(a.id) || dimmed(b.id)) ? 0.06 : l.kind === "link" ? 0.75 : l.kind === "tag" ? 0.4 : 0.55;
                ctx.strokeStyle = l.kind === "link" ? accent : on ? tint(focusNode.hue == null ? 250 : focusNode.hue, 1) : l.kind === "topic" && a.hue != null ? tint(a.hue, 0.6) : muted;
                ctx.lineWidth = (l.kind === "link" ? 1.6 : 1) / Math.max(0.6, Math.sqrt(t.k));
                ctx.setLineDash(l.kind === "tag" ? [3, 3] : []);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
            });
            ctx.setLineDash([]);
            // Nodes
            nodes.forEach((d) => {
                ctx.globalAlpha = dimmed(d.id) ? 0.14 : 1;
                ctx.beginPath();
                ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
                if (d.type === "tag") {
                    ctx.fillStyle = bg; ctx.fill();
                    ctx.lineWidth = 1.5; ctx.strokeStyle = muted; ctx.stroke();
                } else if (d.type === "shelf") {
                    ctx.fillStyle = tint(d.hue, 0.18); ctx.fill();
                    ctx.lineWidth = 2; ctx.strokeStyle = tint(d.hue, 1); ctx.stroke();
                } else {
                    ctx.fillStyle = tint(d.hue, d.type === "topic" ? 0.75 : 1); ctx.fill();
                }
                if (d === selected || (matches && matches.has(d.id))) {
                    ctx.beginPath();
                    ctx.arc(d.x, d.y, d.r + 3.5, 0, Math.PI * 2);
                    ctx.lineWidth = 2 / t.k; ctx.strokeStyle = d === selected ? fg : accent; ctx.stroke();
                }
            });
            // Labels: notebooks once zoomed in a little, the rest closer up
            // or when highlighted, so the overview stays readable
            const fs = 12 / t.k;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            nodes.forEach((d) => {
                const hot = (lit && lit.has(d.id)) || (matches && matches.has(d.id)) || d === selected;
                const need = d.type === "notebook" || d.type === "shelf" ? 0.45 : d.type === "chapter" ? 0.85 : 1.35;
                let a = hot ? 1 : Math.max(0, Math.min(1, (t.k - need) / 0.35));
                if (dimmed(d.id)) a = Math.min(a, 0.15);
                if (a <= 0.02) return;
                ctx.globalAlpha = a;
                ctx.font = `${d.type === "notebook" || d.type === "shelf" ? 600 : 400} ${fs}px Inter, system-ui, sans-serif`;
                const text = d.label.length > 42 ? d.label.slice(0, 40) + "…" : d.label;
                ctx.lineWidth = 3 / t.k;
                ctx.strokeStyle = bg;
                ctx.strokeText(text, d.x, d.y + d.r + 3 / t.k);
                ctx.fillStyle = d.type === "notebook" || hot ? fg : muted;
                ctx.fillText(text, d.x, d.y + d.r + 3 / t.k);
            });
            ctx.globalAlpha = 1;
        }

        function legendHtml() {
            const shelves = [...new Set(list.map((n) => n.shelf))];
            legend.innerHTML = shelves.map((s) => `<span><i style="--hue:${hue(s)}"></i>${esc(s)}</span>`).join("")
                + (show.tags ? '<span><i class="is-tag"></i>Tag</span>' : "")
                + (list.some((n) => n.links.length) ? '<span><i class="is-link"></i>Link</span>' : "");
        }

        function showCard() {
            const d = selected;
            if (!d) { card.hidden = true; return; }
            let kind = "", meta = "";
            const deg = adj.get(d.id).size;
            if (d.type === "notebook") {
                kind = d.nb.shelf + (d.nb.kind === "book" ? " · Book" : "");
                meta = `${STATUS[d.nb.status]} · ${d.nb.topics.length} topic${d.nb.topics.length === 1 ? "" : "s"} · ${deg} connection${deg === 1 ? "" : "s"}`;
            } else if (d.type === "chapter") { kind = "Chapter"; meta = "In " + d.nb.title; }
            else if (d.type === "topic") { kind = "Topic"; meta = "In " + d.nb.title; }
            else if (d.type === "tag") { kind = "Tag"; const c = [...adj.get(d.id)].filter((x) => x.startsWith("n:")).length; meta = c + " notebook" + (c === 1 ? "" : "s"); }
            else { kind = "Shelf"; meta = deg + " notebook" + (deg === 1 ? "" : "s"); }
            card.innerHTML = `<p class="lib-graph__kind"${d.hue != null ? ` style="--hue:${d.hue}"` : ""}>${esc(kind)}</p>
<p class="lib-graph__title">${esc(d.label)}</p>
<p class="lib-graph__meta">${esc(meta)}</p>
<p class="lib-graph__acts">${d.href ? `<a class="lib-graph__open" href="${d.href}">Open</a>` : ""}<button type="button" data-g="focus">${focus === d.id ? "Show all" : "Local graph"}</button><button type="button" data-g="close" aria-label="Close">×</button></p>`;
            card.hidden = false;
        }

        function select(d, center) {
            selected = d || null;
            showCard();
            if (d && center && zoomer) {
                const k = Math.max(t.k, 1.2);
                const tr = d3.zoomIdentity.translate(w / 2 - k * d.x, h / 2 - k * d.y).scale(k);
                autoFit = false;
                d3.select(canvas).transition().duration(reduced ? 0 : 400).call(zoomer.transform, tr);
            }
            draw();
        }

        function setFocus(id) {
            focus = id;
            autoFit = true;
            build();
            if (focus) setStatus("Local graph of " + byId.get(focus).label + ". Use Show all to go back.");
            else setStatus("Showing the whole library.");
        }

        function nodeAt(e) {
            const [px, py] = d3.pointer(e, canvas);
            const x = (px - t.x) / t.k, y = (py - t.y) / t.k;
            let best = null, bd = Infinity;
            nodes.forEach((d) => { const dd = Math.hypot(d.x - x, d.y - y); if (dd < bd) { bd = dd; best = d; } });
            return best && bd <= best.r + (coarse ? 14 : 6) / t.k ? best : null;
        }

        function wire() {
            const sel = d3.select(canvas);
            let moved = false;
            // Drag a node; a press on the background goes to zoom (pan)
            sel.call(d3.drag()
                .container(canvas)
                .subject((e) => nodeAt(e.sourceEvent || e))
                .on("start", (e) => { moved = false; dragging = true; if (!e.active && !reduced) sim.alphaTarget(0.25).restart(); e.subject.fx = e.subject.x; e.subject.fy = e.subject.y; })
                .on("drag", (e) => { moved = true; autoFit = false; e.subject.fx = (d3.pointer(e.sourceEvent, canvas)[0] - t.x) / t.k; e.subject.fy = (d3.pointer(e.sourceEvent, canvas)[1] - t.y) / t.k; if (reduced) { e.subject.x = e.subject.fx; e.subject.y = e.subject.fy; draw(); } })
                .on("end", (e) => { dragging = false; if (!e.active) sim.alphaTarget(0); e.subject.fx = null; e.subject.fy = null; if (!moved) select(e.subject === selected ? null : e.subject); }));
            zoomer = d3.zoom()
                .scaleExtent([0.15, 6])
                // Plain wheel scrolls the page; Ctrl/Cmd + wheel zooms. Full screen: any wheel
                .filter((e) => e.type === "wheel" ? (document.fullscreenElement === box || box.classList.contains("is-full") || e.ctrlKey || e.metaKey) : !e.button)
                .on("zoom", (e) => { t = e.transform; if (e.sourceEvent) autoFit = false; draw(); });
            sel.call(zoomer).on("dblclick.zoom", null);
            sel.on("click.select", (e) => { if (!e.defaultPrevented && !nodeAt(e)) select(null); });
            sel.on("dblclick.open", (e) => { const d = nodeAt(e); if (d && d.href) location.href = d.href; else if (d) setFocus(d.id); });
            sel.on("pointermove.hover", (e) => {
                if (dragging || e.pointerType === "touch") return;
                const d = nodeAt(e);
                if (d !== hover) { hover = d; canvas.style.cursor = d ? "pointer" : ""; draw(); }
            });
            sel.on("pointerleave.hover", () => { if (hover) { hover = null; draw(); } });
            canvas.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (focus) setFocus(null); else select(null); } });
        }

        box.addEventListener("click", (e) => {
            const b = e.target.closest("button");
            if (!b || !box.contains(b)) return;
            if (b.dataset.show) {
                show[b.dataset.show] = !show[b.dataset.show];
                save("library-graph", show);
                paint();
                autoFit = true;
                build();
            } else if (b.dataset.g === "fit") { autoFit = true; fit(true); }
            else if (b.dataset.g === "full") toggleFull();
            else if (b.dataset.g === "focus" && selected) setFocus(focus === selected.id ? null : selected.id);
            else if (b.dataset.g === "close") select(null);
        });
        find.addEventListener("input", () => { runMatches(); draw(); });
        find.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && matches && matches.size) {
                e.preventDefault();
                const first = nodes.filter((d) => matches.has(d.id)).sort((a, b) => (a.type === "notebook" ? 0 : 1) - (b.type === "notebook" ? 0 : 1))[0];
                select(first, true);
            } else if (e.key === "Escape") { find.value = ""; runMatches(); draw(); }
        });
        const paint = () => box.querySelectorAll("[data-show]").forEach((b) => b.setAttribute("aria-pressed", String(!!show[b.dataset.show])));
        paint();

        // Full screen, with a fallback that fills the window (iPhone Safari)
        function toggleFull() {
            const on = document.fullscreenElement === box || box.classList.contains("is-full");
            if (on) {
                if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {});
                box.classList.remove("is-full");
                document.documentElement.classList.remove("mindmap-open");
            } else if (box.requestFullscreen && document.fullscreenEnabled) {
                box.requestFullscreen().catch(() => { box.classList.add("is-full"); document.documentElement.classList.add("mindmap-open"); });
            } else { box.classList.add("is-full"); document.documentElement.classList.add("mindmap-open"); }
            setTimeout(sync, 60);
        }
        const sync = () => {
            if (!box.isConnected) return;
            const on = document.fullscreenElement === box || box.classList.contains("is-full");
            fullBtn.textContent = on ? "Exit full screen" : "Full screen";
            autoFit = true;
            resize();
        };
        document.addEventListener("fullscreenchange", sync);
        document.addEventListener("keydown", (e) => { if (box.isConnected && e.key === "Escape" && box.classList.contains("is-full")) toggleFull(); });

        // Theme switch: redraw with the new colours
        const mo = new MutationObserver(() => { if (!box.isConnected) return mo.disconnect(); draw(); });
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
        if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(stage);

        let ready = null;
        return {
            update(next) {
                list = next;
                paused = false;
                setStatus("");
                ready = ready || loadD3().then((lib) => { d3 = lib; wire(); resize(); }).catch(() => {
                    ready = null;
                    stage.querySelector(".lib-graph__hint").textContent = "The graph could not load. Check the connection and try again.";
                });
                ready.then(() => { if (!d3) return; autoFit = true; build(); resize(); });
            },
            pause() { paused = true; if (sim) sim.stop(); },
        };
    }

    // Page names alone, for the calendar when it opens before the library is drawn (in memory only)
    window.__libNames = function (json) {
        let data;
        try { data = JSON.parse(json); } catch (e) { return; }
        const names = new Map();
        (data && Array.isArray(data.notebooks) ? data.notebooks : []).forEach((n) => {
            if (!n || !okSlug(n.slug)) return;
            const t = String(n.title || n.slug);
            names.set("/locked/" + n.slug + "/", t);
            (Array.isArray(n.chapters) ? n.chapters : []).forEach((c) => { if (c && okSlug(c.slug)) names.set("/locked/" + n.slug + "/" + c.slug + "/", t + " \u203a " + String(c.title || c.slug)); });
        });
        window.__libTitleOf = (p) => names.get(String(p).replace(/[?#].*$/, "").replace(/\/?$/, "/")) || "";
    };
    window.__renderLibrary = function (out, json) {
        let data;
        try { data = JSON.parse(json); } catch (e) { data = null; }
        const all = (data && Array.isArray(data.notebooks) ? data.notebooks : []).filter((n) => n && okSlug(n.slug)).map((n) => ({
            slug: n.slug,
            title: String(n.title || n.slug),
            shelf: String(n.shelf || "Unsorted"),
            tags: Array.isArray(n.tags) ? n.tags.map(String) : [],
            status: STATUS[n.status] ? n.status : "in-progress",
            summary: String(n.summary || ""),
            source: okUrl(n.source) ? n.source : "",
            updated: Date.parse(n.updated) || 0,
            kind: n.kind === "book" ? "book" : "notebook",
            chapters: Array.isArray(n.chapters) ? n.chapters.filter((c) => c && okSlug(c.slug)).map((c) => ({ slug: c.slug, title: String(c.title || c.slug), minutes: +c.minutes || 1 })) : [],
            topics: Array.isArray(n.topics) ? n.topics.filter((t) => t && typeof t.id === "string").map((t) => ({ id: t.id, title: String(t.title || ""), text: String(t.text || ""), ch: okSlug(t.ch) ? t.ch : "" })) : [],
            questions: +n.questions || 0,
            tasks: { done: +(n.tasks && n.tasks.done) || 0, total: +(n.tasks && n.tasks.total) || 0 },
            minutes: +n.minutes || 1,
            links: Array.isArray(n.links) ? n.links.filter((l) => l && okSlug(l.to)).map((l) => ({ from: String(l.from || ""), to: l.to, ch: okSlug(l.ch) ? l.ch : "", id: String(l.id || "") })) : [],
        }));
        // Page names for the calendar's day log (in memory only, from the library just opened)
        const libNames = new Map();
        all.forEach((n) => { libNames.set("/locked/" + n.slug + "/", n.title); n.chapters.forEach((c) => libNames.set("/locked/" + n.slug + "/" + c.slug + "/", n.title + " › " + c.title)); });
        window.__libTitleOf = (p) => libNames.get(String(p).replace(/[?#].*$/, "").replace(/\/?$/, "/")) || "";
        // A notebook, a book, a book chapter, or a section in either
        const href = (n, id, ch) => "/locked/" + n.slug + "/" + (ch ? ch + "/" : "") + (id ? "#" + encodeURIComponent(id) : "");
        const bookDone = (n) => n.kind === "book" && window.__bookProgress ? window.__bookProgress(n.slug, n.chapters) : null;
        const prefs0 = load("library-prefs", {});
        const shelves = [...new Set(all.map((n) => n.shelf))].sort((a, b) => a.localeCompare(b));
        save("library-hues", Object.fromEntries(shelves.map((s, i) => [shelfKey(s), PALETTE[i % PALETTE.length]])));
        // prefs0.shelf is a shelfKey (older versions stored the name itself)
        const st = {
            shelf: shelves.find((s) => shelfKey(s) === prefs0.shelf || s === prefs0.shelf) || "",
            status: ["all", "active", "done", "due"].includes(prefs0.status) ? prefs0.status : "all",
            sort: ["updated", "opened", "title", "progress"].includes(prefs0.sort) ? prefs0.sort : "updated",
            view: ["list", "graph"].includes(prefs0.view) ? prefs0.view : "grid",
        };
        let graph = null;
        const savePrefs = () => save("library-prefs", Object.assign({}, st, { shelf: st.shelf ? shelfKey(st.shelf) : "" }));
        savePrefs(); // rewrites older prefs that held a shelf name

        const hour = new Date().getHours();
        const hello = hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
        const built = Date.parse(data && data.built) || 0;
        const sum = (f) => all.reduce((a, n) => a + f(n), 0);

        out.innerHTML = `<div class="lib">
<section class="lib-hero">
<p class="lib-hello">${hello}</p>
<p class="lib-sub">${all.length ? `${all.length} notebook${all.length === 1 ? "" : "s"} on ${shelves.length} shel${shelves.length === 1 ? "f" : "ves"}${built ? ". Updated " + esc(rel(built)) : ""}.` : "Your notebooks will appear here."}</p>
<div class="lib-stats">
<div class="lib-stat"><span class="lib-stat__n">${all.length}</span><span class="lib-stat__l">Notebooks</span></div>
<div class="lib-stat"><span class="lib-stat__n">${sum((n) => n.topics.length)}</span><span class="lib-stat__l">Topics</span></div>
<div class="lib-stat"><span class="lib-stat__n">${sum((n) => n.questions)}</span><span class="lib-stat__l">Revise questions</span></div>
<button type="button" class="lib-stat lib-stat--due" data-due-tile><span class="lib-stat__n" data-due-count>0</span><span class="lib-stat__l">Due for review</span></button>
</div>
<div class="lib-tools"><a class="lib-tool lib-tool--cal" href="#cal" data-cal-link>Calendar</a><a class="lib-tool" href="/locked/questions/" data-qbank-link hidden>Question bank</a><a class="lib-tool" href="/locked/cheatsheet/">Cheat sheet</a><a class="lib-tool" href="/locked/cheatsheet/#exam">Exam mode</a><button type="button" class="lib-tool" data-offline-all>Save all for offline</button><button type="button" class="lib-tool" data-notes-search>Search my notes</button><button type="button" class="lib-tool" data-scratch>Scratch pages</button><button type="button" class="lib-tool" data-data-dialog>Data and backup</button><button type="button" class="lib-tool" data-install-app hidden>Install app</button></div>
</section>
<div class="lib-search" role="search">
${ICON.search}
<input type="search" placeholder="Search notebooks, topics, commands" aria-label="Search notebooks and topics" autocomplete="off" spellcheck="false" aria-controls="lib-results" aria-expanded="false" aria-autocomplete="list">
<kbd class="kbd-hint" aria-hidden="true">/</kbd>
<div class="lib-results" id="lib-results" role="listbox" aria-label="Search results" hidden></div>
</div>
<section class="lib-continue" data-continue hidden>
<h2 class="lib-h">Continue</h2>
<div class="lib-recent"></div>
</section>
<section class="lib-shelf">
<div class="lib-toolbar">
<div class="lib-chips" role="group" aria-label="Shelf"></div>
<div class="lib-controls">
<div class="lib-seg" role="group" aria-label="Status">
<button type="button" data-status="all">All</button><button type="button" data-status="active">Active</button><button type="button" data-status="done">Done</button><button type="button" data-status="due">Review due</button>
</div>
<label class="lib-sort"><span class="sr-only">Sort</span><select aria-label="Sort">
<option value="updated">Recently updated</option><option value="opened">Recently opened</option><option value="title">Title A to Z</option><option value="progress">Progress</option>
</select></label>
<div class="lib-view" role="group" aria-label="Layout">
<button type="button" data-view="grid" aria-label="Grid">${ICON.grid}</button><button type="button" data-view="list" aria-label="List">${ICON.list}</button><button type="button" data-view="graph" aria-label="Graph" title="Knowledge graph">${ICON.graph}</button>
</div>
</div>
</div>
<p class="lib-count" aria-live="polite"></p>
<div class="lib-grid"></div>
<div class="lib-graph" hidden></div>
<div class="lib-empty" hidden></div>
</section>
</div>`;

        const $ = (s) => out.querySelector(s);
        // The question bank link shows once its page is published (it is locked on the owner's computer)
        fetch("/locked/questions/", { method: "HEAD", cache: "no-store" }).then((r) => { const a = $("[data-qbank-link]"); if (a && r.ok) a.hidden = false; }).catch(() => {});
        const grid = $(".lib-grid"), empty = $(".lib-empty"), count = $(".lib-count");
        const chips = $(".lib-chips"), sortSel = $(".lib-sort select");
        const q = $(".lib-search input"), results = $(".lib-results");

        function progress(n) {
            const b = bookDone(n);
            if (b && n.chapters.length) return b.done / n.chapters.length;
            return n.tasks.total ? n.tasks.done / n.tasks.total : (n.status === "done" ? 1 : 0);
        }
        const fcStat = (slug) => (window.__cardsStat ? window.__cardsStat(slug) : null) || { total: 0, seen: 0, due: 0 };
        // The deck size goes on the meta line; once it is known, how many are studied is the bar above it
        function fcMeta(s) {
            if (!(s.total || s.seen)) return "";
            const n = s.total || s.seen, word = n + " flashcard" + (n === 1 ? "" : "s");
            const label = s.total ? word : word + " studied";
            // In the list layout there are no bars, so the number studied stays on the line there
            const seen = s.total && s.seen ? `<span class="lib-fc__seen">, ${Math.min(s.seen, s.total)} studied</span>` : "";
            return `<span class="lib-fc" title="${s.due ? s.due + " due for review now" : "None due right now"}">${esc(label)}${seen}${s.due ? ` <b class="lib-fc__due">${s.due} due</b>` : ""}</span>`;
        }
        // One progress row: a bar and "done/total word". A small start shows as a sliver, not an empty bar
        const bar = (done, total, word, title, cls) => {
            const p = total ? Math.min(100, 100 * done / total) : 0;
            return `<div class="lib-progress${cls ? " " + cls : ""}" title="${esc(title)}"><span class="lib-progress__bar"><span style="width:${done > 0 ? `max(${p.toFixed(1)}%, 4px)` : "0%"}"></span></span><span class="lib-progress__l">${done}/${total}${word ? " " + word : ""}</span></div>`;
        };
        function card(n, v, pins) {
            const pinned = pins.includes(n.slug);
            const due = isDue(n, v);
            const b = bookDone(n);
            const [pdone, ptotal, pword] = b ? [b.done, n.chapters.length, "chapters"] : [n.tasks.done, n.tasks.total, "to-dos"];
            const fc = fcStat(n.slug), studied = Math.min(fc.seen, fc.total);
            const rows = (ptotal ? bar(pdone, ptotal, b ? "ch" : "", `${pdone} of ${ptotal} ${pword} done`) : "")
                + (fc.total ? bar(studied, fc.total, "cards", `${studied} of ${fc.total} flashcards studied`, "lib-progress--cards") : "");
            return `<article class="lib-card" style="--hue:${hue(n.shelf)}">
<div class="lib-card__head"><span class="lib-mono" aria-hidden="true">${esc(initials(n.title))}</span>
<span class="lib-card__kicker"><span class="lib-card__shelf">${esc(n.shelf)}</span><span class="lib-status" data-status="${n.status}">${STATUS[n.status]}</span></span>
<button type="button" class="lib-pin" data-pin="${n.slug}" aria-pressed="${pinned}" aria-label="${pinned ? "Unpin" : "Pin"} ${esc(n.title)}" title="${pinned ? "Unpin" : "Pin to top"}">${ICON.pin}</button></div>
<h3 class="lib-card__title"><a href="${href(n)}">${esc(n.title)}</a></h3>
${n.summary ? `<p class="lib-card__sum">${esc(n.summary)}</p>` : ""}
${n.tags.length ? `<div class="lib-card__tags">${n.tags.slice(0, 5).map((t) => `<button type="button" class="lib-tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join("")}</div>` : ""}
${rows ? `<div class="lib-progs">${rows}</div>` : ""}
<p class="lib-card__meta">${n.kind === "book" ? `<span class="lib-book">${n.chapters.length} chapter${n.chapters.length === 1 ? "" : "s"}</span>` : ""}<span>${n.topics.length} topic${n.topics.length === 1 ? "" : "s"}</span>${n.questions ? `<span>${n.questions} question${n.questions === 1 ? "" : "s"}</span>` : ""}<span>${n.minutes} min</span>${fcMeta(fc)}<span>${v[n.slug] ? "Opened " + esc(rel(v[n.slug])) : n.updated ? "Updated " + esc(rel(n.updated)) : ""}</span>${due && !(window.__cardsDue && window.__cardsDue(n.slug)) ? '<span class="lib-due">Review due</span>' : ""}</p>
</article>`;
        }

        function draw() {
            const v = visits();
            const pins = (load("library-pins", { list: [] }).list || []).filter(okSlug);
            const dueN = all.filter((n) => isDue(n, v)).length;
            $("[data-due-count]").textContent = dueN;
            $("[data-due-tile]").classList.toggle("is-on", st.status === "due");

            // Shelf chips, with counts
            chips.innerHTML = [["", "All", all.length]].concat(shelves.map((s) => [s, s, all.filter((n) => n.shelf === s).length]))
                .map(([val, label, c]) => `<button type="button" class="lib-chip" data-shelf="${esc(val)}" aria-pressed="${st.shelf === val}"${val ? ` style="--hue:${hue(val)}"` : ""}>${esc(label)} <span class="chip__count">${c}</span></button>`).join("");
            out.querySelectorAll("[data-status]").forEach((b) => { if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", String(b.dataset.status === st.status)); });
            out.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === st.view)));
            sortSel.value = st.sort;
            grid.dataset.view = st.view;

            let list = all.filter((n) => (!st.shelf || n.shelf === st.shelf) && (
                st.status === "all" || (st.status === "done" ? n.status === "done" : st.status === "due" ? isDue(n, v) : n.status !== "done")));
            const by = {
                updated: (a, b) => b.updated - a.updated,
                opened: (a, b) => (v[b.slug] || 0) - (v[a.slug] || 0) || b.updated - a.updated,
                title: (a, b) => a.title.localeCompare(b.title),
                progress: (a, b) => progress(b) - progress(a) || a.title.localeCompare(b.title),
            }[st.sort];
            list = list.sort((a, b) => (pins.includes(b.slug) - pins.includes(a.slug)) || by(a, b));
            grid.innerHTML = st.view === "graph" ? "" : list.map((n) => card(n, v, pins)).join("");
            grid.hidden = st.view === "graph";
            const gbox = $(".lib-graph");
            gbox.hidden = st.view !== "graph" || !list.length;
            if (st.view === "graph" && list.length) { graph = graph || makeGraph(gbox, href); graph.update(list); } else if (graph) graph.pause();
            count.textContent = all.length ? `${list.length} of ${all.length} notebook${all.length === 1 ? "" : "s"}` : "";
            if (!all.length) {
                empty.innerHTML = `<span class="lib-empty__icon">${ICON.book}</span><p><strong>No notebooks yet.</strong></p><p>Finish a course, send its Notion link, and it shows up here as a notebook with a mind map and revise questions.</p>`;
            } else if (!list.length) {
                empty.innerHTML = `<p><strong>Nothing matches these filters.</strong></p><p><button type="button" class="btn btn-ghost" data-reset>Show everything</button></p>`;
            }
            empty.hidden = !!list.length;
            count.hidden = !all.length;

            // Continue: the three most recently opened
            const recent = all.filter((n) => v[n.slug]).sort((a, b) => v[b.slug] - v[a.slug]).slice(0, 3);
            $("[data-continue]").hidden = !recent.length;
            $(".lib-recent").innerHTML = recent.map((n) => `<a class="lib-recent__item" href="${href(n)}" style="--hue:${hue(n.shelf)}"><span class="lib-mono" aria-hidden="true">${esc(initials(n.title))}</span><span class="lib-recent__text"><span class="lib-recent__title">${esc(n.title)}</span><span class="lib-recent__meta">Opened ${esc(rel(v[n.slug]))}</span></span></a>`).join("");
        }

        const wrap = $(".lib");
        wrap.addEventListener("click", (e) => {
            const t = e.target.closest("button");
            if (!t || !wrap.contains(t)) return;
            if (t.dataset.shelf !== undefined) st.shelf = st.shelf === t.dataset.shelf ? "" : t.dataset.shelf;
            else if (t.dataset.status && t.closest(".lib-seg")) st.status = t.dataset.status;
            else if (t.hasAttribute("data-due-tile")) st.status = st.status === "due" ? "all" : "due";
            else if (t.dataset.view) st.view = t.dataset.view;
            else if (t.hasAttribute("data-reset")) { st.shelf = ""; st.status = "all"; }
            else if (t.dataset.pin) {
                const pins = (load("library-pins", { list: [] }).list || []).filter(okSlug);
                const i = pins.indexOf(t.dataset.pin);
                if (i >= 0) pins.splice(i, 1); else pins.unshift(t.dataset.pin);
                save("library-pins", { list: pins.slice(0, 100) });
                draw();
                const again = out.querySelector(`[data-pin="${t.dataset.pin}"]`);
                if (again) again.focus();
                return;
            } else if (t.dataset.tag) { q.value = t.dataset.tag; search(); q.focus(); return; }
            else return;
            savePrefs();
            draw();
        });
        sortSel.addEventListener("change", () => { st.sort = sortSel.value; savePrefs(); draw(); });

        // Search across notebooks and their topics
        const docs = [];
        all.forEach((n) => {
            docs.push({ n, id: "", title: n.title, text: [n.summary, n.shelf, n.tags.join(" ")].join(" "), hay: [n.title, n.summary, n.shelf, n.tags.join(" ")].join(" ").toLowerCase() });
            const chTitle = (s) => (n.chapters.find((c) => c.slug === s) || {}).title || "";
            n.chapters.forEach((c, i) => docs.push({ n, id: "", ch: c.slug, title: c.title, where: n.title + " · Chapter " + (i + 1), text: n.topics.filter((t) => t.ch === c.slug).map((t) => t.title).join(", "), hay: [c.title, n.title].join(" ").toLowerCase() }));
            n.topics.forEach((t) => docs.push({ n, id: t.id, ch: t.ch, title: t.title, where: t.ch ? n.title + " › " + chTitle(t.ch) : n.title, text: t.text, hay: [t.title, t.text, n.title, t.ch ? chTitle(t.ch) : ""].join(" ").toLowerCase() }));
        });
        let active = -1;
        const hits = () => [...results.querySelectorAll(".lib-hit")];
        function setActive(i) {
            const hs = hits();
            active = hs.length ? (i + hs.length) % hs.length : -1;
            hs.forEach((h, k) => h.setAttribute("aria-selected", String(k === active)));
            if (active >= 0) { hs[active].scrollIntoView({ block: "nearest" }); q.setAttribute("aria-activedescendant", hs[active].id); }
            else q.removeAttribute("aria-activedescendant");
        }
        function search() {
            const terms = q.value.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
            if (!terms.length) { results.hidden = true; q.setAttribute("aria-expanded", "false"); active = -1; return; }
            const found = docs.filter((d) => terms.every((t) => d.hay.includes(t))).map((d) => {
                const tl = d.title.toLowerCase();
                return { d, score: terms.reduce((s, t) => s + (tl.includes(t) ? 3 : 0) + (d.n.title.toLowerCase().includes(t) ? 1 : 0), 0) + (d.id ? 0 : 0.5) };
            }).sort((a, b) => b.score - a.score).slice(0, 12);
            results.innerHTML = found.length ? found.map(({ d }, k) => `<a class="lib-hit" id="lib-hit-${k}" role="option" aria-selected="false" href="${href(d.n, d.id, d.ch)}" style="--hue:${hue(d.n.shelf)}">
<span class="lib-hit__title">${mark(d.title, terms)}</span>
<span class="lib-hit__where">${d.where ? esc(d.where) + " · " : d.n.kind === "book" ? "Book · " : "Notebook · "}${esc(d.n.shelf)}</span>
${d.text.trim() ? `<span class="lib-hit__snip">${mark(snippet(d.text.trim(), terms), terms)}</span>` : ""}</a>`).join("")
                : `<p class="lib-nohit">No matches for "${esc(q.value.trim())}".</p>`;
            results.hidden = false;
            q.setAttribute("aria-expanded", "true");
            setActive(found.length ? 0 : -1);
        }
        q.addEventListener("input", search);
        q.addEventListener("focus", () => { if (q.value.trim()) search(); });
        q.addEventListener("keydown", (e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive(active + 1); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
            else if (e.key === "Enter") { const h = hits()[active]; if (h) { e.preventDefault(); h.click(); } }
            else if (e.key === "Escape") { if (q.value) { q.value = ""; search(); } else q.blur(); }
        });
        wrap.addEventListener("focusout", () => setTimeout(() => { if (!out.querySelector(".lib-search").contains(document.activeElement)) { results.hidden = true; q.setAttribute("aria-expanded", "false"); } }, 120));
        // "/" jumps to search (not while typing somewhere else); Ctrl+K is the palette
        const onKey = (e) => {
            if (!q.isConnected) return document.removeEventListener("keydown", onKey);
            const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName) || (document.activeElement && document.activeElement.isContentEditable);
            if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); q.focus(); q.select(); }
        };
        document.addEventListener("keydown", onKey);
        // Coming back to the tab: "Opened ..." times may have changed
        const onVis = () => { if (!grid.isConnected) return document.removeEventListener("visibilitychange", onVis); if (document.visibilityState === "visible") draw(); };
        document.addEventListener("visibilitychange", onVis);
        // Save every notebook, book and chapter (encrypted) for offline reading
        const offBtn = $("[data-offline-all]");
        const savedAt = window.__offlineSaved && window.__offlineSaved("library");
        if (savedAt) offBtn.title = "Last saved " + rel(savedAt.at);
        offBtn.addEventListener("click", () => {
            const urls = ["/locked/", "/locked/cheatsheet/"];
            all.forEach((n) => { urls.push(href(n)); n.chapters.forEach((c) => urls.push(href(n, "", c.slug))); });
            if (window.__offlineSave) window.__offlineSave(urls, offBtn, "library");
        });
        const nsBtn = $("[data-notes-search]");
        if (nsBtn) nsBtn.addEventListener("click", () => { if (window.__openNotesSearch) window.__openNotesSearch(); });
        const scBtn = $("[data-scratch]");
        if (scBtn) scBtn.addEventListener("click", () => { if (window.__openScratchList) window.__openScratchList(); });
        if (/^#scratch=/.test(location.hash) && window.__scratchOpen) window.__scratchOpen(location.hash.slice(9));
        // The calendar opens inside the library (#cal, #cal=<view>/<date>): from its button, the site header and the phone's tab bar
        if (/^#cal(=|$)/.test(location.hash) && window.__calOpen) window.__calOpen(location.hash.slice(1));
        const onCal = () => { if (!scBtn || !scBtn.isConnected) return window.removeEventListener("hashchange", onCal); if (/^#cal(=|$)/.test(location.hash) && !document.querySelector(".cal") && window.__calOpen) window.__calOpen(location.hash.slice(1)); };
        window.addEventListener("hashchange", onCal);
        const onScr = () => { if (!scBtn || !scBtn.isConnected) return window.removeEventListener("hashchange", onScr); if (/^#scratch=/.test(location.hash) && window.__scratchOpen) window.__scratchOpen(location.hash.slice(9)); };
        window.addEventListener("hashchange", onScr);
        (async () => {
            const d = LS.backupDue ? LS.backupDue() : 0;
            if (!d) return;
            const s = await LS.status().catch(() => null);
            const tools = $(".lib-tools");
            if (!s || !(s.rows || s.local) || !tools || !tools.isConnected) return;
            const b = document.createElement("div");
            b.className = "lib-backup";
            b.setAttribute("role", "status");
            b.innerHTML = `<span>It has been ${d} day${d === 1 ? "" : "s"} since your last backup. Your notes, ink and cards live only on this device.</span><span class="lib-backup__acts"><button type="button" class="lib-tool" data-bk="dl">Download a copy</button><button type="button" class="lib-tool" data-bk="later">Remind me in 3 days</button></span>`;
            tools.after(b);
            b.addEventListener("click", async (e) => {
                const x = e.target.closest("[data-bk]");
                if (!x) return;
                if (x.dataset.bk === "later") { LS.backupSnooze(3); b.remove(); return; }
                try { await LS.exportFile(); b.remove(); if (window.__toast) window.__toast("Copy downloaded. Keep the file somewhere safe."); } catch (err) { if (window.__toast) window.__toast((err && err.message) || "Could not make a copy."); }
            });
        })();
        const dataBtn = $("[data-data-dialog]");
        if (dataBtn) dataBtn.addEventListener("click", () => { if (window.__openData) window.__openData(); });
        // Install as an app (Chrome, Edge and Android offer a prompt; iPhone and iPad use Share > Add to Home Screen)
        const inst = $("[data-install-app]");
        if (inst) {
            const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
            const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
            const sync = () => { if (!inst.isConnected) { window.removeEventListener("app-installable", sync); window.removeEventListener("app-installed", sync); return; } inst.hidden = standalone() || !(window.__installEvt || ios); };
            sync();
            window.addEventListener("app-installable", sync);
            window.addEventListener("app-installed", sync);
            inst.addEventListener("click", async () => {
                const ev = window.__installEvt;
                if (ev) { window.__installEvt = null; try { ev.prompt(); await ev.userChoice; } catch (e) { /* dismissed */ } sync(); }
                else if (window.__toast) window.__toast("To install: tap Share, then Add to Home Screen.");
            });
        }
        // Chapter ticks and opened times changed elsewhere (another tab, sync, or this page catching up after it was
        // opened ahead of time or kept in the back/forward cache): the cards' progress bars are drawn again
        let redrawT = 0;
        const onStore = (e) => {
            if (!wrap.isConnected) { window.removeEventListener("storage", onStore); return; }
            if (e.key !== null && !/^(book-done:|book-cards:|cards:|library-cards$|library-visits$|library-pins$)/.test(e.key)) return;
            clearTimeout(redrawT);
            redrawT = setTimeout(() => { if (wrap.isConnected && st.view !== "graph") draw(); }, 80);
        };
        window.addEventListener("storage", onStore);
        draw();
    };
})();

// Books (scripts/protect.cjs with a folder): a book home page and one page
// per chapter, all locked with the same key. Which chapters are done and the
// last one opened are kept in this browser (the local database).
(function () {
    const safe = (fn) => { try { return fn(); } catch (e) { return null; } };
    const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const okSlug = (s) => typeof s === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
    const okUrl = (s) => typeof s === "string" && /^https:\/\/[^\s<>"]+$/.test(s);
    const pad = (n) => String(n).padStart(2, "0");
    const doneOf = (book) => new Set(((safe(() => JSON.parse(LS.getItem("book-done:" + book) || "null")) || {}).list || []).filter(okSlug));
    const saveDone = (book, set) => safe(() => LS.setItem("book-done:" + book, JSON.stringify({ list: [...set] })));
    // Chapters whose flashcards you have finished (a second tick next to "chapter done")
    const cardsOf = (book) => new Set(((safe(() => JSON.parse(LS.getItem("book-cards:" + book) || "null")) || {}).list || []).filter(okSlug));
    const saveCards = (book, set) => safe(() => LS.setItem("book-cards:" + book, JSON.stringify({ list: [...set] })));
    const lastOf = (book) => { const v = safe(() => LS.getItem("book-last:" + book)); return okSlug(v) ? v : ""; };
    window.__bookProgress = (book, chapters) => { const d = doneOf(book); return { done: chapters.filter((c) => d.has(c.slug)).length, last: lastOf(book) }; };
    // Calls fn when this book's ticks change from anywhere else: another tab, sync, or the page catching up after it
    // was opened ahead of time, kept in the back/forward cache or woken (LS fires a storage event for each change).
    // Stops once el leaves the page.
    const onProgress = (book, el, fn) => {
        const keys = ["book-done:" + book, "book-cards:" + book, "book-last:" + book];
        let t = 0;
        const h = (e) => {
            if (!el.isConnected) { window.removeEventListener("storage", h); return; }
            if (e.key !== null && !keys.includes(e.key)) return;
            clearTimeout(t);
            t = setTimeout(() => { if (el.isConnected) fn(); }, 60);
        };
        window.addEventListener("storage", h);
    };
    window.__onBookProgress = onProgress;

    const chaptersOf = (list) => (Array.isArray(list) ? list : []).filter((c) => c && okSlug(c.slug)).map((c, i) => ({
        slug: c.slug, n: i + 1, title: String(c.title || c.slug), sub: String(c.sub || ""), group: String(c.group || "").slice(0, 40), minutes: +c.minutes || 1,
        sections: Array.isArray(c.sections) ? c.sections.filter((s) => s && typeof s.id === "string").map((s) => ({ id: s.id, title: String(s.title || "") })) : [],
    }));
    const STATUS = () => window.__libraryStatus || { planned: "Planned", "in-progress": "In progress", done: "Done", paused: "Paused" };
    function kicker(b) {
        const S = STATUS();
        const hue = window.__libraryHue ? window.__libraryHue(b.shelf) : 250;
        return `<span class="nb-bar__shelf" style="--hue:${hue}">${esc(b.shelf || "Unsorted")}</span>${S[b.status] ? `<span class="lib-status" data-status="${b.status}">${S[b.status]}</span>` : ""}${okUrl(b.source) ? `<a class="bk-src" href="${esc(b.source)}" target="_blank" rel="noopener noreferrer">${/^https:\/\/([a-z0-9-]+\.)*notion\.(so|site)\//i.test(b.source) ? "Open in Notion" : "Source"} ↗</a>` : ""}`;
    }
    const moveChildren = (from, to) => { while (from.firstChild) to.appendChild(from.firstChild); };
    const visit = (book) => { if (window.__libraryVisit) window.__libraryVisit(book); };

    // ── Book home ──
    function home(out, data, root) {
        const book = String(data.slug || "");
        if (!okSlug(book)) return null;
        const chs = chaptersOf(data.chapters);
        // let: redrawn in place when the ticks change (repaint below)
        let done = doneOf(book), last = lastOf(book);
        const url = (c, id) => "/locked/" + book + "/" + c.slug + "/" + (id ? "#" + encodeURIComponent(id) : "");
        let nDone = chs.filter((c) => done.has(c.slug)).length;
        // Chapters whose "Flashcards finished" box is ticked (only ones still in the book)
        let cardsDone = cardsOf(book);
        let nCards = chs.filter((c) => cardsDone.has(c.slug)).length;
        let pct = chs.length ? Math.round(100 * nDone / chs.length) : 0;
        const nextOf = () => chs.find((c) => c.slug === last && !done.has(c.slug)) || chs.find((c) => !done.has(c.slug)) || chs[0];
        let next = nextOf();
        const mins = chs.reduce((a, c) => a + c.minutes, 0);
        const title = String(data.title || book);
        // The visible title becomes the book's; Lock puts the public one back
        const pt = root.querySelector(".page-title");
        if (pt) { if (pt.dataset.publicTitle === undefined) pt.dataset.publicTitle = pt.textContent; pt.textContent = title; }
        const overview = document.createElement("div");
        overview.className = "prose bk-overview";
        moveChildren(out, overview);
        overview.querySelector("h1") && overview.querySelector("h1").remove(); // the page title already says it
        // Book map: one branch per chapter, its sections under it
        const total = chs.reduce((a, c) => a + 1 + c.sections.length, 1);
        const clean = (s) => s.replace(/[[\]]/g, (m) => (m === "[" ? "(" : ")"));
        const grouped = chs.some((c) => c.group);
        const gname = (c) => c.group || "Other";
        let gprev = null;
        const mapText = "# " + clean(title) + "\n" + chs.map((c) => (grouped && gname(c) !== gprev ? "## " + clean((gprev = gname(c))) + "\n" : "") + (grouped ? "###" : "##") + ` [${pad(c.n)} · ${clean(c.title)}](${url(c)})${done.has(c.slug) ? " ✓" : ""}${total > 36 ? " <!-- fold -->" : ""}\n` + c.sections.map((s) => `- [${clean(s.title)}](${url(c, s.id)})`).join("\n")).join("\n");
        const circ = 2 * Math.PI * 44;
        // Minutes left in a chapter you started (from where you stopped scrolling)
        const left = (c) => (window.__minutesLeft && !done.has(c.slug) ? window.__minutesLeft("/locked/" + book + "/" + c.slug + "/", c.minutes) : 0);
        const state = (c) => done.has(c.slug) ? ["done", "✓ Done"] : c.slug === last ? ["reading", "● Reading"] : left(c) ? ["started", left(c) + " min left"] : ["", "Not started"];
        const minsOf = (c) => (left(c) ? left(c) + " min left" : c.minutes + " min");
        const tocHtml = (list) => `<ol class="bk-toc">${list.map((c) => { const [s, l] = state(c); return `<li${c.slug === last ? " data-current" : ""}><a href="${url(c)}"><span class="bk-toc__n">${pad(c.n)}</span><span class="bk-toc__t"><b>${esc(c.title)}${cardsDone.has(c.slug) ? '<i class="bk-toc__c" title="Flashcards finished" aria-label="flashcards finished">&#9635;</i>' : ""}</b>${c.sub ? `<small>${esc(c.sub)}</small>` : ""}</span><span class="bk-toc__m">${minsOf(c)}</span><span class="bk-pill" data-s="${s}">${l}</span></a></li>`; }).join("")}</ol>`;
        // Sections: one card per group (for example IAM) that opens to its chapters
        const openKey = "book-open:" + book;
        const openSet = new Set((() => { try { const v = JSON.parse(LS.getItem(openKey) || "[]"); return Array.isArray(v) ? v.map(String) : []; } catch (e) { return []; } })());
        const gsum = (list) => {
            const dn = list.filter((c) => done.has(c.slug)).length;
            const cn = list.filter((c) => cardsDone.has(c.slug)).length;
            const gm = list.reduce((a, c) => a + c.minutes, 0);
            const hot = list.some((c) => c.slug === last);
            return `<small>${list.length} chapter${list.length === 1 ? "" : "s"} · ${gm >= 60 ? Math.round(gm / 6) / 10 + " h" : gm + " min"} · ${dn} of ${list.length} done${cn ? ` · ${cn} of ${list.length} flashcards finished` : ""}${hot ? " · reading" : ""}</small><span class="bk-mini"><span style="width:${Math.round(100 * dn / list.length)}%"></span></span>`;
        };
        const groupsHtml = () => {
            const names = [...new Set(chs.map(gname))];
            return names.map((g, gi) => {
                const list = chs.filter((c) => gname(c) === g);
                const open = openSet.has(g);
                const words = String(g).match(/[A-Za-z0-9]+/g) || ["?"];
                const ini = (words.length === 1 ? words[0].slice(0, 3) : words.slice(0, 2).map((w) => w[0]).join("")).toUpperCase();
                return `<section class="bk-group${open ? " is-open" : ""}" data-group="${esc(g)}"><button type="button" class="bk-group__h" aria-expanded="${open}" aria-controls="bk-g${gi}"><span class="bk-group__ic">${esc(ini)}</span><span class="bk-group__t"><b>${esc(g)}</b>${gsum(list)}</span><span class="bk-group__chev" aria-hidden="true">▾</span></button><div class="bk-group__b" id="bk-g${gi}"${open ? "" : " hidden"}><div class="bk-group__tools"><button type="button" class="lib-tool" data-cards-group>Flashcards for ${esc(g)}</button></div>${tocHtml(list)}</div></section>`;
            }).join("");
        };
        const ringHtml = () => `<div class="bk-ring" title="${nDone} of ${chs.length} chapters done"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="bk-ring__bg" cx="50" cy="50" r="44"/><circle class="bk-ring__fg" cx="50" cy="50" r="44" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - pct / 100)}"/></svg><span><strong>${pct}%</strong><small>${nDone} of ${chs.length}</small></span></div>`;
        const contHtml = () => (next ? `<a class="bk-continue" href="${url(next)}"><span class="bk-num">${next.n}</span><span><small>${nDone === chs.length ? "Read again" : nDone || last ? "Continue reading" : "Start reading"}</small><b>${esc(next.title)}</b></span><span class="bk-go">${minsOf(next)} →</span></a>` : "");
        const cardsTile = () => `<div class="bk-stats__cards" title="${nCards} of ${chs.length} chapters have their flashcards finished"><b>${nCards}<small> of ${chs.length}</small></b><span>Flashcards finished</span><span class="bk-mini"><span style="width:${chs.length ? Math.round(100 * nCards / chs.length) : 0}%"></span></span></div>`;
        const wrap = document.createElement("div");
        wrap.className = "bk-home";
        wrap.innerHTML = `<nav class="bk-crumbs" aria-label="Breadcrumb"><a href="/locked/">Library</a><span aria-hidden="true">/</span><span>${esc(title)}</span></nav>
<section class="bk-hero"><div><p class="bk-kicker">${kicker(data)}</p>${data.summary ? `<p class="bk-lede">${esc(data.summary)}</p>` : ""}</div>
${ringHtml()}</section>
${contHtml()}
<div class="bk-actions"><a class="lib-tool" href="/locked/cheatsheet/#exam=${book}">Exam mode</a><a class="lib-tool" href="/locked/cheatsheet/#from=${book}">Commands</a><button type="button" class="lib-tool" data-cards-book>Flashcards</button><button type="button" class="lib-tool" data-offline-book>Save for offline</button></div>
<div class="bk-stats"><div><b>${chs.length}</b><span>Chapters</span></div><div><b>${chs.reduce((a, c) => a + c.sections.length, 0)}</b><span>Topics</span></div><div><b>${mins >= 60 ? Math.round(mins / 6) / 10 + " h" : mins + " min"}</b><span>Reading time</span></div><div class="bk-stats__done"><b>${nDone}</b><span>Done</span></div>${cardsTile()}</div>
<div class="bk-slot"></div>
<p class="bk-h">Book map</p><div class="prose bk-map"><pre><code class="language-markmap"></code></pre></div>
<p class="bk-maplegend" aria-hidden="true"><span data-k="done">Done</span><span data-k="reading">Reading</span><span data-k="hl">Has highlights</span></p>
<p class="bk-h">${grouped ? "Sections" : "Chapters"}</p>
${grouped ? "<div class=\"bk-groups\">" + groupsHtml() + "</div>" : tocHtml(chs)}
<div class="bk-hls" hidden></div>
<p class="bk-reset"><button type="button" class="cs-linkbtn" data-reset-book>Reset reading progress</button></p>`;
        wrap.querySelector("code.language-markmap").textContent = mapText;
        // Practice books (NeetCode): the whole intro (the summary line, "How to use ...",
        // "Topics" and the tracker) and the Topics count are left out, and the book map
        // goes to the bottom. The Sections list and the map still lead to every problem
        const practice = /^neetcode/.test(book);
        if (practice) {
            overview.replaceChildren();
            const lede = wrap.querySelector(".bk-lede");
            if (lede) lede.remove();
            const tp = [...wrap.querySelectorAll(".bk-stats > div")].find((d) => /^Topics$/.test((d.querySelector("span") || {}).textContent || ""));
            if (tp) tp.remove();
            const reset = wrap.querySelector(".bk-reset"), mh = wrap.querySelector(".bk-map") && wrap.querySelector(".bk-map").previousElementSibling;
            if (reset && mh) [mh, wrap.querySelector(".bk-map"), wrap.querySelector(".bk-maplegend")].forEach((el) => el && reset.before(el));
        }
        if (overview.textContent.trim() || overview.querySelector("img, pre, table")) wrap.querySelector(".bk-slot").replaceWith(overview);
        else wrap.querySelector(".bk-slot").remove();
        out.classList.remove("prose");
        out.appendChild(wrap);
        root.classList.add("is-book");
        wrap.querySelectorAll(".bk-group__h").forEach((b) => b.addEventListener("click", () => {
            const sec = b.closest(".bk-group"), body = sec.querySelector(".bk-group__b"), on = body.hidden;
            body.hidden = !on; sec.classList.toggle("is-open", on); b.setAttribute("aria-expanded", String(on));
            const g = sec.dataset.group;
            if (on) openSet.add(g); else openSet.delete(g);
            safe(() => LS.setItem(openKey, JSON.stringify([...openSet])));
        }));
        // Book map in colour: done chapters green, the one you're reading
        // pulsing, a mark where you have highlights. Re-applied whenever the map
        // redraws (opening and closing branches)
        const mapBox = wrap.querySelector(".bk-map"), hlN = {};
        let mt = 0;
        const paintMap = () => {
            if (!mapBox.isConnected) return mo.disconnect();
            mapBox.querySelectorAll("a[href]").forEach((a) => {
                const c = chs.find((x) => a.getAttribute("href") === url(x));
                if (!c) return;
                const st = done.has(c.slug) ? "done" : c.slug === last || left(c) ? "reading" : "";
                // The label's tick follows the ticks too (they can change after the map was drawn)
                const tx = a.textContent, ticked = / ✓$/.test(tx);
                if (ticked !== done.has(c.slug) && a.childElementCount === 0) a.textContent = ticked ? tx.replace(/ ✓$/, "") : tx + " ✓";
                const g = a.closest("g");
                if (g && g.dataset.bk !== st) g.dataset.bk = st;
                if (a.dataset.bk !== st) a.dataset.bk = st;
                if (hlN[c.slug] && a.dataset.hl !== String(hlN[c.slug])) { a.dataset.hl = hlN[c.slug]; a.title = hlN[c.slug] + " highlight" + (hlN[c.slug] === 1 ? "" : "s"); }
            });
        };
        const mo = new MutationObserver(() => { clearTimeout(mt); mt = setTimeout(paintMap, 50); });
        mo.observe(mapBox, { childList: true, subtree: true, characterData: true });
        // Ticks changed elsewhere (a chapter page, another tab, sync, or this page catching up after it was opened
        // ahead of time or kept in the back/forward cache): redraw every count, bar and pill in place
        const repaint = () => {
            done = doneOf(book); cardsDone = cardsOf(book); last = lastOf(book);
            nDone = chs.filter((c) => done.has(c.slug)).length;
            nCards = chs.filter((c) => cardsDone.has(c.slug)).length;
            pct = chs.length ? Math.round(100 * nDone / chs.length) : 0;
            next = nextOf();
            const swap = (el, html) => { if (!el) return; const t = document.createElement("template"); t.innerHTML = html.trim(); if (t.content.firstElementChild) el.replaceWith(t.content.firstElementChild); else el.remove(); };
            swap(wrap.querySelector(".bk-ring"), ringHtml());
            const ct = wrap.querySelector(".bk-continue");
            if (ct) swap(ct, contHtml());
            else if (next) wrap.querySelector(".bk-hero").insertAdjacentHTML("afterend", contHtml());
            const dt = wrap.querySelector(".bk-stats__done b");
            if (dt) dt.textContent = nDone;
            swap(wrap.querySelector(".bk-stats__cards"), cardsTile());
            if (grouped) {
                wrap.querySelectorAll(".bk-group").forEach((sec) => {
                    const list = chs.filter((c) => gname(c) === sec.dataset.group);
                    const t = sec.querySelector(".bk-group__t");
                    if (t) t.innerHTML = `<b>${esc(sec.dataset.group)}</b>${gsum(list)}`;
                    swap(sec.querySelector(".bk-toc"), tocHtml(list));
                });
            } else swap(wrap.querySelector(".bk-toc"), tocHtml(chs));
            paintMap();
        };
        onProgress(book, wrap, repaint);
        // My highlights, from every chapter (decrypted here, kept in memory)
        if (window.__highlightsOf && window.__highlightList) {
            Promise.all(chs.map((c) => window.__highlightsOf("/locked/" + book + "/" + c.slug + "/").then((list) => ({ c, list })))).then((all) => {
                all.forEach((x) => { if (x.list.length) hlN[x.c.slug] = x.list.length; });
                paintMap();
                const hls = all.filter((x) => x.list.length), box = wrap.querySelector(".bk-hls");
                if (!hls.length || !box.isConnected) return;
                box.innerHTML = '<p class="bk-h">My highlights</p>' + hls.map((x) => `<p class="bk-hls__ch"><a href="${url(x.c)}">${pad(x.c.n)} · ${esc(x.c.title)}</a><span>${x.list.length}</span></p>` + window.__highlightList(x.list, (h) => url(x.c) + "#hl-" + h.id)).join("");
                box.hidden = false;
            });
        }
        // Flashcards from every chapter's revise questions
        const cb = wrap.querySelector("[data-cards-book]");
        const due = window.__cardsDue ? window.__cardsDue(book) : 0;
        if (due) cb.textContent = "Flashcards · " + due + " due";
        // Opens the cards for some chapters. A whole-book run also forgets cards whose question was removed
        const runCards = async (list, name, btn, full, opts) => {
            if (!window.__decryptPage || !window.__flashcards || btn.disabled) return;
            const label = btn.textContent;
            btn.disabled = true;
            btn.textContent = "Loading...";
            const pages = await Promise.all(list.map((c) => window.__decryptPage(url(c)).then((html) => ({ c, html }))));
            const cards = [];
            pages.forEach(({ c, html }) => { if (html) cards.push(...window.__cardsFrom(new DOMParser().parseFromString(html, "text/html").body, pad(c.n) + " · " + c.title, url(c))); });
            if (window.__customCards) cards.push(...(await window.__customCards(book).catch(() => [])));
            btn.disabled = false;
            btn.textContent = label;
            if (!btn.isConnected) return;
            if (cards.length) window.__flashcards(book, name, cards, full && pages.every((p) => p.html), () => { const d = window.__cardsDue(book); cb.textContent = d ? "Flashcards · " + d + " due" : "Flashcards"; }, opts);
            else if (window.__toast) window.__toast(pages.some((p) => p.html) ? "No revise questions here yet. Add <details> blocks to a chapter." : "Couldn't load the chapters. Are you offline?");
        };
        cb.addEventListener("click", () => runCards(chs, title, cb, true, { scope: null }));
        wrap.querySelectorAll("[data-cards-group]").forEach((gb) => gb.addEventListener("click", () => {
            const g = gb.closest(".bk-group").dataset.group;
            runCards(chs.filter((c) => gname(c) === g), title + " · " + g, gb, false, { scope: { g } });
        }));
        // Coming back from the notes: reopen the deck where it was left
        window.__fcLaunch = (r) => {
            if (!r || r.slug !== book) return;
            const g = r.scope && r.scope.g;
            if (g) runCards(chs.filter((c) => gname(c) === g), title + " · " + g, cb, false, { scope: r.scope, resume: r });
            else runCards(chs, title, cb, true, { scope: null, resume: r });
        };
        if (window.__fcAuto) window.__fcAuto();
        // Reset: done chapters, the last one opened and reading positions
        wrap.querySelector("[data-reset-book]").addEventListener("click", () => {
            if (!window.confirm(`Reset reading progress for "${title}"? Done chapters, the "Flashcards finished" ticks, the last chapter and where you stopped in each are cleared. Highlights and your flashcard schedule stay.`)) return;
            safe(() => { LS.removeItem("book-done:" + book); LS.removeItem("book-cards:" + book); LS.removeItem("book-last:" + book); LS.removeItem("book-open:" + book); });
            if (window.__readPosClear) window.__readPosClear("/locked/" + book + "/");
            location.reload();
        });
        const ob = wrap.querySelector("[data-offline-book]");
        const sv = window.__offlineSaved && window.__offlineSaved("book:" + book);
        if (sv) ob.title = "Last saved " + new Date(sv.at).toLocaleString();
        // "Save for offline (12 of 251)": what is on this device now
        const offLabel = () => { if (window.__offlineCount) window.__offlineCount("/locked/" + book + "/").then((n) => { if (ob.isConnected && !ob.disabled) ob.textContent = n ? (n >= chs.length + 1 ? "Saved offline (" + n + ")" : "Save for offline (" + n + " of " + (chs.length + 1) + ")") : "Save for offline"; }); };
        offLabel();
        ob.addEventListener("click", () => {
            if (window.__offlineSave) window.__offlineSave(["/locked/" + book + "/"].concat(chs.map((c) => url(c)), ["/locked/", "/locked/cheatsheet/"]), ob, "book:" + book).then(() => setTimeout(offLabel, 4200));
        });
        visit(book);
        return null;
    }

    // ── Chapter page ──
    function chapter(out, data, root) {
        const b = data.book || {};
        const book = String(b.slug || "");
        const chs = chaptersOf(data.chapters);
        const i = chs.findIndex((c) => c.slug === data.current);
        if (!okSlug(book) || i < 0) return null;
        const c = chs[i], prev = chs[i - 1], next = chs[i + 1];
        const url = (x) => "/locked/" + book + "/" + x.slug + "/";
        const done = doneOf(book), cardsDone = cardsOf(book);
        document.documentElement.classList.add("bk-chap");
        safe(() => LS.setItem("book-last:" + book, c.slug));
        visit(book);
        const title = String(b.title || book);
        const initials = (String(title).match(/[A-Za-z0-9]+/g) || ["?"]).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
        const hue = window.__libraryHue ? window.__libraryHue(b.shelf) : 250;

        const main = document.createElement("div");
        main.className = "prose bk-main";
        moveChildren(out, main);
        let h1 = main.querySelector("h1");
        if (!h1) { h1 = document.createElement("h1"); h1.textContent = c.title; main.prepend(h1); }
        const kick = document.createElement("p");
        kick.className = "bk-ckicker";
        kick.innerHTML = `<span class="nb-bar__shelf" style="--hue:${hue}">Chapter ${c.n} of ${chs.length}</span><span>${c.minutes} min read</span>`;
        h1.before(kick);
        if (window.__nc) window.__nc.chapter(main, book, c);
        const foot = document.createElement("div");
        foot.className = "bk-foot";
        foot.innerHTML = `<label class="bk-done"><input type="checkbox"${done.has(c.slug) ? " checked" : ""}><span><b>Mark chapter done</b><small>Counts towards the book's progress and its library card.</small></span></label>
<label class="bk-done bk-done--cards"><input type="checkbox" data-cards${cardsDone.has(c.slug) ? " checked" : ""}><span><b>Flashcards finished</b><small>Tick it when you have gone through this chapter's cards. Untick to clear it.</small></span></label>
<nav class="bk-pager" aria-label="Chapters">${prev ? `<a class="bk-prev" href="${url(prev)}" rel="prev"><small>← Previous <kbd>[</kbd></small><b>${prev.n}. ${esc(prev.title)}</b></a>` : "<span></span>"}${next ? `<a class="bk-next" href="${url(next)}" rel="next"><small>Next <kbd>]</kbd> →</small><b>${next.n}. ${esc(next.title)}</b></a>` : `<a class="bk-next" href="/locked/${book}/"><small>Last chapter</small><b>Back to the book</b></a>`}</nav>`;
        main.appendChild(foot);

        const leftOf = (x) => (window.__minutesLeft ? window.__minutesLeft(url(x), x.minutes) : 0);
        const list = () => { const d = doneOf(book), cd = cardsOf(book); return `<ul class="bk-chlist">${chs.map((x, xi) => `${chs.some((y) => y.group) && (xi === 0 || (chs[xi - 1].group || "Other") !== (x.group || "Other")) ? `<li class="bk-chlist__g">${esc(x.group || "Other")}</li>` : ""}<li><a href="${url(x)}"${x.slug === c.slug ? ' aria-current="page"' : ""}><span class="bk-chlist__n">${pad(x.n)}</span><span>${esc(x.title)}</span>${cd.has(x.slug) ? '<i class="bk-chlist__c" title="Flashcards finished" aria-label="flashcards finished">&#9635;</i>' : ""}${d.has(x.slug) ? '<span class="bk-chlist__tick" aria-label="done">✓</span>' : leftOf(x) && x.slug !== c.slug ? `<span class="bk-chlist__left" title="${leftOf(x)} min left">${leftOf(x)}m</span>` : '<span class="bk-chlist__tick"></span>'}</a></li>`).join("")}</ul>`; };
        const head = () => { const n = chs.filter((x) => doneOf(book).has(x.slug)).length; return `<a class="bk-book" href="/locked/${book}/"><span class="lib-mono" style="--hue:${hue}">${esc(initials)}</span><span class="bk-book__t"><b>${esc(title)}</b><small>${n} of ${chs.length} chapters done</small><span class="bk-mini"><span style="width:${chs.length ? Math.round(100 * n / chs.length) : 0}%"></span></span></span></a>`; };

        out.classList.remove("prose");
        root.classList.add("is-chapter");
        out.innerHTML = `<div class="bk-progress" aria-hidden="true"><span></span></div>
<nav class="bk-crumbs" aria-label="Breadcrumb"><a href="/locked/">Library</a><span aria-hidden="true">/</span><a href="/locked/${book}/">${esc(title)}</a><span aria-hidden="true">/</span><span>Chapter ${c.n}</span></nav>
<div class="bk-mbar"><button type="button" class="bk-mbar__btn" aria-haspopup="dialog" aria-expanded="false"><b>${esc(title)}</b><span>› ${c.n}. ${esc(c.title)}</span><span aria-hidden="true">▾</span></button><span class="bk-mbar__n">${c.n}/${chs.length}</span></div>
<div class="bk-layout">
<aside class="bk-side" aria-label="Chapters"><div class="bk-side__head">${head()}</div><p class="bk-h">Chapters</p><div class="bk-side__list">${list()}</div><div class="bk-side__hl"><p class="bk-h">My highlights <span class="hl-count"></span></p><div class="hl-slot"></div></div></aside>
<div class="bk-slot"></div>
<aside class="bk-otp" aria-label="On this page"><div class="bk-otp__toc"><p class="bk-h">On this page</p><div class="bk-otp__list"></div></div><p class="bk-h">My highlights <span class="hl-count"></span></p><div class="hl-slot"></div></aside>
</div>
<nav class="bk-mpager" aria-label="Chapters">${prev ? `<a href="${url(prev)}">← Prev</a>` : '<span class="is-off">← Prev</span>'}<span>${c.n} of ${chs.length}</span>${next ? `<a href="${url(next)}">Next →</a>` : `<a href="/locked/${book}/">Book</a>`}</nav>
<div class="bk-scrim" hidden></div>
<div class="bk-sheet" role="dialog" aria-label="Chapters" hidden><div class="bk-sheet__grab"></div><div class="bk-side__head">${head()}</div><div class="bk-side__list">${list()}</div><p class="bk-h">My highlights <span class="hl-count"></span></p><div class="hl-slot"></div></div>`;
        out.querySelector(".bk-slot").replaceWith(main);

        const sheet = out.querySelector(".bk-sheet"), scrim = out.querySelector(".bk-scrim"), mbtn = out.querySelector(".bk-mbar__btn");
        // Scroll the chapter list (side bar and phone sheet) so the chapter you are on is in view, in the middle. Only the list moves, never the page.
        const showCur = () => out.querySelectorAll(".bk-side, .bk-sheet").forEach((box) => {
            const cur = box.querySelector('[aria-current="page"]');
            if (!cur || !box.clientHeight) return;
            const b = box.getBoundingClientRect(), r = cur.getBoundingClientRect();
            box.scrollTop += r.top - b.top - (box.clientHeight - r.height) / 2;
        });
        [0, 200, 800].forEach((ms) => setTimeout(showCur, ms)); // again once fonts and the page settle
        window.addEventListener("resize", showCur);
        const openSheet = (on) => {
            sheet.hidden = !on; scrim.hidden = !on;
            if (on) requestAnimationFrame(showCur);
            mbtn.setAttribute("aria-expanded", String(on));
            document.documentElement.classList.toggle("mindmap-open", on);
            if (on) { const cur = sheet.querySelector('[aria-current="page"]'); if (cur) cur.focus(); } else mbtn.focus({ preventScroll: true });
        };
        mbtn.addEventListener("click", () => openSheet(true));
        scrim.addEventListener("click", () => openSheet(false));
        foot.querySelector("input[data-cards]").addEventListener("change", (e) => {
            const d = cardsOf(book);
            if (e.target.checked) d.add(c.slug); else d.delete(c.slug);
            saveCards(book, d);
            sideDraw();
        });
        const sideDraw = () => {
            out.querySelectorAll(".bk-side__head").forEach((x) => { x.innerHTML = head(); });
            out.querySelectorAll(".bk-side__list").forEach((x) => { const top = x.scrollTop; x.innerHTML = list(); x.scrollTop = top; });
        };
        foot.querySelector("input:not([data-cards])").addEventListener("change", (e) => {
            const d = doneOf(book);
            if (e.target.checked) d.add(c.slug); else d.delete(c.slug);
            saveDone(book, d);
            sideDraw();
        });
        // Ticks changed elsewhere, or this page was opened ahead of time (the next chapter is) before the last
        // chapter was ticked: the boxes, the chapter list and "N of M chapters done" follow
        onProgress(book, foot, () => {
            foot.querySelector("input:not([data-cards])").checked = doneOf(book).has(c.slug);
            foot.querySelector("input[data-cards]").checked = cardsOf(book).has(c.slug);
            sideDraw();
        });

        // Reading progress, "On this page" following along, [ and ] for chapters
        const bar = out.querySelector(".bk-progress span");
        const otp = out.querySelector(".bk-otp__list");
        let heads = [];
        const spy = () => {
            if (!main.isConnected) { window.removeEventListener("scroll", spy); document.removeEventListener("keydown", onKey); return; }
            const r = main.getBoundingClientRect();
            const p = Math.max(0, Math.min(1, (window.innerHeight * 0.35 - r.top) / Math.max(1, r.height - window.innerHeight * 0.5)));
            bar.style.width = Math.round(p * 100) + "%";
            let cur = heads[0];
            heads.forEach((h) => { if (h.getBoundingClientRect().top < 140) cur = h; });
            otp.querySelectorAll("a").forEach((a) => a.classList.toggle("is-on", !!cur && a.dataset.to === cur.id));
        };
        const onKey = (e) => {
            if (!main.isConnected) return document.removeEventListener("keydown", onKey);
            const t = document.activeElement;
            if (e.ctrlKey || e.metaKey || e.altKey || (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable))) return;
            if (e.key === "]" && next) location.href = url(next);
            else if (e.key === "[" && prev) location.href = url(prev);
            else if (e.key === "Escape" && !sheet.hidden) openSheet(false);
        };
        window.addEventListener("scroll", spy, { passive: true });
        document.addEventListener("keydown", onKey);
        // Phones: swipe left for the next chapter, right for the previous one.
        // Not from code, tables, maps or anything that scrolls sideways
        let sw = null;
        const sideScroll = (el) => {
            for (let n = el; n && n !== main; n = n.parentElement) {
                if (n.scrollWidth > n.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true;
            }
            return false;
        };
        main.addEventListener("touchstart", (e) => {
            const t = e.touches[0];
            const edge = t.clientX < 24 || t.clientX > window.innerWidth - 72; // the phone's own back/forward gesture, and the swipe that brings the rough paper in
            const pen = t.touchType === "stylus" || document.documentElement.classList.contains("ink-on"); // the S Pen writes, it does not turn pages
            sw = e.touches.length === 1 && !edge && !pen && !e.target.closest("pre, table, .mindmap, input, textarea, select, .hl-pop, .ai-card, mark.hl") && !sideScroll(e.target) ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
        }, { passive: true });
        main.addEventListener("touchend", (e) => {
            if (!sw) return;
            const t = e.changedTouches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
            const ok = Date.now() - sw.at < 700 && Math.abs(dx) > 90 && Math.abs(dy) < Math.abs(dx) * 0.45;
            sw = null;
            const sel = window.getSelection();
            if (!ok || (sel && !sel.isCollapsed)) return;
            const to = dx < 0 ? next : prev;
            if (!to) return;
            const hint = document.createElement("div");
            hint.className = "bk-swipe" + (dx < 0 ? " is-next" : "");
            hint.textContent = (dx < 0 ? "Next: " : "Previous: ") + to.n + ". " + to.title;
            document.body.appendChild(hint);
            setTimeout(() => { location.href = url(to); }, 140);
        }, { passive: true });
        return {
            // After headings have their ids
            after() {
                heads = [...main.querySelectorAll("h2[id]")];
                const text = (h) => [...h.childNodes].filter((n) => !(n.classList && n.classList.contains("heading-anchor"))).map((n) => n.textContent).join("").trim();
                otp.innerHTML = heads.map((h) => `<a href="#${encodeURIComponent(h.id)}" data-to="${esc(h.id)}">${esc(text(h))}</a>`).join("");
                out.querySelector(".bk-otp__toc").hidden = heads.length < 2;
                spy();
            },
        };
    }

    // Called by the locked-page code right after decrypting, before headings get ids
    window.__bookSetup = function (out, root) {
        const read = (sel) => { const s = out.querySelector(sel); if (!s) return null; let d = null; try { d = JSON.parse(s.textContent); } catch (e) { d = null; } s.remove(); return d && typeof d === "object" ? d : null; };
        const h = read("script[data-book]");
        if (h) return home(out, h, root);
        const c = read("script[data-chapter]");
        if (c) return chapter(out, c, root);
        return null;
    };
})();

// Study tools for the locked pages: the cheat sheet and exam mode
// (/locked/cheatsheet/), highlights and notes, the Ctrl+K palette, and saving
// pages for offline reading. Everything stays in this browser.
(function () {
    const safe = (fn) => { try { return fn(); } catch (e) { return null; } };
    const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const okSlug = (s) => typeof s === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
    const load = (k, d) => { const v = safe(() => JSON.parse(LS.getItem(k) || "null")); return v == null ? d : v; };
    const save = (k, v) => safe(() => LS.setItem(k, JSON.stringify(v)));
    const pad = (n) => String(n).padStart(2, "0");
    const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
    const coarse = () => !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || "");
    const SEARCH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
    const copyText = (text, btn) => {
        if (!navigator.clipboard || !window.isSecureContext) return;
        navigator.clipboard.writeText(text).then(() => {
            if (!btn) return;
            btn.textContent = "Copied";
            btn.classList.add("is-copied");
            setTimeout(() => { btn.textContent = "Copy"; btn.classList.remove("is-copied"); }, 1200);
        }, () => {});
    };

    // ── Placeholders: <IP>, {IP}, ${IP} or $IP are filled in from the bar ──
    const VARS = [
        { k: "IP", label: "Target", names: ["IP", "RHOST", "RHOSTS", "TARGET", "TARGET_IP", "VICTIM", "BOX"], dollar: true, ph: "10.10.10.10" },
        { k: "LHOST", label: "Your IP", names: ["LHOST", "ATTACKER", "ATTACKER_IP", "KALI", "MYIP"], dollar: true, ph: "10.10.14.2" },
        { k: "LPORT", label: "Port", names: ["LPORT", "PORT"], dollar: true, ph: "4444" },
        { k: "DOMAIN", label: "Domain", names: ["DOMAIN", "DOMAIN_NAME", "FQDN"], dollar: true, ph: "corp.local" },
        { k: "USER", label: "User", names: ["USER", "USERNAME"], dollar: false, ph: "alice" },
    ];
    const VAR_OF = {};
    VARS.forEach((v) => v.names.forEach((n) => { VAR_OF[n] = v; }));
    // <ip> in any case; {IP}, ${IP} and $IP in capitals only, so code such as
    // Python's f"{ip}" or a shell's $ip is left alone. $USER never (a real variable)
    const VAR_RE = /<([A-Za-z_]{2,20})>|\{([A-Z_]{2,20})\}|\$\{([A-Z_]{2,20})\}|\$([A-Z_]{2,20})(?![A-Za-z0-9_])/g;
    const vals = safe(() => JSON.parse(sessionStorage.getItem("cheat-vars") || "{}")) || {};
    const saveVals = () => safe(() => sessionStorage.setItem("cheat-vars", JSON.stringify(vals)));
    // Returns the text to copy and the HTML to show
    function fill(s) {
        let text = "", html = "", last = 0;
        s.replace(VAR_RE, (m, a, b, c, d, at) => {
            const name = String(a || b || c || d).toUpperCase();
            const def = VAR_OF[name];
            if (!def || ((c || d) && !def.dollar)) return m; // not a placeholder: plain text
            const v = vals[def.k];
            text += s.slice(last, at) + (v || m);
            html += esc(s.slice(last, at)) + (v ? `<mark class="cs-var" title="${esc(m)}">${esc(v)}</mark>` : `<span class="cs-ph">${esc(m)}</span>`);
            last = at + m.length;
            return m;
        });
        return { text: text + s.slice(last), html: html + esc(s.slice(last)) };
    }

    // ── Cheat sheet data (from the encrypted page) ──
    function readCheat(json) {
        let d = null;
        try { d = JSON.parse(json); } catch (e) { d = null; }
        const items = (d && Array.isArray(d.items) ? d.items : []).filter((n) => n && okSlug(n.slug)).map((n) => {
            const chapters = Array.isArray(n.chapters) ? n.chapters.filter((c) => c && okSlug(c.slug)).map((c) => ({ slug: c.slug, n: +c.n || 0, title: String(c.title || c.slug) })) : [];
            const pos = (x) => ({ ch: chapters.some((c) => c.slug === x.ch) ? x.ch : "", id: typeof x.id === "string" ? x.id.slice(0, 80) : "", st: String(x.st || "") });
            return {
                slug: n.slug,
                title: String(n.title || n.slug),
                kind: n.kind === "book" ? "book" : "notebook",
                chapters,
                chT: (ch) => { const c = chapters.find((x) => x.slug === ch); return c ? c.title : ""; },
                cmds: (Array.isArray(n.cmds) ? n.cmds : []).filter((c) => c && typeof c.c === "string").map((c) => Object.assign(pos(c), { c: c.c, d: typeof c.d === "string" ? c.d.slice(0, 300) : "", t: /^[a-z0-9][a-z0-9._+-]{0,39}$/.test(c.t) ? c.t : "other" })),
                snippets: (Array.isArray(n.snippets) ? n.snippets : []).filter((s) => s && typeof s.code === "string").map((s) => Object.assign(pos(s), { code: s.code, d: typeof s.d === "string" ? s.d.slice(0, 300) : "", lang: /^[a-z0-9_+-]{1,30}$/.test(s.lang) ? s.lang : "text" })),
                todos: (Array.isArray(n.todos) ? n.todos : []).filter((t) => t && /^[a-f0-9]{6,20}$/.test(t.id) && typeof t.text === "string").map((t) => Object.assign(pos({ ch: t.ch, id: t.sec, st: t.st }), { tid: t.id, text: t.text, done: !!t.done })),
            };
        });
        return { items, built: Date.parse(d && d.built) || 0 };
    }
    const hrefOf = (it, x) => "/locked/" + it.slug + "/" + (x.ch ? x.ch + "/" : "") + (x.id ? "#" + encodeURIComponent(x.id) : "");
    const whereOf = (it, x, withItem) => [withItem ? it.title : "", x.ch ? it.chT(x.ch) : "", x.st].filter(Boolean).join(" › ") || it.title;
    const crumbs = (last) => `<nav class="bk-crumbs" aria-label="Breadcrumb"><a href="/locked/">Library</a><span aria-hidden="true">/</span>${last ? `<a href="#">Cheat sheet</a><span aria-hidden="true">/</span><span>${esc(last)}</span>` : "<span>Cheat sheet</span>"}</nav>`;

    // The searchable command list. scope: one item's slug, or "" for all
    function sheet(box, data, opt) {
        const st = { q: "", scope: opt.scope || "", tool: "", view: "cmds" };
        const varsOpen = VARS.some((v) => vals[v.k]);
        box.innerHTML = `<div class="cs-bar">
<div class="lib-search cs-search" role="search">${SEARCH}<input type="search" placeholder="Search commands, tools, sections" aria-label="Search the commands" autocomplete="off" spellcheck="false"${opt.fixed ? "" : " data-search-input"}><kbd class="kbd-hint" aria-hidden="true">/</kbd></div>
${opt.fixed ? "" : `<label class="lib-sort cs-scope"><span class="sr-only">Notebook</span><select aria-label="Notebook"><option value="">All notebooks</option>${data.items.map((i) => `<option value="${i.slug}">${esc(i.title)}</option>`).join("")}</select></label>`}
<div class="lib-seg" role="group" aria-label="Show"><button type="button" data-v="cmds">Commands</button><button type="button" data-v="snips">Code blocks</button></div>
</div>
<details class="cs-vars"${varsOpen ? " open" : ""}><summary>Placeholders <small>Fill in &lt;IP&gt;, {LHOST}, $LPORT once; every command uses them</small></summary>
<div class="cs-vars__grid">${VARS.map((v) => `<label><span>${v.label} <code>&lt;${v.k}&gt;</code></span><input data-var="${v.k}" value="${esc(vals[v.k] || "")}" placeholder="${v.ph}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200"></label>`).join("")}</div>
<p class="cs-note">Kept in this tab only. <button type="button" class="cs-linkbtn" data-clear-vars>Clear</button></p></details>
<div class="cs-tools" role="group" aria-label="Filter by tool"></div>
<div class="cs-list"></div>
<p class="cs-empty" hidden></p>`;
        const q = box.querySelector('input[type="search"]'), sel = box.querySelector("select");
        const list = box.querySelector(".cs-list"), tools = box.querySelector(".cs-tools"), empty = box.querySelector(".cs-empty");
        if (sel) sel.value = st.scope;
        let shown = [];
        const items = () => data.items.filter((i) => !st.scope || i.slug === st.scope);
        const match = (hay) => { const h = hay.toLowerCase(); return st.q.toLowerCase().split(/\s+/).filter(Boolean).every((t) => h.includes(t)); };
        const from = (it, x) => `<a class="cs-from" href="${esc(hrefOf(it, x))}">${esc(whereOf(it, x, !st.scope))}</a>`;
        function render() {
            box.querySelectorAll(".lib-seg button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === st.view)));
            shown = [];
            if (st.view === "cmds") {
                const hits = [];
                items().forEach((it) => it.cmds.forEach((c) => { if (match(c.c + " " + c.t + " " + (c.d || "") + " " + whereOf(it, c, true))) hits.push({ it, x: c }); }));
                const counts = {};
                hits.forEach((r) => { counts[r.x.t] = (counts[r.x.t] || 0) + 1; });
                const names = Object.keys(counts).sort((a, b) => (a === "other") - (b === "other") || counts[b] - counts[a] || a.localeCompare(b));
                if (st.tool && !counts[st.tool]) st.tool = "";
                tools.hidden = names.length < 2;
                tools.innerHTML = names.map((n) => `<button type="button" class="lib-chip" data-tool="${esc(n)}" aria-pressed="${st.tool === n}">${esc(n)} <span class="chip__count">${counts[n]}</span></button>`).join("");
                list.innerHTML = names.filter((n) => !st.tool || n === st.tool).map((n) => {
                    const rows = hits.filter((r) => r.x.t === n);
                    return `<section class="cs-group"><h2 class="cs-group__h"><code>${esc(n)}</code><span>${rows.length}</span></h2>${rows.map((r) => {
                        shown.push(r);
                        return `<div class="cs-row"><pre class="cs-cmd"><code>${fill(r.x.c).html}</code></pre>${r.x.d ? `<p class="cs-desc">${esc(r.x.d)}</p>` : ""}<div class="cs-row__meta">${from(r.it, r.x)}<button type="button" class="cs-copy" data-i="${shown.length - 1}" aria-label="Copy command">Copy</button></div></div>`;
                    }).join("")}</section>`;
                }).join("");
                empty.textContent = data.items.some((i) => i.cmds.length) ? "No command matches." : "No commands yet. They come from terminal, bash and PowerShell code blocks in your notebooks.";
            } else {
                tools.hidden = true;
                items().forEach((it) => it.snippets.forEach((s) => { if (match(s.code + " " + s.lang + " " + (s.d || "") + " " + whereOf(it, s, true))) shown.push({ it, x: s }); }));
                list.innerHTML = shown.map((r, i) => `<div class="cs-snip"><div class="cs-snip__head"><span class="cs-lang">${esc(r.x.lang)}</span>${from(r.it, r.x)}<button type="button" class="cs-copy" data-i="${i}" aria-label="Copy code">Copy</button></div>${r.x.d ? `<p class="cs-desc cs-desc--snip">${esc(r.x.d)}</p>` : ""}<pre><code>${fill(r.x.code).html}</code></pre></div>`).join("");
                list.querySelectorAll(".cs-snip pre > code").forEach((c, i) => { if (!c.children.length && shown[i]) codeColor.colorEl(c, shown[i].x.lang); }); // blocks with a filled-in placeholder stay plain
                empty.textContent = data.items.some((i) => i.snippets.length) ? "No code block matches." : "No other code blocks yet. Python, YAML, SQL and the like show up here.";
            }
            empty.hidden = shown.length > 0;
        }
        q.addEventListener("input", () => { st.q = q.value.trim(); render(); });
        q.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (q.value) { q.value = ""; st.q = ""; render(); } else q.blur(); } });
        if (sel) sel.addEventListener("change", () => { st.scope = sel.value; st.tool = ""; render(); });
        box.querySelector(".lib-seg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { st.view = b.dataset.v; render(); } });
        tools.addEventListener("click", (e) => { const b = e.target.closest("[data-tool]"); if (b) { st.tool = st.tool === b.dataset.tool ? "" : b.dataset.tool; render(); } });
        list.addEventListener("click", (e) => {
            const b = e.target.closest(".cs-copy");
            if (!b || !shown[+b.dataset.i]) return;
            const x = shown[+b.dataset.i].x;
            copyText(fill(x.c != null ? x.c : x.code).text, b);
        });
        box.querySelectorAll("[data-var]").forEach((inp) => inp.addEventListener("input", () => {
            const v = inp.value.trim().slice(0, 200);
            if (v) vals[inp.dataset.var] = v; else delete vals[inp.dataset.var];
            saveVals();
            render();
        }));
        box.querySelector("[data-clear-vars]").addEventListener("click", () => {
            VARS.forEach((v) => delete vals[v.k]);
            saveVals();
            box.querySelectorAll("[data-var]").forEach((inp) => { inp.value = ""; });
            render();
        });
        render();
        return { focus: () => q.focus() };
    }

    // ── Exam mode: a timer, the checklist and the commands of one item ──
    const PRESETS = [[1, "1 h"], [4, "4 h"], [23.75, "23 h 45"], [24, "24 h"]];
    const fmt = (ms) => { const s = Math.ceil(ms / 1000); return Math.floor(s / 3600) + ":" + pad(Math.floor((s % 3600) / 60)) + ":" + pad(s % 60); };
    function exam(wrap, data, slug) {
        const it = data.items.find((i) => i.slug === slug);
        if (!it) {
            wrap.innerHTML = crumbs("Exam mode") + `<p class="cs-lede">Pick a notebook or book. Exam mode puts a timer, its checklist and its commands on one screen.</p>
<div class="cs-pick">${data.items.map((i) => `<a class="cs-pick__a" href="#exam=${i.slug}"><b>${esc(i.title)}</b><small>${i.todos.length} to-do${i.todos.length === 1 ? "" : "s"} · ${i.cmds.length} command${i.cmds.length === 1 ? "" : "s"}${i.kind === "book" ? " · " + i.chapters.length + " chapters" : ""}</small></a>`).join("") || "<p>No notebooks yet.</p>"}</div>`;
            return;
        }
        const live = {};
        wrap._live = live;
        const tkey = "exam-timer:" + it.slug, ckey = "exam-todo:" + it.slug;
        let tm = load(tkey, null);
        // Anything odd in storage (hand-edited, an old format) starts a fresh 4 h timer
        if (!tm || typeof tm !== "object" || !(tm.dur > 0 && tm.dur <= 72 * 3600e3) || !(tm.left >= 0 && tm.left <= tm.dur) || !(tm.end === 0 || (tm.end > 0 && tm.end < Date.now() + tm.dur + 1000))) tm = { dur: 4 * 3600e3, left: 4 * 3600e3, end: 0 };
        let ov = load(ckey, {});
        if (!ov || typeof ov !== "object" || Array.isArray(ov)) ov = {}; // an array would drop the ticks when saved
        const isDone = (t) => (typeof ov[t.tid] === "boolean" ? ov[t.tid] : t.done);
        // Group the to-dos by chapter (books) or section (notebooks)
        const groups = [];
        it.todos.forEach((t) => {
            const name = it.kind === "book" ? (t.ch ? it.chT(t.ch) : "Book") : t.st || "General";
            let g = groups.find((x) => x.name === name);
            if (!g) groups.push((g = { name, list: [] }));
            g.list.push(t);
        });
        wrap.innerHTML = crumbs("Exam mode") + `<div class="ex-head"><div><p class="ex-kicker">Exam mode</p><h2 class="ex-title">${esc(it.title)}</h2></div><div class="ex-links"><a class="btn btn-ghost" href="/locked/${it.slug}/">Open the ${it.kind === "book" ? "book" : "notebook"}</a><a class="btn btn-ghost" href="#exam">Switch</a></div></div>
<div class="ex-grid">
<div class="ex-col">
<section class="ex-card ex-timer" aria-label="Timer">
<p class="ex-time" aria-live="off">0:00:00</p>
<p class="ex-state"></p>
<div class="ex-track" aria-hidden="true"><span></span></div>
<div class="ex-btns"><button type="button" class="btn btn-primary" data-t="go">Start</button><button type="button" class="btn btn-ghost" data-t="add">+15 min</button><button type="button" class="btn btn-ghost" data-t="reset">Reset</button></div>
<div class="lib-seg ex-presets" role="group" aria-label="Length">${PRESETS.map(([h, l]) => `<button type="button" data-h="${h}">${l}</button>`).join("")}</div>
</section>
<section class="ex-card ex-check" aria-label="Checklist">
<div class="ex-card__h"><h3>Checklist</h3><span class="ex-count"></span></div>
<div class="ex-bar" aria-hidden="true"><span></span></div>
${groups.length ? groups.map((g) => `<p class="ex-group">${esc(g.name)}</p><ul class="ex-todos">${g.list.map((t) => `<li><label><input type="checkbox" data-tid="${t.tid}"${isDone(t) ? " checked" : ""}><span>${esc(t.text)}</span></label><a href="${esc(hrefOf(it, t))}" aria-label="Open where this to-do is" title="${esc(whereOf(it, t))}">↗</a></li>`).join("")}</ul>`).join("") : `<p class="ex-none">No to-dos in this ${it.kind}. Add <code>- [ ] Something to check</code> lines to it (in a mind map or a list) and lock it again.</p>`}
${groups.length ? '<button type="button" class="cs-linkbtn ex-reset">Reset the checklist</button>' : ""}
</section>
${it.kind === "book" && it.chapters.length ? `<section class="ex-card"><div class="ex-card__h"><h3>Chapters</h3></div><ol class="ex-chs">${it.chapters.map((c) => `<li><a href="/locked/${it.slug}/${c.slug}/">${esc(c.title)}</a></li>`).join("")}</ol></section>` : ""}
</div>
<section class="ex-card ex-cmds" aria-label="Commands"><div class="ex-card__h"><h3>Commands</h3><span>${it.cmds.length}</span></div><div class="ex-sheet"></div></section>
</div>`;
        sheet(wrap.querySelector(".ex-sheet"), data, { scope: it.slug, fixed: true });

        // Timer
        const time = wrap.querySelector(".ex-time"), state = wrap.querySelector(".ex-state"), track = wrap.querySelector(".ex-track span"), go = wrap.querySelector('[data-t="go"]');
        const left = () => (tm.end ? Math.max(0, tm.end - Date.now()) : Math.max(0, tm.left));
        const store = () => save(tkey, tm);
        const tick = () => {
            if (wrap._live !== live || !wrap.isConnected) return clearInterval(live.iv);
            const l = left();
            time.textContent = fmt(l);
            track.style.width = (100 * (1 - l / tm.dur)).toFixed(2) + "%";
            const up = l <= 0;
            wrap.querySelector(".ex-timer").classList.toggle("is-up", up);
            wrap.querySelector(".ex-timer").classList.toggle("is-run", !!tm.end && !up);
            state.textContent = up ? "Time is up." : tm.end ? "Running. Ends at " + new Date(tm.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + (new Date(tm.end).toDateString() !== new Date().toDateString() ? " tomorrow" : "") + "." : tm.left < tm.dur ? "Paused." : "Ready. Pick a length, then Start.";
            go.textContent = tm.end && !up ? "Pause" : tm.left < tm.dur && !up ? "Resume" : "Start";
            go.disabled = up;
            wrap.querySelectorAll(".ex-presets button").forEach((b) => b.setAttribute("aria-pressed", String(Math.abs(+b.dataset.h * 3600e3 - tm.dur) < 1000)));
        };
        wrap.querySelector(".ex-timer").addEventListener("click", (e) => {
            const b = e.target.closest("button");
            if (!b) return;
            if (b.dataset.h) tm = { dur: +b.dataset.h * 3600e3, left: +b.dataset.h * 3600e3, end: 0 };
            else if (b.dataset.t === "go") { if (tm.end) { tm.left = left(); tm.end = 0; } else if (tm.left > 0) tm.end = Date.now() + tm.left; }
            else if (b.dataset.t === "add" && tm.dur + 15 * 60e3 <= 72 * 3600e3) { if (tm.end) tm.end += 15 * 60e3; else tm.left += 15 * 60e3; tm.dur += 15 * 60e3; }
            else if (b.dataset.t === "reset") tm = { dur: tm.dur, left: tm.dur, end: 0 };
            store();
            tick();
        });
        live.iv = setInterval(tick, 1000);
        tick();
        // Exam mode open in two tabs: a change in one shows in the other
        const onStore = (e) => {
            if (wrap._live !== live || !wrap.isConnected) return window.removeEventListener("storage", onStore);
            if (e.key === tkey) { const n = load(tkey, null); if (n && n.dur > 0) { tm = n; tick(); } }
            else if (e.key === ckey) {
                ov = load(ckey, {}); if (!ov || typeof ov !== "object" || Array.isArray(ov)) ov = {};
                wrap.querySelectorAll("[data-tid]").forEach((x) => { const t = it.todos.find((y) => y.tid === x.dataset.tid); if (t) x.checked = isDone(t); });
                count();
            }
        };
        window.addEventListener("storage", onStore);

        // Checklist
        const count = () => {
            const n = it.todos.filter(isDone).length;
            wrap.querySelector(".ex-count").textContent = it.todos.length ? n + " of " + it.todos.length : "";
            wrap.querySelector(".ex-bar span").style.width = it.todos.length ? (100 * n) / it.todos.length + "%" : "0";
        };
        wrap.querySelector(".ex-check").addEventListener("change", (e) => {
            const t = it.todos.find((x) => x.tid === e.target.dataset.tid);
            if (!t) return;
            if (e.target.checked === t.done) delete ov[t.tid]; else ov[t.tid] = e.target.checked;
            save(ckey, ov);
            count();
        });
        const rs = wrap.querySelector(".ex-reset");
        if (rs) rs.addEventListener("click", () => {
            ov = {};
            safe(() => LS.removeItem(ckey));
            wrap.querySelectorAll("[data-tid]").forEach((x) => { const t = it.todos.find((y) => y.tid === x.dataset.tid); x.checked = !!(t && t.done); });
            count();
        });
        count();
    }

    window.__renderCheatsheet = function (out, json, root) {
        const data = readCheat(json);
        out.classList.remove("prose");
        root.classList.add("is-cheat");
        out.innerHTML = '<div class="cs"></div>';
        const wrap = out.firstChild;
        const pt = root.querySelector(".page-title");
        if (pt && pt.dataset.publicTitle === undefined) pt.dataset.publicTitle = pt.textContent;
        let first = true;
        const draw = () => {
            if (!wrap.isConnected) return window.removeEventListener("hashchange", draw);
            wrap._live = null;
            const m = location.hash.slice(1).match(/^exam(?:=([a-z0-9-]+))?$/);
            if (pt) pt.textContent = m ? "Exam mode" : "Cheat sheet";
            if (m) exam(wrap, data, m[1] || "");
            else {
                const from = (location.hash.match(/^#from=([a-z0-9-]+)$/) || [])[1];
                const n = data.items.reduce((a, i) => a + i.cmds.length, 0);
                wrap.innerHTML = crumbs("") + `<div class="ex-head"><p class="cs-lede">${n} command${n === 1 ? "" : "s"} from ${data.items.length} notebook${data.items.length === 1 ? "" : "s"}, grouped by tool. Each one links back to its section.</p><div class="ex-links"><a class="btn btn-ghost" href="#exam">Exam mode</a></div></div><div class="cs-sheet"></div>`;
                sheet(wrap.querySelector(".cs-sheet"), data, { scope: data.items.some((i) => i.slug === from) ? from : "" });
            }
            if (!first) window.scrollTo(0, 0);
            first = false;
        };
        window.addEventListener("hashchange", draw);
        // "/" focuses the search box (not while typing somewhere else)
        const onKey = (e) => {
            if (!wrap.isConnected) return document.removeEventListener("keydown", onKey);
            const a = document.activeElement;
            if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable))) return;
            const q = wrap.querySelector(".cs-search input");
            if (!q) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            q.focus();
            q.select();
        };
        document.addEventListener("keydown", onKey);
        draw();
    };


    // ── Light Markdown for AI answers and AI notes ──
    // Models answer in Markdown (**bold**, lists, tables, `code`). It is turned into elements with textContent only, never
    // innerHTML, so nothing a model writes can become markup. Links keep their words and lose the address.
    const MD_HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
    const MD_TSEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
    const mdCells = (l) => { let t = l.trim(); if (t.startsWith("|")) t = t.slice(1); if (t.endsWith("|") && !t.endsWith("\\|")) t = t.slice(0, -1); return t.replace(/\\\|/g, "\u0002").split("|").map((c) => c.trim().replace(/\u0002/g, "|")); }; // a \| inside a cell stays a bar
    // Blocks: {code, lang} | {table: [[cell]], head: bool} | {k: "h"|"li"|"p"|"q", text, mark, depth, pre}
    // pre is the line's own marker ("1. ", "- ", "## ", "> "), kept so a pasted note stays the same Markdown
    function mdBlocks(t) {
        const out = [], segs = String(t || "").split(/```([^\n]*)\n([\s\S]*?)(?:```|$)/g);
        for (let k = 0; k < segs.length; k += 3) {
            const lines = segs[k].split("\n");
            for (let i = 0; i < lines.length; i++) {
                const raw = lines[i], l = raw.trim();
                if (!l || MD_HR.test(l)) continue;
                if (l.includes("|") && i + 1 < lines.length && MD_TSEP.test(lines[i + 1]) && lines[i + 1].includes("-")) {
                    const rows = [mdCells(l)];
                    i += 2;
                    while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim()) rows.push(mdCells(lines[i++]));
                    i--;
                    out.push({ table: rows, head: true, raw: [l, "|" + rows[0].map(() => "---").join("|") + "|"].concat(rows.slice(1).map((r) => "| " + r.join(" | ") + " |")).join("\n") });
                    continue;
                }
                const depth = Math.min(3, Math.floor((raw.match(/^\s*/)[0].replace(/\t/g, "  ").length) / 2));
                let m;
                if ((m = l.match(/^(#{1,6})\s+(.*?)\s*#*$/))) out.push({ k: "h", text: m[2], pre: m[1] + " ", level: m[1].length });
                else if ((m = l.match(/^(\d{1,3})[.)]\s+(.*)$/))) out.push({ k: "li", text: m[2], mark: m[1] + ".", pre: m[1] + ". ", depth });
                else if ((m = l.match(/^[-*+\u2022]\s+(?:\[[ xX]\]\s+)?(.*)$/))) out.push({ k: "li", text: m[1], mark: "\u2022", pre: "- ", depth });
                else if ((m = l.match(/^>\s?(.*)$/))) { if (m[1].trim()) out.push({ k: "q", text: m[1], pre: "> " }); }
                else out.push({ k: "p", text: l, pre: "" });
            }
            if (k + 2 < segs.length && segs[k + 2].trim()) out.push({ code: segs[k + 2].replace(/\n+$/, ""), lang: segs[k + 1].trim() });
        }
        return out;
    }
    // A note split into the parts Edit can take out: each line of text, each list item, each table row, each line of code.
    // raw is the exact source line, so what is kept stays the same Markdown. Blank lines, rules, the table's --- line and the
    // code fences are fixed: they go only with their table or code block. grp ties a table's or a code block's lines together.
    function mdUnits(t) {
        const lines = String(t || "").replace(/\r\n?/g, "\n").split("\n"), out = [];
        let g = 0, m;
        for (let i = 0; i < lines.length; i++) {
            const raw = lines[i], l = raw.trim();
            if ((m = l.match(/^```(.*)$/))) {
                const grp = ++g;
                out.push({ k: "fence", raw, grp, lang: m[1].trim(), fixed: 1 });
                let j = i + 1;
                for (; j < lines.length && !/^\s*```/.test(lines[j]); j++) out.push(lines[j].trim() ? { k: "cl", raw: lines[j], grp } : { k: "cl", raw: lines[j], grp, fixed: 1 }); // a blank line in code is not a part of its own
                if (j < lines.length) out.push({ k: "fence", raw: lines[j], grp, fixed: 1 });
                i = j;
                continue;
            }
            if (!l || MD_HR.test(l)) { out.push({ k: "gap", raw, fixed: 1 }); continue; }
            if (l.includes("|") && i + 1 < lines.length && MD_TSEP.test(lines[i + 1]) && lines[i + 1].includes("-")) {
                const grp = ++g;
                out.push({ k: "th", raw, grp }, { k: "sep", raw: lines[i + 1], grp, fixed: 1 });
                i += 2;
                while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim()) out.push({ k: "tr", raw: lines[i++], grp });
                i--;
                continue;
            }
            const depth = Math.min(3, Math.floor((raw.match(/^\s*/)[0].replace(/\t/g, "  ").length) / 2));
            if (/^#{1,6}\s+/.test(l)) out.push({ k: "h", raw });
            else if ((m = l.match(/^(\d{1,3})[.)]\s+/))) out.push({ k: "li", raw, depth, n: +m[1] });
            else if (/^[-*+\u2022]\s+/.test(l)) out.push({ k: "li", raw, depth });
            else if (/^>/.test(l) && !l.replace(/^>\s?/, "").trim()) out.push({ k: "gap", raw, fixed: 1 });
            else out.push({ k: /^>/.test(l) ? "q" : "p", raw });
        }
        return out;
    }
    // What taking out some parts leaves: a code block or a table with nothing left goes whole (a table whose header row was
    // taken out goes whole too), numbered lists are counted again from where they started, and blank runs close up
    function mdKeep(units, gone) {
        const drop = new Set(gone);
        const grps = new Map();
        units.forEach((u, i) => { if (u.grp) { if (!grps.has(u.grp)) grps.set(u.grp, []); grps.get(u.grp).push(i); } });
        grps.forEach((ix) => {
            const body = ix.filter((i) => (units[i].k === "cl" || units[i].k === "tr") && !units[i].fixed);
            const head = ix.find((i) => units[i].k === "th");
            const allGone = body.length ? body.every((i) => drop.has(i)) : ix.some((i) => drop.has(i));
            if (allGone || (head != null && drop.has(head))) ix.forEach((i) => drop.add(i));
        });
        const shift = [0, 0, 0, 0], out = [];
        units.forEach((u, i) => {
            let raw = u.raw;
            if (u.k === "h") shift.fill(0);
            if (u.k === "li") {
                for (let d = u.depth + 1; d < 4; d++) shift[d] = 0;
                if (u.n != null) {
                    if (u.n === 1) shift[u.depth] = 0;
                    if (drop.has(i)) shift[u.depth]++;
                    else if (shift[u.depth]) raw = raw.replace(/^(\s*)(\d{1,3})([.)])/, (x, sp, n, p) => sp + Math.max(1, +n - shift[u.depth]) + p);
                }
            }
            if (!drop.has(i)) out.push(raw);
        });
        return out.join("\n").replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, "\n\n").trim();
    }
    // Inline: **bold**, __bold__, *italic*, _italic_, ~~struck~~, `code`, [words](link). Unmatched ** or __ are dropped, not shown
    const MD_INL = /(`+)([^`]|[^`][\s\S]*?[^`])\1|\*\*(\S(?:[\s\S]*?\S)?)\*\*|__(\S(?:[\s\S]*?\S)?)__|\*([^\s*](?:[^*]*?[^\s*])?)\*|_([^\s_](?:[^_]*?[^\s_])?)_|~~(\S(?:[\s\S]*?\S)?)~~|\[([^\]\n]+)\]\(([^)\s]+)\)/g;
    function mdInline(el, t) {
        const text = String(t || "");
        let at = 0, m;
        const plain = (s) => { if (s) el.appendChild(document.createTextNode(s.replace(/\*\*|__/g, ""))); };
        MD_INL.lastIndex = 0;
        while ((m = MD_INL.exec(text))) {
            const wordy = (c) => /[A-Za-z0-9]/.test(c || "");
            if ((m[4] != null || m[6] != null) && (wordy(text[m.index - 1]) || wordy(text[m.index + m[0].length]))) { MD_INL.lastIndex = m.index + 1; continue; } // snake_case is not italic
            plain(text.slice(at, m.index));
            let node;
            if (m[2] != null) { node = document.createElement("code"); node.textContent = m[2].trim() || m[2]; }
            else if (m[3] != null || m[4] != null) { node = document.createElement("strong"); mdInline(node, m[3] != null ? m[3] : m[4]); }
            else if (m[5] != null || m[6] != null) { node = document.createElement("em"); mdInline(node, m[5] != null ? m[5] : m[6]); }
            else if (m[7] != null) { node = document.createElement("s"); mdInline(node, m[7]); }
            else { node = document.createElement("span"); mdInline(node, m[8]); }
            el.appendChild(node);
            at = m.index + m[0].length;
            MD_INL.lastIndex = at;
        }
        plain(text.slice(at));
        return el;
    }
    // The same text with the marks taken out (for copying and short previews)
    const mdPlain = (t) => mdBlocks(t).map((b) => b.code != null ? "```\n" + b.code + "\n```" : b.table ? b.table.map((r) => r.map((c) => mdInline(document.createElement("i"), c).textContent).join("\t")).join("\n") : "  ".repeat(b.depth || 0) + (b.k === "li" ? (b.mark === "\u2022" ? "- " : b.mark + " ") : "") + mdInline(document.createElement("i"), b.text).textContent).join("\n");
    function mdTable(b) {
        const tb = document.createElement("table");
        b.table.forEach((r, ri) => { const tr = tb.insertRow(); r.forEach((c) => { const td = document.createElement(ri === 0 && b.head ? "th" : "td"); mdInline(td, c); tr.appendChild(td); }); });
        return tb;
    }
    // A whole note as elements: paragraphs, headings, lists, quotes, tables and code
    // A Copy button on every code block of an answer (the click is handled once, for the whole page, below)
    function codeCopyBtns(host) {
        host.querySelectorAll("pre").forEach((pre) => {
            if (pre.closest(".md-code") || pre.classList.contains("ce-msg__line")) return;
            const w = document.createElement("div");
            w.className = "md-code";
            pre.before(w);
            w.appendChild(pre);
            const b = document.createElement("button");
            b.type = "button";
            b.className = "md-code__cp";
            b.title = "Copy code";
            b.setAttribute("aria-label", "Copy code");
            b.textContent = "Copy";
            w.appendChild(b);
        });
        return host;
    }
    document.addEventListener("click", (e) => {
        const b = e.target.closest && e.target.closest(".md-code__cp");
        if (!b) return;
        e.preventDefault(); e.stopPropagation();
        const pre = b.parentElement.querySelector("pre"), t = pre ? pre.textContent : "";
        const done = () => { b.textContent = "Copied"; setTimeout(() => { b.textContent = "Copy"; }, 1200); };
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, () => {});
        else { const ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (x) { /* blocked */ } ta.remove(); }
    }, true);
    document.addEventListener("mousedown", (e) => { if (e.target.closest && e.target.closest(".md-code__cp")) e.preventDefault(); }, true);
    // The question bank's diagram comments draw saved answers the same way (built with textContent, never innerHTML)
    window.__mdRender = (host, t) => mdRender(host, t);
    function mdRender(host, t) {
        let list = null;
        mdBlocks(t).forEach((b) => {
            if (b.k !== "li") list = null;
            if (b.code != null) { const pre = document.createElement("pre"); pre.textContent = b.code; if (b.lang) pre.dataset.lang = String(b.lang).slice(0, 20); codeColor.colorEl(pre, b.lang); host.appendChild(pre); return; }
            if (b.table) { const w = document.createElement("div"); w.className = "md-tw"; w.appendChild(mdTable(b)); host.appendChild(w); return; }
            if (b.k === "li") {
                const want = b.mark === "\u2022" ? "UL" : "OL";
                if (!list || list.tagName !== want || list.dataset.d !== String(b.depth)) { list = document.createElement(want.toLowerCase()); list.dataset.d = b.depth; list.style.marginLeft = (b.depth * 1.1) + "em"; if (want === "OL") list.start = +b.mark.replace(".", "") || 1; host.appendChild(list); }
                list.appendChild(mdInline(document.createElement("li"), b.text));
                return;
            }
            const el = document.createElement(b.k === "h" ? "p" : b.k === "q" ? "blockquote" : "p");
            if (b.k === "h") el.className = "md-h";
            host.appendChild(mdInline(el, b.text));
        });
        return host;
    }

    // ── Highlights and notes ──
    // Kept per page in the local database ("hl:/locked/<page>/"), encrypted with the
    // page's key (AES-GCM), so they can only be read while unlocked. Anchored
    // by the quoted text and a little context either side, so small edits survive.
    const HL_SKIP = "pre, code, svg, button, input, textarea, select, label, script, style, kbd, .heading-anchor, .nb-bar, .nb-hl, .bk-foot, .bk-ckicker, .locked__answers, .locked__cards, .mindmap, .katex, .hl-tool, .hl-pop, .hl-ai, .ce-pins";
    const hlPath = (p) => String(p || location.pathname).replace(/\/?$/, "/");
    const hlKey = (p) => "hl:" + hlPath(p);
    const hlClean = (arr) => (Array.isArray(arr) ? arr : []).filter((h) => h && typeof h.q === "string" && h.q && typeof h.id === "string" && /^[a-z0-9]{4,16}$/.test(h.id)).map((h) => ({ id: h.id, q: h.q, pre: String(h.pre || ""), suf: String(h.suf || ""), note: String(h.note || ""), at: +h.at || 0, ts: +h.ts || 0, c: [1, 2, 3, 4, 5].includes(+h.c) ? +h.c : 0, ai: h.ai ? 1 : 0, code: h.code ? 1 : 0, pin: h.pin ? 1 : 0, v: h.v === "c" ? "c" : "b", sq: String(h.sq || "").slice(0, 600), ...(typeof h.af === "string" && /^[a-z0-9]{4,16}$/.test(h.af) ? { af: h.af } : {}) }));
    const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
    async function hlRead(p) {
        const raw = load(hlKey(p), null), key = palKey;
        if (!raw || !raw.iv || !raw.ct || !key) return [];
        try { return hlClean(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(raw.iv) }, key, b64(raw.ct))))); }
        catch (e) { return []; } // another key (the page was locked with a new password)
    }
    async function hlWrite(p, list) {
        if (!list.length) { safe(() => LS.removeItem(hlKey(p))); return; }
        if (!palKey) return;
        const iv = crypto.getRandomValues(new Uint8Array(12)); // fresh for every write
        const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, palKey, new TextEncoder().encode(JSON.stringify(list)));
        save(hlKey(p), { v: 1, iv: toB64(iv), ct: toB64(ct) });
    }
    window.__highlightsOf = hlRead;
    function textNodes(box) {
        const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && n.parentElement.closest(HL_SKIP) && box.contains(n.parentElement.closest(HL_SKIP)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
        const list = [];
        let pos = 0, n;
        while ((n = w.nextNode())) { list.push({ n, s: pos }); pos += n.data.length; }
        return { list, text: list.map((x) => x.n.data).join("") };
    }
    function offsetOf(tn, node, off) {
        if (node.nodeType === 3) { const x = tn.list.find((t) => t.n === node); if (x) return x.s + Math.min(off, node.data.length); }
        const r = document.createRange();
        try { r.setStart(node, off); } catch (e) { return -1; }
        for (const t of tn.list) if (r.comparePoint(t.n, 0) >= 0) return t.s;
        return tn.text.length;
    }
    function locate(tn, h) {
        let best = -1, score = -Infinity, i = tn.text.indexOf(h.q);
        while (i >= 0) {
            let a = 0, b = 0;
            while (a < h.pre.length && i - 1 - a >= 0 && tn.text[i - 1 - a] === h.pre[h.pre.length - 1 - a]) a++;
            while (b < h.suf.length && tn.text[i + h.q.length + b] === h.suf[b]) b++;
            const sc = a + b - Math.abs(i - h.at) / 1e7;
            if (sc > score) { score = sc; best = i; }
            i = tn.text.indexOf(h.q, i + 1);
        }
        return best;
    }
    function wrapRange(tn, s, e, h) {
        const parts = [];
        tn.list.forEach((t) => {
            const a = Math.max(s, t.s), b = Math.min(e, t.s + t.n.data.length);
            if (a < b) parts.push({ n: t.n, a: a - t.s, b: b - t.s });
        });
        let first = null;
        parts.forEach((p) => {
            let node = p.n;
            if (!node.data.slice(p.a, p.b).trim()) return; // whitespace between blocks
            if (p.b < node.data.length) node.splitText(p.b);
            if (p.a > 0) node = node.splitText(p.a);
            const m = document.createElement("mark");
            // An AI note's sentence is only its anchor: not coloured, not clickable. The note under it carries the colour
            m.className = h.ai ? "hl hl--ai" : "hl" + (h.note ? " hl--note" : "") + (h.c ? " hl--c" + h.c : "");
            m.dataset.hl = h.id;
            if (h.note && !h.ai) m.title = h.note;
            node.parentNode.insertBefore(m, node);
            m.appendChild(node);
            if (!first) { first = m; m.id = "hl-" + h.id; }
        });
        return first;
    }
    function unwrap(box) {
        box.querySelectorAll(".hl-ai, .hl-cm").forEach((a) => a.remove());
        box.querySelectorAll("mark.hl").forEach((m) => {
            const p = m.parentNode;
            while (m.firstChild) p.insertBefore(m.firstChild, m);
            m.remove();
            p.normalize();
        });
    }
    // Where an AI note's text went when the book changed a little: the start or the end of what was selected, if that is still there
    function locateLoose(tn, h) {
        for (const n of [80, 40, 24]) {
            if (h.q.length <= n + 4) continue;
            const a = locate(tn, { q: h.q.slice(0, n), pre: h.pre, suf: "", at: h.at });
            if (a >= 0) return { i: a, n };
            const b = locate(tn, { q: h.q.slice(-n), pre: "", suf: h.suf, at: h.at + h.q.length - n });
            if (b >= 0) return { i: b, n };
        }
        return null;
    }
    // A saved AI answer, drawn as its parts (a paragraph, a list, a code block, a table), each with its own Copy
    const partText = (el) => {
        if (/^(UL|OL)$/.test(el.tagName)) return [...el.children].map((li, k) => "  ".repeat(+el.dataset.d || 0) + (el.tagName === "OL" ? ((el.start || 1) + k) + ". " : "- ") + li.textContent.trim()).join("\n");
        if (el.querySelector && el.querySelector("table")) return [...el.querySelectorAll("tr")].map((r) => [...r.children].map((c) => c.textContent.trim()).join("\t")).join("\n");
        return el.textContent.trim();
    };
    const CP_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
    const CM_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/></svg>';
    function aiNoteFill(el, h, inPop) {
        el.textContent = "";
        const head = document.createElement("p");
        head.className = "hl-ai__h";
        const hq = (h.sq || h.q).replace(/\s+/g, " ").trim();
        head.textContent = clip(hq, inPop ? 400 : 280);
        if (hq.length > (inPop ? 400 : 280)) head.title = hq;
        el.appendChild(head);
        const tmp = document.createElement("div");
        mdRender(tmp, h.note);
        const body = document.createElement("div");
        body.className = "hl-ai__b";
        let part = null;
        [...tmp.children].forEach((c) => {
            const isList = /^(UL|OL)$/.test(c.tagName);
            if (!(isList && part && part.dataset.list)) {
                part = document.createElement("div");
                part.className = "hl-ai__part";
                if (isList) part.dataset.list = "1";
                const cp = document.createElement("button");
                cp.type = "button";
                cp.className = "hl-ai__cp";
                cp.dataset.n = "cp";
                cp.title = "Copy this part";
                cp.setAttribute("aria-label", "Copy this part");
                cp.innerHTML = CP_ICON;
                part.appendChild(cp);
                body.appendChild(part);
            }
            part.appendChild(c);
        });
        el.appendChild(body);
        // A long note on the page opens as a short preview with Read more (kept open on this device once opened). The rest is
        // hidden, not clipped, so pen writing beside a hidden part hides with it instead of floating over the page
        el.classList.remove("is-folded");
        if (!inPop && h.id) {
            const ps = [...body.children], len = ps.map((x) => x.textContent.length), total = len.reduce((a, b) => a + b, 0);
            let cut = -1, acc = 0;
            for (let k = 0; k < ps.length; k++) { acc += len[k]; if (acc > 420) { cut = k + 1; break; } }
            const rest = cut > 0 ? total - len.slice(0, cut).reduce((a, b) => a + b, 0) : 0;
            if (cut > 0 && cut < ps.length && total > 900 && (ps.length - cut >= 2 || rest > 300)) {
                const open = aiOpenHas(h.id);
                ps.slice(cut).forEach((x) => { x.classList.add("hl-ai__part--more"); x.hidden = !open; });
                const rm = document.createElement("button");
                rm.type = "button";
                rm.className = "hl-ai__rm";
                rm.dataset.n = "rm";
                rm.dataset.more = ps.length - cut;
                rm.setAttribute("aria-expanded", open ? "true" : "false");
                rm.textContent = open ? "Show less" : "Read more (" + (ps.length - cut) + (ps.length - cut === 1 ? " more part)" : " more parts)");
                el.classList.toggle("is-folded", !open);
                el.appendChild(rm);
            }
        }
        const bar = document.createElement("div");
        bar.className = "hl-ai__bar";
        bar.innerHTML = `<button type="button" data-n="chat">Ask more</button><button type="button" data-n="all">Copy all</button><button type="button" data-n="edit">Edit</button><button type="button" data-n="swap">${h.v === "c" ? "Show below the text" : "Make it a comment"}</button><button type="button" data-n="del" class="hl-ai__del">Delete</button>`;
        bar.hidden = true; // Copy all, Edit, switch and Delete wait behind the ⋯ button
        el.appendChild(bar);
        const more = document.createElement("button");
        more.type = "button";
        more.className = "hl-ai__more";
        more.dataset.n = "more";
        more.title = "Note options";
        more.setAttribute("aria-label", "Note options");
        more.setAttribute("aria-expanded", "false");
        more.textContent = "\u22ef";
        el.insertBefore(more, el.firstChild);
        el.classList.remove("is-open");
        return el;
    }
    // Which long notes you opened with Read more (ids only, this device only)
    const AI_OPEN = "hl-ai-open";
    const aiOpenGet = () => { try { const v = JSON.parse(localStorage.getItem(AI_OPEN) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch (e) { return []; } };
    const aiOpenHas = (id) => aiOpenGet().includes(id);
    const aiOpenSet = (id, on) => { const v = aiOpenGet().filter((x) => x !== id); if (on) v.push(id); try { localStorage.setItem(AI_OPEN, JSON.stringify(v.slice(-400))); } catch (e) { /* storage blocked */ } };
    // The text one Copy button gives: its part, or (Copy all) the heading and every part
    const aiPartCopy = (btn) => { const part = btn.closest(".hl-ai__part"); return part ? [...part.children].filter((c) => !c.classList.contains("hl-ai__cp")).map(partText).join("\n") : ""; };
    const aiAllCopy = (h) => (h.sq || h.q).replace(/\s+/g, " ").trim() + "\n\n" + mdPlain(h.note);
    function paint(box, list) {
        unwrap(box);
        const miss = [];
        list.forEach((h) => {
            const tn = textNodes(box);
            const i = locate(tn, h);
            if (i >= 0) { wrapRange(tn, i, i + h.q.length, h); return; }
            const lo = h.ai ? locateLoose(tn, h) : null; // an AI note follows its text when the book changed a little
            if (lo) wrapRange(tn, lo.i, lo.i + lo.n, h); else miss.push(h.id);
        });
        // An AI answer kept from the Ask AI card: a coloured block under the text it is about, or a comment mark at the end of that text
        list.forEach((h) => {
            if (!h.ai || !h.note) return;
            const marks = box.querySelectorAll('mark.hl[data-hl="' + h.id + '"]');
            const m = marks[marks.length - 1];
            if (!m) return;
            if (h.v === "c") {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "hl-cm" + (h.c ? " hl-cm--c" + h.c : "");
                b.dataset.for = h.id;
                b.setAttribute("aria-label", "AI comment on: " + clip(h.q.replace(/\s+/g, " "), 80) + ". Open it.");
                b.setAttribute("aria-haspopup", "dialog");
                b.innerHTML = CM_ICON;
                const link = m.closest("a[href]");
                (link && box.contains(link) ? link : m).insertAdjacentElement("afterend", b); // never inside a link, so it opens the note, not the link
                return;
            }
            let host = m.closest("p, li, blockquote, dd, td, th, h1, h2, h3, h4, h5, h6") || (m.closest("summary") && m.closest("details"));
            if (!host || !box.contains(host)) return;
            if (/^(TD|TH)$/.test(host.tagName)) { const t = host.closest("table"); host = (t && (t.parentElement && t.parentElement.matches(".table-wrap, .md-tw, .tbl-wrap") ? t.parentElement : t)) || host; } // under the table, not squeezed into a cell
            const a = document.createElement("aside");
            a.className = "hl-ai" + (h.c ? " hl-ai--c" + h.c : "");
            a.dataset.for = h.id;
            a.setAttribute("aria-label", "AI note");
            aiNoteFill(a, h);
            if (h.af) a.dataset.af = h.af;
            const par = h.af ? box.querySelector('.hl-ai[data-for="' + h.af + '"]') : null;
            if (par) { let at = par; while (at.nextElementSibling && at.nextElementSibling.classList.contains("hl-ai") && at.nextElementSibling.dataset.af) at = at.nextElementSibling; at.insertAdjacentElement("afterend", a); return; }
            let below = null;
            if (h.code) { let n = host.nextElementSibling; for (let k = 0; n && k < 4 && !below; k++, n = n.nextElementSibling) if (n.matches("pre") || n.querySelector("pre")) below = n; }
            if (below) { let at = below; while (at.nextElementSibling && at.nextElementSibling.classList.contains("hl-ai")) at = at.nextElementSibling; at.insertAdjacentElement("afterend", a); }
            else if (host.tagName === "LI") host.appendChild(a);
            else { let at = host; while (at.nextElementSibling && at.nextElementSibling.classList.contains("hl-ai")) at = at.nextElementSibling; at.insertAdjacentElement("afterend", a); }
        });
        return miss;
    }
    // A list of highlights; href(h) says where each one opens
    window.__highlightList = (list, href, miss) => `<ul class="hl-list">${list.map((h) => `<li${miss && miss.includes(h.id) ? ' class="is-miss" title="The text changed, so this one is not marked on the page."' : ""}><a href="${esc(href(h))}" data-hl-go="${h.id}"><span class="hl-list__q">${esc(clip(h.q, 160))}</span>${h.note ? `<span class="hl-list__n">${esc(clip(h.ai ? mdPlain(h.note).replace(/```[\w+-]*/g, "").replace(/\s+/g, " ").trim() : h.note, 240))}</span>` : ""}</a></li>`).join("")}</ul>`;

    // ── Pen ink: write and draw over a page ──
    // For a stylus (S Pen, Apple Pencil), a mouse, or a touch screen with the pen
    // down: a pen mode puts a clear drawing layer over the page. Strokes are kept
    // per page in the local database ("ink:/locked/<page>/"), encrypted with the
    // page's key like highlights. Each stroke is anchored to the heading above it
    // (and the page width as a fraction), so it stays near its text when the
    // layout changes a little. A finger scrolls the page while the pen draws.
    const INK_MAX_STROKES = 2500, INK_MAX_CHARS = 1500000;
    const INK_COLORS = ["#ffffff", "#111111", "#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#ec4899"];
    // The highlighter has colours of its own, shown in place of the pen colours while it is picked (any page, the calendar too).
    const HL_INK = [["#facc15", "Yellow"], ["#4ade80", "Green"], ["#38bdf8", "Blue"], ["#f472b6", "Pink"], ["#fb923c", "Orange"], ["#c084fc", "Purple"]];
    const inkKey = (p) => "ink:" + hlPath(p);
    const inkId = () => (Math.random().toString(36).slice(2) + "000000").slice(0, 8);
    // Grouping strokes into written words: [x0, y0, x1, y1] in px from points [x 0..1 of the width W, y px]
    const INK_GROUP_MS = 4000, INK_GROUP_W = 360, INK_GROUP_H = 160;
    const inkBox = (pts, W) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts.forEach((q) => { const x = q[0] * W; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); return [x0, y0, x1, y1]; };
    const inkUnion = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
    // A stroke joins a group when it touches the group's box, padded by about a letter, and the group stays word or phrase sized
    // (a group moves as one, so one wider than a phone screen would run off it)
    const inkJoins = (g, b) => {
        const hgt = Math.min(60, Math.max(g[3] - g[1], b[3] - b[1], 1)), px = Math.max(24, 0.9 * hgt), py = Math.max(14, 0.6 * hgt), u = inkUnion(g, b);
        return b[0] <= g[2] + px && b[2] >= g[0] - px && b[1] <= g[3] + py && b[3] >= g[1] - py && u[2] - u[0] <= INK_GROUP_W && u[3] - u[1] <= INK_GROUP_H;
    };
    const isInt = (n) => Number.isInteger(n) && Math.abs(n) < 1e7;
    // A stroke in memory: { id, k: "p" pen | "h" highlighter, c colour, w width, h heading id, pts: [[x 0..1 of the width, y px below the heading, pressure 0..1], ...],
    // g the group it belongs to: the strokes of one written word or phrase, which share one anchor and move as one }
    // On disk: points as whole numbers, each after the first as the step from the one before (about a third the size)
    const inkPack = (s) => {
        const d = [];
        let px = 0, py = 0, pp = 0;
        s.pts.forEach((q, i) => {
            const x = Math.round(q[0] * 10000), y = Math.round(q[1] * 4), p = Math.round(q[2] * 100);
            d.push(i ? x - px : x, i ? y - py : y, i ? p - pp : p);
            px = x; py = y; pp = p;
        });
        return Object.assign({ id: s.id, k: s.k, c: s.c, w: s.w, h: s.h, d }, s.g ? { g: s.g } : {}, s.a ? { a: s.a } : {});
    };
    // The character a stroke was written next to: block key, character offset, where the stroke starts from that
    // character's top left (px) and the page width it was drawn at (its points are fractions of that width). t is up to 25
    // characters of the words around it and j the character's place in t, to find it again when the page changes (older
    // strokes have none). Block keys: b a page block, s a section's summary line, n<note>.<i> a block inside an AI note.
    const inkAnchor = (a) => {
        if (!(a && typeof a.k === "string" && /^(b\d{1,5}|s\d{1,4}|n[\w-]{1,40}\.\d{1,4})$/.test(a.k) && Number.isInteger(a.o) && a.o >= 0 && a.o < 1e6
            && Number.isFinite(a.x) && Math.abs(a.x) < 5000 && Number.isFinite(a.y) && Math.abs(a.y) < 5000 && Number.isFinite(a.W) && a.W >= 50 && a.W <= 6000)) return null;
        const out = { k: a.k, o: a.o, x: a.x, y: a.y, W: a.W };
        if (typeof a.t === "string" && a.t.length >= 1 && a.t.length <= 64 && Number.isInteger(a.j) && a.j >= 0 && a.j < a.t.length && !/\s/.test(a.t[a.j])) { out.t = a.t; out.j = a.j; }
        return out;
    };
    const inkUnpack = (o) => {
        if (!o || typeof o.id !== "string" || !/^[a-z0-9]{4,16}$/.test(o.id) || (o.k !== "p" && o.k !== "h") || typeof o.c !== "string" || !/^#[0-9a-f]{6}$/i.test(o.c)) return null;
        if (typeof o.w !== "number" || !(o.w >= 0.5 && o.w <= 60) || typeof o.h !== "string" || o.h.length > 200) return null;
        const d = o.d;
        if (!Array.isArray(d) || d.length < 3 || d.length % 3 || d.length > 60000 || !d.every(isInt)) return null;
        const pts = [];
        let x = 0, y = 0, p = 0;
        for (let i = 0; i < d.length; i += 3) {
            x = i ? x + d[i] : d[i]; y = i ? y + d[i + 1] : d[i + 1]; p = i ? p + d[i + 2] : d[i + 2];
            pts.push([x / 10000, y / 4, Math.max(0, Math.min(1, p / 100))]);
        }
        const a = inkAnchor(o.a), g = typeof o.g === "string" && /^[a-z0-9]{4,16}$/.test(o.g) ? o.g : "";
        return Object.assign({ id: o.id, k: o.k, c: o.c.toLowerCase(), w: o.w, h: o.h, pts }, g ? { g } : {}, a ? { a } : {});
    };
    const NOTE_COLORS = ["#fde68a", "#bbf7d0", "#bae6fd", "#fbcfe8"];
    const INK_MAX_NOTES = 200;
    const noteClean = (n) => n && typeof n.id === "string" && /^[a-z0-9]{4,16}$/.test(n.id) && typeof n.t === "string" && Number.isFinite(+n.x) && Number.isFinite(+n.y)
        ? { id: n.id, h: typeof n.h === "string" && /^[A-Za-z0-9_-]{0,120}$/.test(n.h) ? n.h : "", x: Math.max(0, Math.min(0.95, +n.x)), y: Math.max(-2000, Math.min(200000, +n.y)), w: Math.max(0.12, Math.min(1, +n.w || 0.3)), t: n.t.slice(0, 2000), c: NOTE_COLORS.includes(n.c) ? n.c : NOTE_COLORS[0] } : null;
    async function inkRead(p) {
        const raw = load(inkKey(p), null), key = palKey;
        if (!raw || !raw.iv || !raw.ct || !key) return { s: [], n: [] };
        try {
            const j = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(raw.iv) }, key, b64(raw.ct))));
            return { s: (Array.isArray(j.s) ? j.s : []).slice(0, INK_MAX_STROKES).map(inkUnpack).filter(Boolean), n: (Array.isArray(j.n) ? j.n : []).slice(0, INK_MAX_NOTES).map(noteClean).filter(Boolean) };
        } catch (e) { return { s: [], n: [] }; } // another key (the page was locked with a new password)
    }
    async function inkWrite(p, strokes, notes) {
        if (!strokes.length && !notes.length) { safe(() => LS.removeItem(inkKey(p))); return; }
        if (!palKey) return;
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, palKey, new TextEncoder().encode(JSON.stringify({ v: 1, s: strokes.map(inkPack), n: notes })));
        save(inkKey(p), { v: 1, iv: toB64(iv), ct: toB64(ct) });
    }
    // Fewer points for the same line (Ramer-Douglas-Peucker, in screen pixels)
    function inkSimplify(pts, eps) {
        if (pts.length < 3) return pts;
        const keep = new Uint8Array(pts.length);
        keep[0] = keep[pts.length - 1] = 1;
        const stack = [[0, pts.length - 1]];
        while (stack.length) {
            const [a, z] = stack.pop();
            let far = -1, dmax = eps;
            // Distance to the segment (not the infinite line), so a loop that ends where it started keeps its shape
            const ax = pts[a][0], ay = pts[a][1], dx = pts[z][0] - ax, dy = pts[z][1] - ay, l2 = dx * dx + dy * dy;
            for (let i = a + 1; i < z; i++) {
                const t = l2 ? Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / l2)) : 0;
                const d = Math.hypot(pts[i][0] - (ax + t * dx), pts[i][1] - (ay + t * dy));
                if (d > dmax) { dmax = d; far = i; }
            }
            if (far > 0) { keep[far] = 1; stack.push([a, far], [far, z]); }
        }
        return pts.filter((_, i) => keep[i]);
    }

    // Turn a rough shape into a clean one. P: screen points [[x, y], ...]. Gives { k: name, pts: [[x, y], ...] } or null.
    function inkShape(P) {
        const n = P.length;
        if (n < 6) return null;
        let L = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let i = 0; i < n; i++) {
            if (i) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
            x0 = Math.min(x0, P[i][0]); x1 = Math.max(x1, P[i][0]); y0 = Math.min(y0, P[i][1]); y1 = Math.max(y1, P[i][1]);
        }
        const w = x1 - x0, h = y1 - y0, diag = Math.hypot(w, h);
        if (L < 40 || diag < 25) return null;
        const A = P[0], Z = P[n - 1], dx = Z[0] - A[0], dy = Z[1] - A[1], chord = Math.hypot(dx, dy);
        // A straight line: the points stay close to the chord
        if (chord > 0.88 * L) {
            let dev = 0;
            for (const q of P) dev = Math.max(dev, Math.abs((q[0] - A[0]) * dy - (q[1] - A[1]) * dx) / (chord || 1));
            if (dev <= Math.max(4, 0.06 * chord)) return { k: "line", pts: [A, Z] };
        }
        const closed = chord < 0.22 * L && L > 70;
        if (closed) {
            const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = w / 2, b = h / 2;
            if (a > 10 && b > 10) {
                let eE = 0, eR = 0;
                for (const q of P) {
                    eE += Math.abs(Math.hypot((q[0] - cx) / a, (q[1] - cy) / b) - 1);
                    eR += Math.min(Math.abs(q[0] - x0), Math.abs(q[0] - x1), Math.abs(q[1] - y0), Math.abs(q[1] - y1)) / Math.min(a, b);
                }
                eE /= n; eR /= n;
                if (eE < 0.13 && eE <= eR) {
                    const circle = Math.abs(a - b) < 0.14 * Math.max(a, b), r = (a + b) / 2, pts = [];
                    for (let i = 0; i <= 72; i++) { const t = (i / 72) * Math.PI * 2; pts.push([cx + (circle ? r : a) * Math.cos(t), cy + (circle ? r : b) * Math.sin(t)]); }
                    return { k: circle ? "circle" : "ellipse", pts };
                }
                if (eR < 0.12) return { k: "rectangle", pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] };
            }
            // Any other closed shape with a few corners: straight edges
            // (a closed path has no useful chord, so cut it at the point farthest from the start and simplify the two halves)
            let far = 0, fd = -1;
            P.forEach((q, i) => { const d = Math.hypot(q[0] - A[0], q[1] - A[1]); if (d > fd) { fd = d; far = i; } });
            let V = inkSimplify(P.slice(0, far + 1), 0.07 * diag).concat(inkSimplify(P.slice(far), 0.07 * diag).slice(1));
            if (V.length > 3 && Math.hypot(V[0][0] - V[V.length - 1][0], V[0][1] - V[V.length - 1][1]) < 0.15 * diag) V = V.slice(0, -1);
            if (V.length >= 3 && V.length <= 6) return { k: V.length === 3 ? "triangle" : "polygon", pts: V.concat([V[0]]) };
            return null;
        }
        // An arrow: a long stroke, then a short turn back for the head
        const V = inkSimplify(P, 0.06 * diag);
        if (V.length >= 3 && V.length <= 5) {
            const B = V[1], shaft = Math.hypot(B[0] - V[0][0], B[1] - V[0][1]);
            const rest = V.slice(2).reduce((s, q, i) => s + Math.hypot(q[0] - (i ? V[i + 1][0] : B[0]), q[1] - (i ? V[i + 1][1] : B[1])), 0);
            const C = V[2], bc = Math.hypot(C[0] - B[0], C[1] - B[1]);
            if (shaft >= 0.55 * L && rest <= 0.6 * shaft && bc > 6) {
                const ux = (V[0][0] - B[0]) / shaft, uy = (V[0][1] - B[1]) / shaft;
                const cos = ((C[0] - B[0]) * ux + (C[1] - B[1]) * uy) / bc;
                if (cos > 0.25 && cos < 0.97) {
                    const hl = Math.min(0.3 * shaft, Math.max(14, bc)), th = (28 * Math.PI) / 180, rot = (t) => [B[0] + hl * (ux * Math.cos(t) - uy * Math.sin(t)), B[1] + hl * (ux * Math.sin(t) + uy * Math.cos(t))];
                    return { k: "arrow", pts: [V[0], B, rot(th), B, rot(-th)] };
                }
            }
        }
        return null;
    }
    // Rotate lines of writing level. sel: strokes in the box you drew round. Returns [{ from, to }] (strokes before and after).
    function inkLevel(sel, topOf, headAtY, boxW) {
        const page = (s) => { const t = topOf(s.h); return s.pts.map((q) => [q[0] * boxW, t + q[1], q[2]]); };
        const items = sel.map((s) => { const P = page(s); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; P.forEach((q) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); return { s, P, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, h: y1 - y0 }; });
        items.sort((a, b) => a.cx - b.cx);
        const hs = items.map((i) => i.h).sort((a, b) => a - b), med = Math.max(14, hs[Math.floor(hs.length / 2)] || 0);
        const lines = [];
        // Left to right: a stroke joins the line it sits closest to, allowing for a slope (up to about 28 degrees) across the gap
        items.forEach((it) => {
            let best = null, bd = 1e9;
            lines.forEach((l) => { const last = l.list[l.list.length - 1], dy = Math.abs(it.cy - last.cy), lim = 0.9 * med + 0.55 * Math.min(it.cx - last.cx, 3 * med); if (dy <= lim && dy < bd) { bd = dy; best = l; } });
            if (best) best.list.push(it); else lines.push({ list: [it] });
        });
        const out = [];
        lines.forEach(({ list }) => {
            // The slope of the line through the strokes' centres (or through the points of a single long stroke)
            const pts = list.length > 1 ? list.map((i) => [i.cx, i.cy]) : list[0].P;
            const mx = pts.reduce((s, q) => s + q[0], 0) / pts.length, my = pts.reduce((s, q) => s + q[1], 0) / pts.length;
            let sxx = 0, sxy = 0;
            pts.forEach((q) => { sxx += (q[0] - mx) * (q[0] - mx); sxy += (q[0] - mx) * (q[1] - my); });
            if (sxx < 100) return;
            const ang = Math.atan(sxy / sxx);
            if (Math.abs(ang) < 0.007 || Math.abs(ang) > 0.5) return;
            const cs = Math.cos(-ang), sn = Math.sin(-ang);
            list.forEach((it) => {
                const R = it.P.map((q) => { const ddx = q[0] - mx, ddy = q[1] - my; return [mx + ddx * cs - ddy * sn, my + ddx * sn + ddy * cs, q[2]]; });
                const a = headAtY(R[0][1]);
                out.push({ from: it.s, to: Object.assign({}, it.s, { h: a.id, pts: R.map((q) => [Math.max(0, Math.min(1, q[0] / boxW)), q[1] - a.top, q[2]]) }) });
            });
        });
        return out;
    }

    // ── My cards, scratch pages and search across my notes ──
    // This is the reader's own writing, so it is kept encrypted like highlights.
    // A value that exists but cannot be opened (the page group got a new password)
    // is never overwritten: reads give nothing and writes stop with a message.
    async function encRead(k) {
        const raw = load(k, null);
        if (!raw) return null;
        if (!raw.iv || !raw.ct || !palKey) throw new Error("KEY");
        try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(raw.iv) }, palKey, b64(raw.ct)))); }
        catch (e) { throw new Error("KEY"); }
    }
    const encSafe = (k) => encRead(k).catch(() => null);
    async function encWrite(k, obj, empty) {
        if (empty) { safe(() => LS.removeItem(k)); return; }
        if (!palKey) throw new Error("KEY");
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, palKey, new TextEncoder().encode(JSON.stringify(obj)));
        save(k, { v: 1, iv: toB64(iv), ct: toB64(ct) });
    }
    let encQ = Promise.resolve();
    // Read, change and write one value, one at a time so two quick edits never overwrite each other
    const encUpdate = (k, fn, isEmpty) => {
        const job = encQ.then(async () => { const next = fn(await encRead(k)); await encWrite(k, next, isEmpty(next)); return next; });
        encQ = job.catch(() => {});
        return job.catch((e) => { if (window.__toast) window.__toast(e && e.message === "KEY" ? "That was saved under a different password, so it was left as it is." : "Could not save that."); return null; });
    };
    // ── Practice problems (a NeetCode book): tracker, re-solve schedule, approach notes, AI hints ──
    // The problems are the book's own chapters and its sections are the patterns, so nothing about them is copied
    // here. Progress is nc:<book> ({v, p: {slug: {t, due, s, d, r, l, g, n, ok}}}, plain: slugs are public folder
    // names anyway). Approach notes are your own writing, so ncnote:<book> is encrypted like highlights.
    const NC_BOOK = /^neetcode/;
    // The question bank's coding questions (/locked/questions/, src/qbank.js) use the same editor, hints and approach notes,
    // kept per question under the book name "questions"; their marks are the question bank's own
    const QB_BOOK = "questions";
    const ncPractice = (b) => NC_BOOK.test(String(b || "")) || b === QB_BOOK;
    // Where a problem's own page is: a NeetCode chapter, or the question bank's practice view
    const ncPage = (book, slug) => (book === QB_BOOK ? "/locked/" + QB_BOOK + "/#c=" + slug : "/locked/" + book + "/" + slug + "/");
    // Notes kept for one question bank answer live under /locked/questions/a/<id>/; the answer itself opens at #a=<id>
    const pageOf = (p) => { const m = /^\/locked\/questions\/a\/([0-9a-f]{10})\/$/.exec(String(p || "")); return m ? "/locked/" + QB_BOOK + "/#a=" + m[1] : p; };
    const ncKey = (b) => "nc:" + b, ncNoteKey = (b) => "ncnote:" + b;
    const NC_RES = { 1: "Not yet", 2: "With hints", 3: "Solved", 4: "Easy" };
    function ncRead(book) {
        const o = load(ncKey(book), null), p = {};
        const src = o && typeof o === "object" && o.p && typeof o.p === "object" && !Array.isArray(o.p) ? o.p : {};
        Object.keys(src).forEach((k) => {
            const x = src[k];
            if (!okSlug(k) || !x || !Number.isFinite(+x.t) || !Number.isFinite(+x.due)) return;
            p[k] = { t: +x.t, due: +x.due, s: +x.s || 0.4, d: +x.d || 5, r: Math.max(0, +x.r || 0), l: Math.max(0, +x.l || 0), g: Math.max(1, Math.min(4, +x.g || 3)), n: Math.max(1, Math.min(9999, +x.n || 1)), ok: Number.isFinite(+x.ok) ? +x.ok : 0 };
        });
        return { v: 1, p };
    }
    const lcUrl = (slug) => "https://leetcode.com/problems/" + slug.replace(/^\d+-/, "") + "/";
    function ncRecord(book, slug, g, now) {
        now = now || Date.now();
        const st = ncRead(book), prev = st.p[slug] || null;
        const plan = window.__fsrsPlan ? window.__fsrsPlan(prev, g, now) : { s: 1, d: 5, r: 1, l: 0, t: now, due: now + 864e5 };
        st.p[slug] = Object.assign(plan, { g, n: (prev ? prev.n : 0) + 1, ok: prev && prev.ok ? prev.ok : g >= 2 ? now : 0 });
        save(ncKey(book), st);
        return st.p[slug];
    }
    function ncForget(book, slug) { const st = ncRead(book); delete st.p[slug]; if (Object.keys(st.p).length) save(ncKey(book), st); else safe(() => LS.removeItem(ncKey(book))); }
    const ncWhen = (due, now) => { const d = Math.round((startOfDayL(due) - startOfDayL(now)) / 864e5); return d <= 0 ? "due today" : d === 1 ? "tomorrow" : d < 31 ? "in " + d + " days" : d < 365 ? "in " + Math.round(d / 30) + " months" : "in " + Math.round(d / 365) + " years"; };
    const startOfDayL = (t) => { const x = new Date(t); x.setHours(0, 0, 0, 0); return x.getTime(); };
    const ncDue = (x, now) => x && x.due <= now + 1 && startOfDayL(x.due) <= startOfDayL(now);
    window.__nc = {
        is: (book) => NC_BOOK.test(String(book || "")),
        read: ncRead, record: ncRecord, forget: ncForget, lcUrl,
        // The bar under a problem's title: LeetCode, how it went, the next re-solve, hints and your approach.
        // opt.practice (the question bank, which keeps its own marks): no re-solve rating, and opt.link (or none) in place of
        // LeetCode. Gives back {bar, ce} so the caller can open the editor.
        chapter(main, book, c, opt) {
            opt = opt || {};
            if (!(opt.practice ? book === QB_BOOK : NC_BOOK.test(book)) || !main || !c) return null;
            const h1 = main.querySelector("h1");
            const bar = document.createElement("div");
            bar.className = "nc-pbar";
            let ce = null;
            (h1 || main.firstChild) ? (h1 ? h1.after(bar) : main.prepend(bar)) : main.appendChild(bar);
            const draw = () => {
                const x = ncRead(book).p[c.slug], now = Date.now();
                const link = opt.practice ? (/^https:\/\/[^\s"'<>]+$/.test(String(opt.link || "")) ? opt.link : "") : lcUrl(c.slug);
                const linkName = /^https:\/\/(www\.)?leetcode\.com\//.test(link) ? "Open on LeetCode" : "Source";
                bar.innerHTML = `<div class="nc-pbar__row">${link ? `<a class="lib-tool" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${linkName}</a>` : ""}<button type="button" class="lib-tool" data-hint>Hint</button><button type="button" class="lib-tool" data-note aria-expanded="false">My approach</button></div>
${opt.practice ? "" : `<div class="nc-pbar__rate" role="group" aria-label="How did it go?"><span class="nc-pbar__q">${x ? `${esc(NC_RES[x.g])} last time · ${ncDue(x, now) ? "re-solve today" : "next " + ncWhen(x.due, now)}` : "How did it go?"}</span>${[1, 2, 3, 4].map((g) => `<button type="button" class="nc-r nc-r${g}" data-g="${g}">${NC_RES[g]}</button>`).join("")}</div>`}
<div class="nc-note" hidden><label class="ced__l" for="nc-a">Approach</label><textarea id="nc-a" rows="4" maxlength="4000" placeholder="The idea in your own words: pattern, key observation, edge cases"></textarea><div class="nc-note__row"><label>Time <input id="nc-tc" maxlength="40" placeholder="O(n)"></label><label>Space <input id="nc-sc" maxlength="40" placeholder="O(1)"></label></div><p class="nc-note__st" role="status" aria-live="polite"></p></div>`;
                if (ce && ce.btn) bar.querySelector(".nc-pbar__row").prepend(ce.btn);
            };
            draw();
            // A re-solve recorded on another device (through sync) or in another tab: show it, unless the approach box is open here
            const unw = opt.practice || !LS.watch ? null : LS.watch((k, remote) => { if (!bar.isConnected) { if (unw) unw(); return; } if (remote && k === ncKey(book) && !bar.contains(document.activeElement) && (!bar.querySelector(".nc-note") || bar.querySelector(".nc-note").hidden)) draw(); });
            ce = window.__ncCode ? window.__ncCode(main, book, c) : null;
            if (ce && ce.btn) bar.querySelector(".nc-pbar__row").prepend(ce.btn);
            let noteLoaded = false, tSave = 0;
            const note = () => bar.querySelector(".nc-note");
            const saveNote = () => {
                const a = bar.querySelector("#nc-a").value.slice(0, 4000), tc = bar.querySelector("#nc-tc").value.slice(0, 40), sc = bar.querySelector("#nc-sc").value.slice(0, 40);
                const st = bar.querySelector(".nc-note__st");
                return encUpdate(ncNoteKey(book), (doc) => {
                    const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
                    const pr = d[c.slug] && typeof d[c.slug].p === "string" ? d[c.slug].p : ""; // the problem you pasted (question bank) stays
                    if (a.trim() || tc.trim() || sc.trim() || pr.trim()) d[c.slug] = Object.assign({ a, tc, sc, at: Date.now() }, pr.trim() ? { p: pr } : {}); else delete d[c.slug];
                    return d;
                }, (d) => !Object.keys(d).length).then((r) => { if (st && r !== null) st.textContent = "Saved"; });
            };
            // The question bank gives only a question's name, so its practice view has a place (opt.details) to paste the
            // full problem. It is kept with the approach note (ncnote:<book>, field p), shown in the Question section, and so
            // read by ceProblem for the editor's AI help and the hints.
            const pd = opt.practice && opt.details && opt.details.nodeType === 1 ? opt.details : null;
            let tProb = 0;
            const saveProb = () => {
                tProb = 0;
                const ta = pd.querySelector("textarea"), pr = ta.value.slice(0, 6000), st = pd.querySelector(".nc-pd__st");
                return encUpdate(ncNoteKey(book), (doc) => {
                    const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
                    const o = d[c.slug] && typeof d[c.slug] === "object" ? d[c.slug] : {};
                    const nx = { a: String(o.a || ""), tc: String(o.tc || ""), sc: String(o.sc || ""), at: Date.now() };
                    if (pr.trim()) nx.p = pr;
                    if (nx.a.trim() || nx.tc.trim() || nx.sc.trim() || pr.trim()) d[c.slug] = nx; else delete d[c.slug];
                    return d;
                }, (d) => !Object.keys(d).length).then((r) => { if (st && r !== null) st.textContent = "Saved"; });
            };
            const showProb = (t) => {
                const box = pd.querySelector(".nc-pd__show"), has = !!String(t || "").trim();
                box.textContent = has ? String(t).trim() : "";
                box.hidden = !has;
                pd.querySelector(".nc-pd__btn").textContent = has ? "Edit the problem" : "Add the full problem";
                pd.querySelector(".nc-pd__why").hidden = has;
            };
            if (pd) {
                const id = "nc-pd-" + c.slug;
                pd.className = "nc-pd";
                pd.innerHTML = `<div class="nc-pd__show" hidden></div><div class="nc-pd__row"><button type="button" class="lib-tool nc-pd__btn" aria-expanded="false" aria-controls="${esc(id)}-ed">Add the full problem</button><span class="nc-pd__why">Paste the statement, examples and constraints, and the AI help and hints work from them instead of the name alone.</span></div><div class="nc-pd__ed" id="${esc(id)}-ed" hidden><label class="ced__l" for="${esc(id)}">The full problem</label><textarea id="${esc(id)}" rows="9" maxlength="6000" spellcheck="false" placeholder="Paste the problem here: the statement, the examples with their input and output, and the constraints"></textarea><p class="nc-pd__st" role="status" aria-live="polite"></p></div>`;
                (async () => {
                    let doc = null;
                    try { doc = await encRead(ncNoteKey(book)); } catch (er) { pd.querySelector("textarea").disabled = true; pd.querySelector(".nc-pd__st").textContent = "Your notes for this question were saved under a different password, so they can't be opened here."; return; }
                    const mine = doc && doc[c.slug] && typeof doc[c.slug].p === "string" ? doc[c.slug].p : "";
                    if (mine && !pd.querySelector("textarea").value) { pd.querySelector("textarea").value = mine; showProb(mine); }
                })();
                pd.addEventListener("input", (e) => {
                    if (e.target.tagName !== "TEXTAREA") return;
                    pd.querySelector(".nc-pd__st").textContent = "";
                    showProb(e.target.value);
                    pd.querySelector(".nc-pd__show").hidden = true; // shown again when the box closes
                    clearTimeout(tProb); tProb = setTimeout(saveProb, 600);
                });
                pd.addEventListener("click", (e) => {
                    const b = e.target.closest(".nc-pd__btn");
                    if (!b) return;
                    const ed = pd.querySelector(".nc-pd__ed"), on = ed.hidden, ta = pd.querySelector("textarea");
                    ed.hidden = !on; b.setAttribute("aria-expanded", String(on));
                    showProb(ta.value);
                    if (on) { pd.querySelector(".nc-pd__show").hidden = true; b.textContent = "Done"; ta.focus({ preventScroll: true }); }
                    else if (tProb) { clearTimeout(tProb); saveProb(); }
                });
                (window.__saving = window.__saving || []).push(() => (tProb ? (clearTimeout(tProb), saveProb()) : null));
            }
            // What the Hint button sends: the problem as the page gives it, and which problem it is when that is only a name
            const lcHere = () => lcSlugOf(opt.practice ? opt.link : lcUrl(c.slug));
            const probText = () => { const p = ceProblem(main); return p + (cePasted(main) ? "" : ceShort(p, lcHere(), true)); };
            bar.addEventListener("input", (e) => { if (!e.target.closest(".nc-note")) return; const st = bar.querySelector(".nc-note__st"); if (st) st.textContent = ""; clearTimeout(tSave); tSave = setTimeout(saveNote, 600); });
            (window.__saving = window.__saving || []).push(() => (tSave ? (clearTimeout(tSave), tSave = 0, saveNote()) : null)); // the update banner saves a note being typed
            bar.addEventListener("click", async (e) => {
                const b = e.target.closest("button");
                if (!b) return;
                if (b.dataset.g) {
                    const x = ncRecord(book, c.slug, +b.dataset.g);
                    const open = !note().hidden, vals = open ? ["#nc-a", "#nc-tc", "#nc-sc"].map((s) => bar.querySelector(s).value) : null;
                    draw();
                    if (open) { note().hidden = false; bar.querySelector("[data-note]").setAttribute("aria-expanded", "true"); ["#nc-a", "#nc-tc", "#nc-sc"].forEach((s, i) => { bar.querySelector(s).value = vals[i]; }); }
                    if (window.__toast) window.__toast(NC_RES[x.g] + ". You'll see it again " + ncWhen(x.due, Date.now()) + ".");
                } else if (b.hasAttribute("data-hint")) {
                    if (window.__askHint) window.__askHint(c.title, b, probText());
                } else if (b.hasAttribute("data-note")) {
                    const n = note(), on = n.hidden;
                    n.hidden = !on; b.setAttribute("aria-expanded", String(on));
                    if (on && !noteLoaded) {
                        noteLoaded = true;
                        let doc = null, bad = false;
                        try { doc = await encRead(ncNoteKey(book)); } catch (er) { bad = true; }
                        const mine = doc && doc[c.slug];
                        if (mine) { bar.querySelector("#nc-a").value = String(mine.a || ""); bar.querySelector("#nc-tc").value = String(mine.tc || ""); bar.querySelector("#nc-sc").value = String(mine.sc || ""); }
                        if (bad) { n.querySelectorAll("textarea, input").forEach((x) => { x.disabled = true; }); n.querySelector(".nc-note__st").textContent = "Your notes for this book were saved under a different password, so they can't be opened here."; }
                    }
                    if (on) bar.querySelector("#nc-a").focus({ preventScroll: true });
                }
            });
            return { bar, ce };
        },
        // How much is due, for the library card and the tab bar
        due: (book) => { const p = ncRead(book).p, now = Date.now(); return Object.values(p).filter((x) => ncDue(x, now)).length; },
    };
    // A finished mock on a problem page counts as an attempt
    window.__ncMock = (url, res) => {
        const m = String(url || "").match(/^\/locked\/([a-z0-9-]+)\/([a-z0-9-]+)\/$/);
        const g = { solved: 3, hints: 2, no: 1 }[res];
        if (!m || !g || !NC_BOOK.test(m[1])) return null;
        return ncRecord(m[1], m[2], g);
    };
    // ── Code editor on practice problem pages (NeetCode books) ──
    // CodeMirror 6 (src/vendor/codemirror/cm.js, loaded only when the editor opens). Solutions are kept per problem in
    // ncode:<book>:<slug>, encrypted like highlights: {v, act, tabs: [{id, lang, name, code, t}]}. One tab per solution,
    // any language, up to CE_MAX tabs. An assistant beside it uses the same AI keys as Ask AI and sends only the problem's
    // question and the code. Landscape: docked on the right (html.ce-on, body margin like the two-pane view).
    // Portrait and phones: full screen with Problem / Code / Assistant views. A plain text box ("Write" mode) is there for
    // handwriting input, which writes into ordinary text fields most reliably.
    const CE_LANGS = {
        python: { name: "Python", ext: "py", unit: "    ", c: "#", start: "class Solution:\n    def solve(self):\n        " },
        java: { name: "Java", ext: "java", unit: "    ", c: "//", start: "class Solution {\n    public void solve() {\n        \n    }\n}\n" },
        go: { name: "Go", ext: "go", unit: "\t", c: "//", start: "func solve() {\n\t\n}\n" },
        rust: { name: "Rust", ext: "rs", unit: "    ", c: "//", start: "impl Solution {\n    pub fn solve() {\n        \n    }\n}\n" },
        javascript: { name: "JavaScript", ext: "js", unit: "  ", c: "//", start: "function solve() {\n  \n}\n" },
        typescript: { name: "TypeScript", ext: "ts", unit: "  ", c: "//", start: "function solve(): void {\n  \n}\n" },
    };
    const CE_KW = {
        python: "def class return if elif else for while in not and or is None True False import from as with try except finally raise lambda yield pass break continue global nonlocal self len range enumerate zip sorted reversed min max sum abs list dict set tuple str int float bool heapq heappush heappop heapify collections defaultdict Counter deque bisect bisect_left bisect_right math inf append pop popleft appendleft extend items keys values get setdefault",
        java: "public private protected static final class interface extends implements return if else for while do switch case break continue new null true false int long double boolean char String void this super try catch finally throw throws List ArrayList LinkedList Map HashMap TreeMap Set HashSet TreeSet Deque ArrayDeque Queue PriorityQueue Stack Arrays Collections Integer Long Character Math length size add get put remove contains containsKey getOrDefault isEmpty peek poll offer push pop",
        go: "func package import return if else for range switch case break continue var const type struct interface map chan go defer nil true false int int64 float64 string bool byte rune len cap append make new copy delete panic sort strings strconv math",
        rust: "fn let mut pub impl struct enum trait use mod return if else for while loop in match break continue as ref self Self Some None Ok Err true false i32 i64 u32 u64 usize f64 bool char String str Vec HashMap HashSet BTreeMap VecDeque BinaryHeap Option Result len push pop insert remove contains_key get iter into_iter collect unwrap clone",
        javascript: "function return if else for while do switch case break continue const let var new null undefined true false this class extends of in typeof instanceof try catch finally throw Map Set Array Object Math length push pop shift unshift slice splice indexOf includes has get set delete sort map filter reduce forEach Infinity",
        typescript: "function return if else for while do switch case break continue const let var new null undefined true false this class extends implements interface type of in typeof instanceof try catch finally throw number string boolean void any unknown never Map Set Array Record Math length push pop shift unshift slice splice indexOf includes has get set delete sort map filter reduce forEach Infinity",
    };
    // Colours for the Write box (a plain textarea for S Pen handwriting, with a coloured copy of the code drawn behind it).
    // A small scanner per language: comments, strings, numbers, keywords, constants, types, function names, properties,
    // operators. k: keyword, c: constant, t: type, f: function, p: property, s: string, n: number, m: comment, o: operator,
    // v: self/this, d: decorator. CodeMirror does the full job in the normal editor; this only has to look right.
    const ceSet = (s) => new Set(s.split(" "));
    const CE_TOK = (() => {
        const js = "async await break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new of return static super switch throw try typeof var void while with yield";
        const L = {
            python: { kw: "and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield", c: "True False None", t: "int float str bool list dict set tuple object bytes frozenset complex type", v: "self cls", def: "def class", cls: "class", com: "#", tri: 1, dec: 1 },
            java: { kw: "abstract assert break case catch class continue default do else enum extends final finally for if implements import instanceof interface native new package private protected public record return static super switch synchronized throw throws transient try var void volatile while yield", c: "true false null", t: "int long double float boolean char byte short", v: "this", def: "class interface enum record", cls: "class interface enum record new", com: "//", blk: 1, ch: 1, dec: 1 },
            go: { kw: "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var", c: "true false nil iota", t: "int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 uintptr float32 float64 complex64 complex128 string bool byte rune error any", v: "", def: "func", cls: "type struct", com: "//", blk: 1, raw: 1 },
            rust: { kw: "as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return static struct super trait type unsafe use where while", c: "true false Some None Ok Err", t: "i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Result Box", v: "self Self", def: "fn", cls: "struct enum trait impl type", com: "//", blk: 1, ch: 1, mac: 1 },
            javascript: { kw: js, c: "true false null undefined NaN Infinity", t: "", v: "this", def: "function", cls: "class new extends", com: "//", blk: 1, tpl: 1 },
            typescript: { kw: js + " abstract as declare enum implements interface keyof namespace private protected public readonly type infer is satisfies", c: "true false null undefined NaN Infinity", t: "number string boolean any unknown never object bigint symbol", v: "this", def: "function", cls: "class new extends implements interface type enum", com: "//", blk: 1, tpl: 1, dec: 1 },
        };
        const out = {};
        for (const k of Object.keys(L)) {
            const l = L[k], parts = [];
            parts.push(l.com === "#" ? "#[^\\n]*" : "\\/\\/[^\\n]*");
            if (l.blk) parts.push("\\/\\*[\\s\\S]*?(?:\\*\\/|$)");
            if (l.tri) parts.push("[rRbBuUfF]{0,2}(?:\"\"\"[\\s\\S]*?(?:\"\"\"|$)|'''[\\s\\S]*?(?:'''|$))");
            parts.push((l.tri ? "[rRbBuUfF]{0,2}" : "") + "\"(?:[^\"\\\\\\n]|\\\\.)*\"?");
            if (l.ch) parts.push("'(?:\\\\[^'\\n]{1,8}|[^'\\\\\\n])'"); // a char literal; a lone ' (a Rust lifetime) stays plain
            else parts.push((l.tri ? "[rRbBuUfF]{0,2}" : "") + "'(?:[^'\\\\\\n]|\\\\.)*'?");
            if (l.tpl || l.raw) parts.push("`(?:[^`\\\\]|\\\\[\\s\\S])*`?");
            parts.push("\\b0[xXbBoO][0-9a-fA-F_]+[a-zA-Z0-9]*|\\b\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?[a-zA-Z0-9]*|\\.\\d[\\d_]*");
            if (l.dec) parts.push("@[A-Za-z_][\\w.]*");
            parts.push("[A-Za-z_$][\\w$]*" + (l.mac ? "(?:!(?=[(\\[{]))?" : ""));
            parts.push("[-+*/%=<>!&|^~?:]+|[()[\\]{}.,;]");
            out[k] = { re: parts.join("|"), kw: ceSet(l.kw), c: ceSet(l.c), t: ceSet(l.t), v: ceSet(l.v), def: ceSet(l.def), cls: ceSet(l.cls), com: l.com };
        }
        return out;
    })();
    const ceTok = (code, lang) => {
        const L = CE_TOK[lang] || CE_TOK.python, re = new RegExp(L.re, "g"), seg = [];
        let at = 0, m, prev = "", prevSig = "";
        const callRe = /[ \t]*\(/y;
        const put = (cls, s) => { if (s) seg.push([cls, s]); };
        while ((m = re.exec(code))) {
            const s = m[0];
            if (!s) { re.lastIndex++; continue; }
            put("", code.slice(at, m.index));
            at = m.index + s.length;
            const c0 = s[0];
            let cls = "";
            if (s.startsWith(L.com) || (s.startsWith("/*") && L.com === "//")) cls = "m";
            else if (/^[rRbBuUfF]{0,2}["'`]/.test(s) && !/^[A-Za-z_$][\w$]*$/.test(s)) cls = "s";
            else if (/^\.?\d/.test(s)) cls = "n";
            else if (c0 === "@") cls = "d";
            else if (/^[A-Za-z_$]/.test(s)) {
                const w = s.replace(/!$/, "");
                callRe.lastIndex = at;
                const call = callRe.test(code);
                if (s.endsWith("!")) cls = "f"; // a Rust macro
                else if (L.kw.has(w)) cls = "k";
                else if (L.c.has(w)) cls = "c";
                else if (L.v.has(w)) cls = "v";
                else if (L.cls.has(prevSig) || L.t.has(w)) cls = "t";
                else if (L.def.has(prevSig)) cls = "f";
                else if (prev === ".") cls = call ? "f" : "p";
                else if (call) cls = "f";
                else if (/^[A-Z][a-z0-9]/.test(w) && lang !== "python") cls = "t";
                else if (/^[A-Z]/.test(w) && lang === "python" && /[a-z]/.test(w)) cls = "t";
            } else cls = "o";
            put(cls, s);
            prev = s;
            if (cls !== "m") prevSig = /^[A-Za-z_$]/.test(s) ? s : "";
        }
        put("", code.slice(at));
        return seg;
    };
    const CE_MAX = 12, CE_CODE_MAX = 200000;
    const ceKey = (book, slug) => "ncode:" + book + ":" + slug;
    const ceId = () => "t" + (Math.random().toString(36).slice(2) + "0000000").slice(0, 7);
    const ceClean = (doc) => {
        const d = doc && typeof doc === "object" && !Array.isArray(doc) ? doc : {};
        const seen = new Set();
        const tabs = (Array.isArray(d.tabs) ? d.tabs : []).filter((t) => t && typeof t.id === "string" && /^[a-z0-9]{3,16}$/.test(t.id) && !seen.has(t.id) && seen.add(t.id)).slice(0, CE_MAX)
            .map((t) => ({ id: t.id, lang: CE_LANGS[t.lang] ? t.lang : "python", name: String(t.name || "").replace(/\s+/g, " ").trim().slice(0, 40), code: String(t.code == null ? "" : t.code).slice(0, CE_CODE_MAX), t: +t.t || 0 }));
        return { v: 1, act: tabs.some((t) => t.id === d.act) ? d.act : tabs[0] ? tabs[0].id : "", tabs };
    };
    // Code as it comes from a paste or handwriting: Windows line ends, no-break and zero-width spaces, curly quotes
    const ceNorm = (t) => String(t).replace(/\r\n?/g, "\n").replace(/[   ]/g, " ").replace(/[​-‍﻿]/g, "").replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, "\"");
    let cmLoading = null;
    const cmLoad = () => {
        if (window.CM && window.CM.EditorView) return Promise.resolve(window.CM);
        return cmLoading || (cmLoading = new Promise((ok, no) => {
            const s = document.createElement("script");
            s.src = "/vendor/codemirror/cm.js";
            s.onload = () => (window.CM ? ok(window.CM) : no(new Error("cm")));
            s.onerror = () => { cmLoading = null; no(new Error("cm")); };
            document.head.appendChild(s);
        }));
    };
    // The problem's own words for the assistant: the Question part if the page has one, else the start of the page
    const ceProblem = (main) => {
        if (!main) return "";
        const c = main.cloneNode(true);
        c.querySelectorAll(".nc-pbar, .mock-bar, .hl-ai, .hl-cm, .hl-slot, .ce-pins, .heading-anchor, script, style, button, .ce-open, .nc-pd__row, .nc-pd__ed").forEach((x) => x.remove());
        const hs = [...c.querySelectorAll("h2, h3")];
        const q = hs.find((h) => /^(question|problem|description|statement)\b/i.test(h.textContent.trim()));
        let text = "";
        if (q) { const lvl = +q.tagName[1]; for (let n = q.nextElementSibling; n && !(/^H[1-6]$/.test(n.tagName) && +n.tagName[1] <= lvl && !/^(example|constraint)/i.test(n.textContent.trim())); n = n.nextElementSibling) { if (/^H[1-6]$/.test(n.tagName) && /^(solution|approach|my |answer|code|notes?)\b/i.test(n.textContent.trim())) break; text += n.textContent + "\n"; } }
        if (!text.trim()) { const first = c.querySelector("h2"); let t = ""; for (let n = c.firstElementChild; n && n !== first; n = n.nextElementSibling) t += n.textContent + "\n"; text = t || c.textContent; }
        return text.replace(/\n{3,}/g, "\n\n").trim().slice(0, 4000);
    };
    // A page that gives only the problem's name (the question bank's practice view, before you paste the full problem):
    // the AI is told which problem it is and to work from its usual full version, and (unless quiet: a line hint, a
    // follow-up) to say first what it assumes, so a wrong guess shows at once. lc: the LeetCode slug, when there is one.
    const CE_SHORT = 500;
    const ceShort = (prob, lc, quiet) => {
        if (String(prob || "").length >= CE_SHORT) return "";
        const name = /^[a-z0-9-]{1,100}$/.test(String(lc || "")) ? lc : "";
        return `\nThe problem text above is only a short summary${name ? `. It is the LeetCode problem "${name}" (https://leetcode.com/problems/${name}/)` : ""}. Work from the standard full version of this problem as it is usually given in interviews: its usual input and output, examples and constraints.`
            + (quiet ? " Do not restate it." : " Begin with one short sentence naming the problem and the input and output you are assuming, so I can correct you. If you do not recognise the problem, say so plainly and ask me to paste the full problem (statement, examples, constraints) instead of guessing.");
    };
    // The full problem pasted on a question bank practice page: once it is there, the problem is no longer just a name
    const cePasted = (main) => { const b = main && main.querySelector(".nc-pd__show"); return !!(b && b.textContent.trim()); };
    const lcSlugOf = (url) => (String(url || "").match(/^https:\/\/(?:www\.)?leetcode\.com\/problems\/([a-z0-9-]+)/) || [])[1] || "";
    const ceLines = (code, from, to) => code.split("\n").map((l, i) => i + 1 + "| " + l).slice(from || 0, to || undefined).join("\n");
    const CE_STYLE = "Reply in plain language, short and friendly, like a patient tutor. Put code in fenced code blocks. Use **bold** for a key term when it helps. No headings, and do not use dashes as punctuation.";
    // Said before every task: being right matters more than being quick or sounding sure
    const CE_RULES = (L) => `Rules for every answer: be correct above all. Read my code exactly as written, using the line numbers given, and never assume code that is not there. Before you state that something works or fails, check it against the problem's examples and constraints in your head. Answer in ${L} only. If something is unclear or you are not sure, say so in one short sentence instead of guessing.`;
    // What each assistant button asks. code: whole code with line numbers; line: the cursor's line
    const CE_TASKS = {
        approach: { label: "Approach", ask: (x) => `Suggest how to approach this problem, building on what my code already does (if anything). Give the pattern or data structure as a hint and the key observation as a question or pointer, then two or three short numbered steps in words. Do not write the solution code.` },
        next: { label: "Next line", inline: 1, ask: (x) => (x.blank ? `I am on line ${x.line}, which is still empty: it is where I will write my next line${x.prev ? ", after line " + x.prev : ", the first line of code"}${x.after ? " and before line " + x.after : ""}. Give a hint for only the line I should write here, on line ${x.line}.` : `I am on line ${x.line}. Give a hint for only the NEXT line I should write after line ${x.line}.`) + ` If one of my lines just above it is a wrong or half-written try at that same line, it should take that line's place. Reply in exactly this form, as plain text with no code fences and no other text:\nHINT: what the next line should do, in one or two sentences, without code.\nLINE: the single line of ${x.L} code itself, with the indentation it needs.\nREPLACES: the number of my line that this line should take the place of, only if that line is a wrong or half-written try at it; otherwise none.\nWHY: if it replaces a line, one short sentence on what was wrong with mine; otherwise none.` },
        line: { label: "Explain line", inline: 1, ask: (x) => `Explain what line ${x.line} does (\`${x.lineText.trim().slice(0, 200)}\`) in one or two sentences, and say in one more sentence if it looks wrong or has an edge case problem, as a hint.` },
        walk: { label: "Explain my code", ask: (x) => `Walk through my code line by line, briefly: one short sentence per meaningful line or small block, written as "Line N: ...". Then trace the first example from the problem through it in two or three sentences, saying what it returns. Point out any line that looks wrong as a hint, without rewriting the code.` },
        cx: { label: "Complexity", ask: (x) => `Give the time and space complexity of the code in the editor (not of the best solution), each as Big O with a one sentence reason that points at the lines responsible. Then say in one sentence whether a better complexity is possible, as a hint, without code.` },
        review: { label: "Check my code", ask: (x) => `Check my code for bugs and missed edge cases (empty input, one element, duplicates, negatives, overflow, off by one). First trace the problem's examples through it. List only real problems, up to four, as hints that name the line, without writing the fix. If it is correct, say so plainly, and suggest one tricky test case to try by hand.` },
        answer: { label: "Show solution", ask: (x) => `Give a clean, correct ${x.L} solution with short comments, then its time and space complexity. Keep my approach if it can work. Before you answer, check the solution against every example in the problem; then in one sentence say what it returns for the first example.` },
    };
    // A next-line answer: HINT, LINE, REPLACES and WHY, however the AI marks them up (bold or heading labels, with or
    // without a colon, the line on the same row, in backticks or in a fenced block). The line keeps its indentation.
    const NEXT_LAB = /^[\s>#*_]*(HINT|LINE|REPLACES|WHY)[*_]*\s*(?:[:\-][*_]*[ \t]?|[*_]*\s*$)(.*)$/i;
    const ceParseNext = (t) => {
        const L = String(t || "").replace(/\r/g, "").replace(/[ \t]+(LINE|REPLACES|WHY):/g, "\n$1:").split("\n"), sec = {}, fences = [], pre = [];
        let at = null, fence = "", fl = null;
        const open = (s) => { const f = s.match(/^\s*(`{3,}|~{3,})/); if (!f) return false; fence = f[1]; fl = []; fences.push(fl); if (at) at.code.push(fl); return true; };
        for (const s of L) {
            if (fence) { const x = s.trim(); if (x.startsWith(fence) && !x.slice(fence.length).trim()) { fence = ""; fl = null; } else fl.push(s); continue; }
            if (open(s)) continue;
            const m = s.match(NEXT_LAB);
            if (m) { at = sec[m[1].toUpperCase()] = { text: [], code: [] }; if (!open(m[2])) at.text.push(m[2]); continue; }
            (at ? at.text : pre).push(s);
        }
        const unq = (s) => { const m = String(s).match(/^\s*`+([^`]+)`+\s*[.,;]?\s*$/); return (m ? m[1] : String(s)).replace(/\s+$/, ""); };
        const first = (l) => (l || []).find((x) => x.trim()) || "";
        let line = "";
        const ls = sec.LINE;
        if (ls) { const tx = ls.text.find((x) => x.trim()); line = tx != null ? unq(tx) : first(ls.code[0]); }
        if (!line.trim()) line = fences.length ? first(fences[0]) : "";
        if (/^\s*\d+\s?\|/.test(line)) line = line.replace(/^\s*\d+\s?\| ?/, ""); // a line number copied from my code
        if (/^\s*(none|n\/a)\.?\s*$/i.test(line)) line = "";
        const words = (o) => (o ? o.text.join("\n").replace(/^\s*[*_]+\s*|\s*[*_]+\s*$/g, "").trim() : "");
        const hint = (sec.HINT ? words(sec.HINT) : pre.join("\n").trim()) || "";
        const rm = words(sec.REPLACES).match(/\d+/), why = words(sec.WHY);
        return { hint, line: line.replace(/\s+$/, ""), rp: rm && !/^\s*(none|no\b)/i.test(words(sec.REPLACES)) ? +rm[0] : 0, why: /^(none|n\/a|-)?\.?$/i.test(why) ? "" : why };
    };

    // Saved AI chats per problem: ncchat:<book>:<slug>, encrypted like highlights:
    // {v, ch: {tab: [{id, ts, r: "q"|"a", t, by, sub, x, lang} | {id, ts, del}]}, pins: [{id, ts, t, c, from} | {id, ts, del}]}.
    // Lists of records with ids, so sync joins two devices' messages instead of keeping one side. A removed one is kept as
    // {id, ts, del} so another device's copy does not bring it back.
    const CHAT_TABS = ["approach", "next", "line", "walk", "cx", "review", "answer", "ask"];
    const PIN_TEXT_MAX = 12000, PIN_NAMES = ["Yellow", "Green", "Blue", "Pink", "Purple"];
    const CHAT_EMPTY = {
        approach: "The approach as a hint: the pattern and the key idea, not the code.",
        next: "A hint for the line after the one your cursor is on. The line itself stays hidden until you ask for it.",
        line: "What the line your cursor is on does, and whether it has a problem.",
        walk: "Your code explained line by line, with the first example traced through it.",
        cx: "The time and space complexity of your code, and whether it can be better.",
        review: "Bugs and missed edge cases in your code, as hints.",
        answer: "A full, correct solution. Trying a hint first usually sticks better.",
        ask: "Ask anything about this problem or your code. Everything here is one conversation, so you can follow up.",
    };
    const chatKeyOf = (b, s2) => "ncchat:" + b + ":" + s2;
    // Notes on the problem page are grouped by the chat they came from ("code" is your own code, added from the editor)
    const PIN_GROUPS = ["approach", "next", "line", "walk", "cx", "review", "answer", "ask", "code"];
    const pinGroupName = (k) => ({ approach: "Approach", next: "Next line", line: "Explain line", walk: "Explain my code", cx: "Complexity", review: "Check my code", answer: "Solution", ask: "Questions", code: "My code" })[k] || "AI help";
    const CHAT_ID = /^[a-z0-9]{4,20}$/;
    const chatMsg = (m) => {
        if (!m || typeof m !== "object" || typeof m.id !== "string" || !CHAT_ID.test(m.id)) return null;
        if (m.del) return { id: m.id, ts: +m.ts || 0, del: 1 };
        if ((m.r !== "q" && m.r !== "a") || typeof m.t !== "string") return null;
        const o = { id: m.id, ts: +m.ts || 0, r: m.r, t: m.t.slice(0, 16000) };
        if (m.by) o.by = String(m.by).slice(0, 80);
        if (m.sub) o.sub = String(m.sub).slice(0, 80);
        if (typeof m.x === "string" && m.x) { o.x = m.x.slice(0, 400); o.lang = m.lang in CE_LANGS ? m.lang : ""; if (+m.rp >= 1 && typeof m.rt === "string") { o.rp = Math.floor(+m.rp); o.rt = m.rt.slice(0, 400); if (typeof m.wy === "string" && m.wy) o.wy = m.wy.slice(0, 400); } }
        return o;
    };
    const chatPin = (p) => {
        if (!p || typeof p !== "object" || typeof p.id !== "string" || !CHAT_ID.test(p.id)) return null;
        if (p.del) return { id: p.id, ts: +p.ts || 0, del: 1 };
        if (typeof p.t !== "string" || !p.t.trim()) return null;
        return { id: p.id, ts: +p.ts || 0, t: p.t.slice(0, PIN_TEXT_MAX), c: [1, 2, 3, 4, 5].includes(+p.c) ? +p.c : 1, k: PIN_GROUPS.includes(p.k) ? p.k : "ask" };
    };
    const chatUniq = (arr, f) => { const m = new Map(); (Array.isArray(arr) ? arr : []).map(f).filter(Boolean).forEach((x) => { const o = m.get(x.id); if (!o || x.ts >= o.ts) m.set(x.id, x); }); return [...m.values()].sort((a, b) => a.ts - b.ts); };
    const chatClean = (d) => {
        const out = { v: 1, ch: {}, pins: [] };
        if (!d || typeof d !== "object" || Array.isArray(d)) return out;
        const ch = d.ch && typeof d.ch === "object" ? d.ch : {};
        CHAT_TABS.forEach((k) => { const l = chatUniq(ch[k], chatMsg); if (l.length) out.ch[k] = l; });
        out.pins = chatUniq(d.pins, chatPin);
        return out;
    };
    // Nothing you kept is ever dropped: every message and every note stays until you delete it. Only the markers of
    // deleted ones past the newest 500 are forgotten (they only stop another device bringing a deleted one back)
    const chatTrim = (x) => {
        const cut = (l) => { const dead = l.filter((m) => m.del); return dead.length <= 500 ? l : l.filter((m) => !m.del || dead.indexOf(m) >= dead.length - 500); };
        Object.keys(x.ch).forEach((k) => { x.ch[k] = cut(x.ch[k]); });
        x.pins = cut(x.pins);
        return x;
    };
    const chatLive = (x, k) => (x.ch[k] || []).filter((m) => !m.del);
    // Ask AI chats in the reader, per page: aichat:<page>, encrypted like highlights: {v, m: [{id, ts, cv, cq, r: "q"|"a", t, by, k}
    // | {id, ts, del}]}. One flat list of messages with ids, so sync joins two devices' messages. cv names a conversation (a hash
    // of the text asked about), cq is that text. Never trimmed: a message goes only when you delete its chat.
    const aiChatKey = (p) => "aichat:" + hlPath(p);
    const AIC_ID = /^[a-z0-9]{4,24}$/;
    const aicMsg = (m) => {
        if (!m || typeof m !== "object" || typeof m.id !== "string" || !AIC_ID.test(m.id)) return null;
        if (m.del) return { id: m.id, ts: +m.ts || 0, del: 1 };
        if ((m.r !== "q" && m.r !== "a") || typeof m.t !== "string" || typeof m.cv !== "string" || !/^[a-z0-9]{1,16}$/.test(m.cv)) return null;
        const o = { id: m.id, ts: +m.ts || 0, cv: m.cv, cq: String(m.cq || "").slice(0, 1500), r: m.r, t: m.t.slice(0, 20000) };
        if (m.by) o.by = String(m.by).slice(0, 80);
        if (m.k && /^[a-z]{1,12}$/.test(m.k)) o.k = m.k;
        return o;
    };
    const aicClean = (d) => ({ v: 1, m: chatUniq(d && typeof d === "object" && Array.isArray(d.m) ? d.m : [], aicMsg) });
    const aicTrim = (x) => { const dead = x.m.filter((m) => m.del); if (dead.length > 500) x.m = x.m.filter((m) => !m.del || dead.indexOf(m) >= dead.length - 500); return x; };
    const aicEmpty = (x) => !x.m.some((m) => !m.del);
    const aicCv = (t) => { let h = 2166136261; const s2 = String(t || "").replace(/\s+/g, " ").trim().toLowerCase(); for (let i = 0; i < s2.length; i++) { h ^= s2.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
    const aicId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const chatEmpty = (x) => !Object.keys(x.ch).some((k) => x.ch[k].some((m) => !m.del)) && !x.pins.some((p) => !p.del);
    // One block of an answer back as Markdown, so a part added to the page keeps its lists and code
    // A note added to the page reads cleanly: a lone numbered item loses its "1.", picked items are numbered 1, 2, 3 again
    // and kept as one list. Code blocks are left exactly as they are
    const pinTidy = (md) => {
        const L = String(md || "").replace(/\r/g, "").split("\n"), out = [], OL = /^\d+[.)]\s+\S/, FENCE = /^\s*(```|~~~)/;
        let fence = false, run = [];
        const flush = () => {
            if (run.length === 1) { const it = run[0]; out.push(it[0].replace(/^\d+[.)]\s+/, "")); it.slice(1).forEach((x) => out.push(x.replace(/^\s{1,4}/, ""))); }
            else run.forEach((it, i) => { out.push(it[0].replace(/^\d+[.)]/, i + 1 + ".")); it.slice(1).forEach((x) => out.push(x)); });
            run = [];
        };
        for (let i = 0; i < L.length; i++) {
            const l = L[i];
            if (fence) { out.push(l); if (FENCE.test(l)) fence = false; continue; }
            if (OL.test(l)) { run.push([l]); continue; }
            if (run.length) {
                if (/^\s+\S/.test(l) && !FENCE.test(l)) { run[run.length - 1].push(l); continue; }
                if (!l.trim()) { let j = i + 1; while (j < L.length && !L[j].trim()) j++; if (j < L.length && OL.test(L[j])) { i = j - 1; continue; } }
                flush();
            }
            if (FENCE.test(l)) fence = true;
            out.push(l);
        }
        if (run.length) flush();
        return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    };
    const blockMd = (b) => (b.code != null ? "```" + (b.lang || "") + "\n" + b.code + "\n```" : b.table ? b.raw : "  ".repeat(b.depth || 0) + (b.pre || "") + b.text);

    window.__code = { open: () => false, close: () => {}, langs: CE_LANGS, clean: ceClean, norm: ceNorm, parseNext: ceParseNext };
    let ceNow = null; // the open editor, if any
    window.__ncCode = (main, book, c) => {
        if (!ncPractice(book) || !main || !c || !okSlug(c.slug)) return;
        const key = ceKey(book, c.slug);
        const root = document.documentElement;
        let st = null, view = null, CM = null, states = new Map(), comp = null, wrapComp = null, unitComp = null, fsComp = null;
        let tSave = 0, writing = false, dirty = new Set(), gone = new Set(), mode = "code", writeMode = false, coach = safe(() => localStorage.getItem("ce-coach")) === "1", coachT = 0, coachLast = 0, coachKey = "", coachHold = 0, coachOff = false, lineAuto = false;
        let lineCtl = null, unwatch = null, closed = true, failed = "";
        // The problem on LeetCode and NeetCode: a link the page itself gives wins; LeetCode falls back to its usual address,
        // NeetCode shows only when the page links to it (its problem names differ from LeetCode's)
        const pageLink = (host) => { for (const l of main.querySelectorAll("a[href]")) { try { const u = new URL(l.href); if (u.protocol === "https:" && (u.hostname === host || u.hostname.endsWith("." + host)) && /\/(problems|solutions)\/[\w-]+/.test(u.pathname)) return u.origin + u.pathname; } catch (e) { /* not a link */ } } return ""; };
        const lcLink = pageLink("leetcode.com") || (book === QB_BOOK ? "" : lcUrl(c.slug)); // a bank question's id is no LeetCode name
        // NeetCode: the page's own link when it has one, otherwise NeetCode's write-up for the same LeetCode problem
        const lcSlug = (lcLink.match(/\/problems\/([\w-]+)/) || [])[1], ncLink = pageLink("neetcode.io") || (lcSlug ? "https://neetcode.io/solutions/" + lcSlug + "/" : "");
        const extLinks = `<span class="ce-ext">${ncLink ? `<a class="ce-ib ce-ext__a" href="${esc(ncLink)}" target="_blank" rel="noopener noreferrer" aria-label="Open on NeetCode (new tab)" title="Open on NeetCode"><span class="ce-ext__b ce-ext__b--nc" aria-hidden="true">NC</span></a>` : ""}${lcLink ? `<a class="ce-ib ce-ext__a" href="${esc(lcLink)}" target="_blank" rel="noopener noreferrer" aria-label="Open on LeetCode (new tab)" title="Open on LeetCode"><span class="ce-ext__b ce-ext__b--lc" aria-hidden="true">LC</span></a>` : ""}</span>`;
        // Symbol keys: characters every language uses, one tap each, in one row that scrolls sideways
        const CE_SYMS = [["(", "Open bracket"], [")", "Close bracket"], ["[", "Open square bracket"], ["]", "Close square bracket"], ["{", "Open brace"], ["}", "Close brace"], [":", "Colon"], [";", "Semicolon"], [",", "Comma"], [".", "Dot"], ["=", "Equals"], ["\"", "Double quote"], ["'", "Single quote"], ["<", "Less than"], [">", "Greater than"], ["+", "Plus"], ["-", "Minus"], ["*", "Star"], ["/", "Slash"], ["%", "Percent"], ["_", "Underscore"], ["!", "Exclamation mark"], ["&", "Ampersand"], ["|", "Bar"], ["#", "Hash"], ["?", "Question mark"], ["@", "At sign"], ["\\", "Backslash"], ["`", "Backtick"], ["~", "Tilde"], ["^", "Caret"], ["$", "Dollar"]];
        const symsOn = () => safe(() => localStorage.getItem("ce-syms")) !== "0";
        const panel = document.createElement("section");
        panel.className = "ce";
        panel.hidden = true;
        panel.setAttribute("aria-label", "Code editor");
        panel.innerHTML = `<div class="ce-grip" role="separator" aria-orientation="vertical" aria-label="Resize the editor" tabindex="0"></div>
<div class="ce-head"><div class="ce-views" role="tablist" aria-label="View"><button type="button" role="tab" data-view="problem">Question</button><button type="button" role="tab" data-view="code" aria-selected="true">Code</button><button type="button" role="tab" data-view="ai">AI help</button></div><span class="ce-title">${esc(clip(String(c.title || ""), 60))}</span>${extLinks}<button type="button" class="ce-swap" data-a="swap" aria-pressed="false" title="Swap the places of the question and the AI help"><svg class="ce-swap__i" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5h10M10 2.5 12.5 5 10 7.5M13.5 11h-10M6 8.5 3.5 11 6 13.5"/></svg><span class="ce-swap__t">Swap</span></button><button type="button" class="ce-ib ce-x" data-a="close" aria-label="Close the editor" title="Close (Esc)">&times;</button></div>
<div class="ce-code"><div class="ce-tabsbar"><div class="ce-tabs" role="tablist" aria-label="Solutions"></div><button type="button" class="ce-ib ce-add" data-a="add" aria-label="New solution" title="New solution">+</button></div>
<div class="ce-tools"><label class="sr-only" for="ce-lang-${esc(c.slug)}">Language</label><select class="ce-lang" id="ce-lang-${esc(c.slug)}">${Object.keys(CE_LANGS).map((k) => `<option value="${k}">${CE_LANGS[k].name}</option>`).join("")}</select>
<button type="button" class="ce-ib" data-a="undo" aria-label="Undo" title="Undo">&#8630;</button><button type="button" class="ce-ib" data-a="redo" aria-label="Redo" title="Redo">&#8631;</button>
<span class="ce-keys" role="group" aria-label="Keys"><button type="button" class="ce-ib ce-key" data-k="space" aria-label="Space" title="Space"><svg viewBox="0 0 20 12" width="18" height="11" aria-hidden="true"><path d="M2 4v5h16V4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" class="ce-ib ce-key" data-k="tab" aria-label="Tab (indent)" title="Tab: indent">&#8677;</button><button type="button" class="ce-ib ce-key" data-k="back" aria-label="Backspace" title="Backspace">&#9003;</button><button type="button" class="ce-ib ce-key" data-k="enter" aria-label="Enter (new line)" title="Enter: new line">&#8629;</button></span><span class="ce-nlg" role="group" aria-label="Next line hint"><button type="button" class="ce-tb ce-nl" data-a="nexthint" title="A hint for the line you're on (Ctrl+Shift+Enter)"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12.5h4M6.5 14.5h3M8 1.5a4.5 4.5 0 0 0-2.6 8.2c.4.3.6.7.6 1.2v.6h4v-.6c0-.5.2-.9.6-1.2A4.5 4.5 0 0 0 8 1.5z"/></svg><span>Next line</span></button><button type="button" class="ce-tb ce-auto" data-a="coach" aria-pressed="false" title="Line by line: a hint shows by itself each time you start a new line">Auto</button></span>
<button type="button" class="ce-tb" data-a="write" aria-pressed="false" title="A plain text box for S Pen handwriting">Write</button>
<button type="button" class="ce-tb" data-a="copy">Copy</button><button type="button" class="ce-ib" data-a="more" aria-label="More" aria-haspopup="menu" aria-expanded="false" title="More">&#8943;</button>
<span class="ce-st" role="status" aria-live="polite"></span></div>
<div class="ce-syms" role="group" aria-label="Symbols"${symsOn() ? "" : " hidden"}>${CE_SYMS.map(([k, n]) => `<button type="button" class="ce-sym ce-key" data-k="${esc(k)}" aria-label="${n}" title="${n}">${esc(k)}</button>`).join("")}</div>
<div class="ce-menu" role="menu" hidden><button type="button" role="menuitem" data-a="rename">Rename</button><button type="button" role="menuitem" data-a="dup">Duplicate</button><button type="button" role="menuitem" data-a="left">Move left</button><button type="button" role="menuitem" data-a="right">Move right</button><button type="button" role="menuitem" data-a="wrap">Wrap lines</button><button type="button" role="menuitem" data-a="syms">Hide symbol keys</button><button type="button" role="menuitem" data-a="fs-">Smaller text</button><button type="button" role="menuitem" data-a="fs+">Bigger text</button><button type="button" role="menuitem" data-a="find">Find and replace</button><button type="button" role="menuitem" data-a="pincode">Add code to the question</button><button type="button" role="menuitem" data-a="reset">Start over</button><button type="button" role="menuitem" class="is-danger" data-a="del">Delete this solution</button></div>
<div class="ce-main"><div class="ce-ed"><p class="ce-load">Loading the editor...</p></div><div class="ce-wl" aria-hidden="true" hidden><div class="ce-gut"></div><pre class="ce-hl"></pre></div><textarea class="ce-ta" hidden spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="Code, plain text box for handwriting"></textarea></div>
</div>
<div class="ce-split" role="button" aria-expanded="false" aria-label="AI help: tap to open or close, drag to resize" tabindex="0"><span class="ce-split__l">AI help</span></div>
<div class="ce-ai"><div class="ce-aihead"><span class="ce-aihead__t">AI help</span><button type="button" class="ce-swap" data-a="swap" title="Put the question back here and the AI help under the code"><svg class="ce-swap__i" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 5h10M10 2.5 12.5 5 10 7.5M13.5 11h-10M6 8.5 3.5 11 6 13.5"/></svg><span class="ce-swap__t">Swap back</span></button><button type="button" class="ce-dx" data-a="dclose" aria-label="Back to the code" title="Back to the code"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3l5 5-5 5"/></svg></button></div><div class="ce-chips" role="tablist" aria-label="AI help">${CHAT_TABS.map((k) => `<button type="button" role="tab" class="ce-chip${k === "answer" ? " ce-chip--warn" : ""}" data-ct="${k}" aria-selected="false" tabindex="-1">${k === "ask" ? "Ask" : CE_TASKS[k].label}<span class="ce-chip__d" aria-hidden="true"></span></button>`).join("")}<button type="button" class="ce-chip ce-coach" data-a="coach" aria-pressed="false" title="After each new line, a hint for the next one">Line by line: off</button></div>
<div class="ce-chatbar"><button type="button" class="ce-run" data-a="run">Get the approach</button><button type="button" class="ce-clear" data-a="clearchat" hidden>Clear this chat</button></div>
<div class="ce-log" aria-live="polite"></div>
<form class="ce-ask"><label class="sr-only" for="ce-q-${esc(c.slug)}">Ask about your code</label><textarea id="ce-q-${esc(c.slug)}" rows="1" maxlength="1200" placeholder="Ask anything about this problem or your code" autocomplete="off"></textarea><button type="submit" class="btn btn-primary">Send</button><button type="button" class="btn ce-stop" data-a="stop" hidden>Stop</button></form></div>
<div class="ce-qbox" aria-label="The question"><div class="ce-qhead"><span class="ce-aihead__t ce-qhead__t">${esc(clip(String(c.title || "Question"), 80))}</span><button type="button" class="ce-dx" data-a="dclose" aria-label="Back to the code" title="Back to the code"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3L5 8l5 5"/></svg></button></div><div class="ce-qbox__b prose"></div></div>
<div class="ce-scrim" data-a="dclose" aria-hidden="true"></div>`;
        const $ = (s) => panel.querySelector(s);
        const say = (t) => { const e = $(".ce-st"); if (e) e.textContent = t; };
        const cur = () => st && st.tabs.find((t) => t.id === st.act);
        const label = (t) => t.name || CE_LANGS[t.lang].name + (st.tabs.filter((x) => x.lang === t.lang && !x.name).indexOf(t) > 0 ? " " + (st.tabs.filter((x) => x.lang === t.lang && !x.name).indexOf(t) + 1) : "");
        // ── Layout: docked on wide landscape screens, full screen otherwise ──
        // Three layouts: "dock" (landscape, 1000 px and wider: problem on the left, editor on the right), "side" (tablets in
        // portrait, 700 px and wider: the code fills the screen under the site header, and the question and the AI help slide
        // in over it from the left and the right, by the Question / AI help buttons or a sideways swipe) and "full" (phones:
        // one view at a time). Question, Code and AI help are pages in that order in both "side" and "full".
        const lay = () => {
            if (!window.matchMedia) return "full";
            if (matchMedia("(orientation: landscape) and (min-width: 1000px)").matches) return "dock";
            if (matchMedia("(orientation: portrait) and (min-width: 700px) and (min-height: 700px)").matches) return "side";
            return "full";
        };
        const wide = () => lay() === "dock"; // the problem and the AI help stay on screen beside the code
        // ── This problem's setup: question and AI help swapped or not, divider sizes, AI help open or folded ──
        // Kept per problem on this device (localStorage ce-views, the newest 300 problems); the last choice made anywhere is
        // the default for a problem not set up yet (ce-w, ce-h, ce-ai-h, ce-ai-open, ce-swap)
        const VKEY = book + "/" + c.slug, VG = { w: "ce-w", h: "ce-h", ah: "ce-ai-h", open: "ce-ai-open", sw: "ce-swap" };
        const vAll = () => { const o = safe(() => JSON.parse(localStorage.getItem("ce-views") || "{}")); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; };
        const vGet = (k) => { const o = vAll()[VKEY]; if (o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k)) return o[k]; const g = safe(() => localStorage.getItem(VG[k])); return g == null ? null : g; };
        const vSet = (k, v) => {
            const all = vAll(), o = all[VKEY] && typeof all[VKEY] === "object" ? all[VKEY] : {};
            if (v == null) delete o[k]; else o[k] = v;
            o.t = Date.now(); all[VKEY] = o;
            const ks = Object.keys(all);
            if (ks.length > 300) ks.sort((a, b) => ((all[a] && all[a].t) || 0) - ((all[b] && all[b].t) || 0)).slice(0, ks.length - 300).forEach((x) => { delete all[x]; });
            safe(() => localStorage.setItem("ce-views", JSON.stringify(all)));
            safe(() => (v == null ? localStorage.removeItem(VG[k]) : localStorage.setItem(VG[k], String(v))));
        };
        const stackH = () => { const v = +vGet("h"); return v > 0 ? v : Math.round(innerHeight * 0.55); };
        const layout = () => {
            if (closed) return;
            const m = lay();
            root.classList.toggle("ce-dock", m === "dock");
            root.classList.toggle("ce-stack", m === "stack");
            root.classList.toggle("ce-side", m === "side");
            root.classList.toggle("ce-full", m === "full");
            const sw = swapped && m === "dock", was = root.classList.contains("ce-swapped");
            root.classList.toggle("ce-swapped", sw);
            if (sw && !was) drawQ();
            const hd = document.querySelector(".site-header");
            panel.style.setProperty("--ce-hd", (hd ? Math.max(0, Math.round(hd.getBoundingClientRect().bottom)) : 0) + "px");
            if (m === "dock" && mode !== "code") setView("code");
            else drawers();
            panel.style.setProperty("--ce-headh", $(".ce-head").offsetHeight + "px");
            $(".ce-grip").setAttribute("aria-orientation", m === "stack" ? "horizontal" : "vertical");
            const vv = window.visualViewport;
            // The on-screen keyboard: the panel ends where the visible part of the screen ends, so the line being typed stays in view
            if (vv) { panel.style.setProperty("--ce-vh", Math.round(vv.height) + "px"); panel.style.setProperty("--ce-vt", Math.round(vv.offsetTop) + "px"); }
            if (m === "stack") {
                const vh = vv ? vv.height : innerHeight, vt = vv ? vv.offsetTop : 0, h = Math.round(Math.max(260, Math.min(stackH(), vh - 64)));
                root.style.setProperty("--ce-st-h", h + "px");
                root.style.setProperty("--ce-st-top", Math.round(vt + vh - h) + "px");
            }
            if (view) view.requestMeasure();
            if (writeMode) wPaint();
        };
        let aiOpen = String(vGet("open")) === "1", swapped = String(vGet("sw")) === "1";
        const setAi = (on, live) => {
            aiOpen = !!on;
            panel.classList.toggle("ai-min", !aiOpen);
            $(".ce-split").setAttribute("aria-expanded", String(aiOpen));
            if (!live) vSet("open", aiOpen ? 1 : 0);
            if (view) view.requestMeasure();
            if (writeMode) wPaint();
        };
        setAi(aiOpen, true);
        // Swapped: the AI help takes the problem's place (left in landscape, on top in portrait) and the question sits under
        // the code, as a copy of the page's Question section with its examples, constraints and your notes
        const drawQ = () => {
            const b = $(".ce-qbox__b");
            if (!b || closed) return;
            b.textContent = "";
            const q = [...main.querySelectorAll("h2, h3")].find((h) => /^(question|problem|description|statement)\b/i.test(h.textContent.trim()));
            const frag = document.createDocumentFragment();
            if (q) {
                const lvl = +q.tagName[1];
                const h = document.createElement("p"); h.className = "ce-qbox__h"; const qc = q.cloneNode(true); qc.querySelectorAll(".heading-anchor").forEach((x) => x.remove()); h.textContent = qc.textContent.trim(); frag.appendChild(h);
                for (let n = q.nextElementSibling; n && !(/^H[1-6]$/.test(n.tagName) && +n.tagName[1] <= lvl && !/^(example|constraint)/i.test(n.textContent.trim())); n = n.nextElementSibling) frag.appendChild(n.cloneNode(true));
            } else { const t = document.createElement("p"); t.textContent = ceProblem(main) || "This page has no Question section."; t.style.whiteSpace = "pre-wrap"; frag.appendChild(t); }
            frag.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
            frag.querySelectorAll(".hl-cm, .heading-anchor, .ce-open, .nc-pbar, .mock-bar, .hl-ai button, .nc-pd__row, .nc-pd__ed, script, style").forEach((x) => x.remove());
            b.appendChild(frag);
        };
        const setSwap = (on) => {
            swapped = !!on;
            vSet("sw", swapped ? 1 : 0);
            $(".ce-head .ce-swap").setAttribute("aria-pressed", String(swapped));
            $(".ce-split__l").textContent = swapped ? "Question" : "AI help";
            $(".ce-split").setAttribute("aria-label", (swapped ? "The question" : "AI help") + ": tap to open or close, drag to resize");
            if (!aiOpen) setAi(true); // what just moved under the code shows, not a folded bar
            layout();
            if (swapped) drawQ();
            if (view) view.requestMeasure();
            if (writeMode) wPaint();
            window.dispatchEvent(new Event("resize"));
        };
        // The side drawers: only the open one can be reached by Tab or a screen reader
        const drawers = () => {
            const side = !closed && lay() === "side";
            root.classList.toggle("ce-drawer", side && mode !== "code");
            $(".ce-ai").inert = side && mode !== "ai";
            $(".ce-qbox").inert = side && mode !== "problem";
            $(".ce-scrim").hidden = !side;
        };
        const setView = (v) => {
            const was = mode;
            mode = v;
            panel.dataset.view = v;
            panel.querySelectorAll(".ce-views [data-view]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === v)));
            root.classList.toggle("ce-peek", v === "problem" && lay() === "full");
            if (v === "problem" && lay() === "side" && was !== "problem") drawQ();
            drawers();
            if (v === "code" && view) view.requestMeasure();
        };
        const fab = document.createElement("button");
        fab.type = "button";
        fab.className = "ce-fab";
        fab.hidden = true;
        fab.textContent = "Back to code";
        fab.addEventListener("click", () => setView("code"));
        // ── Storing ──
        const merged = (doc, sent, del, snap) => {
            const S = snap || st, d = ceClean(doc), out = [], mine = new Set(S.tabs.map((t) => t.id));
            // Tabs edited here win; tabs only the other copy has (another open tab, or a sync) are kept
            S.tabs.forEach((t) => { const o = d.tabs.find((x) => x.id === t.id); out.push(!o || sent.has(t.id) || t.t >= o.t ? t : o); });
            d.tabs.forEach((o) => { if (!mine.has(o.id) && !del.has(o.id)) out.push(o); });
            return { v: 1, act: S.act, tabs: out.slice(0, CE_MAX) };
        };
        // Locking: the last edits are written with the key before it is dropped
        const flushWith = async (k) => {
            clearTimeout(tSave); tSave = 0;
            if (!st || !k || (!dirty.size && !gone.size)) return;
            const snap = { act: st.act, tabs: st.tabs.map((t) => Object.assign({}, t)) }, sent = new Set(dirty), del = new Set(gone); // the page forgets them right after this
            const raw = load(key, null);
            let doc = null;
            if (raw && raw.iv && raw.ct) { try { doc = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(raw.iv) }, k, b64(raw.ct)))); } catch (e) { return; } }
            const next = merged(doc, sent, del, snap);
            if (!next.tabs.some((t) => t.code.trim())) { safe(() => LS.removeItem(key)); return; }
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(next)));
            save(key, { v: 1, iv: toB64(iv), ct: toB64(ct) });
        };
        const persist = (now) => {
            clearTimeout(tSave); tSave = 0;
            if (!st || !palKey) return Promise.resolve();
            const run = () => {
                if (!dirty.size && !gone.size) return Promise.resolve();
                const sent = new Set(dirty), del = new Set(gone);
                writing = true;
                say("Saving...");
                return encUpdate(key, (doc) => merged(doc, sent, del), (d) => !d.tabs.some((t) => t.code.trim())).then((r) => {
                    writing = false;
                    if (r === null) { say("Not saved"); return; }
                    sent.forEach((id) => dirty.delete(id)); del.forEach((id) => gone.delete(id));
                    say("Saved");
                }, () => { writing = false; say("Not saved"); });
            };
            return now ? run() : (tSave = setTimeout(run, 700), Promise.resolve());
        };
        (window.__saving = window.__saving || []).push(() => (tSave ? persist(true) : null));
        const touch = (t) => { t.t = Date.now(); dirty.add(t.id); say(""); persist(); };
        // Another open copy of this page (or a sync) saved: take its tabs that are not being edited here
        const onWatch = async (k) => {
            if (k !== key || writing || !st || closed) return;
            let d;
            try { d = ceClean(await encRead(key)); } catch (e) { return; }
            let changedHere = false;
            d.tabs.forEach((o) => {
                const t = st.tabs.find((x) => x.id === o.id);
                if (!t) { if (!gone.has(o.id) && st.tabs.length < CE_MAX) { st.tabs.push(o); changedHere = true; } return; }
                if (o.t > t.t) {
                    if (dirty.has(t.id)) { if (window.__toast) window.__toast("This solution also changed in another open copy of the page. The version here is kept."); return; }
                    Object.assign(t, o); states.delete(t.id); changedHere = true;
                    if (t.id === st.act && view) { setDoc(t.code); }
                }
            });
            // A tab deleted in the other copy goes here too, unless it has unsaved work
            if (d.tabs.length) st.tabs = st.tabs.filter((t) => { const keep = d.tabs.some((o) => o.id === t.id) || dirty.has(t.id); if (!keep) { states.delete(t.id); changedHere = true; } return keep; });
            if (!st.tabs.length) st.tabs.push(newTab("python"));
            if (!st.tabs.some((t) => t.id === st.act)) { st.act = st.tabs[0].id; showTab(); }
            if (changedHere) drawTabs();
        };
        // ── Tabs ──
        const newTab = (lang, code) => ({ id: ceId(), lang, name: "", code: code == null ? CE_LANGS[lang].start : code, t: Date.now() });
        const drawTabs = () => {
            const box = $(".ce-tabs");
            box.innerHTML = st.tabs.map((t) => `<button type="button" role="tab" class="ce-tab" data-tab="${t.id}" aria-selected="${t.id === st.act}" title="${esc(label(t))}"><span class="ce-tab__lang" data-l="${t.lang}">${esc(CE_LANGS[t.lang].ext)}</span>${esc(clip(label(t), 22))}${t.id === st.act && st.tabs.length > 1 ? '<span class="ce-tab__x" data-a="del" role="button" aria-label="Delete this solution" title="Delete this solution">&times;</span>' : ""}</button>`).join("");
            const on = box.querySelector('[aria-selected="true"]');
            if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "nearest" });
            $(".ce-lang").value = cur() ? cur().lang : "python";
            $(".ce-add").disabled = st.tabs.length >= CE_MAX;
        };
        const extsFor = (lang) => [CM.lang[lang](), CM.EditorState.languageData.of(() => [{ autocomplete: CE_KW[lang].split(" ").map((w) => ({ label: w, type: "keyword" })) }])];
        const fs = () => Math.min(24, Math.max(11, +safe(() => localStorage.getItem("ce-fs")) || (innerWidth < 600 ? 14 : 15)));
        const wrapOn = () => { const v = safe(() => localStorage.getItem("ce-wrap")); return v ? v === "1" : innerWidth < 600; };
        const theme = (n) => CM.EditorView.theme({ "&": { fontSize: n + "px" } });
        const makeState = (t) => {
            const L = CE_LANGS[t.lang];
            return CM.EditorState.create({
                doc: t.code,
                extensions: [
                    CM.lineNumbers(), CM.highlightActiveLineGutter(), CM.highlightSpecialChars(), CM.history(), CM.foldGutter(), CM.drawSelection(), CM.dropCursor(),
                    CM.EditorState.allowMultipleSelections.of(true), CM.indentOnInput(), CM.syntaxHighlighting(ceHl()), CM.bracketMatching(), CM.closeBrackets(),
                    CM.autocompletion({ override: null, activateOnTyping: true, icons: false, defaultKeymap: false }), CM.rectangularSelection(), CM.highlightActiveLine(), CM.highlightSelectionMatches(),
                    CM.keymap.of([...CM.completionKeymap.map((b) => (b.key === "Enter" ? Object.assign({}, b, { run: (v) => enterTakes(v) && b.run(v) }) : b)), ...CM.closeBracketsKeymap, ...CM.defaultKeymap, ...CM.searchKeymap, ...CM.historyKeymap, ...CM.foldKeymap, CM.indentWithTab]),
                    CM.EditorState.tabSize.of(4),
                    unitComp.of(CM.indentUnit.of(L.unit)), comp.of(extsFor(t.lang)), wrapComp.of(wrapOn() ? CM.EditorView.lineWrapping : []), fsComp.of(theme(fs())),
                    // Code must reach the editor as written: no capitals, corrections or spelling marks from the keyboard or handwriting
                    CM.EditorView.contentAttributes.of({ autocapitalize: "off", autocorrect: "off", autocomplete: "off", spellcheck: "false", "data-gramm": "false", "aria-label": L.name + " code" }),
                    CM.EditorView.clipboardInputFilter ? CM.EditorView.clipboardInputFilter.of((txt) => ceNorm(txt)) : [],
                    hintField,
                    CM.EditorView.updateListener.of(onUpdate),
                ],
            });
        };
        let hlStyle = null;
        const ceHl = () => hlStyle || (hlStyle = CM.HighlightStyle.define([
            { tag: CM.tags.keyword, color: "var(--ce-kw)" }, { tag: [CM.tags.controlKeyword, CM.tags.moduleKeyword, CM.tags.operatorKeyword], color: "var(--ce-kw)" },
            { tag: [CM.tags.string, CM.tags.special(CM.tags.string), CM.tags.character], color: "var(--ce-str)" },
            { tag: [CM.tags.number, CM.tags.bool, CM.tags.null, CM.tags.atom], color: "var(--ce-num)" },
            { tag: [CM.tags.comment, CM.tags.lineComment, CM.tags.blockComment], color: "var(--ce-com)", fontStyle: "italic" },
            { tag: [CM.tags.function(CM.tags.variableName), CM.tags.function(CM.tags.propertyName), CM.tags.definition(CM.tags.function(CM.tags.variableName))], color: "var(--ce-fn)" },
            { tag: [CM.tags.typeName, CM.tags.className, CM.tags.namespace, CM.tags.standard(CM.tags.typeName)], color: "var(--ce-type)" },
            { tag: [CM.tags.propertyName, CM.tags.attributeName], color: "var(--ce-prop)" },
            { tag: [CM.tags.operator, CM.tags.punctuation, CM.tags.bracket], color: "var(--ce-op)" },
            { tag: [CM.tags.self, CM.tags.special(CM.tags.variableName)], color: "var(--ce-self)" },
            { tag: CM.tags.invalid, color: "var(--danger)" },
        ]));
        // Hints and explanations shown right under their line in the editor
        // Enter with the suggestion list open: on a touch screen it always starts a new line (tap a suggestion to take it), and
        // with a keyboard it takes the suggestion only when that adds to the word typed. Otherwise Enter often made no new line.
        const enterTakes = (v) => {
            if (coarse()) return false;
            const li = v.dom.querySelector(".cm-tooltip-autocomplete li[aria-selected] .cm-completionLabel");
            if (!li) return true;
            const h = v.state.selection.main.head, ln = v.state.doc.lineAt(h), m = ln.text.slice(0, h - ln.from).match(/[\w$]+$/);
            return !(m && m[0] === li.textContent);
        };
        let hintField = null, setHints = null;
        const makeHintField = () => {
            setHints = CM.StateEffect.define();
            class HintW extends CM.WidgetType {
                constructor(h) { super(); this.h = h; }
                eq(o) { return o.h.id === this.h.id && o.h.text === this.h.text && o.h.show === this.h.show && o.h.busy === this.h.busy && o.h.rp === this.h.rp; }
                toDOM() {
                    const h = this.h, d = document.createElement("div");
                    d.className = "ce-hint" + (h.kind === "next" ? " ce-hint--next" : "");
                    d.dataset.hint = h.id;
                    const head = document.createElement("div");
                    head.className = "ce-hint__h";
                    head.textContent = h.title + (h.by ? " · " + h.by : "");
                    d.appendChild(head);
                    const body = document.createElement("div");
                    body.className = "ce-hint__b";
                    if (h.busy && !h.text) body.textContent = "Thinking...";
                    else if (h.kind === "next") {
                        const p = ceParseNext(h.text);
                        mdRender(body, p.hint || (h.busy ? "Thinking..." : p.line ? "" : h.text));
                        if (!h.busy && h.rp) { const w = document.createElement("p"); w.className = "ce-hint__why"; w.textContent = "Fixes your line " + h.rp + (p.why ? ": " + p.why : "."); body.appendChild(w); }
                        if (h.show && p.line) { const pre = document.createElement("pre"); pre.className = "ce-hint__line"; pre.textContent = p.line; body.appendChild(pre); }
                    }
                    else mdRender(body, h.text);
                    d.appendChild(body);
                    const row = document.createElement("div");
                    row.className = "ce-hint__row";
                    const btn = (a, t, p) => { const b = document.createElement("button"); b.type = "button"; b.dataset.h = a; b.textContent = t; if (p) b.className = "is-p"; row.appendChild(b); return b; };
                    // One tap puts the line in: at its place, or over my wrong or half-written try at it
                    if (!h.busy && h.kind === "next" && ceParseNext(h.text).line) { btn("insert", h.rp ? "Fix line " + h.rp : "Put in code", 1).title = "Put this line into your code"; btn("show", h.show ? "Hide the line" : "Show the line"); }
                    if (!h.busy && h.kind === "next") btn("again", "Next hint");
                    btn("x", h.busy ? "Stop" : "Close");
                    d.appendChild(row);
                    return d;
                }
                ignoreEvent() { return true; }
            }
            hintField = CM.StateField.define({
                create: () => ({ list: [], deco: CM.Decoration.none }),
                update(v, tr) {
                    let list = v.list;
                    if (tr.docChanged) list = list.map((h) => Object.assign({}, h, { pos: tr.changes.mapPos(h.pos, 1) }));
                    for (const e of tr.effects) if (e.is(setHints)) list = e.value;
                    if (list === v.list && !tr.docChanged) return v;
                    const deco = CM.Decoration.set(list.filter((h) => h.pos <= tr.state.doc.length).map((h) => CM.Decoration.widget({ widget: new HintW(h), block: true, side: 1 }).range(tr.state.doc.lineAt(h.pos).to)), true);
                    return { list, deco };
                },
                provide: (f) => CM.EditorView.decorations.from(f, (v) => v.deco),
            });
        };
        const hints = () => (view ? view.state.field(hintField).list : []);
        const putHints = (list) => { if (view) view.dispatch({ effects: setHints.of(list) }); };
        const setDoc = (code) => { if (!view) return; const keep = Math.min(view.state.selection.main.head, code.length); view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code }, selection: { anchor: keep } }); };
        // Text that came in by handwriting or a keyboard's suggestions: straight quotes, plain spaces (after composing ends)
        let fixQ = [];
        // Hints under a line stay inside the visible width of the editor, even when a long line makes the code wider
        const hintFit = (v) => v.requestMeasure({ read: () => { const g = v.dom.querySelector(".cm-gutters"); return [v.scrollDOM.clientWidth, g ? g.offsetWidth : 0]; }, write: ([w, g]) => { if (w > 0) { v.dom.style.setProperty("--ce-hw", Math.max(160, w - g) + "px"); v.dom.style.setProperty("--ce-gw", g + "px"); } } });
        const onUpdate = (u) => {
            if (u.geometryChanged) hintFit(u.view);
            if (!u.docChanged) { if (u.selectionSet) status(); return; }
            try { if (!placeCur && !placeCtl && u.transactions.some((tr) => (tr.isUserEvent("input") && !tr.isUserEvent("input.ai")) || tr.isUserEvent("delete"))) { const pb = $(".ce-place"); if (pb && !pb.hidden) placeClose(); } } catch (e) { /* not set up yet */ } // typing on: the done sheet steps aside
            const t = cur();
            if (!t || u.state !== view.state) return;
            u.changes.iterChanges((a, b, from, to, ins) => { if (/[   ​-‍﻿‘’‚′“”„″]/.test(ins.toString())) fixQ.push([from, to]); });
            if (fixQ.length) setTimeout(fixNow, 0);
            const code = u.state.doc.toString();
            if (code.length > CE_CODE_MAX) { say("Too long to save: keep a solution under 200 KB."); return; }
            if (code !== t.code) { t.code = code; touch(t); }
            status();
            if (coach) coachSoon(u);
        };
        const fixNow = () => {
            if (!view || view.composing || !fixQ.length) { if (fixQ.length) setTimeout(fixNow, 300); return; }
            const len = view.state.doc.length, changes = [];
            fixQ.forEach(([a, b]) => { a = Math.min(a, len); b = Math.min(b, len); const s = view.state.sliceDoc(a, b), n = ceNorm(s); if (n !== s) changes.push({ from: a, to: b, insert: n }); });
            fixQ = [];
            if (changes.length) { try { view.dispatch({ changes, userEvent: "input.fix" }); } catch (e) { /* overlapping ranges: leave them */ } }
        };
        const status = () => {
            if (!view) return;
            const h = view.state.selection.main.head, l = view.state.doc.lineAt(h);
            const s = $(".ce-st");
            if (s && !/Sav|Not saved|Too long/.test(s.textContent)) s.textContent = "Ln " + l.number + ", Col " + (h - l.from + 1);
        };
        const showTab = () => {
            const t = cur();
            if (!t) return;
            if (view) view.setState(states.get(t.id) || makeState(t));
            if (writeMode || !view) { const ta = $(".ce-ta"); clearTimeout(taT); ta.value = t.code; wLines = -1; wPaintNow(); }
            drawTabs();
            if (view) status();
        };
        const keepState = () => { const t = cur(); if (t && view) states.set(t.id, view.state); };
        const switchTo = (id) => { if (!st.tabs.some((t) => t.id === id) || id === st.act) return; keepState(); st.act = id; dirty.add(id); persist(); showTab(); if (view && !writeMode && !coarse()) view.focus(); };
        const addTab = (lang, code) => {
            if (st.tabs.length >= CE_MAX) { if (window.__toast) window.__toast("You can keep up to " + CE_MAX + " solutions for one problem."); return null; }
            keepState();
            const t = newTab(lang, code);
            st.tabs.push(t); st.act = t.id; touch(t);
            showTab();
            return t;
        };
        const isStarter = (t) => !t.code.trim() || Object.values(CE_LANGS).some((L) => t.code.trim() === L.start.trim());
        const changeLang = (lang) => {
            const t = cur();
            if (!t || !CE_LANGS[lang] || t.lang === lang) return;
            // The menu sets this tab's language. An empty tab gets that language's starter; code already written is kept as it is
            const was = t.lang;
            if (writeMode || !view) { clearTimeout(taT); taSync(); }
            if (isStarter(t)) { if (t.code !== CE_LANGS[lang].start) { wRec(t); t.code = CE_LANGS[lang].start; } }
            else if (window.__toast) window.__toast("This tab is now " + CE_LANGS[lang].name + ". Your " + CE_LANGS[was].name + " code was kept as it is; + starts a new tab.");
            t.lang = lang; states.delete(t.id); touch(t); showTab();
        };
        // ── Handwriting box: a plain text field, which S Pen handwriting and keyboard handwriting fill most reliably ──
        // The box itself has see-through text; a coloured copy of the code (.ce-hl) and the line numbers (.ce-gut) sit behind
        // it and follow its scrolling, so S Pen handwriting goes into a real text field and the code still has its colours.
        let wRaf = 0, wLines = 0;
        const wScroll = () => { const ta = $(".ce-ta"); $(".ce-hl").scrollTop = ta.scrollTop; $(".ce-hl").scrollLeft = ta.scrollLeft; $(".ce-gut").scrollTop = ta.scrollTop; };
        const wPaintNow = () => {
            wRaf = 0;
            if (!writeMode) return;
            const ta = $(".ce-ta"), hl = $(".ce-hl"), gut = $(".ce-gut"), t = cur(), code = ta.value;
            const soft = ta.getAttribute("wrap") === "soft", size = ta.style.fontSize || fs() + "px";
            hl.style.fontSize = gut.style.fontSize = size;
            hl.classList.toggle("is-soft", soft);
            const f = document.createDocumentFragment();
            for (const [cls, txt] of code.length > CE_CODE_MAX ? [["", code]] : ceTok(code, t ? t.lang : "python")) {
                if (!cls) { f.appendChild(document.createTextNode(txt)); continue; }
                const sp = document.createElement("span");
                sp.className = "ce-t" + cls;
                sp.textContent = txt;
                f.appendChild(sp);
            }
            f.appendChild(document.createTextNode("\n ")); // a last empty line keeps its height
            hl.replaceChildren(f);
            // Line numbers only when lines don't wrap: a wrapped line would put the numbers out of step
            const n = soft ? 0 : code.split("\n").length;
            panel.querySelector(".ce-main").style.setProperty("--ce-gw", soft ? "0px" : Math.max(2, String(n).length) + 1.6 + "ch");
            gut.hidden = soft;
            if (n !== wLines) { wLines = n; gut.textContent = Array.from({ length: n }, (x, i) => i + 1).join("\n") + "\n "; }
            hl.style.width = ta.clientWidth + "px";
            hl.style.height = ta.clientHeight + "px";
            wScroll();
        };
        // Long code: colour it after a short pause instead of on every key, so typing never lags
        const wPaint = () => { if (wRaf) return; wRaf = $(".ce-ta").value.length > 30000 ? setTimeout(() => requestAnimationFrame(wPaintNow), 200) : requestAnimationFrame(wPaintNow); };
        const setWrite = (on) => {
            writeMode = on;
            const ta = $(".ce-ta"), t = cur();
            $('[data-a="write"]').setAttribute("aria-pressed", String(on));
            panel.classList.toggle("is-write", on);
            $(".ce-wl").hidden = !on;
            if (on) { ta.hidden = false; ta.value = t ? t.code : ""; ta.style.fontSize = fs() + "px"; ta.setAttribute("wrap", wrapOn() ? "soft" : "off"); wLines = -1; wPaintNow(); const h = view ? view.state.selection.main.head : 0; ta.focus({ preventScroll: true }); try { ta.setSelectionRange(h, h); } catch (e) { /* hidden */ } }
            else { ta.hidden = true; if (view && t && view.state.doc.toString() !== t.code) setDoc(t.code); if (view && !coarse()) view.focus(); }
        };
        let taT = 0;
        const taSync = () => {
            const ta = $(".ce-ta"), t = cur();
            if (!t) return;
            const v = ceNorm(ta.value);
            if (v !== ta.value) { const p = ta.selectionStart; ta.value = v; try { ta.setSelectionRange(p, p); } catch (e) { /* gone */ } }
            if (v.length > CE_CODE_MAX) { say("Too long to save: keep a solution under 200 KB."); return; }
            if (v !== t.code) { wRec(t); t.code = v; states.delete(t.id); touch(t); if (view) view.setState(makeState(t)); }
            wPaint();
        };
        // Undo and redo in the Write box: its own history per solution, since code put in by the buttons and the
        // handwriting fixes would confuse the browser's. Edits within 0.7 s of each other undo together.
        const wHist = new Map();
        const wh = (id) => { let h = wHist.get(id); if (!h) wHist.set(id, (h = { u: [], r: [], last: 0 })); return h; };
        function wRec(t) { const h = wh(t.id), now = Date.now(); if (now - h.last > 700 || !h.u.length) { h.u.push(t.code); if (h.u.length > 200) h.u.shift(); } h.last = now; h.r = []; }
        const wStep = (back) => {
            const ta = $(".ce-ta"), t = cur();
            if (!t) return;
            clearTimeout(taT); taSync();
            const h = wh(t.id), from = back ? h.u : h.r, to = back ? h.r : h.u;
            if (!from.length) { say(back ? "Nothing to undo" : "Nothing to redo"); return; }
            to.push(t.code);
            const v = from.pop();
            t.code = v; states.delete(t.id); touch(t); if (view) view.setState(makeState(t));
            h.last = 0;
            ta.value = v; wPaintNow();
            ta.focus({ preventScroll: true });
        };
        // ── Keys for touch screens (no Tab or brackets on most on-screen keyboards) ──
        const CE_WRAP = { "(": ")", "[": "]", "{": "}", "\"": "\"", "'": "'", "`": "`" };
        const keyPress = (k) => {
            if (writeMode) {
                const ta = $(".ce-ta"), a = ta.selectionStart, b = ta.selectionEnd, u = CE_LANGS[cur().lang].unit;
                const put = (s, caret) => { ta.setRangeText(s, a, b, "end"); if (caret != null) ta.setSelectionRange(a + caret, a + caret); taSync(); };
                if (k === "back") {
                    if (a !== b) put("");
                    else if (a > 0) {
                        const ls = ta.value.lastIndexOf("\n", a - 1) + 1, before = ta.value.slice(ls, a);
                        // In the indent at the start of a line, take a whole step of indent away, as the editor does
                        const n = /^ +$/.test(before) && u !== "\t" ? ((before.length - 1) % u.length) + 1 : /[\uDC00-\uDFFF]/.test(ta.value[a - 1] || "") && a > 1 ? 2 : 1;
                        ta.setRangeText("", a - n, a, "end"); taSync();
                    }
                } else if (k === "space") put(" ");
                else if (k === "tab") put(u); else if (k === "untab") { const ls = ta.value.lastIndexOf("\n", a - 1) + 1; if (ta.value.startsWith(u, ls)) { ta.setRangeText("", ls, ls + u.length, "preserve"); taSync(); } }
                else if (k === "left" || k === "right") { const p = Math.max(0, Math.min(ta.value.length, a + (k === "left" ? -1 : 1))); ta.setSelectionRange(p, p); }
                else if (k === "enter") { const ls = ta.value.lastIndexOf("\n", a - 1) + 1, ind = (ta.value.slice(ls, a).match(/^[ \t]*/) || [""])[0]; put("\n" + ind); }
                else if (a !== b && CE_WRAP[k]) { const sel = ta.value.slice(a, b), h = wh(cur().id); clearTimeout(taT); taSync(); h.last = 0; ta.setRangeText(k + sel + CE_WRAP[k], a, b, "end"); ta.setSelectionRange(a + 1, b + 1); taSync(); h.last = 0; } // its own undo step
                else put(k);
                ta.focus({ preventScroll: true });
                return;
            }
            if (!view) return;
            const C = CM;
            if (k === "tab") { if (view.state.selection.ranges.every((r) => r.empty)) view.dispatch(view.state.replaceSelection(CE_LANGS[cur().lang].unit), { userEvent: "input.type", scrollIntoView: true }); else C.indentMore(view); }
            else if (k === "untab") C.indentLess(view);
            else if (k === "space") view.dispatch(view.state.replaceSelection(" "), { userEvent: "input.type", scrollIntoView: true });
            else if (k === "back") { const cmd = C.defaultKeymap.find((x) => x.key === "Backspace"); if (cmd) cmd.run(view); }
            else if (k === "left" || k === "right") { const h = view.state.selection.main.head, p = Math.max(0, Math.min(view.state.doc.length, h + (k === "left" ? -1 : 1))); view.dispatch({ selection: { anchor: p }, scrollIntoView: true }); }
            else if (k === "enter") { const cmd = C.defaultKeymap.find((x) => x.key === "Enter"); if (cmd) cmd.run(view); }
            else if (CE_WRAP[k] && view.state.selection.ranges.some((r) => !r.empty)) {
                // Brackets and quotes go round the selected text, which stays selected inside them
                view.dispatch(view.state.changeByRange((r) => r.empty ? { changes: { from: r.from, insert: k }, range: C.EditorSelection.cursor(r.from + 1) } : { changes: [{ from: r.from, insert: k }, { from: r.to, insert: CE_WRAP[k] }], range: C.EditorSelection.range(r.from + 1, r.to + 1) }), { userEvent: "input.wrap", scrollIntoView: true }); // its own undo step
            }
            else view.dispatch(view.state.replaceSelection(k), { userEvent: "input.type", scrollIntoView: true });
            view.focus();
        };
        // ── The assistant ──
        const ctx = (task, extra, o) => {
            const t = cur(), L = CE_LANGS[t.lang].name, code = t.code.slice(0, 9000);
            const h = view ? view.state.selection.main.head : 0, ln = view ? view.state.doc.lineAt(h) : { number: 1, text: "" };
            const x = { L, line: ln.number, lineText: ln.text, blank: !ln.text.trim(), prev: 0, after: 0 };
            if (view && x.blank) { const d = view.state.doc; for (let n = ln.number - 1; n >= 1; n--) if (d.line(n).text.trim()) { x.prev = n; break; } for (let n = ln.number + 1; n <= d.lines; n++) if (d.line(n).text.trim()) { x.after = n; break; } }
            const prob = ceProblem(main), short = cePasted(main) ? "" : ceShort(prob, lcSlug, (typeof task === "object" && task.inline) || (o && o.follow));
            const ask = typeof task === "string" ? task : task.ask(x);
            return { x, prompt: `You are a coding tutor helping me practise "${String(c.title || "").slice(0, 120)}" in ${L}. Teach me; give hints before answers unless I ask for the answer.\n\nProblem:\n"""\n${prob}\n"""\n${short}\nMy ${L} code now (line numbers added, not part of the code):\n"""\n${code.trim() ? ceLines(code) : "(empty so far)"}\n"""\n${extra || ""}\nTask: ${ask}\n${CE_RULES(L)}\n${CE_STYLE}` };
        };
        const log = $(".ce-log");
        // ── Saved chats: one per kind of help, per problem (ncchat:<book>:<slug>) ──
        // Each tab of the AI help (Approach, Next line, ...) is its own conversation. Answers are saved, so opening the
        // tab again shows them without asking again, and a question typed under a tab is a follow-up that sends that
        // tab's earlier messages along. Pins are answers (or parts of one) added to the problem page in a coloured box.
        const chatK = chatKeyOf(book, c.slug);
        let chat = chatClean(null), chatTab = CHAT_TABS.includes(safe(() => localStorage.getItem("ce-chat-tab"))) ? localStorage.getItem("ce-chat-tab") : "approach", chatBad = false;
        const lives = {}; // tab -> { ctl, q, text, by, wait } while an answer streams in
        const chatLoad = async () => { if (!palKey) return; try { chat = chatClean(await encRead(chatK)); chatBad = false; } catch (e) { chat = chatClean(null); chatBad = true; } drawChat(); drawPins(); };
        const chatSave = (fn) => {
            if (chatBad) { if (window.__toast) window.__toast("The AI chats for this problem were saved under a different password, so new ones can't be added."); return Promise.resolve(null); }
            return encUpdate(chatK, (d) => { const x = chatClean(d); fn(x); return chatTrim(x); }, chatEmpty).then((r) => { if (r) { chat = chatClean(r); drawChat(); drawPins(); } else if (r === undefined) { chat = chatClean(null); drawChat(); drawPins(); } return r; });
        };
        const chatAdd = (k, msgs) => chatSave((x) => { (x.ch[k] = x.ch[k] || []).push(...msgs); });
        const mid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const tLabel = (k) => (k === "ask" ? "Ask" : CE_TASKS[k].label);
        const runLabel = (k) => ({ approach: "Get the approach", next: "Hint for the next line", line: "Explain the line I'm on", walk: "Explain my code", cx: "Work out the complexity", review: "Check my code", answer: "Show the full solution" })[k] || "";
        const ago = (ts) => { const d = new Date(ts), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString([], { month: "short", day: "numeric" }); };
        // One message as elements: a question bubble, or an answer with Copy and Add to question
        const msgEl = (m, k) => {
            const e = document.createElement("div");
            if (m.r === "q") { e.className = "ce-msg ce-msg--q"; const p = document.createElement("p"); p.textContent = m.t; e.appendChild(p); return e; }
            e.className = "ce-msg";
            e.dataset.id = m.id || ""; e.dataset.k = k;
            const again = m.id && k !== "next" && k !== "line" ? `<button type="button" data-m="retry" title="Ask this again with the code as it is now. The other messages stay">Retry</button>` : "";
            e.innerHTML = `<p class="ce-msg__h"></p><div class="ce-msg__b"></div><div class="ce-msg__row"><button type="button" data-m="copy">Copy</button><button type="button" data-m="pin">Add to question</button>${again}</div>`;
            e.querySelector(".ce-msg__h").textContent = [m.sub, m.by, m.ts ? ago(m.ts) : ""].filter(Boolean).join(" · ");
            codeCopyBtns(mdRender(e.querySelector(".ce-msg__b"), m.t));
            e.querySelectorAll(".ce-msg__b .md-code").forEach((w) => { const pb = document.createElement("button"); pb.type = "button"; pb.className = "md-code__put"; pb.dataset.m = "put"; pb.textContent = "Put in code"; pb.title = "Put this code into your editor at the right place, with a preview first"; w.appendChild(pb); });
            e.dataset.text = m.t;
            if (m.x) { // the next line itself stays hidden until asked for
                const sb = document.createElement("button"); sb.type = "button"; sb.dataset.m = "line"; sb.textContent = "Show the line";
                const pre = document.createElement("pre"); pre.className = "ce-msg__line"; pre.hidden = true; pre.textContent = m.x; codeColor.colorEl(pre, m.lang || "");
                e.querySelector(".ce-msg__b").after(pre);
                e.querySelector(".ce-msg__row").prepend(sb);
                const pb = document.createElement("button"); pb.type = "button"; pb.dataset.m = "putline"; pb.textContent = "Put in code"; pb.title = "Put this line into your editor under the line it was for";
                sb.after(pb);
                e.dataset.text = m.t + "\n\n```" + (m.lang || "") + "\n" + m.x + "\n```";
            }
            return e;
        };
        let drawn = "";
        const drawChat = (keepScroll) => {
            panel.querySelectorAll(".ce-chips [data-ct]").forEach((b) => { const k = b.dataset.ct, on = k === chatTab; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; b.classList.toggle("has-chat", chatLive(chat, k).length > 0); b.classList.toggle("is-busy", !!lives[k]); });
            const k = chatTab, list = chatLive(chat, k), lv = lives[k];
            const run = $(".ce-run"), inp = $(".ce-ask textarea");
            run.hidden = k === "ask"; run.textContent = runLabel(k); run.disabled = !!lv;
            run.classList.toggle("ce-run--warn", k === "answer");
            $(".ce-clear").hidden = !list.length || !!lv;
            inp.placeholder = k === "ask" ? "Ask anything about this problem or your code" : list.length ? "Ask a follow-up about " + tLabel(k).toLowerCase() : "Add context first if you like, then Send";
            $(".ce-ask [type=submit]").disabled = !!lv; $(".ce-stop").hidden = !lv;
            const sig = k + "|" + list.map((m) => m.id).join(",") + "|" + (lv ? "live" : "");
            const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
            if (sig === drawn && !lv) return;
            drawn = sig;
            const prevTop = log.scrollTop;
            log.textContent = "";
            if (chatBad) { const p = document.createElement("p"); p.className = "ce-empty"; p.textContent = "The AI chats for this problem were saved under a different password, so they can't be opened here. Nothing was changed."; log.appendChild(p); }
            else if (!list.length && !lv) { const p = document.createElement("p"); p.className = "ce-empty"; p.textContent = CHAT_EMPTY[k]; log.appendChild(p); }
            const liveEl = () => {
                const e = document.createElement("div");
                e.className = "ce-msg ce-msg--live";
                e.innerHTML = `<p class="ce-msg__h"></p><div class="ce-msg__b"><p class="ce-wait"></p></div>`;
                e.querySelector(".ce-msg__h").textContent = (lv.redo ? "Asking again · " : "") + (lv.sub || tLabel(k));
                e.querySelector(".ce-wait").textContent = lv.wait || "Thinking...";
                return e;
            };
            let placed = false;
            list.forEach((m) => { if (lv && lv.redo && m.id === lv.redo.aId) { log.appendChild(liveEl()); placed = true; } else log.appendChild(msgEl(m, k)); });
            if (lv) {
                if (!placed) { if (lv.q) log.appendChild(msgEl({ r: "q", t: lv.q }, k)); log.appendChild(liveEl()); }
                liveDraw(k);
            }
            log.scrollTop = keepScroll && !atEnd ? prevTop : log.scrollHeight;
        };
        let liveRaf = 0;
        const liveDraw = (k) => {
            if (k !== chatTab) return;
            const lv = lives[k], e = log.querySelector(".ce-msg--live");
            if (!lv || !e) return;
            const b = e.querySelector(".ce-msg__b");
            if (lv.text) { b.textContent = ""; mdRender(b, lv.text); b.classList.add("is-live"); }
            else { const w = b.querySelector(".ce-wait"); if (w) w.textContent = lv.wait || "Thinking..."; }
            const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
            if (atEnd) log.scrollTop = log.scrollHeight;
        };
        const setTab = (k, auto) => {
            if (!CHAT_TABS.includes(k)) return;
            chatTab = k; safe(() => localStorage.setItem("ce-chat-tab", k));
            drawn = "";
            drawChat();
            if (wide() && !aiOpen && !swapped) setAi(true, true);
            // Nothing is sent on a tap: an empty tab waits with the box ready, so you can add context first, then Send
            // (or tap the tab's own button to ask as it is). A tab with answers just shows them
            if (auto && !chatLive(chat, k).length && !lives[k] && !chatBad) { const i = $(".ce-ask textarea"); if (i) setTimeout(() => i.focus({ preventScroll: true }), 0); }
        };
        const tellErr = (k, text, keys, bad) => {
            if (k !== chatTab) { if (window.__toast) window.__toast(keys ? "The assistant needs a free Groq or Gemini key." : text); return; }
            const e = document.createElement("div");
            e.className = "ce-msg ce-msg--err";
            const b = document.createElement("div"); b.className = "ce-msg__b";
            const p = document.createElement("p"); p.className = keys ? "" : "ce-err";
            p.textContent = keys ? (bad ? bad + " " : "") + "The assistant needs a free Groq or Gemini key, the same one Ask AI uses." : text;
            b.appendChild(p);
            if (keys) { const kb = document.createElement("button"); kb.type = "button"; kb.className = "btn btn-primary"; kb.dataset.m = "keys"; kb.textContent = "Add a key"; b.appendChild(kb); }
            e.appendChild(b);
            log.appendChild(e);
            log.scrollTop = log.scrollHeight;
        };
        // Earlier messages of this tab, for a follow-up (newest last, about 7000 characters at most)
        const history = (k, before) => {
            const out = [];
            let n = 0;
            for (const m of chatLive(chat, k).filter((x) => !(before != null && x.ts >= before)).reverse()) {
                const t = (m.r === "q" ? "Me: " : "You (tutor): ") + clip(m.t, 2400);
                if (n + t.length > 7000 && out.length) break;
                out.unshift(t); n += t.length;
            }
            return out.join("\n\n");
        };
        // Ask in a tab: q is a typed question (a follow-up when the tab has messages), or nothing for the tab's own task
        // o.note: context you typed before asking a tab's own task. o.redo: {aId, ts, qTs} to ask a saved answer again; the
        // new answer takes the old one's place and only the messages before it are sent along
        const askChat = async (k, q, extra, o) => {
            o = o || {};
            if (!cur() || chatBad) return;
            if (lives[k]) lives[k].ctl.abort();
            const ctl = new AbortController();
            let prompt, qText, sub;
            const note = String(o.note || "").trim();
            if (q) {
                const h = history(k, o.redo ? o.redo.qTs : null);
                const t = h ? `Answer my follow-up question: ${q}\nKeep to what I ask. Stay consistent with what you said before, unless it was wrong: then say so plainly and correct it.` : k === "ask" ? q : `${q} (this is about: ${tLabel(k)})`;
                prompt = ctx(t, (extra || "") + (h ? `Our conversation so far in "${tLabel(k)}" (my code may have changed since; the code above is my code now):\n"""\n${h}\n"""\n` : ""), { follow: !!h }).prompt;
                qText = q; sub = h ? "Follow-up" : tLabel(k);
            } else {
                const r = ctx(CE_TASKS[k], (extra || "") + (note ? `What I want you to keep in mind:\n"""\n${note.slice(0, 1200)}\n"""\n` : ""));
                prompt = r.prompt; qText = runLabel(k) + (note ? "\n" + note : ""); sub = tLabel(k) + " · code as of " + ago(Date.now());
            }
            const lv = lives[k] = { ctl, q: o.redo ? "" : qText, text: "", by: "", sub, wait: "Thinking...", redo: o.redo || null };
            if (mode === "code" && !wide()) setView("ai");
            if (wide() && !aiOpen && !swapped) setAi(true, true); // opened for this answer; it still starts folded next time
            drawn = ""; drawChat();
            const r = await window.__aiStream(prompt, { deep: true, signal: ctl.signal, onPart: (t, by) => { lv.text = t; lv.by = by; if (!liveRaf) liveRaf = requestAnimationFrame(() => { liveRaf = 0; liveDraw(k); }); }, onStatus: (s) => { lv.wait = s; liveDraw(k); } });
            if (lives[k] !== lv) return; // replaced by a newer question in this tab
            delete lives[k];
            const back = q || note; // a typed question or note goes back into the box if nothing came
            const fail = () => { drawn = ""; drawChat(); if (back && !o.redo) { const i = $(".ce-ask textarea"); if (k === chatTab && !i.value) i.value = back; } };
            // Saves the question and its answer; asked again, the new answer replaces the old one in its place
            const keep = (t, by) => {
                if (o.redo) return chatSave((x) => { const l = x.ch[k] = x.ch[k] || [], j = l.findIndex((m) => m.id === o.redo.aId); if (j >= 0) l[j] = { id: o.redo.aId, ts: Date.now(), del: 1 }; l.push({ id: mid(), ts: o.redo.ts + 0.5, r: "a", t, by, sub }); });
                const now = Date.now();
                return chatAdd(k, [...(qText ? [{ id: mid(), ts: now, r: "q", t: qText }] : []), { id: mid(), ts: now + 1, r: "a", t, by, sub }]);
            };
            if (r.stop) { if (lv.text.trim().length > 40) await keep(lv.text.trim() + "\n\n(stopped)", lv.by); else fail(); return; }
            if (r.msg === "nokey") { fail(); return tellErr(k, "", true, r.bad); }
            if (!r.text) { fail(); return tellErr(k, r.msg || "No answer."); }
            const saved = await keep(r.text + (r.msg ? "\n\n(" + r.msg + ")" : ""), r.by);
            if (!saved) { drawn = ""; drawChat(); }
        };
        // Retry on an answer: the same question again (a tab's own task with the code as it is now)
        const retry = (aId) => {
            const k = chatTab, l = chatLive(chat, k), i = l.findIndex((m) => m.id === aId);
            if (i < 0 || lives[k] || k === "next" || k === "line") return;
            const a = l[i], qm = i > 0 && l[i - 1].r === "q" ? l[i - 1] : null;
            const redo = { aId, ts: a.ts, qTs: qm ? qm.ts : a.ts };
            const task = k !== "ask" && (!qm || qm.t.split("\n")[0] === runLabel(k));
            if (task) return askChat(k, "", "", { note: qm ? qm.t.split("\n").slice(1).join("\n") : "", redo });
            if (qm) return askChat(k, qm.t, "", { redo });
        };
        const runTab = (k, note) => {
            if (k === "next" || k === "line") return askLine(k, false, note);
            if (k === "answer" && !window.confirm("Show a full solution? Trying with a hint first usually sticks better.")) return false;
            return askChat(k, "", "", { note });
        };
        const askPanel = (task, title, extra) => (typeof task === "string" ? (setTab("ask"), askChat("ask", task, extra)) : askChat(Object.keys(CE_TASKS).find((k) => CE_TASKS[k] === task) || "ask", "", extra));
        // A hint or explanation on one line, drawn under that line, and kept in its tab
        const askLine = async (kind, auto, note) => {
            const t = cur();
            if (!t) return;
            if (!view) { if (writeMode && CM) setWrite(false); if (!view) { if (window.__toast) window.__toast("Line hints need the full editor. It didn't load, so use Approach or Ask instead."); return; } }
            if (writeMode) setWrite(false);
            if (!placeCur && !placeCtl) placeClose(); // a done sheet would cover the new hint
            if (lineCtl) lineCtl.abort();
            if (!auto) clearTimeout(coachT);
            const ctl = lineCtl = new AbortController();
            lineAuto = !!auto;
            const h = view.state.selection.main.head, ln = view.state.doc.lineAt(h), was = view.state.doc.toString().split("\n");
            const task = CE_TASKS[kind === "next" ? "next" : "line"];
            note = String(note || "").trim();
            const { prompt } = ctx(task, note ? `What I want you to keep in mind:\n"""\n${note.slice(0, 1200)}\n"""\n` : "");
            const id = "h" + Date.now().toString(36);
            const hint = { id, kind, auto: auto ? 1 : 0, pos: ln.from, title: kind === "next" ? (ln.text.trim() ? "Hint for the line after " + ln.number : "Hint for line " + ln.number) : "Line " + ln.number, text: "", busy: 1, show: 0, by: "" };
            putHints(hints().filter((x) => x.kind !== kind || !auto).filter((x) => x.pos !== ln.from || x.kind !== kind).concat(hint).slice(-6));
            const upd = (o) => { const list = hints().map((x) => (x.id === id ? Object.assign({}, x, o) : x)); if (list.some((x) => x.id === id)) putHints(list); };
            const k = kind === "next" ? "next" : "line", qText = (kind === "next" ? "After line " : "Line ") + ln.number + (ln.text.trim() ? ": " + clip(ln.text.trim(), 120) : "") + (auto ? " (line by line)" : "") + (note ? "\n" + note : "");
            const lv = lives[k] = { ctl, q: qText, text: "", by: "", sub: tLabel(k), wait: "Thinking..." };
            if (k === chatTab) { drawn = ""; drawChat(); }
            hintReveal(id);
            let raf = 0, liveT = "", shown = false;
            const r = await window.__aiStream(prompt, { deep: !auto, signal: ctl.signal, onPart: (tx, by) => { liveT = tx; lv.text = kind === "next" ? ceParseNext(tx).hint : tx; lv.by = by; if (!raf) raf = requestAnimationFrame(() => { raf = 0; upd({ text: liveT, by }); liveDraw(k); if (!shown && liveT) { shown = true; hintReveal(id); } }); } });
            if (raf) cancelAnimationFrame(raf);
            if (lives[k] === lv) delete lives[k];
            if (ctl !== lineCtl) { if (view && hints().some((x) => x.id === id && x.busy)) putHints(hints().filter((x) => x.id !== id)); drawn = ""; drawChat(); return; }
            lineCtl = null; lineAuto = false;
            if (r.stop) { putHints(hints().filter((x) => x.id !== id)); drawn = ""; drawChat(); return; }
            if (auto && !r.text) {
                // Line by line rests for a while after a limit, a missing key or no connection, and says why in the box
                coachHold = Date.now() + (r.msg === "nokey" ? 600000 : /limit/.test(r.msg || "") ? 120000 : 45000);
                if (r.msg === "nokey") r = { msg: "Line by line needs a free AI key. Open AI help and tap a task to add one." };
            }
            if (r.msg === "nokey") { putHints(hints().filter((x) => x.id !== id)); setView(wide() ? mode : "ai"); if (wide() && !swapped) setAi(true, true); setTab(k); return tellErr(k, "", true, r.bad); }
            // The line the answer says it fixes: kept with its text then, so it is only replaced while it is still that line
            const pn = kind === "next" ? ceParseNext(r.text || "") : null, rp = pn && pn.line && pn.rp >= 1 && pn.rp <= was.length && was[pn.rp - 1].trim() ? pn.rp : 0;
            upd({ text: r.text || r.msg || "No answer.", by: r.by || "", busy: 0, rp, rt: rp ? was[rp - 1] : "", n0: ln.number });
            hintReveal(id);
            if (!r.text) { drawn = ""; drawChat(); return; }
            const now = Date.now();
            chatAdd(k, [{ id: mid(), ts: now, r: "q", t: qText }, { id: mid(), ts: now + 1, r: "a", t: pn ? (pn.hint || (pn.line ? "" : r.text)) + (rp ? "\n\nFixes your line " + rp + (pn.why ? ": " + pn.why : ".") : "") || r.text : r.text, x: pn ? pn.line : "", rp, rt: rp ? was[rp - 1] : "", wy: pn && rp ? pn.why : "", lang: t.lang, by: r.by, sub: tLabel(k) }]);
        };
        // ── Put in code: an answer's code, or a hint's line, goes into the editor at the right place ──
        // The AI is asked where the code belongs in the code as it is now, and which of my lines it corrects. A preview
        // shows the lines that go and the lines that come; Apply makes it one undo step. A next-line hint goes straight
        // under its line (or over a half-written or wrong version of it), with Undo beside it.
        const CE_FENCE = { py: "python", python: "python", python3: "python", java: "java", go: "go", golang: "go", rust: "rust", rs: "rust", js: "javascript", javascript: "javascript", jsx: "javascript", node: "javascript", mjs: "javascript", ts: "typescript", typescript: "typescript", tsx: "typescript" };
        const CE_BIG = 12000; // longer code: the AI sees the lines around the spot, not all of it
        let placeCtl = null, placeCur = null, placeLast = null, placeT = 0;
        const codeNow = () => { const t = cur(); if (!t) return ""; if (writeMode || !view) { clearTimeout(taT); taSync(); } return t.code; };
        const caretLine = () => {
            if (writeMode || !view) { const ta = $(".ce-ta"); return ta.value.slice(0, ta.selectionStart).split("\n").length; }
            return view.state.doc.lineAt(view.state.selection.main.head).number;
        };
        const normL = (s) => String(s).replace(/\s+/g, " ").trim();
        const indOf = (s) => (String(s).match(/^[ \t]*/) || [""])[0];
        const lev = (a, b) => {
            let p = Array.from({ length: b.length + 1 }, (x, i) => i);
            for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
            return p[b.length];
        };
        // A line I started or got slightly wrong: the same line, a start of it, or close to it
        const nearSame = (a, b) => {
            a = normL(a); b = normL(b);
            if (!a || !b) return false;
            if (a === b || (a.length >= 3 && b.startsWith(a))) return true;
            if (Math.max(a.length, b.length) > 200) return false;
            return 1 - lev(a, b) / Math.max(a.length, b.length) >= 0.6;
        };
        const snipLines = (s) => {
            let L = ceNorm(String(s || "")).replace(/\t/g, (x) => x).split("\n");
            while (L.length && !L[0].trim()) L.shift();
            while (L.length && !L[L.length - 1].trim()) L.pop();
            // Line numbers copied from my code by the AI ("12| x = 1") are not part of it
            if (L.length && L.filter((x) => x.trim()).every((x) => /^\s*\d+\s?\|/.test(x))) L = L.map((x) => x.replace(/^\s*\d+\s?\| ?/, ""));
            return L;
        };
        // Where the non-blank lines of want stand one after another in lines, ignoring blank lines and spacing (1-based, 0 if not)
        const findRun = (lines, want) => {
            const w = want.map(normL).filter(Boolean), idx = [];
            if (!w.length) return 0;
            lines.forEach((l, i) => { if (normL(l)) idx.push(i); });
            for (let s0 = 0; s0 + w.length <= idx.length; s0++) {
                let ok = true;
                for (let j = 0; j < w.length && ok; j++) if (normL(lines[idx[s0 + j]]) !== w[j]) ok = false;
                if (ok) return idx[s0] + 1;
            }
            return 0;
        };
        // The one place where these exact lines are (1-based), or 0 when they are nowhere or in more than one place
        const onlyAt = (lines, seq) => {
            let at = 0;
            for (let i = 0; i + seq.length <= lines.length; i++) {
                let ok = true;
                for (let j = 0; j < seq.length && ok; j++) if (lines[i + j] !== seq[j]) ok = false;
                if (ok) { if (at) return 0; at = i + 1; }
            }
            return at;
        };
        // Lines that stay the same at either end are not part of the change
        const shrink = (p) => {
            while (p.old.length && p.add.length && p.old[0] === p.add[0]) { p.old.shift(); p.add.shift(); p.s++; }
            while (p.old.length && p.add.length && p.old[p.old.length - 1] === p.add[p.add.length - 1]) { p.old.pop(); p.add.pop(); p.e--; }
            return p;
        };
        // Indent a block of lines to start at ind, keeping its own inner indentation
        const reIndent = (L, ind) => {
            const min = Math.min(...L.filter((x) => x.trim()).map((x) => indOf(x).length));
            return L.map((x) => (x.trim() ? ind + x.slice(Math.min(min, indOf(x).length)) : ""));
        };
        const opens = (s) => /[:{([]\s*$/.test(String(s).replace(/\s+(#|\/\/).*$/, ""));
        const unitOf = () => CE_LANGS[cur().lang].unit;
        // A plan at my cursor: over a blank line, or under the line I'm on
        const planAtCaret = (add, lines, ln) => {
            const A = lines[ln - 1] != null ? lines[ln - 1] : "";
            if (!A.trim()) {
                let ind = indOf(A);
                if (!ind) { let k = ln - 2; while (k >= 0 && !lines[k].trim()) k--; if (k >= 0) ind = indOf(lines[k]) + (opens(lines[k]) ? unitOf() : ""); }
                return { s: ln, e: ln, old: [A], add: reIndent(add, ind) };
            }
            return { s: ln + 1, e: ln, old: [], add: reIndent(add, indOf(A) + (opens(A) ? unitOf() : "")) };
        };
        const placeBox = () => {
            let b = $(".ce-place");
            if (!b) { b = document.createElement("div"); b.className = "ce-place"; b.setAttribute("role", "region"); b.setAttribute("aria-label", "Put in code"); b.setAttribute("aria-live", "polite"); $(".ce-code").appendChild(b); }
            b.hidden = false;
            return b;
        };
        const placeClose = () => {
            clearTimeout(placeT);
            if (placeCtl) { placeCtl.abort(); placeCtl = null; }
            placeCur = null;
            const b = $(".ce-place");
            if (b) { b.hidden = true; b.textContent = ""; }
        };
        // o: { title, note, warn, plan, btns: [[action, label, kind]] }
        const placeShow = (o) => {
            clearTimeout(placeT);
            const b = placeBox();
            b.textContent = "";
            b.classList.toggle("is-busy", !!o.busy);
            const h = document.createElement("p"); h.className = "ce-place__h"; h.textContent = o.title; b.appendChild(h);
            if (o.note) { const n = document.createElement("p"); n.className = "ce-place__n"; n.textContent = o.note; b.appendChild(n); }
            if (o.warn) { const n = document.createElement("p"); n.className = "ce-place__n ce-place__w"; n.textContent = o.warn; b.appendChild(n); }
            if (o.hint) { const n = document.createElement("div"); n.className = "ce-place__n ce-place__hint"; mdRender(n, o.hint); b.appendChild(n); }
            if (o.plan) b.appendChild(diffEl(o.plan));
            const row = document.createElement("div"); row.className = "ce-place__row";
            (o.btns || []).forEach(([a, label, kind]) => { const x = document.createElement("button"); x.type = "button"; x.dataset.pl = a; x.textContent = label; if (kind) x.className = kind === "p" ? "btn btn-primary" : "ce-place__q"; row.appendChild(x); });
            b.appendChild(row);
            const first = row.querySelector(".btn-primary") || row.querySelector("button");
            const ae = document.activeElement;
            if (first && !(ae && ae.closest && ae.closest(".cm-editor, .ce-ta"))) first.focus({ preventScroll: true }); // typing in the code keeps the keyboard
            return b;
        };
        // What goes and what comes, with the line numbers, and two lines either side
        const diffEl = (p) => {
            const lines = p.snap.split("\n"), box = document.createElement("div"), MAX = 40;
            box.className = "ce-diff";
            const row = (cls, n, t) => { const r = document.createElement("div"); r.className = "ce-diff__r " + cls; const g = document.createElement("span"); g.className = "ce-diff__n"; g.textContent = n; const c = document.createElement("span"); c.className = "ce-diff__t"; c.textContent = t === "" ? " " : t; r.append(g, c); box.appendChild(r); };
            const more = (n, w) => { const r = document.createElement("div"); r.className = "ce-diff__r is-more"; r.textContent = "… " + n + " more " + w; box.appendChild(r); };
            for (let i = Math.max(1, p.s - 2); i < p.s && i <= lines.length; i++) row("is-ctx", i, lines[i - 1]);
            p.old.slice(0, MAX).forEach((t, i) => row("is-del", "−" + (p.s + i), t));
            if (p.old.length > MAX) more(p.old.length - MAX, "lines go");
            p.add.slice(0, MAX).forEach((t) => row("is-add", "+", t));
            if (p.add.length > MAX) more(p.add.length - MAX, "lines come");
            for (let i = p.e + 1; i <= Math.min(lines.length, p.e + 2); i++) if (!(i === lines.length && lines[i - 1] === "")) row("is-ctx", i, lines[i - 1]);
            return box;
        };
        const where = (p) => (!p.old.length ? (p.s <= 1 ? "Adds " + p.add.length + (p.add.length === 1 ? " line" : " lines") + " at the top" : "Adds " + p.add.length + (p.add.length === 1 ? " line" : " lines") + " after line " + (p.s - 1))
            : !p.add.length ? "Removes " + (p.s === p.e ? "line " + p.s : "lines " + p.s + " to " + p.e)
            : "Replaces " + (p.s === p.e ? "line " + p.s : "lines " + p.s + " to " + p.e) + " with " + p.add.length + (p.add.length === 1 ? " line" : " lines"));
        const jumpTo = (ln) => {
            if (writeMode || !view) { const ta = $(".ce-ta"), lh = parseFloat(getComputedStyle(ta).lineHeight) || 20; ta.scrollTop = Math.max(0, (ln - 1) * lh - ta.clientHeight / 3); if (writeMode) wPaint(); return; }
            const d = view.state.doc, pos = d.line(Math.max(1, Math.min(d.lines, ln))).from;
            view.dispatch({ effects: CM.EditorView.scrollIntoView(pos, { y: "center" }) });
        };
        const preview = (p, note) => {
            placeCur = p;
            const big = p.old.length >= 15 || (p.old.length > 3 && p.old.length > 2 * p.add.length + 2);
            placeShow({ title: where(p), note, warn: big ? "This takes out " + p.old.length + " of your lines. Check them above before you apply it." : "", plan: p, btns: [["apply", "Apply", "p"], ["cancel", "Cancel"]] });
            jumpTo(p.s);
        };
        // Put it in. The code may have changed since the preview: then the same lines are looked for, and if they are
        // not in exactly one place nothing is changed.
        const placeApply = (p) => {
            if (!p) return;
            if (!st.tabs.some((x) => x.id === p.tab)) { placeShow({ title: "That solution was deleted, so there's nowhere to put this.", btns: [["cancel", "Close"]] }); return; }
            if (st.act !== p.tab) switchTo(p.tab);
            const code = codeNow(), lines = code.split("\n");
            let s = p.s, e = p.e;
            if (code !== p.snap) {
                const was = p.snap.split("\n");
                if (p.old.length) { const at = onlyAt(lines, p.old); s = at; e = at + p.old.length - 1; }
                else if (p.s <= 1) { s = 1; e = 0; }
                else { const at = was[p.s - 2] && was[p.s - 2].trim() ? onlyAt(lines, [was[p.s - 2]]) : 0; s = at ? at + 1 : 0; e = at; }
                if (!s) { placeShow({ title: "Your code changed since, so this wasn't put in.", note: "Tap Put in code again to place it in the code as it is now.", btns: [["cancel", "Close"]] }); return; }
            }
            const ls = (i) => { let o = 0; for (let k = 0; k < i - 1; k++) o += lines[k].length + 1; return o; };
            let from, to, insert = p.add.join("\n");
            if (e >= s) { from = ls(s); to = ls(e) + lines[e - 1].length; }
            else if (s <= lines.length) { from = to = ls(s); insert += "\n"; }
            else { from = to = code.length; insert = (code.length ? "\n" : "") + insert; }
            const len = p.add.join("\n").length, at = insert.startsWith("\n") && e < s && s > lines.length ? from + 1 : from;
            if (writeMode || !view) {
                const ta = $(".ce-ta"), h = wh(p.tab);
                h.last = 0;
                ta.setRangeText(insert, from, to, "end");
                try { ta.setSelectionRange(at, at + len); } catch (x) { /* hidden */ }
                taSync(); h.last = 0;
            } else {
                view.dispatch({ changes: { from, to, insert }, selection: CM.EditorSelection.range(at, at + len), userEvent: "input.ai", effects: CM.EditorView.scrollIntoView(at, { y: "center" }) });
            }
            const t = cur();
            placeLast = { tab: p.tab, code: t.code };
            const n0 = s, n1 = s + Math.max(p.add.length, 1) - 1;
            jumpTo(n0);
            placeCur = null;
            const fixed = p.show && p.old.length === 1 && p.old[0].trim() && p.add.length;
            placeShow({ title: (fixed ? "Fixed line " + n0 : p.add.length ? (n0 === n1 ? "Put in at line " + n0 : "Put in at lines " + n0 + " to " + n1) : "Removed") + (!fixed && p.old.length && p.add.length ? ", over " + p.old.length + (p.old.length === 1 ? " line of yours" : " lines of yours") : "") + ".",
                note: p.show ? p.why : "Undo puts your code back as it was.", hint: p.show ? p.hint : "", plan: p.show ? p : null, btns: [["undo", "Undo"], ["cancel", "Close"]] });
            const stay = () => { const b = $(".ce-place"); if (b && !b.hidden && !placeCur && !placeCtl && (b.contains(document.activeElement) || b.matches(":hover"))) { placeT = setTimeout(stay, 4000); return; } if (b && !b.hidden && !placeCur && !placeCtl) placeClose(); };
            placeT = setTimeout(stay, p.show ? 20000 : 9000);
        };
        const placeUndo = () => {
            const l = placeLast, t = cur();
            placeLast = null;
            if (!l || !t || t.id !== l.tab || codeNow() !== l.code) { placeShow({ title: "Your code changed after it was put in.", note: "Use Undo in the toolbar to step back.", btns: [["cancel", "Close"]] }); return; }
            if (writeMode || !view) wStep(true); else CM.undo(view);
            placeShow({ title: "Taken out again. Your code is as it was.", btns: [["cancel", "Close"]] });
            placeT = setTimeout(placeClose, 4000);
        };
        const toCode = () => { if (!wide()) setView("code"); };
        // The AI works out the spot in my code as it is now
        const placeByAi = async (add, why, near) => {
            const t = cur(), snap = codeNow(), lines = snap.split("\n"), n = lines.length, L = CE_LANGS[t.lang].name, caret = caretLine();
            const fallback = (note) => { const p = planAtCaret(add, lines, Math.min(near || caret, n)); p.tab = t.id; p.snap = snap; shrink(p); if (!p.old.length && !p.add.length) return placeShow({ title: "That's already in your code.", btns: [["cancel", "Close"]] }); preview(p, note); };
            if (window.__aiReady && !(await window.__aiReady())) return fallback("Without an AI key I can't tell where it belongs, so it goes at your cursor. Move it if it belongs elsewhere.");
            if (placeCtl) placeCtl.abort();
            const ctl = placeCtl = new AbortController();
            placeShow({ title: "Finding the right place in your code...", busy: 1, btns: [["cancel", "Stop"]] });
            let lo = 1, hi = n;
            if (snap.length > CE_BIG) { const c0 = near || caret; lo = Math.max(1, c0 - 110); hi = Math.min(n, c0 + 110); }
            const shown = lines.slice(lo - 1, hi).map((l, i) => lo + i + "| " + l).join("\n");
            const prompt = `I am practising "${String(c.title || "").slice(0, 120)}" in ${L}. I want to put this ${L} code into my code${why ? " (" + why + ")" : ""}:\n"""\n${add.join("\n").slice(0, 6000)}\n"""\n\nMy code now, with line numbers added that are not part of the code${lo > 1 || hi < n ? `. Only lines ${lo} to ${hi} of ${n} are shown` : ""}:\n"""\n${shown || "(empty)"}\n"""\n${near ? `It is meant to go just after line ${near}.\n` : ""}My cursor is on line ${caret}.\n\nWork out where it belongs and which of my lines it should replace. If some of my lines there try to do the same thing but are wrong or half written, replace them so that the result is correct. Never remove or change my lines that have nothing to do with it, and don't add anything else. Fit it to my code: the same indentation and my variable names where it clearly means them.\nReply in exactly this form and nothing else:\nSTART: the first line number to replace\nEND: the last line number to replace, or START minus 1 to insert before line START without replacing anything\n\`\`\`\nthe final lines that go there, indented as they will be in my code, without line numbers\n\`\`\``;
            const r = await window.__aiStream(prompt, { signal: ctl.signal });
            if (ctl !== placeCtl) return;
            placeCtl = null;
            if (r.stop) return placeClose();
            if (codeNow() !== snap || cur().id !== t.id) return placeShow({ title: "Your code changed while I was looking.", note: "Tap Put in code again to place it in the code as it is now.", btns: [["cancel", "Close"]] });
            const tx = String(r.text || ""), mS = tx.match(/START:\s*(\d+)/i), mE = tx.match(/END:\s*(-?\d+)/i), mC = tx.match(/```[^\n]*\n([\s\S]*?)```/);
            let s = mS ? +mS[1] : 0, e = mE ? +mE[1] : -9;
            const got = mC ? snipLines(mC[1]) : [];
            if (!r.text) return fallback((r.msg === "nokey" ? "Without an AI key" : "The AI didn't answer, so") + " it goes at your cursor. Move it if it belongs elsewhere.");
            if (!s || e < s - 1 || s < lo || s > hi + 1 || e > hi || !got.length) return fallback("I couldn't work out the best place, so it goes at your cursor. Move it if it belongs elsewhere.");
            const p = { tab: t.id, snap, s, e, old: lines.slice(s - 1, e), add: got };
            shrink(p);
            if (!p.old.length && !p.add.length) return placeShow({ title: "That's already in your code.", note: "Nothing would change.", btns: [["cancel", "Close"]] });
            preview(p, r.by ? "Placed by " + r.by + ". Check it before you apply it." : "");
        };
        // An answer's code block (or a hint's line) to put in
        const placeCode = async (text, lang, near, why) => {
            const t = cur();
            if (!t) return;
            placeClose();
            toCode();
            const add = snipLines(text);
            if (!add.length) return placeShow({ title: "There's no code in that to put in.", btns: [["cancel", "Close"]] });
            if (add.join("\n").length > CE_CODE_MAX) return placeShow({ title: "That's too long to put in.", btns: [["cancel", "Close"]] });
            const k = CE_FENCE[String(lang || "").toLowerCase()];
            if (k && k !== t.lang) {
                placeCur = { lang: k, text, near, why };
                return placeShow({ title: "This is " + CE_LANGS[k].name + " code, and this tab is " + CE_LANGS[t.lang].name + ".", btns: [["newtab", "Put it in a new " + CE_LANGS[k].name + " tab", "p"], ["here", "Put it in this tab anyway"], ["cancel", "Cancel"]] });
            }
            const snap = codeNow(), lines = snap.split("\n");
            if (!snap.trim()) { const p = { tab: t.id, snap, s: 1, e: lines.length, old: lines, add: reIndent(add, "") }; return preview(p, "Your editor is empty, so this becomes your code."); }
            const whole = add.length >= 3 && /^\s*(class |def |func |fn |function |public |impl |type |const \w+ = \(|var \w+ = function)/m.test(add.join("\n"));
            if (isStarter(t) && whole) { const p = { tab: t.id, snap, s: 1, e: lines.length, old: lines, add }; return preview(p, "Your tab has only the starter code, so this takes its place."); }
            const there = findRun(lines, add);
            if (there) { placeCur = { text, near, why, force: 1 }; jumpTo(there); return placeShow({ title: "That's already in your code" + (add.length > 1 ? ", from line " : ", at line ") + there + ".", btns: [["cancel", "Close", "p"], ["again", "Place it again anyway"]] }); }
            await placeByAi(add, why, near);
        };
        // A next-line hint: straight under its line, or over a blank line, or over my wrong or half-written try at it
        // (the line the AI named, or one that starts the same way and isn't finished). Put in at once, with the change,
        // the reason and Undo shown under the code.
        const BLOCK_KW = /^(def|class|for|while|if|elif|else|try|except|finally|with|async|func|fn|function|public|private|protected|static|impl|match|switch|case|do|loop)\b/;
        const firstWord = (s) => (normL(s).match(/^[A-Za-z_$][\w$]*/) || [""])[0];
        const openBr = (s) => { let n = 0; for (const ch of String(s)) { if ("([{".includes(ch)) n++; else if (")]}".includes(ch)) n--; } return n > 0; };
        // x looks like an unfinished start of want: a prefix of it, or the same first word with brackets left open or a
        // block line without its ending (":" in Python, "{" elsewhere)
        const halfDone = (x, want) => {
            const a = normL(x), b = normL(want);
            if (!a || a === b) return false;
            if (a.length >= 3 && b.startsWith(a)) return true;
            const w = firstWord(a);
            if (!w || w !== firstWord(b) || a.length >= b.length) return false;
            if (openBr(a)) return true;
            if (!BLOCK_KW.test(a)) return false;
            return cur().lang === "python" ? /:$/.test(b) && !/:$/.test(a) : /\{$/.test(b) && !/[{;}]$/.test(a);
        };
        const placeNext = (line, ln, viaAi, o) => {
            const t = cur();
            if (!t) return;
            o = o || {};
            placeClose();
            toCode();
            const want = snipLines(line);
            if (view && want.length === 1) { const hs = hints(), keep = hs.filter((x) => x.kind !== "next" || x.busy || normL(ceParseNext(x.text).line) !== normL(want[0])); if (keep.length !== hs.length) putHints(keep); } // the hint box for this line has done its job
            if (want.length !== 1) return placeCode(line, "", ln, "the next line after line " + ln);
            const snap = codeNow(), lines = snap.split("\n"), A = lines[ln - 1], B = lines[ln], w = want[0];
            if (A == null) return placeCode(line, "", null, "the next line I should write");
            const there = A.trim() && normL(A) === normL(w) ? ln : B != null && normL(B) === normL(w) ? ln + 1 : 0;
            if (there) { jumpTo(there); return placeShow({ title: "That line is already there, at line " + there + ".", btns: [["cancel", "Close"]] }); }
            // The line it fixes: the one the AI named, while it still reads as it did, then mine that look unfinished
            let fix = 0;
            const ok = (n) => n >= 1 && n <= lines.length && lines[n - 1].trim() && Math.abs(n - ln) <= 3;
            if (o.rp && ok(o.rp) && (o.rt == null || o.rt === "" || lines[o.rp - 1] === o.rt) && (firstWord(lines[o.rp - 1]) === firstWord(w) || nearSame(lines[o.rp - 1], w))) fix = o.rp;
            if (!fix && A.trim() && halfDone(A, w)) fix = ln;
            if (!fix && !A.trim()) { let k = ln - 1; while (k >= 1 && k >= ln - 2 && !lines[k - 1].trim()) k--; if (k >= 1 && k >= ln - 2 && halfDone(lines[k - 1], w)) fix = k; }
            if (!fix && B != null && B.trim() && nearSame(B, w)) fix = ln + 1;
            let p;
            const own = indOf(w);
            if (fix) { const X = lines[fix - 1]; p = { s: fix, e: fix, old: [X], add: [(own || indOf(X)) + w.trim()] }; }
            else if (!A.trim()) p = planAtCaret(want, lines, ln);
            else if (B != null && !B.trim()) p = { s: ln + 1, e: ln + 1, old: [B], add: [(own || indOf(A) + (opens(A) ? unitOf() : "")) + w.trim()] };
            else p = { s: ln + 1, e: ln, old: [], add: [(own || indOf(A) + (opens(A) ? unitOf() : "")) + w.trim()] };
            p.tab = t.id; p.snap = snap;
            p.why = fix ? (fix === o.rp && o.why ? o.why : "Your line " + fix + " looked like an unfinished or wrong try at this line.") : "";
            p.hint = String(o.hint || "").trim();
            p.show = 1;
            if (viaAi) return preview(p);
            placeApply(p);
        };
        const placeAct = (a) => {
            const p = placeCur;
            if (a === "cancel") return placeClose();
            if (a === "apply") return placeApply(p);
            if (a === "undo") return placeUndo();
            if (a === "keys" && window.__aiKeys) return window.__aiKeys();
            if (!p) return placeClose();
            if (a === "newtab") { placeClose(); const nt = addTab(p.lang, ""); if (!nt) return; return placeCode(p.text, "", p.near, p.why); }
            if (a === "here") { placeClose(); return placeCode(p.text, "", p.near, p.why); }
            if (a === "again") { placeClose(); toCode(); return placeByAi(snipLines(p.text), p.why, p.near); }
        };
        // ── Pins: answers added to the problem page ──
        const pinsBox = document.createElement("section");
        pinsBox.className = "ce-pins";
        pinsBox.setAttribute("aria-label", "Your notes from AI help");
        pinsBox.hidden = true;
        // Below the question (after its examples and constraints), before the page's own next section
        const pinSpot = () => {
            const q = [...main.querySelectorAll("h2, h3")].find((h) => /^(question|problem|description|statement)\b/i.test(h.textContent.trim()));
            if (!q) { const bar = main.querySelector(".nc-pbar"); if (bar) bar.after(pinsBox); else main.prepend(pinsBox); return; }
            const lvl = +q.tagName[1];
            let n = q.nextElementSibling;
            while (n && !(/^H[1-6]$/.test(n.tagName) && +n.tagName[1] <= lvl && !/^(example|constraint)/i.test(n.textContent.trim()))) n = n.nextElementSibling;
            if (n === pinsBox) return;
            if (n) n.before(pinsBox); else q.parentElement.appendChild(pinsBox);
        };
        let pinOpen = ""; // the note whose colour, Copy and Remove are showing
        const drawPins = () => {
            const list = chat.pins.filter((p) => !p.del);
            pinsBox.hidden = !list.length;
            pinsBox.textContent = "";
            if (!list.length) { if (pinsBox.isConnected) pinsBox.remove(); if (swapped && !closed) drawQ(); return; }
            pinSpot();
            // One section per chat the notes came from, in the order of the AI help tabs
            PIN_GROUPS.forEach((g) => {
                const mine = list.filter((p) => p.k === g);
                if (!mine.length) return;
                const sec = document.createElement("div");
                sec.className = "ce-pins__sec";
                const h = document.createElement("p"); h.className = "ce-pins__h"; h.textContent = pinGroupName(g); sec.appendChild(h);
                mine.forEach((p) => {
                    const e = document.createElement("div");
                    e.className = "ce-pin ce-pin--c" + p.c; e.dataset.pin = p.id;
                    const shown = p.id === pinOpen;
                    e.innerHTML = `<button type="button" class="ce-pin__more" data-pa="more" aria-expanded="${shown}" aria-label="Colour, copy or remove" title="Colour, copy or remove">&#8943;</button><div class="ce-pin__body"></div><div class="ce-pin__top"${shown ? "" : " hidden"}><span class="ce-pin__sw" role="group" aria-label="Colour">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="ce-sw ce-sw--c${n}" data-pa="c${n}" aria-label="${PIN_NAMES[n - 1]}" aria-pressed="${n === p.c}"></button>`).join("")}</span><button type="button" class="ce-pin__b" data-pa="copy">Copy</button><button type="button" class="ce-pin__b" data-pa="del">Remove</button></div>`;
                    mdRender(e.querySelector(".ce-pin__body"), pinTidy(p.t));
                    sec.appendChild(e);
                });
                pinsBox.appendChild(sec);
            });
            if (swapped && !closed) drawQ();
        };
        const pinClick = (e) => {
            const b = e.target.closest("[data-pa]"), box = e.target.closest("[data-pin]");
            if (!b || !box) return;
            const id = box.dataset.pin, p = chat.pins.find((x) => x.id === id), a = b.dataset.pa;
            if (!p) return;
            if (a === "more") { const tools = box.querySelector(".ce-pin__top"), on = tools.hidden; tools.hidden = !on; b.setAttribute("aria-expanded", String(on)); pinOpen = on ? id : ""; return; }
            if (a === "copy") { if (navigator.clipboard) navigator.clipboard.writeText(mdPlain(pinTidy(p.t))).then(() => { b.textContent = "Copied"; setTimeout(() => { b.textContent = "Copy"; }, 1200); }, () => {}); }
            else if (a === "del") { if (window.confirm("Remove this from the problem page? The answer stays in its AI chat.")) chatSave((x) => { x.pins = x.pins.map((y) => (y.id === id ? { id, ts: Date.now(), del: 1 } : y)); }); }
            else if (/^c[1-5]$/.test(a)) { const n = +a[1]; safe(() => localStorage.setItem("ce-pin-c", String(n))); chatSave((x) => { x.pins = x.pins.map((y) => (y.id === id && !y.del ? Object.assign({}, y, { c: n, ts: Date.now() }) : y)); }); }
        };
        pinsBox.addEventListener("click", pinClick);
        $(".ce-qbox__b").addEventListener("click", pinClick); // the copy of the question, while swapped
        // Choosing what to add: tap the parts of an answer (or keep none for the whole answer), pick a colour, Add
        const pickOpen = (msg) => {
            const k = msg.dataset.k, text = msg.dataset.text || "";
            if (!text) return;
            const sel = window.getSelection && window.getSelection(), body = msg.querySelector(".ce-msg__b");
            const selText = sel && !sel.isCollapsed && body.contains(sel.anchorNode) && body.contains(sel.focusNode) ? sel.toString().trim() : "";
            log.querySelectorAll(".ce-msg.is-picking").forEach((m) => pickClose(m));
            msg.classList.add("is-picking");
            body.textContent = "";
            const blocks = mdBlocks(text);
            if (!selText) blocks.forEach((b, i) => { const w = document.createElement("div"); w.className = "ce-pk"; w.dataset.i = i; w.setAttribute("role", "checkbox"); w.setAttribute("aria-checked", "false"); w.tabIndex = 0; mdRender(w, blockMd(b)); body.appendChild(w); });
            else { const w = document.createElement("div"); w.className = "ce-pk is-on"; w.dataset.sel = "1"; mdRender(w, selText); body.appendChild(w); msg.dataset.sel = selText; }
            let c0 = +safe(() => localStorage.getItem("ce-pin-c")) || 1;
            if (c0 < 1 || c0 > 5) c0 = 1;
            const bar = document.createElement("div");
            bar.className = "ce-pickbar";
            bar.innerHTML = `<p class="ce-pickbar__t">${selText ? "Your selection will be added." : "Tap the parts to add, or add the whole answer."}</p><div class="ce-pickbar__row"><span class="ce-pin__sw" role="radiogroup" aria-label="Colour">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="ce-sw ce-sw--c${n}" role="radio" data-pc="${n}" aria-label="${PIN_NAMES[n - 1]}" aria-checked="${n === c0}"></button>`).join("")}</span><button type="button" class="btn btn-primary" data-m="pinadd">${selText ? "Add selection" : "Add whole answer"}</button><button type="button" class="btn" data-m="pincancel">Cancel</button></div>`;
            msg.querySelector(".ce-msg__row").hidden = true;
            msg.appendChild(bar);
            msg.dataset.pcol = c0;
        };
        const pickClose = (msg) => {
            msg.classList.remove("is-picking");
            const bar = msg.querySelector(".ce-pickbar"); if (bar) bar.remove();
            const row = msg.querySelector(".ce-msg__row"); if (row) row.hidden = false;
            const b = msg.querySelector(".ce-msg__b"); b.textContent = ""; mdRender(b, msg.dataset.text || "");
            delete msg.dataset.sel;
        };
        const pickCount = (msg) => {
            const n = msg.querySelectorAll(".ce-pk.is-on:not([data-sel])").length, add = msg.querySelector('[data-m="pinadd"]');
            if (add && !msg.dataset.sel) add.textContent = n ? "Add " + n + " part" + (n === 1 ? "" : "s") : "Add whole answer";
        };
        const pickAdd = (msg) => {
            const k = msg.dataset.k, text = msg.dataset.text || "", blocks = mdBlocks(text);
            const on = [...msg.querySelectorAll(".ce-pk.is-on:not([data-sel])")].map((w) => blocks[+w.dataset.i]).filter(Boolean);
            const md = msg.dataset.sel || (on.length ? on.map((b, i) => (i && b.k === "li" && on[i - 1].k === "li" ? "\n" : i ? "\n\n" : "") + blockMd(b)).join("") : text);
            const pc = Math.min(5, Math.max(1, +msg.dataset.pcol || 1));
            safe(() => localStorage.setItem("ce-pin-c", String(pc)));
            pickClose(msg);
            chatSave((x) => { x.pins.push({ id: mid(), ts: Date.now(), t: pinTidy(md).slice(0, PIN_TEXT_MAX), c: pc, k }); }).then((r) => { if (r && window.__toast) window.__toast("Added below the question, under " + pinGroupName(k) + "."); });
        };
        const onHintClick = (e) => {
            const b = e.target.closest("[data-h]"), d = e.target.closest(".ce-hint");
            if (!b || !d || !view) return;
            e.preventDefault();
            const id = d.dataset.hint, h = hints().find((x) => x.id === id);
            if (!h) return;
            const a = b.dataset.h;
            if (a === "x") { if (h.busy && lineCtl) { lineCtl.abort(); lineCtl = null; } putHints(hints().filter((x) => x.id !== id)); }
            else if (a === "show") putHints(hints().map((x) => (x.id === id ? Object.assign({}, x, { show: x.show ? 0 : 1 }) : x)));
            else if (a === "insert") {
                const p = ceParseNext(h.text), at = view.state.doc.lineAt(Math.min(h.pos, view.state.doc.length)), sh = at.number - (h.n0 || at.number);
                putHints(hints().filter((x) => x.id !== id));
                placeNext(p.line, at.number, false, { rp: h.rp ? h.rp + sh : 0, rt: h.rt, why: p.why, hint: p.hint });
                if (!coarse()) view.focus();
            } else if (a === "again") { putHints(hints().filter((x) => x.id !== id)); askLine("next"); }
        };
        // Line by line: each time I start a new line (Enter, or the Enter key on the bar) and pause on it while it is still
        // empty, a hint for that line. Several Enters in a row ask once; a newer line stops the older request and its box.
        const COACH_WAIT = 1400, COACH_GAP = 3000;
        const drawCoach = () => {
            for (const b of panel.querySelectorAll('[data-a="coach"]')) {
                b.setAttribute("aria-pressed", String(coach));
                b.textContent = b.classList.contains("ce-auto") ? (coach ? "Auto: on" : "Auto") : "Line by line: " + (coach ? "on" : "off");
            }
        };
        const setCoach = (on) => {
            coach = !!on; coachHold = 0; coachKey = "";
            safe(() => localStorage.setItem("ce-coach", coach ? "1" : "0"));
            drawCoach();
            if (!coach) { clearTimeout(coachT); if (lineAuto && lineCtl) lineCtl.abort(); }
            if (window.__toast) window.__toast(coach ? (writeMode ? "Line by line is on. It works in the code editor, not the Write box." : "Line by line is on: start a new line and a hint shows under it.") : "Line by line is off. Next line still gives a hint when you tap it.");
        };
        const blankAtCaret = () => { if (!view) return false; const ln = view.state.doc.lineAt(view.state.selection.main.head); return !ln.text.trim(); };
        const coachFire = () => {
            coachT = 0;
            if (!coach || closed || !view || writeMode || document.visibilityState !== "visible") return;
            if (!blankAtCaret() || !view.state.selection.main.empty) return; // they're already writing the line
            if (lineCtl && !lineAuto) return; // a hint they asked for is on its way
            const now = Date.now();
            if (now < coachHold) return;
            if (navigator.onLine === false) { if (!coachOff && window.__toast) window.__toast("You're offline, so line by line hints wait until you're back online."); coachOff = true; return; }
            if (now - coachLast < COACH_GAP) { coachT = setTimeout(coachFire, COACH_GAP - (now - coachLast)); return; }
            const ln = view.state.doc.lineAt(view.state.selection.main.head), k = ln.number + ":" + view.state.doc.length + ":" + (ln.number > 1 ? view.state.doc.line(ln.number - 1).text : "");
            if (k === coachKey && hints().some((x) => x.kind === "next" && x.pos === ln.from)) return; // that hint is already showing
            coachKey = k; coachLast = now; coachOff = false;
            askLine("next", true);
        };
        const coachSoon = (u) => {
            const typedEnter = u.transactions.some((tr) => {
                if (!tr.isUserEvent("input") || tr.isUserEvent("input.ai") || tr.isUserEvent("input.paste") || tr.isUserEvent("input.fix") || tr.isUserEvent("input.drop")) return false;
                let s2 = ""; tr.changes.iterChanges((a, b, c2, d2, ins) => { s2 += ins.toString(); }); return s2.includes("\n");
            });
            const typed = u.transactions.some((tr) => (tr.isUserEvent("input") && !tr.isUserEvent("input.fix")) || tr.isUserEvent("delete"));
            if (typedEnter) {
                // The hint boxes of earlier lines would now sit between my lines: they go, and a request still on its way stops
                const caret = u.state.doc.lineAt(u.state.selection.main.head).number;
                const keep = hints().filter((x) => x.kind !== "next" || (!x.auto && x.busy) || (x.pos <= u.state.doc.length && u.state.doc.lineAt(x.pos).number >= caret));
                if (lineAuto && lineCtl) { lineCtl.abort(); lineCtl = null; lineAuto = false; }
                const left = keep.filter((x) => !(x.auto && x.busy));
                if (left.length !== hints().length) setTimeout(() => { if (view) putHints(left.filter((x) => hints().some((y) => y.id === x.id))); }, 0);
                clearTimeout(coachT); coachT = setTimeout(coachFire, COACH_WAIT);
            } else if (typed && coachT && !blankAtCaret()) { clearTimeout(coachT); coachT = 0; } // they went on writing the new line
        };
        // A new hint box below the bottom of the editor scrolls into view, as far as the line I'm on stays in view
        const hintReveal = (id) => requestAnimationFrame(() => {
            if (!view) return;
            const el = view.dom.querySelector('.ce-hint[data-hint="' + id + '"]');
            if (!el) return;
            const sc = view.scrollDOM.getBoundingClientRect(), r = el.getBoundingClientRect(), cr = view.coordsAtPos(view.state.selection.main.head);
            const over = r.bottom - sc.bottom + 8, room = cr ? cr.top - sc.top - 8 : over, by = Math.min(over, Math.max(0, room));
            if (by > 0) view.scrollDOM.scrollTop += by;
        });
        // ── Opening and closing ──
        const open = async (focus) => {
            if (!closed) return;
            if (ceNow && ceNow !== api) ceNow.close();
            closed = false; ceNow = api;
            if (!panel.isConnected) document.body.append(panel, fab);
            panel.hidden = false;
            root.classList.add("ce-on");
            safe(() => localStorage.setItem("ce-open", "1"));
            const w = +vGet("w");
            if (w) root.style.setProperty("--ce-w", Math.min(Math.max(w, 380), Math.round(innerWidth * 0.72)) + "px"); else root.style.removeProperty("--ce-w");
            const ah = +vGet("ah");
            if (ah) panel.style.setProperty("--ce-ai-h", Math.min(Math.max(ah, 15), 80) + "%"); else panel.style.removeProperty("--ce-ai-h");
            $(".ce-head .ce-swap").setAttribute("aria-pressed", String(swapped));
            $(".ce-split__l").textContent = swapped ? "Question" : "AI help";
            setView("code");
            drawn = ""; drawChat(); drawCoach();
            layout();
            window.dispatchEvent(new Event("resize"));
            unwatch = LS.watch ? LS.watch(onWatch) : null;
            try { CM = await cmLoad(); }
            catch (e) { failed = "load"; $(".ce-ed").innerHTML = '<p class="ce-load">The editor could not load. Check your connection, or save this book for offline use while online. The Write box still works.</p>'; }
            if (closed) return;
            let doc = null;
            try { doc = await encRead(key); } catch (e) { $(".ce-ed").innerHTML = '<p class="ce-load">Your code for this problem was saved under a different password, so it can\'t be opened here. Nothing was changed.</p>'; panel.classList.add("is-bad"); return; }
            if (closed) return;
            st = ceClean(doc);
            if (!st.tabs.length) { const t = newTab(safe(() => localStorage.getItem("ce-lang")) in CE_LANGS ? localStorage.getItem("ce-lang") : "python"); st.tabs.push(t); st.act = t.id; }
            if (!CM) { drawTabs(); setWrite(true); return; }
            comp = new CM.Compartment(); wrapComp = new CM.Compartment(); unitComp = new CM.Compartment(); fsComp = new CM.Compartment();
            makeHintField();
            const ed = $(".ce-ed");
            ed.innerHTML = "";
            view = new CM.EditorView({ parent: ed, state: makeState(cur()) });
            view.dom.addEventListener("click", onHintClick);
            view.dom.addEventListener("pointerdown", (e) => { if (e.target.closest && e.target.closest(".ce-hint button")) e.preventDefault(); });
            drawTabs(); status();
            if (focus && !coarse()) view.focus();
        };
        const close = (keepPref) => {
            if (closed) return;
            persist(true);
            keepState();
            if (lineCtl) lineCtl.abort(); lineCtl = null; // a chat answer still being written keeps going and is saved
            placeClose();
            clearTimeout(coachT);
            closed = true; if (ceNow === api) ceNow = null;
            panel.hidden = true; fab.hidden = true;
            root.classList.remove("ce-on", "ce-dock", "ce-stack", "ce-side", "ce-drawer", "ce-full", "ce-peek", "ce-swapped", "ce-float-off");
            if (!keepPref) safe(() => localStorage.removeItem("ce-open"));
            if (unwatch) { unwatch(); unwatch = null; }
            window.dispatchEvent(new Event("resize"));
            const b = main.querySelector(".ce-open");
            if (b) b.focus({ preventScroll: true });
        };
        // Lock: save what is pending while the key still works, then forget the code
        const wipe = () => {
            clearTimeout(tSave); tSave = 0; // flushWith already wrote it
            close(true);
            if (view) { view.destroy(); view = null; }
            states.clear(); st = null; dirty.clear(); gone.clear();
            Object.keys(lives).forEach((k) => { lives[k].ctl.abort(); delete lives[k]; });
            chat = chatClean(null); pinsBox.remove(); log.textContent = "";
            panel.remove(); fab.remove();
        };
        const api = { open, close, wipe, panel, get state() { return st; }, get view() { return view; }, setWrite, keyPress, askLine, askPanel, persist, switchTo, changeLang };
        window.__code.open = (f) => open(f); window.__code.close = () => close(); window.__code.now = () => api;
        lockHooks.add(wipe);
        preLock.add((k) => { keepState(); flushWith(k).catch(() => {}); });
        // ── Events ──
        panel.addEventListener("click", (e) => {
            const v = e.target.closest(".ce-views [data-view]");
            if (v) { setView(v.dataset.view === mode && lay() === "side" ? "code" : v.dataset.view); if (v.dataset.view === "problem") fab.hidden = false; return; }
            const tab = e.target.closest("[data-tab]");
            if (tab && !e.target.closest(".ce-tab__x")) { switchTo(tab.dataset.tab); return; }
            const ch = e.target.closest("[data-ct]");
            if (ch) { setTab(ch.dataset.ct, true); return; }
            const pk = e.target.closest(".ce-pk:not([data-sel])");
            if (pk) { pk.classList.toggle("is-on"); pk.setAttribute("aria-checked", String(pk.classList.contains("is-on"))); pickCount(pk.closest(".ce-msg")); return; }
            const sw = e.target.closest("button[data-pc]");
            if (sw) { const msg = sw.closest(".ce-msg"); msg.dataset.pcol = sw.dataset.pc; msg.querySelectorAll("[data-pc]").forEach((x) => x.setAttribute("aria-checked", String(x === sw))); return; }
            const pl = e.target.closest("[data-pl]");
            if (pl) { placeAct(pl.dataset.pl); return; }
            const m = e.target.closest("[data-m]");
            if (m) {
                const box = m.closest(".ce-msg");
                if (m.dataset.m === "copy") { const t = box && (box.dataset.text ? mdPlain(box.dataset.text) : ""); if (t && navigator.clipboard) navigator.clipboard.writeText(t).then(() => { m.textContent = "Copied"; setTimeout(() => { m.textContent = "Copy"; }, 1200); }, () => {}); }
                else if (m.dataset.m === "keys" && window.__aiKeys) window.__aiKeys();
                else if (m.dataset.m === "pin" && box) pickOpen(box);
                else if (m.dataset.m === "pinadd" && box) pickAdd(box);
                else if (m.dataset.m === "pincancel" && box) pickClose(box);
                else if (m.dataset.m === "retry" && box) retry(box.dataset.id);
                else if (m.dataset.m === "put") { const pre = m.parentElement.querySelector("pre"); if (pre) placeCode(pre.textContent, pre.dataset.lang || "", null, ""); }
                else if (m.dataset.m === "putline" && box) {
                    const list = chatLive(chat, box.dataset.k), i = list.findIndex((x) => x.id === box.dataset.id), msg = list[i], q = i > 0 ? list.slice(0, i).reverse().find((x) => x.r === "q") : null;
                    if (msg && msg.x) {
                        const mm = q && q.t.split("\n")[0].match(/^After line (\d+)(?:: (.*?))?(?: \(line by line\))?$/), n = mm ? +mm[1] : 0, ln = codeNow().split("\n")[n - 1];
                        if (msg.lang && msg.lang !== (cur() || {}).lang) placeCode(msg.x, msg.lang, null, "the next line I should write");
                        else if (n && ln != null && clip(ln.trim(), 120) === (mm[2] || "")) placeNext(msg.x, n, false, { rp: msg.rp || 0, rt: msg.rt, why: msg.wy || "", hint: msg.t.split("\n\nFixes your line ")[0] });
                        else placeCode(msg.x, "", null, "the next line I should write");
                    }
                }
                else if (m.dataset.m === "line" && box) { const pre = box.querySelector(".ce-msg__line"); if (pre) { pre.hidden = !pre.hidden; m.textContent = pre.hidden ? "Show the line" : "Hide the line"; } }
                return;
            }
            const b = e.target.closest("[data-a]");
            if (!b) return;
            const a = b.dataset.a, t = cur(), menu = $(".ce-menu");
            if (a !== "more" && !menu.hidden) { menu.hidden = true; $('[data-a="more"]').setAttribute("aria-expanded", "false"); }
            if (a === "close") close();
            else if (a === "swap") setSwap(!swapped);
            else if (a === "dclose") setView("code");
            else if (a === "stop") { const lv = lives[chatTab]; if (lv) lv.ctl.abort(); if ((chatTab === "next" || chatTab === "line") && lineCtl) lineCtl.abort(); }
            else if (a === "run") { if (!lives[chatTab] && !chatBad) { const v = ceNorm(askBox.value.trim()); if (runTab(chatTab, v) !== false && v) { askBox.value = ""; grow(); } } }
            else if (a === "clearchat") { if (window.confirm("Clear the " + tLabel(chatTab) + " chat for this problem? Anything you added to the problem page stays.")) { const k = chatTab, now = Date.now(); chatSave((x) => { x.ch[k] = (x.ch[k] || []).map((y) => ({ id: y.id, ts: now, del: 1 })); }); } }
            else if (a === "coach") setCoach(!coach);
            else if (a === "nexthint") { if (writeMode && window.__toast) window.__toast("Hints show in the code editor, so the Write box closed."); askLine("next"); if (!coarse() && view) view.focus(); }
            else if (!st || !t) return;
            else if (a === "add") addTab($(".ce-lang").value in CE_LANGS ? $(".ce-lang").value : t.lang);
            else if (a === "undo") { if (writeMode || !view) wStep(true); else { CM.undo(view); view.focus(); } }
            else if (a === "redo") { if (writeMode || !view) wStep(false); else { CM.redo(view); view.focus(); } }
            else if (a === "write") setWrite(!writeMode);
            else if (a === "copy") { if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t.code).then(() => { b.textContent = "Copied"; setTimeout(() => { b.textContent = "Copy"; }, 1200); }, () => {}); }
            else if (a === "more") { menu.hidden = !menu.hidden; b.setAttribute("aria-expanded", String(!menu.hidden)); if (!menu.hidden) { const w = menu.querySelector('[data-a="wrap"]'); w.textContent = (wrapOn() ? "Don't wrap" : "Wrap") + " lines"; menu.querySelector('[data-a="syms"]').textContent = (symsOn() ? "Hide" : "Show") + " symbol keys"; menu.querySelector('[data-a="left"]').disabled = st.tabs[0] === t; menu.querySelector('[data-a="right"]').disabled = st.tabs[st.tabs.length - 1] === t; menu.querySelector('[data-a="dup"]').disabled = st.tabs.length >= CE_MAX; } }
            else if (a === "rename") { const n = window.prompt("Name this solution", label(t)); if (n != null) { t.name = n.replace(/\s+/g, " ").trim().slice(0, 40); if (t.name === CE_LANGS[t.lang].name) t.name = ""; touch(t); drawTabs(); } }
            else if (a === "dup") { const n = addTab(t.lang, t.code); if (n) { n.name = clip((label(t) + " copy"), 40); drawTabs(); } }
            else if (a === "left" || a === "right") { const i = st.tabs.indexOf(t), j = i + (a === "left" ? -1 : 1); if (j >= 0 && j < st.tabs.length) { st.tabs.splice(i, 1); st.tabs.splice(j, 0, t); touch(t); drawTabs(); } }
            else if (a === "wrap") { safe(() => localStorage.setItem("ce-wrap", wrapOn() ? "0" : "1")); states.clear(); if (view) view.dispatch({ effects: wrapComp.reconfigure(wrapOn() ? CM.EditorView.lineWrapping : []) }); $(".ce-ta").setAttribute("wrap", wrapOn() ? "soft" : "off"); wLines = -1; wPaint(); }
            else if (a === "fs-" || a === "fs+") { const n = Math.min(24, Math.max(11, fs() + (a === "fs+" ? 1 : -1))); safe(() => localStorage.setItem("ce-fs", String(n))); states.clear(); if (view) view.dispatch({ effects: fsComp.reconfigure(theme(n)) }); $(".ce-ta").style.fontSize = n + "px"; wPaint(); }
            else if (a === "syms") { const on = !symsOn(); safe(() => localStorage.setItem("ce-syms", on ? "1" : "0")); $(".ce-syms").hidden = !on; menu.hidden = true; }
            else if (a === "find" && view) { CM.openSearchPanel(view); }
            else if (a === "pincode") {
                const sel = view ? view.state.selection.main : null, part = sel && !sel.empty ? view.state.sliceDoc(sel.from, sel.to) : "", code = (part || t.code).replace(/\s+$/, "");
                if (!code.trim()) return;
                let pc = +safe(() => localStorage.getItem("ce-pin-c")) || 3; if (pc < 1 || pc > 5) pc = 3;
                chatSave((x) => { x.pins.push({ id: mid(), ts: Date.now(), t: "```" + t.lang + "\n" + code.slice(0, PIN_TEXT_MAX - 40) + "\n```", c: pc, k: "code" }); }).then((r) => { if (r && window.__toast) window.__toast((part ? "The selected code was" : "Your code was") + " added below the question, under My code."); });
            }
            else if (a === "reset") { if (isStarter(t) || window.confirm("Start this solution over? Its code is cleared (Undo brings it back).")) { if (view) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: CE_LANGS[t.lang].start }, userEvent: "delete" }); else { t.code = CE_LANGS[t.lang].start; touch(t); } } }
            else if (a === "del") {
                if (!isStarter(t) && !window.confirm("Delete “" + label(t) + "”? Its code can't be brought back.")) return;
                const i = st.tabs.indexOf(t);
                st.tabs.splice(i, 1); states.delete(t.id); gone.add(t.id); dirty.delete(t.id);
                if (!st.tabs.length) { const n = newTab(t.lang); st.tabs.push(n); dirty.add(n.id); }
                st.act = st.tabs[Math.max(0, i - 1)].id;
                persist(); showTab();
                if (window.__toast) window.__toast("Solution deleted.");
            }
        });
        // Double tap a tab to rename it
        panel.addEventListener("dblclick", (e) => { const tb = e.target.closest("[data-tab]"); if (tb && tb.dataset.tab === (st && st.act)) { const r = panel.querySelector('[data-a="rename"]'); if (r) r.click(); } });
        panel.addEventListener("keydown", (e) => {
            const pk = e.target.closest && e.target.closest(".ce-pk:not([data-sel])");
            if (pk && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pk.click(); return; }
            const tb = e.target.closest && e.target.closest("[data-ct]");
            if (tb && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); const i = CHAT_TABS.indexOf(tb.dataset.ct), k = CHAT_TABS[(i + (e.key === "ArrowRight" ? 1 : CHAT_TABS.length - 1)) % CHAT_TABS.length]; setTab(k); const nb = panel.querySelector('[data-ct="' + k + '"]'); if (nb) nb.focus(); }
        });
        // Keys on the bar must not take focus away from the editor, or the on-screen keyboard would close
        panel.addEventListener("pointerdown", (e) => { if (e.target.closest(".ce-tools .ce-ib, .ce-tools .ce-nl, .ce-tools .ce-auto")) e.preventDefault(); });
        panel.addEventListener("change", (e) => { if (e.target.classList.contains("ce-lang")) { safe(() => localStorage.setItem("ce-lang", e.target.value)); changeLang(e.target.value); } });
        const askBox = $(".ce-ask textarea");
        const grow = () => { askBox.style.height = "auto"; askBox.style.height = Math.min(askBox.scrollHeight + 2, 140) + "px"; };
        // Send: in a task tab with nothing in it yet, what you typed goes along as context for that tab's own task; otherwise
        // it is a question (a follow-up once the tab has messages)
        panel.addEventListener("submit", (e) => {
            e.preventDefault();
            const v = ceNorm(askBox.value.replace(/\s+$/, "").trim()), k = chatTab;
            if (lives[k] || chatBad) return;
            if (k !== "ask" && !chatLive(chat, k).length) { if (runTab(k, v) !== false) { askBox.value = ""; grow(); } return; }
            if (!v) return;
            askBox.value = ""; grow(); askChat(k, v);
        });
        askBox.addEventListener("input", grow);
        askBox.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $(".ce-ask").requestSubmit(); } });
        panel.querySelector(".ce-ta").addEventListener("input", () => { wPaint(); clearTimeout(taT); taT = setTimeout(taSync, 250); });
        panel.querySelector(".ce-ta").addEventListener("scroll", wScroll, { passive: true });
        panel.querySelector(".ce-ta").addEventListener("blur", () => { clearTimeout(taT); taSync(); });
        // Space, Tab, Backspace and Enter buttons, for the S Pen without a keyboard. Pressing one keeps the focus (and the
        // keyboard, if it is up) where it was, and each press is one step of undo
        for (const keys of panel.querySelectorAll(".ce-keys, .ce-syms")) {
            keys.addEventListener("pointerdown", (e) => { if (e.target.closest(".ce-key")) e.preventDefault(); });
            keys.addEventListener("mousedown", (e) => { if (e.target.closest(".ce-key")) e.preventDefault(); });
            keys.addEventListener("click", (e) => { const b = e.target.closest(".ce-key"); if (!b || !cur()) return; e.stopPropagation(); keyPress(b.dataset.k); });
        }
        panel.querySelector(".ce-ta").addEventListener("keydown", (e) => { if (e.key === "Tab" && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); keyPress(e.shiftKey ? "untab" : "tab"); } });
        // Sideways swipes move between the pages Question, Code and AI help (tablets in portrait and phones): on the top bar
        // either way, and on an open drawer or its shade only the way that puts it away. Never on the code itself, on a
        // row that scrolls sideways, while text is selected, or with the S Pen (that selects and writes).
        const PAGES = ["problem", "code", "ai"];
        let sw0 = null, swAt = 0;
        panel.addEventListener("pointerdown", (e) => {
            sw0 = null;
            if (e.pointerType !== "touch" || !e.isPrimary || lay() === "dock" || !e.target.closest) return;
            const t = e.target;
            if (t.closest("input, textarea, select, .cm-editor, .ce-ta, .ce-syms, .ce-tabs, .ce-menu, .ce-place, .ce-pk, .ce-msg.is-picking")) return;
            const zone = t.closest(".ce-head, .ce-scrim, .ce-qbox, .ce-ai");
            if (!zone || (lay() === "full" && zone.matches(".ce-qbox"))) return;
            for (let n = t; n && n !== zone; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return;
            sw0 = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId, zone };
        });
        panel.addEventListener("pointercancel", () => { sw0 = null; });
        panel.addEventListener("pointerup", (e) => {
            const s0 = sw0;
            sw0 = null;
            if (!s0 || e.pointerId !== s0.id || Date.now() - s0.t > 900) return;
            const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
            if (Math.abs(dx) < 56 || Math.abs(dx) < 1.6 * Math.abs(dy)) return;
            if (String((window.getSelection && window.getSelection()) || "").trim()) return;
            const j = PAGES.indexOf(mode) + (dx < 0 ? 1 : -1), to = PAGES[j];
            if (!to || (!s0.zone.matches(".ce-head") && to !== "code")) return;
            swAt = Date.now();
            setView(to);
            if (to === "problem") fab.hidden = false;
        });
        panel.addEventListener("click", (e) => { if (Date.now() - swAt < 400) { e.preventDefault(); e.stopPropagation(); } }, true); // the swipe isn't a tap on what it ended on
        panel.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && !e.defaultPrevented) {
                if (!$(".ce-menu").hidden) { $(".ce-menu").hidden = true; return; }
                { const pb = $(".ce-place"); if (pb && !pb.hidden) { placeClose(); return; } }
                if (lay() === "side" && mode !== "code") { setView("code"); if (view && !coarse()) view.focus(); return; } // a drawer first
                if (view && e.target.closest && e.target.closest(".cm-editor") && (document.querySelector(".cm-tooltip-autocomplete") || panel.querySelector(".cm-search"))) return; // closing the suggestions or search first
                e.stopPropagation(); close();
            }
            if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); persist(true); }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "i" && e.shiftKey) { e.preventDefault(); askLine("line"); }
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && e.shiftKey) { e.preventDefault(); askLine("next"); }
        });
        // Resizing: the editor's width (docked) and the assistant's height
        const drag = (el, fn, done) => {
            el.addEventListener("pointerdown", (e) => {
                e.preventDefault();
                try { el.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
                root.classList.add("ce-drag");
                const mv = (ev) => fn(ev), up = () => { root.classList.remove("ce-drag"); el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); done(); if (view) view.requestMeasure(); window.dispatchEvent(new Event("resize")); };
                el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
            });
        };
        let dragH = 0;
        drag($(".ce-grip"), (ev) => {
            if (root.classList.contains("ce-stack")) {
                const vv = window.visualViewport, bottom = vv ? vv.offsetTop + vv.height : innerHeight;
                dragH = Math.round(Math.min(Math.max(bottom - ev.clientY, 260), innerHeight - 120));
                vSet("h", dragH);
                layout();
                return;
            }
            const w = Math.min(Math.max(innerWidth - ev.clientX, 380), Math.round(innerWidth * 0.72)); root.style.setProperty("--ce-w", w + "px");
        }, () => { if (root.classList.contains("ce-stack")) return; const w = parseInt(getComputedStyle(root).getPropertyValue("--ce-w"), 10); if (w) vSet("w", w); });
        // The AI help under the editor starts folded to a thin bar, so the code gets the room. A tap opens or folds it, a drag
        // up opens it at that height and sets its size. Open or folded is remembered (ce-ai-open), and an answer opens it.
        const split = $(".ce-split");
        let sy = 0, moved = false, sOpen = false;
        split.addEventListener("pointerdown", (e) => {
            if (e.button > 0) return;
            e.preventDefault();
            try { split.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
            sy = e.clientY; moved = false; sOpen = aiOpen;
            const mv = (ev) => {
                if (!moved && Math.abs(ev.clientY - sy) < 8) return;
                if (!moved) { moved = true; root.classList.add("ce-drag"); }
                const r = panel.getBoundingClientRect(), pct = Math.round(100 * (r.bottom - ev.clientY) / Math.max(1, r.height));
                if (pct < 10) { if (aiOpen) setAi(false, true); return; }
                panel.style.setProperty("--ce-ai-h", Math.min(80, Math.max(15, pct)) + "%");
                if (!aiOpen) setAi(true, true);
            };
            const up = () => {
                root.classList.remove("ce-drag");
                split.removeEventListener("pointermove", mv); split.removeEventListener("pointerup", up); split.removeEventListener("pointercancel", up);
                if (!moved) setAi(!sOpen);
                else { setAi(aiOpen); const v = parseInt(panel.style.getPropertyValue("--ce-ai-h"), 10); if (v && aiOpen) vSet("ah", v); }
                if (view) view.requestMeasure();
            };
            split.addEventListener("pointermove", mv); split.addEventListener("pointerup", up); split.addEventListener("pointercancel", up);
        });
        split.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAi(!aiOpen); }
            else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && aiOpen) { e.preventDefault(); const v = Math.min(80, Math.max(15, (parseInt(panel.style.getPropertyValue("--ce-ai-h"), 10) || 38) + (e.key === "ArrowUp" ? 5 : -5))); panel.style.setProperty("--ce-ai-h", v + "%"); vSet("ah", v); if (view) view.requestMeasure(); }
        });
        // A double tap on the divider puts it back in the middle
        $(".ce-grip").addEventListener("dblclick", () => { root.style.removeProperty("--ce-w"); vSet("w", null); vSet("h", null); layout(); if (view) view.requestMeasure(); window.dispatchEvent(new Event("resize")); });
        $(".ce-grip").addEventListener("keydown", (e) => {
            if (root.classList.contains("ce-stack")) {
                if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                e.preventDefault();
                vSet("h", Math.round(Math.min(Math.max(stackH() + (e.key === "ArrowUp" ? 32 : -32), 260), innerHeight - 120)));
                layout();
                return;
            }
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; e.preventDefault(); const w = Math.min(Math.max((parseInt(getComputedStyle(root).getPropertyValue("--ce-w"), 10) || innerWidth / 2) + (e.key === "ArrowLeft" ? 24 : -24), 380), Math.round(innerWidth * 0.72)); root.style.setProperty("--ce-w", w + "px"); vSet("w", w); window.dispatchEvent(new Event("resize")); });
        window.addEventListener("resize", () => { if (!closed) layout(); });
        // The floating chapter pager and Pen button step aside while you scroll down through the problem beside the editor,
        // and come back when you scroll up or reach the end
        let lastY = window.scrollY;
        window.addEventListener("scroll", () => {
            const y = window.scrollY, d = y - lastY;
            if (closed || !root.classList.contains("ce-dock")) { root.classList.remove("ce-float-off"); lastY = y; return; }
            if (Math.abs(d) < 6) return;
            const end = y + innerHeight >= document.documentElement.scrollHeight - 40;
            root.classList.toggle("ce-float-off", d > 0 && !end && y > 120);
            lastY = y;
        }, { passive: true });
        if (window.visualViewport) { window.visualViewport.addEventListener("resize", () => { if (!closed) layout(); }); window.visualViewport.addEventListener("scroll", () => { if (!closed) layout(); }); }
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && tSave) persist(true); });
        window.addEventListener("pagehide", () => { if (tSave) persist(true); });
        window.addEventListener("ai-keys", () => { const last = log.querySelector(".ce-msg:last-child [data-m=keys]"); if (last) last.closest(".ce-msg").remove(); });
        // The button on the problem page, and the editor stays open from one problem to the next
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "lib-tool ce-open";
        btn.innerHTML = '<span aria-hidden="true">&lt;/&gt;</span> Code editor';
        btn.addEventListener("click", () => (closed ? open(true) : close()));
        api.btn = btn;
        // The saved chats and the notes on the page load with the page, open editor or not; another device's or tab's changes come in too
        const chatWatch = LS.watch ? LS.watch((k) => { if (k === chatK && !Object.keys(lives).length) chatLoad(); }) : null;
        lockHooks.add(() => { if (chatWatch) chatWatch(); });
        const start = () => { chatLoad(); if (safe(() => localStorage.getItem("ce-open")) === "1") open(false); };
        if (document.prerendering) document.addEventListener("prerenderingchange", start, { once: true }); else start();
        return api;
    };
    const IMG_OK = /^data:image\/png;base64,[A-Za-z0-9+\/=]{20,260000}$/;
    const ccKey = (book) => "ccards:" + book;
    const ccClean = (a) => (Array.isArray(a) ? a : []).filter((c) => c && typeof c.id === "string" && /^[a-z0-9]{4,10}$/.test(c.id) && typeof c.qt === "string").slice(0, 2000).map((c) => ({ id: c.id, qt: String(c.qt).slice(0, 2000), at: String(c.at || "").slice(0, 4000), img: IMG_OK.test(c.img || "") ? c.img : "", ib: c.ib === "q" ? "q" : "a", where: String(c.where || "").slice(0, 200), href: /^\/locked\/[A-Za-z0-9\/#%_.=-]*$/.test(c.href || "") ? c.href : "", ts: +c.ts || 0 }));
    const nl2br = (s) => esc(s).replace(/\n/g, "<br>");
    const ccCard = (c) => {
        const im = c.img ? '<img class="fc__img" alt="Your sketch" src="' + c.img + '">' : "";
        return { id: c.id, k: "mine", q: "<p>" + nl2br(c.qt) + "</p>" + (c.ib === "q" ? im : ""), a: (c.at ? "<p>" + nl2br(c.at) + "</p>" : "") + (c.ib === "q" ? "" : im), where: c.where || "My cards", href: c.href || "" };
    };
    window.__customCards = async (book) => (okSlug(book) ? ccClean(await encSafe(ccKey(book))) : []).map(ccCard);
    const pageTitle = () => { const h = document.querySelector("[data-locked-content] h1"); if (!h) return "My cards"; const k = h.cloneNode(true); k.querySelectorAll(".heading-anchor").forEach((x) => x.remove()); return k.textContent.trim().slice(0, 120) || "My cards"; };
    const bookHere = () => (location.pathname.match(/^\/locked\/([a-z0-9-]+)\//) || [])[1] || "";
    // The dialog for writing a card by hand. o: { book, qt, at, img, ib, where, href }
    window.__cardEditor = function (o) {
        if (!o || !okSlug(o.book) || document.querySelector(".ced")) return;
        const prev = document.activeElement;
        const el = document.createElement("div");
        el.className = "kb-help ldb ced";
        el.innerHTML = `<div class="pal__scrim"></div><div class="kb-help__box ldb__box" role="dialog" aria-modal="true" aria-labelledby="ced-h" tabindex="-1"><div class="kb-help__head"><h2 id="ced-h">Make a flashcard</h2><button type="button" class="fc__x" aria-label="Close">&times;</button></div><div class="ldb__body">
<label class="ced__l" for="ced-q">Front (the question)</label><textarea id="ced-q" rows="3" maxlength="2000" placeholder="What do you want to remember?"></textarea>
${o.img && o.ib === "q" ? `<img class="fc__img" alt="Your sketch" src="${o.img}">` : ""}
<label class="ced__l" for="ced-a">Back (the answer)</label><textarea id="ced-a" rows="4" maxlength="4000" placeholder="The answer"></textarea>
${o.img && o.ib !== "q" ? `<img class="fc__img" alt="Your sketch" src="${o.img}">` : ""}
<div class="ldb__acts"><button type="button" class="lib-tool" data-act="save">Save card</button></div><p class="ldb__msg" role="status"></p></div></div>`;
        document.body.appendChild(el);
        const q = el.querySelector("#ced-q"), a = el.querySelector("#ced-a"), m = el.querySelector(".ldb__msg");
        q.value = o.qt || ""; a.value = o.at || "";
        const close = () => { el.remove(); document.removeEventListener("keydown", onKey, true); if (prev && prev.isConnected) prev.focus({ preventScroll: true }); };
        const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) el.querySelector('[data-act="save"]').click(); };
        document.addEventListener("keydown", onKey, true);
        el.querySelector(".pal__scrim").addEventListener("click", close);
        el.querySelector(".fc__x").addEventListener("click", close);
        el.querySelector('[data-act="save"]').addEventListener("click", async () => {
            const qt = q.value.trim();
            if (!qt) { m.textContent = "Write the question first."; m.classList.add("is-bad"); q.focus(); return; }
            if (!a.value.trim() && !o.img) { m.textContent = "Write the answer too."; m.classList.add("is-bad"); a.focus(); return; }
            const r = await encUpdate(ccKey(o.book), (cur) => { const l = ccClean(cur); l.push({ id: "m" + inkId().slice(0, 7), qt, at: a.value.trim(), img: o.img || "", ib: o.ib === "q" ? "q" : "a", where: o.where || "", href: o.href || "", ts: Date.now() }); return l; }, (l) => !l.length);
            if (!r) return;
            close();
            if (window.__toast) window.__toast("Card saved. It is in this book's flashcards.");
        });
        el.querySelector(".ldb__box").focus();
        (q.value ? a : q).focus();
    };
    // Deleting a card of mine (from the deck browser)
    window.__deleteCustomCard = (book, id) => okSlug(book) ? encUpdate(ccKey(book), (cur) => ccClean(cur).filter((c) => c.id !== id), (l) => !l.length) : null;

    // ── Drawing on a question bank diagram (src/qbank.js) ──
    // ink:/locked/questions/a/<id>/d<n>/ holds {v: 1, s: [{id, t, c, w, p, k?, tx?}]}: strokes in the diagram's own
    // coordinates, encrypted like other ink. k is the tool (none for the pen; hl, line, arrow, rect, ellipse, text),
    // a shape keeps its two points in p, text its one point and its words in tx. An erased stroke stays as {id, t, del: 1}, so sync (lists joined
    // by id, later t wins) never brings it back.
    const qdKey = (pid, n) => (/^[0-9a-f]{10}$/.test(String(pid)) && /^\d{1,2}$/.test(String(n)) ? "ink:/locked/questions/a/" + pid + "/d" + n + "/" : "");
    // cm: a comment on one part of the diagram (pt: the part, as its data-qp line says; tx: the words, Markdown; by: who wrote
    // it). It is kept with the drawing but never drawn as ink: the question bank shows it as a marker and in the part's sheet
    const QD_KINDS = ["hl", "line", "arrow", "rect", "ellipse", "text", "cm"];
    const qdClean = (d) => {
        const l = (d && Array.isArray(d.s) ? d.s : []).filter((x) => x && typeof x.id === "string" && /^[a-z0-9]{4,20}$/.test(x.id))
            .map((x) => {
                if (x.del) return { id: x.id, t: +x.t || 0, del: 1 };
                const o = { id: x.id, t: +x.t || 0, c: String(x.c || "fg").slice(0, 12), w: Math.min(40, Math.max(0.5, +x.w || 2.5)), p: String(x.p || "").slice(0, 60000) };
                if (QD_KINDS.includes(x.k)) o.k = x.k; // a highlighter stroke, a shape (two points) or text (one point)
                if (o.k === "text") {
                    // a label is one line of up to 200 characters; a note from Ask AI (bw: its width) wraps and holds more
                    const bw = +x.bw;
                    if (bw >= 40 && bw <= 4000) o.bw = Math.round(bw);
                    o.tx = String(x.tx || "").slice(0, o.bw ? 3000 : 200); // the same limit as NOTE_MAX in qbank.js
                    if (o.bw && x.pt) o.pt = String(x.pt).slice(0, 300); // the part a note is about (it sits beside it)
                }
                if (o.k === "cm") { o.pt = String(x.pt || "").slice(0, 300); o.tx = String(x.tx || "").slice(0, 12000); if (x.by) o.by = String(x.by).slice(0, 60); if (+x.ct > 0) o.ct = +x.ct; o.p = "0,0"; }
                return o;
            })
            .filter((x) => x.del || (/^[-\d., ]+$/.test(x.p) && (x.k !== "text" || x.tx) && (x.k !== "cm" || (x.tx && x.pt))));
        const live = l.filter((x) => !x.del).slice(-3000), dead = l.filter((x) => x.del).sort((a, b) => b.t - a.t).slice(0, 800);
        return { v: 1, s: live.concat(dead) };
    };
    window.__qdInk = {
        read: async (pid, n) => { const k = qdKey(pid, n); return k ? qdClean(await encSafe(k)) : qdClean(null); },
        // fn gets the saved strokes and returns them changed; the answer is what was saved (null when it could not be)
        update: (pid, n, fn) => { const k = qdKey(pid, n); return k ? encUpdate(k, (cur) => qdClean(fn(qdClean(cur)) || cur), (d) => !d.s.length) : Promise.resolve(null); },
    };

    // ── Scratch pages: blank pages to draw and write on, kept in the library ──
    const SCR = "scratch-list";
    const BGS = ["dots", "blank", "lines", "grid"];
    const BG_NAME = { dots: "Dots", blank: "Blank", lines: "Lines", grid: "Grid" };
    const scrClean = (a) => (Array.isArray(a) ? a : []).filter((s) => s && typeof s.id === "string" && /^[a-z0-9]{4,16}$/.test(s.id)).slice(0, 500).map((s) => ({ id: s.id, title: String(s.title || "Untitled").slice(0, 120), t: +s.t || 0, hgt: Math.min(60, Math.max(1, +s.hgt || 6)), bg: ["dots", "blank", "lines", "grid"].includes(s.bg) ? s.bg : "dots" }));
    window.__scratchList = async () => scrClean(await encSafe(SCR));
    const scrUpdate = (fn) => encUpdate(SCR, (cur) => { const l = scrClean(cur); const r = fn(l); return scrClean(r || l); }, (l) => !l.length);
    window.__scratchNew = async (title) => { const id = "s" + inkId(); const r = await scrUpdate((l) => { l.unshift({ id, title: String(title || "").trim() || "Untitled", t: Date.now(), hgt: 6, bg: "dots" }); return l; }); return r ? id : ""; };
    window.__scratchOpen = async function (id) {
        if (!/^[a-z0-9]{4,16}$/.test(id || "") || document.querySelector(".scr") || !palKey) return false;
        const meta = (await window.__scratchList()).find((s) => s.id === id);
        const host = document.querySelector("[data-locked-content]");
        if (!meta || !host) return false;
        const sec = document.createElement("section");
        sec.className = "scr";
        sec.innerHTML = `<div class="scr__bar"><button type="button" class="lib-tool" data-s="back">&larr; Library</button><input class="scr__title" type="text" maxlength="120" aria-label="Page title" value="${esc(meta.title)}"><button type="button" class="lib-tool" data-s="bg" title="Change the paper style">Paper: ${BG_NAME[meta.bg]}</button><button type="button" class="lib-tool" data-s="more" title="Make the page taller">Add space</button><button type="button" class="lib-tool" data-s="del">Delete</button></div><div class="scr__page" data-bg="${meta.bg}" style="min-height:${meta.hgt * 1000}px"></div>`;
        host.hidden = true;
        host.after(sec);
        window.scrollTo(0, 0);
        const page = sec.querySelector(".scr__page"), path = "/locked/scratch/" + id + "/";
        // The library's own pen steps aside while the scratch page is open (only one page pen at a time)
        const held = window.__pagePen;
        if (held) held.api.cleanup();
        const api = window.__ink(page, { path, scratch: true });
        if (api) api.toggle();
        const close = (hash) => { if (api) api.cleanup(); sec.remove(); host.hidden = false; if (held && held.box.isConnected && window.__ink) window.__ink(held.box, held.opt); window.removeEventListener("hashchange", onHash); if (hash !== false) history.replaceState(null, "", location.pathname + location.search); window.scrollTo(0, 0); };
        const onHash = () => { if (!/^#scratch=/.test(location.hash)) close(false); };
        window.addEventListener("hashchange", onHash);
        history.replaceState(null, "", "#scratch=" + id);
        sec.addEventListener("click", async (e) => {
            const b = e.target.closest("[data-s]");
            if (!b) return;
            if (b.dataset.s === "back") close();
            else if (b.dataset.s === "bg") { const r = await scrUpdate((l) => { const s = l.find((x) => x.id === id); if (s) s.bg = BGS[(BGS.indexOf(s.bg) + 1) % BGS.length]; return l; }); const s = r && r.find((x) => x.id === id); if (s) { page.dataset.bg = s.bg; b.textContent = "Paper: " + BG_NAME[s.bg]; } }
            else if (b.dataset.s === "more") { const r = await scrUpdate((l) => { const s = l.find((x) => x.id === id); if (s) s.hgt = Math.min(60, s.hgt + 2); return l; }); const s = r && r.find((x) => x.id === id); if (s) page.style.minHeight = s.hgt * 1000 + "px"; }
            else if (b.dataset.s === "del") {
                if (!window.confirm("Delete this scratch page and everything drawn on it? This cannot be undone.")) return;
                await scrUpdate((l) => l.filter((x) => x.id !== id));
                safe(() => LS.removeItem(inkKey(path)));
                close();
            }
        });
        const ti = sec.querySelector(".scr__title");
        ti.addEventListener("change", () => { const t = ti.value.trim() || "Untitled"; ti.value = t; scrUpdate((l) => { const s = l.find((x) => x.id === id); if (s) { s.title = t; s.t = Date.now(); } return l; }); });
        return true;
    };

    // ── Calendar: day, week, month and year pages to write and draw on (/locked/#cal, src/calendar.js) ──
    // A year's days are cal:<year>, encrypted like highlights: {v, d: {"YYYY-MM-DD": {t, tx, tg, lb, bg, hg}}, lg: {"YYYY-MM-DD":
    // {t, c, ok, q, p}}}. tx is the day's typed note (handwriting turned into text lands there too), tg its colour tag, lb a
    // short label (an exam's name), bg the paper style, hg the paper's height. lg keeps the day's study counts as they were, so
    // they stay right after a question or problem is marked again later. Every day has its own time t, so sync keeps the later
    // of two edits of one day and joins the rest. The drawing of each view is ordinary ink at /locked/calendar/<view>/<key>/.
    const CAL_TAGS = ["exam", "rev", "study", "rest", "other"];
    const CAL_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
    const calKey = (y) => (/^\d{4}$/.test(String(y)) ? "cal:" + y : "");
    const calClean = (o) => {
        const out = { v: 1, d: {}, lg: {} };
        const d = o && typeof o.d === "object" && !Array.isArray(o.d) ? o.d : {}, lg = o && typeof o.lg === "object" && !Array.isArray(o.lg) ? o.lg : {};
        Object.keys(d).slice(0, 400).forEach((k) => {
            const x = d[k];
            if (!CAL_DAY.test(k) || !x || typeof x !== "object") return;
            const r = { t: +x.t || 0 };
            if (typeof x.tx === "string" && x.tx) r.tx = x.tx.slice(0, 20000);
            // highlights on the typed note: [start, end, colour 1..5], in order, not overlapping, inside the text
            if (r.tx && Array.isArray(x.hx)) {
                let end = 0;
                const hx = x.hx.slice(0, 400).filter((h) => Array.isArray(h) && Number.isInteger(h[0]) && Number.isInteger(h[1]) && Number.isInteger(h[2]) && h[0] >= 0 && h[1] > h[0] && h[1] <= r.tx.length && h[2] >= 1 && h[2] <= 5).sort((a, b) => a[0] - b[0]).filter((h) => (h[0] >= end ? ((end = h[1]), true) : false)).map((h) => [h[0], h[1], h[2]]);
                if (hx.length) r.hx = hx;
            }
            if (CAL_TAGS.includes(x.tg)) r.tg = x.tg;
            if (typeof x.lb === "string" && x.lb.trim()) r.lb = x.lb.trim().slice(0, 80);
            if (["dots", "blank", "lines", "grid"].includes(x.bg)) r.bg = x.bg;
            if (+x.hg >= 1 && +x.hg <= 12) r.hg = Math.round(+x.hg);
            // to-dos: {id, x text, t changed, d done, mv the day it was moved to, o the day it was first written, p the page
            // it came from}; a removed one stays as {id, t, del} so sync does not bring it back
            if (Array.isArray(x.td)) {
                const by = new Map();
                x.td.slice(0, 300).forEach((e) => {
                    if (!e || typeof e.id !== "string" || !/^[a-z0-9-]{4,60}$/.test(e.id)) return;
                    const q = { id: e.id, t: +e.t || 0 };
                    if (e.del) q.del = 1;
                    else {
                        if (typeof e.x !== "string" || !e.x.trim()) return;
                        q.x = e.x.trim().replace(/\s+/g, " ").slice(0, 500);
                        if (e.d) q.d = 1;
                        if (CAL_DAY.test(e.mv)) q.mv = e.mv;
                        if (CAL_DAY.test(e.o)) q.o = e.o;
                        if (typeof e.p === "string" && /^\/locked\/[^\s<>"'`\\]{0,300}$/.test(e.p)) q.p = e.p;
                    }
                    const was = by.get(q.id);
                    if (!was || q.t >= was.t) by.set(q.id, q);
                });
                const td = [...by.values()];
                if (td.length) r.td = td;
            }
            out.d[k] = r;
        });
        Object.keys(lg).slice(0, 400).forEach((k) => {
            const x = lg[k];
            if (!CAL_DAY.test(k) || !x || typeof x !== "object") return;
            const n = (v) => Math.max(0, Math.min(100000, Math.round(+v || 0)));
            out.lg[k] = { t: +x.t || 0, c: n(x.c), ok: n(x.ok), q: n(x.q), p: n(x.p) };
        });
        return out;
    };
    const calPath = (v, k) => ((v === "d" && CAL_DAY.test(k)) || (v === "w" && CAL_DAY.test(k)) || (v === "m" && /^\d{4}-(0[1-9]|1[0-2])$/.test(k)) || (v === "y" && /^\d{4}$/.test(k)) ? "/locked/calendar/" + v + "/" + k + "/" : "");
    const calHref = (p) => { const m = /^\/locked\/calendar\/([dwmy])\/([\d-]+)\/$/.exec(String(p || "")); return m ? "/locked/#cal=" + m[1] + "/" + m[2] : ""; };
    // Study done each day, read from what the library already keeps: flashcard reviews (cards-log:), question bank marks
    // (qb:state, the day a question was last marked), practice problems (nc:, the day of the last attempt) and minutes from
    // the study clock (sc-log, this device only). {day: {c, ok, q, p, m}}
    // Each day also lists what was studied (w: [{p, k, n, t}]): flashcard decks (k "cards", n cards), problems tried
    // (k "prob"), pages read (k "read", from the last reading position and library visit of each page) and the question
    // bank (k "qb", n questions). Only the last visit of a page is known, so older days show what was last read on them.
    const calStudy = () => {
        const out = {}, at = (k) => (out[k] = out[k] || { c: 0, ok: 0, q: 0, p: 0, m: 0, w: [] });
        const okPath = (p) => typeof p === "string" && /^\/locked\/[a-z0-9][a-z0-9/_-]*\/$/.test(p) && p.length < 300;
        const item = (d, p, k, n, t) => { if (!okPath(p)) return; const l = at(d).w, e = l.find((x) => x.p === p && x.k === k); if (e) { e.n += n; e.t = Math.max(e.t, t); } else l.push({ p, k, n, t }); };
        const keys = safe(() => LS.keys()) || [];
        keys.forEach((k) => {
            if (k.startsWith("cards-log:")) { const deck = k.slice(10), l = load(k, {}); if (l && typeof l === "object") Object.keys(l).forEach((d) => { const r = l[d]; if (CAL_DAY.test(d) && Array.isArray(r)) { const o = at(d); o.c += +r[0] || 0; o.ok += +r[1] || 0; if (+r[0] > 0) item(d, "/locked/" + deck + "/", "cards", +r[0], 0); } }); }
            else if (k === "qb:state") { const st = load(k, null), p = st && st.p && typeof st.p === "object" ? st.p : {}; Object.keys(p).forEach((id) => { const e = p[id]; if (!Array.isArray(e) || !(+e[0] > 0)) return; const t = +e[3] || +e[1] || 0; if (t > 0) { at(dayKey(t)).q++; item(dayKey(t), "/locked/questions/", "qb", 1, t); } }); }
            else if (/^nc:/.test(k)) { const book = k.slice(3), o = load(k, null), p = o && o.p && typeof o.p === "object" ? o.p : {}; Object.keys(p).forEach((sl) => { const t = +(p[sl] && p[sl].t) || 0; if (t > 0) { at(dayKey(t)).p++; if (book !== "questions") item(dayKey(t), "/locked/" + book + "/" + sl + "/", "prob", 1, t); } }); }
        });
        const pos = load("read-pos", {});
        if (pos && typeof pos === "object") Object.keys(pos).forEach((p) => { const t = +(pos[p] && pos[p].t) || 0; if (t > 0) item(dayKey(t), p, "read", 1, t); });
        const vis = load("library-visits", {});
        if (vis && typeof vis === "object") Object.keys(vis).forEach((sl) => { const t = +vis[sl] || 0; if (t > 0 && okSlug(sl)) item(dayKey(t), "/locked/" + sl + "/", "read", 1, t); });
        const sc = safe(() => JSON.parse(localStorage.getItem("sc-log") || "{}")) || {};
        if (sc && typeof sc === "object") Object.keys(sc).forEach((d) => { if (CAL_DAY.test(d)) at(d).m += Math.round((+sc[d] || 0) / 60); });
        calPin(out);
        return out;
    };
    // Reading positions, problems and question marks keep only their last time, so a page read on Monday and again
    // today would leave Monday. Each item is written once into that day's activity (calact:), which keeps it there.
    const pinned = new Set();
    let pinT = 0, pinQ = [];
    const calPin = (st) => {
        if (!palKey) return;
        const from = dayKey(Date.now() - 400 * 864e5);
        Object.keys(st).forEach((d) => {
            if (d < from) return;
            (st[d].w || []).forEach((x) => {
                if (!["read", "prob", "qb"].includes(x.k)) return;
                const id = x.k + "-" + actHash(x.p), q = d + id + ":" + x.n;
                if (pinned.has(q)) return;
                pinned.add(q);
                pinQ.push({ d, id, k: x.k, p: x.p, n: Math.max(1, x.n || 1), t: x.t || 0 });
            });
        });
        if (!pinQ.length) return;
        clearTimeout(pinT);
        pinT = setTimeout(() => {
            const list = pinQ; pinQ = [];
            const byMonth = new Map();
            list.forEach((e) => { const m = e.d.slice(0, 7); if (!byMonth.has(m)) byMonth.set(m, []); byMonth.get(m).push(e); });
            const merge = (c, l) => {
                let ch = false;
                l.forEach((e) => {
                    const arr = c.d[e.d] || (c.d[e.d] = []), x = arr.find((y) => y.id === e.id);
                    if (!x) { arr.push({ id: e.id, t: e.t, k: e.k, p: e.p, n: e.n }); ch = true; }
                    else if (e.n > x.n || e.t > x.t) { x.n = Math.max(x.n, e.n); x.t = Math.max(x.t, e.t); ch = true; }
                });
                return ch;
            };
            // Written only when something is missing, so opening the calendar doesn't rewrite every month
            byMonth.forEach((l, m) => encSafe("calact:" + m).then((cur) => {
                if (load("calact:" + m, null) && !cur) return; // saved under another password: left as it is
                if (!merge(actClean(cur), l)) return;
                encUpdate("calact:" + m, (now) => { const c = actClean(now); merge(c, l); return actClean(c); }, (c) => !Object.keys(c.d).length);
            }));
        }, 1200);
    };

    // What you did on the library each day, for the calendar: pages opened, highlights and notes, drawing, cards made, AI
    // chats, code and chapters marked done. calact:<YYYY-MM> (encrypted like the rest): {v, d: {"YYYY-MM-DD": [{id, t, k, p,
    // ti, n}]}}: one entry per kind of thing and page each day (k the kind, p the page, ti its title, n how many times, t the
    // last time). Entries have ids, so sync joins two devices' lists. Only this site is seen, never other apps.
    // read, prob and qb are the "What you studied" items pinned to their day (calPin), so a page read again later
    // doesn't move off the day it was first read on
    const ACT_KINDS = ["open", "hl", "ink", "card", "ai", "code", "note", "done", "read", "prob", "qb"];
    const actHash = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
    const actClean = (o) => {
        const out = { v: 1, d: {} }, d = o && typeof o.d === "object" && !Array.isArray(o.d) ? o.d : {};
        Object.keys(d).forEach((k) => {
            if (!CAL_DAY.test(k) || !Array.isArray(d[k])) return;
            const l = d[k].filter((x) => x && typeof x.id === "string" && /^[a-z]{2,5}-[a-z0-9]{1,10}$/.test(x.id) && ACT_KINDS.includes(x.k) && typeof x.p === "string" && /^\/locked\//.test(x.p))
                .map((x) => { const r = { id: x.id, t: +x.t || 0, k: x.k, p: x.p.slice(0, 300), n: Math.max(1, Math.min(1e6, Math.round(+x.n || 1))) }; if (typeof x.ti === "string" && x.ti.trim()) r.ti = x.ti.trim().slice(0, 160); return r; })
                .sort((a, b) => b.t - a.t).slice(0, 400);
            if (l.length) out.d[k] = l;
        });
        return out;
    };
    const actQ = new Map();
    let actT = 0;
    const actFlush = () => {
        clearTimeout(actT); actT = 0;
        if (!actQ.size || !palKey) return;
        const byMonth = new Map();
        actQ.forEach((e) => { const m = e.d.slice(0, 7); if (!byMonth.has(m)) byMonth.set(m, []); byMonth.get(m).push(e); });
        actQ.clear();
        byMonth.forEach((list, m) => encUpdate("calact:" + m, (cur) => {
            const c = actClean(cur);
            list.forEach((e) => {
                const arr = c.d[e.d] || (c.d[e.d] = []), x = arr.find((y) => y.id === e.id);
                if (x) { x.n += e.n; x.t = Math.max(x.t, e.t); if (e.ti) x.ti = e.ti; }
                else arr.push(Object.assign({ id: e.id, t: e.t, k: e.k, p: e.p, n: e.n }, e.ti ? { ti: e.ti } : {}));
            });
            return actClean(c);
        }, (c) => !Object.keys(c.d).length));
    };
    const calTrack = (k, p, ti) => {
        if (!palKey || document.prerendering || !ACT_KINDS.includes(k) || !/^\/locked\/./.test(String(p || ""))) return;
        const d = dayKey(), id = k + "-" + actHash(p), q = d + id, e = actQ.get(q) || { d, id, k, p, n: 0 };
        e.n++; e.t = Date.now();
        if (ti) e.ti = String(ti).slice(0, 160);
        actQ.set(q, e);
        clearTimeout(actT); actT = setTimeout(actFlush, 2500);
    };
    const actTitle = () => { const h = [...document.querySelectorAll("[data-locked-content] h1")].find((x) => x.offsetParent !== null) || document.querySelector("[data-locked-content] h1"); if (!h) return ""; const k = h.cloneNode(true); k.querySelectorAll(".heading-anchor").forEach((x) => x.remove()); return k.textContent.trim().slice(0, 160); };
    // A page counts as opened once it has been shown, unlocked, for a few seconds (the library home and the calendar itself don't)
    let actSeenAt = "";
    const actSeen = () => {
        const p = location.pathname + (/^#(q|a|c)=/.test(location.hash) ? location.hash : "");
        if (!palKey || p === "/locked/" || document.prerendering || document.visibilityState !== "visible" || actSeenAt === p + dayKey()) return;
        actSeenAt = p + dayKey();
        calTrack("open", p, actTitle());
        actFlush(); // straight away, so a page left soon after is still counted
    };
    let actSeenT = 0;
    const actSoon = () => { clearTimeout(actSeenT); actSeenT = setTimeout(actSeen, 4000); };
    window.addEventListener("hashchange", actSoon);
    window.__calSeen = actSoon;
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") actFlush(); else actSoon(); });
    window.addEventListener("pagehide", actFlush);
    // Your own changes on this device (sync and other tabs are not counted again)
    const ACT_OF = [[/^hl:(\/locked\/.+)$/, "hl"], [/^ink:(\/locked\/(?!calendar\/|rough\/|scratch\/).+)$/, "ink"], [/^ccards:([a-z0-9-]+)$/, "card", (b) => "/locked/" + b + "/"], [/^aichat:(\/locked\/.+)$/, "ai"], [/^ncode:([a-z0-9-]+):([a-z0-9-]+)$/, "code", (b, sl) => ncPage(b, sl)], [/^ncnote:([a-z0-9-]+)$/, "note", (b) => (location.pathname.indexOf("/locked/" + b + "/") === 0 ? location.pathname + (b === QB_BOOK ? location.hash : "") : "/locked/" + b + "/")], [/^book-done:([a-z0-9-]+)$/, "done", (b) => "/locked/" + b + "/"]];
    if (LS.watch) LS.watch((k, remote) => {
        if (remote || !k || !palKey) return;
        for (const [re, kind, f] of ACT_OF) {
            const m = re.exec(k);
            if (!m) continue;
            const p = f ? f(m[1], m[2]) : pageOf(m[1]);
            const here = p.split("#")[0] === location.pathname;
            calTrack(kind, p, here ? actTitle() : "");
            return;
        }
    });
    window.__calStore = {
        ready: () => !!palKey,
        activity: async (m) => (/^\d{4}-\d{2}$/.test(String(m)) ? actClean(await encSafe("calact:" + m)) : actClean(null)),
        flush: actFlush,
        onLock: (f) => { lockHooks.add(f); return () => lockHooks.delete(f); },
        read: async (y) => { const k = calKey(y); return k ? calClean(await encSafe(k)) : calClean(null); },
        // fn gets the year's days and returns them changed; the answer is what was saved (null when it could not be)
        update: (y, fn) => { const k = calKey(y); return k ? encUpdate(k, (cur) => { const c = calClean(cur); return calClean(fn(c) || c); }, (d) => !Object.keys(d.d).length && !Object.keys(d.lg).length) : Promise.resolve(null); },
        years: () => (safe(() => LS.keys()) || []).filter((k) => /^cal:\d{4}$/.test(k)).map((k) => +k.slice(4)).sort(),
        path: calPath,
        // Which views have a drawing (shown as a small pen mark in the month and year views); nothing is opened
        drawn: () => new Set((safe(() => LS.keys()) || []).filter((k) => k.startsWith("ink:/locked/calendar/")).map((k) => k.slice(4))),
        study: calStudy,
        title: (p) => (window.__libTitleOf ? window.__libTitleOf(p) : ""),
        watch: (fn) => (LS.watch ? LS.watch((k, remote) => { if (k && (k.startsWith("cal:") || k.startsWith("ink:/locked/calendar/") || k.startsWith("calact:") || k.startsWith("cards-log:") || k === "qb:state" || k.startsWith("nc:"))) fn(k, remote); }) : null),
        tags: CAL_TAGS.slice(),
    };
    // Adds a to-do to today's page of the calendar (from selected words on a study page): page is where it came from
    window.__calTodo = (text, page) => {
        const x = String(text || "").trim().replace(/\s+/g, " ").slice(0, 500);
        if (!x || !palKey) return Promise.resolve(false);
        const n = new Date(), k = n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0");
        const e = { id: "td-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), x, t: Date.now(), o: k };
        if (typeof page === "string" && page.startsWith("/locked/")) e.p = page;
        return window.__calStore.update(n.getFullYear(), (c) => { const r = Object.assign({}, c.d[k] || {}); r.td = (r.td || []).concat(e); r.t = Date.now(); c.d[k] = r; return c; }).then((res) => !!res);
    };
    // Opens the calendar inside the library (hash #cal, #cal=<view>/<date>); the page itself is src/calendar.js, loaded here
    // Back from the calendar to the page you were reading. Tapping the calendar from a page keeps that page's address and
    // how far down it was (this tab only, sessionStorage, no titles); the calendar's back button goes there, and the page
    // scrolls back to the same spot once it has drawn itself.
    const CAL_FROM = "cal-from", CAL_BACK = "cal-back";
    const calHere = () => location.pathname + location.search + location.hash;
    document.addEventListener("click", (e) => {
        const a = e.target.closest && e.target.closest("a.cal-btn, a.app-tabs__cal, a[data-cal-link]");
        if (!a || !/^\/locked\//.test(location.pathname)) return;
        if (location.pathname === "/locked/" && !/^#(q|a|c)=/.test(location.hash)) {
            if (!document.querySelector(".cal")) { safe(() => sessionStorage.removeItem(CAL_FROM)); return; }
            if (window.__calToday && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); window.__calToday(); }
            return;
        }
        safe(() => sessionStorage.setItem(CAL_FROM, JSON.stringify({ u: calHere().slice(0, 600), y: Math.round(window.scrollY), t: Date.now() })));
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { a.classList.add("is-busy"); setTimeout(() => a.classList.remove("is-busy"), 8000); } // shows at once that the tap landed while the calendar opens
    }, true);
    window.__calFrom = () => {
        const o = safe(() => JSON.parse(sessionStorage.getItem(CAL_FROM) || "null"));
        if (!o || typeof o.u !== "string" || !/^\/locked\/[^\s<>"'`\\]*$/.test(o.u) || Date.now() - (+o.t || 0) > 12 * 3600e3) return null;
        return { u: o.u, y: Math.max(0, +o.y || 0), path: o.u.replace(/[?#].*$/, ""), fresh: Date.now() - (+o.t || 0) < 60e3 };
    };
    // Back to the page: through the tab's history when the calendar was opened from it (the browser often still has the
    // page, scrolled where it was, so it shows at once), otherwise by opening it again (it then scrolls to the same spot)
    window.__calGoBack = () => {
        const f = window.__calFrom();
        if (!f) return false;
        safe(() => { sessionStorage.setItem(CAL_BACK, JSON.stringify({ u: f.u, y: f.y, t: Date.now() })); sessionStorage.removeItem(CAL_FROM); });
        const st = history.state && typeof history.state === "object" ? history.state : {}, n = st.calBack ? (+st.calN || 0) + 1 : 0;
        if (n > 0 && n < 50 && n < history.length) {
            const here = calHere();
            const t = setTimeout(() => { if (calHere() === here && document.visibilityState === "visible") location.href = f.u; }, 2500);
            window.addEventListener("pagehide", () => clearTimeout(t), { once: true });
            history.go(-n);
            return true;
        }
        location.href = f.u;
        return true;
    };
    // Back on a page the browser kept: it is already where you were
    window.addEventListener("pageshow", (e) => { if (!e.persisted) return; const o = safe(() => JSON.parse(sessionStorage.getItem(CAL_BACK) || "null")); if (o && o.u === calHere()) safe(() => sessionStorage.removeItem(CAL_BACK)); document.querySelectorAll(".cal-btn.is-busy, .app-tabs__cal.is-busy, .cal-back.is-busy").forEach((x) => x.classList.remove("is-busy")); });
    // On the page you came back to: scroll to where you were, as the content grows, until you scroll yourself
    window.__calReturn = () => {
        const o = safe(() => JSON.parse(sessionStorage.getItem(CAL_BACK) || "null"));
        if (!o || o.u !== calHere() || Date.now() - (+o.t || 0) > 600e3) return;
        safe(() => sessionStorage.removeItem(CAL_BACK));
        const y = Math.max(0, +o.y || 0);
        if (!y) return;
        let n = 0, stop = false;
        const quit = () => { stop = true; };
        ["wheel", "touchstart", "keydown", "pointerdown"].forEach((ev) => window.addEventListener(ev, quit, { once: true, passive: true }));
        const tryIt = () => {
            if (stop) return;
            if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
            if (++n < 16) setTimeout(tryIt, n < 6 ? 120 : 300);
        };
        tryIt();
    };
    // The library drawn late (the calendar opened first): drawn when the calendar closes, unless the library was locked
    window.__libShow = () => { const f = window.__libLater; window.__libLater = null; if (f && palKey) f(); };
    // calendar.js is fetched as soon as the page knows it is for the calendar, while the library is still being opened
    const calJs = () => {
        let sc = document.querySelector("script[data-cal-js]");
        if (sc) return sc;
        const me = document.querySelector('script[src*="/components.js"]');
        const v = me && me.src.indexOf("?") > 0 ? me.src.slice(me.src.indexOf("?")) : "";
        sc = document.createElement("script");
        sc.src = "/calendar.js" + v;
        sc.dataset.calJs = "1";
        sc.addEventListener("load", () => { sc.dataset.ok = "1"; });
        sc.addEventListener("error", () => { sc.dataset.ok = "0"; });
        document.head.appendChild(sc);
        return sc;
    };
    if (location.pathname === "/locked/" && /^#cal(=|$)/.test(location.hash)) calJs();
    // Any other locked page: once it is idle, calendar.js is fetched once per version, so the offline copy has it ready
    // and the calendar button opens it without a download
    else if (/^\/locked\//.test(location.pathname)) (window.requestIdleCallback || ((f) => setTimeout(f, 3000)))(() => {
        const me = document.querySelector('script[src*="/components.js"]'), v = me && me.src.indexOf("?") > 0 ? me.src.slice(me.src.indexOf("?")) : "";
        if (!v || safe(() => localStorage.getItem("cal-warm")) === v) return;
        fetch("/calendar.js" + v).then((r) => { if (r.ok) safe(() => localStorage.setItem("cal-warm", v)); }).catch(() => {});
    }, { timeout: 8000 });
    window.__calOpen = function (spec) {
        if (!palKey) return false;
        const host = document.querySelector("[data-locked-content]");
        if (!host) return false;
        // Arrived from a page by the calendar button: this history entry is the calendar's first, so its back button can
        // return through the tab's history (instant when the browser kept that page)
        const mark = () => { const f = window.__calFrom && window.__calFrom(); const st = history.state && typeof history.state === "object" ? history.state : {}; if (f && f.fresh && !st.calBack) history.replaceState(Object.assign({}, st, { calBack: 1, calN: 0 }), "", location.href); };
        const go = () => { if (!window.__calendar) return; window.__calendar(host, String(spec || "")); if (document.prerendering) document.addEventListener("prerenderingchange", mark, { once: true }); else mark(); };
        if (window.__calendar) { go(); return true; }
        const sc = calJs();
        const failed = () => { sc.remove(); window.__libShow(); if (window.__toast) window.__toast("The calendar could not load. Check the connection and try again."); };
        if (sc.dataset.ok === "1") go();
        else if (sc.dataset.ok === "0") failed();
        else { sc.addEventListener("load", go, { once: true }); sc.addEventListener("error", failed, { once: true }); }
        return true;
    };

    // ── Search across my notes: highlights, notes, cards, sticky notes and scratch pages ──
    // Matching happens in memory after each item is opened with the key. No readable
    // index is ever written to the device, so what is stored stays encrypted.
    async function gatherNotes() {
        const out = [];
        const lib = await libData().catch(() => null);
        const names = new Map();
        if (lib) lib.notebooks.forEach((n) => { if (!n || !okSlug(n.slug)) return; names.set("/locked/" + n.slug + "/", String(n.title || n.slug)); (Array.isArray(n.chapters) ? n.chapters : []).forEach((c) => { if (c && okSlug(c.slug)) names.set("/locked/" + n.slug + "/" + c.slug + "/", String(n.title || n.slug) + " \u203a " + String(c.title || c.slug)); }); });
        const nameOf = (p) => names.get(p) || (p.startsWith("/locked/" + QB_BOOK + "/") ? "Question bank" : "") || p.replace(/^\/locked\//, "").replace(/\/$/, "").replace(/\//g, " \u203a ");
        const sheetOf = new Map();
        for (const k of LS.keys()) {
            if (!k.startsWith("rough:")) continue;
            const p = k.slice(6);
            roughClean(await encSafe(k)).sheets.forEach((s) => { sheetOf.set(s.id, { p, title: s.title }); out.push({ kind: "Rough paper", text: s.title, note: "", page: nameOf(p), href: p + "#rough=" + s.id }); });
        }
        for (const k of LS.keys()) {
            if (k.startsWith("hl:")) {
                const p = k.slice(3);
                (await hlRead(p)).forEach((h) => out.push({ kind: h.ai ? (h.v === "c" ? "AI comment" : "AI note") : "Highlight", text: h.sq || h.q, note: h.ai ? mdPlain(h.note) : h.note, page: nameOf(p), href: pageOf(p) + (pageOf(p) === p ? "#hl-" + h.id : "") }));
            } else if (k.startsWith("ccards:")) {
                const doc = await encSafe(k);
                ccClean(doc).forEach((c) => out.push({ kind: "Card", text: c.qt, note: c.at, page: c.where || "My cards", href: c.href || "" }));
            } else if (k.startsWith("ncnote:")) {
                const book = k.slice(7), doc = await encSafe(k);
                if (doc && typeof doc === "object" && !Array.isArray(doc)) Object.keys(doc).forEach((slug) => { const x = doc[slug]; if (!okSlug(slug) || !x || typeof x.a !== "string") return; const p = ncPage(book, slug); const cx = [x.tc && "Time " + x.tc, x.sc && "Space " + x.sc].filter(Boolean).join(", "); if (x.a.trim() || cx) out.push({ kind: "Approach", text: x.a || cx, note: x.a ? cx : "", page: nameOf(p), href: p }); if (typeof x.p === "string" && x.p.trim()) out.push({ kind: "Problem", text: x.p.slice(0, 4000), note: "", page: nameOf(p), href: p }); });
            } else if (k.startsWith("ncode:")) {
                const m2 = k.match(/^ncode:([a-z0-9-]+):([a-z0-9-]+)$/), doc = m2 ? await encSafe(k) : null;
                if (doc) ceClean(doc).tabs.forEach((t) => { if (t.code.trim()) out.push({ kind: "Code", text: t.code.slice(0, 4000), note: (t.name || CE_LANGS[t.lang].name), page: nameOf(ncPage(m2[1], m2[2])), href: ncPage(m2[1], m2[2]) }); });
            } else if (k.startsWith("ncchat:")) {
                const m2 = k.match(/^ncchat:([a-z0-9-]+):([a-z0-9-]+)$/), doc = m2 ? await encSafe(k) : null;
                if (doc) {
                    const p = ncPage(m2[1], m2[2]), x = chatClean(doc);
                    x.pins.forEach((q) => { if (!q.del) out.push({ kind: "Note from AI", text: mdPlain(q.t), note: pinGroupName(q.k), page: nameOf(p), href: p }); });
                    Object.keys(x.ch).forEach((t) => chatLive(x, t).forEach((q) => { if (q.r === "a") out.push({ kind: "AI chat", text: mdPlain(q.t), note: t === "ask" ? "Ask" : CE_TASKS[t].label, page: nameOf(p), href: p }); }));
                }
            } else if (k.startsWith("aichat:")) {
                const p = k.slice(7), doc = await encSafe(k);
                if (doc) aicClean(doc).m.forEach((q) => { if (!q.del && q.r === "a") out.push({ kind: "AI chat", text: mdPlain(q.t), note: clip(q.cq, 140), page: nameOf(p), href: pageOf(p) }); });
            } else if (/^cal:\d{4}$/.test(k)) {
                const c = calClean(await encSafe(k));
                Object.keys(c.d).forEach((d) => { (c.d[d].td || []).forEach((e) => { if (!e.del && !e.mv) out.push({ kind: "To-do", text: e.x, note: e.d ? "Done" : "", page: "Calendar \u203a " + new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }), href: "/locked/#cal=d/" + d }); }); });
                Object.keys(c.d).forEach((d) => { const x = c.d[d]; if (x.tx || x.lb) out.push({ kind: "Calendar", text: x.tx || x.lb, note: x.tx ? x.lb || "" : "", page: "Calendar \u203a " + new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }), href: "/locked/#cal=d/" + d }); });
            } else if (k.startsWith("ink:/locked/calendar/")) {
                const p = k.slice(4), doc = await encSafe(k);
                (doc && Array.isArray(doc.n) ? doc.n : []).forEach((n) => { if (n && typeof n.t === "string" && n.t.trim()) out.push({ kind: "Sticky note", text: n.t, note: "", page: "Calendar", href: calHref(p) }); });
            } else if (k.startsWith("ink:")) {
                const p = k.slice(4), doc = await encSafe(k);
                const ro = p.startsWith("/locked/rough/"), ri = ro ? sheetOf.get(p.split("/")[3]) : null;
                (doc && Array.isArray(doc.n) ? doc.n : []).forEach((n) => { if (n && typeof n.t === "string" && n.t.trim()) out.push({ kind: "Sticky note", text: n.t, note: "", page: ro ? (ri ? nameOf(ri.p) + " › " + ri.title : "Rough paper") : p.startsWith("/locked/scratch/") ? "Scratch page" : nameOf(p), href: ro ? (ri ? ri.p + "#rough=" + p.split("/")[3] : "") : p.startsWith("/locked/scratch/") ? "/locked/#scratch=" + p.split("/")[3] : p }); });
            }
        }
        (await window.__scratchList()).forEach((s) => out.push({ kind: "Scratch page", text: s.title, note: "", page: "Library", href: "/locked/#scratch=" + s.id }));
        return out;
    }
    const markHtml = (text, toks) => {
        let h = esc(text);
        toks.forEach((x) => { h = h.replace(new RegExp("(" + reEsc(esc(x)) + ")", "gi"), "\u0001$1\u0002"); });
        return h.replace(/\u0001/g, "<mark>").replace(/\u0002/g, "</mark>");
    };
    const snippet = (t, toks) => { const low = t.toLowerCase(); let i = -1; for (const x of toks) { i = low.indexOf(x); if (i >= 0) break; } const a = Math.max(0, i - 70); return (a ? "\u2026" : "") + t.slice(a, a + 220) + (t.length > a + 220 ? "\u2026" : ""); };
    window.__openScratchList = async function () {
        if (!palKey || document.querySelector(".scl")) return;
        const prev = document.activeElement;
        const el = document.createElement("div");
        el.className = "kb-help ldb scl";
        el.innerHTML = `<div class="pal__scrim"></div><div class="kb-help__box ldb__box" role="dialog" aria-modal="true" aria-labelledby="scl-h" tabindex="-1"><div class="kb-help__head"><h2 id="scl-h">Scratch pages</h2><button type="button" class="fc__x" aria-label="Close">&times;</button></div><div class="ldb__body"><p class="ldb__p">Blank pages for diagrams and working-out. Draw with the pen, add sticky notes. They are encrypted and part of your backup.</p><form class="scl__new"><input type="text" maxlength="120" placeholder="Name a new page" aria-label="Name of the new page"><button type="submit" class="lib-tool">New page</button></form><ul class="ldb__list scl__list"></ul></div></div>`;
        document.body.appendChild(el);
        const list = el.querySelector(".scl__list");
        const close = () => { el.remove(); document.removeEventListener("keydown", onKey, true); if (prev && prev.isConnected) prev.focus({ preventScroll: true }); };
        const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
        document.addEventListener("keydown", onKey, true);
        el.querySelector(".pal__scrim").addEventListener("click", close);
        el.querySelector(".fc__x").addEventListener("click", close);
        const open = (id) => { close(); window.__scratchOpen(id); };
        el.querySelector("form").addEventListener("submit", async (e) => { e.preventDefault(); const id = await window.__scratchNew(e.target.querySelector("input").value); if (id) open(id); });
        el.addEventListener("click", (e) => { if (e.target.closest(".scl__rough a")) close(); });
        list.addEventListener("click", (e) => { const a = e.target.closest("[data-id]"); if (a) { e.preventDefault(); open(a.dataset.id); } });
        const items = await window.__scratchList();
        if (!el.isConnected) return;
        list.innerHTML = items.length ? items.map((s) => `<li><a href="#scratch=${s.id}" data-id="${s.id}"><span><b>${esc(s.title)}</b><small>${s.t ? esc(new Date(s.t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })) : ""}</small></span></a></li>`).join("") : '<li class="ldb__p">No scratch pages yet.</li>';
        // Rough paper: every chapter's sheets, so none gets lost
        const sheets = [];
        for (const k of LS.keys()) if (k.startsWith("rough:")) { const p = k.slice(6); roughClean(await encSafe(k)).sheets.forEach((s) => sheets.push({ p, s })); }
        if (sheets.length && el.isConnected) {
            const lib = await libData().catch(() => null), names = new Map();
            if (lib) lib.notebooks.forEach((n) => { if (n && okSlug(n.slug)) (Array.isArray(n.chapters) ? n.chapters : []).forEach((ch) => { if (ch && okSlug(ch.slug)) names.set("/locked/" + n.slug + "/" + ch.slug + "/", String(n.title || n.slug) + " › " + String(ch.title || ch.slug)); }); });
            if (el.isConnected) list.insertAdjacentHTML("afterend", '<h3 class="scl__h">Rough paper in chapters</h3><ul class="scl__list scl__rough">' + sheets.map(({ p, s }) => `<li><a href="${esc(p)}#rough=${s.id}"><span><b>${esc(s.title)}${s.done ? " ✓" : ""}</b><small>${esc(names.get(p) || p)}</small></span></a></li>`).join("") + "</ul>");
        }
        el.querySelector("input").focus();
    };
    window.__openNotesSearch = async function () {
        if (!palKey || document.querySelector(".nsr")) return;
        const prev = document.activeElement;
        const el = document.createElement("div");
        el.className = "kb-help ldb nsr";
        el.innerHTML = `<div class="pal__scrim"></div><div class="kb-help__box ldb__box" role="dialog" aria-modal="true" aria-labelledby="nsr-h" tabindex="-1"><div class="kb-help__head"><h2 id="nsr-h">Search my notes</h2><button type="button" class="fc__x" aria-label="Close">&times;</button></div><div class="ldb__body"><input type="search" class="nsr__in" placeholder="Search highlights, notes, cards and sticky notes" aria-label="Search my notes" autocomplete="off" spellcheck="false"><p class="ldb__msg" role="status">Opening your notes...</p><ul class="nsr__list"></ul></div></div>`;
        document.body.appendChild(el);
        const input = el.querySelector("input"), list = el.querySelector(".nsr__list"), m = el.querySelector(".ldb__msg");
        const close = () => { el.remove(); document.removeEventListener("keydown", onKey, true); if (prev && prev.isConnected) prev.focus({ preventScroll: true }); };
        const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
        document.addEventListener("keydown", onKey, true);
        el.querySelector(".pal__scrim").addEventListener("click", close);
        el.querySelector(".fc__x").addEventListener("click", close);
        input.focus();
        let items = [];
        const draw = () => {
            const toks = input.value.toLowerCase().split(/\s+/).filter(Boolean);
            if (!toks.length) { list.innerHTML = ""; m.textContent = items.length ? items.length + " item" + (items.length === 1 ? "" : "s") + " to search. Type a word." : "Nothing saved yet. Highlights, notes, cards and sticky notes will show up here."; return; }
            const hits = items.map((it) => {
                const hay = (it.text + " " + it.note + " " + it.page).toLowerCase();
                if (!toks.every((x) => hay.includes(x))) return null;
                let s = 0;
                toks.forEach((x) => { s += hay.split(x).length - 1; if (it.text.toLowerCase().includes(x)) s += 2; });
                if (hay.includes(toks.join(" "))) s += 5;
                return { it, s };
            }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 80);
            m.textContent = hits.length ? hits.length + " result" + (hits.length === 1 ? "" : "s") + (hits.length === 80 ? " (showing the best 80)" : "") : "Nothing found.";
            list.innerHTML = hits.map(({ it }) => `<li><a${it.href ? ` href="${esc(it.href)}"` : ""}><span class="nsr__k">${esc(it.kind)}</span> <span class="nsr__t">${markHtml(snippet(it.text, toks), toks)}</span>${it.note ? `<span class="nsr__n">${markHtml(snippet(it.note, toks), toks)}</span>` : ""}<span class="nsr__p">${esc(it.page)}</span></a></li>`).join("");
        };
        input.addEventListener("input", draw);
        try { items = await gatherNotes(); } catch (e) { items = []; }
        if (!el.isConnected) return;
        draw();
    };

    let inkUid = 0;
    window.__ink = function (box, opt) {
        opt = opt || {};
        const scr = opt.scroller || null; // a panel that scrolls on its own (rough paper) instead of the window
        if (!box || document.querySelector(scr ? ".ink-ui--panel" : ".ink-ui:not(.ink-ui--panel)")) return null;
        const path = opt.path || hlPath();
        const uid = ++inkUid;
        const sY = () => (scr ? scr.scrollTop : window.scrollY);
        const vRect = () => { if (!scr) return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }; const r = scr.getBoundingClientRect(); return { left: r.left, top: r.top, width: Math.max(1, r.width), height: Math.max(1, r.height) }; };
        let view = vRect();
        const toPageY = (cy) => cy - view.top + sY();
        const toClientY = (py) => py - sY() + view.top;
        const HEAD = "h1[id], h2[id], h3[id], h4[id]";
        const BLOCK = "p, li, pre, blockquote, table, figure", BLOCK_SKIP = ".hl-ai, .ce-pins, .mock-bar, .bk-foot, .bk-pager, .bk-mpager, .nb-bar, .nb-hl, .hl-pins, .ai-card, .bk-ckicker";
        const prefs = Object.assign({ tool: "pen", snap: true, pen: { c: "#ef4444", w: 3 }, hl: { c: "#facc15", w: 18 } }, load("ink-prefs", {}));
        if (!["pen", "hl", "erase", "lasso", "note"].includes(prefs.tool)) prefs.tool = "pen";
        let strokes = [], notes = [], sel = new Set(), undo = [], redo = [], on = false, cur = null, loaded = false, raf = 0, writing = Promise.resolve(), leveling = false;
        (window.__saving = window.__saving || []).push(() => writing); // the update banner waits for it
        let size = 0; // characters of the packed strokes, to hold the page under its limit
        // opt.unit: the page is drawn the same on every screen, larger or smaller as a whole (the calendar). Points are kept in
        // the page's own units (unit wide), so y and the pen's width scale with the width too, not only x. In memory they are
        // screen pixels at the scale now (fNow); a new width scales every stroke and note by the change.
        const unitW = +opt.unit > 0 ? +opt.unit : 0;
        let fNow = 0;
        const rescale = (k) => {
            const seen = new Set();
            const one = (s) => { if (!s || typeof s !== "object") return; if (Array.isArray(s)) { s.forEach(one); return; } if (Array.isArray(s.pts) && !seen.has(s.pts)) { seen.add(s.pts); s.pts.forEach((q) => { q[1] *= k; }); if (s.w) s.w *= k; } else if (s.y !== undefined && s.t !== undefined && !seen.has(s)) { seen.add(s); s.y *= k; } };
            strokes.forEach(one); notes.forEach(one);
            undo.concat(redo).forEach((a) => Object.keys(a || {}).forEach((x) => one(a[x])));
        };
        const sizeOf = (s) => JSON.stringify(inkPack(s)).length;

        // ── Layers ──
        const cv = document.createElement("canvas");
        cv.className = "ink-cv" + (scr ? " ink-cv--panel" : "");
        cv.setAttribute("aria-hidden", "true");
        document.body.appendChild(cv);
        const ctx = cv.getContext("2d");
        const ui = document.createElement("div");
        ui.className = "ink-ui" + (scr ? " ink-ui--panel" : "");
        ui.innerHTML = `<button type="button" class="ink-fab" data-i="toggle" aria-pressed="false" aria-label="Pen mode" title="Write and draw on this page. Drag to move it anywhere">${PEN_ICON()}<span>Pen</span><i class="ink-fab__dot" aria-hidden="true"></i></button>
<div class="ink-bar" role="toolbar" aria-label="Pen tools" hidden>
${scr ? "" : '<span class="ink-grip" title="Drag to move the pen tools. Double tap to put them back." aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>'}
<div class="ink-grp" role="group" aria-label="Tool"><button type="button" data-tool="pen" aria-label="Pen" title="Pen (B)">${PEN_ICON()}</button><button type="button" data-tool="hl" aria-label="Highlighter" title="Highlighter (H)">${HL_ICON()}</button><button type="button" data-tool="erase" aria-label="Eraser" title="Eraser (E). Holding the S Pen button while writing, or the eraser end, also erases">${ERASE_ICON()}</button><button type="button" data-tool="lasso" aria-label="Select" title="Select (L). Circle strokes to move, recolour, delete or turn into a card">${LASSO_ICON()}</button><button type="button" data-tool="note" aria-label="Sticky note" title="Sticky note (T). Tap the page to add one">${NOTE_ICON()}</button></div>
<div class="ink-grp ink-selgrp" role="group" aria-label="Selection" hidden><button type="button" data-i="seldel">Delete</button><button type="button" data-i="selcard" title="Turn the selected drawing into a flashcard">Card</button><button type="button" data-i="selnone">Deselect</button></div>
<div class="ink-grp ink-colors" role="group" aria-label="Colour">${INK_COLORS.concat(["#facc15"]).map((c) => `<button type="button" class="ink-sw ink-sw--pen" data-c="${c}" style="--sw:${c}" aria-label="Colour ${c}"></button>`).join("")}${HL_INK.map(([c, n]) => `<button type="button" class="ink-sw ink-sw--hl" data-c="${c}" style="--sw:${c}" aria-label="${n} highlighter" title="${n}"></button>`).join("")}<label class="ink-sw ink-sw--custom" title="Pick any colour"><input type="color" aria-label="Custom colour" value="#ef4444"></label></div>
<label class="ink-grp ink-size" title="Thickness"><span class="ink-dot" aria-hidden="true"></span><input type="range" min="1" max="24" step="0.5" value="3" aria-label="Thickness"></label>
<div class="ink-grp ink-extra"><button type="button" data-i="snap" aria-pressed="true" title="Hold the pen still at the end of a stroke to turn it into a clean line, circle, rectangle, triangle or arrow">Snap</button><button type="button" data-i="level" title="Drag a box round handwriting to level it onto straight lines">Level</button><button type="button" data-i="pentest" title="Check whether the S Pen side button reaches this page. When it does, a click while the pen hovers turns Pen mode on or off">Pen button</button></div>
<div class="ink-grp ink-extra"><button type="button" data-i="pagecard" title="Turn what you drew on screen into a flashcard">Card</button></div>
<div class="ink-grp ink-extra"><button type="button" data-i="clear" aria-label="Clear this page's ink" title="Clear this page's ink">Clear</button></div>
<div class="ink-grp"><button type="button" data-i="undo" aria-label="Undo" title="Undo (Ctrl+Z)">&#8630;</button><button type="button" data-i="redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)">&#8631;</button><button type="button" class="ink-morebtn" data-i="more" aria-pressed="false" aria-label="More pen tools" title="More tools: snap, level, card, clear">&#8943;</button></div>
<button type="button" class="ink-done" data-i="toggle" aria-label="Done">Done</button>
<p class="ink-msg" role="status"></p>
</div>`;
        (opt.uiHost || document.body).appendChild(ui);
        const bar = ui.querySelector(".ink-bar"), fab = ui.querySelector(".ink-fab"), range = ui.querySelector('input[type="range"]'), custom = ui.querySelector('input[type="color"]'), msg = ui.querySelector(".ink-msg");
        const say = (t) => { msg.textContent = t; };
        const savePrefs = () => save("ink-prefs", prefs);
        // The tools used less often (snap, level, card, clear) fold behind a ⋯ button, so the bar stays one short row
        const moreSet = (on) => { ui.classList.toggle("is-more", on); const b = ui.querySelector('[data-i="more"]'); if (b) b.setAttribute("aria-pressed", String(on)); safe(() => localStorage.setItem("ink-more", on ? "1" : "0")); };
        moreSet(safe(() => localStorage.getItem("ink-more")) === "1");
        // The Pen button and the pen tools float: drag either one anywhere on the screen (the tools by their grip), and it
        // stays there on every page of this device (localStorage ink-pos, as parts of the screen so turning the tablet keeps
        // it on screen). A double tap on the grip, or on the Pen button while dragging is off, puts them back.
        const floatOff = [];
        if (!scr) {
            const POS = "ink-pos";
            const posAll = () => { const o = safe(() => JSON.parse(localStorage.getItem(POS) || "{}")) || {}; return o && typeof o === "object" ? o : {}; };
            const place = (el, which) => {
                const q = posAll()[which];
                if (!q || !(q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1)) { el.style.left = el.style.top = el.style.right = el.style.bottom = ""; el.classList.remove("is-placed"); return; }
                if (el.hidden) return; // has no size while hidden: placed again when it shows (a guessed size left it half off the screen)
                const vw = (document.documentElement.clientWidth || window.innerWidth || 1), vh = window.innerHeight, r = el.getBoundingClientRect();
                const w = r.width || el.offsetWidth || 120, h = r.height || el.offsetHeight || 42;
                el.style.left = Math.round(Math.max(4, Math.min(vw - w - 4, q.x * vw))) + "px";
                el.style.top = Math.round(Math.max(4, Math.min(vh - h - 4, q.y * vh))) + "px";
                el.style.right = el.style.bottom = "auto";
                el.classList.add("is-placed");
            };
            const keep = (which, q) => { const o = posAll(); if (q) o[which] = q; else delete o[which]; safe(() => localStorage.setItem(POS, JSON.stringify(o))); };
            const drag = (el, handle, which) => {
                let st = null, moved = false;
                handle.addEventListener("pointerdown", (e) => {
                    if (e.pointerType === "mouse" && e.button !== 0) return;
                    const r = el.getBoundingClientRect();
                    st = { id: e.pointerId, x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height };
                    moved = false;
                });
                handle.addEventListener("pointermove", (e) => {
                    if (!st || e.pointerId !== st.id) return;
                    const dx = e.clientX - st.x, dy = e.clientY - st.y;
                    if (!moved && Math.hypot(dx, dy) < 8) return;
                    if (!moved) { moved = true; try { handle.setPointerCapture(e.pointerId); } catch (x) { /* gone */ } el.classList.add("is-dragging"); }
                    e.preventDefault();
                    const vw = (document.documentElement.clientWidth || window.innerWidth || 1), vh = window.innerHeight;
                    el.style.left = Math.round(Math.max(4, Math.min(vw - st.w - 4, st.l + dx))) + "px";
                    el.style.top = Math.round(Math.max(4, Math.min(vh - st.h - 4, st.t + dy))) + "px";
                    el.style.right = el.style.bottom = "auto";
                    el.classList.add("is-placed");
                });
                const end = (e) => {
                    if (!st || (e && e.pointerId !== st.id)) return;
                    st = null;
                    if (!moved) return;
                    el.classList.remove("is-dragging");
                    const r = el.getBoundingClientRect();
                    keep(which, { x: +(r.left / (document.documentElement.clientWidth || window.innerWidth || 1)).toFixed(4), y: +(r.top / (window.innerHeight || 1)).toFixed(4) });
                    // the tap that ends a drag doesn't also press the button
                    const eat = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
                    handle.addEventListener("click", eat, { capture: true, once: true });
                    setTimeout(() => handle.removeEventListener("click", eat, true), 400);
                };
                handle.addEventListener("pointerup", end);
                handle.addEventListener("pointercancel", end);
                handle.addEventListener("dblclick", (e) => { if (handle === el) return; e.preventDefault(); keep(which, null); place(el, which); });
            };
            const grip = bar.querySelector(".ink-grip");
            drag(fab, fab, "fab");
            if (grip) drag(bar, grip, "bar");
            const replace = () => { place(fab, "fab"); if (!bar.hidden) place(bar, "bar"); };
            requestAnimationFrame(replace);
            const shownMo = new MutationObserver(() => { if (!bar.hidden) place(bar, "bar"); if (!fab.hidden) place(fab, "fab"); });
            shownMo.observe(bar, { attributes: true, attributeFilter: ["hidden"] });
            shownMo.observe(fab, { attributes: true, attributeFilter: ["hidden"] });
            floatOff.push(() => shownMo.disconnect());
            const onR = () => requestAnimationFrame(replace);
            window.addEventListener("resize", onR);
            floatOff.push(() => window.removeEventListener("resize", onR));
        }

        // ── Where things are ──
        // Headings, content blocks and the summary line of each folding section are the anchors; their page positions are measured once per layout
        let heads = [], hid = new Map(), sums = new Map(), boxR = { left: 0, width: 1 }, dirty = true, away = new WeakSet();
        // Is it on the page right now? A closed <details> keeps its contents laid out where they would be if it were open
        // (Chrome hides them with content-visibility), so a box with a size is not enough: the browser is asked.
        const shown = (el) => {
            if (!el || !el.isConnected) return false;
            if (el.checkVisibility) return el.checkVisibility();
            const q = el.getBoundingClientRect();
            if (!q.width && !q.height) return false;
            for (let c = el, a = el.parentElement; a; c = a, a = a.parentElement) if (a.tagName === "DETAILS" && !a.open && !(c.tagName === "SUMMARY" && c.parentElement === a)) return false;
            return true;
        };
        // An anchor that is not on the page right now (folded away in a closed <details>, say): its writing and sticky notes
        // are hidden until it shows again
        const shownTop = (el) => { for (let a = el.parentElement; a && a !== box.parentElement; a = a.parentElement) if (shown(a)) return toPageY(a.getBoundingClientRect().top); return null; };
        // The page's own summaries ("s" and their place among them), the same numbering everywhere
        const sumList = () => [...box.querySelectorAll("summary")].filter((el) => !el.closest(BLOCK_SKIP));
        const measure = () => {
            view = vRect();
            const r = box.getBoundingClientRect();
            boxR = { left: r.left, width: Math.max(1, r.width) };
            if (unitW && r.width > 1) { const nf = r.width / unitW; if (fNow && Math.abs(nf / fNow - 1) > 1e-4) rescale(nf / fNow); fNow = nf; }
            hid = new Map(); sums = new Map();
            heads = [];
            const put = (id, el) => { if (shown(el)) heads.push({ id, top: toPageY(el.getBoundingClientRect().top) }); else hid.set(id, shownTop(el)); };
            box.querySelectorAll(HEAD).forEach((el) => put(el.id, el));
            // Strokes hang off the nearest paragraph, list item, code block or table above them (not only a heading), so when the text
            // reflows (the tablet is turned, or an AI note is pasted below) the writing stays beside the words it was written next to.
            // The id is the block's position among the page's own content blocks; notes, bars and other added things are not counted.
            // A section's summary line is an anchor too ("s"), so a mark on a section's title stays with it when the section folds.
            if (!scr) {
                let bi = 0;
                box.querySelectorAll(BLOCK).forEach((el) => { if (!el.closest(BLOCK_SKIP)) put("b" + bi++, el); });
                sumList().forEach((el, i) => { put("s" + i, el); sums.set("s" + i, el); });
            }
            heads.sort((a, b) => a.top - b.top);
            heads.unshift({ id: "", top: toPageY(r.top) });
            dirty = false;
            reproject();
        };
        const headTop = (id) => { if (dirty) measure(); if (!id) return heads[0].top; const h = heads.find((x) => x.id === id); if (h) return h.top; const t = hid.get(id); return t != null ? t : heads[0].top; };
        const hidden = (id) => { if (dirty) measure(); return !!id && hid.has(id); };
        // Hangs off a section's summary line, but sits below it (in the section's text) while the section is folded
        const underFold = (id, y0) => {
            const el = sums.get(id), d = el && el.parentElement;
            if (!d || d.tagName !== "DETAILS" || d.open) return false;
            return y0 > toPageY(el.getBoundingClientRect().bottom) - 2;
        };
        // A stroke that is not on the page now: its words are folded away, or it sits in a folded section
        const gone = (s) => { if (dirty) measure(); return away.has(s) || hidden(s.h); };
        const headAt = (pageY) => { if (dirty) measure(); let h = heads[0]; for (const x of heads) { if (x.top <= pageY) h = x; else break; } return h; };
        // Page position of a stored point
        const toScreen = (s, q, top) => [boxR.left + q[0] * boxR.width, toClientY(top + q[1])];
        const layout = () => { dirty = true; if (scr) fit(); schedule(); };

        // ── Pen marks that stay beside the same words ──
        // Each stroke also remembers the character it was written next to (its block, the character's place in it and a
        // few words around it), where it started from that character in pixels, and its shape in pixels. When the text
        // reflows (the tablet is turned, a narrower window, another device, a note added above) the stroke is drawn again
        // beside that same character. If the page changed (an answer rewritten, a block added above), the words around it
        // find the character again. When its words are folded away, the stroke is hidden with them. truth holds this for
        // the strokes in memory; on disk it is the stroke's a. A stroke with no text near it keeps the older anchoring
        // (nearest block above, x as a share of the width).
        const truth = new WeakMap();
        const TXT_SKIP = "button, svg, script, style, .heading-anchor, .hl-cm, .hl-ai__more, .hl-ai__cp";
        let blocks = null, posCache = new Map(), txtCache = new Map();
        const anchorBlocks = () => {
            if (blocks) return blocks;
            blocks = new Map();
            if (scr) return blocks;
            let bi = 0;
            box.querySelectorAll(BLOCK).forEach((el) => { if (!el.closest(BLOCK_SKIP)) blocks.set("b" + bi++, el); }); // the same numbering as measure()
            sumList().forEach((el, i) => blocks.set("s" + i, el));
            box.querySelectorAll(".hl-ai[data-for]").forEach((n) => { const id = n.dataset.for; if (!/^[\w-]{1,40}$/.test(id)) return; let j = 0; n.querySelectorAll(BLOCK).forEach((el) => blocks.set("n" + id + "." + j++, el)); }); // inside an AI note
            return blocks;
        };
        const textsOf = (el) => {
            const own = el.closest(".hl-ai, .ce-pins"), out = [];
            const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (t) => { const p = t.parentElement; return !p || p.closest(TXT_SKIP) || p.closest(".hl-ai, .ce-pins") !== own ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
            for (let t = w.nextNode(); t; t = w.nextNode()) out.push(t);
            return out;
        };
        // A block's text nodes and their words joined (the offsets a stroke remembers count in this)
        const textOf = (k, el) => { let v = txtCache.get(k); if (!v) { const ts = textsOf(el); v = { ts, T: ts.map((t) => t.data).join("") }; txtCache.set(k, v); } return v; };
        const rng = document.createRange();
        const charRect = (t, i) => { rng.setStart(t, i); rng.setEnd(t, Math.min(t.length, i + 1)); const rs = rng.getClientRects(); return rs.length ? rs[0] : null; };
        // The words around a character, to find it again when the page changes: up to CTX characters either side
        const CTX = 12;
        const ctxAt = (T, o) => { const a = Math.max(0, o - CTX); return { t: T.slice(a, Math.min(T.length, o + CTX + 1)), j: o - a }; };
        // Spaces may differ (a line break in one copy of the page, a space in another): compare with runs of white space as one
        const squash = (s) => { let out = "", sp = false; const map = []; for (let i = 0; i < s.length; i++) { if (/\s/.test(s[i])) { if (!sp) { out += " "; map.push(i); } sp = true; } else { out += s[i]; map.push(i); sp = false; } } return { s: out, map }; };
        // Where the remembered words are in T, nearest to where they were: the character's offset, or -1
        const findCtx = (T, t, j, near) => {
            let best = -1, bd = 1e9;
            for (let i = T.indexOf(t); i >= 0; i = T.indexOf(t, i + 1)) { const d = Math.abs(i + j - near); if (d < bd) { bd = d; best = i + j; } }
            if (best >= 0) return best;
            const A = squash(T), B = squash(t), jb = B.map.indexOf(j);
            if (jb < 0 || B.s.trim().length < 4) return -1;
            for (let i = A.s.indexOf(B.s); i >= 0; i = A.s.indexOf(B.s, i + 1)) { const at = A.map[i + jb]; const d = Math.abs(at - near); if (d < bd) { bd = d; best = at; } }
            return best;
        };
        // Blocks of the same kind as k, nearest first: page blocks and summaries for a page block, the same AI note first for a note
        const kin = (k) => {
            const fam = k[0] === "n" ? "n" : "bs", note = k[0] === "n" ? k.slice(0, k.lastIndexOf(".") + 1) : "", num = (x) => +(x.match(/\d+$/) || [0])[0], n0 = num(k), out = [];
            anchorBlocks().forEach((el, k2) => { if (k2 !== k && fam.includes(k2[0])) out.push({ k: k2, el, d: (note && !k2.startsWith(note) ? 1e6 : 0) + (k2[0] === k[0] ? Math.abs(num(k2) - n0) : 5e5) }); });
            return out.sort((a, b) => a.d - b.d);
        };
        // Which character a remembered anchor means now: { k, el, ts, o }, or null when it is not on the page
        const locate = (a) => {
            const el = anchorBlocks().get(a.k);
            if (el) {
                const { ts, T } = textOf(a.k, el);
                if (!a.t) return a.o < T.length ? { k: a.k, el, ts, o: a.o } : null; // an older anchor: by its place only
                if (T.substr(a.o - a.j, a.t.length) === a.t) return { k: a.k, el, ts, o: a.o };
                const o = findCtx(T, a.t, a.j, a.o);
                if (o >= 0) return { k: a.k, el, ts, o };
            }
            if (!a.t) return null;
            // Not in its own block any more: the same words in the nearest block of its kind (the page changed above it)
            for (const c of kin(a.k)) { const { ts, T } = textOf(c.k, c.el), o = findCtx(T, a.t, a.j, a.o); if (o >= 0) return { k: c.k, el: c.el, ts, o }; }
            // A few words were changed around it: the five characters either side, in its own block
            if (el && a.t.length > 11) {
                const lo = Math.max(0, a.j - 5), sub = a.t.slice(lo, a.j + 6), { ts, T } = textOf(a.k, el), o = findCtx(T, sub, a.j - lo, a.o);
                if (o >= 0) return { k: a.k, el, ts, o };
            }
            return null;
        };
        // Where a remembered character is now: { x: its left edge on screen, y: its top on the page, k, o }, { off: true } when
        // its words are folded away, or null when they are not on the page
        const charPos = (a) => {
            const ck = a.k + "@" + a.o + "@" + (a.t || "");
            if (posCache.has(ck)) return posCache.get(ck);
            let res = null;
            const at = locate(a);
            if (at) {
                let n = at.o;
                for (const t of at.ts) {
                    if (n < t.length) {
                        if (!shown(t.parentElement)) { res = { off: true }; break; }
                        const r = charRect(t, n);
                        if (r && (r.width || r.height)) res = { x: r.left, y: toPageY(r.top), k: at.k, o: at.o, T: textOf(at.k, at.el).T };
                        else res = { off: true };
                        break;
                    }
                    n -= t.length;
                }
            } else if (a.k[0] === "n") res = { off: true }; // its AI note is not on the page (not drawn yet, or deleted): neither is the writing on it
            posCache.set(ck, res);
            return res;
        };
        const distTo = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
        const distUp = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(3 * (r.top - y), 0, y - r.bottom)); // text below the point counts three times as far
        const ANCHOR_NEAR = 160;
        // The character nearest a stroke, or a group of strokes (one written word or phrase), as it is on screen now. Every
        // stroke of a group gets the same character, each with its own offset from it, so the word moves as one when the
        // text reflows (anchored one by one, the letters of a word went to different characters and came apart).
        const anchorFor = (s) => anchorGroup([s])[0];
        const anchorGroup = (list) => {
            const none = list.map(() => null);
            if (scr || !list.length || list.some((s) => !s.pts.length || gone(s))) return none;
            // Look from the middle of the strokes: an underline belongs to the words above it, a circle to the words inside
            let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
            const firsts = list.map((s) => {
                const ht = headTop(s.h);
                s.pts.forEach((p) => { const px = boxR.left + p[0] * boxR.width, py = toClientY(ht + p[1]); x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); });
                return [boxR.left + s.pts[0][0] * boxR.width, toClientY(ht + s.pts[0][1])];
            });
            const CX = (x0 + x1) / 2, CY = (y0 + y1) / 2;
            const cands = [];
            anchorBlocks().forEach((el, k) => { if (!shown(el)) return; const r = el.getBoundingClientRect(); if (!r.width && !r.height) return; const d = distTo(r, CX, CY); if (d < ANCHOR_NEAR) cands.push({ k, el, d, a: r.width * r.height }); });
            cands.sort((a, b) => a.d - b.d || a.a - b.a);
            let best = null;
            for (const c of cands.slice(0, 4)) {
                if (best && c.d > best.d + 40) break;
                let off = 0;
                for (const t of textOf(c.k, c.el).ts) {
                    rng.selectNodeContents(t);
                    const rs = [...rng.getClientRects()];
                    const nd = rs.length ? Math.min(...rs.map((r) => distUp(r, CX, CY))) : 1e9;
                    if ((!best || nd < best.d) && shown(t.parentElement)) {
                        const txt = t.data;
                        for (let i = 0; i < txt.length; i++) {
                            if (/\s/.test(txt[i])) continue;
                            const r = charRect(t, i);
                            if (!r || (!r.width && !r.height)) continue;
                            const d = distUp(r, CX, CY);
                            if (!best || d < best.d) best = { d, k: c.k, el: c.el, o: off + i, r };
                        }
                    }
                    off += t.length;
                }
            }
            if (!best || best.d > ANCHOR_NEAR) return none;
            const cx = ctxAt(textOf(best.k, best.el).T, best.o);
            return list.map((s, i) => ({ k: best.k, o: best.o, t: cx.t, j: cx.j, x: Math.round((firsts[i][0] - best.r.left) * 10) / 10, y: Math.round((firsts[i][1] - best.r.top) * 10) / 10, W: Math.round(boxR.width), h: s.h, pts: s.pts.map((p) => p.slice()) }));
        };
        // After a layout change: put every remembered stroke back beside its character, and hide what is folded away
        function reproject() {
            blocks = null; posCache = new Map(); txtCache = new Map(); away = new WeakSet();
            if (scr) return;
            const placed = [];
            strokes.forEach((s) => {
                const a = truth.get(s);
                const p = a ? charPos(a) : null;
                if (p && p.off) { away.add(s); return; } // its words are folded away: so is the writing
                if (p) {
                    // The page changed and the words were found somewhere else: remember the new place (saved with the next change)
                    if (p.k !== a.k || p.o !== a.o) { a.k = p.k; a.o = p.o; }
                    if (!a.t) Object.assign(a, ctxAt(p.T, p.o)); // an older anchor learns the words around it
                    const P = a.pts, X0 = p.x + a.x, Y0 = p.y + a.y;
                    let hd = heads[0];
                    for (const x of heads) { if (x.top <= Y0) hd = x; else break; }
                    s.h = hd.id;
                    s.pts = P.map((q) => [(X0 + (q[0] - P[0][0]) * a.W - boxR.left) / boxR.width, Y0 + (q[1] - P[0][1]) - hd.top, q[2]]);
                } // else its text is not on the page: it stays where it was
                // Written under a section's title (hanging off its summary line) while it was open: folded away with the section
                const own = p ? (p.k[0] === "s" ? p.k : "") : s.h;
                if (own && sums.has(own) && !hid.has(own)) { const top = headTop(s.h); let y0 = 1e9; s.pts.forEach((q) => { y0 = Math.min(y0, top + q[1]); }); if (underFold(own, y0)) away.add(s); }
                if (p) placed.push(s);
            });
            // On a narrower screen a word's character can sit near the edge, with the word running off the screen: slide the
            // whole word (never a part of it) back onto the screen. Writing in a margin that is on screen stays where it is.
            const vw = document.documentElement.clientWidth || window.innerWidth, groups = new Map();
            placed.forEach((s) => { const k = s.g || s.id; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); });
            groups.forEach((mem) => {
                let x0 = 1e9, x1 = -1e9;
                mem.forEach((s) => s.pts.forEach((q) => { const x = boxR.left + q[0] * boxR.width; x0 = Math.min(x0, x); x1 = Math.max(x1, x); }));
                const lo = 2, hi = vw - 2;
                const dx = x1 - x0 > hi - lo ? lo - x0 : x0 < lo ? lo - x0 : x1 > hi ? hi - x1 : 0;
                if (dx) mem.forEach((s) => { s.pts = s.pts.map((q) => [q[0] + dx / boxR.width, q[1], q[2]]); });
            });
        }
        // Takes in strokes read from storage. Pen strokes saved before words were grouped (no g) were anchored one by one, so
        // the strokes of one written word could hold different characters and come apart when the text reflowed. They are
        // grouped here once, the way they would have been grouped when written: strokes next to each other in the list,
        // same colour, drawn at the same width beside the same heading, touching. The group takes its first stroke's
        // character and each stroke keeps its exact place from it, so nothing moves at the width it was written at.
        // Returns true when something changed (saved once by the caller).
        const adopt = (list) => {
            list.forEach((s) => { if (s.a) { truth.set(s, Object.assign({}, s.a, { h: s.h, pts: s.pts.map((p) => p.slice()) })); delete s.a; } });
            if (scr || unitW) return false;
            const bw = boxR.width || box.getBoundingClientRect().width || 0;
            let grp = null, changed = false;
            const close = () => { grp = null; };
            for (const s of list) {
                if (s.k !== "p" || s.g || !s.pts.length) { close(); continue; }
                const a = truth.get(s), W = a ? a.W : bw;
                if (!W) { close(); continue; }
                const P = a ? a.pts : s.pts, h = a ? a.h : s.h;
                const b = inkBox(P, W);
                if (grp && grp.c === s.c && grp.W === W && grp.h === h && !!grp.a === !!a && inkJoins(grp.b, b)) {
                    grp.b = inkUnion(grp.b, b);
                    s.g = grp.lead.id; changed = true;
                    if (a && grp.a) {
                        const L = grp.a;
                        const na = { k: L.k, o: L.o, x: Math.round((L.x + (P[0][0] - L.pts[0][0]) * W) * 10) / 10, y: Math.round((L.y + (P[0][1] - L.pts[0][1])) * 10) / 10, W, h, pts: a.pts };
                        if (L.t) { na.t = L.t; na.j = L.j; }
                        truth.set(s, na);
                    } else if (!a) truth.delete(s);
                    if (!grp.lead.g) grp.lead.g = grp.lead.id;
                } else grp = { lead: s, c: s.c, W, h, a, b };
            }
            // A group whose strokes hold different characters (merged by sync with a copy saved by an older version of the
            // site): the strokes take the first one's character again, so the word moves as one
            const byG = new Map();
            list.forEach((s) => { const a = truth.get(s); if (s.g && a) { if (!byG.has(s.g)) byG.set(s.g, []); byG.get(s.g).push([s, a]); } });
            byG.forEach((mem) => {
                const L = mem[0][1];
                if (mem.length < 2 || mem.every(([, a]) => a.k === L.k && a.o === L.o) || mem.some(([, a]) => a.W !== L.W || a.h !== L.h)) return;
                mem.slice(1).forEach(([s, a]) => {
                    const na = { k: L.k, o: L.o, x: Math.round((L.x + (a.pts[0][0] - L.pts[0][0]) * L.W) * 10) / 10, y: Math.round((L.y + (a.pts[0][1] - L.pts[0][1])) * 10) / 10, W: L.W, h: L.h, pts: a.pts };
                    if (L.t) { na.t = L.t; na.j = L.j; }
                    truth.set(s, na);
                });
                changed = true;
            });
            return changed;
        };
        // A new pen stroke joins the word or phrase being written when it comes soon after the last one, in the same colour,
        // touching it; otherwise it starts a group of its own. Highlighter strokes mark text and are never grouped.
        let lastInk = null;
        const groupFor = (s) => {
            const now = Date.now();
            if (s.k !== "p" || scr || unitW || !s.pts.length) { lastInk = null; return; }
            const W = boxR.width, b = inkBox(s.pts.map((q) => [q[0], headTop(s.h) + q[1]]), W), L = lastInk;
            if (L && now - L.t < INK_GROUP_MS && L.c === s.c) {
                const mem = strokes.filter((x) => x.g === L.g);
                if (mem.length && !mem.some(gone)) {
                    let u = null;
                    mem.forEach((m) => { const t = headTop(m.h); const mb = inkBox(m.pts.map((q) => [q[0], t + q[1]]), W); u = u ? inkUnion(u, mb) : mb; });
                    if (inkJoins(u, b)) s.g = L.g;
                }
            }
            if (!s.g) s.g = s.id;
            lastInk = { g: s.g, t: now, c: s.c };
        };

        // ── Drawing ──
        let fitWas = "";
        const fit = () => {
            view = vRect();
            const dpr = Math.min(3, window.devicePixelRatio || 1), w = view.width, h = view.height;
            // The same size as before: the canvas is kept (making a full-screen canvas again is what made the pen slow to turn on)
            const sig = [w, h, view.left, view.top, dpr].join(",");
            if (sig === fitWas && cv.width) return false;
            fitWas = sig;
            cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
            cv.style.left = view.left + "px"; cv.style.top = view.top + "px";
            cv.style.width = w + "px"; cv.style.height = h + "px";
            ctx.setTransform(dpr, 0, 0, dpr, -view.left * dpr, -view.top * dpr); // drawing stays in page-client coordinates
            if (scr) { const s = notesLayer.style; s.left = view.left + "px"; s.top = view.top + "px"; s.width = w + "px"; s.height = h + "px"; s.overflow = "hidden"; }
            dirty = true;
            return true;
        };
        const widthAt = (s, p) => (s.k === "h" ? s.w : s.w * (0.35 + 1.3 * p));
        function drawStroke(s, g, P0) {
            g = g || ctx;
            const P = P0 || s.pts.map((q) => toScreen(s, q, headTop(s.h)));
            g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = s.c; g.fillStyle = s.c;
            if (s.k === "h") {
                g.globalAlpha = 0.38;
                g.lineWidth = s.w;
                g.beginPath(); g.moveTo(P[0][0], P[0][1]);
                for (let i = 1; i < P.length - 1; i++) g.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
                if (P.length > 1) g.lineTo(P[P.length - 1][0], P[P.length - 1][1]); else g.lineTo(P[0][0] + 0.01, P[0][1]);
                g.stroke(); g.globalAlpha = 1;
                return;
            }
            if (P.length === 1) { g.beginPath(); g.arc(P[0][0], P[0][1], widthAt(s, s.pts[0][2]) / 2, 0, 7); g.fill(); return; }
            // Straight edges (a snapped shape) stay sharp; handwriting is drawn as smooth curves
            if (P.some((q, i) => i && Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) > 30)) {
                g.lineWidth = widthAt(s, 0.5);
                g.beginPath(); g.moveTo(P[0][0], P[0][1]);
                for (let i = 1; i < P.length; i++) g.lineTo(P[i][0], P[i][1]);
                g.stroke();
                return;
            }
            // Curves between the midpoints of neighbouring points, each as wide as the pressure there
            for (let i = 1; i < P.length; i++) {
                const from = i > 1 ? [(P[i - 1][0] + P[i][0]) / 2, (P[i - 1][1] + P[i][1]) / 2] : P[0];
                const to = i < P.length - 1 ? [(P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2] : P[i];
                g.lineWidth = widthAt(s, (s.pts[i - 1][2] + s.pts[i][2]) / 2);
                g.beginPath(); g.moveTo(from[0], from[1]);
                g.quadraticCurveTo(P[i][0], P[i][1], to[0], to[1]);
                g.stroke();
            }
        }
        // Strokes that touch the screen right now
        const visible = (s) => {
            if (gone(s)) return false;
            const top = headTop(s.h);
            let y0 = 1e9, y1 = -1e9;
            for (const q of s.pts) { const y = toClientY(top + q[1]); if (y < y0) y0 = y; if (y > y1) y1 = y; }
            return y1 + s.w > view.top - 10 && y0 - s.w < view.top + view.height + 10;
        };
        function paint() {
            raf = 0;
            if (!box.isConnected) return cleanup();
            view = vRect();
            if (dirty) measure();
            ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore();
            strokes.forEach((s) => {
                if (!visible(s)) return;
                const mv = cur && cur.move && sel.has(s.id);
                if (mv) { ctx.save(); ctx.translate(cur.dx, cur.dy); }
                drawStroke(s);
                if (mv) ctx.restore();
            });
            if (cur && cur.s) drawStroke(cur.pred && !cur.snapped ? Object.assign({}, cur.s, { pts: cur.s.pts.concat(cur.pred) }) : cur.s);
            if (sel.size) { const bb = selBox(); if (bb) { const mx = cur && cur.move ? cur.dx : 0, my = cur && cur.move ? cur.dy : 0; ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = "rgba(120,160,255,.95)"; ctx.lineWidth = 1.5; ctx.strokeRect(bb[0] + mx, bb[1] + my, bb[2] - bb[0], bb[3] - bb[1]); ctx.restore(); } }
            if (cur && cur.lasso && cur.lasso.length > 1) { ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = "rgba(120,160,255,.95)"; ctx.fillStyle = "rgba(120,160,255,.10)"; ctx.lineWidth = 1.5; ctx.beginPath(); cur.lasso.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
            placeNotes();
            if (cur && cur.level) { const [a, b, x, y] = cur.level; ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = "rgba(120,160,255,.95)"; ctx.fillStyle = "rgba(120,160,255,.10)"; ctx.lineWidth = 1.5; ctx.fillRect(Math.min(a, x), Math.min(b, y), Math.abs(x - a), Math.abs(y - b)); ctx.strokeRect(Math.min(a, x), Math.min(b, y), Math.abs(x - a), Math.abs(y - b)); ctx.restore(); }
            if (cur && cur.erase && cur.at) { ctx.strokeStyle = "rgba(128,128,128,.9)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cur.at[0], cur.at[1], ERASE_R, 0, 7); ctx.stroke(); }
        }
        function schedule() { if (!raf) raf = requestAnimationFrame(paint); }

        // ── Selection, sticky notes and cards ──
        const penKey = () => (prefs.tool === "hl" ? "hl" : "pen");
        const selBox = () => {
            let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
            strokes.forEach((s) => { if (!sel.has(s.id)) return; const top = headTop(s.h); s.pts.forEach((q) => { const [X, Y] = toScreen(s, q, top); x0 = Math.min(x0, X - s.w / 2); x1 = Math.max(x1, X + s.w / 2); y0 = Math.min(y0, Y - s.w / 2); y1 = Math.max(y1, Y + s.w / 2); }); });
            return x0 > x1 ? null : [x0 - 6, y0 - 6, x1 + 6, y1 + 6];
        };
        const inPoly = (x, y, poly) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) r = !r; } return r; };
        function pickLasso(poly) {
            let len = 0;
            for (let i = 1; i < poly.length; i++) len += Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]);
            if (len < 12) { const hit = strokes.filter((s) => visible(s) && nearStroke(s, poly[0][0], poly[0][1], 10)).pop(); sel = new Set(hit ? [hit.id] : []); }
            else sel = new Set(strokes.filter((s) => { if (!visible(s)) return false; const top = headTop(s.h); let n = 0; s.pts.forEach((q) => { const [X, Y] = toScreen(s, q, top); if (inPoly(X, Y, poly)) n++; }); return n / s.pts.length >= 0.5; }).map((s) => s.id));
            say(sel.size ? sel.size + " selected. Drag to move, pick a colour to recolour." : "Nothing selected. Circle some ink.");
            refresh(); schedule();
        }
        // Changes some strokes (move, recolour) so that it can be undone
        function changeStrokes(ids, fn) {
            const before = [], after = [];
            strokes = strokes.map((s) => { if (!ids.has(s.id)) return s; const n = fn(s); before.push(s); after.push(n); return n; });
            if (!after.length) return;
            size = strokes.reduce((a, s) => a + sizeOf(s), 0);
            undo.push({ t: "mod", before, after }); redo = [];
            persist(); schedule(); refresh();
        }
        function commitMove(dx0, dy0) {
            if (dirty) measure();
            const W = boxR.width, sl = strokes.filter((s) => sel.has(s.id));
            if (!sl.length || Math.abs(dx0) + Math.abs(dy0) < 2) { schedule(); return; }
            let minX = 1e9, maxX = -1e9, minY = 1e9;
            sl.forEach((s) => { const t = headTop(s.h); s.pts.forEach((q) => { minX = Math.min(minX, q[0] * W); maxX = Math.max(maxX, q[0] * W); minY = Math.min(minY, t + q[1]); }); });
            const dx = Math.max(-minX, Math.min(W - maxX, dx0)), dy = Math.max(headTop("") - minY, dy0);
            // Part of a written word moved away is a group of its own now; the rest of the word stays a group
            const part = new Map();
            sl.forEach((s) => { if (s.g && !part.has(s.g)) part.set(s.g, strokes.some((x) => x.g === s.g && !sel.has(x.id)) ? inkId() : s.g); });
            lastInk = null;
            changeStrokes(sel, (s) => {
                const t = headTop(s.h), P = s.pts.map((q) => [q[0] * W + dx, t + q[1] + dy, q[2]]), a = headAt(P[0][1]);
                return Object.assign({}, s, { h: a.id, pts: P.map((q) => [Math.max(0, Math.min(1, q[0] / W)), q[1] - a.top, q[2]]) }, s.g ? { g: part.get(s.g) } : {});
            });
        }
        const deleteSel = () => {
            const ss = strokes.filter((s) => sel.has(s.id));
            if (!ss.length) return;
            strokes = strokes.filter((s) => !sel.has(s.id)); sel = new Set();
            size = strokes.reduce((a, s) => a + sizeOf(s), 0);
            undo.push({ t: "del", ss }); redo = [];
            persist(); schedule(); refresh();
        };
        const recolor = (col) => changeStrokes(sel, (s) => Object.assign({}, s, { c: col.toLowerCase() }));
        // Sticky notes: small text boxes anchored like strokes (a heading and a width fraction)
        const notesLayer = document.createElement("div");
        notesLayer.className = "ink-notes" + (scr ? " ink-notes--panel" : "");
        document.body.appendChild(notesLayer);
        const noteEls = new Map();
        const noteById = (id) => notes.find((n) => n.id === id);
        function noteEl(n) {
            let el = noteEls.get(n.id);
            if (el) return el;
            el = document.createElement("div");
            el.className = "ink-note";
            el.dataset.id = n.id;
            el.innerHTML = '<div class="ink-note__bar"><button type="button" class="ink-note__dot" aria-label="Change colour"></button><span class="ink-note__grip" aria-hidden="true"></span><button type="button" class="ink-note__x" aria-label="Delete note">&times;</button></div><textarea aria-label="Sticky note" maxlength="2000" rows="3" placeholder="Write here"></textarea>';
            el.querySelector("textarea").value = n.t;
            notesLayer.appendChild(el);
            noteEls.set(n.id, el);
            return el;
        }
        function placeNotes() {
            if (dirty) measure();
            const have = new Set(notes.map((n) => n.id));
            noteEls.forEach((el, id) => { if (!have.has(id)) { el.remove(); noteEls.delete(id); } });
            notes.forEach((n) => {
                const el = noteEl(n), top = toClientY(headTop(n.h) + n.y), left = boxR.left + n.x * boxR.width;
                el.style.setProperty("--nc", n.c);
                el.style.width = Math.max(110, n.w * boxR.width) + "px";
                el.style.transform = `translate(${Math.round(left - view.left)}px, ${Math.round(top - view.top)}px)`;
                const off = hidden(n.h) || (sums.has(n.h) && underFold(n.h, headTop(n.h) + n.y)); // folded away with its section
                el.hidden = off || top > view.top + view.height + 40 || top < view.top - 400;
            });
        }
        let noteSave = 0;
        const saveSoon = () => { clearTimeout(noteSave); noteSave = setTimeout(persist, 500); };
        function addNote(x, y) {
            if (notes.length >= INK_MAX_NOTES) { say("This page has as many sticky notes as it can hold."); return; }
            if (dirty) measure();
            const pageY = toPageY(y), a = headAt(pageY);
            const n = { id: inkId(), h: a.id, x: Math.max(0, Math.min(0.7, (x - boxR.left) / boxR.width)), y: pageY - a.top, w: 0.3, t: "", c: NOTE_COLORS[notes.length % NOTE_COLORS.length] };
            notes.push(n); undo.push({ t: "nadd", n }); redo = [];
            prefs.tool = "pen"; savePrefs();
            persist(); placeNotes(); refresh();
            const ta = noteEl(n).querySelector("textarea");
            ta.focus({ preventScroll: true });
        }
        notesLayer.addEventListener("input", (e) => { const el = e.target.closest(".ink-note"), n = el && noteById(el.dataset.id); if (n && e.target.matches("textarea")) { n.t = e.target.value.slice(0, 2000); saveSoon(); } });
        notesLayer.addEventListener("click", (e) => {
            const el = e.target.closest(".ink-note"), n = el && noteById(el.dataset.id);
            if (!n) return;
            if (e.target.closest(".ink-note__x")) {
                if (n.t.trim() && !window.confirm("Delete this sticky note?")) return;
                notes = notes.filter((x) => x.id !== n.id); undo.push({ t: "ndel", n }); redo = [];
                persist(); placeNotes(); refresh();
            } else if (e.target.closest(".ink-note__dot")) { n.c = NOTE_COLORS[(NOTE_COLORS.indexOf(n.c) + 1) % NOTE_COLORS.length]; persist(); placeNotes(); }
        });
        // Moving a note by its top bar, and sizing it with the corner
        let drag = null;
        notesLayer.addEventListener("pointerdown", (e) => {
            const el = e.target.closest(".ink-note");
            if (!el) return;
            if (e.target.closest(".ink-note__bar") && !e.target.closest("button")) {
                const r = el.getBoundingClientRect();
                drag = { el, id: el.dataset.id, ox: e.clientX - r.left, oy: e.clientY - r.top, pid: e.pointerId };
                try { e.target.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
                e.preventDefault();
            }
        });
        notesLayer.addEventListener("pointermove", (e) => { if (drag && drag.pid === e.pointerId) drag.el.style.transform = `translate(${Math.round(e.clientX - drag.ox - view.left)}px, ${Math.round(e.clientY - drag.oy - view.top)}px)`; });
        const endDrag = (e) => {
            if (!drag || drag.pid !== e.pointerId) return;
            const d = drag; drag = null;
            const n = noteById(d.id);
            if (!n) return;
            if (dirty) measure();
            const pageY = toPageY(e.clientY - d.oy), a = headAt(pageY);
            n.h = a.id; n.y = pageY - a.top; n.x = Math.max(0, Math.min(0.95, (e.clientX - d.ox - boxR.left) / boxR.width));
            persist(); placeNotes();
        };
        notesLayer.addEventListener("pointerup", endDrag);
        notesLayer.addEventListener("pointercancel", endDrag);
        notesLayer.addEventListener("pointerup", (e) => {
            const el = e.target.closest(".ink-note"), n = el && noteById(el.dataset.id);
            if (!n || drag) return;
            const w = Math.max(0.12, Math.min(1, el.offsetWidth / boxR.width));
            if (Math.abs(w - n.w) > 0.01) { n.w = w; persist(); }
        });
        // A picture of some ink, to put on a flashcard
        function renderPng(ss) {
            if (dirty) measure();
            const W = boxR.width;
            let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, pad = 0;
            ss.forEach((s) => { const t = headTop(s.h); pad = Math.max(pad, s.w); s.pts.forEach((q) => { const X = q[0] * W, Y = t + q[1]; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }); });
            const m = 16 + pad; x0 -= m; y0 -= m; x1 += m; y1 += m;
            const bg = getComputedStyle(document.body).backgroundColor || "#1b1d23";
            let sc = Math.min(1, 900 / Math.max(x1 - x0, y1 - y0));
            for (let tries = 0; tries < 3; tries++, sc *= 0.7) {
                const cw = Math.max(40, Math.round((x1 - x0) * sc)), ch = Math.max(40, Math.round((y1 - y0) * sc)), cc = document.createElement("canvas");
                cc.width = cw; cc.height = ch;
                const g = cc.getContext("2d");
                g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
                ss.forEach((s) => { const t = headTop(s.h), P = s.pts.map((q) => [(q[0] * W - x0) * sc, (t + q[1] - y0) * sc]); drawStroke(Object.assign({}, s, { w: Math.max(0.6, s.w * sc) }), g, P); });
                const url = cc.toDataURL("image/png");
                if (url.length < 240000) return url;
            }
            return "";
        }
        function inkCard(ss) {
            const book = opt.cardBook !== undefined ? opt.cardBook : opt.path ? "" : bookHere();
            if (!book) { say("Cards belong to a book. Open a page of a book or notebook to make one."); return; }
            if (!ss.length) { say("Draw something first, or select a drawing with the lasso."); return; }
            const img = renderPng(ss);
            if (!img) { say("That drawing is too big for a card. Select a smaller part."); return; }
            const a = headAt(ss[0].h ? headTop(ss[0].h) : headTop(""));
            window.__cardEditor({ book, qt: "", at: "", img, ib: "a", where: opt.cardWhere || pageTitle(), href: opt.cardHref || path + (a && a.id ? "#" + a.id : "") });
        }

        // ── Pointer input ──
        const ERASE_R = 14;
        let penAt = 0, pan = null, flingRaf = 0;
        const stopFling = () => { if (flingRaf) { cancelAnimationFrame(flingRaf); flingRaf = 0; } };
        // Let go of the screen while moving and it keeps gliding, like normal scrolling
        const fling = (vy) => {
            stopFling();
            let last = performance.now();
            const step = (now) => {
                const dt = Math.min(48, now - last); last = now;
                (scr || window).scrollBy({ top: vy * dt, behavior: "instant" });
                vy *= Math.pow(0.994, dt); // slows down smoothly
                flingRaf = Math.abs(vy) > 0.02 && box.isConnected ? requestAnimationFrame(step) : 0;
            };
            flingRaf = requestAnimationFrame(step);
        };
        const toolNow = (e) => ((e.buttons & 32) || e.button === 5 || (e.pointerType === "pen" && (e.buttons & 2)) ? "erase" : prefs.tool);
        const stat = () => `${strokes.length} stroke${strokes.length === 1 ? "" : "s"}${notes.length ? `, ${notes.length} note${notes.length === 1 ? "" : "s"}` : ""}`;
        function point(e) {
            const pageY = toPageY(e.clientY);
            if (!cur.anchor) { const h = headAt(pageY); cur.anchor = h; }
            const p = e.pointerType === "mouse" || !(e.pressure > 0) ? 0.5 : e.pressure;
            return [(e.clientX - boxR.left) / boxR.width, pageY - cur.anchor.top, p];
        }
        function nearStroke(s, x, y, r) {
            if (gone(s)) return false; // writing that is not on screen is never erased or picked
            const top = headTop(s.h);
            let px = null, py = null;
            for (const q of s.pts) {
                const [sx, sy] = toScreen(s, q, top);
                const reach = r + (s.k === "h" ? s.w / 2 : s.w * 0.8);
                if (Math.hypot(sx - x, sy - y) <= reach) return true;
                if (px !== null) {
                    // distance from the point to the segment
                    const dx = sx - px, dy = sy - py, l2 = dx * dx + dy * dy;
                    if (l2 > 0) { const t = Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / l2)); if (Math.hypot(px + t * dx - x, py + t * dy - y) <= reach) return true; }
                }
                px = sx; py = sy;
            }
            return false;
        }
        function eraseAt(x, y) {
            const hit = strokes.filter((s) => visible(s) && nearStroke(s, x, y, ERASE_R));
            if (!hit.length) return;
            cur.gone = (cur.gone || []).concat(hit);
            const ids = new Set(hit.map((s) => s.id));
            strokes = strokes.filter((s) => !ids.has(s.id));
        }
        cv.addEventListener("contextmenu", (e) => e.preventDefault());
        if (scr) cv.addEventListener("wheel", (e) => { scr.scrollBy({ left: e.deltaX, top: e.deltaY, behavior: "instant" }); e.preventDefault(); }, { passive: false }); // the paper sits under this layer, so the wheel is passed on to it
        cv.addEventListener("pointerdown", (e) => {
            if (!on || cur || pan) return;
            if (e.pointerType === "touch") {
                // A finger never draws: it scrolls. Not while the pen is near (a resting palm)
                if (Date.now() - penAt < 300) return;
                stopFling();
                pan = { id: e.pointerId, x: e.clientX, y: e.clientY, s: [[performance.now(), e.clientY]] };
                try { cv.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
                return;
            }
            if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 5) return;
            e.preventDefault();
            if (e.pointerType === "pen") penAt = Date.now();
            view = vRect();
            if (dirty) measure();
            const tool = toolNow(e);
            try { cv.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
            if (leveling) { cur = { id: e.pointerId, level: [e.clientX, e.clientY, e.clientX, e.clientY] }; schedule(); return; }
            if (tool === "lasso") {
                const bb = sel.size ? selBox() : null;
                if (bb && e.clientX >= bb[0] && e.clientX <= bb[2] && e.clientY >= bb[1] && e.clientY <= bb[3]) cur = { id: e.pointerId, move: true, from: [e.clientX, e.clientY], dx: 0, dy: 0 };
                else { sel = new Set(); cur = { id: e.pointerId, lasso: [[e.clientX, e.clientY]] }; refresh(); }
                schedule(); return;
            }
            if (tool === "note") { addNote(e.clientX, e.clientY); return; }
            if (tool === "erase") { cur = { id: e.pointerId, erase: true, at: [e.clientX, e.clientY] }; eraseAt(e.clientX, e.clientY); schedule(); return; }
            const t = prefs[tool === "hl" ? "hl" : "pen"];
            cur = { id: e.pointerId, s: { id: inkId(), k: tool === "hl" ? "h" : "p", c: t.c, w: t.w, h: "", pts: [] }, anchor: null, raw: [], holdAt: [e.clientX, e.clientY], hold: 0, snapped: "" };
            const q = point(e);
            cur.raw.push(q);
            cur.s.h = cur.anchor.id;
            cur.s.pts = cur.raw.slice();
            schedule();
        });
        cv.addEventListener("pointermove", (e) => {
            if (e.pointerType === "pen") penAt = Date.now();
            if (pan && pan.id === e.pointerId) {
                (scr || window).scrollBy({ left: pan.x - e.clientX, top: pan.y - e.clientY, behavior: "instant" }); pan.x = e.clientX; pan.y = e.clientY;
                pan.s.push([performance.now(), e.clientY]); if (pan.s.length > 6) pan.s.shift();
                return;
            }
            if (!cur || cur.id !== e.pointerId) return;
            e.preventDefault();
            const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
            if (cur.level) { cur.level[2] = e.clientX; cur.level[3] = e.clientY; schedule(); return; }
            if (cur.move) { cur.dx = e.clientX - cur.from[0]; cur.dy = e.clientY - cur.from[1]; schedule(); return; }
            if (cur.lasso) { cur.lasso.push([e.clientX, e.clientY]); schedule(); return; }
            if (cur.snapped) { if (cur.snapped === "line") { cur.raw = [cur.raw[0], point(e)]; cur.s.pts = cur.raw.slice(); schedule(); } return; } // a snapped line follows the pen
            if (cur.erase) { (evs.length ? evs : [e]).forEach((ev) => eraseAt(ev.clientX, ev.clientY)); cur.at = [e.clientX, e.clientY]; schedule(); return; }
            (evs.length ? evs : [e]).forEach((ev) => {
                const last = cur.raw[cur.raw.length - 1], q = point(ev);
                if (Math.hypot((q[0] - last[0]) * boxR.width, q[1] - last[1]) < 0.6) return; // a hair of movement is noise
                cur.raw.push(q);
            });
            cur.s.pts = cur.raw.slice(-4000);
            // Where the pen is about to be: drawn ahead for this frame only (never saved), so the line keeps up with the tip
            cur.pred = null;
            if (e.pointerType === "pen" && e.getPredictedEvents) {
                const last = cur.raw[cur.raw.length - 1];
                const ps = e.getPredictedEvents().slice(0, 2).map((ev) => point(ev)).filter((q) => Math.hypot((q[0] - last[0]) * boxR.width, q[1] - last[1]) < 30);
                if (ps.length) cur.pred = ps;
            }
            // Holding the pen still turns the stroke into a clean shape
            if (prefs.snap && cur.raw.length >= 5 && Math.hypot(e.clientX - cur.holdAt[0], e.clientY - cur.holdAt[1]) > 3) {
                cur.holdAt = [e.clientX, e.clientY];
                clearTimeout(cur.hold);
                const c0 = cur;
                cur.hold = setTimeout(() => snapNow(c0), 550);
            }
            schedule();
        });
        function snapNow(c0) {
            if (cur !== c0 || c0.snapped || !c0.anchor) return;
            if (dirty) measure();
            const P = c0.raw.map((q) => [boxR.left + q[0] * boxR.width, toClientY(c0.anchor.top + q[1])]);
            const sh = inkShape(P);
            if (!sh) return;
            c0.raw = sh.pts.map((q) => [(q[0] - boxR.left) / boxR.width, toPageY(q[1]) - c0.anchor.top, 0.5]);
            c0.s.pts = c0.raw.slice();
            c0.snapped = sh.k;
            if (navigator.vibrate) navigator.vibrate(12);
            say("Snapped to " + sh.k);
            setTimeout(() => { if (msg.textContent.startsWith("Snapped")) refresh(); }, 1400);
            schedule();
        }
        const finish = (e) => {
            if (pan && pan.id === e.pointerId) {
                const s = pan.s, a = s[0], b = s[s.length - 1];
                pan = null;
                if (e.type === "pointerup" && s.length > 1 && performance.now() - b[0] < 80 && b[0] > a[0]) { const v = (a[1] - b[1]) / (b[0] - a[0]); if (Math.abs(v) > 0.25) fling(v); }
                return;
            }
            if (!cur || cur.id !== e.pointerId) return;
            const c = cur;
            cur = null;
            clearTimeout(c.hold);
            if (c.lasso) { pickLasso(c.lasso); return; }
            if (c.move) { commitMove(c.dx, c.dy); return; }
            if (c.level) {
                leveling = false; refresh();
                const [a, b, x, y] = c.level, rx0 = Math.min(a, x), rx1 = Math.max(a, x), ry0 = Math.min(b, y), ry1 = Math.max(b, y);
                if (dirty) measure();
                const inside = strokes.filter((s) => { if (gone(s)) return false; const t = headTop(s.h); let sx = 0, sy = 0; s.pts.forEach((q) => { sx += boxR.left + q[0] * boxR.width; sy += toClientY(t + q[1]); }); sx /= s.pts.length; sy /= s.pts.length; return sx >= rx0 && sx <= rx1 && sy >= ry0 && sy <= ry1; });
                const ch = inside.length ? inkLevel(inside, headTop, headAt, boxR.width) : [];
                if (ch.length) {
                    const map = new Map(ch.map((m) => [m.from.id, m.to]));
                    strokes = strokes.map((s) => map.get(s.id) || s);
                    undo.push({ t: "mod", before: ch.map((m) => m.from), after: ch.map((m) => m.to) }); redo = [];
                    persist(); say("Levelled " + ch.length + " stroke" + (ch.length === 1 ? "" : "s"));
                } else say(inside.length ? "That writing is already level." : "No ink in that box.");
                schedule();
                setTimeout(() => { if (msg.textContent.startsWith("Levelled") || msg.textContent.startsWith("That") || msg.textContent.startsWith("No ink")) refresh(); }, 1800);
                return;
            }
            if (c.erase) {
                if (c.gone && c.gone.length) { size = strokes.reduce((a, s) => a + sizeOf(s), 0); undo.push({ t: "del", ss: c.gone }); redo = []; persist(); }
                schedule(); refresh(); return;
            }
            if (e.type === "pointercancel" && c.raw.length < 2) { schedule(); return; }
            // Simplify in screen pixels, then keep it
            const px = c.raw.map((q) => [q[0] * boxR.width, q[1], q[2], q]);
            const kept = c.snapped ? c.raw : inkSimplify(px, 0.45).map((q) => q[3]);
            const s = Object.assign({}, c.s, { pts: kept });
            const add = sizeOf(s);
            if (strokes.length >= INK_MAX_STROKES || size + add > INK_MAX_CHARS) { say("This page is full of ink. Erase something or clear the page."); if (window.__toast) window.__toast("This page is full of ink. Erase something or clear the page."); schedule(); return; }
            groupFor(s);
            strokes.push(s); size += add;
            undo.push({ t: "add", s }); redo = [];
            persist(); schedule(); refresh();
        };
        cv.addEventListener("pointerup", finish);
        cv.addEventListener("pointercancel", finish);
        cv.addEventListener("lostpointercapture", finish);

        // ── Saving ──
        const persist = () => {
            if (!scr && loaded && !unitW) { // new or changed strokes (and older ones, a few at a time) learn their character
                if (dirty) measure();
                blocks = null; posCache = new Map(); txtCache = new Map(); // notes may have been drawn again since the last measure
                let n = 0;
                const seen = new Set();
                for (let i = strokes.length - 1; i >= 0 && n < 60; i--) {
                    const s = strokes[i];
                    if (truth.has(s) || gone(s) || (s.g && seen.has(s.g))) continue;
                    const mem = s.g ? strokes.filter((x) => x.g === s.g) : [s];
                    if (s.g) seen.add(s.g);
                    // A written word is anchored as one: every stroke gets the same character, so they reflow together
                    if (mem.length > 1 && !mem.some(gone)) {
                        const as = anchorGroup(mem);
                        mem.forEach((m, j) => { if (as[j] || !truth.has(m)) truth.set(m, as[j]); });
                        n += mem.length;
                    } else { truth.set(s, anchorFor(s)); n++; }
                }
            }
            const snap = strokes.map((s) => { const a = truth.get(s); return a ? Object.assign({}, s, { h: a.h, pts: a.pts, a: Object.assign({ k: a.k, o: a.o, x: a.x, y: a.y, W: a.W }, a.t ? { t: a.t, j: a.j } : {}) }) : s; }), nsnap = notes.map((n) => Object.assign({}, n));
            if (unitW && fNow) { const k = 1 / fNow; snap.forEach((s, i) => { snap[i] = Object.assign({}, s, { w: Math.min(60, Math.max(0.5, Math.round(s.w * k * 100) / 100)), pts: s.pts.map((q) => [q[0], q[1] * k, q[2]]) }); }); nsnap.forEach((n) => { n.y *= k; }); }
            writing = writing.then(() => inkWrite(path, snap, nsnap)).catch(() => {}); };
        // An AI note changed (parts taken out, or edited as text): writing beside its blocks follows them to their new places,
        // and writing beside a block that is gone stays where it is and is anchored again to the words now nearest it
        const onNoteMoved = (e) => {
            if (!box.isConnected) return document.removeEventListener("hl-note-moved", onNoteMoved);
            const d = e.detail || {}, pre = "n" + d.id + ".";
            if (!Array.isArray(d.map) || !/^[\w-]{1,40}$/.test(String(d.id))) return;
            let n = 0;
            strokes.forEach((s) => {
                const a = truth.get(s);
                if (!a || typeof a.k !== "string" || !a.k.startsWith(pre)) return;
                const j = d.map[+a.k.slice(pre.length)];
                if (j >= 0) { if (a.k !== pre + j) { a.k = pre + j; n++; } } else { truth.delete(s); n++; }
            });
            if (n) { dirty = true; persist(); schedule(); }
        };
        document.addEventListener("hl-note-moved", onNoteMoved);
        const reload = () => inkRead(path).then((d) => {
            if (!box.isConnected) return;
            if (unitW) { if (dirty || !fNow) measure(); const k = fNow || 1; d.s.forEach((s) => { s.w *= k; s.pts = s.pts.map((q) => [q[0], q[1] * k, q[2]]); }); d.n.forEach((n) => { n.y *= k; }); }
            const fixed = adopt(d.s); strokes = d.s; notes = d.n; sel = new Set(); size = d.s.reduce((a, s) => a + sizeOf(s), 0); loaded = true; dirty = true; schedule(); refresh();
            if (fixed) persist(); });
        const onStore = (e) => {
            if (!box.isConnected) return window.removeEventListener("storage", onStore);
            if (e.key === inkKey(path) && !cur && !notesLayer.contains(document.activeElement)) reload(); // drawn in another tab
        };
        window.addEventListener("storage", onStore);

        // ── Undo, redo, clear ──
        function apply(a, back) {
            if (a.t === "nadd" || a.t === "ndel") { const put = (a.t === "nadd") !== back; if (put) { if (!notes.some((x) => x.id === a.n.id)) notes.push(a.n); } else notes = notes.filter((x) => x.id !== a.n.id); return; }
            if (a.t === "mod") { const from = back ? a.after : a.before, to = back ? a.before : a.after, m = new Map(from.map((s, i) => [s.id, to[i]])); strokes = strokes.map((s) => m.get(s.id) || s); size = strokes.reduce((n, s) => n + sizeOf(s), 0); return; }
            const add = (a.t === "add") !== back; // true: put strokes in
            const ss = a.t === "add" ? [a.s] : a.ss;
            if (add) { const have = new Set(strokes.map((s) => s.id)); ss.forEach((s) => { if (!have.has(s.id)) strokes.push(s); }); }
            else { const ids = new Set(ss.map((s) => s.id)); strokes = strokes.filter((s) => !ids.has(s.id)); }
            size = strokes.reduce((n, s) => n + sizeOf(s), 0);
        }
        const doUndo = () => { const a = undo.pop(); if (!a) return; apply(a, true); redo.push(a); persist(); schedule(); refresh(); };
        const doRedo = () => { const a = redo.pop(); if (!a) return; apply(a, false); undo.push(a); persist(); schedule(); refresh(); };
        const doClear = () => {
            if (!strokes.length) return;
            if (!window.confirm("Clear all ink on this page? You can still undo it right after.")) return;
            undo.push({ t: "del", ss: strokes.slice() }); redo = [];
            strokes = []; size = 0; persist(); schedule(); refresh();
        };

        // ── Toolbar ──
        function refresh() {
            ui.querySelectorAll("[data-tool]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tool === prefs.tool)));
            const t = prefs[penKey()];
            ui.querySelector(".ink-selgrp").hidden = !sel.size;
            ui.querySelectorAll(".ink-sw[data-c]").forEach((b) => b.setAttribute("aria-pressed", String(prefs.tool !== "erase" && b.dataset.c.toLowerCase() === t.c.toLowerCase())));
            ui.classList.toggle("is-erase", prefs.tool === "erase");
            ui.classList.toggle("is-hl", prefs.tool === "hl" && !sel.size); // highlighter colours in place of the pen colours
            ui.querySelector('[data-i="snap"]').setAttribute("aria-pressed", String(!!prefs.snap));
            ui.querySelector('[data-i="level"]').setAttribute("aria-pressed", String(leveling));
            const hl = prefs.tool === "hl";
            range.min = hl ? 6 : 1; range.max = hl ? 48 : 24;
            range.value = String(t.w);
            const fd = ui.querySelector(".ink-fab__dot");
            if (fd) fd.style.background = prefs.tool === "erase" ? "var(--fg-subtle)" : t.c;
            ui.querySelector(".ink-dot").style.cssText = `width:${Math.min(22, t.w)}px;height:${Math.min(22, t.w)}px;background:${prefs.tool === "erase" ? "var(--fg-subtle)" : t.c};opacity:${hl ? 0.55 : 1}`;
            if (custom.value.toLowerCase() !== t.c.toLowerCase() && /^#[0-9a-f]{6}$/i.test(t.c)) custom.value = t.c;
            ui.querySelector('[data-i="undo"]').disabled = !undo.length;
            ui.querySelector('[data-i="redo"]').disabled = !redo.length;
            ui.querySelector('[data-i="clear"]').disabled = !strokes.length;
            ui.querySelector('[data-i="pagecard"]').hidden = !!opt.path && opt.cardBook === undefined;
            say(on ? (sel.size ? sel.size + " selected. Drag to move, pick a colour to recolour." : leveling ? "Drag a box round the writing to level it" : prefs.tool === "note" ? "Tap the page to put a sticky note there" : prefs.tool === "lasso" && !sel.size ? "Circle ink to select it" : stat()) : "");
        }
        const mainPen = !scr && (!opt.path || opt.main); // the page's own pen (a chapter, or a view of the question bank): its on/off carries to the next page in this tab
        function setOn(v) {
            on = v;
            if (mainPen) try { if (v) sessionStorage.setItem("ink-pen", "1"); else sessionStorage.removeItem("ink-pen"); } catch (e) { /* storage blocked */ }
            if (!v) { leveling = false; sel = new Set(); }
            bar.hidden = !v;
            fab.hidden = v;
            fab.setAttribute("aria-pressed", String(v));
            document.documentElement.classList.toggle("ink-on", v || !!document.querySelector(".ink-cv.is-on:not(.ink-cv--x)"));
            cv.classList.toggle("is-on", v);
            if (v) document.dispatchEvent(new CustomEvent("ink-on", { detail: uid })); // only one pen at a time (page or rough paper)
            // Turning it on only shows the tools: the page is measured again only if the window changed (measuring every block
            // of a long chapter on each tap is what made the pen slow, and on a tablet sometimes stuck)
            if (v) {
                const sl = window.getSelection && window.getSelection();
                if (sl && sl.rangeCount && !sl.isCollapsed) sl.removeAllRanges();
                fit();
                if (!loaded) reload();
                // A page with no writing yet isn't watched for changes, so it is measured once the tap has been answered
                else if (!strokes.length && !notes.length) (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(() => { if (on && box.isConnected && !strokes.length && !notes.length) { dirty = true; measure(); } });
            }
            schedule(); refresh();
            if (v) { const b = bar.querySelector(`[data-tool="${prefs.tool}"]`); if (b) b.focus({ preventScroll: true }); } else fab.focus({ preventScroll: true });
        }
        ui.addEventListener("click", (e) => {
            const b = e.target.closest("button");
            if (!b) return;
            if (b.dataset.tool) { prefs.tool = b.dataset.tool; if (prefs.tool !== "lasso") sel = new Set(); savePrefs(); refresh(); schedule(); }
            else if (b.dataset.c) { if (sel.size) { recolor(b.dataset.c); return; } if (["erase", "lasso", "note"].includes(prefs.tool)) prefs.tool = "pen"; prefs[penKey()].c = b.dataset.c; savePrefs(); refresh(); }
            else if (b.dataset.i === "seldel") deleteSel();
            else if (b.dataset.i === "selnone") { sel = new Set(); refresh(); schedule(); }
            else if (b.dataset.i === "selcard") inkCard(strokes.filter((s) => sel.has(s.id)));
            else if (b.dataset.i === "pagecard") inkCard(strokes.filter(visible));
            else if (b.dataset.i === "toggle") setOn(!on);
            else if (b.dataset.i === "snap") { prefs.snap = !prefs.snap; savePrefs(); refresh(); }
            else if (b.dataset.i === "pentest") penTest();
            else if (b.dataset.i === "level") { leveling = !leveling; refresh(); say(leveling ? "Drag a box round the writing to level it" : stat()); }
            else if (b.dataset.i === "undo") doUndo();
            else if (b.dataset.i === "redo") doRedo();
            else if (b.dataset.i === "clear") doClear();
            else if (b.dataset.i === "more") { moreSet(!ui.classList.contains("is-more")); if (bar.classList.contains("is-placed")) requestAnimationFrame(() => window.dispatchEvent(new Event("resize"))); }
        });
        custom.addEventListener("input", () => { if (sel.size) { recolor(custom.value); return; } if (["erase", "lasso", "note"].includes(prefs.tool)) prefs.tool = "pen"; prefs[penKey()].c = custom.value; savePrefs(); refresh(); });
        range.addEventListener("input", () => { if (["erase", "lasso", "note"].includes(prefs.tool)) prefs.tool = "pen"; prefs[penKey()].w = +range.value; savePrefs(); refresh(); });
        const onKey = (e) => {
            if (!on) return;
            if (!box.isConnected) return cleanup();
            const a = document.activeElement;
            if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== "range" && a.type !== "color") return;
            const mod = e.ctrlKey || e.metaKey;
            if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(".kb-help, .pal, .fc, .ai-card:not([hidden])")) { e.preventDefault(); if (sel.size) { sel = new Set(); refresh(); schedule(); } else setOn(false); }
            else if ((e.key === "Delete" || e.key === "Backspace") && sel.size) { e.preventDefault(); deleteSel(); }
            else if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
            else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); doRedo(); }
            else if (!mod && !e.altKey && /^[bhelt]$/i.test(e.key)) { prefs.tool = { b: "pen", h: "hl", e: "erase", l: "lasso", t: "note" }[e.key.toLowerCase()]; if (prefs.tool !== "lasso") sel = new Set(); savePrefs(); refresh(); schedule(); }
        };
        document.addEventListener("keydown", onKey);
        const onResize = () => { if (!box.isConnected) return cleanup(); fit(); dirty = true; schedule(); }; // the canvas follows the window even with the pen off, or marks beyond the old size are cut off
        const onScroll = () => { if (on || strokes.length || notes.length) schedule(); };
        window.addEventListener("resize", onResize);
        (scr || window).addEventListener("scroll", onScroll, { passive: true });
        const onOther = (e) => { if (on && e.detail !== uid) setOn(false); };
        document.addEventListener("ink-on", onOther);
        // The S Pen side button, pressed and let go while the pen hovers: each click turns Pen mode on, or off again.
        // Held while the tip touches it erases (see toolNow), and that is not a click. Samsung often keeps the button
        // for Air command, so the browser may never see it: the Pen button test in the toolbar tells you which.
        let bPrev = false, bAt = 0, bUsed = false, bLast = 0, bTest = 0;
        const barrelClick = () => {
            if (bTest) { clearTimeout(bTest); bTest = 0; say("Your pen button works here. Click it while the pen hovers to turn Pen mode on or off."); return; }
            setOn(!on);
            if (on) { if (["erase", "lasso", "note"].includes(prefs.tool)) { prefs.tool = "pen"; sel = new Set(); savePrefs(); refresh(); } say("Pen on. Click the pen button again to turn it off."); }
            else if (window.__toast) window.__toast("Pen off");
            if (navigator.vibrate) navigator.vibrate(10);
        };
        const onBarrel = (e) => {
            if (e.pointerType !== "pen" || !box.isConnected) return;
            if (e.target && e.target.closest && e.target.closest(".ce, .ce-fab")) return; // the code editor keeps the pen for writing code
            const mine = document.documentElement.classList.contains("rp-open") === !!scr; // the rough paper's pen while it is open, the page's otherwise
            const now = performance.now();
            if (now - bLast > 1500) bPrev = false; // the pen went out of range with the button down
            bLast = now;
            const barrel = !!(e.buttons & 2) || (e.type === "pointerdown" && e.button === 2), tip = !!(e.buttons & 1);
            if (barrel && !bPrev) { bAt = now; bUsed = tip; window.__penButtonSeen = Date.now(); }
            if (barrel && tip) bUsed = true;
            if (!barrel && bPrev && mine && !bUsed && now - bAt < 600) barrelClick();
            bPrev = barrel;
        };
        const penTest = () => {
            clearTimeout(bTest);
            say("Hover the S Pen just above the screen, without touching it, and click its side button.");
            bTest = setTimeout(() => {
                bTest = 0;
                say("The browser never saw the pen button. On Galaxy tablets Samsung can keep it for Air command, so Chrome gets nothing. If Air command opened, you can try turning it off in the tablet's S Pen settings and test again. Otherwise use the Pen button on screen.");
            }, 10000);
        };
        document.addEventListener("pointerdown", onBarrel, true);
        document.addEventListener("pointermove", onBarrel, true);
        document.addEventListener("pointerup", onBarrel, true);
        let ro = null;
        if (window.ResizeObserver) { ro = new ResizeObserver(layout); ro.observe(box); if (scr) ro.observe(scr); }
        box.addEventListener("load", layout, true); // images finishing change the layout
        box.addEventListener("toggle", layout, true); // so does opening a <details>
        // Anything else that moves the words without changing the page's size: a note drawn again, a part shown or hidden
        let moT = 0;
        const INK_OWN = ".ink-ui, .ink-notes, .ink-cv, .ce, .ai-card, .hl-tool, .hl-pop, .sc-chip";
        const mo = window.MutationObserver ? new MutationObserver((list) => {
            if (!strokes.length && !notes.length) return;
            if (list.every((m) => { const t = m.target.nodeType === 1 ? m.target : m.target.parentElement; return !t || (t.closest && t.closest(INK_OWN)); })) return;
            clearTimeout(moT); moT = setTimeout(layout, 80);
        }) : null;
        if (mo) mo.observe(box, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["open", "hidden", "class"] });
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (box.isConnected) layout(); }); // a web font arriving moves every word
        function cleanup() {
            floatOff.forEach((f) => f());
            stopFling();
            if (raf) cancelAnimationFrame(raf);
            document.removeEventListener("keydown", onKey);
            window.removeEventListener("resize", onResize);
            (scr || window).removeEventListener("scroll", onScroll);
            document.removeEventListener("ink-on", onOther);
            document.removeEventListener("pointerdown", onBarrel, true);
            document.removeEventListener("pointermove", onBarrel, true);
            document.removeEventListener("pointerup", onBarrel, true);
            clearTimeout(bTest);
            window.removeEventListener("storage", onStore);
            document.removeEventListener("hl-note-moved", onNoteMoved);
            if (ro) ro.disconnect();
            if (mo) mo.disconnect();
            clearTimeout(moT);
            cv.classList.remove("is-on");
            if (!document.querySelector(".ink-cv.is-on")) document.documentElement.classList.remove("ink-on");
            clearTimeout(noteSave);
            cv.remove(); ui.remove(); notesLayer.remove();
            if (window.__pagePen && window.__pagePen.box === box && !scr) window.__pagePen = null;
        }
        fit();
        reload();
        refresh();
        // Pen mode was on when you left the last page: still on here (once the page is shown, not while it opens ahead of time)
        if (mainPen && (() => { try { return sessionStorage.getItem("ink-pen") === "1"; } catch (e) { return false; } })()) {
            const back = () => { if (box.isConnected && !on && !document.documentElement.classList.contains("rp-open")) setOn(true); };
            if (document.prerendering) document.addEventListener("prerenderingchange", () => setTimeout(back, 60), { once: true }); else setTimeout(back, 60);
        }
        // drawTo: paints the writing onto another canvas, with the box's top left corner at (0, 0) in g's units (the
        // calendar's picture and PDF; the handwriting reader with ink: one colour on white). png: the picked or all writing.
        const drawTo = (g, o) => {
            o = o || {};
            if (dirty) measure();
            const t0 = headTop(""), list = strokes.filter((s) => !gone(s) && (!o.picked || !sel.size || sel.has(s.id)));
            list.forEach((s) => { const top = headTop(s.h); drawStroke(o.ink ? Object.assign({}, s, { c: o.ink, k: "p" }) : s, g, s.pts.map((q) => [q[0] * boxR.width, top + q[1] - t0])); });
            return list.length;
        };
        const notesNow = () => { if (dirty) measure(); const t0 = headTop(""); return notes.filter((n) => !hidden(n.h)).map((n) => ({ x: n.x * boxR.width, y: headTop(n.h) + n.y - t0, w: Math.max(110, n.w * boxR.width), t: n.t, c: n.c })); };
        const api = { cleanup, toggle: () => setOn(!on), setOn, isOn: () => on, count: () => strokes.length, layout, drawTo, notesNow, clear: doClear, picked: () => sel.size, png: (picked) => renderPng(strokes.filter((s) => !gone(s) && (!picked || !sel.size || sel.has(s.id)))) };
        // The page's own pen, so a scratch page can set it aside while it is open and give it back after
        if (!scr && !opt.scratch) window.__pagePen = { api, box, opt };
        return api;
    };
    // ── Rough paper: sheets of blank paper that belong to a page ──
    // A tab on the right edge pulls the paper in beside the chapter (full screen on a narrow
    // screen). Each page keeps its own sheets, drawn with the same pen tools, encrypted like
    // the rest and included in the backup. Sheet details are in "rough:<page>", each sheet's
    // drawing in "ink:/locked/rough/<sheet>/".
    const roughKey = (p) => "rough:" + hlPath(p);
    const roughClean = (o) => {
        const a = o && Array.isArray(o.sheets) ? o.sheets : [];
        return { act: o && typeof o.act === "string" ? o.act : "", sheets: a.filter((s) => s && typeof s.id === "string" && /^[a-z0-9]{4,16}$/.test(s.id)).slice(0, 80).map((s) => ({ id: s.id, title: String(s.title || "Sheet").slice(0, 60), t: +s.t || 0, hgt: Math.min(80, Math.max(2, +s.hgt || 8)), done: s.done ? 1 : 0, bg: BGS.includes(s.bg) ? s.bg : "dots" })) };
    };
    const roughRead = async (p) => roughClean(await encSafe(roughKey(p)));
    const roughUpdate = (p, fn) => encUpdate(roughKey(p), (cur) => roughClean(fn(roughClean(cur))), (v) => !v.sheets.length);
    const roughInk = (id) => "/locked/rough/" + id + "/";
    const PAPER_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>';
    // opt.path: the page the sheets belong to, when it is not the address (the question bank keeps them per answer).
    // setPath(p) moves the paper to another page's sheets without a reload.
    window.__rough = function (box, opt) {
        if (!box || document.querySelector(".rp-tab")) return null;
        let path = hlPath(opt && opt.path);
        const book = bookHere(), root = document.documentElement;
        const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let meta = { act: "", sheets: [] }, api = null, isOpen = false, active = "", trash = null, undoTimer = 0, renaming = "";
        const tab = document.createElement("button");
        tab.type = "button"; tab.className = "rp-tab"; tab.setAttribute("aria-expanded", "false"); tab.setAttribute("aria-label", "Rough paper for this page"); tab.title = "Rough paper for this page (pull or tap)";
        tab.innerHTML = `${PAPER_ICON}<span class="rp-tab__t">Paper</span><span class="rp-tab__n" hidden></span>`;
        const panel = document.createElement("aside");
        panel.className = "rp"; panel.setAttribute("aria-label", "Rough paper"); panel.inert = true;
        panel.innerHTML = `<div class="rp__head"><span class="rp__grab" aria-hidden="true"></span><div class="rp__tabs" role="tablist" aria-label="Sheets"></div><div class="rp__acts"><button type="button" class="rp__b" data-r="menu" aria-label="Sheet options" aria-haspopup="true" aria-expanded="false">&#8943;</button><button type="button" class="rp__b" data-r="max" aria-label="Make the paper fill the screen" aria-pressed="false">&#10530;</button><button type="button" class="rp__b" data-r="close" aria-label="Put the paper away">&rarr;</button></div></div>
<div class="rp__scroll"><div class="rp__page" data-bg="dots"></div></div>`;
        // The menu and the undo bar sit on the page itself (not inside the panel) so the paper's drawing layer can never cover them
        const menu = document.createElement("div");
        menu.className = "rp__menu"; menu.setAttribute("role", "menu"); menu.hidden = true;
        menu.innerHTML = `<button type="button" role="menuitem" data-r="rename">Rename sheet</button><button type="button" role="menuitem" data-r="left">Move left</button><button type="button" role="menuitem" data-r="right">Move right</button><button type="button" role="menuitem" data-r="done">Mark as done</button><button type="button" role="menuitem" data-r="bg">Paper: Dots</button><button type="button" role="menuitem" data-r="more">Add more space</button><button type="button" role="menuitem" data-r="del" class="is-danger">Delete sheet</button>`;
        const undoEl = document.createElement("div");
        undoEl.className = "rp__undo"; undoEl.setAttribute("role", "status"); undoEl.hidden = true;
        document.body.append(panel, tab, menu, undoEl);
        const $ = (s) => panel.querySelector(s);
        const tabsEl = $(".rp__tabs"), scroll = $(".rp__scroll"), page = $(".rp__page");
        const cur = () => meta.sheets.find((s) => s.id === active) || null;
        const badge = () => { const n = tab.querySelector(".rp-tab__n"); n.hidden = !meta.sheets.length; n.textContent = String(meta.sheets.length); };
        const save = (fn) => roughUpdate(path, fn).then((m) => { if (m) meta = m; badge(); return m; });
        const renderTabs = () => {
            tabsEl.innerHTML = meta.sheets.map((s) => s.id === renaming
                ? `<input class="rp__rename" type="text" maxlength="60" value="${esc(s.title)}" aria-label="Sheet name" data-id="${s.id}">`
                : `<button type="button" role="tab" class="rp__tab${s.id === active ? " is-on" : ""}${s.done ? " is-done" : ""}" aria-selected="${s.id === active}" data-id="${s.id}" title="${esc(s.title)}">${s.done ? '<span aria-hidden="true">&#10003; </span>' : ""}${esc(s.title)}</button>`).join("") + '<button type="button" class="rp__add" data-r="add" aria-label="New sheet" title="New sheet">+</button>';
            const on = tabsEl.querySelector(".is-on, .rp__rename");
            if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "nearest" });
            const s = cur();
            if (s) { menu.querySelector('[data-r="done"]').textContent = s.done ? "Mark as not done" : "Mark as done"; menu.querySelector('[data-r="bg"]').textContent = "Paper: " + BG_NAME[s.bg]; }
            const r = tabsEl.querySelector(".rp__rename");
            if (r) { r.focus(); r.select(); }
        };
        async function mount(id) {
            if (api) { api.cleanup(); api = null; }
            const s = meta.sheets.find((x) => x.id === id) || meta.sheets[0];
            if (!s || !isOpen || !panel.isConnected) return; // closed, locked or removed while we waited
            active = s.id;
            page.innerHTML = "";
            page.style.minHeight = s.hgt * 1000 + "px";
            page.dataset.bg = s.bg;
            scroll.scrollTop = 0;
            renderTabs();
            api = window.__ink(page, { path: roughInk(s.id), scroller: scroll, uiHost: document.body, cardBook: book, cardWhere: pageTitle(), cardHref: path });
            if (api) api.toggle();
            save((m) => { m.act = s.id; return m; });
        }
        async function addSheet() {
            const id = "r" + inkId();
            const n = meta.sheets.length + 1;
            if (meta.sheets.length >= 80) { if (window.__toast) window.__toast("That is the most sheets one page can hold. Delete one first."); return; }
            await save((m) => { m.sheets.push({ id, title: "Sheet " + n, t: Date.now(), hgt: 8, done: 0, bg: "dots" }); return m; });
            await mount(id);
        }
        async function open() {
            if (isOpen || !palKey || !panel.isConnected) return;
            isOpen = true;
            root.classList.add("rp-open");
            panel.inert = false;
            tab.setAttribute("aria-expanded", "true");
            tab.setAttribute("aria-label", "Put the rough paper away");
            meta = await roughRead(path); badge();
            if (!isOpen) return;
            if (!meta.sheets.length) await addSheet(); else await mount(meta.act);
        }
        function close() {
            if (!isOpen) return;
            isOpen = false;
            menu.hidden = true;
            if (api) { api.cleanup(); api = null; }
            root.classList.remove("rp-open", "rp-max");
            panel.inert = true;
            tab.setAttribute("aria-expanded", "false");
            tab.setAttribute("aria-label", "Rough paper for this page");
            $('[data-r="max"]').setAttribute("aria-pressed", "false");
            tab.focus({ preventScroll: true });
        }
        const toggle = () => (isOpen ? close() : open());
        panel.addEventListener("transitionend", (e) => { if (e.target === panel && api) api.layout(); });
        // Pull the tab to open, or just tap it
        let pull = null;
        tab.addEventListener("pointerdown", (e) => { pull = { id: e.pointerId, x: e.clientX, moved: false }; try { tab.setPointerCapture(e.pointerId); } catch (x) { /* gone */ } });
        tab.addEventListener("pointermove", (e) => { if (pull && pull.id === e.pointerId && Math.abs(e.clientX - pull.x) > 36) { pull.moved = true; if ((e.clientX - pull.x < 0) !== isOpen) { pull = null; toggle(); } } });
        tab.addEventListener("pointerup", () => { if (pull && !pull.moved) toggle(); pull = null; });
        tab.addEventListener("pointercancel", () => { pull = null; });
        tab.addEventListener("click", (e) => { if (e.detail === 0) toggle(); }); // keyboard and assistive tech (a real tap is handled above)
        // Finger gestures on a tablet: swipe left from the right edge to bring the paper in, swipe right on it to put it away
        // The right-hand band is watched with touch events (pointer events are cancelled once the browser starts to scroll)
        let tg = null;
        const BAND = 72;
        const sideways = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true; return false; };
        document.addEventListener("touchstart", (e) => {
            const t = e.touches[0], s = window.getSelection();
            // not while text is selected (its handles are dragged), nor on code, tables or maps that scroll sideways, nor on popups
            tg = !isOpen && e.touches.length === 1 && t.clientX >= document.documentElement.clientWidth - BAND && (!s || s.isCollapsed) && !e.target.closest(".rp, .rp-tab, .rp__menu, .rp__undo, .ink-ui, .ink-note, .hl-pop, .hl-tool, .ai-card, pre, table, .mindmap, input, textarea") && !sideways(e.target) ? { x: t.clientX, y: t.clientY } : null;
        }, { passive: true, capture: true });
        document.addEventListener("touchmove", (e) => {
            if (!tg) return;
            if (isOpen || e.touches.length !== 1) { tg = null; return; }
            const dx = e.touches[0].clientX - tg.x, dy = e.touches[0].clientY - tg.y;
            if (dx < -45 && Math.abs(dy) < Math.abs(dx) * 0.8) { tg = null; open(); }
            else if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) tg = null; // it is a scroll, not a swipe
        }, { passive: true, capture: true });
        const endTg = () => { tg = null; };
        document.addEventListener("touchend", endTg, true);
        document.addEventListener("touchcancel", endTg, true);
        let cg = null;
        document.addEventListener("pointerdown", (e) => {
            const tabsScroll = e.target.closest(".rp__tabs"); // the sheet tabs scroll sideways, that must not close the paper
            if (!isOpen || e.pointerType !== "touch" || cg || e.target.closest(".ink-ui, .ink-note, .rp__menu, .rp__undo, input, textarea") || (tabsScroll && tabsScroll.scrollWidth > tabsScroll.clientWidth)) { cg = null; return; } // a second finger (pinch) cancels
            const l = panel.getBoundingClientRect().left;
            cg = e.clientX >= l - 40 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
        }, true);
        document.addEventListener("pointermove", (e) => {
            if (!cg || cg.id !== e.pointerId) return;
            const dx = e.clientX - cg.x, dy = e.clientY - cg.y;
            if (dx > 90 && Math.abs(dy) < dx * 0.5) { cg = null; close(); }
        }, true);
        const endClose = () => { cg = null; };
        document.addEventListener("pointerup", endClose, true);
        document.addEventListener("pointercancel", endClose, true);
        // Swipe the top bar to the right to put the paper away
        let sw = null;
        const head = $(".rp__head");
        head.addEventListener("pointerdown", (e) => { if (e.target.closest("button, input") || (e.target.closest(".rp__tabs") && tabsEl.scrollWidth > tabsEl.clientWidth)) return; sw = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { head.setPointerCapture(e.pointerId); } catch (x) { /* gone */ } });
        head.addEventListener("pointermove", (e) => { if (!sw || sw.id !== e.pointerId) return; const dx = e.clientX - sw.x; if (dx > 0) panel.style.transform = `translateX(${dx}px)`; });
        const endSwipe = (e) => { if (!sw || sw.id !== e.pointerId) return; const dx = e.clientX - sw.x; sw = null; panel.style.transform = ""; if (dx > 70) close(); };
        head.addEventListener("pointerup", endSwipe);
        head.addEventListener("pointercancel", endSwipe);
        // Buttons
        const closeMenu = () => { menu.hidden = true; $('[data-r="menu"]').setAttribute("aria-expanded", "false"); };
        const showUndo = (text, fn) => {
            clearTimeout(undoTimer);
            undoEl.innerHTML = `<span>${esc(text)}</span><button type="button" data-r="undo">Undo</button>`;
            undoEl.hidden = false;
            undoEl._fn = fn;
            undoTimer = setTimeout(() => { undoEl.hidden = true; trash = null; }, 9000);
        };
        const onClick = async (e) => {
            const t = e.target.closest("[data-id], [data-r]");
            if (!t) { closeMenu(); return; }
            if (t.matches(".rp__tab")) { if (t.dataset.id === active) { renaming = active; renderTabs(); } else mount(t.dataset.id); return; }
            const r = t.dataset.r;
            if (r !== "menu") closeMenu();
            if (r === "close") close();
            else if (r === "max") { const v = !root.classList.contains("rp-max"); root.classList.toggle("rp-max", v); t.setAttribute("aria-pressed", String(v)); }
            else if (r === "menu") { menu.hidden = !menu.hidden; t.setAttribute("aria-expanded", String(!menu.hidden)); }
            else if (r === "add") addSheet();
            else if (r === "rename") { renaming = active; renderTabs(); }
            else if (r === "left" || r === "right") { await save((m) => { const i = m.sheets.findIndex((s) => s.id === active), j = i + (r === "left" ? -1 : 1); if (i >= 0 && j >= 0 && j < m.sheets.length) [m.sheets[i], m.sheets[j]] = [m.sheets[j], m.sheets[i]]; return m; }); renderTabs(); }
            else if (r === "done") { await save((m) => { const s = m.sheets.find((x) => x.id === active); if (s) s.done = s.done ? 0 : 1; return m; }); renderTabs(); }
            else if (r === "bg") { await save((m) => { const s = m.sheets.find((x) => x.id === active); if (s) s.bg = BGS[(BGS.indexOf(s.bg) + 1) % BGS.length]; return m; }); page.dataset.bg = cur().bg; renderTabs(); }
            else if (r === "more") { await save((m) => { const s = m.sheets.find((x) => x.id === active); if (s) s.hgt = Math.min(80, s.hgt + 4); return m; }); page.style.minHeight = cur().hgt * 1000 + "px"; if (api) api.layout(); }
            else if (r === "del") {
                const s = cur(), idx = meta.sheets.findIndex((x) => x.id === active);
                if (!s) return;
                trash = { s, idx, raw: LS.getItem(inkKey(roughInk(s.id))) };
                if (api) { api.cleanup(); api = null; }
                safe(() => LS.removeItem(inkKey(roughInk(s.id))));
                await save((m) => { m.sheets = m.sheets.filter((x) => x.id !== s.id); return m; });
                if (!meta.sheets.length) await addSheet(); else await mount(meta.sheets[Math.min(idx, meta.sheets.length - 1)].id);
                const t0 = trash;
                showUndo('Deleted "' + s.title + '".', async () => {
                    if (t0.raw) safe(() => LS.setItem(inkKey(roughInk(t0.s.id)), t0.raw));
                    await save((m) => { m.sheets.splice(Math.min(t0.idx, m.sheets.length), 0, t0.s); return m; });
                    await mount(t0.s.id);
                });
            } else if (r === "undo") { const fn = undoEl._fn; undoEl.hidden = true; clearTimeout(undoTimer); if (fn) fn(); }
        };
        panel.addEventListener("click", onClick);
        menu.addEventListener("click", onClick);
        undoEl.addEventListener("click", onClick);
        panel.addEventListener("keydown", (e) => {
            if (!e.target.matches(".rp__rename")) return;
            if (e.key === "Enter") { e.preventDefault(); e.target.blur(); }
            else if (e.key === "Escape") { e.stopPropagation(); renaming = ""; renderTabs(); }
        });
        panel.addEventListener("focusout", (e) => {
            if (!e.target.matches(".rp__rename") || !renaming) return;
            const id = renaming, v = e.target.value.trim() || "Sheet";
            renaming = "";
            save((m) => { const s = m.sheets.find((x) => x.id === id); if (s) s.title = v.slice(0, 60); return m; }).then(renderTabs);
        });
        // Esc puts the paper away when the pen is already off (this runs before the pen's own handler)
        document.addEventListener("keydown", (e) => {
            if (!isOpen || !box.isConnected) return;
            if (e.key === "Escape" && !(api && api.isOn()) && !document.querySelector(".kb-help, .pal, .fc, .ced")) { e.preventDefault(); if (!menu.hidden) closeMenu(); else close(); }
        });
        roughRead(path).then((m) => { meta = m; badge(); });
        const fromHash = async () => {
            if (!/^#rough(=|$)/.test(location.hash) || !panel.isConnected) return;
            const want = location.hash.slice(7);
            meta = await roughRead(path);
            if (want && meta.sheets.some((s) => s.id === want)) { meta.act = want; roughUpdate(path, (m) => { m.act = want; return m; }); if (isOpen) await mount(want); }
            open();
        };
        window.addEventListener("hashchange", fromHash);
        if (/^#rough(=|$)/.test(location.hash)) setTimeout(fromHash, 400);
        const setPath = (p) => {
            const np = hlPath(p);
            if (np === path) return;
            close();
            path = np;
            meta = { act: "", sheets: [] };
            badge();
            roughRead(np).then((m) => { if (path === np) { meta = m; badge(); } });
        };
        return { open, close, setPath, tab, panel };
    };

    const PEN_ICON = () => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
    const HL_ICON = () => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>';
    const LASSO_ICON = () => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20c-2-.5-3-2-3-3.5C4 13 8 11 12 11s8 1.8 8 4.5S16.5 20 12 20c-1.5 0-3-.2-4-.6"/><path d="M12 11C8.5 11 6 9 6 6.5S8.5 3 12 3s6 1 6 3.5S15.5 11 12 11Z" stroke-dasharray="3 2"/></svg>';
    const NOTE_ICON = () => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14a1 1 0 0 1 1 1v10l-6 6H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M14 20v-5a1 1 0 0 1 1-1h5"/></svg>';
    const ERASE_ICON = () => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l9.6-9.6a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>';

    // Sets up selecting, marking, notes and the lists in opt.slots
    window.__highlights = function (box, opt) {
        opt = opt || {};
        // opt.path: notes kept under another page than the address bar's, e.g. one question bank answer (/locked/questions/a/<id>/)
        const path = opt.path && /^\/locked\/[a-z0-9/-]+$/.test(String(opt.path).replace(/\/?$/, "/")) ? hlPath(opt.path) : hlPath();
        let list = [], miss = [], writing = Promise.resolve();
        (window.__saving = window.__saving || []).push(() => writing); // the update banner waits for it
        const persist = () => { const snap = list.slice(); writing = writing.then(() => hlWrite(path, snap)).catch(() => {}); };
        let ed = null; // the AI note being edited (parts taken out), see "Edit" below
        const repaint = () => { miss = paint(box, list); reEdit(); };
        const slots = opt.slots || [];
        const drawLists = () => {
            slots.forEach((s) => {
                if (!s.el) return;
                s.el.innerHTML = list.length ? window.__highlightList(list, (h) => "#hl-" + h.id, miss) : '<p class="hl-empty">Select text on the page to highlight it or add a note.</p>';
            });
            drawPins();
            if (opt.onCount) opt.onCount(list.length);
        };
        // Pinned notes stay at the top of the screen while you read; Full shows them whole, Hide folds them away
        const pins = document.createElement("div");
        pins.className = "hl-pins";
        pins.hidden = true;
        pins.setAttribute("role", "region");
        pins.setAttribute("aria-label", "Pinned notes");
        document.body.appendChild(pins);
        const pinGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === "1"; } catch (e) { return d; } };
        const pinSet = (k, v) => { try { localStorage.setItem(k, v ? "1" : "0"); } catch (e) { /* storage blocked */ } };
        let pinsFull = pinGet("pins-full", false), pinsOpen = pinGet("pins-open", true);
        function drawPins() {
            const items = list.filter((h) => h.pin);
            pins.hidden = !items.length;
            if (!items.length) return;
            pins.classList.toggle("is-full", pinsFull);
            pins.classList.toggle("is-closed", !pinsOpen);
            pins.innerHTML = `<div class="hl-pins__bar"><span class="hl-pins__t">Pinned (${items.length})</span><button type="button" data-pin="full" aria-pressed="${pinsFull}">${pinsFull ? "Short" : "Full"}</button><button type="button" data-pin="toggle" aria-expanded="${pinsOpen}">${pinsOpen ? "Hide" : "Show"}</button></div><ul class="hl-pins__list">${items.map((h) => `<li class="hl-pins__it${h.c ? " hl-pins__it--c" + h.c : ""}"><button type="button" class="hl-pins__txt" data-go="${h.id}" title="Go to it on the page">${esc((h.note ? (h.ai ? mdPlain(h.note) : h.note) : h.q).replace(/```[^\n]*\n?/g, "").trim())}</button><button type="button" class="hl-pins__x" data-unpin="${h.id}" aria-label="Unpin this note">Unpin</button></li>`).join("")}</ul>`;
        }
        pins.addEventListener("click", (e) => {
            const b = e.target.closest("button");
            if (!b) return;
            if (b.dataset.pin === "full") { pinsFull = !pinsFull; pinSet("pins-full", pinsFull); drawPins(); }
            else if (b.dataset.pin === "toggle") { pinsOpen = !pinsOpen; pinSet("pins-open", pinsOpen); drawPins(); }
            else if (b.dataset.unpin) { const h = list.find((x) => x.id === b.dataset.unpin); if (h) { h.pin = 0; persist(); drawPins(); if (window.__toast) window.__toast("Unpinned."); } }
            else if (b.dataset.go) go(b.dataset.go);
        });
        const go = (id) => {
            const m = document.getElementById("hl-" + id);
            if (!m) return;
            m.scrollIntoView({ block: "center", behavior: "smooth" });
            box.querySelectorAll('mark.hl[data-hl="' + id + '"]').forEach((x) => { x.classList.remove("is-flash"); void x.offsetWidth; x.classList.add("is-flash"); });
        };
        slots.forEach((s) => s.el && s.el.addEventListener("click", (e) => {
            const a = e.target.closest("[data-hl-go]");
            if (!a) return;
            e.preventDefault();
            if (s.onGo) s.onGo();
            history.replaceState(null, "", "#hl-" + a.dataset.hlGo);
            go(a.dataset.hlGo);
            // ...and its note, once it's on screen (also the way to edit a highlight inside a link)
            const id = a.dataset.hlGo, h = list.find((x) => x.id === id);
            if (h && h.ai) { const el = box.querySelector('.hl-ai[data-for="' + id + '"]'); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); else setTimeout(() => openNote(id, box.querySelector('.hl-cm[data-for="' + id + '"]')), reducedMotion() ? 50 : 450); return; }
            if (document.getElementById("hl-" + id)) setTimeout(() => openPop(id), reducedMotion() ? 50 : 450);
        }));

        // The little toolbar over a selection
        const tool = document.createElement("div");
        tool.className = "hl-tool";
        tool.hidden = true;
        tool.innerHTML = '<button type="button" data-act="hl">Highlight</button><button type="button" data-act="note">Add note</button><button type="button" data-act="ai">Ask AI</button><button type="button" data-act="todo" title="Add the selected words to the to-do list in the calendar">To-do</button>';
        document.body.appendChild(tool);
        const aiBtn = tool.querySelector("[data-act=ai]");
        const pop = document.createElement("div");
        pop.className = "hl-pop";
        pop.hidden = true;
        pop.setAttribute("role", "dialog");
        pop.setAttribute("aria-label", "Highlight");
        document.body.appendChild(pop);
        let pending = null, popId = "", timer = 0;
        const hideTool = () => { tool.hidden = true; pending = null; };
        const place = (el, rect, below) => {
            const w = el.offsetWidth, hgt = el.offsetHeight;
            el.style.left = Math.round(Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, rect.left + rect.width / 2 - w / 2)) + window.scrollX) + "px";
            const top = below || rect.top - hgt - 10 < 8 ? rect.bottom + 10 : rect.top - hgt - 10;
            el.style.top = Math.round(top + window.scrollY) + "px";
        };
        // On a touch screen the phone's own menu (Copy, Select all...) floats by the selection and can cover a toolbar there,
        // so the toolbar sits at the bottom of the screen instead; with a mouse or pen it sits by the selection
        const rectOf = (r) => { const x = r.getBoundingClientRect(); return { left: x.left, right: x.right, top: x.top, bottom: x.bottom, width: x.width }; };
        const placeTool = (r) => {
            const dock = coarse();
            tool.classList.toggle("is-dock", dock);
            if (dock) { tool.style.left = ""; tool.style.top = ""; } else place(tool, r.getBoundingClientRect(), false);
        };
        const check = () => {
            if (!box.isConnected) return cleanup();
            const sel = window.getSelection();
            tool.classList.remove("is-over");
            if (!sel || sel.isCollapsed || !sel.rangeCount) return hideTool();
            const r = sel.getRangeAt(0);
            // Anything on the page can be asked about, even what cannot be highlighted: code, tables, maps, questions, flashcards
            const elOf = (n) => (n && n.nodeType === 1 ? n : n && n.parentElement);
            const askOnly = () => {
                const root = elOf(r.commonAncestorContainer), txt = sel.toString().trim();
                aiBtn.textContent = "Ask AI";
                // Words picked in an answer of the open chat: a follow-up about them, in the same chat
                if (root && txt && asking && !ai.hidden && root.closest(".ai-card .ai-ans, .ai-card .ai-q")) {
                    pending = { ask: true, quote: txt, inCard: true, rect: rectOf(r) };
                    aiBtn.textContent = "Ask about this";
                    tool.classList.add("is-code", "is-over"); tool.hidden = false; placeTool(r); // is-over: above the chat it sits in
                    return;
                }
                // Words picked in a diagram part's card (its comments): that part's chat, about those words
                const pc = root && root.closest(".qd-ps");
                if (pc && pc.__qd && txt && !root.closest("textarea, input") && dgs.get(pc.__qd.fig)) {
                    const art = root.closest("[data-pt]");
                    pending = { ask: true, quote: txt, rect: rectOf(r), dgq: { d: dgs.get(pc.__qd.fig), pt: art ? art.getAttribute("data-pt") : pc.__qd.pt } };
                    aiBtn.textContent = "Ask about this";
                    tool.classList.add("is-code"); tool.hidden = false; placeTool(r);
                    return;
                }
                if (!root || !txt || txt.length > 3000 || root.closest("input, textarea, select, [contenteditable], .ai-card, .hl-pop, .hl-tool, .ink-ui, .ink-note, .rp__menu, .rp__undo, .pal, .hl-ed, .qd-ps")) return hideTool();
                const code = elOf(r.startContainer) && elOf(r.startContainer).closest("pre, code") || elOf(r.endContainer) && elOf(r.endContainer).closest("pre, code");
                const nb = root.closest(".hl-ai[data-for]");
                const fig = root.closest("[data-qd]");
                pending = { ask: true, text: txt, el: box.contains(root) ? code || root : null, rect: rectOf(r), af: nb && box.contains(nb) ? nb.dataset.for : root.closest(".hl-cpop") ? cpopId : "", dg: fig && dgs.get(fig) || null };
                tool.classList.add("is-code");
                tool.hidden = false;
                placeTool(r);
            };
            if (!box.contains(r.commonAncestorContainer)) return askOnly();
            const tn = textNodes(box);
            const s = offsetOf(tn, r.startContainer, r.startOffset), e = offsetOf(tn, r.endContainer, r.endOffset);
            if (s < 0 || e <= s) return askOnly();
            tool.classList.remove("is-code");
            aiBtn.textContent = "Ask AI";
            const q = tn.text.slice(s, e);
            if (!q.trim() || q.length > 3000) return hideTool();
            pending = { s: s + (q.length - q.trimStart().length), e: e - (q.length - q.trimEnd().length), tn, rect: rectOf(r), shown: sel.toString(), at: r.startContainer };
            tool.hidden = false;
            placeTool(r);
        };
        const onSel = () => { clearTimeout(timer); timer = setTimeout(check, 200); };
        document.addEventListener("selectionchange", onSel);
        tool.addEventListener("mousedown", (e) => e.preventDefault()); // keep the selection
        tool.addEventListener("click", (e) => {
            const b = e.target.closest("button");
            if (!b || !pending) return;
            // To-do: the selected words go on today's to-do list in the calendar, with a link back to this page
            if (b.dataset.act === "todo") {
                const txt = String(pending.ask ? pending.text || pending.quote || "" : pending.shown || pending.tn.text.slice(pending.s, pending.e)).trim();
                hideTool();
                try { window.getSelection().removeAllRanges(); } catch (x) { /* gone */ }
                const here = location.pathname + (/^#[a-z]=/.test(location.hash) ? location.hash : "");
                if (!txt || !window.__calTodo) return;
                window.__calTodo(txt, here).then((ok) => { if (window.__toast) window.__toast(ok ? "Added to today's to-do list in the calendar." : "Could not add it. Is the library still unlocked?"); });
                return;
            }
            // the selection may already be gone after a tap on a touch screen, so what it was is taken from when the toolbar showed
            if (pending.ask) {
                if (b.dataset.act !== "ai") return;
                const pd = pending;
                hideTool();
                if (pd.inCard) { if (asking && !ai.hidden) { setQuote(pd.quote); try { window.getSelection().removeAllRanges(); } catch (x) { /* gone */ } } return; }
                if (pd.dgq) { const { d, pt } = pd.dgq, whole = !pt || pt === "Whole diagram"; try { window.getSelection().removeAllRanges(); } catch (x) { /* gone */ } askAi(null, pd.rect, whole ? d.q : d.q + PART_SEP + pt, d.fig, { dg: d, quote: pd.quote }); return; }
                askAi(null, pd.rect, pd.text, pd.el, { af: pd.af, dg: pd.dg });
                return;
            }
            const { s, e: end, tn } = pending;
            if (b.dataset.act === "ai") { askAi({ s, e: end, tn }, pending.rect, pending.shown, null, { at: pending.at }); hideTool(); return; }
            if (list.length >= 500) { hideTool(); return; }
            const h = { id: (Math.random().toString(36).slice(2) + "000000").slice(0, 8), q: tn.text.slice(s, end), pre: tn.text.slice(Math.max(0, s - 40), s), suf: tn.text.slice(end, end + 40), note: "", at: s, ts: Date.now() };
            list.push(h);
            list.sort((a, c) => a.at - c.at);
            persist();
            window.getSelection().removeAllRanges();
            hideTool();
            repaint();
            drawLists();
            if (b.dataset.act === "note") openPop(h.id);
        });

        // Ask Gemini about the selection. Tap the sentences you like and they are pasted under the paragraph in a colour you pick
        const AI_KEY = "ai-key", AI_COLOR = "ai-color", AI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";
        // Groq is tried first (fast, generous free limits); Gemini answers when Groq is busy, over its limit or down
        const AI_GROQ = "https://api.groq.com/openai/v1/chat/completions", AI_GROQ_MODELS = "https://api.groq.com/openai/v1/models";
        // Groq retires and adds models often, so the list is asked for (and kept for 12 hours); these are the ones preferred, best first
        const GROQ_PREF = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b", "llama-3.3-70b-versatile", "llama-3.1-8b-instant"];
        const GROQ_EXTRA = (m, deep) => (/gpt-oss/.test(m) ? { reasoning_effort: deep ? "medium" : "low" } : /qwen3/.test(m) ? { reasoning_effort: "none" } : {});
        const AI_P = { groq: { name: "Groq", store: "ai-key-groq" }, gemini: { name: "Gemini", store: AI_KEY } };
        const AI_NAMES = ["Yellow", "Green", "Blue", "Pink", "Purple"];
        const AI_NOTE_MAX = 12000;
        // Said when a provider refuses because of how the key's project is set up, not because the key is wrong. The key is kept.
        const AI_OFF = { gemini: "Your Gemini key is saved, but its Google project has the Gemini API turned off or the key is limited to other uses. Turn on the Generative Language API for that project, or make a key in Google AI Studio.", groq: "Your Groq key is saved, but Groq says it can't be used for this. Check the key's settings at Groq." };
        const lsGet = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
        // Keys are stored encrypted with the library unlock key (AES-GCM), so what sits in browser storage is unreadable, and a key
        // only works while the library is unlocked. A copy lives in memory for the open page. An older plain-text key is encrypted on first use.
        const aiMem = { groq: "", gemini: "" };
        const aiKeyOf = (p) => aiMem[p] || "";
        async function aiSeal(v) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, palKey, new TextEncoder().encode(v)); return JSON.stringify({ v: 1, iv: toB64(iv), ct: toB64(ct) }); }
        let aiStale = []; // keys sealed under another password (after a password change): they can only be pasted again
        async function aiLoad() {
            aiStale = [];
            for (const p of ["groq", "gemini"]) {
                const raw = lsGet(AI_P[p].store); aiMem[p] = "";
                if (!raw || !palKey) continue;
                try {
                    if (raw.charAt(0) === "{") { const o = JSON.parse(raw); aiMem[p] = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(o.iv) }, palKey, b64(o.ct))); }
                    else { aiMem[p] = raw; localStorage.setItem(AI_P[p].store, await aiSeal(raw)); } // old plain-text key: lock it up now
                } catch (e) { aiMem[p] = ""; aiStale.push(p); } // sealed under another password: unusable, paste it again
            }
        }
        const aiDrop = (p) => { aiMem[p] = ""; try { localStorage.removeItem(AI_P[p].store); } catch (e) { /* storage blocked */ } };
        const aiAnyKey = () => !!(aiMem.groq || aiMem.gemini);
        // A provider that said "limit reached" is skipped for a while, so the next question does not wait for it again
        const coolRead = () => { try { const c = JSON.parse(localStorage.getItem("ai-cool") || "{}"); return c && typeof c === "object" ? c : {}; } catch (e) { return {}; } };
        const cooled = (id) => +coolRead()[id] > Date.now();
        const coolSet = (id, ms) => { try { const c = coolRead(), n = Date.now(); Object.keys(c).forEach((k) => { if (!(+c[k] > n)) delete c[k]; }); c[id] = n + ms; localStorage.setItem("ai-cool", JSON.stringify(c)); } catch (e) { /* storage blocked */ } };
        let aiColor = Math.min(5, Math.max(1, +lsGet(AI_COLOR) || 1));
        const ai = document.createElement("div");
        ai.className = "ai-card";
        ai.hidden = true;
        ai.setAttribute("role", "dialog");
        ai.setAttribute("aria-label", "Ask AI");
        document.body.appendChild(ai);
        let asking = null, aiAns = [], aiPick = new Set();
        // Diagrams on this page that Ask AI knows (the question bank registers them): figure -> { desc, title, add }
        const dgs = new Map();
        const dgOfCv = (cv) => { for (const d of dgs.values()) if (d.cv === cv) return d; return null; };
        // Ask AI is a conversation about the text you picked: your questions, then the answers under them, then
        // follow-ups that send the conversation so far along. Nothing is sent until you tap a chip or Send. Every
        // message is kept for good on this page (aichat:<page>, encrypted like highlights, synced and in backups),
        // so asking about the same text again opens the same conversation. Only Delete this chat removes one.
        let aiDoc = null, aiDocBad = false;
        const aiRuns = {}; // conversation id -> { ctl, qid, text, by, wait, redo } while an answer streams in
        const aiChatK = aiChatKey(path);
        const aiDocLoad = async () => {
            try { aiDoc = aicClean(await encRead(aiChatK)); aiDocBad = false; }
            catch (e) { aiDoc = aicClean(null); aiDocBad = true; } // saved under another password: shown as such, never overwritten
            return aiDoc;
        };
        const aiSaveMsgs = (fn) => {
            if (aiDocBad) { if (window.__toast) window.__toast("The chats on this page were saved under a different password, so new messages can't be kept."); return Promise.resolve(null); }
            return encUpdate(aiChatK, (d) => { const x = aicClean(d); fn(x); return aicTrim(x); }, aicEmpty).then((r) => { if (r) { aiDoc = aicClean(r); chatTold(); } return r; });
        };
        const convOf = (cv) => (aiDoc ? aiDoc.m.filter((m) => !m.del && m.cv === cv) : []);
        // A diagram's cards show each part's chat (qbank.js): they hear when this page's chats change, here, in another tab or by sync
        const chatTold = () => { try { window.dispatchEvent(new CustomEvent("qd-chat", { detail: { path } })); } catch (e) { /* old browser */ } };
        const offChatWatch = LS.watch((k) => { if (k === aiChatK) chatTold(); });
        // Read fresh for a card, never replacing the chat that is open (an answer may be on its way into it)
        const chatNow = async () => { try { return aicClean(await encRead(aiChatK)); } catch (e) { return null; } };
        const when = (ts) => { const d = new Date(ts), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString([], { month: "short", day: "numeric" }); };
        const AI_TASKS = { explain: ["Explain", "Explain this clearly for a learner. Give the idea first, then a short concrete example, and numbered steps if it is a process."], simple: ["Simpler", "Explain it simply, as if I am new to this, using one everyday analogy and a tiny example."], example: ["Example", "Show a worked example and walk through it step by step, with a few lines of code if it is code."], quiz: ["Quiz me", "Ask me one challenging question about it that makes me apply it: an edge case, a trade-off, its complexity or what breaks if something changes, not a plain definition. Then on a new line starting with Answer: give the answer in two or three sentences."] };
        // For a practice problem: hints that get bigger one step at a time, so the answer is only shown when asked for
        const HINT_TASKS = {
            nudge: ["Nudge", "Give one short hint toward the pattern or data structure that fits this problem, as a question or a pointer. Do not name the full algorithm, do not describe the steps and do not write code."],
            more: ["Bigger hint", "Give a bigger hint: the key observation and which data structure or technique to use, and why it fits, in two or three sentences. No step-by-step solution and no code."],
            plan: ["Show the approach", "Explain the full approach as numbered steps, then the time and space complexity. No code."],
            code: ["Show code", "Give a clean Python solution with short comments, then the time and space complexity."],
        };
        // For a diagram: what it shows, why it is built that way, labels short enough to put on it, and a question
        const DG_TASKS = {
            walk: ["Walk me through", "Walk me through this diagram: what each part does and how a request or the data moves through it, in order, as numbered steps."],
            why: ["Why this design", "Why is it designed this way? Name the main trade-offs, and what would break or get worse without each key part."],
            labels: ["Labels", "Write 3 to 5 short labels I could put on this diagram, one per line, each under 15 words: the part's name, a colon, and the one thing to remember about it."],
            quiz: ["Quiz me", "Ask me one challenging question about this diagram that makes me apply it: a failure, a bottleneck, a trade-off or what changes at ten times the load, not a plain definition. Then on a new line starting with Answer: give the answer in two or three sentences."],
        };
        // The round the page is about decides one chip: threats for security and threat modelling, scaling for system design
        const lensOf = (round) => (/threat|secur|appsec|incident|pentest|red team/i.test(round || "") ? "threat" : /design|architect|scal|cloud|kubernetes|devops|infra|platform|ml system|data eng/i.test(round || "") ? "design" : "");
        const DG_LENS = {
            threat: ["Threats", "Go through this diagram as a threat model: name its trust boundaries, then the most likely threats (STRIDE where it fits), each with the box or arrow it hits and its mitigation, as numbered steps."],
            design: ["Scale it", "What breaks first at ten times the load, and how would you change the design to handle it? Name the boxes and arrows involved, as numbered steps."],
        };
        // For one picked box, arrow, group or note: quick asks about just that part, in the setting of the whole diagram
        const DGP_TASKS = {
            explain: ["Explain this", "Explain what this part does in this design: its job, what goes into it and comes out of it, and why it matters for this interview question. For an arrow: what travels along it, in which direction, and why."],
            why: ["Why it's here", "Why is this part in this design, and what would go wrong or get worse without it? Name one common alternative and its trade-off."],
            fails: ["If it fails", "What happens to the rest of the system if this part fails, slows down or is overloaded, and how does the design cope (or how should it)?"],
            quiz: ["Quiz me", "Ask me one challenging question about this part that makes me apply it: a failure, a bottleneck, an attack or a trade-off, not a plain definition. Then on a new line starting with Answer: give the answer in two or three sentences."],
        };
        const DGP_LENS = {
            threat: ["Threats", "What are the main threats to this part (STRIDE where it fits): what an attacker would try here, what it would get them, and the mitigation for each."],
            design: ["Scale it", "How does this part scale, what is its bottleneck at ten times the load, and what would you change?"],
            "": ["Say it", "How would I explain this part in the interview for this question, in two or three sentences, and what follow-up might the interviewer ask about it?"],
        };
        const lensNow = () => lensOf(asking && asking.cx ? asking.cx.round : "");
        const dgTasks = (lens) => { const L = DG_LENS[lens]; return L ? { walk: DG_TASKS.walk, why: DG_TASKS.why, [lens]: L, labels: DG_TASKS.labels, quiz: DG_TASKS.quiz } : DG_TASKS; };
        const dgpTasks = (lens) => ({ explain: DGP_TASKS.explain, why: DGP_TASKS.why, fails: DGP_TASKS.fails, [lens || "say"]: DGP_LENS[lens] || DGP_LENS[""], quiz: DGP_TASKS.quiz });
        const tasksNow = () => (asking && asking.dg && asking.q === asking.dg.q ? dgTasks(lensNow()) : asking && asking.dg && asking.part ? dgpTasks(lensNow()) : asking && asking.hint ? HINT_TASKS : AI_TASKS);
        // A part's conversation is asked as "Diagram: <title> · <the part>", so it is its own chat and found again by that text
        const PART_SEP = " \u00b7 ";
        const partOfQ = (q, d) => (d && q && q.indexOf(d.q + PART_SEP) === 0 ? q.slice(d.q.length + PART_SEP.length) : "");
        // What the page says the reader is studying (the question bank: the interview question, its round, the part of the
        // answer the text sits in), so the AI answers for that question and not in general. Never stored: asked each time
        const ctxOf = (el) => { if (typeof opt.context !== "function") return null; try { const c = opt.context(el); return c && c.text ? { text: String(c.text).slice(0, 2600), round: String(c.round || "").slice(0, 80) } : null; } catch (e) { return null; } };
        // What a saved question asked for: a chip's task (with anything you typed along with it), or your own words
        // A follow-up about some words of an answer or a comment keeps the same chat: the words ride on your message as a
        // first line "> words", shown as a quote over it, and are sent with the question (and again with Retry)
        const quoteClip = (t) => { t = String(t || "").replace(/```[^\n]*\n?/g, "").replace(/\s+/g, " ").trim(); return t.length > 600 ? t.slice(0, 597).replace(/\s+\S*$/, "") + "..." : t; };
        const splitQ = (t) => { const m = /^> ([^\n]*)(?:\n|$)/.exec(t || ""); return m ? { quote: m[1], t: (t || "").slice(m[0].length) } : { quote: "", t: t || "" }; };
        const quoteTask = (q, task) => `They are asking about these words from earlier in this chat (or from a comment they saved on it):\n"""\n${q}\n"""\n${task}`;
        const taskOf = (qm) => { const sq = splitQ(qm.t), TK = tasksNow(), lines = sq.t.split("\n"); const base = qm.k && TK[qm.k] ? TK[qm.k][1] + (lines.length > 1 ? "\nAlso, from me: " + lines.slice(1).join("\n") : "") : sq.t; return sq.quote ? quoteTask(sq.quote, base) : base; };
        // The words a follow-up is about, over the box (with an x to drop them)
        const quoteDraw = () => {
            const qb = ai.querySelector(".ai-quote");
            if (!qb || !asking) return;
            qb.hidden = !asking.quote;
            qb.querySelector(".ai-quote__t").textContent = asking.quote || "";
            const i = ai.querySelector("#ai-q");
            if (i) i.placeholder = asking.quote ? "Your question about these words, or just tap Send" : "Type a question or context, or just tap Send";
        };
        const setQuote = (t) => {
            if (!asking) return;
            asking.quote = quoteClip(t);
            quoteDraw();
            const i = ai.querySelector("#ai-q");
            if (i) { i.focus({ preventScroll: true }); i.scrollIntoView({ block: "nearest" }); }
        };
        // Where a diagram chat's answer is kept as a comment: its part, or the whole diagram for the diagram's own chat
        const pinPart = () => (!asking || !asking.dg || !asking.dg.comment ? "" : asking.part || (asking.q === asking.dg.q ? "Whole diagram" : ""));
        const pinAs = (text, by, b) => {
            const p = pinPart(), note = String(text || "").replace(/\n{3,}/g, "\n\n").trim();
            if (!p || !note) return;
            let r = false;
            try { r = asking.dg.comment(p, note, aiColor, by); } catch (x) { r = false; }
            if (!r) { copyText(mdPlain(note), b); return window.__toast && window.__toast("The diagram is not on this page any more, so it was copied."); }
            if (window.__toast) window.__toast(p === "Whole diagram" ? "Saved as a comment on the diagram. Its marker is at the diagram's top right." : "Saved as a comment on this part. Tap its marker on the diagram to read it.");
        };
        // Closing the card never stops an answer that is being written: it is saved when it comes
        const closeAi = () => { if (!ai.hidden) { ai.hidden = true; asking = null; aiAns = []; aiPick = new Set(); } };
        // The answer as it streams in, drawn formatted in its place in the conversation, at most once a frame
        let liveRaf = 0;
        const liveDraw = () => {
            liveRaf = 0;
            if (!asking) return;
            const run = aiRuns[asking.cv], el = ai.querySelector(".ai-live");
            if (!run || !el) return;
            el.firstChild.textContent = (run.redo ? "Asking again" : "Answer") + (run.by ? " · " + run.by : "");
            el.lastChild.textContent = "";
            if (run.text) mdRender(el.lastChild, aiClean(run.text));
            else { const p = document.createElement("p"); p.className = "ai-think"; p.textContent = run.wait || "Thinking..."; el.lastChild.appendChild(p); }
            if (!coarse() || ai.scrollHeight - ai.scrollTop - ai.clientHeight < 160) el.scrollIntoView({ block: "nearest", behavior: "instant" }); // follow the end unless you scrolled up to read
        };
        const liveSoon = () => { if (!liveRaf) liveRaf = requestAnimationFrame(liveDraw); };
        // The answer keeps its Markdown (bold, lists, tables, code are drawn as such); outside code, dashes used as punctuation become commas
        const aiClean = (t) => t.split(/(```[\s\S]*?```)/g).map((seg, k) => (k % 2 ? seg : seg.replace(/^(\s*)\*\s+/gm, "$1- ").replace(/(\S)\s*[—–]\s*/g, "$1, "))).join("").trim();
        // A line as sentences. A split never falls inside **bold**, *italic* or `code`, so each sentence's marks pair up
        const aiSents = (l) => {
            const parts = l.replace(/([.!?])\s+/g, "$1\u0001").split("\u0001"), out = [];
            // a mark is still open when, after taking out every complete `code`, **bold** and *italic*, a backtick, ** or an opening * is left
            const open = (s) => /`|\*\*|(^|\s)\*\S/.test(s.replace(/`[^`]*`/g, "").replace(/\*\*\S(?:.*?\S)?\*\*/g, "").replace(/\*[^\s*](?:[^*]*?[^\s*])?\*/g, ""));
            parts.forEach((p) => { if (out.length && open(out[out.length - 1])) out[out.length - 1] += " " + p; else out.push(p); });
            return out;
        };
        // An answer as blocks: sentences to pick one by one; code and tables are picked whole
        const aiBlocks = (t) => mdBlocks(t).map((b) => (b.code != null || b.table ? b : Object.assign({}, b, { s: aiSents(b.text) })));
        function aiShell(inner) {
            const chats = !asking.keysOnly && palKey ? `<button type="button" class="ai-hist" data-act="hist" title="Your chats on this page">Chats</button>` : "";
            ai.innerHTML = `<div class="ai-top"><p class="hl-pop__q ai-ctx">${asking.keysOnly ? "" : `<span class="ai-ctx__l">${asking.hint ? "Problem" : asking.dg && asking.q === asking.dg.q ? "Diagram" : asking.dg && asking.part ? "Diagram part" : asking.af ? "From your note" : "About"}</span> `}${esc(clip(asking.q, coarse() ? 100 : 160))}</p>${chats}<button type="button" class="ai-x" data-act="close" aria-label="Close Ask AI" title="Close (Esc)">&times;</button></div>${inner}`;
        }
        function aiAsk() {
            const TK = tasksNow(), first = Object.keys(TK)[0];
            aiShell(`<div class="ai-out" aria-live="polite"></div><div class="ai-wait" role="status" aria-live="polite"></div><div class="ai-compose"><div class="ai-chips">${Object.keys(TK).map((k) => `<button type="button" class="btn btn-ghost" data-p="${k}">${TK[k][0]}</button>`).join("")}</div><div class="ai-quote" hidden><span class="ai-quote__l">Asking about</span><span class="ai-quote__t"></span><button type="button" class="ai-quote__x" data-act="unquote" aria-label="Don't ask about these words" title="Don't ask about these words">&times;</button></div><div class="ai-own"><label class="sr-only" for="ai-q">Your question or extra context</label><textarea id="ai-q" rows="2" maxlength="1500" placeholder="Type a question or context, or just tap Send"></textarea><button type="button" class="btn btn-primary" data-act="own">Send</button><button type="button" class="btn ai-stop" data-act="stop" hidden>Stop</button></div><p class="ai-fine"><button type="button" class="ai-link" data-act="asis">Ask as is (${TK[first][0]})</button> &middot; Answers can be wrong &middot; <button type="button" class="ai-link" data-act="keys">Keys</button><span class="ai-pinall" hidden> &middot; <button type="button" class="ai-link" data-act="chatpin" title="Keep every question and answer of this chat as one comment on the diagram">Save whole chat as comment</button></span><span class="ai-clr"> &middot; <button type="button" class="ai-link" data-act="clearchat">Delete this chat</button></span></p></div><div class="ai-save" hidden><p class="ai-hint">Tap the parts you want to keep.</p><div class="ai-save__row"><div class="ai-sw" role="radiogroup" aria-label="Colour">${AI_NAMES.map((n, k) => `<button type="button" class="ai-dot ai-c${k + 1}" role="radio" data-c="${k + 1}" aria-label="${n}" title="${n}"></button>`).join("")}</div><div class="hl-pop__row ai-save__btns"><button type="button" class="btn btn-primary" data-act="below">Add below</button><button type="button" class="btn" data-act="comment">Add as comment</button><button type="button" class="btn btn-primary" data-act="tocm" hidden>Save as comment</button><button type="button" class="btn" data-act="todg" hidden>Add to diagram</button><button type="button" class="btn btn-ghost" data-act="pquote" hidden title="Ask a follow-up about the parts you picked, in this chat">Ask about picked</button><button type="button" class="btn btn-ghost" data-act="copy">Copy</button></div></div></div>`);
            aiDraw();
            reposition();
            const i = ai.querySelector("#ai-q");
            if (i) i.focus({ preventScroll: true });
        }
        // One answer: each sentence, step and code block can be tapped; picked ones take the chosen colour
        function ansEl(a, i, busy) {
            const sec = document.createElement("div");
            sec.className = "ai-ans";
            sec.dataset.id = a.id;
            const lab = document.createElement("div");
            lab.className = "ai-lab";
            lab.textContent = [a.by, a.ts ? when(a.ts) : ""].filter(Boolean).join(" · ") || "Answer";
            sec.appendChild(lab);
            aiBlocks(a.text).forEach((blk, bi) => {
                if (blk.code != null || blk.table) {
                    const k = i + ":" + bi + ":0", pre = document.createElement(blk.table ? "div" : "pre");
                    pre.className = (blk.table ? "ai-code ai-table md-tw" : "ai-code") + " ai-c" + aiColor + (aiPick.has(k) ? " is-on" : "");
                    pre.dataset.k = k;
                    pre.tabIndex = 0;
                    pre.setAttribute("role", "button");
                    pre.setAttribute("aria-pressed", String(aiPick.has(k)));
                    if (blk.table) { pre.appendChild(mdTable(blk)); sec.appendChild(pre); }
                    else { pre.textContent = blk.code; codeColor.colorEl(pre, blk.lang); sec.appendChild(pre); codeCopyBtns(sec); }
                    return;
                }
                const p = document.createElement("p");
                p.className = "ai-k-" + blk.k;
                if (blk.k === "li") { p.style.marginLeft = (blk.depth * 1.1) + "em"; const mk = document.createElement("span"); mk.className = "ai-mark"; mk.textContent = blk.mark; mk.setAttribute("aria-hidden", "true"); p.appendChild(mk); }
                blk.s.forEach((s, si) => {
                    // a span, not a button, so its words can be selected (mouse drag, long press, S Pen) to ask about them
                    const k = i + ":" + bi + ":" + si, b = document.createElement("span");
                    b.setAttribute("role", "button");
                    b.tabIndex = 0;
                    b.className = "ai-s ai-c" + aiColor + (aiPick.has(k) ? " is-on" : "");
                    b.dataset.k = k;
                    b.setAttribute("aria-pressed", String(aiPick.has(k)));
                    mdInline(b, s);
                    p.appendChild(b);
                    p.appendChild(document.createTextNode(" "));
                });
                sec.appendChild(p);
            });
            const row = document.createElement("div");
            row.className = "ai-arow";
            row.innerHTML = `<button type="button" data-act="selall" data-i="${i}">Select all</button><button type="button" data-act="acopy" data-i="${i}">Copy</button><button type="button" data-act="aquote" data-i="${i}" title="Ask a follow-up about this answer, in this chat">Ask about this</button>${pinPart() ? `<button type="button" data-act="apin" data-i="${i}"${busy ? " disabled" : ""} title="Keep this answer as a comment on the ${asking.part ? "part" : "diagram"}">Save as comment</button>` : ""}${a.seed ? "" : `<button type="button" data-act="retry" data-id="${esc(a.id)}"${busy ? " disabled" : ""} title="Ask this again. The rest of the chat stays">Retry</button>`}`;
            sec.appendChild(row);
            return sec;
        }
        // The conversation: your messages on the right, each answer under its question
        function aiDraw() {
            const out = ai.querySelector(".ai-out");
            if (!out || !asking) return;
            const c = convOf(asking.cv), run = aiRuns[asking.cv];
            aiAns = [];
            out.textContent = "";
            if (aiDocBad) { const p = document.createElement("p"); p.className = "ai-empty"; p.textContent = "The chats on this page were saved under a different password, so they can't be opened here. Nothing was changed."; out.appendChild(p); }
            else if (!c.length && !run) { const p = document.createElement("p"); p.className = "ai-empty"; p.textContent = asking.hint ? "Tap Send for the first hint, pick a chip, or type your own question first. Nothing is sent until you do." : "Tap Send (or a chip) to ask about this as it is, or type a question or some context first. Nothing is sent until you do."; out.appendChild(p); }
            const live = () => { const el = document.createElement("div"); el.className = "ai-ans ai-live"; el.setAttribute("aria-busy", "true"); const lab = document.createElement("div"); lab.className = "ai-lab"; el.appendChild(lab); const body = document.createElement("div"); body.className = "ai-live__t"; el.appendChild(body); return el; };
            let placed = false, ai_i = -1;
            c.forEach((m, j) => {
                if (m.r === "q") {
                    const b = document.createElement("div");
                    b.className = "ai-q";
                    const sq = splitQ(m.t);
                    if (sq.quote) { const bq = document.createElement("blockquote"); bq.className = "ai-q__quote"; bq.textContent = sq.quote; b.appendChild(bq); b.appendChild(document.createTextNode(sq.t)); }
                    else b.textContent = m.t;
                    out.appendChild(b);
                    const next = c[j + 1];
                    if (run && run.qid === m.id && !run.redo) { out.appendChild(live()); placed = true; }
                    else if (!next || next.r !== "a") { const w = document.createElement("div"); w.className = "ai-noans"; w.innerHTML = `<span>No answer was kept for this.</span> <button type="button" class="ai-link" data-act="again" data-id="${esc(m.id)}"${run ? " disabled" : ""}>Ask again</button>`; out.appendChild(w); }
                    return;
                }
                ai_i++;
                const a = { id: m.id, text: m.t, by: m.by || "", ts: m.ts, seed: c[j - 1] && c[j - 1].k === "note" };
                aiAns.push(a);
                if (run && run.redo && run.redo.aId === m.id) { out.appendChild(live()); placed = true; return; }
                out.appendChild(ansEl(a, ai_i, !!run));
            });
            if (run && !placed) out.appendChild(live());
            saveState();
            ai.querySelectorAll(".ai-dot").forEach((d) => d.setAttribute("aria-checked", String(+d.dataset.c === aiColor)));
            if (run) liveDraw();
        }
        // The footer: Add below and Add as comment once an answer is complete; while one is still being written they wait for it
        function saveState() {
            const sv = ai.querySelector(".ai-save");
            if (!sv || !asking) return;
            sv.hidden = !aiAns.length;
            const can = !!asking.canPaste, busy = !!aiRuns[asking.cv], n = aiPick.size;
            ai.querySelectorAll("[data-act=below], [data-act=comment]").forEach((x) => { x.hidden = !can; x.disabled = busy; });
            ai.querySelector("[data-act=copy]").disabled = busy;
            const dgBtn = ai.querySelector("[data-act=todg]");
            if (dgBtn) { dgBtn.hidden = !asking.dg; dgBtn.disabled = busy; dgBtn.classList.toggle("btn-primary", !asking.part); }
            const cmBtn = ai.querySelector("[data-act=tocm]");
            if (cmBtn) { cmBtn.hidden = !pinPart(); cmBtn.disabled = busy; }
            const pq = ai.querySelector("[data-act=pquote]");
            if (pq) { pq.hidden = !n; pq.disabled = busy; }
            const pinAll = ai.querySelector(".ai-pinall");
            if (pinAll) pinAll.hidden = !pinPart() || !aiAns.length || busy;
            ai.querySelector(".ai-sw").hidden = !can && !asking.dg;
            ai.querySelectorAll("[data-p], [data-act=own], [data-act=asis], [data-act=retry], [data-act=again], [data-act=clearchat]").forEach((x) => { x.disabled = busy; });
            const stop = ai.querySelector("[data-act=stop]"), own = ai.querySelector("[data-act=own]");
            if (stop) stop.hidden = !busy;
            if (own) own.hidden = busy;
            const clr = ai.querySelector(".ai-clr");
            if (clr) clr.hidden = !convOf(asking.cv).length;
            quoteDraw();
            ai.querySelector(".ai-hint").textContent = busy ? "Wait for the answer to finish." : asking.dg && pinPart() && !can ? (n ? n + (n === 1 ? " part" : " parts") + " picked. Save them as a comment on " + (asking.part ? "this part" : "the diagram") + ", or put them on the diagram as a label." : "Saves the newest answer as a comment on " + (asking.part ? "this part" : "the diagram") + ". Tap parts, or Select all, to keep only those.") : asking.dg && !can ? (n ? n + (n === 1 ? " part" : " parts") + " picked. Add them to the diagram as a label you can move." : "Tap the parts to put on the diagram (or Select all), pick a colour, then Add to diagram.") : !can ? (asking.hint ? "Hints aren't saved on the page. Tap parts to copy them." : "This part of the page can't hold a note, so you can copy the answer. Tap parts to copy only those.") : n ? n + (n === 1 ? " part" : " parts") + " picked. Add them " + (asking.af ? "as a new note right after your note" : "below the text") + " or as a comment." : "Adds the newest answer. Tap parts, or Select all on an answer, to keep only those.";
        }
        // What will be pasted: the picked parts in order, or the newest answer when none are picked. Code keeps its fences
        function aiNote() {
            if (!aiAns.length) return "";
            if (!aiPick.size) return aiAns[aiAns.length - 1].text;
            const out = [];
            aiAns.forEach((a, i) => aiBlocks(a.text).forEach((blk, bi) => {
                if (blk.code != null) { if (aiPick.has(i + ":" + bi + ":0")) out.push("```" + (blk.lang || "") + "\n" + blk.code + "\n```"); return; }
                if (blk.table) { if (aiPick.has(i + ":" + bi + ":0")) out.push(blk.raw); return; }
                const got = blk.s.filter((s, si) => aiPick.has(i + ":" + bi + ":" + si));
                if (got.length) out.push("  ".repeat(blk.depth || 0) + blk.pre + got.join(" "));
            }));
            return out.join("\n");
        }
        // Every part of one answer, picked (or all unpicked again)
        function aiPickAll(i) {
            const a = aiAns[i];
            if (!a) return;
            const keys = [];
            aiBlocks(a.text).forEach((blk, bi) => { if (blk.code != null || blk.table) keys.push(i + ":" + bi + ":0"); else blk.s.forEach((s, si) => keys.push(i + ":" + bi + ":" + si)); });
            const all = keys.every((k) => aiPick.has(k));
            keys.forEach((k) => (all ? aiPick.delete(k) : aiPick.add(k)));
            const top = ai.scrollTop;
            aiDraw();
            ai.scrollTop = top;
        }
        // Your chats on this page, newest first
        function aiHist() {
            const g = new Map();
            (aiDoc ? aiDoc.m : []).forEach((m) => {
                if (m.del) return;
                const x = g.get(m.cv) || { cv: m.cv, cq: "", n: 0, ts: 0 };
                if (m.r === "a") x.n++;
                x.ts = Math.max(x.ts, m.ts);
                if (!x.cq && m.cq) x.cq = m.cq;
                g.set(m.cv, x);
            });
            const rows = [...g.values()].sort((a, b) => b.ts - a.ts);
            aiShell(`<p class="ai-msg">${aiDocBad ? "The chats on this page were saved under a different password, so they can't be opened here." : rows.length ? "Your Ask AI chats on this page. Tap one to open it." : "No chats on this page yet."}</p><ul class="ai-hlist">${rows.map((x) => `<li><button type="button" class="ai-hrow${x.cv === asking.cv ? " is-cur" : ""}" data-act="open" data-cv="${esc(x.cv)}"><span class="ai-hrow__q">${esc(clip(x.cq.replace(/\s+/g, " ").trim() || "(no text)", 140))}</span><span class="ai-hrow__m">${x.n} ${x.n === 1 ? "answer" : "answers"} · ${esc(when(x.ts))}</span></button></li>`).join("")}</ul><div class="hl-pop__row"><button type="button" class="btn" data-act="back">Back</button></div>`);
            reposition();
        }
        function aiSetup(msg) {
            const have = ["groq", "gemini"].filter((p) => aiKeyOf(p));
            const status = have.length ? `<p class="ai-fine">Saved on this device: ${have.map((p) => `<b>${AI_P[p].name}</b> <button type="button" class="ai-link" data-act="forget" data-prov="${p}">remove</button>`).join(", ")}</p>` : "";
            aiShell(`<p class="ai-msg">${msg || "Ask AI uses a free Groq key first and a free Gemini key as the backup. Paste either one. It is stored locked with your library password, on this device only."}</p>${status}<label class="sr-only" for="ai-k">API key</label><input id="ai-k" type="password" autocomplete="off" spellcheck="false" placeholder="Paste a Groq or Gemini key"><div class="hl-pop__row"><button type="button" class="btn btn-primary" data-act="savekey">Save key</button>${have.length ? '<button type="button" class="btn" data-act="back">Back</button>' : ""}<button type="button" class="btn btn-ghost ai-close" data-act="close">Close</button></div><p class="ai-fine"><a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer">Get a free Groq key</a> &middot; <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Get a free Gemini key</a></p>`);
            reposition();
            const i = ai.querySelector("input"); if (i) i.focus({ preventScroll: true });
        }
        function reposition() {
            if (!asking) return;
            place(ai, asking.rect, true);
            ai.scrollIntoView({ block: "nearest", behavior: "instant" });
        }
        // Where a note about code goes: the lead sentence above the code block (every code block has one), shown under the block
        function codeAnchor(el) {
            const pre = el.closest("pre") || el;
            const isText = (x) => x.matches("p, li, blockquote, dd, h1, h2, h3, h4, h5, h6") && x.textContent.trim();
            let blk = null;
            for (let node = pre; node && node !== box && !blk; node = node.parentElement) {
                for (let sib = node.previousElementSibling; sib && !blk; sib = sib.previousElementSibling) {
                    if (isText(sib)) blk = sib;
                    else { const inner = [...sib.querySelectorAll("p, li, blockquote, dd")].filter((x) => x.textContent.trim()).pop(); if (inner) blk = inner; }
                }
            }
            if (!blk || !box.contains(blk)) return null;
            const rg = document.createRange();
            rg.selectNodeContents(blk);
            const tn = textNodes(box);
            let s = offsetOf(tn, rg.startContainer, rg.startOffset);
            const e = offsetOf(tn, rg.endContainer, rg.endOffset);
            if (s < 0 || e <= s || !tn.text.slice(s, e).trim()) return null;
            if (e - s > 600) s = e - 200; // a long lead paragraph: mark only its last part
            const q = tn.text.slice(s, e);
            return { s: s + (q.length - q.trimStart().length), e: e - (q.length - q.trimEnd().length), tn };
        }
        // o.af: the AI note the text was picked from (a new note goes right after it). o.seed: an AI note to start the chat
        // from when that text has no chat yet, so a note saved before chats existed carries on as one
        async function askAi(sel, rect, shown, el, o) {
            o = o || {};
            closeAi();
            await aiLoad();
            // the page text leaves out code words; what was actually selected is what the AI should see
            const q = (shown || "").replace(/\s+/g, " ").trim().slice(0, 3000) || (sel ? sel.tn.text.slice(sel.s, sel.e) : "");
            asking = { q, sel, el: el || null, rect, cv: aicCv(q), af: o.af && list.some((x) => x.id === o.af && x.ai) ? o.af : "", dg: o.dg || null, quote: quoteClip(o.quote) };
            asking.part = asking.dg ? partOfQ(q, asking.dg) : "";
            asking.cx = ctxOf(el || (asking.dg && asking.dg.fig) || o.at || null); // o.at: where a selection in the page text starts, for its section
            asking.canPaste = !asking.dg && !!(sel || asking.af || (el && codeAnchor(el))); // outside the page text there is nowhere to put a note
            ai.hidden = false;
            if (!aiAnyKey()) return aiSetup(aiStale.length ? "Your saved " + aiStale.map((p) => AI_P[p].name).join(" and ") + " key was locked with an older library password, so it can't be read now. Paste it again." : "");
            await openConv(o.seed);
            // A quick ask picked before the card opened (a part's sheet): sent at once, as if its chip were tapped
            const TK = tasksNow();
            if (o.run && TK[o.run] && asking && asking.q === q && !aiRuns[asking.cv]) aiRun(TK[o.run][1], TK[o.run][0], { k: o.run });
        }
        // Shows the card's chat for asking.cv: the input first, then the saved messages once they are read
        async function openConv(seed) {
            const me = asking;
            aiAsk();
            await aiDocLoad();
            if (asking !== me) return;
            if (seed && seed.note && !convOf(me.cv).length && !aiDocBad) {
                const t0 = Math.min(Date.now(), +seed.ts || Date.now()), cq = me.q.slice(0, 1500);
                const qm = { id: aicId(), ts: t0, cv: me.cv, cq, r: "q", t: "My saved note", k: "note" }, am = { id: aicId(), ts: t0 + 1, cv: me.cv, cq, r: "a", t: seed.note.slice(0, 20000), by: "Saved note" };
                aiDoc.m.push(qm, am);
                await aiSaveMsgs((x) => { x.m.push(qm, am); });
                if (asking !== me) return;
            }
            aiDraw();
            reposition();
            const last = ai.querySelector(".ai-out > :last-child");
            if (last && convOf(me.cv).length) last.scrollIntoView({ block: "nearest", behavior: "instant" });
        }
        // A practice problem's hints (NeetCode): the card opens on the problem's name with the hint chips ready
        window.__askHint = async (title, el, prob) => {
            closeAi();
            await aiLoad();
            const q = "Practice problem: " + String(title || "").slice(0, 200);
            asking = { q, sel: null, el: el || null, rect: el ? el.getBoundingClientRect() : { left: innerWidth / 2, width: 0, top: 80, bottom: 80 }, hint: 1, cv: aicCv(q), af: "", pctx: String(prob || "").slice(0, 5000) };
            asking.canPaste = false;
            ai.hidden = false;
            if (aiAnyKey()) await openConv();
            else aiSetup("");
        };
        // The same keys and fallback chain for other tools (the code editor's assistant). Streams through onPart(text so far);
        // resolves { text, by, msg, cut }. No key: { msg: "nokey" }. A stopped request resolves { stop: true }
        window.__aiReady = async () => { if (!palKey) return false; await aiLoad(); return aiAnyKey(); };
        window.__aiKeys = async () => {
            closeAi();
            await aiLoad();
            asking = { q: "", sel: null, el: null, rect: { left: innerWidth / 2, width: 0, top: 80, bottom: 80 }, hint: 1, keysOnly: 1 };
            asking.canPaste = false;
            ai.hidden = false;
            aiSetup(aiStale.length ? "Your saved key was locked with an older library password. Paste it again." : "Add a free Groq or Gemini key. It stays on this device, locked with your library password.");
        };
        window.__aiStream = async (prompt, opt) => {
            opt = opt || {};
            const signal = opt.signal || new AbortController().signal;
            if (!palKey) return { msg: "Unlock the library first." };
            if (!aiAnyKey()) await aiLoad();
            if (!aiAnyKey()) return { msg: "nokey" };
            const ctl = { signal };
            const chain = [];
            if (aiKeyOf("groq")) { const ms = await groqModels(signal); ms.forEach((m) => chain.push({ p: "groq", m, id: "groq:" + m, deep: !!opt.deep })); }
            if (aiKeyOf("gemini")) chain.push({ p: "gemini", id: "gemini", deep: !!opt.deep });
            let todo = chain.filter((a) => !cooled(a.id));
            if (!todo.length) todo = chain;
            let limitMs = 0, lastKind = "", off = "";
            const bad = [];
            for (const at of todo) {
                if (bad.includes(at.p)) continue;
                if (signal.aborted) return { stop: true };
                const by = AI_P[at.p].name + (at.m ? " " + at.m.split("/").pop() : "");
                if (opt.onStatus) opt.onStatus("Thinking... (" + AI_P[at.p].name + ")");
                try { return { text: aiClean(await aiCall(at, prompt, ctl, (t) => { if (!signal.aborted && opt.onPart) opt.onPart(t, by); })), by }; }
                catch (e) {
                    if (e.kind === "stop" || signal.aborted) return { stop: true };
                    if (e.kind === "cut" && e.text) return { text: aiClean(e.text), by, cut: true, msg: "The connection broke before the answer finished, so this is what arrived." };
                    if (opt.onPart) opt.onPart("", by); // a half answer from a provider that failed is dropped
                    lastKind = e.kind;
                    if (e.kind === "auth") { bad.push(at.p); aiDrop(at.p); }
                    else if (e.kind === "limit") { coolSet(at.id, e.ms); limitMs = Math.max(limitMs, e.ms); }
                    else if (e.kind === "server" || e.kind === "slow" || e.kind === "net") coolSet(at.id, 20000);
                    else if (e.kind === "model") coolSet(at.id, 3600000);
                    else if (e.kind === "off") { coolSet(at.id, e.ms); off = at.p; }
                }
            }
            if (bad.length && !aiAnyKey()) return { msg: "nokey", bad: bad.map((p) => AI_P[p].name).join(" and ") + " did not accept the key, so it was removed." };
            if (off && (lastKind === "off" || !limitMs)) return { msg: AI_OFF[off] };
            if (lastKind === "limit" || limitMs) return { msg: "The free limit is used up for now" + (limitMs >= 3600000 ? " (it resets later today)" : ", try again in about " + Math.max(1, Math.round(limitMs / 60000)) + " min") + "." };
            if (lastKind === "net") return { msg: navigator.onLine === false ? "You're offline, so the assistant can't answer. Your code is still saved here." : "Could not reach the AI. Check your connection." };
            if (lastKind === "slow") return { msg: "That took too long. Try again." };
            if (lastKind === "blocked") return { msg: "The AI declined to answer that." };
            return { msg: "The AI could not answer. Try again soon." };
        };
        // Reads handwriting from a picture (the calendar's Turn writing into text): Gemini first, then a Groq model that takes
        // pictures, if the key's model list has one. Only ever called from a tap, since the picture leaves the device.
        // Resolves { text, by } or { msg }.
        window.__aiVision = async (png, prompt, opt) => {
            opt = opt || {};
            const signal = opt.signal || new AbortController().signal;
            if (!palKey) return { msg: "Unlock the library first." };
            if (!aiAnyKey()) await aiLoad();
            if (!aiAnyKey()) return { msg: "nokey" };
            const m = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(String(png || ""));
            if (!m) return { msg: "There is no writing to read." };
            const tries = [];
            if (aiKeyOf("gemini")) tries.push("gemini");
            if (aiKeyOf("groq")) tries.push("groq");
            let last = "";
            for (const p of tries) {
                if (signal.aborted) return { stop: true };
                const ac = new AbortController(), onAbort = () => ac.abort(), timer = setTimeout(() => ac.abort(), 45000);
                signal.addEventListener("abort", onAbort);
                try {
                    if (p === "gemini") {
                        const r = await fetch(AI_URL, { method: "POST", signal: ac.signal, headers: { "Content-Type": "application/json", "x-goog-api-key": aiKeyOf("gemini") }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: m[1], data: m[2] } }] }], generationConfig: { temperature: 0.1, maxOutputTokens: 4000, thinkingConfig: { thinkingBudget: 0 } } }) });
                        if (r.status === 401 || r.status === 403) { last = "Gemini did not accept the key."; continue; }
                        if (r.status === 429) { last = "The free limit is used up for now. Try again later."; continue; }
                        const j = r.ok ? await r.json() : null;
                        const t = ((j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map((x) => x.text || "").join("").trim();
                        if (t) return { text: t, by: "Gemini" };
                        last = "Gemini could not read it.";
                    } else {
                        let ids = [];
                        try { const r0 = await fetch(AI_GROQ_MODELS, { signal: ac.signal, headers: { Authorization: "Bearer " + aiKeyOf("groq") } }); const j0 = r0.ok ? await r0.json() : null; ids = ((j0 && j0.data) || []).map((x) => x && x.active !== false && typeof x.id === "string" ? x.id : "").filter((x) => /llama-4|vision|scout|maverick/i.test(x)); } catch (e) { ids = []; }
                        if (!ids.length) { last = last || "Reading handwriting needs a Gemini key (Groq has no model for pictures on this key)."; continue; }
                        const r = await fetch(AI_GROQ, { method: "POST", signal: ac.signal, headers: { "Content-Type": "application/json", Authorization: "Bearer " + aiKeyOf("groq") }, body: JSON.stringify({ model: ids[0], temperature: 0.1, max_tokens: 3000, messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: png } }] }] }) });
                        if (r.status === 429) { last = "The free limit is used up for now. Try again later."; continue; }
                        const j = r.ok ? await r.json() : null;
                        const t = String((j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "").trim();
                        if (t) return { text: t, by: "Groq " + ids[0].split("/").pop() };
                        last = last || "Groq could not read it.";
                    }
                } catch (e) {
                    if (signal.aborted) return { stop: true };
                    last = navigator.onLine === false ? "You're offline. Your writing is still saved here." : ac.signal.aborted ? "That took too long. Try again." : "Could not reach the AI. Check your connection.";
                } finally { clearTimeout(timer); signal.removeEventListener("abort", onAbort); }
            }
            return { msg: last || "The AI could not read it. Try again soon." };
        };
        async function groqModels(signal) {
            try { const c = JSON.parse(localStorage.getItem("ai-groq-models") || "null"); if (c && Array.isArray(c.list) && c.list.length && Date.now() - c.at < 432e5) return c.list; } catch (e) { /* none saved */ }
            let list = GROQ_PREF.slice(0, 3);
            try {
                const r = await fetch(AI_GROQ_MODELS, { signal, headers: { Authorization: "Bearer " + aiKeyOf("groq") } });
                const j = r.ok ? await r.json() : null;
                const ids = ((j && j.data) || []).filter((m) => m && m.active !== false && typeof m.id === "string" && !/whisper|orpheus|guard|allam|tts|embed|vision-preview/i.test(m.id)).map((m) => m.id);
                const pick = GROQ_PREF.filter((m) => ids.includes(m)).concat(ids.filter((m) => !GROQ_PREF.includes(m))).slice(0, 3);
                if (pick.length) { list = pick; try { localStorage.setItem("ai-groq-models", JSON.stringify({ at: Date.now(), list })); } catch (e) { /* storage blocked */ } }
            } catch (e) { /* offline or blocked: the preferred ones are tried */ }
            return list;
        }
        // One try with one provider. Throws an error whose kind says what to do next: auth (bad key), limit, slow, net, server, empty, stop.
        // The answer streams in: onPart gets the text so far as each piece arrives. A stream that breaks after a good part of the
        // answer came throws "cut" with that text, so it can still be shown
        async function aiCall(at, prompt, ctl, onPart) {
            const ac = new AbortController(), onAbort = () => ac.abort();
            let timer = setTimeout(() => ac.abort(), 25000); // until the first piece; then 30 s without a piece is too slow
            ctl.signal.addEventListener("abort", onAbort);
            const fail = (kind, ms) => { const e = new Error(kind); e.kind = kind; e.ms = ms || 0; return e; };
            try {
                let r;
                try {
                    if (at.p === "groq") r = await fetch(AI_GROQ, { method: "POST", signal: ac.signal, headers: { "Content-Type": "application/json", Authorization: "Bearer " + aiKeyOf("groq") }, body: JSON.stringify(Object.assign({ model: at.m, messages: [{ role: "user", content: prompt }], temperature: at.deep ? 0.2 : 0.4, max_completion_tokens: at.deep ? 6000 : 1500, stream: !at.whole }, at.plain ? {} : GROQ_EXTRA(at.m, at.deep))) });
                    else r = await fetch(at.whole ? AI_URL : AI_URL.replace(":generateContent", ":streamGenerateContent?alt=sse"), { method: "POST", signal: ac.signal, headers: { "Content-Type": "application/json", "x-goog-api-key": aiKeyOf("gemini") }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: at.deep ? 0.2 : 0.4, maxOutputTokens: at.deep ? 8000 : 2000, thinkingConfig: { thinkingBudget: at.deep ? 2048 : 0 } } }) }); // no hidden thinking for quick notes; code help (deep) thinks first, which makes it more accurate
                } catch (e) { throw fail(ctl.signal.aborted ? "stop" : ac.signal.aborted ? "slow" : "net"); }
                const type = (r.headers && r.headers.get && r.headers.get("content-type")) || "";
                if (r.ok && /event-stream/i.test(type) && r.body && r.body.getReader) {
                    // Server-sent events: "data: {json}" lines, one piece of the answer each
                    const rd = r.body.getReader(), dec = new TextDecoder();
                    let buf = "", t = "", blocked = false, err = null;
                    const take = (line) => {
                        if (!/^data:/.test(line)) return;
                        const d = line.slice(5).trim();
                        if (!d || d === "[DONE]") return;
                        let j = null;
                        try { j = JSON.parse(d); } catch (e) { return; }
                        if (j.error) { err = j.error; return; }
                        if (at.p === "groq") t += String((j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content) || "");
                        else {
                            t += ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map((x) => x.text || "").join("");
                            if (j.promptFeedback && j.promptFeedback.blockReason) blocked = true;
                        }
                    };
                    try {
                        for (;;) {
                            const { done, value } = await rd.read();
                            if (done) break;
                            clearTimeout(timer); timer = setTimeout(() => ac.abort(), 30000);
                            buf += dec.decode(value, { stream: true });
                            const lines = buf.split(/\r?\n/);
                            buf = lines.pop();
                            const was = t;
                            lines.forEach(take);
                            if (err) break;
                            if (t !== was && onPart) onPart(t);
                        }
                        take(buf);
                    } catch (e) {
                        if (ctl.signal.aborted) throw fail("stop");
                        if (t.trim().length >= 40) { const c = fail("cut"); c.text = t.trim(); throw c; }
                        throw fail(ac.signal.aborted ? "slow" : "net");
                    }
                    if (err) {
                        const why = JSON.stringify(err);
                        if (t.trim().length >= 40) { const c = fail("cut"); c.text = t.trim(); throw c; }
                        throw fail(/rate|limit|quota|429/i.test(why) ? "limit" : "server", /per day|TPD|RPD|daily|quota/i.test(why) ? 3600000 : 30000);
                    }
                    if (!t.trim()) throw fail(blocked ? "blocked" : "empty");
                    return t.trim();
                }
                const j = await r.json().catch(() => ({}));
                const why = JSON.stringify(j.error || {});
                // The key is fine but its Google project has the Gemini API switched off, or the key is limited to other APIs or sites: keep the key, say what to change
                if ((r.status === 403 || r.status === 400) && /SERVICE_DISABLED|accessNotConfigured|has not been used in project|API has not been enabled|it is disabled|API_KEY_SERVICE_BLOCKED|API_KEY_HTTP_REFERRER_BLOCKED|API_KEY_IP_ADDRESS_BLOCKED|API_KEY_ANDROID_APP_BLOCKED|API_KEY_IOS_APP_BLOCKED/i.test(why)) throw fail("off", 3600000);
                if (r.status === 401 || ((r.status === 400 || r.status === 403) && /API[ _]KEY|PERMISSION_DENIED|UNAUTHENTICATED|invalid_api_key/i.test(why))) throw fail("auth");
                if (at.p === "groq" && !at.plain && r.status === 400 && /reasoning|unsupported|unknown (field|parameter)/i.test(why)) { at.plain = true; return aiCall(at, prompt, ctl, onPart); } // a model that does not take the extra setting: ask plainly
                if (at.p === "groq" && !at.whole && r.status === 400 && /stream/i.test(why)) { at.whole = true; return aiCall(at, prompt, ctl, onPart); } // a model that cannot stream: ask for the whole answer
                if (r.status === 404 || /model_not_found|decommissioned|does not exist/i.test(why)) { try { localStorage.removeItem("ai-groq-models"); } catch (e) { /* storage blocked */ } throw fail("model"); }
                if (r.status === 429) { const ra = +(r.headers && r.headers.get && r.headers.get("retry-after")) || 0; throw fail("limit", /per day|TPD|RPD|daily|quota/i.test(why) ? 3600000 : Math.min(600000, Math.max(30000, ra * 1000))); }
                if (!r.ok) throw fail("server");
                let t = "";
                if (at.p === "groq") t = String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "").trim();
                else t = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map((x) => x.text || "").join("").trim();
                if (!t) throw fail(j.promptFeedback && j.promptFeedback.blockReason ? "blocked" : "empty");
                return t;
            } finally { clearTimeout(timer); ctl.signal.removeEventListener("abort", onAbort); }
        }
        // Sends one message of the conversation open in the card. label is what shows as your message; task is what is asked.
        // o.k: the chip it came from. o.qid: a saved question with no answer, asked again. o.redo: {aId, ts, qTs, qid} asks
        // a saved answer again; the new one takes its place and only the messages before it are sent along
        async function aiRun(task, label, o) {
            o = o || {};
            if (!asking || aiDocBad) return;
            if (!aiAnyKey()) return aiSetup();
            const me = asking, cv = me.cv, cq = me.q;
            if (aiRuns[cv]) return;
            if (!aiDoc) await aiDocLoad();
            const c = convOf(cv), before = o.redo ? o.redo.qTs : o.qid ? (c.find((m) => m.id === o.qid) || { ts: Infinity }).ts : Infinity;
            const hist = [];
            let n = 0;
            for (const m of c.filter((x) => x.ts < before).reverse()) {
                const t = (m.r === "q" ? "Me: " : "You (tutor): ") + clip(m.t, 2000);
                if (n + t.length > 6000 && hist.length) break;
                hist.unshift(t); n += t.length;
            }
            const now = Date.now();
            let qid = o.redo ? o.redo.qid : o.qid || "", qts = now;
            if (!qid) {
                qid = aicId();
                const qm = { id: qid, ts: now, cv, cq: cq.slice(0, 1500), r: "q", t: label.slice(0, 4000), k: o.k || "" };
                aiDoc.m.push(qm);
                aiSaveMsgs((x) => { x.m.push(qm); });
            } else { const qm = c.find((m) => m.id === qid); if (qm) qts = qm.ts; }
            const run = aiRuns[cv] = { ctl: new AbortController(), qid, text: "", by: "", wait: "Thinking...", redo: o.redo || null };
            const here = () => asking === me && !ai.hidden;
            ai.querySelector(".ai-wait") && (ai.querySelector(".ai-wait").textContent = "");
            if (here()) { aiDraw(); const lv = ai.querySelector(".ai-live"); if (lv) lv.scrollIntoView({ block: "nearest", behavior: "instant" }); }
            const fromNote = me.af || (me.el && me.el.closest && me.el.closest(".hl-ai, .hl-cpop"));
            const pcx = me.hint && me.pctx ? `\nThe problem, as their page gives it:\n"""\n${me.pctx}\n"""\n` : "";
            // What they are studying (the interview question, its round, where on the page this is), so the answer fits that question
            const cxo = me.cx || ctxOf(me.el || (me.dg && me.dg.fig) || null);
            const cxt = cxo ? `\nWhat they are studying, from their page:\n\"\"\"\n${cxo.text}\n\"\"\"\nAnswer in the context of that interview question${cxo.round ? " and its " + cxo.round + " round" : ""}: what an interviewer there would expect, using the parts and terms of their answer.` : "";
            const seeing = cxo ? "" : ` They are reading "${pageTitle()}".`;
            const dgd = me.dg ? `\nThey are looking at a diagram on that page. Here it is as text (its boxes with their notes and groups, then its arrows with their labels):\n"""\n${me.dg.desc}\n"""\nKeep to what the diagram shows, and say so plainly when you add something it does not show.` : "";
            const part = me.dg ? partOfQ(cq, me.dg) : "";
            const prompt = me.dg && (cq === me.dg.q || part) ? `You are helping someone study.${seeing}${cxt}${dgd}\n\n`
                + (part ? `They picked one part of the diagram to ask about:\n\"\"\"\n${part}\n\"\"\"\nTalk about that part, in the setting of the whole diagram and the interview question.\n\n` : "")
                + (hist.length ? `Our conversation about the diagram so far:\n"""\n${hist.join("\n\n")}\n"""\n\nTheir new message: ${task}\nAnswer that, keeping to what they ask. Stay consistent with what you said before, unless it was wrong: then say so plainly and correct it.` : `Task: ${task}`)
                + `\nReply in plain language, up to about 250 words. Start with the idea in one or two sentences. Write steps as numbered lines like "1. ...". You may use **bold** for a key term and short bullet lists. No headings, no tables, and do not use dashes as punctuation.`
                : `You are helping someone study.${seeing}${cxt}${dgd}${me.el && me.el.closest && me.el.closest("pre, code") ? " The selection is from a code block." : ""}${fromNote ? " The selected text is from an AI note they saved earlier." : ""} Selected text:\n"""\n${cq}\n"""\n${pcx}\n`
                + (hist.length ? `Our conversation about it so far:\n"""\n${hist.join("\n\n")}\n"""\n\nTheir new message: ${task}\nAnswer that, keeping to what they ask. Stay consistent with what you said before, unless it was wrong: then say so plainly and correct it.` : `Task: ${task}`)
                + `\nReply in plain language, up to about 250 words. Start with the idea in one or two sentences. Where it helps, add a short concrete example, and write steps as numbered lines like "1. ...". Put any code in a fenced code block. You may use **bold** for a key term, short bullet lists and a small table when they help. No headings, and do not use dashes as punctuation.`;
            const r = await window.__aiStream(prompt, { signal: run.ctl.signal, onPart: (t, by) => { run.text = t; run.by = by; if (here()) liveSoon(); }, onStatus: (s) => { run.wait = s; if (here()) liveSoon(); } });
            delete aiRuns[cv];
            let msg = "", am = null;
            if (r.stop) { if (run.text.trim().length > 40) { r.text = aiClean(run.text) + "\n\n(stopped)"; r.by = run.by; } else { if (here()) aiDraw(); return; } }
            if (r.msg === "nokey" && !r.text) { if (here()) aiSetup(r.bad ? r.bad + " Paste a new one." : ""); return; }
            if (!r.text) msg = r.msg || "The AI could not answer. Try again soon.";
            else {
                if (r.cut) msg = r.msg || "";
                am = { id: aicId(), ts: o.redo ? o.redo.ts + 0.5 : qts + 1, cv, cq: cq.slice(0, 1500), r: "a", t: r.text.slice(0, 20000), by: r.by || "" };
                if (o.redo) aiDoc.m = aiDoc.m.filter((m) => m.id !== o.redo.aId);
                aiDoc.m.push(am);
                aiDoc.m.sort((a, b) => a.ts - b.ts);
                await aiSaveMsgs((x) => { if (o.redo) { const j = x.m.findIndex((m) => m.id === o.redo.aId); if (j >= 0) x.m[j] = { id: o.redo.aId, ts: Date.now(), del: 1 }; } x.m.push(am); });
            }
            if (here()) {
                aiDraw();
                const w = ai.querySelector(".ai-wait");
                if (w) w.textContent = msg;
                reposition();
                const mine = am && ai.querySelector('.ai-ans[data-id="' + am.id + '"]');
                if (mine) mine.scrollIntoView({ block: "nearest", behavior: "instant" });
            } else if (window.__toast) window.__toast(r.text ? "Ask AI finished an answer. It's saved in that chat (Chats in Ask AI)." : "Ask AI couldn't answer: " + msg);
        }
        ai.addEventListener("mousedown", (e) => { if (!e.target.closest("input, textarea, a, .ai-ans, .ai-q")) e.preventDefault(); }); // words in answers can be selected to ask about
        ai.addEventListener("keydown", (e) => { const t = e.target; if ((e.key === "Enter" || e.key === " ") && t && t.classList && t.classList.contains("ai-s")) { e.preventDefault(); t.click(); } });
        ai.addEventListener("click", (e) => {
            const kEl = e.target.closest("[data-k]");
            const dragged = kEl && (() => { const sel = window.getSelection && window.getSelection(); return !!(sel && !sel.isCollapsed && String(sel).trim() && sel.rangeCount && ai.contains(sel.getRangeAt(0).commonAncestorContainer)); })();
            if (kEl && asking && !dragged) { const k = kEl.dataset.k; aiPick.has(k) ? aiPick.delete(k) : aiPick.add(k); kEl.classList.toggle("is-on", aiPick.has(k)); kEl.setAttribute("aria-pressed", String(aiPick.has(k))); saveState(); return; }
            const b = e.target.closest("button");
            if (!b || !asking) return;
            if (b.dataset.c) { aiColor = +b.dataset.c; try { localStorage.setItem(AI_COLOR, String(aiColor)); } catch (x) { /* storage blocked */ } const top = ai.scrollTop; aiDraw(); ai.scrollTop = top; return; }
            const box2 = ai.querySelector("#ai-q"), typed = box2 ? box2.value.replace(/\s+$/, "").trim().slice(0, 1500) : "";
            const sent = () => { if (box2) box2.value = ""; };
            // Words picked to ask about go with the message (and then leave the box)
            const send = (task, label, o) => { const qt = asking.quote; if (!qt) return aiRun(task, label, o); asking.quote = ""; quoteDraw(); return aiRun(quoteTask(qt, task), "> " + qt + "\n" + label, o); };
            if (b.dataset.p) { // a chip: its task, with anything typed in the box sent along as context
                const TK = tasksNow(), p = b.dataset.p;
                if (!TK[p]) return;
                if (p === "code" && asking.hint && !window.confirm("Show a full solution? Trying a bit longer first usually sticks better.")) return;
                sent();
                return send(TK[p][1] + (typed ? "\nAlso, from me: " + typed : ""), TK[p][0] + (typed ? "\n" + typed : ""), { k: p });
            }
            const a = b.dataset.act;
            if (a === "own" && typed) { sent(); send(typed, typed, { k: "" }); }
            else if ((a === "asis" || a === "own") && asking.quote) { sent(); send("Explain this more, in the setting of what we are looking at.", "Explain this more", { k: "" }); }
            else if (a === "asis" || a === "own") { // Send with nothing typed asks as it is
                const TK = tasksNow(), p = Object.keys(TK)[0]; sent(); aiRun(TK[p][1] + (typed ? "\nAlso, from me: " + typed : ""), TK[p][0] + (typed ? "\n" + typed : ""), { k: p }); }
            else if (a === "unquote") { asking.quote = ""; quoteDraw(); }
            else if (a === "aquote") { const x = aiAns[+b.dataset.i]; if (x) setQuote(mdPlain(x.text)); }
            else if (a === "pquote") { const t = mdPlain(aiNote()); if (!t) return; aiPick = new Set(); const top = ai.scrollTop; aiDraw(); ai.scrollTop = top; setQuote(t); }
            else if (a === "apin") { const x = aiAns[+b.dataset.i]; if (x && !aiRuns[asking.cv]) pinAs(x.text, "AI" + (x.by ? " \u00b7 " + x.by : ""), b); }
            else if (a === "chatpin") {
                if (aiRuns[asking.cv]) return;
                const lines = convOf(asking.cv).map((m) => { if (m.r === "a") return m.t; const sq = splitQ(m.t); return (sq.quote ? "> " + sq.quote + "\n\n" : "") + "**Me:** " + sq.t.replace(/\n+/g, " "); });
                let all = lines.join("\n\n");
                if (all.length > 12000) all = all.slice(0, 11990).replace(/\s+\S*$/, "") + " ...";
                pinAs(all, "AI chat", b);
            }
            else if (a === "stop") { const run = aiRuns[asking.cv]; if (run) run.ctl.abort(); }
            else if (a === "again") { const qm = convOf(asking.cv).find((m) => m.id === b.dataset.id); if (qm) aiRun(taskOf(qm), qm.t, { qid: qm.id }); }
            else if (a === "retry") {
                const c = convOf(asking.cv), j = c.findIndex((m) => m.id === b.dataset.id), am = c[j], qm = j > 0 && c[j - 1].r === "q" ? c[j - 1] : null;
                if (!am || !qm || qm.k === "note") return;
                aiRun(taskOf(qm), qm.t, { redo: { aId: am.id, ts: am.ts, qTs: qm.ts, qid: qm.id } });
            }
            else if (a === "selall") aiPickAll(+b.dataset.i);
            else if (a === "acopy") { const x = aiAns[+b.dataset.i]; if (x) copyText(mdPlain(x.text), b); }
            else if (a === "clearchat") {
                if (!convOf(asking.cv).length || !window.confirm("Delete this chat? Its questions and answers can't be brought back. Notes you added to the page stay.")) return;
                const cv = asking.cv, now = Date.now();
                aiDoc.m = aiDoc.m.filter((m) => m.cv !== cv);
                aiPick = new Set();
                aiSaveMsgs((x) => { x.m = x.m.map((m) => (m.cv === cv && !m.del ? { id: m.id, ts: now, del: 1 } : m)); }).then(() => { if (asking && asking.cv === cv) aiDraw(); });
                aiDraw();
            }
            else if (a === "hist") { if (aiDoc) aiHist(); else aiDocLoad().then(() => { if (asking) aiHist(); }); }
            else if (a === "open") {
                const cv = b.dataset.cv, m = (aiDoc ? aiDoc.m : []).find((x) => !x.del && x.cv === cv && x.cq);
                if (!m) return;
                // the text it was about, found on the page again, so a note can still be added
                const tn = textNodes(box), at = tn.text.indexOf(m.cq);
                const dg = dgOfCv(cv) || [...dgs.values()].find((x) => partOfQ(m.cq, x)) || (m.cq.indexOf("Diagram: ") === 0 ? null : [...dgs.values()].find((x) => x.has(m.cq)) || null);
                asking = { q: m.cq, sel: at >= 0 && !dg ? { s: at, e: at + m.cq.length, tn } : null, el: null, rect: asking.rect, cv, af: "", dg };
                asking.part = dg ? partOfQ(m.cq, dg) : "";
                asking.cx = ctxOf(dg ? dg.fig : null);
                asking.canPaste = !dg && !!asking.sel;
                aiPick = new Set();
                openConv();
            }
            else if (a === "close") closeAi();
            else if (a === "savekey") { (async () => {
                const v = ai.querySelector("#ai-k").value.trim().replace(/^[A-Za-z_ ]*[=:]\s*/, "").replace(/^["'`]+|["'`]+$/g, "").trim(); // a pasted "name=key" line or a quoted key still works
                const prov = /^gsk_/.test(v) ? "groq" : "gemini";
                if (!(prov === "groq" ? /^gsk_[A-Za-z0-9]{20,120}$/ : /^[A-Za-z0-9_.\-]{20,200}$/).test(v)) return aiSetup(v ? "That does not look like a Groq or Gemini key. Paste only the key, with no spaces or quotes." : "Paste your key first.");
                if (!palKey) return aiSetup("Unlock the library first: the key is stored locked with it.");
                try { localStorage.setItem(AI_P[prov].store, await aiSeal(v)); aiMem[prov] = v; const c = coolRead(); Object.keys(c).forEach((k) => { if (k.indexOf(prov) === 0) delete c[k]; }); localStorage.setItem("ai-cool", JSON.stringify(c)); } catch (x) { return aiSetup("This browser would not save the key."); }
                if (asking.keysOnly) { closeAi(); if (window.__toast) window.__toast("Key saved."); window.dispatchEvent(new Event("ai-keys")); return; }
                openConv(); })(); }
            else if (a === "forget") { const prov = b.dataset.prov === "groq" ? "groq" : "gemini"; aiDrop(prov); aiSetup(aiAnyKey() ? AI_P[prov].name + " key removed." : "Key removed. Paste a new one to use Ask AI again."); }
            else if (a === "keys") aiSetup();
            else if (a === "back") { if (asking.keysOnly) closeAi(); else if (!aiAnyKey()) aiSetup(); else openConv(); }
            else if (a === "copy") copyText(mdPlain(aiNote()), b);
            else if (a === "tocm") {
                if (aiRuns[asking.cv] || !pinPart()) return;
                const by = (aiAns[aiAns.length - 1] && aiAns[aiAns.length - 1].by) || "";
                pinAs(aiNote(), "AI" + (by ? " \u00b7 " + by : ""), b);
            }
            else if (a === "todg") {
                if (aiRuns[asking.cv] || !asking.dg) return;
                // the note keeps the answer's Markdown (bold, lists, code): the diagram draws it formatted
                const note = aiNote().replace(/\n{3,}/g, "\n\n").trim();
                if (!note) return;
                const d = asking.dg, cut = note.length > 3000;
                let r = false;
                // from one part's chat: the note goes beside that part and names it
                try { r = d.add(cut ? note.slice(0, 2990).replace(/\s+\S*$/, "") + " ..." : note, aiColor, partOfQ(asking.q, d)); } catch (x) { r = false; }
                if (!r) { copyText(note, b); return window.__toast && window.__toast("The diagram is not on this page any more, so the answer was copied."); }
                closeAi();
                if (window.__toast) window.__toast(cut ? "Added to the diagram, shortened to fit. Drag it with Move to place it." : "Added to the diagram. Drag it with Move to place it, and rub it out or Undo to take it off.");
            }
            else if (a === "below" || a === "comment") {
                if (aiRuns[asking.cv]) return; // still writing
                const note = aiNote();
                if (!note) return;
                if (list.length >= 500) return window.__toast && window.__toast("Too many highlights and notes on this page.");
                // Asked from inside an AI note: the new note goes right after that note, as a box of its own
                const par = asking.af ? list.find((x) => x.id === asking.af) : null;
                if (asking.af && !par) { copyText(mdPlain(note), b); return window.__toast && window.__toast("That note was deleted, so the answer was copied."); }
                let h;
                if (par) {
                    h = { id: (Math.random().toString(36).slice(2) + "000000").slice(0, 8), q: par.q, pre: par.pre, suf: par.suf, note: note.slice(0, AI_NOTE_MAX), at: par.at, ts: Date.now(), c: aiColor, ai: 1, code: par.code, v: a === "comment" ? "c" : "b", sq: asking.q.slice(0, 600), af: par.id };
                } else {
                    const sel = asking.sel || (asking.el && codeAnchor(asking.el));
                    if (!sel) { copyText(mdPlain(note), b); return window.__toast && window.__toast("This part of the page can't hold a note, so the answer was copied."); }
                    const { s, e: end, tn } = sel;
                    const q = tn.text.slice(s, end);
                    if (!box.isConnected || locate(textNodes(box), { q, pre: tn.text.slice(Math.max(0, s - 40), s), suf: tn.text.slice(end, end + 40), at: s }) < 0) { copyText(mdPlain(note), b); return window.__toast && window.__toast("The text you asked about has changed on the page, so the answer was copied."); }
                    const viaCode = !asking.sel && !!(asking.el && asking.el.closest("pre, code"));
                    h = { id: (Math.random().toString(36).slice(2) + "000000").slice(0, 8), q, pre: tn.text.slice(Math.max(0, s - 40), s), suf: tn.text.slice(end, end + 40), note: note.slice(0, AI_NOTE_MAX), at: s, ts: Date.now(), c: aiColor, ai: 1, code: viaCode ? 1 : 0, v: a === "comment" ? "c" : "b", sq: viaCode || asking.q !== q ? asking.q.slice(0, 600) : "" };
                }
                list.push(h); list.sort((x, y) => x.at - y.at); persist();
                closeAi();
                window.getSelection().removeAllRanges();
                repaint(); drawLists();
                const blk = box.querySelector('.hl-ai[data-for="' + h.id + '"], .hl-cm[data-for="' + h.id + '"]');
                if (blk) { blk.scrollIntoView({ block: "nearest", behavior: "smooth" }); blk.classList.add("is-new"); setTimeout(() => blk.classList.remove("is-new"), 1600); }
                if (window.__toast) window.__toast(a === "comment" ? "Added as a comment. Tap the mark to read it." : par ? "Added as a new note right after your note. The chat is still saved." : "Added below the text. The chat is still saved.");
            }
        });
        ai.addEventListener("keydown", (e) => {
            if (e.key === "Escape") { e.stopPropagation(); closeAi(); }
            else if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("pre.ai-code")) { e.preventDefault(); e.target.click(); }
            else if (e.key === "Enter" && !e.shiftKey && e.target.id === "ai-q") { e.preventDefault(); ai.querySelector("[data-act=own]").click(); }
            else if (e.key === "Enter" && e.target.id === "ai-k") { e.preventDefault(); ai.querySelector("[data-act=savekey]").click(); }
        });
        // The card stays until you press the x (or Close, or Esc): a stray tap or a scroll never throws an answer away
        const onAiEsc = (e) => { if (e.key === "Escape" && !ai.hidden && !e.defaultPrevented) { e.preventDefault(); closeAi(); } };
        document.addEventListener("keydown", onAiEsc);

        // Clicking a highlight: its note, or remove it
        function openPop(id, draft) {
            const h = list.find((x) => x.id === id);
            const m = document.getElementById("hl-" + id);
            if (!h || (!m && !h.ai)) return;
            closeNote();
            popId = id;
            pop.classList.toggle("hl-pop--ai", !!h.ai);
            pop.innerHTML = `<p class="hl-pop__q">${esc(clip(h.sq || h.q, 180))}</p><label class="sr-only" for="hl-note">${h.ai ? "AI note" : "Note"}</label><textarea id="hl-note" rows="${h.ai ? 10 : 3}" maxlength="${h.ai ? AI_NOTE_MAX : 2000}" placeholder="${h.ai ? "The note. Markdown works: **bold**, lists, code blocks" : "Add a note (optional)"}">${esc(draft != null ? draft : h.note)}</textarea><div class="hl-pop__row"><button type="button" class="btn btn-primary" data-act="save">Save</button><button type="button" class="btn btn-ghost" data-act="copy">Copy</button><button type="button" class="btn btn-ghost" data-act="pin" title="Keep this note at the top of the screen">${h.pin ? "Unpin" : "Pin"}</button><button type="button" class="btn btn-ghost" data-act="card" title="Turn this into a flashcard">Make card</button><button type="button" class="btn btn-ghost hl-pop__del" data-act="del">Remove</button></div>`;
            pop.hidden = false;
            const anchor = m || box.querySelector('.hl-ai[data-for="' + id + '"], .hl-cm[data-for="' + id + '"]');
            place(pop, anchor ? anchor.getBoundingClientRect() : { left: innerWidth / 2, width: 0, top: 80, bottom: 80 }, true);
            pop.querySelector("textarea").focus({ preventScroll: true });
        }
        const closePop = () => { if (pop.hidden) return; pop.hidden = true; const m = document.getElementById("hl-" + popId); popId = ""; if (m) m.focus && m.focus({ preventScroll: true }); };
        pop.addEventListener("click", (e) => {
            const b = e.target.closest("button");
            if (!b) return;
            const h = list.find((x) => x.id === popId);
            if (!h) return closePop();
            if (b.dataset.act === "save") {
                const v = pop.querySelector("textarea").value.trim();
                const before = h.ai ? blockTexts(h) : null;
                if (h.ai && !v) { if (!window.confirm("The note is empty. Delete this AI note?")) return; list = list.filter((x) => x.id !== h.id); }
                else h.note = v.slice(0, h.ai ? AI_NOTE_MAX : 2000);
                persist(); repaint(); drawLists(); pop.hidden = true;
                if (before && list.includes(h)) remapInk(h.id, before, blockTexts(h));
            }
            else if (b.dataset.act === "del") { if (h.ai && !window.confirm("Delete this AI note?")) return; list = list.filter((x) => x.id !== h.id); persist(); repaint(); drawLists(); pop.hidden = true; }
            else if (b.dataset.act === "pin") { h.pin = h.pin ? 0 : 1; persist(); drawPins(); pop.hidden = true; if (window.__toast) window.__toast(h.pin ? "Pinned to the top." : "Unpinned."); }
            else if (b.dataset.act === "copy") copyText(h.q + (h.note ? "\n\nNote: " + h.note : ""), b);
            else if (b.dataset.act === "card") {
                const note = pop.querySelector("textarea").value.trim();
                pop.hidden = true;
                window.__cardEditor({ book: bookHere(), qt: note, at: h.q, ib: "a", where: pageTitle(), href: pageOf(path) + (pageOf(path) === path ? "#hl-" + h.id : "") });
            }
        });
        pop.addEventListener("keydown", (e) => {
            if (e.key === "Escape") { e.stopPropagation(); closePop(); }
            else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) pop.querySelector('[data-act="save"]').click();
        });
        const onBoxClick = (e) => {
            const cm = e.target.closest(".hl-cm");
            if (cm && box.contains(cm)) { e.preventDefault(); e.stopPropagation(); openNote(cm.dataset.for, cm); return; }
            const ba = e.target.closest(".hl-ai");
            if (ba && box.contains(ba) && ba.classList.contains("is-editing")) { edClick(e); return; }
            if (ba && box.contains(ba)) { const nb = e.target.closest("[data-n]"); if (nb) { e.preventDefault(); noteAct(nb, ba.dataset.for); } return; } // the note's text can be selected and read; only its buttons act
            const m = e.target.closest("mark.hl");
            if (!m || !box.contains(m) || m.classList.contains("hl--ai") || m.closest("a[href], summary")) return; // a link or a question opens as usual; an AI note opens from the note
            const sel = window.getSelection();
            if (sel && !sel.isCollapsed) return;
            openPop(m.dataset.hl);
        };
        box.addEventListener("click", onBoxClick);
        // An AI comment: the mark opens it in a pop-up with the whole answer
        const cpop = document.createElement("div");
        cpop.className = "hl-cpop";
        cpop.hidden = true;
        cpop.setAttribute("role", "dialog");
        cpop.setAttribute("aria-label", "AI comment");
        document.body.appendChild(cpop);
        let cpopId = "", cpopFrom = null;
        function openNote(id, from) {
            const h = list.find((x) => x.id === id);
            if (!h || !h.ai) return;
            if (ed && ed.pop) ed = null; // another comment opens in the pop-up: an unsaved edit there ends
            pop.hidden = true;
            cpopId = id; cpopFrom = from || null;
            cpop.className = "hl-cpop" + (h.c ? " hl-ai--c" + h.c : "");
            cpop.innerHTML = '<button type="button" class="hl-cpop__x" data-n="close" aria-label="Close">&times;</button><div class="hl-cpop__in"></div>';
            aiNoteFill(cpop.querySelector(".hl-cpop__in"), h, true);
            if (miss.includes(id)) { const w = document.createElement("p"); w.className = "hl-cpop__miss"; w.textContent = "The text this note was on has changed, so it isn't shown on the page. You can still copy, edit or delete it."; cpop.querySelector(".hl-cpop__in").prepend(w); }
            cpop.hidden = false;
            placeNote();
            if (from) from.setAttribute("aria-expanded", "true");
            box.querySelectorAll('mark.hl[data-hl="' + id + '"]').forEach((x) => { x.classList.remove("is-flash"); void x.offsetWidth; x.classList.add("is-flash"); }); // which sentence it is about
            cpop.querySelector(".hl-cpop__x").focus({ preventScroll: true });
        }
        function placeNote() {
            const from = cpopFrom, r = from && from.isConnected ? from.getBoundingClientRect() : { left: innerWidth / 2, width: 0, top: 80, bottom: 80 };
            if (coarse() && innerWidth < 720) { cpop.classList.add("is-sheet"); cpop.style.left = ""; cpop.style.top = ""; } else { cpop.classList.remove("is-sheet"); place(cpop, r, true); }
        }
        function closeNote(back) {
            if (ed && ed.pop) ed = null; // an edit in the pop-up ends with it, unsaved
            if (cpop.hidden) return;
            cpop.hidden = true;
            if (cpopFrom) { cpopFrom.setAttribute("aria-expanded", "false"); if (back && cpopFrom.isConnected) cpopFrom.focus({ preventScroll: true }); }
            cpopId = ""; cpopFrom = null;
        }
        // The buttons on a note, on the page or in the pop-up
        function noteAct(btn, id) {
            const h = list.find((x) => x.id === id);
            const n = btn.dataset.n;
            if (n === "close") return closeNote(true);
            if (n === "more") { // open or fold this note's buttons
                const host = btn.closest(".hl-ai, .hl-cpop__in"), bar = host && host.querySelector(".hl-ai__bar");
                if (!bar) return;
                const on = bar.hidden;
                bar.hidden = !on; host.classList.toggle("is-open", on); btn.setAttribute("aria-expanded", on ? "true" : "false");
                return;
            }
            if (!h) return closeNote();
            if (n === "rm") { // Read more / Show less on a long note
                const host = btn.closest(".hl-ai");
                if (!host) return;
                const open = btn.getAttribute("aria-expanded") !== "true";
                host.querySelectorAll(".hl-ai__part--more").forEach((x) => { x.hidden = !open; });
                host.classList.toggle("is-folded", !open);
                btn.setAttribute("aria-expanded", open ? "true" : "false");
                const k = +btn.dataset.more || 0;
                btn.textContent = open ? "Show less" : "Read more (" + k + (k === 1 ? " more part)" : " more parts)");
                aiOpenSet(id, open);
                if (!open && host.getBoundingClientRect().top < 0) host.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
                return;
            }
            if (n === "cp") { const t = aiPartCopy(btn); if (t) copyIcon(t, btn); }
            else if (n === "all") copyText(aiAllCopy(h), btn);
            else if (n === "edit") edStart(id, btn.closest(".hl-ai, .hl-cpop__in"));
            else if (n === "chat") { // the chat about this note's text, started from the note itself if there is none yet
                const from = box.querySelector('.hl-ai[data-for="' + id + '"], .hl-cm[data-for="' + id + '"]');
                closeNote();
                const tn = textNodes(box), i = locate(tn, h);
                askAi(i >= 0 ? { s: i, e: i + h.q.length, tn } : null, from ? rectOf(from) : { left: innerWidth / 2, width: 0, top: 80, bottom: 80 }, h.sq || h.q, null, { seed: h });
            }
            else if (n === "swap") {
                h.v = h.v === "c" ? "b" : "c";
                persist(); closeNote(); repaint(); drawLists();
                const el = box.querySelector('.hl-ai[data-for="' + id + '"], .hl-cm[data-for="' + id + '"]');
                if (el) { el.scrollIntoView({ block: "nearest", behavior: "smooth" }); el.classList.add("is-new"); setTimeout(() => el.classList.remove("is-new"), 1600); }
                if (window.__toast) window.__toast(h.v === "c" ? "Now a comment. Tap the mark to read it." : "Now shown below the text.");
            }
            else if (n === "del") {
                if (!window.confirm("Delete this AI note?")) return;
                list = list.filter((x) => x.id !== id); persist(); closeNote(); repaint(); drawLists();
                if (window.__toast) window.__toast("Note deleted.");
            }
        }
        // ── Edit: take out the parts of an AI note you don't want ──
        // Edit turns the note into its parts: each paragraph, list item, table row and line of code. Tap one to take it out
        // (it is struck through and can be tapped again to keep it), then Save. A list item takes its sub-items with it, a
        // table's header row takes the whole table, and a code block's "Take out all" takes all its lines. Nothing changes
        // until Save, Cancel leaves the note as it was, Save offers Undo, and taking out every part asks before deleting the
        // note. "Edit as text" opens the Markdown with the parts already taken out. One note is edited at a time. If the page
        // is drawn again meanwhile (a change from another tab or device), the edit carries on while the note is unchanged.
        const NOTE_BLK = "p, li, pre, blockquote, table, figure"; // the blocks the pen anchors writing to (BLOCK in __ink)
        const blockTexts = (h) => { const el = document.createElement("aside"); aiNoteFill(el, h); return [...el.querySelectorAll(NOTE_BLK)].map((b) => b.textContent); };
        // Writing on a note is kept beside its blocks by their place in the note; after a change, tell the pen where each block went
        function remapInk(id, before, after) {
            const n = before.length, m = after.length;
            if (n * m > 250000) return;
            const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
            for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = before[i] === after[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
            const map = new Array(n).fill(-1);
            for (let i = 0, j = 0; i < n && j < m;) { if (before[i] === after[j]) map[i++] = j++; else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
            if (n === m && map.every((v, k) => v === k)) return;
            document.dispatchEvent(new CustomEvent("hl-note-moved", { detail: { id, map } }));
        }
        const edHost = () => ed && (ed.pop ? (!cpop.hidden && cpopId === ed.id ? cpop.querySelector(".hl-cpop__in") : null) : box.querySelector('.hl-ai[data-for="' + ed.id + '"], .hl-ai[data-ed="' + ed.id + '"]'));
        function edStart(id, host) {
            const h = list.find((x) => x.id === id);
            if (!h || !h.ai || !host) return;
            if (ed && ed.id === id) return;
            if (ed) edEnd();
            const units = mdUnits(h.note), kids = new Map();
            units.forEach((u, i) => {
                if (u.k !== "li") return;
                const c = [];
                for (let j = i + 1; j < units.length; j++) { const v = units[j]; if (v.k === "gap") continue; if (v.k === "li" && v.depth > u.depth) c.push(j); else break; }
                if (c.length) kids.set(i, c);
            });
            ed = { id, note: h.note, units, kids, gone: new Set(), pop: !!host.closest(".hl-cpop") };
            edDraw();
            const first = edHost() && edHost().querySelector("[data-i]");
            if (first) first.focus({ preventScroll: true });
            const el = edHost();
            if (el && !ed.pop) el.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
        }
        function edDraw() {
            const h = ed && list.find((x) => x.id === ed.id), host = edHost();
            if (!h || !host) { ed = null; return; }
            if (!ed.pop) { host.removeAttribute("data-for"); host.dataset.ed = ed.id; } // the pen leaves writing on this note where it is while it is edited
            host.classList.add("is-editing");
            host.classList.remove("is-open", "is-folded");
            host.textContent = "";
            const head = document.createElement("p");
            head.className = "hl-ai__h";
            head.textContent = clip((h.sq || h.q).replace(/\s+/g, " ").trim(), 280);
            host.appendChild(head);
            const w = document.createElement("div");
            w.className = "hl-ed";
            w.setAttribute("role", "group");
            w.setAttribute("aria-label", "Take out parts of this note");
            const tip = document.createElement("p");
            tip.className = "hl-ed__tip";
            tip.textContent = "Tap a part to take it out. Tap it again to keep it.";
            w.appendChild(tip);
            const lst = document.createElement("div");
            lst.className = "hl-ed__list";
            const unit = (tag, i) => { const el = document.createElement(tag); el.className = "hl-ed__u"; el.dataset.i = i; el.tabIndex = 0; el.setAttribute("role", "button"); return el; };
            const mark = () => { const x = document.createElement("span"); x.className = "hl-ed__x"; x.setAttribute("aria-hidden", "true"); return x; };
            let code = null, tbl = null;
            ed.units.forEach((u, i) => {
                if (u.k === "fence") {
                    if (code && code.g === u.grp) { code = null; return; }
                    const box2 = document.createElement("div");
                    box2.className = "hl-ed__code";
                    const ch = document.createElement("div");
                    ch.className = "hl-ed__ch";
                    const nm = document.createElement("span");
                    nm.textContent = u.lang ? "Code (" + u.lang.slice(0, 20) + ")" : "Code";
                    const all = document.createElement("button");
                    all.type = "button";
                    all.className = "hl-ed__all";
                    all.dataset.g = u.grp;
                    all.textContent = "Take out all";
                    ch.append(nm, all);
                    const lines = document.createElement("div");
                    lines.className = "hl-ed__lines";
                    box2.append(ch, lines);
                    lst.appendChild(box2);
                    code = { g: u.grp, lines, all };
                    return;
                }
                if (u.k === "cl") {
                    if (!code) return;
                    if (u.fixed) { const sp = document.createElement("div"); sp.className = "hl-ed__blank"; code.lines.appendChild(sp); return; }
                    const el = unit("div", i);
                    el.classList.add("hl-ed__cl");
                    const c = document.createElement("code");
                    c.textContent = u.raw.replace(/\t/g, "    ");
                    el.append(c, mark());
                    code.lines.appendChild(el);
                    return;
                }
                if (u.k === "th" || u.k === "tr") {
                    if (u.k === "th") {
                        const wr = document.createElement("div");
                        wr.className = "md-tw hl-ed__tbl";
                        tbl = document.createElement("table");
                        wr.appendChild(tbl);
                        lst.appendChild(wr);
                    }
                    if (!tbl) return;
                    const tr = unit("tr", i);
                    mdCells(u.raw).forEach((cell) => tr.appendChild(mdInline(document.createElement(u.k === "th" ? "th" : "td"), cell)));
                    const x = document.createElement(u.k === "th" ? "th" : "td");
                    x.className = "hl-ed__xc";
                    x.appendChild(mark());
                    tr.appendChild(x);
                    if (u.k === "th") tr.title = "Takes out the whole table";
                    tbl.appendChild(tr);
                    return;
                }
                if (u.fixed) return;
                tbl = null;
                const el = unit("div", i);
                const c = document.createElement("div");
                c.className = "hl-ed__c";
                mdRender(c, u.raw);
                el.append(c, mark());
                if (u.k === "li" && u.depth) el.style.marginLeft = (u.depth * 1.2) + "em";
                lst.appendChild(el);
            });
            w.appendChild(lst);
            const bar = document.createElement("div");
            bar.className = "hl-ed__bar";
            bar.innerHTML = '<span class="hl-ed__n" aria-live="polite"></span><span class="hl-ed__btns"><button type="button" class="btn btn-ghost" data-e="text">Edit as text</button><button type="button" class="btn btn-ghost" data-e="cancel">Cancel</button><button type="button" class="btn btn-primary" data-e="save">Save</button></span>';
            w.appendChild(bar);
            host.appendChild(w);
            edMark();
        }
        // Show what is taken out, and how many
        function edMark() {
            const host = edHost();
            if (!host) return;
            host.querySelectorAll("[data-i]").forEach((el) => { const g = ed.gone.has(+el.dataset.i); el.classList.toggle("is-gone", g); el.setAttribute("aria-pressed", g ? "true" : "false"); el.setAttribute("aria-label", (g ? "Taken out: " : "") + el.textContent.trim().slice(0, 120) + (g ? ". Tap to keep it." : ". Tap to take it out.")); });
            host.querySelectorAll("[data-g]").forEach((b) => { const ix = ed.units.map((u, i) => (u.grp === +b.dataset.g && u.k === "cl" && !u.fixed ? i : -1)).filter((i) => i >= 0); const all = ix.length && ix.every((i) => ed.gone.has(i)); b.textContent = all ? "Keep all" : "Take out all"; b.closest(".hl-ed__code").classList.toggle("is-gone", !!all); });
            const n = ed.gone.size, left = mdKeep(ed.units, ed.gone);
            const t = host.querySelector(".hl-ed__n");
            if (t) t.textContent = !n ? "Nothing taken out yet" : !left ? "Every part taken out. Save deletes the note." : n + (n === 1 ? " part" : " parts") + " taken out";
            host.classList.toggle("is-empty", !!n && !left);
        }
        function edToggle(i) {
            const u = ed.units[i];
            if (!u || u.fixed) return;
            const on = !ed.gone.has(i), ix = [i].concat(ed.kids.get(i) || []);
            if (u.k === "th") ed.units.forEach((v, j) => { if (v.grp === u.grp && !v.fixed) ix.push(j); });
            ix.forEach((j) => (on ? ed.gone.add(j) : ed.gone.delete(j)));
            if (!on && u.k === "tr") ed.units.forEach((v, j) => { if (v.grp === u.grp && v.k === "th") ed.gone.delete(j); }); // a row kept brings its table back
            edMark();
        }
        function edClick(e) {
            const t = e.target.closest("[data-e], [data-g], [data-i]");
            if (!ed || !t) return;
            const host = edHost();
            if (!host || !host.contains(t)) return;
            e.preventDefault();
            if (t.dataset.e === "save") return edSave();
            if (t.dataset.e === "cancel") return edEnd(true);
            if (t.dataset.e === "text") { const id = ed.id, draft = mdKeep(ed.units, ed.gone); edEnd(); openPop(id, draft); return; }
            const sel = window.getSelection();
            if (sel && !sel.isCollapsed && host.contains(sel.anchorNode)) return; // selecting words to copy, not a tap
            if (t.dataset.g) { const g = +t.dataset.g, ix = ed.units.map((u, i) => (u.grp === g && u.k === "cl" && !u.fixed ? i : -1)).filter((i) => i >= 0), all = ix.every((i) => ed.gone.has(i)); ix.forEach((i) => (all ? ed.gone.delete(i) : ed.gone.add(i))); edMark(); return; }
            edToggle(+t.dataset.i);
        }
        // Keys while editing: Enter or Space takes a part out or keeps it, Ctrl+Enter saves, Escape cancels
        function edKey(e) {
            if (!ed || !e.target.closest || !e.target.closest(".is-editing")) return false;
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); edEnd(true); return true; }
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); edSave(); return true; }
            const u = e.target.closest("[data-i]");
            if (u && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); edToggle(+u.dataset.i); return true; }
            return false;
        }
        // Leave edit mode; back: the note is drawn as it was (Cancel)
        function edEnd(back) {
            if (!ed) return;
            const host = edHost(), h = list.find((x) => x.id === ed.id), id = ed.id, wasPop = ed.pop;
            ed = null;
            if (!host || !h) return;
            host.classList.remove("is-editing", "is-empty");
            if (!wasPop) { delete host.dataset.ed; host.dataset.for = id; }
            aiNoteFill(host, h, wasPop);
            if (wasPop && miss.includes(id)) { const m = document.createElement("p"); m.className = "hl-cpop__miss"; m.textContent = "The text this note was on has changed, so it isn't shown on the page. You can still copy, edit or delete it."; host.prepend(m); }
            if (back) { const more = host.querySelector(".hl-ai__more"); if (more) more.focus({ preventScroll: true }); }
        }
        function edSave() {
            if (!ed) return;
            const h = list.find((x) => x.id === ed.id);
            if (!h) { ed = null; return; }
            const left = mdKeep(ed.units, ed.gone), n = ed.gone.size, id = ed.id, wasPop = ed.pop;
            if (!n || left === h.note.trim()) return edEnd(true);
            if (!left) {
                if (!window.confirm("You took out every part. Delete this AI note?")) return;
                ed = null;
                list = list.filter((x) => x !== h); persist();
                if (wasPop) closeNote();
                repaint(); drawLists();
                if (window.__toast) window.__toast("Note deleted.", "Undo", () => { if (list.some((x) => x.id === h.id)) return; list.push(h); list.sort((a, c) => a.at - c.at); persist(); repaint(); drawLists(); });
                return;
            }
            const before = blockTexts(h), old = h.note;
            h.note = left.slice(0, AI_NOTE_MAX);
            ed = null;
            persist(); repaint(); drawLists();
            if (wasPop && cpopId === id) { const at = cpopFrom; aiNoteFill(cpop.querySelector(".hl-cpop__in"), h, true); cpopFrom = at; }
            remapInk(id, before, blockTexts(h));
            if (window.__toast) window.__toast("Took out " + n + (n === 1 ? " part." : " parts."), "Undo", () => {
                const x = list.find((y) => y.id === id);
                if (!x || x.note !== h.note) return;
                const b = blockTexts(x);
                x.note = old; persist(); repaint(); drawLists();
                if (!cpop.hidden && cpopId === id) aiNoteFill(cpop.querySelector(".hl-cpop__in"), x, true);
                remapInk(id, b, blockTexts(x));
            });
        }
        // After the page is drawn again: carry on editing the same note, or stop if it changed or went
        function reEdit() {
            if (!ed || ed.pop) return;
            const h = list.find((x) => x.id === ed.id);
            if (!h || h.note !== ed.note) { const had = ed.gone.size; ed = null; if (had && window.__toast) window.__toast(h ? "This note changed in another tab or on another device, so your edit was stopped." : "This note was deleted, so your edit was stopped."); return; }
            edDraw();
        }
        // A copy button that shows a tick for a moment (it has an icon, not a word)
        const copyIcon = (text, btn) => {
            if (!navigator.clipboard || !window.isSecureContext) return;
            navigator.clipboard.writeText(text).then(() => { btn.classList.add("is-copied"); btn.setAttribute("aria-label", "Copied"); setTimeout(() => { btn.classList.remove("is-copied"); btn.setAttribute("aria-label", "Copy this part"); }, 1200); }, () => {});
        };
        cpop.addEventListener("click", (e) => { if (ed && ed.pop && e.target.closest(".is-editing")) return edClick(e); const nb = e.target.closest("[data-n]"); if (nb && cpopId) noteAct(nb, cpopId); });
        cpop.addEventListener("keydown", (e) => { if (edKey(e)) return; if (e.key === "Escape") { e.stopPropagation(); closeNote(true); } });
        box.addEventListener("keydown", (e) => { if (edKey(e)) return; if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("hl-cm")) { e.preventDefault(); e.target.click(); } });
        const onDown = (e) => {
            if (!pop.hidden && !pop.contains(e.target) && !e.target.closest("mark.hl")) pop.hidden = true;
            if (!cpop.hidden && !cpop.contains(e.target) && !e.target.closest(".hl-cm, .st-toast") && !(ed && ed.pop)) closeNote(); // a note being edited stays open until Save or Cancel
        };
        document.addEventListener("mousedown", onDown);
        const onResize = () => { hideTool(); pop.hidden = true; if (ed && ed.pop && !cpop.hidden) placeNote(); else closeNote(); if (!ai.hidden) reposition(); }; // turning the tablet keeps an edit going
        const onNoteEsc = (e) => { if (e.key === "Escape" && !cpop.hidden && !e.defaultPrevented && !(ed && ed.pop)) { e.preventDefault(); closeNote(true); } };
        document.addEventListener("keydown", onNoteEsc);
        window.addEventListener("resize", onResize);
        // Highlighting in another tab: pick it up, so neither tab overwrites the other
        const onStore = (e) => {
            if (!box.isConnected) return window.removeEventListener("storage", onStore);
            if (e.key !== hlKey(path)) return;
            hlRead(path).then((l) => { if (!box.isConnected) return; list = l; repaint(); drawLists(); });
        };
        window.addEventListener("storage", onStore);
        // Also run when the library is locked: the decrypted API keys leave memory, and a later unlock starts with fresh listeners
        function cleanup() {
            lockHooks.delete(cleanup);
            pins.remove();
            document.removeEventListener("selectionchange", onSel);
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onAiEsc);
            document.removeEventListener("keydown", onNoteEsc);
            window.removeEventListener("resize", onResize);
            window.removeEventListener("storage", onStore);
            offChatWatch();
            closeAi();
            Object.keys(aiRuns).forEach((k) => { aiRuns[k].ctl.abort(); delete aiRuns[k]; });
            aiMem.groq = ""; aiMem.gemini = "";
            tool.remove();
            pop.remove();
            cpop.remove();
            ai.remove();
        }
        lockHooks.add(cleanup);
        drawLists();
        hlRead(path).then((l) => {
            if (!box.isConnected) return;
            list = l;
            repaint();
            drawLists();
            const m = location.hash.match(/^#hl-([a-z0-9]{4,16})$/);
            if (m) setTimeout(() => go(m[1]), 50);
        });
        // Ask AI about one whole block (a paragraph, a heading) as if it were selected: a button can open the chat,
        // and an answer saved from it lands as a note under that block
        const ask = (blk) => {
            if (!blk || !box.contains(blk)) return;
            const rg = document.createRange();
            rg.selectNodeContents(blk);
            const tn = textNodes(box);
            const s = offsetOf(tn, rg.startContainer, rg.startOffset), e = offsetOf(tn, rg.endContainer, rg.endOffset);
            const rect = blk.getBoundingClientRect();
            if (s < 0 || e <= s || !tn.text.slice(s, e).trim()) return askAi(null, rect, blk.textContent, blk);
            const q = tn.text.slice(s, e);
            askAi({ s: s + (q.length - q.trimStart().length), e: e - (q.length - q.trimEnd().length), tn }, rect, q);
        };
        // A diagram Ask AI can talk about (the question bank calls this for each one): desc is the diagram as text, add(text,
        // colour 1 to 5) puts picked words on it and says whether it could. The answer's open() starts the chat about it
        const diagram = (fig, info) => {
            if (!fig || !info || !info.desc) return null;
            const title = String(info.title || "Diagram").replace(/\s+/g, " ").trim().slice(0, 200);
            let q = "Diagram: " + title;
            const taken = new Set([...dgs.entries()].filter(([f]) => f !== fig).map(([, x]) => x.q));
            for (let k = 2; taken.has(q); k++) q = "Diagram: " + title + " (" + k + ")"; // two diagrams with one title keep their own chats
            const d = { q, cv: aicCv(q), fig, desc: String(info.desc).slice(0, 3000), title, add: (t, c, pt) => (fig.isConnected ? info.add(t, c, pt) : false), has: (t) => t && fig.textContent.indexOf(t.slice(0, 40)) >= 0 };
            // info.comment(part, text, colour, by): keeps words as a comment on one part; says whether it could
            if (typeof info.comment === "function") d.comment = (p, t, c, by) => (fig.isConnected ? info.comment(p, t, c, by) : false);
            dgs.set(fig, d);
            const lens = () => { const c = ctxOf(fig); return lensOf(c ? c.round : ""); };
            return {
                open: (quote) => askAi(null, fig.getBoundingClientRect(), q, fig, { dg: d, quote: quote || "" }),
                // One part (its line, like "Box: Cache (Redis)" or "Arrow: API -> Cache: read"): its own chat, the whole
                // diagram and the question still sent. run: a quick ask from partTasks() to send at once
                // quote: words (from a comment or an answer) to ask a follow-up about, shown over the box until it is sent
                part: (line, rect, run, quote) => { const p = String(line || "").replace(/\s+/g, " ").trim().slice(0, 300); if (!p) return; askAi(null, rect || fig.getBoundingClientRect(), q + PART_SEP + p, fig, { dg: d, run: run || "", quote: quote || "" }); },
                partTasks: () => { const T = dgpTasks(lens()); return Object.keys(T).map((k) => [k, T[k][0]]); },
                // One part's saved chat, oldest first, for its card (line "" or "Whole diagram": the chat about the whole diagram).
                // A question asked with a chip shows the chip's name; a quote asked about rides on it as quote
                chat: async (line) => {
                    const p = String(line || "").replace(/\s+/g, " ").trim().slice(0, 300), whole = !p || p === "Whole diagram";
                    const doc = await chatNow(), cv = aicCv(whole ? q : q + PART_SEP + p);
                    if (!doc) return null;
                    const T = whole ? dgTasks(lens()) : dgpTasks(lens());
                    return doc.m.filter((m) => !m.del && m.cv === cv).sort((a, b) => a.ts - b.ts).map((m) => {
                        const sq = m.r === "q" ? splitQ(m.t) : { quote: "", t: m.t };
                        const lines = sq.t.split("\n"), task = m.r === "q" && m.k && T[m.k] ? T[m.k][0] : "";
                        return { id: m.id, ts: m.ts, r: m.r, t: task ? task + (lines.length > 1 && lines[0] === task ? "\n" + lines.slice(1).join("\n") : "") : sq.t, quote: sq.quote, by: m.by || "", task };
                    });
                },
                // How many answers each part's chat holds: {line: n}, the whole diagram's under "Whole diagram"
                chatCounts: async () => {
                    const doc = await chatNow(), out = {};
                    if (!doc) return out;
                    const partOf = new Map([[d.cv, "Whole diagram"]]); // a conversation's part, from any of its messages that keeps the asked text
                    doc.m.forEach((m) => { if (!m.del && m.cq && !partOf.has(m.cv)) { const part = partOfQ(m.cq, d); if (part && aicCv(q + PART_SEP + part) === m.cv) partOf.set(m.cv, part); } });
                    doc.m.forEach((m) => { const part = !m.del && m.r === "a" && partOf.get(m.cv); if (part) out[part] = (out[part] || 0) + 1; });
                    return out;
                },
            };
        };
        return { count: () => list.length, go, cleanup, ask, diagram };
    };

    // ── Command palette: Ctrl/Cmd+K on any unlocked page ──
    // The library page is fetched and decrypted with the key already in
    // memory (same password group only). Nothing is stored.
    let palKey = null, palSalt = "", palData = null, pal = null, palPrev = null, palOlder = null;
    const lockHooks = new Set(); // page tools that must forget what they decrypted when the library is locked
    const preLock = new Set(); // called with the key just before it is dropped, to save what is still pending
    // Once a day, on unlock, ask the browser to keep this site's data even when the device runs low on space.
    // Chrome answers without a prompt (it says yes for an installed app or a site used often); the Data dialog shows the result
    const keepSafe = () => {
        try {
            const S = navigator.storage;
            if (!S || !S.persist || !S.persisted) return;
            const day = new Date().toDateString();
            if (localStorage.getItem("persist-ask") === day) return;
            localStorage.setItem("persist-ask", day);
            S.persisted().then((ok) => (ok ? true : S.persist())).catch(() => {});
        } catch (e) { /* storage blocked */ }
    };
    window.__studyUnlocked = (key, salt, older) => { if (window.__calSeen) window.__calSeen(); if (salt !== palSalt) palData = null; palKey = key; palSalt = salt; palOlder = typeof older === "function" ? older : null; keepSafe(); try { window.dispatchEvent(new Event("sync-state")); } catch (e) { /* old browser */ } if (window.__sync) setTimeout(() => window.__sync.state().then((s) => { if (s.ready && palKey === key) window.__sync.now().catch(() => {}); }), 1500); };
    window.__studyLocked = () => { const was = palKey; [...preLock].forEach((f) => { try { f(was); } catch (e) { /* already gone */ } }); palKey = null; palData = null; palSalt = ""; palOlder = null; closePal(); [...lockHooks].forEach((f) => { try { f(); } catch (e) { /* already gone */ } }); };
    window.__paletteReady = () => !!palKey;
    const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    function libData() {
        if (palData) return palData;
        const salt = palSalt, key = palKey;
        palData = (async () => {
            const r = await fetch("/locked/", { credentials: "same-origin" });
            const m = (await r.text()).match(/data-locked-payload>([^<]*)</);
            const p = m && JSON.parse(m[1]);
            if (!p || p.s !== salt || !key) return null;
            const plain = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(p.iv) }, key, b64(p.ct)));
            const j = plain.match(/<script type="application\/json" data-library>([\s\S]*?)<\/script>/);
            const d = j && JSON.parse(j[1]);
            if (d) Object.defineProperty(d, "_iv", { value: p.iv }); // changes on every rebuild: tells a search index that is out of date
            return d && Array.isArray(d.notebooks) ? d : null;
        })().catch(() => null).then((d) => { if (!d && palSalt === salt) palData = null; return d; });
        return palData;
    }
    // ── Search everything: the text of every book and notebook, searched on this device ──
    // The index is a list of sections [url, title, where, text]. It comes from /locked/search-index.bin, which
    // scripts/protect.cjs writes with the library (gzip, then AES-GCM with the library key, so it is as private as the pages),
    // or, when that file is missing or older than the library, it is built here once by opening every page, and kept in
    // Cache Storage ("search-v1"), encrypted the same way. Either is used only while it matches the library (its "lib" is the
    // library payload's iv, which changes on every rebuild), so results are never from an older version.
    // Searching is a plain scan of the lower-cased text: about 4 ms for 17 MB on a laptop, so no word index is needed.
    const S_CACHE = "search-v1", S_KEY = "/locked/__search-index";
    let sIdx = null, sBuild = null;
    const gz = typeof CompressionStream === "function" && typeof DecompressionStream === "function";
    const streamBytes = async (bytes, T) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new T("gzip"))).arrayBuffer());
    const toB64s = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
    async function sOpen(p, key, salt, lib) {
        if (!p || p.s !== salt || !p.iv || !p.ct) return null;
        if (p.z && !gz) return null;
        let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(p.iv) }, key, b64(p.ct)));
        if (p.z) bytes = await streamBytes(bytes, DecompressionStream);
        const j = JSON.parse(new TextDecoder().decode(bytes));
        if (!j || j.lib !== lib || !Array.isArray(j.docs)) return null;
        return j;
    }
    const sPrep = (j, from) => ({ from, built: j.built || "", docs: j.docs.filter((d) => Array.isArray(d) && typeof d[0] === "string" && d[0].indexOf("/locked/") === 0).map((d) => ({ u: d[0], t: String(d[1] || ""), w: String(d[2] || ""), x: String(d[3] || ""), l: (String(d[1] || "") + "\n" + String(d[3] || "")).toLowerCase() })) });
    // The index for the library as it is now, or null when it has to be built
    async function searchIndex() {
        if (sIdx) return sIdx;
        const key = palKey, salt = palSalt, lib = await libData();
        if (!lib || !key) return null;
        const now = () => palKey === key;
        try {
            const r = await fetch("/locked/search-index.bin", { credentials: "same-origin", cache: "no-cache" });
            if (r.ok) { const j = await sOpen(await r.json(), key, salt, lib._iv); if (j && now()) return (sIdx = sPrep(j, "site")); }
        } catch (e) { /* not there yet, or offline with no copy */ }
        try {
            const c = await caches.open(S_CACHE), hit = await c.match(S_KEY);
            if (hit) { const j = await sOpen(await hit.json(), key, salt, lib._iv); if (j && now()) return (sIdx = sPrep(j, "device")); }
        } catch (e) { /* no Cache Storage, or a copy from another password */ }
        return null;
    }
    // Sections of one decrypted page: split at each h1 to h3, scripts, styles and pictures left out
    function sSections(html, url, where) {
        const doc = new DOMParser().parseFromString("<body>" + html + "</body>", "text/html");
        doc.querySelectorAll("script, style, svg, img, video, .heading-anchor, template").forEach((x) => x.remove());
        const out = [];
        let cur = { u: url, t: where, x: [] }, hi = 0;
        const used = new Set();
        // The ids the page gives its headings when it opens (h1 to h4 counted), so a result lands on its section
        const idFor = (h) => { let id = h.id || h.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "section-" + hi; while (used.has(id)) id += "-" + hi; used.add(id); hi++; return id; };
        const push = () => { const x = cur.x.join(" ").replace(/\s+/g, " ").trim(); if (x || cur.t !== where) out.push([cur.u, cur.t, where, x.slice(0, 40000)]); };
        const walk = (node) => {
            for (const n of node.childNodes) {
                if (n.nodeType === 3) { cur.x.push(n.nodeValue); continue; }
                if (n.nodeType !== 1) continue;
                if (n.tagName === "H4") idFor(n);
                if (/^H[1-3]$/.test(n.tagName)) { push(); cur = { u: url + "#" + encodeURIComponent(idFor(n)), t: n.textContent.replace(/\s+/g, " ").trim() || where, x: [] }; continue; }
                walk(n);
                if (/^(P|LI|PRE|TR|DIV|BLOCKQUOTE|DT|DD|H4|H5|H6|TD|TH)$/.test(n.tagName)) cur.x.push(" ");
            }
        };
        walk(doc.body);
        push();
        return out;
    }
    // Opens every page once (the encrypted copies, decrypted here) and keeps the result encrypted on this device
    function buildSearch(onStep) {
        if (sBuild) return sBuild;
        const key = palKey, salt = palSalt;
        sBuild = (async () => {
            const lib = await libData();
            if (!lib || !key) throw new Error("Unlock the library first.");
            const pages = [];
            lib.notebooks.forEach((n) => {
                if (!n || !okSlug(n.slug)) return;
                const title = String(n.title || n.slug);
                if (n.kind === "book") pages.push(["/locked/" + n.slug + "/", title]);
                if (n.kind === "book") (Array.isArray(n.chapters) ? n.chapters : []).forEach((c) => { if (c && okSlug(c.slug)) pages.push(["/locked/" + n.slug + "/" + c.slug + "/", title + " › " + String(c.title || c.slug)]); });
                else pages.push(["/locked/" + n.slug + "/", title]);
            });
            const docs = [];
            let done = 0, failed = 0, at = 0;
            const one = async () => {
                while (at < pages.length) {
                    const [u, w] = pages[at++];
                    let html = null;
                    try {
                        const r = await fetch(u, { credentials: "same-origin", headers: { "X-Search-Build": "1" } }); // the service worker does not keep these copies
                        const m = (await r.text()).match(/data-locked-payload>([^<]*)</), p = m && JSON.parse(m[1]);
                        if (p && p.s === salt) html = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(p.iv) }, key, b64(p.ct)));
                    } catch (e) { html = null; }
                    if (palKey !== key) throw new Error("The library was locked.");
                    if (html) sSections(html, u, w).forEach((d) => docs.push(d)); else failed++;
                    done++;
                    if (onStep) onStep(done, pages.length);
                }
            };
            await Promise.all([one(), one(), one()]);
            if (failed && failed === pages.length) throw new Error(navigator.onLine === false ? "You are offline, so the books could not be opened." : "The books could not be opened.");
            const j = { v: 1, lib: lib._iv, built: new Date().toISOString(), docs };
            try {
                let bytes = new TextEncoder().encode(JSON.stringify(j));
                if (gz) bytes = await streamBytes(bytes, CompressionStream);
                const iv = crypto.getRandomValues(new Uint8Array(12));
                const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes));
                const c = await caches.open(S_CACHE);
                await c.put(S_KEY, new Response(JSON.stringify({ v: 1, s: salt, iv: toB64s(iv), ct: toB64s(ct), z: gz ? "gzip" : "" }), { headers: { "Content-Type": "application/json" } }));
            } catch (e) { /* kept for this visit only */ }
            sIdx = sPrep(j, "device");
            return { idx: sIdx, failed };
        })().finally(() => { sBuild = null; });
        return sBuild;
    }
    lockHooks.add(() => { sIdx = null; });
    // Best sections for the words typed: every word must appear; a word in the title counts most
    function searchText(idx, q, max) {
        const toks = q.toLowerCase().split(/\s+/).filter((x) => x.length > 1 || /\d/.test(x));
        if (!toks.length || !idx) return [];
        const phrase = toks.length > 1 ? toks.join(" ") : "";
        const hits = [];
        for (const d of idx.docs) {
            let ok = true;
            for (const x of toks) if (d.l.indexOf(x) < 0) { ok = false; break; }
            if (!ok) continue;
            const t = d.t.toLowerCase();
            let s = 0;
            for (const x of toks) { if (t.indexOf(x) >= 0) s += 10; let n = 0, i = d.l.indexOf(x); while (i >= 0 && n < 20) { n++; i = d.l.indexOf(x, i + x.length); } s += n; }
            if (phrase && d.l.indexOf(phrase) >= 0) s += 15;
            hits.push({ d, s });
        }
        hits.sort((a, b) => b.s - a.s);
        return hits.slice(0, max || 30).map((h) => ({ d: h.d, toks }));
    }
    window.__searchText = async (q, max) => { const idx = await searchIndex(); return idx ? searchText(idx, q, max).map((h) => ({ url: h.d.u, title: h.d.t, where: h.d.w })) : null; };
    window.__searchBuild = (onStep) => buildSearch(onStep).then((r) => ({ sections: r.idx.docs.length, failed: r.failed }));
    // ── Sync across devices: your notes, encrypted here, in a private GitHub repository of yours ──
    // Everything in the local database (highlights, notes, ink, cards, progress, settings) is split into 16 files
    // (s0.bin ... sf.bin) by a hash of each entry's name. Each file is gzipped JSON { v, items: { name: [value, time] } },
    // encrypted with the library key (AES-GCM), so GitHub only ever holds ciphertext under meaningless names: no titles,
    // page names or counts. Only files that changed are uploaded. Each upload names the version it replaces (sha), so
    // two devices never overwrite each other: the second one downloads, merges and tries again.
    // Merging, per entry: what changed on one side since the last sync wins; when both changed, lists of items with
    // ids (highlights, strokes, sticky notes, cards) are joined, and a kept value beats a deletion, so nothing is lost.
    // The token (a fine-grained token for that one repository, Contents read and write) is stored encrypted with the
    // library key, like the Ask AI keys, and only works while the library is unlocked.
    const SY = { cfg: "sync-cfg", base: "sync-base", sha: "sync-sha", last: "sync-last", err: "sync-err", salt: "sync-salt", prev: "sync-prev", cmp: "sync-compact" };
    const SY_N = 16, SY_API = "https://api.github.com";
    const syJ = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
    const syW = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
    const syShard = (k) => { let h = 2166136261; for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % SY_N; };
    const syFile = (i) => "s" + i.toString(16) + ".bin";
    const syErr = (code, msg) => Object.assign(new Error(msg), { code });
    let syMem = null, syRun = null, syTimer = 0, syAgain = false;
    lockHooks.add(() => { syMem = null; clearTimeout(syTimer); syTimer = 0; syFirst = 0; setTimeout(syEmit, 0); });
    async function sySeal(text) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, palKey, new TextEncoder().encode(text)));
        return { v: 1, s: palSalt, iv: toB64s(iv), ct: toB64s(ct) };
    }
    async function syOpen(o, key) {
        return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(o.iv) }, key || palKey, b64(o.ct)));
    }
    // The saved settings, decrypted: { token, repo }; null when sync is not set up or the key is another password's
    async function syCfg() {
        if (syMem && syMem.key === palKey) return syMem.cfg;
        const o = syJ(SY.cfg, null);
        if (!o || !o.iv || !palKey) return null;
        try { const c = JSON.parse(await syOpen(o)); if (c && typeof c.token === "string" && /^[\w.-]+\/[\w.-]+$/.test(c.repo || "")) { syMem = { key: palKey, cfg: c }; return c; } }
        catch (e) { /* saved under an older password */ }
        return null;
    }
    // One GitHub call. Errors carry a code the Data dialog explains
    // When the page is put away (another app, a locked screen) the browser may freeze it and cut its requests. That is
    // not GitHub's fault and not worth an error: the run stops quietly and starts again when the page is back
    let syHid = 0;
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") syHid = Date.now(); });
    document.addEventListener("freeze", () => { syHid = Date.now(); });
    async function gh(cfg, method, path, body, accept) {
        const t0 = Date.now(), where = method + " " + (path.replace(/^\/repos\/[^/]+\/[^/]+/, "") || "/");
        try { return await gh1(cfg, method, path, body, accept, t0); }
        catch (e) { if (!e.det) e.det = where + (e.status ? " " + e.status : ""); throw e; }
    }
    async function gh1(cfg, method, path, body, accept, t0) {
        let r;
        const data = body ? JSON.stringify(body) : undefined, ac = typeof AbortController === "function" ? new AbortController() : null;
        const tmo = ac ? setTimeout(() => ac.abort(), method === "PUT" ? 120000 : 60000) : 0;
        try {
            r = await fetch(SY_API + path, { method, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: ac ? ac.signal : undefined,
                headers: Object.assign({ Authorization: "Bearer " + cfg.token, Accept: accept || "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, body ? { "Content-Type": "application/json" } : {}),
                body: data });
        } catch (e) {
            if (navigator.onLine === false) throw syErr("OFFLINE", "You're offline.");
            if (document.visibilityState === "hidden" || syHid >= t0) throw syErr("PAUSED", "The page was put away while syncing.");
            if (e && e.name === "AbortError") throw syErr("SLOW", "GitHub took too long to answer.");
            // Find out whether GitHub can be reached at all from here, or only this request failed
            let open = false;
            try { const pc = ac ? new AbortController() : null, pt = pc ? setTimeout(() => pc.abort(), 8000) : 0; const z = await fetch(SY_API + "/zen", { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: pc ? pc.signal : undefined }); clearTimeout(pt); open = z.status > 0; } catch (x) { /* not reachable */ }
            if (!open) throw syErr("NOREACH", "This device can't reach api.github.com.");
            if (data && data.length > 5 * 1048576) throw syErr("BIGUP", "GitHub dropped an upload of " + (data.length / 1048576).toFixed(1) + " MB.");
            throw Object.assign(syErr("NET", "GitHub dropped a " + method + " request."), { det2: (e && e.name) || "" });
        } finally { clearTimeout(tmo); }
        if (r.status === 401) throw syErr("TOKEN", "GitHub did not accept the token.");
        if (r.status === 403 || r.status === 429) {
            let m = ""; try { m = (await r.json()).message || ""; } catch (e) { /* no body */ }
            if (/rate limit/i.test(m) || r.status === 429) {
                const ra = +r.headers.get("retry-after") || 0, rs = +r.headers.get("x-ratelimit-reset") || 0;
                throw Object.assign(syErr("RATE", "GitHub asks to wait a while."), { wait: ra ? ra * 1000 : rs ? Math.max(60000, rs * 1000 - Date.now()) : 0 });
            }
            throw syErr("PERM", "The token can't do this.");
        }
        if (r.status === 413) throw syErr("BIG", "GitHub refused a file because it is too large.");
        if (r.status >= 500) throw syErr("DOWN", "GitHub is having problems.");
        return r;
    }
    // A reply that isn't one sync expects: say which, so the Data dialog can explain it
    const syBad = (r, what) => Object.assign(r.status === 404 ? syErr("NOREPO", "GitHub can't find the repository with this token.") : syErr("HTTP", "GitHub answered " + r.status + " while " + what + ". It tries again later."), { status: r.status, det: what + " " + r.status });
    // Checks a token and repository before they are saved: must be a fine-grained token, the repo must be private
    async function syCheck(token, repo) {
        token = String(token || "").trim(); repo = String(repo || "").trim().replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/+$/, "");
        if (/^(ghp|gho|ghu|ghs)_/.test(token)) throw syErr("CLASSIC", "That is a classic token, which can reach every repository you have. Make a fine-grained token for just this one repository instead.");
        if (!/^github_pat_\w{20,}$/.test(token)) throw syErr("SHAPE", "That doesn't look like a fine-grained GitHub token (it starts with github_pat_).");
        if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw syErr("REPO", "Write the repository as owner/name, for example haran/notes-sync.");
        const cfg = { token, repo };
        const r = await gh(cfg, "GET", "/repos/" + repo);
        if (r.status === 404) throw syErr("NOREPO", "That repository wasn't found, or the token can't see it.");
        const j = await r.json();
        if (j.private !== true || j.visibility === "public") throw syErr("PUBLIC", "That repository is public. Sync only uses a private repository, so make it private or pick another.");
        if (j.permissions && j.permissions.push === false) throw syErr("PERM", "The token can read this repository but not write to it. Give it Contents: Read and write.");
        return cfg;
    }
    // The 16 files' current versions on GitHub: { "s0.bin": sha, ... }; {} for an empty repository
    async function syList(cfg) {
        const r = await gh(cfg, "GET", "/repos/" + cfg.repo + "/contents/");
        if (r.status === 404) return {};
        if (!r.ok) throw syBad(r, "listing the sync files");
        const out = {};
        (await r.json()).forEach((f) => { if (f && f.type === "file" && /^s[0-9a-f]\.bin$/.test(f.name)) out[f.name] = f.sha; });
        return out;
    }
    // One file, decrypted: { name: [value, time] }
    async function syGet(cfg, name) {
        const r = await gh(cfg, "GET", "/repos/" + cfg.repo + "/contents/" + name, null, "application/vnd.github.raw+json");
        if (r.status === 404) return { items: {}, sha: null };
        if (!r.ok) throw syBad(r, "downloading " + name);
        const text = await r.text();
        let o = null, plain = null;
        try { o = JSON.parse(text); } catch (e) { o = null; }
        if (!o || o.v !== 1 || !o.iv || !o.ct) throw syErr("BADFILE", "A file in the sync repository is not a notes file.");
        // Saved under an older password: open it with that password's key if this device still remembers it, and write it back under the new one
        let k = palKey, old = false;
        if (o.s !== palSalt) {
            const ks = palOlder ? await palOlder().catch(() => []) : [];
            k = null;
            for (const c of ks) { try { await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(o.iv) }, c, b64(o.ct)); k = c; break; } catch (e) { /* not this one */ } }
            if (!k) throw syErr("WRONGKEY", "The copy on GitHub was saved under another password.");
            old = true;
        }
        try {
            let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(o.iv) }, k, b64(o.ct)));
            if (o.z) { if (!gz) throw syErr("OLD", "This browser can't unpack the sync files."); bytes = await streamBytes(bytes, DecompressionStream); }
            plain = JSON.parse(new TextDecoder().decode(bytes));
        } catch (e) { if (e.code) throw e; throw syErr("WRONGKEY", "The copy on GitHub can't be opened with this password."); }
        const items = plain && plain.items && typeof plain.items === "object" ? plain.items : {};
        Object.keys(items).forEach((n) => { const it = items[n]; if (!Array.isArray(it) || !Number.isFinite(it[1]) || (it[0] !== null && typeof it[0] !== "string")) delete items[n]; });
        return { items, old };
    }
    async function syPut(cfg, name, items, sha) {
        let bytes = new TextEncoder().encode(JSON.stringify({ v: 1, items }));
        if (gz) bytes = await streamBytes(bytes, CompressionStream);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, palKey, bytes));
        const file = JSON.stringify({ v: 1, s: palSalt, iv: toB64s(iv), ct: toB64s(ct), z: gz ? "gzip" : "" });
        if (file.length > 40 * 1048576) throw syErr("BIG", "Your notes are too large to sync in one file.");
        const r = await gh(cfg, "PUT", "/repos/" + cfg.repo + "/contents/" + name, Object.assign({ message: "update", content: toB64s(new TextEncoder().encode(file)) }, sha ? { sha } : {}));
        if (r.status === 409 || r.status === 422) return null; // someone else changed it first: download, merge, try again
        if (!r.ok) throw syBad(r, "saving " + name);
        return (await r.json()).content.sha;
    }
    // Two versions of one entry that both changed: join what can be joined
    const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
    const tOf = (x) => (isObj(x) ? (Number.isFinite(x.t) ? x.t : Number.isFinite(x.ts) ? x.ts : null) : null);
    function joinVal(a, b) { // b is the newer side; wins where they can't be joined
        if (Array.isArray(a) && Array.isArray(b)) {
            const idd = (l) => l.length && l.every((x) => isObj(x) && (typeof x.id === "string" || typeof x.id === "number"));
            if (idd(a) && idd(b)) {
                const out = b.map((x) => x), at = new Map(out.map((x, i) => [String(x.id), i]));
                a.forEach((x) => {
                    const i = at.get(String(x.id));
                    if (i === undefined) { at.set(String(x.id), out.length); out.push(x); }
                    else { const ta = tOf(x), tb = tOf(out[i]); if (ta !== null && tb !== null && ta > tb) out[i] = x; }
                });
                return out;
            }
            if ((a.length && idd(a)) || (b.length && idd(b))) return b.length ? b : a;
            const seen = new Set(b.map((x) => JSON.stringify(x)));
            return b.concat(a.filter((x) => !seen.has(JSON.stringify(x))));
        }
        if (isObj(a) && isObj(b)) {
            const ta = tOf(a), tb = tOf(b);
            if (ta !== null && tb !== null && !("iv" in a)) return ta > tb ? a : b; // one record with its own time: the later one
            const out = {};
            Object.keys(a).forEach((k) => { out[k] = a[k]; });
            Object.keys(b).forEach((k) => { out[k] = k in a ? joinVal(a[k], b[k]) : b[k]; });
            return out;
        }
        return b;
    }
    async function joinEntry(lv, lt, rv, rt) {
        const newer = lt >= rt ? lv : rv, older = lt >= rt ? rv : lv;
        let A, B;
        try { A = JSON.parse(older); B = JSON.parse(newer); } catch (e) { return newer; }
        const sealed = (o) => isObj(o) && o.v === 1 && typeof o.iv === "string" && typeof o.ct === "string" && Object.keys(o).length <= 4;
        if (sealed(A) && sealed(B)) {
            let pa, pb;
            try { pa = JSON.parse(await syOpen(A)); pb = JSON.parse(await syOpen(B)); } catch (e) { return newer; } // another key: keep the newer
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, palKey, new TextEncoder().encode(JSON.stringify(joinVal(pa, pb)))));
            return JSON.stringify({ v: 1, iv: toB64s(iv), ct: toB64s(ct) });
        }
        if (sealed(A) || sealed(B)) return newer;
        return JSON.stringify(joinVal(A, B));
    }
    // One run. replace: write this device's notes over a copy that can't be opened (after a password change)
    async function syncOnce(opts) {
        const replace = !!(opts && opts.replace);
        const cfg = await syCfg();
        if (!cfg) throw syErr("OFF", "Sync is not set up on this device.");
        const key = palKey;
        const local = await LS.entries();
        if (!local) throw syErr("VOLATILE", "This tab can't save right now, so it doesn't sync. Reload the page.");
        const L = new Map(local.map((e) => [e[0], e]));
        let base = replace ? {} : syJ(SY.base, {}), shas = replace ? {} : syJ(SY.sha, {}), prev = replace ? {} : syJ(SY.prev, {});
        const resalt = syJ(SY.salt, "") !== palSalt; // first run under this password: look at every file, in case one is still under the old password
        const list = await syList(cfg);
        const stats = { up: 0, down: 0, joined: 0 };
        for (let i = 0; i < SY_N; i++) {
            const name = syFile(i);
            for (let tries = 0; ; tries++) {
                if (palKey !== key) throw syErr("LOCKED", "The library was locked.");
                if (tries > 4) throw syErr("BUSY", "Another device kept changing the same notes. It tries again later.");
                const mine = [...L.values()].filter((e) => syShard(e[0]) === i);
                const localChange = mine.some((e) => base[e[0]] !== e[2]) || Object.keys(base).some((k) => syShard(k) === i && !L.has(k));
                const remoteSha = tries ? (await syList(cfg))[name] || null : list[name] || null;
                if (!replace && !resalt && remoteSha === (shas[i] || null) && !localChange) break;
                // The file went back to the very version this device replaced (file versions are unique, since every upload
                // has a fresh random iv): its upload was undone, which only a history clean-up racing it can do. What this
                // device sent then counts as changed here again, so it goes back up instead of being undone here too
                const back = !replace && !!remoteSha && remoteSha !== (shas[i] || null) && remoteSha === (prev[i] || null);
                const got = replace || !remoteSha ? { items: {} } : await syGet(cfg, name), R = got.items;
                const keys = new Set([...mine.map((e) => e[0]), ...Object.keys(R), ...Object.keys(base).filter((k) => syShard(k) === i)]);
                const F = {}, applyRows = [];
                for (const k of keys) {
                    const le = L.get(k), lv = le ? le[1] : null, lt = le ? le[2] : 0;
                    const re = R[k], rv = re ? re[0] : null, rt = re ? re[1] : 0;
                    const b = base[k];
                    const lc = replace || (back && !!le && b !== undefined) ? true : b === undefined ? !!le : lt !== b;
                    const rc = replace ? false : b === undefined ? !!re : rt !== b;
                    if (!le && !re) continue;
                    let fv, ft;
                    if (!rc) { if (!le) continue; fv = lv; ft = lt; }
                    else if (!lc) { fv = re ? rv : null; ft = re ? rt : Date.now(); }
                    else if (lt === rt && lv === rv) { fv = lv; ft = lt; }
                    else if (lv == null && rv == null) { fv = null; ft = Math.max(lt, rt); }
                    else if (lv == null || rv == null) { fv = lv == null ? rv : lv; ft = Math.max(lt, rt) + 1; stats.joined++; } // kept beats deleted
                    else { fv = await joinEntry(lv, lt, rv, rt); ft = Math.max(lt, rt) + 1; stats.joined++; }
                    if (fv == null && ft < Date.now() - 90 * 864e5) { delete base[k]; if (lv != null) applyRows.push([k, null, ft, lt]); continue; } // old deletions are dropped
                    F[k] = [fv, ft];
                    if (!le ? fv != null : (lt !== ft || lv !== fv)) applyRows.push([k, fv, ft, lt]);
                }
                const same = Object.keys(F).length === Object.keys(R).length && Object.keys(F).every((k) => R[k] && R[k][0] === F[k][0] && R[k][1] === F[k][1]);
                let sha = remoteSha;
                if (!same || got.old || (replace && remoteSha) || !remoteSha && Object.keys(F).length) { // replace rewrites every file, even one this device has nothing for, so none is left under the old password
                    sha = await syPut(cfg, name, F, remoteSha);
                    if (sha === null) continue; // changed meanwhile
                    stats.up++;
                    if (remoteSha) prev[i] = remoteSha; else delete prev[i];
                }
                // Local changes after GitHub has them, so a failed upload never leaves this device ahead of what it can explain
                const skipped = new Set(applyRows.length ? await LS.apply(applyRows) : []);
                stats.down += applyRows.length - skipped.size;
                Object.keys(F).forEach((k) => { if (!skipped.has(k)) base[k] = F[k][1]; });
                Object.keys(base).forEach((k) => { if (syShard(k) === i && !(k in F)) delete base[k]; });
                if (sha) shas[i] = sha; else delete shas[i];
                syW(SY.base, base); syW(SY.sha, shas); syW(SY.prev, prev);
                if (skipped.size) syAgain = true;
                break;
            }
        }
        syW(SY.last, Date.now());
        syW(SY.salt, palSalt);
        try { localStorage.removeItem(SY.err); } catch (e) { /* blocked */ }
        return stats;
    }
    // History clean-up. Every upload is a commit, so the repository's history grows with every sync. Now and then
    // (once it holds SY_CMAX commits, or a month after the last clean-up) one device replaces the branch's history
    // with one fresh commit of the current files. It reuses the tree GitHub already has, so the branch never points at
    // a half-made tree, and it only does so when that tree holds exactly the files this device has just synced and the
    // branch has not moved since it looked. Two devices cleaning up at once both write the same tree. An upload that
    // lands in the moment between the last look and the switch is undone on GitHub, and its device sends it again on
    // its next sync (the "back" check in syncOnce). Any problem here only postpones the clean-up: sync goes on as before.
    const SY_CMSG = "Notes sync: history cleared", SY_CMAX = 200, SY_CEVERY = 30 * 864e5, SY_CDAY = 864e5;
    const syRef = (repo, b, many) => "/repos/" + repo + "/git/" + (many ? "refs" : "ref") + "/heads/" + b.split("/").map(encodeURIComponent).join("/");
    async function syCompact(force) {
        const c = syJ(SY.cmp, {}), now = Date.now(), key = palKey;
        const put = (o) => { Object.assign(c, o); syW(SY.cmp, c); syEmit(); return c; };
        if (!force && c.next && now < c.next) return null;
        const cfg = await syCfg();
        if (!cfg) return null;
        const later = (ms, why) => put({ next: Date.now() + ms, why: why || "" });
        try {
            const rr = await gh(cfg, "GET", "/repos/" + cfg.repo);
            if (!rr.ok) throw syBad(rr, "reading the repository");
            const branch = (await rr.json()).default_branch;
            if (typeof branch !== "string" || !/^[\w.\/-]+$/.test(branch)) return later(SY_CDAY, "branch");
            const cr = await gh(cfg, "GET", "/repos/" + cfg.repo + "/commits?per_page=1&sha=" + encodeURIComponent(branch));
            if (cr.status === 404 || cr.status === 409) return later(SY_CDAY, "empty"); // an empty repository has no history yet
            if (!cr.ok) throw syBad(cr, "counting the history");
            const list = await cr.json(), head = Array.isArray(list) ? list[0] : null;
            if (!head || typeof head.sha !== "string") return later(SY_CDAY, "empty");
            const last = /<([^>]*)>;\s*rel="last"/.exec(cr.headers.get("link") || ""), pg = last ? /[?&]page=(\d+)/.exec(last[1]) : null;
            const n = pg ? +pg[1] : 1, msg = head.commit && head.commit.message, when = Date.parse(head.commit && head.commit.committer && head.commit.committer.date);
            if (n <= 1) { // one commit: nothing to clear (another device may just have done it)
                const o = { n, next: Date.now() + SY_CDAY, why: "" };
                if (msg === SY_CMSG && Number.isFinite(when) && when > (c.done || 0)) o.done = when;
                return put(o);
            }
            // A month after the last clean-up, counted on a new device from the first time it looked
            if (!c.start) c.start = now;
            if (!force && n < SY_CMAX && now - (c.done || c.start) < SY_CEVERY) return put({ n, next: Date.now() + SY_CDAY, why: "" });
            if (palKey !== key) return null;
            // The head commit and its tree: the files there must be exactly the versions this device just synced
            const H = head.sha;
            const gc = await gh(cfg, "GET", "/repos/" + cfg.repo + "/git/commits/" + H);
            if (!gc.ok) throw syBad(gc, "reading the newest commit");
            const hc = await gc.json(), T = hc && hc.tree && hc.tree.sha;
            if (typeof T !== "string") return later(SY_CDAY, "odd");
            const gt = await gh(cfg, "GET", "/repos/" + cfg.repo + "/git/trees/" + T);
            if (!gt.ok) throw syBad(gt, "reading the files");
            const tr = await gt.json();
            if (!tr || !Array.isArray(tr.tree) || tr.truncated) return later(SY_CDAY, "odd");
            const shas = syJ(SY.sha, {}), there = {}, mine = {};
            tr.tree.forEach((e) => { if (e && /^s[0-9a-f]\.bin$/.test(e.path)) there[e.path] = e.type === "blob" ? e.sha : "?"; });
            Object.keys(shas).forEach((i) => { if (shas[i]) mine[syFile(+i)] = shas[i]; });
            const a = Object.keys(there), b = Object.keys(mine);
            if (a.length !== b.length || a.some((f) => there[f] !== mine[f])) return later(10 * 60000, "moved"); // another device synced meanwhile: next time
            const pc = await gh(cfg, "POST", "/repos/" + cfg.repo + "/git/commits", { message: SY_CMSG, tree: T, parents: [] });
            if (!pc.ok) { if (pc.status === 404 || pc.status === 422) return put({ next: Date.now() + 7 * SY_CDAY, why: "perm" }); throw syBad(pc, "making the fresh history"); }
            const C = (await pc.json()).sha;
            if (typeof C !== "string" || palKey !== key) return later(10 * 60000, "moved");
            // Last look just before the switch: if the branch moved, leave it (the new commit is simply never used)
            const g2 = await gh(cfg, "GET", syRef(cfg.repo, branch));
            if (!g2.ok) throw syBad(g2, "reading the branch");
            const now2 = await g2.json();
            if (!now2 || !now2.object || now2.object.sha !== H) return later(10 * 60000, "moved");
            const pr = await gh(cfg, "PATCH", syRef(cfg.repo, branch, true), { sha: C, force: true });
            // 422: a protected branch or a rule that forbids rewriting history; 404: the token can't change branches
            if (pr.status === 422 || pr.status === 404 || pr.status === 409) return put({ next: Date.now() + 7 * SY_CDAY, why: "perm" });
            if (!pr.ok) throw syBad(pr, "switching to the fresh history");
            return put({ n: 1, done: Date.now(), next: Date.now() + SY_CDAY, why: "", was: n });
        } catch (e) {
            const code = e && e.code;
            if (code === "PERM") return put({ next: Date.now() + 7 * SY_CDAY, why: "perm" });
            if (code === "RATE") return later(Math.max(3600000, e.wait || 0), "rate");
            if (code === "PAUSED" || code === "OFFLINE" || code === "NOREACH" || code === "NET" || code === "SLOW" || code === "DOWN") return later(10 * 60000, "net");
            return later(SY_CDAY, "err");
        }
    }
    // Runs one sync at a time across tabs; failures are remembered for the Data dialog, local data is never touched by them.
    // Automatic syncing: soon after a change here (6 s after the last one, at most 30 s after the first), when the page
    // is opened, shown again or put away, when the device comes back online, and every minute while the page is in
    // front (one cheap listing of the 16 files when nothing changed). After a failure it waits longer each time;
    // a problem only you can fix (the token, the repository, another password) stops the automatic runs until you
    // sync by hand or change the settings.
    const SY_SOON = 6000, SY_MAXWAIT = 30000, SY_EVERY = 60000;
    const SY_STOP = new Set(["TOKEN", "PERM", "WRONGKEY", "PUBLIC", "NOREPO", "BADFILE", "BIG", "OLD", "CLASSIC", "SHAPE", "REPO"]);
    let syFirst = 0, syFails = 0, syHold = 0, syStopped = "";
    const syEmit = () => { try { window.dispatchEvent(new Event("sync-state")); } catch (e) { /* old browser */ } };
    function syncNow(opts) {
        if (document.prerendering) return new Promise((res, rej) => document.addEventListener("prerenderingchange", () => syncNow(opts).then(res, rej), { once: true }));
        if (syRun) { syAgain = true; return syRun; }
        const auto = !!(opts && opts.auto);
        const go = () => { safe(() => localStorage.setItem("sync-run", String(Date.now()))); syEmit(); return syncOnce(opts).then(async (r) => { syFails = 0; syHold = 0; syStopped = ""; if (!(opts && opts.replace)) { try { await syCompact(opts && opts.compact); } catch (e) { /* only postpones the clean-up */ } } return r; }, (e) => {
            if (e.code === "PAUSED") throw e; // put away mid-run: no error, it runs again when the page is back
            if (e.code !== "OFF" && e.code !== "LOCKED") syW(SY.err, { code: e.code || "NET", msg: e.message, det: String(e.det || "").slice(0, 80), at: Date.now() });
            if (SY_STOP.has(e.code)) syStopped = e.code;
            else if (e.code !== "OFF" && e.code !== "LOCKED" && e.code !== "VOLATILE") { syFails++; syHold = Date.now() + Math.min(15 * 60000, (e.wait > 0 ? e.wait : 30000 * Math.pow(2, syFails - 1))); }
            throw e;
        }); };
        syRun = (navigator.locks ? navigator.locks.request("locked-sync", go) : go()).finally(() => {
            syRun = null;
            safe(() => localStorage.removeItem("sync-run"));
            syEmit();
            if (syAgain) { syAgain = false; syLater(5000); }
        });
        if (!auto) { syStopped = ""; syHold = 0; } // a sync by hand always runs, and clears a stop once it works
        return syRun;
    }
    const syAutoOk = () => palKey && localStorage.getItem(SY.cfg) && !syStopped && Date.now() >= syHold && navigator.onLine !== false;
    // After a change: wait for the writing to settle, then sync (and at once when the page is put away)
    function syLater(ms) {
        if (!palKey || !localStorage.getItem(SY.cfg)) return;
        const now = Date.now();
        if (!syFirst) syFirst = now;
        const at = Math.min(now + ms, syFirst + SY_MAXWAIT);
        clearTimeout(syTimer);
        syTimer = setTimeout(() => {
            syTimer = 0;
            if (!syAutoOk()) { if (syStopped || !palKey) { syFirst = 0; syEmit(); return; } return syLater(Math.max(5000, syHold - Date.now())); } // offline or waiting after a failure: try again later, the change stays pending
            syFirst = 0;
            syncNow({ auto: true }).catch(() => { /* shown by the sync chip and in the Data dialog */ });
        }, Math.max(0, at - now));
        syEmit();
    }
    const syFlush = () => { if (syTimer && palKey) { clearTimeout(syTimer); syTimer = 0; syFirst = 0; if (navigator.onLine !== false) syncNow({ auto: true }).catch(() => {}); } };
    LS.watch((k, remote) => { if (!remote) syLater(SY_SOON); });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") syFlush(); else if (document.visibilityState === "visible" && syAutoOk()) syLater(1500); });
    window.addEventListener("pagehide", syFlush);
    window.addEventListener("focus", () => { if (syAutoOk() && !syRun && Date.now() - (+syJ(SY.last, 0) || 0) > 20000) syLater(1000); });
    window.addEventListener("online", () => { syHold = 0; syEmit(); syLater(2000); });
    window.addEventListener("offline", syEmit);
    setInterval(() => { if (document.visibilityState === "visible" && !document.prerendering && syAutoOk() && !syRun && !syTimer) syncNow({ auto: true }).catch(() => {}); }, SY_EVERY);
    window.__sync = {
        state: async () => {
            const on = !!localStorage.getItem(SY.cfg), cfg = on ? await syCfg() : null;
            // Another tab syncing: the Web Lock says so exactly. The time mark is only for browsers without it, since a
            // tab that was closed or reloaded mid-run leaves the mark behind
            let other = false;
            if (navigator.locks && navigator.locks.query) { try { const q = await navigator.locks.query(); other = (q.held || []).some((l) => l.name === "locked-sync"); } catch (e) { /* not allowed */ } }
            else { const t = +(localStorage.getItem("sync-run") || 0); other = t > 0 && Date.now() - t < 120000; }
            return { on, ready: !!cfg, repo: cfg ? cfg.repo : "", last: +syJ(SY.last, 0) || 0, err: syJ(SY.err, null), running: !!syRun || other, unlocked: !!palKey,
                pending: !!syTimer, stopped: syStopped, hold: syHold > Date.now() ? syHold : 0, online: navigator.onLine !== false, history: syJ(SY.cmp, {}) };
        },
        connect: async (token, repo) => {
            if (!palKey) throw syErr("LOCKED", "Unlock the library first.");
            const cfg = await syCheck(token, repo);
            const prev = await syCfg();
            if (!prev || prev.repo !== cfg.repo) { [SY.base, SY.sha, SY.prev, SY.cmp].forEach((k) => localStorage.removeItem(k)); } // another repository: start the comparison fresh
            if (!syW(SY.cfg, await sySeal(JSON.stringify(cfg)))) throw syErr("FULL", "This browser would not save the settings.");
            syMem = { key: palKey, cfg };
            return syncNow();
        },
        now: () => syncNow(),
        compact: () => syncNow({ compact: true }), // test hook: sync, then clear the history whatever its size
        replace: () => syncNow({ replace: true }),
        forget: () => { [SY.cfg, SY.base, SY.sha, SY.last, SY.err, SY.salt, SY.prev, SY.cmp].forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* blocked */ } }); syMem = null; clearTimeout(syTimer); syTimer = 0; syFirst = 0; syStopped = ""; syHold = 0; syEmit(); },
    };
    // The sync chip in the site header (library pages, once sync is set up): synced, syncing, waiting, offline or a problem.
    // A tap opens the Data dialog at its sync part, where Sync now is.
    (() => {
        if (location.pathname.indexOf("/locked/") !== 0) return;
        const nav = document.querySelector(".site-nav");
        if (!nav) return;
        const chip = document.createElement("button");
        chip.type = "button"; chip.className = "sy-chip"; chip.hidden = true;
        const tg = nav.querySelector("theme-toggle");
        if (tg) nav.insertBefore(chip, tg); else nav.append(chip);
        const ICON = {
            ok: '<path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 9.2 4.5 4.5 0 0 0 7 18z"/><path d="m9.5 13.5 2 2 3.5-3.5"/>',
            run: '<path d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3.5v3.8h-3.8M5.5 20.5v-3.8h3.8"/>',
            wait: '<path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 9.2 4.5 4.5 0 0 0 7 18z"/><path d="M12 11v3l2 1"/>',
            off: '<path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 9.2 4.5 4.5 0 0 0 7 18z"/><path d="M4 4l16 16"/>',
            bad: '<path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 9.2 4.5 4.5 0 0 0 7 18z"/><path d="M12 10.5v3M12 15.8v.2"/>',
        };
        const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); };
        let last = "";
        const draw = async () => {
            if (!window.__sync) return;
            const st = await window.__sync.state();
            let k = "", word = "", tip = "";
            if (!st.on || !st.unlocked || !st.ready) k = "";
            else if (st.running) { k = "run"; word = "Syncing"; tip = "Syncing your notes with your other devices..."; }
            else if (!st.online) { k = "off"; word = "Offline"; tip = "Offline. Your changes are kept here and sync when you're back online."; }
            else if (st.stopped || (st.err && SY_STOP.has(st.err.code) && st.err.at > st.last)) { k = "bad"; word = "Sync stopped"; tip = "Sync needs you: " + ((st.err && st.err.msg) || "open Data to see why") + " Your notes are safe here. Tap to fix it."; }
            else if (st.pending || st.hold || (st.err && st.err.at > st.last)) { k = "wait"; word = "Waiting"; tip = st.hold || !st.pending ? "GitHub could not be reached, so it tries again soon. Your changes are kept here." : "Your latest changes sync in a few seconds."; }
            else { k = "ok"; word = "Synced"; tip = st.last ? "Synced " + ago(st.last) + ". Changes sync by themselves. Tap for Sync now." : "Sync is on."; }
            const sig = k + "|" + tip;
            if (sig === last) return;
            last = sig;
            chip.hidden = !k;
            if (!k) return;
            chip.className = "sy-chip is-" + k;
            chip.title = tip;
            chip.setAttribute("aria-label", word + ". " + tip);
            chip.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg><span class="sy-chip__t">${word}</span>`;
        };
        chip.addEventListener("click", () => {
            if (!window.__openData) return;
            window.__openData();
            const go = (n) => { const b = document.querySelector(".ldb [data-sync]"); if (b && b.childElementCount) b.scrollIntoView({ block: "start", behavior: "smooth" }); else if (n < 20) setTimeout(() => go(n + 1), 100); };
            go(0);
        });
        window.addEventListener("sync-state", draw);
        window.addEventListener("storage", (e) => { if (!e.key || /^sync-(last|err|run|cfg)$/.test(e.key)) draw(); });
        window.addEventListener("online", draw); window.addEventListener("offline", draw);
        setInterval(() => { if (document.visibilityState === "visible") draw(); }, 30000);
        setTimeout(draw, 0);
    })();
    const KIND = { act: "Go to", here: "This page", nb: "Notebook", book: "Book", ch: "Chapter", sec: "Section", txt: "In a book", note: "My notes" };
    const headText = (h) => [...h.childNodes].filter((n) => !(n.classList && n.classList.contains("heading-anchor"))).map((n) => n.textContent).join("").trim();
    function entries(lib) {
        const E = [];
        const cur = (location.pathname.match(/^\/locked\/([a-z0-9-]+)\//) || [])[1] || "";
        E.push({ k: "act", t: "Library", sub: "All notebooks and books", href: "/locked/" });
        E.push({ k: "act", t: "Cheat sheet", sub: "Every command, grouped by tool", href: "/locked/cheatsheet/" });
        if (cur && cur !== "cheatsheet") E.push({ k: "act", t: "Exam mode", sub: "Timer, checklist and commands for this one", href: "/locked/cheatsheet/#exam=" + cur });
        else E.push({ k: "act", t: "Exam mode", sub: "Timer, checklist and commands", href: "/locked/cheatsheet/#exam" });
        if (document.querySelector(".locked__cards")) E.push({ k: "act", t: "Flashcards", sub: "The revise questions on this page", run: () => { const b = document.querySelector(".locked__cards"); if (b) b.click(); } });
        E.push({ k: "act", t: "Search my notes", sub: "Highlights, notes, cards and sticky notes", run: () => window.__openNotesSearch && window.__openNotesSearch() });
        E.push({ k: "act", t: "Scratch pages", sub: "Blank pages to draw and write on", run: () => window.__openScratchList && window.__openScratchList() });
        E.push({ k: "act", t: "Keyboard shortcuts", sub: "Press ? any time", run: () => openHelp() });
        E.push({ k: "act", t: "Lock", sub: "Lock now and forget the key on this device", run: () => window.__lockedLockNow && window.__lockedLockNow() });
        document.querySelectorAll("[data-locked-content] h2[id], [data-locked-content] h3[id]").forEach((h) => { const t = headText(h); if (t) E.push({ k: "here", t, sub: "", href: "#" + encodeURIComponent(h.id) }); });
        if (lib) lib.notebooks.forEach((n) => {
            if (!n || !okSlug(n.slug)) return;
            const title = String(n.title || n.slug);
            const chs = Array.isArray(n.chapters) ? n.chapters.filter((c) => c && okSlug(c.slug)) : [];
            E.push({ k: n.kind === "book" ? "book" : "nb", t: title, sub: String(n.shelf || ""), href: "/locked/" + n.slug + "/" });
            chs.forEach((c) => E.push({ k: "ch", t: String(c.title || c.slug), sub: title, href: "/locked/" + n.slug + "/" + c.slug + "/" }));
            (Array.isArray(n.topics) ? n.topics : []).forEach((t) => {
                if (!t || typeof t.id !== "string") return;
                const c = okSlug(t.ch) ? chs.find((x) => x.slug === t.ch) : null;
                E.push({ k: "sec", t: String(t.title || t.id), sub: title + (c ? " › " + String(c.title || c.slug) : ""), href: "/locked/" + n.slug + "/" + (c ? c.slug + "/" : "") + "#" + encodeURIComponent(t.id) });
            });
        });
        return E;
    }
    const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    function rank(E, q) {
        const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
        if (!toks.length) return E.filter((e) => e.k !== "sec" && e.k !== "ch").slice(0, 60);
        const W = { act: 3, nb: 2.5, book: 2.5, ch: 1.5, here: 1, sec: 0 };
        return E.map((e) => {
            const t = e.t.toLowerCase(), all = t + " " + (e.sub || "").toLowerCase();
            if (!toks.every((x) => all.includes(x))) return null;
            let s = W[e.k];
            toks.forEach((x) => { if (t.startsWith(x)) s += 6; else if (new RegExp("\\b" + reEsc(x)).test(t)) s += 4; else if (t.includes(x)) s += 2; });
            return { e, s };
        }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 60).map((x) => x.e);
    }
    function closePal() {
        if (!pal) return;
        pal.remove();
        pal = null;
        document.documentElement.classList.remove("pal-open");
        if (palPrev && palPrev.isConnected) palPrev.focus({ preventScroll: true });
    }
    window.__openPalette = async function () {
        if (pal) { pal.querySelector("input").focus(); return; }
        if (!palKey) return;
        palPrev = document.activeElement;
        pal = document.createElement("div");
        pal.className = "pal";
        pal.innerHTML = `<div class="pal__scrim"></div><div class="pal__box" role="dialog" aria-modal="true" aria-label="Jump to"><div class="pal__in">${SEARCH}<input type="text" placeholder="Jump to a page, or search every book and your notes" aria-label="Jump to or search" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-autocomplete="list" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div><div class="pal__list" id="pal-list" role="listbox" aria-label="Results"></div><p class="pal__foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>${mac ? "⌘" : "Ctrl"}</kbd><kbd>K</kbd> close</span><span class="pal__note"></span></p></div>`;
        document.body.appendChild(pal);
        document.documentElement.classList.add("pal-open");
        const me = pal, input = pal.querySelector("input"), listEl = pal.querySelector(".pal__list");
        let E = entries(null), hits = [], act = 0, idx = null, notes = null, building = false, buildMsg = "";
        // Full text: the books' sections and your own notes, once each has loaded
        const fullText = (q) => {
            if (q.trim().length < 2) return [];
            const out = [];
            if (idx) searchText(idx, q, 25).forEach(({ d, toks }) => out.push({ k: "txt", t: d.t, sub: d.w, href: d.u, snip: snippet(d.x, toks), toks }));
            else if (lib0) out.push({ k: "act", t: building ? buildMsg || "Building the search index..." : "Search inside every book", sub: building ? "" : "Opens each page once on this device (it needs the internet this time), then works offline", keep: true, run: building ? null : startBuild });
            if (notes) {
                const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
                notes.map((it) => { const hay = (it.text + " " + it.note + " " + it.page).toLowerCase(); if (!toks.every((x) => hay.includes(x))) return null; let sc = 0; toks.forEach((x) => { sc += hay.split(x).length - 1; }); return { it, sc }; })
                    .filter(Boolean).sort((a, b) => b.sc - a.sc).slice(0, 12)
                    .forEach(({ it }) => out.push({ k: "note", t: it.kind, sub: it.page, href: it.href || "", snip: snippet(it.text + (it.note ? " \u00b7 " + it.note : ""), toks), toks }));
            }
            return out;
        };
        let lib0 = null;
        const startBuild = () => {
            if (building) return;
            building = true; buildMsg = "Opening the books...";
            draw();
            buildSearch((n, of) => { buildMsg = "Building the search index: " + n + " of " + of + " pages"; if (pal === me) draw(); })
                .then((r) => { idx = r.idx; building = false; if (pal === me) { me.querySelector(".pal__note").textContent = r.failed ? r.failed + " page(s) could not be opened" : ""; draw(); } })
                .catch((e) => { building = false; buildMsg = ""; if (pal === me) { me.querySelector(".pal__note").textContent = (e && e.message) || "The index could not be built."; draw(); } });
        };
        const mark = () => {
            listEl.querySelectorAll(".pal__it").forEach((a) => a.setAttribute("aria-selected", String(+a.dataset.i === act)));
            input.setAttribute("aria-activedescendant", hits.length ? "pal-" + act : "");
            const a = listEl.querySelector('[aria-selected="true"]');
            if (a) a.scrollIntoView({ block: "nearest" });
        };
        const draw = () => {
            const q = input.value, more = fullText(q);
            hits = more.length ? rank(E, q).slice(0, 12).concat(more) : rank(E, q);
            act = Math.min(act, Math.max(0, hits.length - 1));
            let lastG = "";
            const groupOf = (k) => (k === "act" ? "Go to" : k === "here" ? "On this page" : k === "txt" ? "Inside the books" : k === "note" ? "Your notes" : "Notebooks and books");
            listEl.innerHTML = hits.length ? hits.map((e, i) => {
                const g = groupOf(e.k);
                const head = (!input.value.trim() || e.k === "txt" || e.k === "note") && g !== lastG ? `<p class="pal__sec">${g}</p>` : "";
                lastG = g;
                return `${head}<a role="option" id="pal-${i}" class="pal__it${e.snip ? " pal__it--txt" : ""}" href="${esc(e.href || "#")}" data-i="${i}" aria-selected="false"><span class="pal__k" data-k="${e.k}">${KIND[e.k]}</span><span class="pal__t">${esc(e.t)}</span>${e.sub ? `<span class="pal__s">${esc(e.sub)}</span>` : ""}${e.snip ? `<span class="pal__x">${markHtml(e.snip, e.toks)}</span>` : ""}</a>`;
            }).join("") : '<p class="pal__none">Nothing found.</p>';
            mark();
        };
        const go = (i) => {
            const e = hits[i];
            if (!e) return;
            if (e.keep) { if (e.run) e.run(); return; }
            if (!e.run && !e.href) return;
            closePal();
            if (e.run) e.run();
            else if (e.href.charAt(0) === "#") { location.hash = e.href; }
            else location.href = e.href;
        };
        input.addEventListener("input", () => { act = 0; draw(); });
        input.addEventListener("keydown", (ev) => {
            if (ev.key === "ArrowDown") { ev.preventDefault(); act = (act + 1) % Math.max(1, hits.length); mark(); }
            else if (ev.key === "ArrowUp") { ev.preventDefault(); act = (act - 1 + hits.length) % Math.max(1, hits.length); mark(); }
            else if (ev.key === "Enter") { ev.preventDefault(); go(act); }
            else if (ev.key === "Escape") { ev.preventDefault(); closePal(); }
            else if (ev.key === "Tab") ev.preventDefault();
        });
        listEl.addEventListener("click", (ev) => { const a = ev.target.closest(".pal__it"); if (a && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) { ev.preventDefault(); go(+a.dataset.i); } });
        listEl.addEventListener("mousemove", (ev) => { const a = ev.target.closest(".pal__it"); if (a && +a.dataset.i !== act) { act = +a.dataset.i; mark(); } });
        pal.querySelector(".pal__scrim").addEventListener("click", closePal);
        draw();
        input.focus();
        const lib = await libData();
        if (pal !== me) return;
        if (lib) { lib0 = lib; E = entries(lib); draw(); }
        else me.querySelector(".pal__note").textContent = navigator.onLine === false ? "Offline: this page only" : "";
        gatherNotes().then((n) => { notes = n; if (pal === me) draw(); }).catch(() => {});
        if (lib) searchIndex().then((x) => { idx = x; if (pal === me) draw(); }).catch(() => {});
    };
    window.addEventListener("keydown", (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (e.key !== "k" && e.key !== "K")) return;
        if (!palKey && !pal) return; // locked: the site's usual Ctrl+K
        e.preventDefault();
        e.stopImmediatePropagation();
        if (pal) closePal(); else window.__openPalette();
    }, true);

    // ── Offline reading ──
    // The service worker (/sw.js) keeps a copy of each locked page you open.
    // "Save for offline" fetches a whole book or the whole library ahead of
    // time. The copies are the encrypted pages: they still need the password.
    const PAGES = "locked-pages-v1", ASSETS = "locked-assets-v1";
    // Saving again only fetches what changed: each saved page is asked for with its ETag (or date), so a page that is the
    // same on the site comes back as a short 304 and is kept. A page the site no longer has (404) is dropped. One save
    // at a time across tabs; it stops cleanly when the device goes offline or runs out of space, and what was saved stays.
    window.__offlineSave = async function (urls, btn, key) {
        if (!("caches" in window) || !window.isSecureContext) { if (btn) btn.textContent = "Not supported in this browser"; return 0; }
        const label = btn ? (btn.dataset.offMsg && btn.textContent === btn.dataset.offMsg ? btn.dataset.label : btn.textContent) : "";
        if (btn) btn.dataset.label = label;
        const done0 = (msg, ok) => { if (!btn) return; btn.disabled = false; btn.textContent = msg; btn.dataset.offMsg = msg; if (ok) setTimeout(() => { if (btn.isConnected && btn.textContent === msg) btn.textContent = label; }, 4000); };
        if (navigator.onLine === false) { done0("You're offline. Connect, then try again"); return 0; }
        if (btn) { if (btn.disabled) return 0; btn.disabled = true; btn.textContent = "Checking..."; } // a second tap while it starts does nothing
        const job = async () => {
        const assets = [...document.querySelectorAll('link[rel="stylesheet"][href^="/"], link[rel="preload"][href^="/"], script[src^="/"]')].map((x) => x.getAttribute("href") || x.getAttribute("src"));
        assets.push("/vendor/markmap/d3.min.js", "/vendor/markmap/markmap-view.js");
        assets.push("/vendor/sqlite/db-worker.js", "/vendor/sqlite/sqlite3.mjs", "/vendor/sqlite/sqlite3.wasm");
        if (/^\/locked\/neetcode/.test(location.pathname)) assets.push("/vendor/codemirror/cm.js"); // the code editor on practice problems
        const gv = (assets.find((a) => /^\/components\.js\?v=/.test(a)) || "").split("?v=")[1];
        assets.push("/glossary.json" + (gv ? "?v=" + gv : "")); // the same address glossary.load asks for
        if (location.pathname === "/locked/") assets.push("/calendar.js" + (gv ? "?v=" + gv : "")); // the calendar, opened inside the library
        let same = 0, changed = 0, added = 0, failed = 0, gone = 0, stop = "";
        try {
            const pc = await caches.open(PAGES), ac = await caches.open(ASSETS);
            const list = [...new Set(urls)];
            // Six at a time: a 250 page book is quick, and the tablet is not flooded
            let next = 0, done = 0;
            const worker = async () => {
                while (next < list.length && !stop) {
                    const i = next++;
                    try {
                        const u = new URL(list[i], location.origin), k = u.origin + u.pathname;
                        const hit = await pc.match(k), h = {};
                        if (hit) { const et = hit.headers.get("etag"), lm = hit.headers.get("last-modified"); if (et) h["If-None-Match"] = et; else if (lm) h["If-Modified-Since"] = lm; }
                        const r = await fetch(u.pathname, { cache: "no-store", credentials: "same-origin", headers: h });
                        if (r.status === 304 && hit) same++;
                        else if (r.ok && r.type === "basic" && !r.redirected) { await pc.put(k, r); if (hit) changed++; else added++; }
                        else if (r.status === 404 || r.status === 410) { if (hit) await pc.delete(k); gone++; }
                        else failed++;
                    } catch (e) {
                        if (e && (e.name === "QuotaExceededError" || /quota/i.test(e.message || ""))) stop = "space";
                        else if (navigator.onLine === false) stop = "offline";
                        failed++;
                    }
                    done++;
                    if (btn && !stop) btn.textContent = "Saving " + done + " of " + list.length + "...";
                }
            };
            await Promise.all(Array.from({ length: Math.min(6, list.length) }, worker));
            if (!stop) for (const a of [...new Set(assets)]) {
                try {
                    if (await ac.match(a)) continue;
                    const r = await fetch(a);
                    if (!r.ok) continue;
                    // A new version of a file (?v=...) replaces the older one, as the service worker does
                    const path = a.split("?")[0];
                    for (const q of await ac.keys()) { const qu = new URL(q.url); if (qu.pathname === path && qu.pathname + qu.search !== a) await ac.delete(q); }
                    await ac.put(a, r);
                } catch (e) { if (e && e.name === "QuotaExceededError") { stop = "space"; break; } /* the worker fills it later */ }
            }
        } catch (e) { failed++; if (e && e.name === "QuotaExceededError") stop = "space"; }
        // Ask the browser not to evict the saved pages when the device runs low on space
        try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* not available */ }
        const ok = same + changed + added;
        if (key && ok && !failed && !stop) save("offline-saved:" + key, { at: Date.now(), n: ok });
        const upd = changed + added;
        if (stop === "space") done0("This device is out of space. " + ok + " pages are saved");
        else if (stop === "offline") done0("Went offline. " + ok + " saved, tap to finish later");
        else if (failed) done0("Saved " + ok + ", " + failed + " failed. Try again");
        else done0(upd ? "Updated " + upd + " page" + (upd === 1 ? "" : "s") + " ✓" : "Up to date ✓", true);
        if (window.__offlineDone) window.__offlineDone({ same, changed, added, failed, gone, stop });
        return ok;
        };
        // Two tabs (or a book and the whole library) saving at once would fetch the same pages twice
        if (navigator.locks) return navigator.locks.request("offline-save", { ifAvailable: true }, (lk) => { if (!lk) { done0("Already saving in another tab or window"); return 0; } return job(); });
        return job();
    };
    // How many pages under a path are saved on this device right now
    window.__offlineCount = async (prefix) => {
        try { const c = await caches.open(PAGES); return (await c.keys()).filter((r) => new URL(r.url).pathname.startsWith(prefix)).length; } catch (e) { return 0; }
    };
    window.__offlineSaved = (key) => { const v = load("offline-saved:" + key, null); return v && v.at ? v : null; };

    // ── A small message at the bottom, with an optional action ──
    function toast(msg, actLabel, act) {
        document.querySelectorAll(".st-toast").forEach((x) => x.remove());
        const el = document.createElement("div");
        el.className = "st-toast";
        el.setAttribute("role", "status");
        el.innerHTML = `<span>${esc(msg)}</span>${actLabel ? `<button type="button">${esc(actLabel)}</button>` : ""}`;
        document.body.appendChild(el);
        const kill = () => { el.classList.add("is-out"); setTimeout(() => el.remove(), 250); };
        if (actLabel) el.querySelector("button").addEventListener("click", () => { act(); kill(); });
        setTimeout(kill, 7000);
    }
    window.__toast = toast;

    // ── Reading position: where you were on each notebook and chapter ──
    // Only the page path and a fraction are kept, never any text
    const POS = "read-pos";
    const posAll = () => { const v = load(POS, {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
    window.__readPosOf = (p) => { const v = posAll()[hlPath(p)]; return v && v.p > 0 && v.p <= 1 ? v.p : 0; };
    window.__minutesLeft = (p, minutes) => { const x = window.__readPosOf(p); return x > 0.03 && x < 0.97 ? Math.max(1, Math.ceil(minutes * (1 - x))) : 0; };
    window.__readPosClear = (prefix) => { const v = posAll(); Object.keys(v).forEach((k) => { if (k.startsWith(prefix)) delete v[k]; }); save(POS, v); };
    window.__readPos = function (box) {
        const path = hlPath();
        const at = () => { const r = box.getBoundingClientRect(); return Math.max(0, Math.min(1, (window.innerHeight * 0.3 - r.top) / Math.max(1, r.height))); };
        let t = 0;
        const store = () => {
            if (!box.isConnected) return;
            const v = posAll(), p = at();
            if (p < 0.03) delete v[path]; else v[path] = { p: Math.round(p * 1000) / 1000, t: Date.now() };
            save(POS, Object.fromEntries(Object.entries(v).sort((a, b) => (b[1].t || 0) - (a[1].t || 0)).slice(0, 300)));
        };
        const onScroll = () => { if (!box.isConnected) return window.removeEventListener("scroll", onScroll); clearTimeout(t); t = setTimeout(store, 400); };
        const saved = window.__readPosOf(path);
        return {
            // skip: the address has a #section, which wins
            resume(skip) {
                if (!skip && saved > 0.03 && saved < 0.97 && box.isConnected) {
                    const r = box.getBoundingClientRect();
                    window.scrollTo({ top: Math.max(0, r.top + window.scrollY + saved * r.height - window.innerHeight * 0.3), behavior: "instant" });
                    toast(`Back where you left off (${Math.round(saved * 100)}% in).`, "Start from the top", () => { window.scrollTo({ top: 0, behavior: reducedMotion() ? "instant" : "smooth" }); });
                }
                setTimeout(() => window.addEventListener("scroll", onScroll, { passive: true }), 300);
            },
        };
    };
    const reducedMotion = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

    // ── Keyboard shortcuts: press ? ──
    function openHelp() {
        if (document.querySelector(".kb-help")) return;
        const prev = document.activeElement;
        const K = (keys) => keys.map((k) => `<kbd>${esc(k)}</kbd>`).join(" ");
        const rows = [
            [[mac ? "⌘" : "Ctrl", "K"], "Jump to a notebook, chapter or section"],
            [["/"], "Search (library and cheat sheet)"],
            [["["], "Previous chapter"],
            [["]"], "Next chapter"],
            [["?"], "Show this list"],
            [["Esc"], "Close a panel, the palette or this list"],
        ];
        const cards = [[["Space"], "Show the answer"], [["1"], "Didn't know"], [["2"], "Knew it"]];
        const el = document.createElement("div");
        el.className = "kb-help";
        el.innerHTML = `<div class="pal__scrim"></div><div class="kb-help__box" role="dialog" aria-modal="true" aria-labelledby="kb-help-h" tabindex="-1"><div class="kb-help__head"><h2 id="kb-help-h">Keyboard shortcuts</h2><button type="button" class="fc__x" aria-label="Close">×</button></div>
<dl>${rows.map(([k, d]) => `<div><dt>${K(k)}</dt><dd>${d}</dd></div>`).join("")}</dl>
<p class="kb-help__sub">Flashcards</p><dl>${cards.map(([k, d]) => `<div><dt>${K(k)}</dt><dd>${d}</dd></div>`).join("")}</dl>
<p class="kb-help__note">On a phone: swipe left or right on a chapter to go to the next or previous one.</p></div>`;
        document.body.appendChild(el);
        const close = () => { el.remove(); document.removeEventListener("keydown", onKey, true); if (prev && prev.isConnected) prev.focus({ preventScroll: true }); };
        const onKey = (e) => { if (e.key === "Escape" || e.key === "?") { e.preventDefault(); e.stopPropagation(); close(); } };
        document.addEventListener("keydown", onKey, true);
        el.querySelector(".pal__scrim").addEventListener("click", close);
        el.querySelector(".fc__x").addEventListener("click", close);
        el.querySelector(".kb-help__box").focus();
    }
    window.__openShortcuts = openHelp;
    document.addEventListener("keydown", (e) => {
        if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey || !palKey || document.querySelector(".kb-help, .pal, .fc")) return;
        const a = document.activeElement;
        if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
        e.preventDefault();
        openHelp();
    });

    // ── Flashcards: spaced repetition over the notes ──
    // Cards come from the revise questions (<details>) and, generated from the
    // notes themselves, commands (the # comment explains them), code blocks
    // (the sentence above explains them), table rows and bold terms (fill in).
    // Scheduling is FSRS (the algorithm behind modern Anki): four answers
    // (Again, Hard, Good, Easy), a stability and difficulty per card, a target
    // retention, daily limits and an optional exam date. Progress is kept per
    // notebook or book in this browser as card ids (a hash of the question,
    // never its text) with numbers and dates. Older progress (the 1, 3, 7, 16,
    // 35 day boxes) is converted when a card is next shown.
    const GAPS = [1, 3, 7, 16, 35];
    const DAY = 864e5;
    const FSRS_W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
    const FSRS_F = 19 / 81; // retrievability R = (1 + F * t / S) ^ -0.5
    const LEECH = 6;
    const KINDS = { q: "Revise", cmd: "Command", code: "Code", table: "Table", cloze: "Fill in", mine: "My card" };
    const clampN = (x, a, b) => Math.min(b, Math.max(a, x));
    const cardId = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
    const cardsKey = (slug) => "cards:" + slug;
    const cardsOf = (slug) => { const v = load(cardsKey(slug), {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
    const dayKey = (t) => { const d = new Date(t || Date.now()); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const startOfDay = (t) => { const d = new Date(t || Date.now()); d.setHours(0, 0, 0, 0); return d.getTime(); };
    const addDays = (t, n) => { const d = new Date(startOfDay(t)); d.setDate(d.getDate() + n); return d.getTime(); }; // survives daylight saving changes
    const isLive = (p, now) => !(p && (p.x || (p.bu && p.bu > now)));
    const cardsTotal = (slug, n) => {
        if (!okSlug(slug) || !Number.isInteger(n) || n <= 0) return;
        let m = load("library-cards", {});
        if (!m || typeof m !== "object" || Array.isArray(m)) m = {}; // a damaged map is started again
        if (m[slug] !== n) { m[slug] = n; save("library-cards", m); }
    };
    window.__cardsTotal = cardsTotal;
    // For the library card: deck size (known once the whole deck was opened on some device), cards studied, cards due now
    window.__cardsStat = (slug) => {
        if (!okSlug(slug)) return { total: 0, seen: 0, due: 0 };
        const now = Date.now(), all = Object.values(cardsOf(slug)).filter((c) => c && c.t && isLive(c, now));
        const m = load("library-cards", {}), total = m && Number.isInteger(m[slug]) && m[slug] > 0 ? m[slug] : 0;
        return { total, seen: all.length, due: all.filter((c) => c.due <= now).length };
    };
    window.__cardsDue = (slug) => { const now = Date.now(); return okSlug(slug) ? Object.values(cardsOf(slug)).filter((c) => c && c.t && c.due <= now && isLive(c, now)).length : 0; };
    const fcSettings = () => {
        const s = load("fc-settings", {});
        const k = s && typeof s.kinds === "object" && s.kinds ? s.kinds : {};
        return {
            newPerDay: clampN(Number.isFinite(parseInt(s.newPerDay, 10)) ? parseInt(s.newPerDay, 10) : 20, 0, 500),
            revPerDay: clampN(Number.isFinite(parseInt(s.revPerDay, 10)) ? parseInt(s.revPerDay, 10) : 200, 0, 5000),
            ret: [0.8, 0.85, 0.9, 0.95].includes(+s.ret) ? +s.ret : 0.9,
            exam: /^\d{4}-\d{2}-\d{2}$/.test(s.exam || "") ? s.exam : "",
            kinds: { q: k.q !== 0, cmd: k.cmd !== 0, code: k.code !== 0, table: k.table !== 0, cloze: k.cloze !== 0, mine: k.mine !== 0 },
        };
    };
    const saveSettings = (set) => save("fc-settings", { newPerDay: set.newPerDay, revPerDay: set.revPerDay, ret: set.ret, exam: set.exam, kinds: Object.fromEntries(Object.entries(set.kinds).map(([a, b]) => [a, b ? 1 : 0])) });

    // FSRS: the next memory state after answering g (1 Again, 2 Hard, 3 Good, 4 Easy)
    const d0 = (g) => clampN(FSRS_W[4] - Math.exp(FSRS_W[5] * (g - 1)) + 1, 1, 10);
    const fsrsNext = (p, g, now) => {
        const w = FSRS_W;
        if (!p || !p.t) return { s: clampN(w[g - 1], 0.1, 36500), d: d0(g), r: 1, l: 0 };
        const s0 = p.s || (p.b > 0 ? GAPS[p.b - 1] : 0.4), dd = p.d || 5;
        const R = Math.pow(1 + FSRS_F * Math.max(0, (now - p.t) / DAY) / s0, -0.5);
        let d = dd + (-w[6] * (g - 3)) * (10 - dd) / 9;
        d = clampN(w[7] * d0(4) + (1 - w[7]) * d, 1, 10);
        const el = Math.max(0, (now - p.t) / DAY);
        // Seen again the same day (a relearning step, or a second look): FSRS's short-term rule, so stability moves a little, not as if a day passed
        const s = el < 1 && startOfDay(now) === startOfDay(p.t)
            ? (g >= 3 ? Math.max(s0, s0 * Math.exp(w[17] * (g - 3 + w[18]))) : s0 * Math.exp(w[17] * (g - 3 + w[18])))
            : g === 1
            ? Math.min(s0, w[11] * Math.pow(d, -w[12]) * (Math.pow(s0 + 1, w[13]) - 1) * Math.exp(w[14] * (1 - R)))
            : s0 * (1 + Math.exp(w[8]) * (11 - d) * Math.pow(s0, -w[9]) * (Math.exp(w[10] * (1 - R)) - 1) * (g === 2 ? w[15] : 1) * (g === 4 ? w[16] : 1));
        return { s: clampN(s, 0.1, 36500), d, r: (p.r || 0) + 1, l: (p.l || 0) + (g === 1 ? 1 : 0) };
    };
    const MAX_IV = 36500; // a century: long enough for anything, short enough to stay a real date
    const ivOf = (s, ret) => Math.min(MAX_IV, Math.max(1, Math.round(s / FSRS_F * (Math.pow(ret, -2) - 1))));
    // Like Anki: intervals of 3 days and more move by a few percent at random, so cards learned together don't all come back on the same day
    const fuzzIv = (days, cap) => {
        if (days < 2.5) return days;
        let d = 1;
        [[2.5, 7, 0.15], [7, 20, 0.1], [20, Infinity, 0.05]].forEach(([a, b, f]) => { d += f * Math.max(0, Math.min(days, b) - a); });
        const lo = Math.max(2, Math.round(days - d)), hi = Math.min(MAX_IV, Math.round(days + d));
        const v = lo + Math.floor(Math.random() * (hi - lo + 1));
        return cap ? Math.max(1, Math.min(v, cap)) : v;
    };
    const examCap = (set, now) => { if (!set.exam) return 0; const left = Math.ceil((Date.parse(set.exam + "T00:00:00") - startOfDay(now)) / DAY); return left > 1 ? Math.floor(left / 2) : 0; };
    // The four choices with their next interval in days (0 = again in 10 minutes)
    const choices = (p, now, set) => {
        const out = [1, 2, 3, 4].map((g) => { const n = fsrsNext(p, g, now); return { g, n, days: g === 1 ? 0 : ivOf(n.s, set.ret) }; });
        if (out[2].days <= out[1].days) out[2].days = out[1].days + 1;
        if (out[3].days <= out[2].days) out[3].days = out[2].days + 1;
        if (set.exam) {
            const left = Math.ceil((Date.parse(set.exam + "T00:00:00") - startOfDay(now)) / DAY);
            if (left > 1) out.forEach((o) => { if (o.g > 1) o.days = Math.max(1, Math.min(o.days, Math.floor(left / 2))); });
        }
        return out;
    };
    // The same scheduler for things that are not flashcards (practice problems): g 1 Again (back tomorrow), 2 Hard, 3 Good, 4 Easy
    window.__fsrsPlan = (p, g, now) => {
        now = now || Date.now(); g = Math.max(1, Math.min(4, Math.round(+g) || 3));
        const set = fcSettings(), p0 = p && p.t ? p : null;
        const o = choices(p0, now, set).find((x) => x.g === g);
        const days = g === 1 ? 1 : fuzzIv(o.days, examCap(set, now));
        return { s: o.n.s, d: o.n.d, r: o.n.r, l: (p0 ? p0.l || 0 : 0) + (g === 1 ? 1 : 0), t: now, due: addDays(now, days) };
    };
    const fmtIv = (days) => days <= 0 ? "10m" : days < 31 ? days + "d" : days < 365 ? Math.round(days / 30) + "mo" : (Math.round(days / 36.5) / 10) + "y";
    const when = (t) => { const d = Math.round((startOfDay(t) - startOfDay()) / DAY); return d <= 0 ? "today" : d === 1 ? "tomorrow" : "in " + d + " days"; };
    const slugH = (t) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
    const plainOf = (html) => { const d = document.createElement("div"); d.innerHTML = html; return d.textContent.replace(/\s+/g, " ").trim(); };

    // Commands from a shell block: [{ c, d }], d = the # comment lines above (or after) the command
    const SHELL = ["bash", "sh", "zsh", "shell", "powershell", "ps1", "pwsh", "cmd", "bat", "fish"];
    const shellPairs = (text) => {
        const out = [];
        let cur = "", note = [], skip = false;
        text.split(/\r?\n/).forEach((l) => {
            const t = l.trim();
            if (!t) { skip = false; note = []; if (!cur) return; }
            if (!cur && (t[0] === "#" || /^(REM |::)/.test(t))) {
                const txt = t.replace(/^(#+|REM|::)\s*/, "");
                if (/^(example |sample |expected |typical )?(output|result|results|response)\b/i.test(txt)) { skip = true; note = []; } else if (!skip && txt) note.push(txt);
                return;
            }
            if (skip) return;
            if (/(\\|`)$/.test(t) && !/\\\\$/.test(t)) { cur += t.slice(0, -1) + " "; return; }
            let c = (cur + t).trim();
            cur = "";
            let d = note.join(" ");
            note = [];
            const tc = c.match(/^([^"'`]*?\S)\s+#\s+(.+)$/);
            if (tc) { c = tc[1]; d = d ? d + " " + tc[2] : tc[2]; }
            if (/^[\d"'{}[\]|+=_*─│├└<-]/.test(c) && !/^(\.\/|-\w)/.test(c)) return;
            if (c && d && c.length <= 400) out.push({ c, d });
        });
        return out;
    };

    // Cards from a page (the live one, or a parsed chapter). where: a label;
    // base: the page's path, so a card can link back to its section
    window.__cardsFrom = function (root, where, base) {
        base = base || location.pathname;
        const out = [], seen = new Set();
        const headOf = (n) => { // nearest h2 above n
            let h = null;
            root.querySelectorAll("h2").forEach((x) => { if (x.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) h = x; });
            return h;
        };
        const headText = (h) => h ? [...h.childNodes].filter((n) => !(n.classList && n.classList.contains("heading-anchor"))).map((n) => n.textContent).join("").trim() : "";
        const put = (c, h) => {
            if (!c.id || seen.has(c.id)) return;
            seen.add(c.id);
            const t = headText(h);
            c.where = [where, t].filter(Boolean).join(" › ");
            c.href = base + (h ? "#" + (h.id || slugH(t)) : "");
            out.push(c);
        };
        // 1. The revise questions
        root.querySelectorAll("details").forEach((el) => {
            if (el.parentElement && el.parentElement.closest("details")) return;
            const sum = el.querySelector(":scope > summary");
            const qt = sum ? sum.textContent.trim() : "";
            if (!qt) return;
            const a = document.createElement("div");
            [...el.childNodes].forEach((n) => { if (n !== sum) a.appendChild(document.importNode(n, true)); });
            a.querySelectorAll("button, script, .heading-anchor").forEach((x) => x.remove());
            a.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
            a.querySelectorAll("mark.hl").forEach((m) => m.replaceWith(...m.childNodes));
            const q = document.importNode(sum, true);
            q.querySelectorAll("mark.hl").forEach((m) => m.replaceWith(...m.childNodes));
            const qh = q.querySelector("code") ? q.innerHTML : q.innerHTML.replace(/`([^`<>]+)`/g, "<code>$1</code>");
            put({ id: cardId(qt), k: "q", q: qh, a: a.innerHTML }, headOf(el));
        });
        // 2. Commands and code blocks
        root.querySelectorAll("pre > code").forEach((code) => {
            if (code.closest("details, .bk-map, .markmap")) return;
            const lang = ((code.className.match(/language-([a-z0-9_+-]+)/) || [])[1] || "").toLowerCase();
            if (lang === "markmap" || lang === "mermaid") return;
            const text = code.textContent.replace(/\s+$/, "");
            const h = headOf(code);
            if (SHELL.includes(lang)) {
                shellPairs(text).slice(0, 12).forEach((p) => {
                    put({ id: cardId("cmd:" + p.c), k: "cmd", q: "<p>What does this command do?</p><pre><code>" + esc(p.c) + "</code></pre>", a: "<p>" + esc(p.d) + "</p>" }, h);
                });
                return;
            }
            if (text.length < 20 || text.split("\n").length > 40) return;
            if (!/^(json|yaml|yml|hcl|terraform|python|py|javascript|js|ts|typescript|sql|xml|html|toml|ini|go|java|ruby|rb|rust|c|cpp|css|dockerfile)$/.test(lang)) return; // diagrams and pasted output make poor cards
            let n = code.parentElement;
            while (n.parentElement && n.parentElement !== root && !n.previousElementSibling) n = n.parentElement;
            const prev = n.previousElementSibling;
            const lead = prev && /^(P|H[3-6]|LI|BLOCKQUOTE)$/.test(prev.tagName) ? prev.textContent.replace(/#$/, "").replace(/\s+/g, " ").trim() : "";
            if (lead.length < 32 || lead.length > 300) return;
            const body = text.split("\n").slice(0, 16).join("\n");
            put({ id: cardId("code:" + text.slice(0, 240)), k: "code", q: "<p>What is this " + esc(lang && lang !== "text" && lang !== "plain" ? lang : "code") + " for?</p><pre><code>" + esc(body) + "</code></pre>", a: "<p>" + esc(lead) + "</p>" }, h);
        });
        // 3. Table rows
        root.querySelectorAll("table").forEach((tb) => {
            if (tb.closest("details")) return;
            const rows = [...tb.querySelectorAll("tr")];
            if (rows.length < 2) return;
            const head = [...rows[0].children].map((c) => c.textContent.trim());
            if (head.length < 2 || head.length > 5) return;
            const h = headOf(tb);
            rows.slice(1, 31).forEach((tr) => {
                const cells = [...tr.children];
                const first = (cells[0] ? cells[0].textContent : "").replace(/\s+/g, " ").trim();
                if (!first || first.length > 90 || cells.length < 2) return;
                const rest = cells.slice(1).map((c, i) => ({ h: head[i + 1] || "", v: c.innerHTML.trim() })).filter((x) => plainOf(x.v));
                if (!rest.length) return;
                put({ id: cardId("tbl:" + head.join("|") + ":" + first), k: "table", q: "<p>" + esc(head[0] || "Item") + ": <strong>" + esc(first) + "</strong></p><p class=\"fc__hint\">Recall: " + esc(head.slice(1).join(", ")) + "</p>", a: rest.map((x) => "<p><strong>" + esc(x.h) + ":</strong> " + x.v + "</p>").join("") }, h);
            });
        });
        // 4. Fill in the bold term
        let nz = 0;
        root.querySelectorAll("p, li").forEach((el) => {
            if (nz >= 25 || el.closest("details, blockquote, pre, table, .bk-map, .hl-slot, nav, header")) return;
            const hd = headOf(el);
            if (hd && /^(demo|lab|task|step)\b/i.test(headText(hd))) return; // click-through steps are not facts
            const st = [...el.querySelectorAll("strong, b")].find((x) => x.closest("p, li") === el && !x.closest("code, a"));
            if (!st) return;
            const term = st.textContent.trim();
            const copy = el.cloneNode(true);
            copy.querySelectorAll("ul, ol, button, .heading-anchor").forEach((x) => x.remove());
            const full = copy.textContent.replace(/\s+/g, " ").trim();
            if (/^(navigate|click|select|choose|enter|type|open|go to|verify|copy|paste|scroll|press|on the|in the|from the)\b/i.test(full)) return;
            if (/\b(click|select|choose|navigate to|open|enter|type|press|tab|button|menu|console)\s*$/i.test(full.slice(0, full.indexOf(term)))) return;
            if (term.length < 3 || term.length > 40 || full.length < 40 || full.length > 280 || full.length - term.length < 25) return;
            const mark = [...copy.querySelectorAll("strong, b")].find((x) => x.textContent.trim() === term);
            if (!mark) return;
            const ans = copy.cloneNode(true);
            const qn = copy;
            const blank = document.createElement("span");
            blank.className = "fc__cloze";
            blank.textContent = "[…]";
            mark.replaceWith(blank);
            nz++;
            put({ id: cardId("cz:" + full), k: "cloze", q: "<p>" + qn.innerHTML + "</p>", a: "<p>" + ans.innerHTML + "</p>" }, headOf(el));
        });
        return out;
    };

    // ── Resume: leave for the notes from a card and come back to the same card ──
    const RESUME = "fc-resume";
    const readResume = () => { const r = load(RESUME, null); return r && typeof r === "object" && okSlug(r.slug) && Array.isArray(r.ids) && Date.now() - (r.ts || 0) < 36e5 * 12 && /^\/(?!\/)\S*$/.test(String(r.origin || "")) && !String(r.origin).includes("\\") ? r : null; };
    window.__fcResumeChip = function (root) {
        document.querySelectorAll(".fc-chip").forEach((x) => x.remove());
        const r = readResume();
        if (!r || document.querySelector(".fc")) return;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "fc-chip";
        const left = Math.max(0, r.ids.length - r.i);
        b.innerHTML = `<span aria-hidden="true">↩</span> Back to flashcards <small>${left} left</small>`;
        b.addEventListener("click", () => {
            const origin = r.origin || "";
            if (origin.split("#")[0] === location.pathname + location.search && window.__fcLaunch) { b.remove(); window.__fcLaunch(r); }
            else { location.href = origin.split("#")[0] + "#fc=resume"; if (origin.split("#")[0] === location.pathname + location.search) location.reload(); }
        });
        (root || document.body).appendChild(b);
    };
    // Pages with a deck register __fcLaunch; coming back with #fc=resume reopens the deck
    window.__fcAuto = function () {
        if (location.hash !== "#fc=resume") return;
        const r = readResume();
        history.replaceState(null, "", location.pathname + location.search);
        if (r && window.__fcLaunch) window.__fcLaunch(r);
    };

    // The review screen. cards: the deck's cards; opts: { scope, resume }
    window.__flashcards = function (slug, title, cards0, full, onClose, opts) {
        opts = opts || {};
        if (!okSlug(slug) || !cards0.length) return;
        document.querySelectorAll(".fc, .fc-chip").forEach((x) => x.remove());
        const cards = [], ids = new Set();
        cards0.forEach((c) => { if (!ids.has(c.id)) { ids.add(c.id); cards.push(c); } });
        const byId = new Map(cards.map((c) => [c.id, c]));
        // The whole deck's size, for the library card (kept with the notes, so other devices show it too)
        if (full || opts.whole) cardsTotal(slug, cards.length);
        const prog = cardsOf(slug);
        let set = fcSettings();
        const logKey = "cards-log:" + slug, dayStore = "cards-day:" + slug;
        let log = load(logKey, {});
        let day = load(dayStore, null);
        if (!day || day.d !== dayKey()) day = { d: dayKey(), n: 0, r: 0 };
        const persist = () => { save(cardsKey(slug), prog); save(logKey, log); save(dayStore, day); };
        const prev = document.activeElement;
        const el = document.createElement("div");
        el.className = "fc";
        el.innerHTML = `<div class="pal__scrim"></div><div class="fc__box" role="dialog" aria-modal="true" aria-label="Flashcards" tabindex="-1"><div class="fc__head"><span class="fc__title">Flashcards <small>${esc(title)}</small></span><span class="fc__n"></span><button type="button" class="fc__x" aria-label="Close">×</button></div>
<div class="fc__tabs" role="tablist"><button type="button" role="tab" data-tab="study">Study</button><button type="button" role="tab" data-tab="browse">Browse</button><button type="button" role="tab" data-tab="stats">Stats</button><button type="button" role="tab" data-tab="settings">Settings</button></div>
<div class="fc__bar"><span></span></div><div class="fc__body"></div><div class="fc__foot"></div></div>`;
        document.body.appendChild(el);
        document.documentElement.classList.add("fc-open");
        const box = el.querySelector(".fc__box"), body = el.querySelector(".fc__body"), foot = el.querySelector(".fc__foot"), bar = el.querySelector(".fc__bar span"), nEl = el.querySelector(".fc__n");
        let tab = "study", deck = [], i = 0, run = false, practice = false, shown = false, sess = { n: 0, ok: 0 }, undo = null, shownAt = 0, bq = { q: "", f: "all", k: "all", more: 200 };

        const live = () => cards.filter((c) => set.kinds[c.k || "q"]);
        const reviewed = (c) => prog[c.id] && prog[c.id].t;
        const counts = () => {
            const now = Date.now(), L = live().filter((c) => isLive(prog[c.id], now));
            const due = L.filter((c) => reviewed(c) && prog[c.id].due <= now).length;
            const fresh = L.filter((c) => !reviewed(c)).length;
            return { due, fresh, newLeft: Math.min(fresh, Math.max(0, set.newPerDay - day.n)), revLeft: Math.min(due, Math.max(0, set.revPerDay - day.r)), all: L.length };
        };
        const queue = (mode) => {
            const now = Date.now(), L = live().filter((c) => isLive(prog[c.id], now));
            let due = L.filter((c) => reviewed(c) && prog[c.id].due <= now).sort((a, b) => prog[a.id].due - prog[b.id].due);
            let fresh = L.filter((c) => !reviewed(c));
            if (mode === "weak") return L.filter((c) => reviewed(c) && ((prog[c.id].l || 0) > 0 || (prog[c.id].d || 5) >= 7)).sort((a, b) => (prog[b.id].d || 5) - (prog[a.id].d || 5));
            if (mode === "all") return due.concat(fresh);
            if (mode === "more") return fresh.slice(0, 10);
            return due.slice(0, Math.max(0, set.revPerDay - day.r)).concat(fresh.slice(0, Math.max(0, set.newPerDay - day.n)));
        };
        // Practise by last answer: the cards whose last answer was Again, Hard, Good or Easy (or leeches, or never seen),
        // any time. A card that isn't due yet keeps its schedule: only its last answer is updated
        const lastG = (c) => (prog[c.id] && prog[c.id].t ? prog[c.id].g || 0 : -1);
        const PRACT = [["g1", "Again"], ["g2", "Hard"], ["g3", "Good"], ["g4", "Easy"], ["leech", "Leeches"], ["new", "Never seen"]];
        const practList = (key) => {
            const now = Date.now(), L = live().filter((c) => isLive(prog[c.id], now));
            if (key === "new") return L.filter((c) => !reviewed(c));
            if (key === "leech") return L.filter((c) => reviewed(c) && (prog[c.id].lc || (prog[c.id].l || 0) >= LEECH));
            const g = +key.slice(1);
            return L.filter((c) => lastG(c) === g).sort((a, b) => (prog[a.id].t || 0) - (prog[b.id].t || 0));
        };
        const startRun = (list, pr) => { practice = !!pr; deck = list; i = 0; run = true; shown = false; sess = { n: 0, ok: 0 }; undo = null; tab = "study"; render(); };

        function tabs() { el.querySelectorAll("[data-tab]").forEach((b) => { b.setAttribute("aria-selected", String(b.dataset.tab === tab)); b.classList.toggle("is-on", b.dataset.tab === tab); }); }
        function render() {
            tabs();
            if (tab === "study") return run ? draw() : overview();
            nEl.textContent = ""; bar.style.width = "0";
            if (tab === "browse") return browse();
            if (tab === "stats") return stats();
            return settings();
        }
        function overview() {
            const c = counts(), rs = readResume();
            const kc = {}; cards.forEach((x) => { kc[x.k || "q"] = (kc[x.k || "q"] || 0) + 1; });
            const pc = PRACT.map(([k, n]) => [k, n, practList(k).length]).filter((x) => x[2]);
            const graded = cards.some((x) => prog[x.id] && prog[x.id].g);
            nEl.textContent = c.all + " cards";
            bar.style.width = "0";
            const todo = c.revLeft + c.newLeft;
            body.innerHTML = `<div class="fc__ov"><div class="fc__stats3"><div><b>${c.revLeft}</b><span>to review${c.due > c.revLeft ? " (" + c.due + " due)" : ""}</span></div><div><b>${c.newLeft}</b><span>new${c.fresh > c.newLeft ? " (" + c.fresh + " not seen)" : ""}</span></div><div><b>${day.n + day.r}</b><span>done today</span></div></div>
<p class="fc__lbl">Card types in this deck <small>tap to include or leave out</small></p>
<div class="fc__kinds">${Object.keys(KINDS).filter((k) => kc[k]).map((k) => `<button type="button" class="fc__kind${set.kinds[k] ? " is-on" : ""}" data-kind="${k}" aria-pressed="${set.kinds[k]}">${KINDS[k]} <b>${kc[k]}</b></button>`).join("")}</div>
${pc.length ? `<p class="fc__lbl">Practise by your last answer <small>tap to study just those now</small></p>
<div class="fc__kinds fc__pract">${pc.map(([k, n, m]) => `<button type="button" class="fc__kind fc__pk" data-pract="${k}" data-g="${k}">${n} <b>${m}</b></button>`).join("")}</div>${graded ? "" : '<p class="fc__note fc__note--sm">Again, Hard, Good and Easy fill in as you answer cards from now on.</p>'}` : ""}
${set.exam ? `<p class="fc__note">Exam on ${esc(set.exam)}: reviews are packed to finish before then.</p>` : ""}
${todo === 0 ? `<p class="fc__note">${c.all ? "You're done for today. Come back tomorrow, or study ahead below." : "No cards for the types selected."}</p>` : ""}</div>`;
            foot.innerHTML = `${todo ? `<button type="button" class="btn btn-primary" data-do="start">Study ${todo} card${todo === 1 ? "" : "s"}</button>` : ""}${!todo && c.fresh ? '<button type="button" class="btn btn-primary" data-do="more">Study 10 more new cards</button>' : ""}${rs && rs.slug === slug ? `<button type="button" class="btn btn-ghost" data-do="resume">Continue where I left off (${Math.max(0, rs.ids.length - rs.i)} left)</button>` : ""}<button type="button" class="btn btn-ghost" data-do="all">Study all, ignore limits</button><button type="button" class="btn btn-ghost" data-do="weak">Weak cards</button>`;
            const f = foot.querySelector(".btn"); if (f) f.focus({ preventScroll: true });
        }
        function draw() {
            if (i >= deck.length) return finish();
            const c = deck[i], p = prog[c.id];
            nEl.textContent = i + 1 + " of " + deck.length;
            bar.style.width = (100 * i) / deck.length + "%";
            const lc = p && p.l >= LEECH;
            body.innerHTML = `<p class="fc__where"><span class="fc__badge" data-k="${c.k || "q"}">${KINDS[c.k || "q"]}</span> ${esc(c.where)}${reviewed(c) ? "" : ' <span class="fc__new">New</span>'}${lc ? ' <span class="fc__leech" title="You keep missing this one: try a mnemonic or suspend it">Leech</span>' : ""}${practice && p && p.t && p.due > Date.now() ? ' <span class="fc__new" title="Not due yet: your answer is noted, and its review date stays the same">Practice</span>' : ""}</p><div class="fc__q">${c.q}</div>${shown ? `<div class="fc__a prose">${c.a || "<p>(No answer written.)</p>"}</div>` : ""}`;
            body.querySelectorAll("pre > code").forEach((x) => { if (!x.children.length) codeColor.colorEl(x, c.k === "cmd" ? "shell" : ""); });
            if (shown) {
                const ch = choices(p && p.t ? p : null, Date.now(), set);
                foot.innerHTML = `<div class="fc__rate">${ch.map((o) => `<button type="button" class="btn fc__r${o.g}" data-do="r${o.g}"><span>${["Again", "Hard", "Good", "Easy"][o.g - 1]} <kbd>${o.g}</kbd></span><small>${fmtIv(o.days)}</small></button>`).join("")}</div><div class="fc__tools"><button type="button" class="cs-linkbtn" data-do="notes">Open in notes ↗ <kbd>O</kbd></button><button type="button" class="cs-linkbtn" data-do="suspend">Suspend <kbd>S</kbd></button>${undo ? '<button type="button" class="cs-linkbtn" data-do="undo">Undo <kbd>Z</kbd></button>' : ""}</div>`;
                box.focus({ preventScroll: true });
            } else {
                foot.innerHTML = `<button type="button" class="btn btn-primary" data-do="show">Show answer <kbd>Space</kbd></button><div class="fc__tools"><button type="button" class="cs-linkbtn" data-do="notes">I don't know it: open in notes ↗ <kbd>O</kbd></button>${undo ? '<button type="button" class="cs-linkbtn" data-do="undo">Undo <kbd>Z</kbd></button>' : ""}</div>`;
                foot.querySelector(".btn").focus({ preventScroll: true });
                shownAt = Date.now();
            }
        }
        function finish() {
            run = false;
            bar.style.width = "100%"; nEl.textContent = "";
            const next = Object.values(prog).filter((p) => p && p.t && isLive(p, Date.now())).map((p) => p.due).sort((a, b) => a - b)[0];
            const c = counts();
            safe(() => LS.removeItem(RESUME));
            body.innerHTML = `<div class="fc__end"><p class="fc__big">${sess.n ? Math.round((100 * sess.ok) / sess.n) + "%" : "0"}</p><p>${sess.n} reviewed${sess.n ? ", " + sess.ok + " remembered" : ""}</p>${next ? `<p class="fc__next">Next review ${when(next)}.</p>` : ""}</div>`;
            foot.innerHTML = `${c.fresh ? '<button type="button" class="btn btn-primary" data-do="more">Study 10 more new cards</button>' : ""}<button type="button" class="btn btn-ghost" data-do="overview">Back to overview</button><button type="button" class="btn btn-ghost" data-do="close">Close</button>`;
            foot.querySelector(".btn").focus({ preventScroll: true });
        }
        function rate(g) {
            const c = deck[i], now = Date.now();
            const p0 = prog[c.id] && prog[c.id].t ? prog[c.id] : null;
            const o = choices(p0, now, set).find((x) => x.g === g);
            const was = prog[c.id] ? JSON.parse(JSON.stringify(prog[c.id])) : null;
            const lk = dayKey(now);
            const l0 = log[lk] ? log[lk].slice() : null;
            const days = g === 1 ? 0 : fuzzIv(o.days, examCap(set, now));
            const early = practice && p0 && p0.due > now; // practised before it was due: only the last answer changes
            const np = early ? Object.assign({}, p0, { g }) : Object.assign({}, prog[c.id] || {}, { s: o.n.s, d: o.n.d, r: o.n.r, l: (p0 ? p0.l || 0 : 0) + (g === 1 ? 1 : 0), t: now, due: g === 1 ? now + 10 * 6e4 : addDays(now, days), g });
            delete np.b;
            if (np.l >= LEECH) np.lc = 1;
            prog[c.id] = np;
            if (!early) { if (p0) day.r++; else day.n++; }
            const row = log[lk] || [0, 0];
            row[0]++; if (g > 1) row[1]++;
            log[lk] = row;
            const keys = Object.keys(log).sort();
            if (keys.length > 400) keys.slice(0, keys.length - 400).forEach((k) => delete log[k]);
            sess.n++; if (g > 1) sess.ok++;
            let ins = -1;
            if (g === 1) { ins = Math.min(deck.length, i + 4); deck.splice(ins, 0, c); }
            persist();
            undo = { c, was, l0, lk, wasNew: !p0, i, ins, ok: g > 1, early };
            i++; shown = false;
            draw();
        }
        function doUndo() {
            if (!undo) return;
            const u = undo; undo = null;
            if (u.was) prog[u.c.id] = u.was; else delete prog[u.c.id];
            if (!u.early) { if (u.wasNew) day.n = Math.max(0, day.n - 1); else day.r = Math.max(0, day.r - 1); }
            if (u.l0) log[u.lk] = u.l0; else delete log[u.lk];
            sess.n = Math.max(0, sess.n - 1); if (u.ok) sess.ok = Math.max(0, sess.ok - 1);
            if (u.ins >= 0) deck.splice(u.ins, 1);
            i = u.i; shown = false; run = true;
            persist(); render();
        }
        function suspend() {
            const c = deck[i]; if (!c) return;
            prog[c.id] = Object.assign({}, prog[c.id] || {}, { x: 1 });
            deck.splice(i, 1); shown = false; undo = null; persist(); draw();
        }
        function openNotes() {
            const c = deck[i] || cards.find((x) => x.id === (opts.cur || ""));
            if (!c || !c.href) return;
            const origin = location.pathname + location.search;
            save(RESUME, { slug, title, origin, scope: opts.scope || null, ids: deck.map((x) => x.id), i, ts: Date.now() });
            const same = c.href.split("#")[0] === location.pathname;
            if (same) { close(true); location.hash = c.href.split("#")[1] || ""; if (window.__fcResumeChip) window.__fcResumeChip(); }
            else location.href = c.href;
        }
        function close(keepResume) {
            el.remove();
            document.documentElement.classList.remove("fc-open");
            document.removeEventListener("keydown", onKey, true);
            if (keepResume !== true) safe(() => LS.removeItem(RESUME)); // closing means you're done; leaving for the notes keeps it
            if (prev && prev.isConnected) prev.focus({ preventScroll: true });
            if (onClose) onClose();
        }

        // Browse: every card with its state
        function stateOf(c) {
            const p = prog[c.id], now = Date.now();
            if (p && p.x) return "suspended";
            if (!reviewed(c)) return "new";
            if (p.l >= LEECH) return "leech";
            if (p.due <= now) return "due";
            return (p.s || 0) >= 21 ? "mature" : "learning";
        }
        function browse() {
            nEl.textContent = cards.length + " cards";
            const q = bq.q.toLowerCase();
            const rows = cards.filter((c) => (bq.k === "all" || (c.k || "q") === bq.k) && (bq.f === "all" || stateOf(c) === bq.f) && (!q || (c._t || (c._t = plainOf(c.q) + " " + plainOf(c.a) + " " + c.where).toLowerCase()).includes(q)));
            foot.innerHTML = "";
            body.innerHTML = `<div class="fc__bt"><input type="search" class="fc__search" placeholder="Search cards" value="${esc(bq.q)}" aria-label="Search cards"><select data-bf aria-label="State">${["all", "new", "due", "learning", "mature", "leech", "suspended"].map((s) => `<option value="${s}"${bq.f === s ? " selected" : ""}>${s === "all" ? "All states" : s[0].toUpperCase() + s.slice(1)}</option>`).join("")}</select><select data-bk aria-label="Type"><option value="all">All types</option>${Object.keys(KINDS).map((k) => `<option value="${k}"${bq.k === k ? " selected" : ""}>${KINDS[k]}</option>`).join("")}</select></div><p class="fc__note">${rows.length} card${rows.length === 1 ? "" : "s"}</p><div class="fc__rows">${rows.slice(0, bq.more).map((c) => {
                const p = prog[c.id], st = stateOf(c);
                const info = !reviewed(c) ? "New" : st === "suspended" ? "Suspended" : (p.due <= Date.now() ? "Due now" : "Due " + when(p.due)) + " · " + (p.l || 0) + " lapse" + (p.l === 1 ? "" : "s");
                return `<div class="fc__row" data-id="${c.id}"><div class="fc__row__t"><span class="fc__badge" data-k="${c.k || "q"}">${KINDS[c.k || "q"]}</span> ${esc(plainOf(c.q).slice(0, 140))}<small>${esc(c.where)} · ${info}</small></div><div class="fc__row__b">${c.href ? '<button type="button" class="cs-linkbtn" data-rowdo="open">Open ↗</button>' : ""}${c.k === "mine" ? '<button type="button" class="cs-linkbtn" data-rowdo="cdel">Delete</button>' : ""}<button type="button" class="cs-linkbtn" data-rowdo="sus">${st === "suspended" ? "Unsuspend" : "Suspend"}</button>${reviewed(c) ? '<button type="button" class="cs-linkbtn" data-rowdo="reset">Reset</button>' : ""}</div></div>`;
            }).join("")}</div>${rows.length > bq.more ? '<p class="fc__more"><button type="button" class="btn btn-ghost" data-rowdo="more">Show more</button></p>' : ""}`;
        }
        // Stats
        function stats() {
            nEl.textContent = "";
            const now = Date.now(), all = Object.values(prog).filter((p) => p && p.t);
            const bucket = { new: cards.filter((c) => !reviewed(c)).length, learning: 0, young: 0, mature: 0 };
            cards.forEach((c) => { const p = prog[c.id]; if (!reviewed(c)) return; const s = p.s || 0; if (s >= 21) bucket.mature++; else if (s >= 3) bucket.young++; else bucket.learning++; });
            let streak = 0, sd = startOfDay();
            if (!(log[dayKey(sd)] || [0])[0]) sd = addDays(sd, -1); // today empty: count back from yesterday
            while (streak < 2000 && (log[dayKey(sd)] || [0])[0] > 0) { streak++; sd = addDays(sd, -1); }
            let tot = 0, okN = 0;
            for (let k = 0; k < 30; k++) { const r = log[dayKey(addDays(Date.now(), -k))]; if (r) { tot += r[0]; okN += r[1]; } }
            const today = log[dayKey()] || [0, 0];
            const fc = Array(14).fill(0);
            all.forEach((p) => { if (!isLive(p, now)) return; const d = Math.max(0, Math.round((startOfDay(p.due) - startOfDay()) / DAY)); if (d < 14) fc[d]++; });
            const mx = Math.max(1, ...fc);
            const cells = []; const first = addDays(Date.now(), -83);
            for (let k = 0; k < 84; k++) { const t = addDays(first, k), r = log[dayKey(t)], n = r ? r[0] : 0; cells.push(`<i class="fc__hm" data-l="${n === 0 ? 0 : n < 5 ? 1 : n < 15 ? 2 : n < 30 ? 3 : 4}" title="${dayKey(t)}: ${n} review${n === 1 ? "" : "s"}"></i>`); }
            const wd = Object.values(prog).filter((p) => p && p.l >= LEECH).length;
            foot.innerHTML = "";
            body.innerHTML = `<div class="fc__stats3"><div><b>${today[0]}</b><span>reviews today</span></div><div><b>${tot ? Math.round((100 * okN) / tot) + "%" : "-"}</b><span>remembered, 30 days</span></div><div><b>${streak}</b><span>day streak</span></div></div>
<p class="fc__lbl">Cards</p><div class="fc__stack">${[["new", "New"], ["learning", "Learning"], ["young", "Young"], ["mature", "Mature"]].map(([k, l]) => `<div class="fc__seg" data-k="${k}" style="flex:${bucket[k] || 0.0001}" title="${l}: ${bucket[k]}"></div>`).join("")}</div><p class="fc__legend">${[["new", "New"], ["learning", "Learning (under 3 days)"], ["young", "Young (3 to 21 days)"], ["mature", "Mature (21+ days)"]].map(([k, l]) => `<span data-k="${k}">${l} <b>${bucket[k]}</b></span>`).join("")}${wd ? `<span data-k="leech">Leeches <b>${wd}</b></span>` : ""}</p>
<p class="fc__lbl">Due in the next 14 days</p><div class="fc__fc">${fc.map((n, k) => `<div title="${n} due ${k === 0 ? "today or overdue" : "in " + k + " day" + (k === 1 ? "" : "s")}"><i style="height:${Math.round((100 * n) / mx)}%"></i><span>${k === 0 ? "now" : k}</span></div>`).join("")}</div>
<p class="fc__lbl">Last 12 weeks</p><div class="fc__heat">${cells.join("")}</div>`;
        }
        // Settings
        function settings() {
            nEl.textContent = "";
            foot.innerHTML = "";
            body.innerHTML = `<div class="fc__set">
<label>New cards per day <input type="number" min="0" max="500" value="${set.newPerDay}" data-set="newPerDay"></label>
<label>Reviews per day <input type="number" min="0" max="5000" value="${set.revPerDay}" data-set="revPerDay"></label>
<label>Remember about <select data-set="ret">${[0.8, 0.85, 0.9, 0.95].map((r) => `<option value="${r}"${set.ret === r ? " selected" : ""}>${Math.round(r * 100)}% of cards</option>`).join("")}</select></label>
<p class="fc__hint">Higher means more reviews. 90% is a good balance.</p>
<label>Exam date <input type="date" value="${esc(set.exam)}" data-set="exam"></label>
<p class="fc__hint">With a date set, no card is scheduled later than about half the time left, so everything comes round before the exam. Clear it afterwards.</p>
<p class="fc__lbl">Card types</p><div class="fc__kinds">${Object.keys(KINDS).map((k) => `<button type="button" class="fc__kind${set.kinds[k] ? " is-on" : ""}" data-kind="${k}" aria-pressed="${set.kinds[k]}">${KINDS[k]}</button>`).join("")}</div>
<p class="fc__lbl">Backup</p>
<div class="fc__btns"><button type="button" class="btn btn-ghost" data-act="export">Export progress</button><button type="button" class="btn btn-ghost" data-act="import">Import progress</button><button type="button" class="btn btn-ghost" data-act="anki">Export cards for Anki</button></div>
<p class="fc__hint">Progress is kept in this browser only. Export a file to move it to another device (the file has card ids, ratings and dates, no note text). The Anki file is a tab separated text you import with File &gt; Import (it contains the card text).</p>
<input type="file" accept="application/json,.json" hidden data-file>
<p class="fc__reset"><button type="button" class="cs-linkbtn" data-act="reset">Reset this deck's progress</button></p></div>`;
        }
        const download = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
        const exportAll = () => {
            const data = {};
            for (const key of LS.keys()) { if (/^(cards|cards-log|cards-day):/.test(key) || key === "fc-settings") data[key] = safe(() => JSON.parse(LS.getItem(key))); }
            download("flashcards-progress-" + dayKey() + ".json", JSON.stringify({ v: 1, at: new Date().toISOString(), data }), "application/json");
        };
        const importAll = (text) => {
            let j; try { j = JSON.parse(text); } catch (e) { j = null; }
            if (!j || j.v !== 1 || !j.data || typeof j.data !== "object") return window.__toast && window.__toast("That file isn't a flashcards backup.");
            let n = 0;
            Object.entries(j.data).forEach(([k, v]) => {
                if (!/^(cards|cards-log):[a-z0-9-]+$/.test(k) || !v || typeof v !== "object") return;
                const cur = load(k, {});
                if (k.startsWith("cards:")) { Object.entries(v).forEach(([id, p]) => { if (p && typeof p === "object" && /^[a-z0-9]{1,10}$/.test(id) && Number.isFinite(p.t) && Number.isFinite(p.due) && (!cur[id] || (p.t || 0) > (cur[id].t || 0))) { cur[id] = { s: Number.isFinite(p.s) ? clampN(p.s, 0.1, 36500) : undefined, d: Number.isFinite(p.d) ? clampN(p.d, 1, 10) : undefined, r: Math.max(0, p.r | 0), l: Math.max(0, p.l | 0), t: p.t, due: p.due, x: p.x ? 1 : undefined, b: Number.isFinite(p.b) ? clampN(p.b | 0, 0, 5) : undefined }; n++; } }); }
                else { Object.entries(v).forEach(([d, r]) => { if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Array.isArray(r) && (!cur[d] || r[0] > cur[d][0])) cur[d] = [+r[0] || 0, +r[1] || 0]; }); }
                save(k, cur);
            });
            Object.keys(prog).forEach((k) => delete prog[k]); Object.assign(prog, cardsOf(slug)); log = load(logKey, {});
            if (window.__toast) window.__toast("Imported " + n + " cards.");
            render();
        };
        const ankiTsv = () => {
            const q = (s) => '"' + s.replace(/\s*\n\s*/g, " ").replace(/"/g, '""') + '"';
            const tag = (c) => (slug + "::" + (c.k || "q")).replace(/[^a-z0-9:_-]/gi, "");
            const lines = ["#separator:tab", "#html:true", "#tags column:3"].concat(live().map((c) => [q(c.q), q(c.a + '<p><small>' + esc(c.where) + '</small></p>'), tag(c)].join("\t")));
            download(slug + "-anki-" + dayKey() + ".txt", lines.join("\n"), "text/plain");
        };

        // Events
        const act = (d) => {
            if (d === "show") { shown = true; draw(); }
            else if (/^r[1-4]$/.test(d)) { if (shown) rate(+d[1]); }
            else if (d === "start") startRun(queue("daily"));
            else if (/^pract:(g[1-4]|leech|new)$/.test(d)) { const q = practList(d.slice(6)); if (q.length) startRun(q, true); else render(); }
            else if (d === "more") { const q = queue("more"); if (q.length) startRun(q); else render(); }
            else if (d === "all") startRun(queue("all"));
            else if (d === "weak") { const q = queue("weak"); if (q.length) startRun(q); else if (window.__toast) window.__toast("No weak cards yet. They appear after a few reviews."); }
            else if (d === "resume") { const r = readResume(); if (r) resumeFrom(r); }
            else if (d === "overview") { run = false; render(); }
            else if (d === "notes") openNotes();
            else if (d === "suspend") suspend();
            else if (d === "undo") doUndo();
            else if (d === "close") close();
        };
        const resumeFrom = (r) => {
            const list = r.ids.map((id) => byId.get(id)).filter(Boolean);
            if (!list.length) { run = false; return render(); }
            deck = list; i = clampN(r.i || 0, 0, list.length); run = true; shown = false; sess = { n: 0, ok: 0 }; undo = null; tab = "study"; render();
        };
        el.addEventListener("click", (e) => {
            const t = e.target;
            const tb = t.closest("[data-tab]"); if (tb) { tab = tb.dataset.tab; return render(); }
            const pb = t.closest("[data-pract]");
            if (pb) return act("pract:" + pb.dataset.pract);
            const kb = t.closest("[data-kind]");
            if (kb) { set.kinds[kb.dataset.kind] = !set.kinds[kb.dataset.kind]; if (!Object.values(set.kinds).some(Boolean)) set.kinds[kb.dataset.kind] = true; saveSettings(set); return render(); }
            const a = t.closest("[data-act]");
            if (a) {
                if (a.dataset.act === "export") exportAll();
                else if (a.dataset.act === "import") el.querySelector("[data-file]").click();
                else if (a.dataset.act === "anki") ankiTsv();
                else if (a.dataset.act === "reset" && window.confirm(`Reset flashcard progress for "${title}"? Every card becomes new again.`)) { Object.keys(prog).forEach((k) => delete prog[k]); log = {}; day = { d: dayKey(), n: 0, r: 0 }; persist(); safe(() => LS.removeItem(RESUME)); tab = "study"; run = false; render(); }
                return;
            }
            const rd = t.closest("[data-rowdo]");
            if (rd) {
                const row = rd.closest("[data-id]"), c = row ? byId.get(row.dataset.id) : null, w = rd.dataset.rowdo;
                if (w === "more") { bq.more += 200; return browse(); }
                if (!c) return;
                if (w === "open") { opts.cur = c.id; deck = [c]; i = 0; openNotes(); return; }
                if (w === "sus") { const p = prog[c.id] || {}; if (p.x) delete p.x; else p.x = 1; if (!reviewed(c) && !p.x) delete prog[c.id]; else prog[c.id] = p; persist(); return browse(); }
                if (w === "reset") { delete prog[c.id]; persist(); return browse(); }
                if (w === "cdel") {
                    if (!window.confirm("Delete this card? Its review history goes too.")) return;
                    Promise.resolve(window.__deleteCustomCard(slug, c.id)).then(() => {
                        delete prog[c.id]; persist();
                        const k = cards.findIndex((x) => x.id === c.id); if (k >= 0) cards.splice(k, 1);
                        byId.delete(c.id); deck = deck.filter((x) => x.id !== c.id); browse();
                    });
                }
                return;
            }
            const b = t.closest("[data-do]"); if (b && foot.contains(b)) act(b.dataset.do);
        });
        el.addEventListener("input", (e) => {
            const t = e.target;
            if (t.matches(".fc__search")) { bq.q = t.value; bq.more = 200; const pos = t.selectionStart; browse(); const n = el.querySelector(".fc__search"); n.focus(); n.setSelectionRange(pos, pos); }
        });
        el.addEventListener("change", (e) => {
            const t = e.target;
            if (t.matches("[data-bf]")) { bq.f = t.value; bq.more = 200; browse(); }
            else if (t.matches("[data-bk]")) { bq.k = t.value; bq.more = 200; browse(); }
            else if (t.matches("[data-set]")) {
                const k = t.dataset.set;
                set[k] = k === "ret" ? +t.value : k === "exam" ? t.value : clampN(Number.isFinite(parseInt(t.value, 10)) ? parseInt(t.value, 10) : set[k], 0, k === "revPerDay" ? 5000 : 500);
                saveSettings(set); set = fcSettings();
            } else if (t.matches("[data-file]") && t.files[0]) { const fr = new FileReader(); fr.onload = () => importAll(String(fr.result || "")); fr.readAsText(t.files[0]); t.value = ""; }
        });
        el.querySelector(".fc__x").addEventListener("click", () => close());
        el.querySelector(".pal__scrim").addEventListener("click", () => close());
        const onKey = (e) => {
            const t = e.target;
            if (t && t.closest && t.closest(".ai-card, .hl-pop, .hl-tool")) return; // keys meant for Ask AI or a note beside the two-pane flashcards
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return close(); }
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
            const live2 = tab === "study" && run && i < deck.length;
            if (live2 && !shown && (e.key === " " || e.key === "Enter")) { e.preventDefault(); e.stopPropagation(); act("show"); }
            else if (live2 && shown && /^[1-4]$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); act("r" + e.key); }
            else if (live2 && (e.key === "o" || e.key === "O")) { e.preventDefault(); e.stopPropagation(); openNotes(); }
            else if (live2 && (e.key === "s" || e.key === "S")) { e.preventDefault(); e.stopPropagation(); suspend(); }
            else if (tab === "study" && (e.key === "z" || e.key === "Z")) { e.preventDefault(); e.stopPropagation(); doUndo(); }
            else if (e.key === "Tab") {
                const f = [...box.querySelectorAll("button, a[href], input, select")].filter((x) => !x.hidden && x.offsetParent !== null);
                if (!f.length) return;
                const k = f.indexOf(document.activeElement);
                if (e.shiftKey && k <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
                else if (!e.shiftKey && k === f.length - 1) { e.preventDefault(); f[0].focus(); }
            } else if (!/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End)$/.test(e.key)) e.stopPropagation();
        };
        document.addEventListener("keydown", onKey, true);
        if (opts.resume && opts.resume.ids) resumeFrom(opts.resume); else render();
    };

    // Decrypt another locked page with the key in memory (same password only)
    window.__decryptPage = async function (url) {
        const key = palKey, salt = palSalt;
        if (!key) return null;
        try {
            const r = await fetch(url, { credentials: "same-origin" });
            const m = (await r.text()).match(/data-locked-payload>([^<]*)</);
            const p = m && JSON.parse(m[1]);
            if (!p || p.s !== salt) return null;
            return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(p.iv) }, key, b64(p.ct)));
        } catch (e) { return null; }
    };
})();

// "Only in this tab" unlocks end when the tab closes. Browsers bring a closed
// tab's sessionStorage back when it is reopened (Ctrl+Shift+T, session
// restore), so sessionStorage alone is not enough: while a tab-only unlock is
// held, every page of the site stamps "locked-seen" every few seconds and when
// it is left. A locked page that loads long after the last stamp (the tab was
// closed, or the browser quit) asks for the password again.
(function () {
    const STALE_MS = 30000;
    const tabs = () => { try { return Object.keys(sessionStorage).filter((k) => k.startsWith("locked-tab:")); } catch (e) { return []; } };
    const beat = () => { try { if (tabs().length) sessionStorage.setItem("locked-seen", String(Date.now())); } catch (e) { /* storage blocked */ } };
    window.__lockedBeat = beat;
    // Check BEFORE stamping: a reopened tab must not refresh its own stamp
    try {
        const last = +sessionStorage.getItem("locked-seen") || 0;
        if (tabs().length && !(Date.now() - last < STALE_MS)) {
            tabs().forEach((k) => sessionStorage.removeItem(k));
            sessionStorage.removeItem("locked-seen");
        }
    } catch (e) { /* storage blocked */ }
    beat();
    setInterval(beat, 5000);
    window.addEventListener("pagehide", beat);
    document.addEventListener("visibilitychange", beat);
})();

// Password-protected pages (scripts/protect.cjs): the page holds only encrypted
// text. The password derives a key in the browser (PBKDF2 + AES-GCM) and the
// decrypted HTML is shown here. Nothing is sent anywhere.
(function () {
    const root = document.querySelector("[data-locked]");
    if (!root) return;
    const form = root.querySelector("[data-locked-form]");
    const input = form.querySelector("input");
    const err = root.querySelector("[data-locked-error]");
    const out = root.querySelector("[data-locked-content]");
    const lock = root.querySelector("[data-locked-lock]");
    const submit = form.querySelector('button[type="submit"]');
    let payload = null;
    try {
        const p = JSON.parse(root.querySelector("[data-locked-payload]").textContent);
        // Only the format scripts/protect.cjs writes, with sane bounds
        // (a page edited to use fewer PBKDF2 rounds, a short salt or IV is refused)
        if (p && p.v === 1 && Number.isInteger(p.i) && p.i >= 1000000 && p.i <= 10000000 && [p.s, p.iv, p.ct].every((x) => typeof x === "string" && /^[A-Za-z0-9+/]+=*$/.test(x)) &&
            p.s.length === 24 && p.iv.length === 16 && p.ct.length > 24) payload = p;
    } catch (e) { payload = null; }
    const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const fail = (msg) => { err.textContent = msg; err.hidden = false; };
    // Never unlock inside a frame: another site could show this page in an
    // iframe and trick a reader (GitHub Pages cannot send frame-ancestors)
    let framed = true;
    try { framed = window.top !== window.self; } catch (e) { framed = true; }
    if (framed) {
        form.querySelectorAll("input, button").forEach((x) => { x.disabled = true; });
        fail("For your safety this page can't be unlocked inside another page. Open it directly.");
        return;
    }
    let busy = false;

    // Show or hide the password: long generated ones are easier to check
    const eye = document.createElement("button");
    eye.type = "button";
    eye.className = "locked__eye";
    eye.setAttribute("aria-controls", input.id);
    const setEye = (show) => {
        input.type = show ? "text" : "password";
        eye.textContent = show ? "Hide" : "Show";
        eye.setAttribute("aria-pressed", String(show));
        eye.setAttribute("aria-label", show ? "Hide password" : "Show password");
    };
    setEye(false);
    eye.addEventListener("click", () => { setEye(input.type === "password"); input.focus(); });
    const field = document.createElement("span");
    field.className = "locked__field";
    input.replaceWith(field);
    field.append(input, eye);

    // A second Lock button beside the title, for long pages
    const topLock = document.createElement("button");
    topLock.type = "button";
    topLock.className = "btn btn-ghost locked__toplock";
    topLock.textContent = "Lock";
    topLock.hidden = true;
    const eyebrow = root.querySelector(".page-header .eyebrow") || root.querySelector(".page-header");
    // Jump: the Ctrl/Cmd+K palette, for touch screens and anyone who prefers a button
    const jump = document.createElement("button");
    jump.type = "button";
    jump.className = "btn btn-ghost locked__jump";
    jump.innerHTML = 'Jump <kbd>' + (/Mac|iPhone|iPad/.test(navigator.platform || "") ? "⌘" : "Ctrl") + " K</kbd>";
    jump.setAttribute("aria-label", "Jump to a notebook, chapter or section");
    jump.hidden = true;
    jump.addEventListener("click", () => window.__openPalette && window.__openPalette());
    // Offline: shown while there is no connection (the saved copy is open)
    const offChip = document.createElement("span");
    offChip.className = "locked__offline";
    offChip.textContent = "Offline";
    offChip.title = "No connection. This is the copy saved on this device.";
    const setOff = () => { offChip.hidden = navigator.onLine !== false; };
    setOff();
    window.addEventListener("online", setOff);
    window.addEventListener("offline", setOff);
    eyebrow.append(offChip, jump, topLock);
    // Install as an app: keep the browser's install prompt for the Install app button in the library
    window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__installEvt = e; window.dispatchEvent(new Event("app-installable")); });
    window.addEventListener("appinstalled", () => { window.__installEvt = null; window.dispatchEvent(new Event("app-installed")); });
    // Offline reading: the service worker keeps the encrypted pages you open
    if ("serviceWorker" in navigator && window.isSecureContext) { try { navigator.serviceWorker.register("/sw.js", { scope: "/locked/" }).catch(() => {}); } catch (e) { /* not available */ } }

    // Remembering: the page's decryption key (never the password) is kept in
    // IndexedDB as a NON-EXTRACTABLE CryptoKey: it can decrypt here, but no
    // script can read its bytes or copy it off the device. Two modes:
    // - this tab only (default): valid while this tab's sessionStorage holds a
    //   matching random token, and never more than 24 hours. Closing the tab forgets.
    // - 7 or 30 days on this device, then it expires and the password is asked again.
    // Lock (or the expiry) deletes it, in every tab.
    const TAB_MS = 24 * 36e5;
    let held = false; // this tab's key is in IndexedDB
    const store = payload ? "locked-key:" + payload.s : "";
    const TAB = payload ? "locked-tab:" + payload.s : "";
    const safe = (fn) => { try { return fn(); } catch (e) { return null; } }; // storage can be blocked
    const remember = document.createElement("label");
    remember.className = "locked__remember";
    remember.innerHTML = 'Keep unlocked <select aria-label="How long to keep this unlocked on this device">' +
        '<option value="0">until I close this tab</option><option value="7">on this device for 7 days</option><option value="30">on this device for 30 days</option></select>';
    const keep = remember.querySelector("select");
    // Always starts at "until I close this tab": keeping it longer is a choice made each time
    safe(() => localStorage.removeItem("locked-keep-days")); // older versions remembered the last choice
    (form.querySelector(".locked__hint") || form.querySelector(".locked__row")).after(remember);
    // A tiny IndexedDB wrapper: one store, records keyed by the page group's salt
    const idb = (mode, fn) => new Promise((res, rej) => {
        let rq;
        try { rq = indexedDB.open("locked-keys", 1); } catch (e) { return rej(e); }
        rq.onupgradeneeded = () => rq.result.createObjectStore("k");
        rq.onerror = () => rej(rq.error);
        rq.onsuccess = () => {
            const db = rq.result;
            let out, tx;
            try { tx = db.transaction("k", mode); } catch (e) { db.close(); return rej(e); }
            const q = fn(tx.objectStore("k"));
            if (q) q.onsuccess = () => { out = q.result; };
            tx.oncomplete = () => { db.close(); res(out); };
            tx.onerror = tx.onabort = () => { db.close(); rej(tx.error); };
        };
    });
    const getRec = (s) => idb("readonly", (st) => st.get(s)).catch(() => null);
    const putRec = (s, v) => idb("readwrite", (st) => st.put(v, s));
    const delRec = (s) => idb("readwrite", (st) => st.delete(s)).catch(() => {});
    const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    const forget = async () => {
        held = false;
        if (!store) return;
        safe(() => sessionStorage.removeItem(TAB));
        safe(() => sessionStorage.removeItem(store)); // older versions kept raw keys here
        safe(() => localStorage.removeItem(store));
        await delRec(payload.s);
    };
    const saveKey = async (key, days) => {
        if (!store) return;
        if (days > 0) {
            await putRec(payload.s, { key, exp: Date.now() + days * 864e5, days });
            safe(() => sessionStorage.removeItem(TAB));
            // Tell other open tabs (no secret in it) so they unlock too
            safe(() => { localStorage.setItem("locked-kept:" + payload.s, String(Date.now())); localStorage.removeItem("locked-kept:" + payload.s); });
        } else {
            const old = await getRec(payload.s);
            const tabs = old && old.tabs && old.exp > Date.now() ? old.tabs.slice(-19) : [];
            const t = newToken();
            await putRec(payload.s, { key, exp: Date.now() + TAB_MS, tabs: tabs.concat(t) });
            safe(() => sessionStorage.setItem(TAB, t));
            if (window.__lockedBeat) window.__lockedBeat();
        }
        held = true;
        setUntil();
    };
    const savedKey = async () => {
        if (!store || !window.indexedDB) return null;
        const v = await getRec(payload.s);
        if (!v || !v.key) return null;
        if (!(v.exp > Date.now())) { await delRec(payload.s); return null; } // expired
        if (v.tabs) {
            const t = safe(() => sessionStorage.getItem(TAB));
            if (!t || !v.tabs.includes(t)) return null; // another tab's unlock, not this one's
        }
        return v.key;
    };
    // After a password rotation the pages get a new key, but highlights saved
    // on this device are still encrypted with the old one. If an older key is
    // still remembered here, re-encrypt them with the new key so none are lost.
    // Keys of older passwords still remembered on this device (after a password change), for sync to open its old copy
    const olderKeys = async (key) => {
        if (!window.indexedDB) return [];
        const recs = await idb("readonly", (st) => st.getAll()).catch(() => null);
        return (recs || []).filter((r) => r && r.key && r.key !== key && r.exp > Date.now()).map((r) => r.key);
    };
    const rekeyHighlights = async (key) => {
        await LS.ready(); // the database is loaded before any page reads highlights or progress
        if (!window.indexedDB) return;
        const recs = await idb("readonly", (st) => st.getAll()).catch(() => null);
        const old = (recs || []).filter((r) => r && r.key && r.exp > Date.now()).map((r) => r.key);
        if (!old.length) return;
        const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
        // The AI keys and the sync settings are sealed with the library key and
        // kept on this device only: re-lock them with the new key too, so a
        // password change does not ask for them again
        for (const name of ["ai-key-groq", "ai-key", "sync-cfg"]) {
            const v = safe(() => JSON.parse(localStorage.getItem(name)));
            if (!v || !v.iv || !v.ct) continue;
            const open = (k) => crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(v.iv) }, k, b64(v.ct));
            try { await open(key); continue; } catch (e) { /* not this key */ }
            for (const k of old) {
                if (k === key) continue;
                let plain;
                try { plain = await open(k); } catch (e) { continue; }
                const iv = crypto.getRandomValues(new Uint8Array(12));
                const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
                const o = { v: 1, iv: toB64(iv), ct: toB64(ct) };
                if (v.s) o.s = payload.s;
                safe(() => localStorage.setItem(name, JSON.stringify(o)));
                break;
            }
        }
        // Only this notebook's or book's own highlights (same path, so the same
        // page group); a page under another password keeps its own key
        const m = location.pathname.match(/^\/locked\/[a-z0-9-]+\//);
        if (!m) return;
        const names = safe(() => LS.keys().filter((k) => k.startsWith("hl:" + m[0]) || k.startsWith("ink:" + m[0]) || k === "ccards:" + m[0].split("/")[2] || k === "ncnote:" + m[0].split("/")[2] || k.startsWith("ncode:" + m[0].split("/")[2] + ":") || k.startsWith("ncchat:" + m[0].split("/")[2] + ":") || k.startsWith("aichat:" + m[0]) || k === "scratch-list" || /^cal(act)?:[\d-]{4,7}$/.test(k) || k.startsWith("ink:/locked/calendar/") || k.startsWith("ink:/locked/scratch/") || k.startsWith("ink:/locked/rough/") || k.startsWith("rough:" + m[0]))) || [];
        for (const name of names) {
            const v = safe(() => JSON.parse(LS.getItem(name)));
            if (!v || !v.iv || !v.ct) continue;
            const open = (k) => crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(v.iv) }, k, b64(v.ct));
            try { await open(key); continue; } catch (e) { /* not this key */ }
            for (const k of old) {
                if (k === key) continue;
                let plain;
                try { plain = await open(k); } catch (e) { continue; }
                const iv = crypto.getRandomValues(new Uint8Array(12));
                const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
                safe(() => LS.setItem(name, JSON.stringify({ v: 1, iv: toB64(iv), ct: toB64(ct) })));
                break;
            }
        }
    };
    // Show how long this device stays unlocked, on the Lock buttons
    const setUntil = async () => {
        const v = store ? await getRec(payload.s) : null;
        const msg = v && v.days && v.exp > Date.now()
            ? "Unlocked on this device until " + new Date(v.exp).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) + ". Lock forgets it now."
            : "Unlocked in this tab only. Lock forgets it now.";
        topLock.title = msg;
        lock.querySelector("button").title = msg;
    };
    // Older versions kept raw key bytes in localStorage / sessionStorage.
    // Move them into IndexedDB as non-extractable keys and delete the raw copies.
    const migrated = (async () => {
        if (!window.crypto || !crypto.subtle || !window.indexedDB) return;
        const raw = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
        const imp = (k) => crypto.subtle.importKey("raw", raw(k), "AES-GCM", false, ["decrypt", "encrypt"]);
        for (const name of safe(() => Object.keys(localStorage).filter((k) => k.startsWith("locked-key:"))) || []) {
            const v = safe(() => JSON.parse(localStorage.getItem(name)));
            safe(() => localStorage.removeItem(name));
            if (v && v.k && v.exp > Date.now()) {
                try { await putRec(name.slice(11), { key: await imp(v.k), exp: v.exp, days: 30 }); } catch (e) { /* ask again */ }
            }
        }
        // Raw per-tab keys: deleted, not carried over (that tab may have been
        // closed and reopened, so it asks for the password once more)
        for (const name of safe(() => Object.keys(sessionStorage).filter((k) => k.startsWith("locked-key:"))) || []) {
            safe(() => sessionStorage.removeItem(name));
        }
        // Expired records, from any page group, are removed
        await idb("readwrite", (st) => {
            const c = st.openCursor();
            c.onsuccess = () => {
                const cur = c.result;
                if (!cur) return;
                if (!cur.value || !(cur.value.exp > Date.now())) cur.delete();
                cur.continue();
            };
        }).catch(() => {});
    })();

    // Desktop: ready to type. Phones: no keyboard popping up uninvited
    if (window.matchMedia && matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });

    const slug = (t, i) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "section-" + i;
    // Every locked page gets the Pen (write and draw on it) and the Paper tab (rough sheets, pulled in from the right edge).
    // The question bank sets up its own, per answer (src/qbank.js).
    const pagePen = (box) => {
        if (window.__ink) window.__ink(box);
        if (window.__rough) window.__rough(box);
    };
    function enhance() {
        // The library dashboard: drawn from its JSON, not prose
        const libJson = out.querySelector("script[data-library]");
        if (libJson && window.__renderLibrary) {
            out.classList.remove("prose");
            root.classList.add("is-library");
            const libText = libJson.textContent;
            const full = () => { window.__renderLibrary(out, libText); pagePen(out); };
            // Coming for the calendar (#cal): it opens first, and the library behind it is drawn only when you close it
            if (/^#cal(=|$)/.test(location.hash) && window.__calOpen) {
                window.__libNames(libText);
                window.__libLater = full;
                if (window.__calOpen(location.hash.slice(1))) return;
                window.__libLater = null;
            }
            full();
            return;
        }
        // The interview question bank: its renderer is a file of its own (src/qbank.js), loaded only here
        const qbJson = out.querySelector("script[data-qbank]");
        if (qbJson) {
            out.classList.remove("prose");
            root.classList.add("is-library");
            const qbText = qbJson.textContent;
            const qbGo = () => { if (window.__renderQuestions) window.__renderQuestions(out, qbText, root); };
            if (window.__renderQuestions) qbGo();
            else {
                const me = document.querySelector('script[src*="/components.js"]');
                const v = me && me.src.indexOf("?") > 0 ? me.src.slice(me.src.indexOf("?")) : "";
                const s = document.createElement("script");
                s.src = "/qbank.js" + v;
                s.onload = qbGo;
                s.onerror = () => { out.textContent = "The question bank could not load. Check the connection and reload the page."; };
                document.head.appendChild(s);
            }
            return;
        }
        // The cheat sheet and exam mode
        const csJson = out.querySelector("script[data-cheatsheet]");
        if (csJson && window.__renderCheatsheet) {
            window.__renderCheatsheet(out, csJson.textContent, root);
            pagePen(out);
            return;
        }
        // A book home or chapter: its own layout around the content
        const bookCtl = window.__bookSetup ? window.__bookSetup(out, root) : null;
        // A notebook: a bar back to the library, its shelf, status and source
        const nbJson = out.querySelector("script[data-notebook]");
        let nb = null, nbHl = null;
        if (nbJson) { try { nb = JSON.parse(nbJson.textContent); } catch (e) { nb = null; } nbJson.remove(); }
        // Headings get ids (same rule as posts), so [Topic](#topic) links and
        // shared #section links work, plus the # copy-link button
        const used = new Set();
        out.querySelectorAll("h1, h2, h3, h4").forEach((h, i) => {
            let id = h.id || slug(h.textContent, i);
            while (used.has(id) || (document.getElementById(id) && document.getElementById(id) !== h)) id += "-" + i;
            used.add(id);
            h.id = id;
            const a = document.createElement("a");
            a.className = "heading-anchor";
            a.href = "#" + id;
            a.textContent = "#";
            a.setAttribute("aria-label", "Link to this section");
            a.addEventListener("click", () => {
                navigator.clipboard?.writeText(location.href.split("#")[0] + "#" + id).then(() => {
                    a.classList.add("is-copied");
                    setTimeout(() => a.classList.remove("is-copied"), 1500);
                });
            });
            h.appendChild(a);
        });
        if (nb && typeof nb === "object") {
            const bar = document.createElement("nav");
            bar.className = "nb-bar";
            bar.setAttribute("aria-label", "Notebook");
            const S = window.__libraryStatus || {};
            const shelf = String(nb.shelf || "");
            const src = typeof nb.source === "string" && /^https:\/\/[^\s<>"]+$/.test(nb.source) ? nb.source : "";
            const back = document.createElement("a");
            back.className = "nb-bar__back";
            back.href = "/locked/";
            back.textContent = "← Library";
            bar.append(back);
            if (shelf) {
                const s = document.createElement("span");
                s.className = "nb-bar__shelf";
                if (window.__libraryHue) s.style.setProperty("--hue", window.__libraryHue(shelf));
                s.textContent = shelf;
                bar.append(s);
            }
            if (S[nb.status]) {
                const s = document.createElement("span");
                s.className = "lib-status";
                s.dataset.status = nb.status;
                s.textContent = S[nb.status];
                bar.append(s);
            }
            if (src) {
                const a = document.createElement("a");
                a.className = "nb-bar__src";
                a.href = src;
                a.target = "_blank";
                a.rel = "noopener noreferrer";
                a.textContent = (/^https:\/\/([a-z0-9-]+\.)*notion\.(so|site)\//i.test(src) ? "Open in Notion" : "Source") + " ↗";
                bar.append(a);
            }
            const m = location.pathname.match(/\/locked\/([a-z0-9-]+)\/?$/);
            if (m) {
                const ex = document.createElement("a");
                ex.className = "nb-bar__tool";
                ex.href = "/locked/cheatsheet/#exam=" + m[1];
                ex.textContent = "Exam mode";
                bar.append(ex);
            }
            if (window.__highlights) {
                const hb = document.createElement("button");
                hb.type = "button";
                hb.className = "nb-bar__tool";
                hb.setAttribute("aria-expanded", "false");
                hb.setAttribute("aria-controls", "nb-hl");
                bar.append(hb);
                nbHl = { btn: hb, panel: document.createElement("div") };
                nbHl.panel.className = "nb-hl";
                nbHl.panel.id = "nb-hl";
                nbHl.panel.hidden = true;
                hb.addEventListener("click", () => { nbHl.panel.hidden = !nbHl.panel.hidden; hb.setAttribute("aria-expanded", String(!nbHl.panel.hidden)); });
            }
            if (src) bar.append(bar.querySelector(".nb-bar__src")); // keep the source link last
            out.prepend(bar);
            if (nbHl) bar.after(nbHl.panel);
            if (m && window.__libraryVisit) window.__libraryVisit(m[1]);
        }
        // Copy buttons, long-code collapse and image zoom, as in posts
        if (window.__enhanceProse) window.__enhanceProse(root);
        // Revise questions: open or close every answer at once
        const ds = [...out.querySelectorAll("details")];
        if (ds.length >= 2) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "btn btn-ghost locked__answers";
            const label = () => { b.textContent = ds.every((d) => d.open) ? "Hide all answers" : "Show all answers"; };
            label();
            b.addEventListener("click", () => { const open = !ds.every((d) => d.open); ds.forEach((d) => { d.open = open; }); label(); });
            ds.forEach((d) => d.addEventListener("toggle", label));
            ds[0].before(b);
        }
        // Flashcards: the same questions, one card at a time (notebooks and chapters)
        const itemSlug = (location.pathname.match(/^\/locked\/([a-z0-9-]+)\//) || [])[1] || "";
        const deckNow = window.__flashcards && itemSlug && itemSlug !== "cheatsheet" && !root.classList.contains("is-book") ? window.__cardsFrom(out, "") : [];
        if (deckNow.length) {
            const fb = document.createElement("button");
            fb.type = "button";
            fb.className = "btn btn-ghost locked__cards";
            const label = () => { const due = window.__cardsDue ? window.__cardsDue(itemSlug) : 0; fb.textContent = "Flashcards (" + deckNow.length + ")" + (due ? " · " + due + " due" : ""); };
            label();
            const wholeDeck = location.pathname.split("/").filter(Boolean).length === 2; // a notebook, not one chapter of a book
            if (wholeDeck && window.__cardsTotal && !document.prerendering) window.__cardsTotal(itemSlug, deckNow.length); // the library card shows the deck size from now on
            const openDeck = async (resume) => {
                const h1 = out.querySelector("h1");
                const name = h1 ? [...h1.childNodes].filter((n) => !(n.classList && n.classList.contains("heading-anchor"))).map((n) => n.textContent).join("").trim() : "";
                const mine = window.__customCards ? await window.__customCards(itemSlug).catch(() => []) : [];
                window.__flashcards(itemSlug, name || itemSlug, window.__cardsFrom(out, "").concat(mine), false, label, { scope: null, resume, whole: wholeDeck });
            };
            fb.addEventListener("click", () => openDeck(null));
            window.__fcLaunch = (r) => { if (r && r.slug === itemSlug) openDeck(r); };
            const ab = out.querySelector(".locked__answers");
            if (ab) ab.after(fb); else if (ds.length) ds[0].before(fb); else (out.querySelector("h1") || out.firstChild).after(fb);
        }
        // Highlights and notes, on notebooks and chapters (not the book home)
        if (window.__highlights && !root.classList.contains("is-book")) {
            const slots = [...out.querySelectorAll(".hl-slot")].map((el) => ({ el, onGo: el.closest(".bk-sheet") ? () => { const s = out.querySelector(".bk-scrim"); if (s) s.click(); } : null }));
            if (nbHl) slots.push({ el: nbHl.panel });
            window.__highlights(out.querySelector(".bk-main") || out, {
                slots,
                onCount: (n) => {
                    out.querySelectorAll(".hl-count").forEach((x) => { x.textContent = n ? String(n) : ""; });
                    if (nbHl) nbHl.btn.textContent = "Highlights" + (n ? " (" + n + ")" : "");
                },
            });
        }
        // Pen ink and rough paper over notebooks, chapters and book homes
        pagePen(out.querySelector(".bk-main") || out);
        // Mind maps, then a #section link from the address bar (now that it exists)
        if (bookCtl && bookCtl.after) bookCtl.after();
        // Where you left off, on every page with content (not the book home)
        const rp = window.__readPos && !root.classList.contains("is-book") ? window.__readPos(out.querySelector(".bk-main") || out) : null;
        Promise.resolve(window.__renderMindmaps ? window.__renderMindmaps(out) : null).then(() => {
            let id = "";
            try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { id = ""; } // a malformed link like #%E0
            const t = id && document.getElementById(id);
            if (t && out.contains(t)) t.scrollIntoView();
            if (rp) rp.resume(!!id);
        });
    }

    function show(plain, key) {
        if (window.__studyUnlocked && key) window.__studyUnlocked(key, payload.s, () => olderKeys(key));
        out.innerHTML = new TextDecoder().decode(plain);
        out.hidden = false;
        lock.hidden = false;
        topLock.hidden = false;
        jump.hidden = !window.__openPalette;
        form.hidden = true;
        input.value = "";
        setEye(false);
        enhance();
        if (window.__fcAuto) window.__fcAuto();
        if (window.__fcResumeChip) window.__fcResumeChip();
        if (window.__appTabs) window.__appTabs();
        if (window.__calReturn) setTimeout(window.__calReturn, 60);
    }

    // Unlock with a remembered key, if there is one. A key that no longer
    // fits (the page was re-encrypted) is dropped and the form shows
    async function resume() {
        if (!payload || !out.hidden || !window.crypto || !crypto.subtle) return;
        root.classList.add("is-resuming");
        try {
            await migrated;
            const key = await savedKey();
            if (key && out.hidden) {
                let plain = null;
                try { plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(payload.iv) }, key, b64(payload.ct)); }
                catch (e) { await forget(); } // the page was re-encrypted: this key no longer fits
                if (plain) {
                    await rekeyHighlights(key).catch(() => {});
                    try { show(plain, key); } catch (e) { console.error(e); } // a tool that fails while drawing does not cost the remembered key
                    held = true;
                    setUntil();
                }
            }
        } catch (e) { /* show the form */ }
        root.classList.remove("is-resuming");
    }

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (busy) return;
        err.hidden = true;
        if (!payload) return fail("This page is damaged and can't be unlocked.");
        if (!window.isSecureContext || !window.crypto || !crypto.subtle) return fail("This browser can't unlock the page. Open it over https in a current browser.");
        // Same rules as protect.cjs: Unicode normalised, no stray spaces from mobile keyboards
        const pw = input.value.normalize("NFC").trim();
        if (!pw) return fail("Type the password.");
        busy = true;
        submit.disabled = true;
        form.setAttribute("aria-busy", "true");
        // A ring that fills over about as long as the last unlock took (PBKDF2 reports no progress)
        const est = Math.max(300, Math.min(8000, +safe(() => localStorage.getItem("locked-derive-ms")) || 1200));
        submit.innerHTML = '<svg class="unlock-ring" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"/><circle cx="10" cy="10" r="8" style="animation-duration:' + est + 'ms"/></svg>Unlocking...';
        const t0 = performance.now();
        let opened = false;
        try {
            const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
            // Non-extractable: no script can ever read the key's bytes
            const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(payload.s), iterations: payload.i, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt", "encrypt"]);
            safe(() => localStorage.setItem("locked-derive-ms", String(Math.round(performance.now() - t0))));
            const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(payload.iv) }, key, b64(payload.ct));
            await rekeyHighlights(key).catch(() => {});
            opened = true; // from here on the password was right: a tool that fails while the page is drawn must not say otherwise
            try { show(plain, key); } catch (x) { console.error(x); }
            await saveKey(key, +keep.value || 0).catch(() => {});
            if (!location.hash) out.focus({ preventScroll: true });
        } catch (x) {
            if (!opened) { fail("Wrong password."); input.select(); }
        }
        busy = false;
        submit.disabled = false;
        form.removeAttribute("aria-busy");
        submit.textContent = "Unlock";
    });

    const relock = () => {
        if (document.fullscreenElement && out.contains(document.fullscreenElement)) document.exitFullscreen().catch(() => {});
        document.documentElement.classList.remove("mindmap-open");
        document.querySelectorAll(".img-zoom").forEach((o) => o.remove());
        if (window.__studyLocked) window.__studyLocked();
        document.querySelectorAll(".hl-tool, .hl-pop, .hl-pins, .ai-card, .st-toast, .fc, .kb-help, .bk-swipe, .ink-ui, .ink-cv, .ink-notes, .scr, .rp, .rp-tab, .rp-edge, .rp__menu, .rp__undo, .app-tabs").forEach((o) => o.remove());
        document.body.classList.remove("has-tabs");
        document.documentElement.classList.remove("rp-open", "rp-max");
        out.hidden = false; // a scratch page hides the library while it is open
        document.documentElement.classList.remove("ink-on");
        document.documentElement.classList.remove("fc-open");
        out.innerHTML = "";
        out.classList.add("prose");
        root.classList.remove("is-library", "is-book", "is-chapter", "is-cheat", "is-qbank");
        const pt = root.querySelector(".page-title");
        if (pt && pt.dataset.publicTitle !== undefined) { pt.textContent = pt.dataset.publicTitle; delete pt.dataset.publicTitle; }
        out.hidden = true;
        lock.hidden = true;
        topLock.hidden = true;
        jump.hidden = true;
        form.hidden = false;
        input.value = "";
        setEye(false);
    };
    // Lock = lock now and forget this page (and its group) on this device,
    // in every open tab: the short-lived "locked-lock:" entry tells the others
    const lockNow = () => {
        relock();
        safe(() => sessionStorage.removeItem("cheat-vars")); // typed targets (IP, LHOST...)
        // Broadcast only after the key is gone, so no tab can resume from it
        forget().then(() => {
            if (store) safe(() => { localStorage.setItem("locked-lock:" + payload.s, String(Date.now())); localStorage.removeItem("locked-lock:" + payload.s); });
        });
        window.scrollTo(0, 0);
        input.focus();
    };
    window.addEventListener("storage", (e) => {
        if (!store || !e.newValue) return;
        if (e.key === "locked-lock:" + payload.s) {
            safe(() => sessionStorage.removeItem(TAB));
            relock();
        } else if (e.key === "locked-kept:" + payload.s && out.hidden) {
            resume(); // another tab kept the group unlocked for 7 or 30 days
        }
    });
    // A page left open past its expiry locks itself
    setInterval(async () => {
        if (!store || out.hidden || !held) return;
        const v = await getRec(payload.s);
        if (!v || !(v.exp > Date.now())) { held = false; await delRec(payload.s); relock(); }
    }, 60e3);
    window.__lockedLockNow = lockNow;
    lock.querySelector("button").addEventListener("click", lockNow);
    topLock.addEventListener("click", lockNow);
    // Don't leave the unlocked page in the back/forward cache; coming back
    // resumes from the remembered key instead
    window.addEventListener("pagehide", relock);
    window.addEventListener("pageshow", (e) => { if (e.persisted) resume(); });
    resume();
})();

// Study clock, in the site header on every page: how long you have studied
// today and this week, a countdown timer, and mock mode (a timed attempt at a
// NeetCode problem or a spoken answer, with the hints hidden until you finish).
// Everything is kept in this browser only.
(function () {
    const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
    const get = (k, d) => safe(() => { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }, d);
    const put = (k, v) => safe(() => localStorage.setItem(k, JSON.stringify(v)));
    const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const K = { log: "sc-log", run: "sc-run", last: "sc-last", cd: "sc-cd", mock: "sc-mock", hist: "sc-hist", auto: "sc-auto", autoDay: "sc-autoday" };
    const IDLE = 180000;
    const day = (d) => { d = d || new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const hm = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? h + "h " + String(m).padStart(2, "0") + "m" : m + "m"; };
    const ms = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
    // Only on the password-protected library pages, not on the public blog
    if (location.pathname.indexOf("/locked/") !== 0) return;
    const header = document.querySelector(".site-nav");
    if (!header) return;
    let lastInput = Date.now();
    ["pointerdown", "keydown", "wheel", "touchstart", "scroll"].forEach((ev) => addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true }));
    let lastMove = 0;
    addEventListener("pointermove", () => { const n = Date.now(); if (n - lastMove > 2000) { lastMove = n; lastInput = n; } }, { passive: true });

    const log = () => { const l = get(K.log, {}); return l && typeof l === "object" ? l : {}; };
    const addSecs = (s) => { const l = log(), d = day(); l[d] = (+l[d] || 0) + s; const keys = Object.keys(l).sort(); while (keys.length > 120) delete l[keys.shift()]; put(K.log, l); };
    const isRun = () => !!(get(K.run, {}) || {}).on;
    const setRun = (on) => put(K.run, { on: !!on });
    const cd = () => { const c = get(K.cd, null); return c && typeof c === "object" && Number.isFinite(c.total) && c.total > 0 && ((Number.isFinite(c.end) && c.end > 0) || Number.isFinite(c.left)) ? c : null; };
    const mock = () => { const m = get(K.mock, null); return m && typeof m === "object" && typeof m.url === "string" && m.url.charAt(0) === "/" && (m.kind === "code" || m.kind === "talk") && Number.isFinite(m.total) ? m : null; };
    const hist = () => { const h = get(K.hist, []); return Array.isArray(h) ? h.filter((x) => x && typeof x === "object" && typeof x.url === "string" && Number.isFinite(x.secs)) : []; };
    const left = (c) => (Number.isFinite(c.left) ? c.left : Math.max(0, (c.end - Date.now()) / 1000));

    // Starts by itself once a day when you open a library page (unless you turned that off)
    const autoStart = () => { if (location.pathname.indexOf("/locked/") === 0 && get(K.auto, true) && get(K.autoDay, "") !== day()) { put(K.autoDay, day()); setRun(true); } };
    if (document.prerendering) document.addEventListener("prerenderingchange", autoStart, { once: true }); else autoStart(); // a page opened ahead of time starts nothing until it shows

    const chip = document.createElement("button");
    chip.type = "button"; chip.className = "sc-chip"; chip.setAttribute("aria-haspopup", "dialog"); chip.setAttribute("aria-expanded", "false");
    chip.title = "Study clock, timer and mock mode";
    const tg = header.querySelector("theme-toggle");
    if (tg) header.insertBefore(chip, tg); else header.append(chip);
    const pop = document.createElement("div");
    pop.className = "sc-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Study clock"); pop.hidden = true;
    document.body.append(pop);

    const beep = () => safe(() => {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
        const ctx = new A(); [0, 0.35, 0.7].forEach((t) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2); });
        setTimeout(() => ctx.close(), 1600);
    });
    const toast = (m) => { if (window.__toast) window.__toast(m); };

    const startCd = (mins, label, extra) => { const t = Math.max(1, Math.min(600, Math.round(mins))) * 60; put(K.cd, Object.assign({ end: Date.now() + t * 1000, total: t, label: label || "Timer", fired: 0 }, extra || {})); draw(); };
    const stopCd = () => { safe(() => localStorage.removeItem(K.cd)); draw(); };
    const pauseCd = () => { const c = cd(); if (!c || c.left != null) return; put(K.cd, Object.assign({}, c, { left: left(c), end: 0 })); draw(); };
    const resumeCd = () => { const c = cd(); if (!c || c.left == null) return; put(K.cd, Object.assign({}, c, { end: Date.now() + c.left * 1000, left: null })); draw(); };

    // ── The result card shown when a mock ends ──
    let dlg = null;
    const finishMock = (early) => {
        const m = mock(), c = cd();
        if (!m || dlg) return;
        const used = c ? Math.round((c.total || 0) - left(c)) : 0;
        const opts = m.kind === "code" ? [["solved", "Solved"], ["hints", "Needed hints"], ["no", "Didn't finish"]] : [["great", "Nailed it"], ["ok", "Okay"], ["redo", "Redo later"]];
        dlg = document.createElement("div");
        dlg.className = "sc-done"; dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-label", "Mock finished");
        dlg.innerHTML = `<div class="sc-done__card"><h3>${early ? "Mock finished" : "Time is up"}</h3><p><b>${esc(m.title)}</b><br>${ms(used)} used of ${Math.round((m.total || 0) / 60)} min</p><p class="sc-done__q">How did it go?</p><div class="sc-done__btns">${opts.map((o) => `<button type="button" data-r="${o[0]}">${o[1]}</button>`).join("")}</div><button type="button" class="sc-done__skip" data-r="">Close without saving</button></div>`;
        document.body.append(dlg);
        const first = dlg.querySelector("button"); if (first) first.focus();
        dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); const sk = dlg.querySelector(".sc-done__skip"); if (sk) sk.click(); } });
        dlg.addEventListener("click", (e) => {
            const b = e.target.closest("button[data-r]"); if (!b) return;
            const r = b.dataset.r;
            if (r) { const h = hist(); h.unshift({ at: Date.now(), url: m.url, title: m.title, kind: m.kind, secs: used, res: r }); put(K.hist, h.slice(0, 200)); }
            if (r && m.kind === "code" && window.__ncMock) safe(() => window.__ncMock(m.url, r)); // a mock is an attempt at the problem
            dlg.remove(); dlg = null;
            safe(() => localStorage.removeItem(K.mock)); stopCd(); applyHide();
        });
    };

    // ── Hints and answers stay hidden while a mock runs on this page ──
    const HINTS = /^(pattern|ask yourself|plan|before you move on)$/i;
    function applyHide() {
        const main = document.querySelector(".bk-main");
        if (!main) return;
        main.querySelectorAll("[data-mock-hide]").forEach((n) => n.removeAttribute("data-mock-hide"));
        const m = mock();
        const on = !!(m && m.url === location.pathname);
        document.documentElement.classList.toggle("sc-mock", on);
        if (!on) return;
        const h1 = main.querySelector("h1"), bar = main.querySelector(".mock-bar");
        let hide = m.kind === "talk", after = false;
        for (const el of main.children) {
            if (el === h1 || el === bar || el.classList.contains("bk-foot") || el.classList.contains("hl-ai")) { after = after || el === h1; continue; }
            if (!after) continue;
            if (/^H[2-3]$/.test(el.tagName) && m.kind === "code") hide = HINTS.test(el.textContent.replace(/#$/, "").trim());
            if (hide) el.setAttribute("data-mock-hide", "");
        }
    }

    // ── The mock bar under the title of a problem or an interview question ──
    const KINDS = { "neetcode-250": "code", "101-interview-questions": "talk", "amazon-leadership-principles": "talk" };
    const kindHere = () => { const m = location.pathname.match(/^\/locked\/([a-z0-9-]+)\/[a-z0-9-]+\/?$/); return m ? KINDS[m[1]] || "" : ""; };
    // Replace the markup only when it really changed, so a click is never lost to a redraw; live numbers update in place
    function setHtml(el, html, live) {
        if (el.__html !== html) { el.__html = html; el.innerHTML = html; }
        el.querySelectorAll("[data-live]").forEach((n) => { const v = live[n.dataset.live]; if (v != null && n.textContent !== v) n.textContent = v; });
    }
    function drawBar(bar) {
        const kind = bar.dataset.kind, m = mock(), c = cd(), mine = !!(m && m.url === location.pathname);
        if (mine && c) {
            const rem = left(c), paused = c.left != null;
            setHtml(bar, `<span class="mock-bar__t${rem < 60 ? " is-low" : ""}" data-live="rem"></span><span class="mock-bar__s">${paused ? "Paused" : kind === "code" ? "Mock running. Hints are hidden." : "Speak your answer out loud. The guide is hidden."}</span><button type="button" data-a="${paused ? "resume" : "pause"}">${paused ? "Resume" : "Pause"}</button><button type="button" data-a="finish" class="is-main">Finish</button>`, { rem: ms(rem) });
            return;
        }
        const diff = ([...document.querySelectorAll(".bk-main p")].slice(0, 3).map((p) => p.textContent).join(" ").match(/\b(Easy|Medium|Hard)\b/) || [])[1];
        const mins = kind === "code" ? [20, 30, 45] : [1, 2, 3], pick = kind === "code" ? (diff === "Easy" ? 20 : diff === "Hard" ? 45 : 30) : 2;
        const lastRes = hist().find((h) => h.url === location.pathname);
        const names = { solved: "Solved", hints: "Needed hints", no: "Didn't finish", great: "Nailed it", ok: "Okay", redo: "Redo later" };
        setHtml(bar, `<span class="mock-bar__l">${kind === "code" ? "Mock interview" : "Say it out loud"}</span>${mins.map((n) => `<button type="button" data-a="start" data-m="${n}"${n === pick ? ' class="is-main"' : ""}>${n} min</button>`).join("")}<span class="mock-bar__s">${lastRes ? "Last: " + (names[lastRes.res] || lastRes.res) + ", " + ms(lastRes.secs) : kind === "code" ? "Hints stay hidden until you finish." : "The guide stays hidden until you finish."}</span>`, {});
    }
    function ensureBar(redraw) {
        const kind = kindHere(); if (!kind) return;
        const main = document.querySelector(".bk-main"), h1 = main && main.querySelector("h1");
        if (!h1) return;
        let bar = main.querySelector(".mock-bar");
        if (!bar) {
            bar = document.createElement("div"); bar.className = "mock-bar"; bar.dataset.kind = kind; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Mock mode");
            h1.after(bar);
            bar.addEventListener("click", (e) => {
                const b = e.target.closest("button[data-a]"); if (!b) return;
                const a = b.dataset.a, title = (h1.textContent || "").replace(/#$/, "").trim();
                if (a === "start") {
                    if (mock() && mock().url !== location.pathname && !confirm("A mock is already running on another page. Replace it?")) return;
                    put(K.mock, { url: location.pathname, title, kind, total: +b.dataset.m * 60 });
                    startCd(+b.dataset.m, "Mock: " + title, {}); setRun(true); applyHide();
                } else if (a === "pause") pauseCd(); else if (a === "resume") resumeCd(); else if (a === "finish") finishMock(true);
                drawBar(bar);
            });
            applyHide();
        }
        if (redraw) drawBar(bar);
        if (!bar.dataset.marked) { bar.dataset.marked = "1"; applyHide(); }
    }

    // ── The chip and the popover ──
    function draw() {
        const c = cd(), run = isRun(), today = +log()[day()] || 0;
        const idle = Date.now() - lastInput > IDLE;
        chip.classList.toggle("is-cd", !!c); chip.classList.toggle("is-run", run && !c);
        setHtml(chip, c ? `<span aria-hidden="true">&#9201;</span> <b data-live="v"></b>` : `<span class="sc-dot${run ? (idle ? " is-idle" : " is-on") : ""}" aria-hidden="true"></span> <b data-live="v"></b>`, { v: c ? ms(left(c)) : hm(today) });
        chip.setAttribute("aria-label", c ? "Timer " + ms(left(c)) + " left. Open the study clock" : "Studied " + hm(today) + " today. Open the study clock");
        if (!pop.hidden) drawPop();
        const bar = document.querySelector(".mock-bar"); if (bar) drawBar(bar);
    }
    function drawPop() {
                const l = log(), c = cd(), run = isRun();
        const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return { k: day(d), n: d.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2), s: +l[day(d)] || 0 }; });
        const max = Math.max(1800, ...days.map((d) => d.s)), week = days.reduce((a, d) => a + d.s, 0);
        const names = { solved: "Solved", hints: "Hints", no: "Not done", great: "Nailed it", ok: "Okay", redo: "Redo" };
        const h = hist().slice(0, 5);
        setHtml(pop, `<div class="sc-pop__row"><div><div class="sc-pop__big" data-live="today"></div><div class="sc-pop__sm">studied today &middot; <span data-live="week"></span> this week</div></div><button type="button" class="sc-btn${run ? "" : " is-main"}" data-a="${run ? "stop" : "go"}">${run ? "Pause" : "Start"}</button></div>
<div class="sc-bars" aria-hidden="true">${days.map((d) => `<span title="${esc(d.k)}: ${hm(d.s)}"><i style="height:${Math.max(3, Math.round((d.s / max) * 100))}%"></i><small>${d.n}</small></span>`).join("")}</div>
<label class="sc-chk"><input type="checkbox" data-a="auto"${get(K.auto, true) ? " checked" : ""}> Start by itself when I open a library page</label>
<div class="sc-pop__h">Timer</div>
${c ? `<div class="sc-pop__row"><div><div class="sc-pop__big" data-live="cd"></div><div class="sc-pop__sm">${esc(c.label || "Timer")}${c.left != null ? " (paused)" : ""}</div></div><div class="sc-pop__btns"><button type="button" class="sc-btn" data-a="${c.left != null ? "cdresume" : "cdpause"}">${c.left != null ? "Resume" : "Pause"}</button><button type="button" class="sc-btn" data-a="cdstop">${mock() ? "End mock" : "Stop"}</button></div></div>`
            : `<div class="sc-pop__presets">${[15, 25, 45, 60].map((n) => `<button type="button" class="sc-btn" data-a="cd" data-m="${n}">${n} min</button>`).join("")}<span class="sc-custom"><input type="number" min="1" max="600" inputmode="numeric" placeholder="min" aria-label="Custom minutes" data-i="cd"><button type="button" class="sc-btn" data-a="cdc">Start</button></span></div>`}
<div class="sc-pop__h">Recent mocks</div>
${h.length ? `<ul class="sc-hist">${h.map((x) => `<li><a href="${/^\/[^/]/.test(String(x.url)) ? esc(x.url) : "#"}">${esc(x.title)}</a><span class="sc-res sc-res--${esc(x.res)}">${esc(names[x.res] || x.res)}</span><small>${ms(x.secs)}</small></li>`).join("")}</ul>` : `<p class="sc-pop__sm">None yet. Open a NeetCode problem or an interview question and start a mock under its title.</p>`}`, { today: hm(days[6].s), week: hm(week), cd: c ? ms(left(c)) : "" });
    }
    chip.addEventListener("click", () => { pop.hidden = !pop.hidden; chip.setAttribute("aria-expanded", String(!pop.hidden)); if (!pop.hidden) drawPop(); });
    document.addEventListener("click", (e) => { if (!pop.hidden && !pop.contains(e.target) && !chip.contains(e.target)) { pop.hidden = true; chip.setAttribute("aria-expanded", "false"); } });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pop.hidden) { pop.hidden = true; chip.setAttribute("aria-expanded", "false"); chip.focus(); } });
    pop.addEventListener("change", (e) => { if (e.target.dataset.a === "auto") put(K.auto, e.target.checked); });
    pop.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-a]"); if (!b) return;
        const a = b.dataset.a;
        if (a === "go") setRun(true); else if (a === "stop") { setRun(false); put(K.autoDay, day()); }
        else if (a === "cd") { startCd(+b.dataset.m); setRun(true); }
        else if (a === "cdc") { const v = +pop.querySelector('[data-i="cd"]').value; if (v >= 1) { startCd(v); setRun(true); } }
        else if (a === "cdpause") pauseCd(); else if (a === "cdresume") resumeCd();
        else if (a === "cdstop") { if (mock()) finishMock(true); else stopCd(); }
        draw();
    });
    pop.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches('[data-i="cd"]')) { e.preventDefault(); const v = +e.target.value; if (v >= 1) { startCd(v); setRun(true); draw(); } } });

    // ── One tick a second: count the time, run the countdown ──
    const tick = () => {
        if (document.prerendering) return; // opened ahead of time: the page you are reading keeps the count
        const now = Date.now(), last = +safe(() => localStorage.getItem(K.last), 0) || now;
        const d = Math.min(5, Math.max(0, (now - last) / 1000));
        safe(() => localStorage.setItem(K.last, String(now)));
        const c = cd();
        const active = document.visibilityState === "visible" && (now - lastInput < IDLE || (c && c.left == null));
        if (isRun() && active && d > 0) addSecs(d);
        if (c && c.left == null && left(c) <= 0 && !c.fired) {
            put(K.cd, Object.assign({}, c, { fired: 1 }));
            beep(); toast((c.label || "Timer") + ": time is up.");
            if (mock()) finishMock(false);
            else setTimeout(() => { if (cd() && cd().fired) stopCd(); }, 8000);
        }
        draw(); ensureBar(false);
    };
    setInterval(tick, 1000);
    addEventListener("storage", draw);
    document.addEventListener("visibilitychange", draw);
    // A mock that ended while the page was closed asks for its result when you come back
    if (!cd()) safe(() => localStorage.removeItem(K.cd));
    if (mock() && !cd()) safe(() => localStorage.removeItem(K.mock));
    draw();
    let raf = 0;
    new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; ensureBar(true); }); }).observe(document.body, { childList: true, subtree: true });
    ensureBar(true);
})();

// Focus music (/locked/ pages only): your own audio files, kept on this device in IndexedDB ("focus-music") and never
// synced. A note button in the site header opens the player; while a track is loaded a play/pause button sits beside it.
// Each page loads fresh, so the track, position and play state are kept in localStorage "mu-state" and the next page
// picks the music up where it was (the same tab only; if the browser blocks sound before a tap, the button asks for one).
// Lock-screen and headset controls go through the Media Session API. Two tabs never play at once (BroadcastChannel "mu").
(function () {
    if (location.pathname.indexOf("/locked/") !== 0 || !window.indexedDB || typeof Audio !== "function") return;
    const start = () => {
        const nav = document.querySelector(".site-nav");
        if (!nav) return;
        const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
        const SK = "mu-state", MAX = 300 * 1048576;
        const tabId = (() => { try { let t = sessionStorage.getItem("mu-tab"); if (!t) { t = Math.random().toString(36).slice(2, 10); sessionStorage.setItem("mu-tab", t); } return t; } catch (e) { return "x"; } })();
        const rd = () => { try { const o = JSON.parse(localStorage.getItem(SK) || "null"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } };
        let S = Object.assign({ order: [], cur: "", pos: 0, playing: false, shuffle: false, repeat: "all", vol: 0.8, tab: "", t: 0 }, rd());
        const wr = () => { S.t = Date.now(); try { localStorage.setItem(SK, JSON.stringify(S)); } catch (e) { /* full or blocked */ } };
        // ── The tracks, on this device ──
        let dbp = null;
        const db = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open("focus-music", 1); r.onupgradeneeded = () => { r.result.createObjectStore("tracks", { keyPath: "id" }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
        const tx = (mode, fn) => db().then((d) => new Promise((res, rej) => { const t = d.transaction("tracks", mode), st = t.objectStore("tracks"); let out; const q = fn(st); if (q) q.onsuccess = () => { out = q.result; }; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }));
        let tracks = []; // {id, name, size, type, added} in play order
        const load = async () => {
            const all = (await tx("readonly", (st) => st.getAll()).catch(() => [])) || [];
            const meta = all.map((x) => ({ id: x.id, name: x.name, size: x.size, type: x.type, added: x.added }));
            const byId = new Map(meta.map((x) => [x.id, x]));
            const order = (S.order || []).filter((id) => byId.has(id));
            meta.sort((a, b) => a.added - b.added).forEach((x) => { if (!order.includes(x.id)) order.push(x.id); });
            S.order = order;
            tracks = order.map((id) => byId.get(id));
            if (S.cur && !byId.has(S.cur)) { S.cur = ""; S.pos = 0; S.playing = false; }
        };
        // ── The player ──
        const au = new Audio();
        au.preload = "auto";
        let url = "", curId = "", wantPlay = false, blocked = false, lastSave = 0;
        const bc = typeof BroadcastChannel === "function" ? new BroadcastChannel("mu") : null;
        const cur = () => tracks.find((t) => t.id === S.cur) || null;
        const setSrc = async (id, pos) => {
            if (curId === id && url) { if (pos != null && isFinite(pos)) au.currentTime = pos; return true; }
            const rec = await tx("readonly", (st) => st.get(id)).catch(() => null);
            if (!rec || !rec.blob) return false;
            if (url) URL.revokeObjectURL(url);
            url = URL.createObjectURL(rec.blob); curId = id;
            au.src = url;
            if (pos > 0) { const seek = () => { try { au.currentTime = Math.min(pos, (au.duration || pos + 1) - 0.5); } catch (e) { /* not seekable yet */ } }; if (au.readyState >= 1) seek(); else au.addEventListener("loadedmetadata", seek, { once: true }); }
            return true;
        };
        const play = async (id, pos) => {
            if (!tracks.length) return;
            id = id || S.cur || tracks[0].id;
            if (!(await setSrc(id, pos))) { await load(); draw(); return; }
            S.cur = id; S.playing = true; S.tab = tabId; wantPlay = true; wr();
            if (bc) bc.postMessage({ t: "play", tab: tabId });
            au.volume = S.vol;
            try { await au.play(); blocked = false; } catch (e) { if (e && e.name === "NotAllowedError") blocked = true; else if (e && e.name !== "AbortError") { blocked = false; S.playing = false; wr(); } }
            meta(); draw();
        };
        const pause = (keepWanted) => { au.pause(); wantPlay = false; if (!keepWanted) { S.playing = false; } S.pos = au.currentTime || S.pos; wr(); draw(); };
        const step = (dir, auto) => {
            if (!tracks.length) return;
            const i = tracks.findIndex((t) => t.id === S.cur);
            let j;
            if (S.shuffle && tracks.length > 1) { do { j = Math.floor(Math.random() * tracks.length); } while (j === i); }
            else j = i + dir;
            if (j >= tracks.length || j < 0) { if (auto && S.repeat === "off") { pause(); S.pos = 0; wr(); return; } j = (j + tracks.length) % tracks.length; }
            play(tracks[j].id, 0);
        };
        au.addEventListener("ended", () => { if (S.repeat === "one") { au.currentTime = 0; au.play().catch(() => {}); } else step(1, true); });
        au.addEventListener("timeupdate", () => {
            const now = Date.now();
            if (now - lastSave > 1000) { lastSave = now; S.pos = au.currentTime; if (S.tab === tabId || !S.tab) wr(); drawTime(); posState(); }
        });
        au.addEventListener("play", () => { blocked = false; draw(); });
        au.addEventListener("pause", () => draw());
        au.addEventListener("error", () => { if (S.playing && tracks.length > 1) setTimeout(() => step(1, true), 400); else { S.playing = false; wr(); draw(); } });
        const keep = () => { if (curId && !au.paused) { S.pos = au.currentTime; S.playing = true; S.tab = tabId; wr(); } };
        window.addEventListener("pagehide", keep);
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") keep(); });
        if (bc) bc.onmessage = (e) => { const m = e.data || {}; if (m.t === "play" && m.tab !== tabId && !au.paused) { au.pause(); wantPlay = false; draw(); } if (m.t === "lib") load().then(draw); };
        // ── Lock screen and headset controls ──
        const ms = navigator.mediaSession;
        const meta = () => { if (!ms || !cur()) return; try { ms.metadata = new MediaMetadata({ title: cur().name, artist: "Focus music", album: "Library" }); } catch (e) { /* old browser */ } };
        const posState = () => { if (!ms || !ms.setPositionState || !isFinite(au.duration) || !au.duration) return; try { ms.setPositionState({ duration: au.duration, position: Math.min(au.currentTime, au.duration), playbackRate: au.playbackRate || 1 }); } catch (e) { /* bad values */ } };
        if (ms) {
            const h = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) { /* not supported */ } };
            h("play", () => play()); h("pause", () => pause()); h("previoustrack", () => step(-1)); h("nexttrack", () => step(1));
            h("seekto", (d) => { if (d && isFinite(d.seekTime)) { au.currentTime = d.seekTime; posState(); } });
            h("seekbackward", (d) => { au.currentTime = Math.max(0, au.currentTime - ((d && d.seekOffset) || 10)); posState(); });
            h("seekforward", (d) => { au.currentTime = Math.min(au.duration || 0, au.currentTime + ((d && d.seekOffset) || 10)); posState(); });
        }
        // ── Header buttons and the panel ──
        const grp = document.createElement("span");
        grp.className = "mu-chip";
        grp.innerHTML = `<button type="button" class="mu-chip__open" aria-haspopup="dialog" aria-expanded="false" aria-label="Focus music" title="Focus music"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg><span class="mu-eq" aria-hidden="true"><i></i><i></i><i></i></span></button><button type="button" class="mu-chip__pp" hidden></button>`;
        const tg = nav.querySelector("theme-toggle"), sy = nav.querySelector(".sy-chip");
        nav.insertBefore(grp, sy || tg || null);
        const pnl = document.createElement("div");
        pnl.className = "mu";
        pnl.hidden = true;
        pnl.setAttribute("role", "dialog"); pnl.setAttribute("aria-label", "Focus music");
        document.body.append(pnl);
        const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
        const I = {
            play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>', pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none"/>',
            prev: '<path d="M6 5v14M19 5 9 12l10 7z"/>', next: '<path d="M18 5v14M5 5l10 7-10 7z"/>',
            shuf: '<path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.8 0 3-1.3 4-3M14 9.5c1-1.5 2-2.5 3.5-2.5H21M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5"/>',
            rep: '<path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"/>',
        };
        const svg = (p, n) => `<svg viewBox="0 0 24 24" width="${n || 20}" height="${n || 20}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
        let msg = "";
        function drawTime() {
            const sk = pnl.querySelector(".mu-seek");
            if (!sk || pnl.hidden) return;
            if (document.activeElement !== sk) { sk.max = String(Math.max(1, Math.floor(au.duration || 0))); sk.value = String(Math.floor(au.currentTime || 0)); }
            pnl.querySelector(".mu-t").textContent = fmt(au.currentTime) + " / " + (isFinite(au.duration) ? fmt(au.duration) : "0:00");
        }
        function draw() {
            const playing = !au.paused, c = cur();
            const open = grp.querySelector(".mu-chip__open"), pp = grp.querySelector(".mu-chip__pp");
            grp.classList.toggle("is-playing", playing);
            grp.classList.toggle("is-blocked", blocked && S.playing);
            pp.hidden = !c;
            pp.innerHTML = svg(playing ? I.pause : I.play, 16);
            pp.setAttribute("aria-label", blocked && S.playing ? "Tap to keep the music playing" : playing ? "Pause music" : "Play music");
            pp.title = pp.getAttribute("aria-label");
            open.setAttribute("aria-expanded", String(!pnl.hidden));
            if (pnl.hidden) return;
            const rep = { off: "Repeat off", all: "Repeat all", one: "Repeat one" }[S.repeat] || "Repeat all";
            pnl.innerHTML = `<div class="mu__head"><b>Focus music</b><button type="button" class="mu__x" data-mu="close" aria-label="Close">&times;</button></div>
${c ? `<p class="mu__now" title="${esc(c.name)}">${esc(c.name)}</p>
<div class="mu__seekrow"><input type="range" class="mu-seek" min="0" max="1" value="0" step="1" aria-label="Position"><span class="mu-t">0:00 / 0:00</span></div>` : ""}
${blocked && S.playing ? '<p class="mu__tip">The browser paused the music when the page changed. Tap play to carry on.</p>' : ""}
<div class="mu__ctl"><button type="button" class="mu__b${S.shuffle ? " is-on" : ""}" data-mu="shuffle" aria-pressed="${S.shuffle}" aria-label="Shuffle" title="Shuffle">${svg(I.shuf)}</button><button type="button" class="mu__b" data-mu="prev" aria-label="Previous" title="Previous"${tracks.length ? "" : " disabled"}>${svg(I.prev)}</button><button type="button" class="mu__b mu__b--pp" data-mu="pp" aria-label="${playing ? "Pause" : "Play"}" title="${playing ? "Pause" : "Play"}"${tracks.length ? "" : " disabled"}>${svg(playing ? I.pause : I.play, 24)}</button><button type="button" class="mu__b" data-mu="next" aria-label="Next" title="Next"${tracks.length ? "" : " disabled"}>${svg(I.next)}</button><button type="button" class="mu__b${S.repeat !== "off" ? " is-on" : ""}" data-mu="repeat" aria-label="${rep}" title="${rep}">${svg(I.rep)}${S.repeat === "one" ? '<span class="mu__one">1</span>' : ""}</button></div>
<label class="mu__vol"><span>Volume</span><input type="range" class="mu-vol" min="0" max="100" value="${Math.round(S.vol * 100)}" aria-label="Volume"></label>
${tracks.length ? `<ol class="mu__list">${tracks.map((t) => `<li class="${t.id === S.cur ? "is-cur" : ""}"><button type="button" class="mu__tr" data-play="${t.id}" title="${esc(t.name)}">${t.id === S.cur && playing ? '<span class="mu-eq is-on" aria-hidden="true"><i></i><i></i><i></i></span>' : ""}<span>${esc(t.name)}</span></button><button type="button" class="mu__rm" data-rm="${t.id}" aria-label="Remove ${esc(t.name)}" title="Remove">&times;</button></li>`).join("")}</ol>` : '<p class="mu__empty">Add MP3s or other audio from this device. They stay on this device and play offline.</p>'}
<div class="mu__foot"><button type="button" class="lib-tool" data-mu="add">Add tracks</button><input type="file" accept="audio/*,.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.webm" multiple hidden class="mu-file"></div>
<p class="mu__msg" role="status">${esc(msg)}</p>
<p class="mu__note">Saved on this device only, not synced or backed up.</p>`;
            drawTime();
        }
        const place = () => { const h = document.querySelector(".site-header, header"); const b = h ? h.getBoundingClientRect().bottom : 56; pnl.style.top = Math.max(8, Math.round(b) + 6) + "px"; };
        const openP = (on) => { pnl.hidden = !on; if (on) { place(); msg = ""; } draw(); if (on) { const f = pnl.querySelector(".mu__b--pp:not([disabled]), [data-mu=add]"); if (f) f.focus({ preventScroll: true }); } };
        grp.querySelector(".mu-chip__open").addEventListener("click", () => openP(pnl.hidden));
        grp.querySelector(".mu-chip__pp").addEventListener("click", () => { if (au.paused) play(S.cur, blocked ? S.pos : undefined); else pause(); });
        document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pnl.hidden) openP(false); });
        document.addEventListener("pointerdown", (e) => { if (!pnl.hidden && !pnl.contains(e.target) && !grp.contains(e.target)) openP(false); }, true);
        window.addEventListener("resize", () => { if (!pnl.hidden) place(); });
        const addFiles = async (files) => {
            let n = 0, skip = 0, err = "";
            for (const f of files) {
                if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name)) { skip++; continue; }
                if (f.size > MAX) { skip++; err = "Files over 300 MB are left out."; continue; }
                const id = "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
                try { await tx("readwrite", (st) => st.put({ id, name: f.name.replace(/\.[a-z0-9]{2,5}$/i, "").slice(0, 120) || "Track", size: f.size, type: f.type, added: Date.now(), blob: f })); n++; S.order.push(id); }
                catch (e) { err = e && e.name === "QuotaExceededError" ? "This device is out of space for more music." : "A track could not be saved."; break; }
            }
            try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* not available */ }
            wr(); await load();
            msg = (n ? "Added " + n + " track" + (n === 1 ? "" : "s") + "." : "") + (skip ? " " + skip + " file" + (skip === 1 ? " wasn't" : "s weren't") + " audio or too large." : "") + (err ? " " + err : "");
            if (bc) bc.postMessage({ t: "lib" });
            draw();
        };
        pnl.addEventListener("change", (e) => { const f = e.target.closest(".mu-file"); if (f && f.files && f.files.length) { const list = [...f.files]; f.value = ""; addFiles(list); } });
        pnl.addEventListener("input", (e) => {
            if (e.target.classList.contains("mu-vol")) { S.vol = Math.max(0, Math.min(1, +e.target.value / 100)); au.volume = S.vol; wr(); }
            else if (e.target.classList.contains("mu-seek")) { au.currentTime = +e.target.value; S.pos = au.currentTime; wr(); drawTime(); posState(); }
        });
        pnl.addEventListener("click", async (e) => {
            const b = e.target.closest("[data-mu], [data-play], [data-rm]");
            if (!b) return;
            const a = b.dataset.mu;
            if (a === "close") openP(false);
            else if (a === "add") pnl.querySelector(".mu-file").click();
            else if (a === "pp") { if (au.paused) play(S.cur, blocked ? S.pos : undefined); else pause(); }
            else if (a === "prev") { if (au.currentTime > 4) { au.currentTime = 0; } else step(-1); }
            else if (a === "next") step(1);
            else if (a === "shuffle") { S.shuffle = !S.shuffle; wr(); draw(); }
            else if (a === "repeat") { S.repeat = { all: "one", one: "off", off: "all" }[S.repeat] || "all"; wr(); draw(); }
            else if (b.dataset.play) { if (b.dataset.play === S.cur && !au.paused) pause(); else play(b.dataset.play, b.dataset.play === S.cur ? undefined : 0); }
            else if (b.dataset.rm) {
                const id = b.dataset.rm, t = tracks.find((x) => x.id === id);
                if (!t || !window.confirm('Remove "' + t.name + '" from this device?')) return;
                if (id === S.cur) { const more = tracks.length > 1 && !au.paused; if (more) step(1); else { pause(); au.removeAttribute("src"); au.load(); if (url) URL.revokeObjectURL(url); url = ""; curId = ""; S.cur = ""; S.pos = 0; } }
                await tx("readwrite", (st) => st.delete(id)).catch(() => {});
                S.order = S.order.filter((x) => x !== id); wr(); await load();
                if (bc) bc.postMessage({ t: "lib" });
                draw();
            }
        });
        window.addEventListener("storage", (e) => { if (e.key === SK) { const o = rd(); S.shuffle = !!o.shuffle; S.repeat = o.repeat || S.repeat; if (Array.isArray(o.order)) S.order = o.order; } });
        // ── Carry on where the last page stopped ──
        load().then(async () => {
            const c = cur();
            if (c) { await setSrc(c.id, S.pos); au.volume = S.vol; meta(); }
            if (c && S.playing && S.tab === tabId && Date.now() - (S.t || 0) < 30 * 60000) await play(c.id, S.pos);
            else if (S.playing && S.tab === tabId) { S.playing = false; wr(); }
            draw();
        });
        window.__music = { state: () => ({ playing: !au.paused, cur: S.cur, pos: au.currentTime, blocked, tracks: tracks.length, repeat: S.repeat, shuffle: S.shuffle }), add: addFiles };
    };
    if (document.prerendering) document.addEventListener("prerenderingchange", start, { once: true });
    else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
})();
