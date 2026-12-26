const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

// The site no longer uses Google Analytics. Clear what it left behind on this device.
(() => {
    try { localStorage.removeItem("cookie-consent"); } catch (e) {}
    try {
        document.cookie.split(";").forEach((c) => {
            const name = c.split("=")[0].trim();
            if (name.indexOf("_ga") !== 0) return;
            for (const d of ["", "; domain=" + location.hostname, "; domain=." + location.hostname]) document.cookie = name + "=; Max-Age=0; path=/" + d;
        });
    } catch (e) {}
})();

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

// The color-scheme meta follows the theme, set first by the theme script in the page head. A browser's own dark mode
// (Chrome's "Darken websites", Samsung Internet's dark mode) reads it: "dark" says the page is dark already, and
// "only light" asks it to leave the light theme as it is.
(() => {
    const m = document.querySelector('meta[name="color-scheme"]');
    if (!m) return;
    const set = () => { const v = document.documentElement.getAttribute("data-theme") === "light" ? "only light" : "dark"; if (m.content !== v) m.content = v; };
    set();
    new MutationObserver(set).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
})();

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

// ── Header fit ──
// The site header must never be wider than the screen: a row that runs past the edge makes the whole page wider, so
// a phone or tablet opens it with a sideways scroll. Widths alone can't say when it fits, because the text size and
// the tablet's display size change the room. So this measures and folds the least needed parts, one step at a time,
// until the row fits: Topics, then the surname, then the links (they are in the footer too). Last of all the buttons
// scroll sideways inside the header, never the page. Classes hf-1, hf-3b, hf-2b, hf-5 on .site-header, cumulative
// (CSS at "Header fit" in elements.css). window.__headerFit() runs it again.
(function () {
    const head = document.querySelector(".site-header");
    const inner = head && head.querySelector(".site-header__inner");
    const nav = inner && inner.querySelector(".site-nav");
    if (!nav) return;
    const brand = inner.querySelector(".brand");
    // what each step hides, in order (CSS matches the step's class)
    const STEPS = ["hf-1", "hf-3b", "hf-2b", "hf-5"];
    let lvl = 0;
    const set = (n) => { STEPS.forEach((c, i) => head.classList.toggle(c, i < n)); lvl = n; };
    const over = () => {
        const cs = getComputedStyle(inner);
        const edge = inner.getBoundingClientRect().right - (parseFloat(cs.paddingRight) || 0) + 1;
        const left = inner.getBoundingClientRect().left + (parseFloat(cs.paddingLeft) || 0) - 1;
        // The buttons themselves, not the nav's scroll width: a badge or a focus ring drawn outside
        // an icon made the nav read as too wide even on a computer screen.
        let lo = Infinity;
        for (const el of nav.children) {
            if (!el.getClientRects().length) continue;
            const p = getComputedStyle(el).position;
            if (p === "absolute" || p === "fixed") continue;
            const r = el.getBoundingClientRect();
            if (!r.width) continue;
            if (r.right > edge || r.left < left) return true;
            lo = Math.min(lo, r.left);
        }
        if (!brand || !brand.getClientRects().length) return false;
        const b = brand.getBoundingClientRect();
        return b.right > edge || (lo !== Infinity && b.right > lo + 1);
    };
    const fit = () => {
        if (!head.isConnected || !inner.clientWidth) return;
        // a lower step may fit again (a wider window, a button gone): try each, keep the first that overflows undone
        while (lvl > 0) { set(lvl - 1); if (over()) { set(lvl + 1); break; } }
        while (lvl < STEPS.length && over()) set(lvl + 1);
    };
    let raf = 0;
    const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fit(); }); };
    fit();
    if (typeof ResizeObserver === "function") { const ro = new ResizeObserver(soon); ro.observe(inner); ro.observe(nav); }
    new MutationObserver(soon).observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class", "style"] });
    addEventListener("resize", soon);
    addEventListener("pageshow", soon);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon, () => {});
    window.__headerFit = () => { fit(); return { level: lvl, steps: STEPS.slice(0, lvl) }; };
})();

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

// ── Code colouring in the browser ──
// Posts are coloured when they are built (highlight.js). This colours what the build left plain: blocks with no
// language or an unknown one, and HTTP requests and responses (often labelled as something else). It builds text
// nodes and spans only (never HTML from the code), so nothing in a block can run, and copying gives back exactly the
// same text. Classes are highlight.js's, so the site's colours apply.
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
    // Code blocks: only those the build left plain, and HTTP messages it coloured as something else
    function colorBlocks(scope) {
        const list = [...(scope || document).querySelectorAll("pre > code")].filter((c) => !c.classList.contains("cx"));
        let i = 0;
        const step = () => {
            const end = Math.min(list.length, i + 25);
            for (; i < end; i++) {
                const c = list[i], lang = labelOf(c);
                if (lang === "terminal") continue;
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

// Turning a phone or tablet: the page fits the screen again. A pinch zoom left from before would otherwise carry over, and
// the page (the code editor most of all) shows scroll bars both ways. Zooming in by hand still works afterwards: the
// viewport is held at scale 1 for a moment, then given back as it was.
(() => {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta || !window.matchMedia) return;
    const base = meta.getAttribute("content") || "width=device-width, initial-scale=1";
    let t = 0;
    const fit = () => {
        clearTimeout(t);
        meta.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1");
        t = setTimeout(() => { meta.setAttribute("content", base); if (window.scrollX) window.scrollTo(0, window.scrollY); }, 350);
    };
    const mq = matchMedia("(orientation: portrait)");
    if (mq.addEventListener) mq.addEventListener("change", fit); else if (mq.addListener) mq.addListener(fit);
})();
// Code as it should land in an editor (LeetCode, VS Code, a terminal): one real line break per line, plain spaces for
// non-breaking ones, no zero-width characters, no trailing spaces. Used by every Copy button and by Ctrl+C inside code.
const codeText = (t) => String(t || "").replace(/\r\n?/g, "\n").replace(/[\u00a0\u2007\u202f]/g, " ").replace(/[\u200b-\u200d\u2060\ufeff]/g, "").replace(/[ \t]+$/gm, "");
// Copying a selection inside a code block gives only the plain text (no colours or HTML), cleaned the same way, so it
// pastes with its lines and indents intact. The code editor (CodeMirror) handles its own copy.
document.addEventListener("copy", (e) => {
    const sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed || !e.clipboardData) return;
    const n = sel.anchorNode, el = n && (n.nodeType === 1 ? n : n.parentElement);
    const pre = el && el.closest && el.closest("pre");
    if (!pre || el.closest(".cm-editor") || !pre.contains(sel.focusNode)) return;
    const box = document.createElement("div");
    for (let i = 0; i < sel.rangeCount; i++) box.appendChild(sel.getRangeAt(i).cloneContents());
    box.querySelectorAll("button, .code-copy-btn, .md-code__cp").forEach((b) => b.remove());
    e.clipboardData.setData("text/plain", codeText(box.textContent));
    e.preventDefault();
});

function enhanceProse(scope) {
    // A to-do in a list has no label of its own: its line is its name for screen readers
    scope.querySelectorAll('li input[type="checkbox"]:not([aria-label])').forEach((b) => { if (!b.closest("label") && !b.labels.length) b.setAttribute("aria-label", b.closest("li").textContent.trim().slice(0, 120) || "To do"); });
    codeColor.colorBlocks(scope);
    // Copy buttons on code blocks
    scope.querySelectorAll(".prose pre").forEach((pre) => {
        const code = pre.querySelector("code");
        if (!code) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "code-copy-btn";
        btn.textContent = "Copy";
        btn.addEventListener("click", () => {
            // textContent, not innerText: innerText follows the page's styles and can join lines into one
            navigator.clipboard.writeText(codeText(code.textContent)).then(() => {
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
            if (!code) return;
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

// ── Layers: the back gesture closes what is open, and it keeps the keyboard inside ──
// A zoomed image is a layer over the page. While one is open the page holds ONE extra history entry (state {__lg: 1}),
// so Android's back gesture (or the browser's Back) closes it instead of leaving the page. Closing it any other way
// takes that entry back out (history.back()), unless the page is navigating away. Tab and Shift+Tab stay inside it.
(function () {
    const H = document.documentElement;
    const shown = (el) => !el.hidden && el.isConnected && el.getClientRects().length > 0;
    const click = (sel) => (el) => { const b = el.querySelector(sel); if (b) { b.click(); return true; } return false; };
    const esc = (el) => { el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true })); return true; };
    const DEFS = [
        { s: ".img-zoom", open: shown, close: (el) => { el.click(); return true; } },
    ];
    let stack = []; // [{el, d}], oldest first
    let guard = false; // our history entry is on top
    let skipPop = 0; // pops we caused ourselves
    let leaving = 0; // the page is navigating away (time it started)
    const isGuard = () => !!(history.state && history.state.__lg);
    // A view may set its address while our own step back is still under way (a sheet closed, then at once another view):
    // it would be set on the entry being left, and the step would bring the old view back. So it is set again on arrival.
    let late = null;
    const rep = history.replaceState.bind(history);
    try { history.replaceState = (st, t, url) => { if (skipPop > 0 && !(st && st.__lg)) late = [st, t, url]; return rep(st, t, url); }; } catch (e) { /* kept as it is */ }
    const scan = () => {
        const now = [];
        for (const d of DEFS) document.querySelectorAll(d.s).forEach((el) => { if (!now.some((x) => x.el === el) && d.open(el)) now.push({ el, d }); });
        const kept = stack.filter((x) => now.some((y) => y.el === x.el));
        now.forEach((y) => { if (!kept.some((x) => x.el === y.el)) kept.push(y); });
        stack = kept;
        if (document.prerendering) return;
        if (stack.length && !guard) {
            try { history.pushState({ __lg: 1 }, ""); guard = true; } catch (e) { /* history not available */ }
        } else if (!stack.length && guard) {
            guard = false;
            if (isGuard() && !(leaving && Date.now() - leaving < 3000)) { skipPop++; try { history.back(); } catch (e) { skipPop--; } }
        }
    };
    let queued = 0;
    const later = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; scan(); }); };
    const start = () => {
        new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
        new MutationObserver(later).observe(H, { attributes: true, attributeFilter: ["class"] });
        // A page opened again on our leftover history entry (a reload, or back from another page): nothing is open, so
        // step over the entry, or the next back press would seem to do nothing
        if (isGuard()) { skipPop++; try { history.back(); } catch (e) { skipPop--; } }
        scan();
    };
    if (window.navigation && navigation.addEventListener) navigation.addEventListener("navigate", (e) => { if (e.navigationType !== "traverse" && !e.hashChange && !(e.destination && e.destination.sameDocument)) leaving = Date.now(); }); // our own pushState is same-document
    window.addEventListener("pageshow", () => { leaving = 0; later(); });
    window.addEventListener("popstate", () => {
        if (skipPop > 0) { skipPop--; if (!skipPop && late) { const l = late; late = null; if (!isGuard()) try { rep(...l); } catch (e) { /* sandboxed */ } } guard = isGuard(); later(); return; }
        if (!guard || isGuard()) return; // not our entry
        guard = false;
        const top = stack[stack.length - 1];
        if (top) { try { top.d.close(top.el); } catch (e) { /* closed already */ } }
        later(); // any layer still open gets the entry back
    });
    // Keyboard: Tab stays in a modal layer, Esc closes the top layer if nothing else took the key
    const focusables = (el) => [...el.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]')].filter((x) => x.getClientRects().length && !x.closest("[hidden], [inert]"));
    let escTop = null;
    document.addEventListener("keydown", (e) => {
        const top = stack[stack.length - 1];
        escTop = e.key === "Escape" ? top || null : null;
        if (e.key !== "Tab" || !top || !top.d.open(top.el)) return;
        const box = top.el.matches('[aria-modal="true"]') ? top.el : top.el.querySelector('[aria-modal="true"]');
        if (!box) return;
        const f = focusables(box);
        if (!f.length) { e.preventDefault(); return; }
        const a = document.activeElement, i = f.indexOf(a);
        if (!box.contains(a)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
        else if (e.shiftKey && (i === 0 || a === box)) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }, true);
    window.addEventListener("keydown", (e) => {
        const top = escTop;
        escTop = null;
        if (e.key !== "Escape" || e.defaultPrevented || !top || top !== stack[stack.length - 1] || !top.el.isConnected || !top.d.open(top.el)) return;
        if (e.target && e.target.closest && e.target.closest(".cm-editor")) return; // the code editor's own Esc
        e.preventDefault();
        try { top.d.close(top.el); } catch (err) { /* closed already */ }
    });
    // Before a view goes to its next address: takes the entry of a layer that just closed out now, and answers a promise
    // while the browser is still stepping back (going on at once would land on the wrong page), or null
    const settle = () => { scan(); if (skipPop <= 0) return null; return new Promise((res) => { const d = () => { clearTimeout(t); window.removeEventListener("popstate", d); res(); }, t = setTimeout(d, 900); window.addEventListener("popstate", d); }); };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start, { once: true });
    if (document.prerendering) document.addEventListener("prerenderingchange", () => scan(), { once: true });
})();

document.addEventListener("DOMContentLoaded", () => {
    // Load-in motion only runs while someone is watching: prerendered pages start it
    // on activation, and pages opened in a background tab skip it entirely
    if (document.prerendering) document.addEventListener("prerenderingchange", initMotion, { once: true });
    else if (document.visibilityState === "visible") initMotion();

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

// "New version ready": every open page compares its own version (the ?v= on its site.js) with /version.txt,
// which each deploy writes. When they differ, the page offers a one-tap reload. One tab's check is shared with the
// others through localStorage (ver-latest), so a dozen open tabs make one request, and a tab that was asleep or
// offline hears about the update when it wakes. Nothing reloads by itself.
(function () {
    if (!document.querySelector || !window.fetch) return;
    const sc = document.querySelector('script[src*="/site.js?v="]');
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
            go.disabled = true;
            go.textContent = "Reloading";
            ss("ver-tried", bar.dataset.v + ":" + Date.now());
            try { await fetch(location.href, { cache: "reload", credentials: "same-origin" }); } catch (e) { /* offline: the reload below still tries */ }
            location.reload();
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
})();
