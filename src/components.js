const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

// The site no longer uses Google Analytics (no third-party script may run on
// the same origin as the library). Clear what it left behind on this device.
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
// a phone or tablet opens it with a sideways scroll and the reader zooms out on every page (a Galaxy Tab S8+ in
// portrait, 876 px, held the name, the blog links and every study button in about 920 px). Widths alone can't say
// when it fits, because the study pages add buttons later (sync, music and play, the study clock, reading mode) and
// the text size and the tablet's display size change the room. So this measures and folds the least needed parts,
// one step at a time, until the row fits: Topics, then on study pages the blog links, the surname and the name (the
// Library home button stands in for it), on the blog the surname and then the links (they are in the footer too).
// Last of all the buttons scroll sideways inside the header, never the page. Classes hf-1 ... hf-5 on .site-header,
// cumulative (CSS at "Header fit" in elements.css). window.__headerFit() runs it again (tests).
(function () {
    const head = document.querySelector(".site-header");
    const inner = head && head.querySelector(".site-header__inner");
    const nav = inner && inner.querySelector(".site-nav");
    if (!nav) return;
    const brand = inner.querySelector(".brand");
    const locked = document.body.classList.contains("locked-app");
    // what each step hides, in order (CSS matches the step's class)
    const STEPS = locked ? ["hf-1", "hf-2", "hf-3", "hf-4", "hf-5"] : ["hf-1", "hf-3b", "hf-2b", "hf-5"];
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
                if (/^(?:markmap|terminal|mermaid|playground)$/.test(lang)) continue;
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
    const SKIP = "pre, code, kbd, samp, a, button, input, textarea, select, label, svg, script, style, h1, h2, h3, h4, h5, h6, .gl, .hl-ai, .ce-pins, .hl-tool, .hl-pop, .katex, .mindmap, .pg, .mock-bar, .nb-bar, .bk-foot, .locked__answers, .locked__cards, .ai-card, .fc, [contenteditable]";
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
window.__codeText = codeText;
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

// Playgrounds: a ```playground block (JSON) becomes an interactive figure, drawn by
// /playground.js, which is loaded only when a page has one (see that file)
function playgrounds(scope) {
    if (!scope.querySelector("pre > code.language-playground")) return;
    if (window.__playground) { window.__playground.render(scope); return; }
    const sc = document.querySelector('script[src*="/components.js"]');
    const v = sc ? (sc.getAttribute("src").match(/[?&]v=([\w]+)/) || [])[1] : "";
    const s = document.createElement("script");
    s.src = "/playground.js" + (v ? "?v=" + v : "");
    s.onload = () => { if (window.__playground) window.__playground.render(scope); };
    document.head.appendChild(s);
}

// Maths in the browser. Pages built with "math: true" arrive already typeset and only need /katex.css. Maths written
// after the build (AI notes and answers, "$...$" in a figure) is a <span class="md-math" data-tex="..."> showing its
// LaTeX as text; window.__math.typeset() loads /katex.js once and swaps each one for a formula. KaTeX builds the
// formula with DOM calls (no innerHTML) and runs with trust off, so a formula cannot add links, styles or scripts.
// Offline or on an error the LaTeX stays as text, so nothing is lost.
const math = (() => {
    let p = null;
    const css = () => {
        if (document.querySelector('link[href="/katex.css"]')) return;
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/katex.css";
        document.head.appendChild(link);
    };
    const load = () => {
        if (window.katex) return Promise.resolve(window.katex);
        if (p) return p;
        css();
        const sc = document.querySelector('script[src*="/components.js"]');
        const v = sc ? (sc.getAttribute("src").match(/[?&]v=([\w]+)/) || [])[1] : "";
        p = new Promise((res, rej) => {
            const s = document.createElement("script");
            s.src = "/katex.js" + (v ? "?v=" + v : "");
            s.onload = () => (window.katex ? res(window.katex) : rej(new Error("KaTeX did not load")));
            s.onerror = () => { p = null; rej(new Error("KaTeX did not load")); }; // offline: try again next time
            document.head.appendChild(s);
        });
        return p;
    };
    const one = (k, el) => {
        const tex = el.dataset.tex || "";
        el.dataset.done = "1";
        if (!tex.trim() || tex.length > 2000) return;
        try {
            const box = document.createElement("span");
            k.render(tex, box, { displayMode: el.dataset.d === "1", throwOnError: true, trust: false, strict: "ignore", maxSize: 20, maxExpand: 300, output: "htmlAndMathml" });
            el.replaceChildren(...box.childNodes);
            el.classList.add("md-math--ok");
            el.setAttribute("title", tex.length > 200 ? tex.slice(0, 200) + "..." : tex);
        } catch (e) {
            el.classList.add("md-math--raw"); // not valid LaTeX: keep it as written
        }
    };
    const typeset = (root) => {
        const r = root || document, sel = ".md-math[data-tex]:not([data-done])";
        const list = (r.matches && r.matches(sel) ? [r] : []).concat([...r.querySelectorAll(sel)]);
        if (!list.length) return Promise.resolve(0);
        return load().then((k) => { list.forEach((el) => one(k, el)); return list.length; }, () => 0);
    };
    // A span for one formula (its LaTeX shows as text until it is typeset)
    const span = (tex, display) => {
        const el = document.createElement("span");
        el.className = "md-math" + (display ? " md-math--d" : "");
        el.dataset.tex = tex;
        if (display) el.dataset.d = "1";
        el.textContent = display ? "$$" + tex + "$$" : "$" + tex + "$";
        return el;
    };
    // The text of a piece of a page with each formula as its LaTeX ($...$), not the letters KaTeX draws it with
    const texOf = (k) => {
        const m = k.closest(".md-math[data-tex]");
        if (m) return m.dataset.d ? "$$" + m.dataset.tex + "$$" : "$" + m.dataset.tex + "$";
        const a = k.querySelector('annotation[encoding="application/x-tex"]');
        const t = a ? a.textContent.trim() : "";
        return t ? (k.classList.contains("katex-display") || k.closest(".katex-display") ? "$$" + t + "$$" : "$" + t + "$") : "";
    };
    const outer = (n) => {
        const e = n && (n.nodeType === 1 ? n : n.parentElement);
        return e && (e.closest(".md-math[data-tex]") || e.closest(".katex-display") || e.closest(".katex"));
    };
    // A selection as text: a formula picked even in part counts whole and comes out as its LaTeX
    const selText = (sel) => {
        if (!sel || sel.isCollapsed || !sel.rangeCount) return "";
        const r = sel.getRangeAt(0).cloneRange();
        const root = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement;
        const a = outer(r.startContainer), b = outer(r.endContainer);
        if (!a && !b && !(root && (root.querySelector(".katex, .md-math") || outer(root)))) return sel.toString();
        if (a) r.setStartBefore(a);
        if (b) r.setEndAfter(b);
        const d = document.createElement("div");
        d.append(r.cloneContents());
        [...d.querySelectorAll(".md-math[data-tex], .katex-display, .katex")].forEach((k) => { if (d.contains(k) && !k.parentElement.closest(".md-math[data-tex], .katex-display, .katex")) k.replaceWith(document.createTextNode(texOf(k))); });
        d.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6, div, pre, blockquote, tr, br").forEach((x) => x.after(document.createTextNode("\n")));
        return d.textContent.replace(/\n{3,}/g, "\n\n");
    };
    return { load, css, typeset, span, selText, texOf };
})();
window.__math = math;

// ── Diagrams in notes and books ──
// A ```diagram block in a notebook or book chapter is drawn when the page is locked (scripts/protect.cjs, with the
// question bank's engine, scripts/qb-diagram.cjs) as <figure class="qd-fig" data-qd>. Here it gets what the question
// bank's own page gives its diagrams (src/qbank.js wires those itself and marks them with __ink, so they are skipped):
// a tap or Full screen opens it in a viewer (drag, pinch, wheel, + and −, Fit, Esc, the back gesture through the layers
// helper below), and a wide diagram that would shrink too much on a narrow screen shows its top to bottom layout
// (the <template class="qd-alt"> the build adds), with a button to switch by hand.
function diagrams(scope) {
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const dims = (svg) => { const v = (svg.getAttribute("viewBox") || "0 0 100 100").split(/\s+/).map(Number); return [v[2] || 100, v[3] || 100]; };
    scope.querySelectorAll("figure.qd-fig[data-qd]").forEach((fig) => {
        if (fig.__ink || fig.__qdNote) return;
        const scroll = fig.querySelector(".qd-scroll");
        const wide = scroll && scroll.querySelector("svg");
        if (!wide) return;
        fig.__qdNote = true;
        const cap = fig.querySelector(".qd-cap");
        const title = (fig.querySelector(".qd-cap span") || {}).textContent || "Diagram";
        const tpl = fig.querySelector("template.qd-alt");
        const tall = tpl && tpl.content.querySelector("svg") ? document.importNode(tpl.content.querySelector("svg"), true) : null;
        const ww = dims(wide)[0], tw = tall ? dims(tall)[0] : 0;
        let cur = "wide", pinned = "";
        const show = (which) => {
            const el = which === "tall" && tall ? tall : wide;
            if (scroll.querySelector("svg") !== el) scroll.replaceChild(el, scroll.querySelector("svg"));
            scroll.style.setProperty("--qd-w", dims(el)[0] + "px");
            cur = el === tall ? "tall" : "wide";
            fig.classList.toggle("is-tall", cur === "tall");
            if (flip) { flip.textContent = cur === "tall" ? "Wide layout" : "Top to bottom"; flip.setAttribute("aria-pressed", String(cur === "tall")); }
        };
        // The tall layout when the wide one would show below about 75% of its size and the tall one 1.3 times bigger
        const pick = () => {
            if (!tall || pinned) return;
            const room = scroll.clientWidth - 20;
            if (room <= 0) return;
            const sw = Math.min(1, room / ww), st = Math.min(1, room / tw);
            show(sw < 0.75 && st >= sw * 1.3 ? "tall" : "wide");
        };
        let flip = null;
        if (tall && cap) {
            flip = mk("button", "qd-full qd-flow", "Top to bottom");
            flip.type = "button";
            flip.setAttribute("aria-pressed", "false");
            flip.addEventListener("click", () => { pinned = cur === "tall" ? "wide" : "tall"; show(pinned); });
            cap.insertBefore(flip, cap.querySelector("[data-qd-full]"));
        }
        pick();
        if (tall && window.ResizeObserver) new ResizeObserver(pick).observe(scroll);
        const open = () => {
            const sel = window.getSelection && window.getSelection();
            if (sel && !sel.isCollapsed && fig.contains(sel.anchorNode)) return; // the end of selecting its words
            diagramView(scroll.querySelector("svg"), title, fig);
        };
        const btn = fig.querySelector("[data-qd-full]");
        if (btn) btn.addEventListener("click", open);
        [wide, tall].forEach((svg) => {
            if (!svg) return;
            svg.setAttribute("tabindex", "0");
            svg.setAttribute("role", "button");
            svg.setAttribute("aria-label", "Open the diagram full screen: " + title);
            svg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
        });
        // A tap or click on the diagram opens it: a press that starts on it and ends within 10 px and 700 ms. Read from the
        // press itself, not the click event, which a browser sends to a parent when the release lands elsewhere; a finger
        // that scrolls a wide diagram sideways moves further and does not open it.
        scroll.addEventListener("pointerdown", (e) => {
            if (e.button > 0 || !e.target.closest || !e.target.closest("svg")) return;
            const x0 = e.clientX, y0 = e.clientY, t0 = Date.now(), id = e.pointerId;
            const end = (u) => {
                if (u.pointerId !== id) return;
                window.removeEventListener("pointerup", end, true);
                window.removeEventListener("pointercancel", end, true);
                if (u.type === "pointerup" && Math.hypot(u.clientX - x0, u.clientY - y0) <= 10 && Date.now() - t0 <= 700) open();
            };
            window.addEventListener("pointerup", end, true);
            window.addEventListener("pointercancel", end, true);
        });
    });
}

// The full screen viewer for a diagram of a note or book (the same look as the question bank's, .qd-view)
function diagramView(svg, title, fig) {
    if (!svg || document.querySelector(".qd-view")) return;
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const v = (svg.getAttribute("viewBox") || "0 0 100 100").split(/\s+/).map(Number);
    const W = v[2] || 100, H = v[3] || 100;
    const copy = svg.cloneNode(true);
    ["tabindex", "role", "aria-label"].forEach((a) => copy.removeAttribute(a));
    copy.setAttribute("width", W); copy.setAttribute("height", H);
    const stage = mk("div", "qd-stage"); stage.appendChild(copy);
    const box = mk("div", "qd-view qd-view--note");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", title);
    const bar = mk("div", "qd-view__bar");
    const btn = (cls, text, label, fn) => { const b = mk("button", "qd-btn" + (cls ? " " + cls : ""), text); b.type = "button"; if (label) b.setAttribute("aria-label", label); b.addEventListener("click", fn); return b; };
    const zoomLbl = mk("span", "qd-zoom"); zoomLbl.setAttribute("aria-live", "polite");
    bar.append(mk("span", "qd-view__t", title), btn("", "−", "Zoom out", () => zoomBy(1 / 1.4)), zoomLbl, btn("", "+", "Zoom in", () => zoomBy(1.4)), btn("qd-btn--w", "Fit", "", () => fit()), btn("qd-btn--x", "×", "Close", () => close()));
    const area = mk("div", "qd-view__area"); area.appendChild(stage);
    const coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
    box.append(bar, area, mk("p", "qd-view__hint", coarse ? "Drag to move, pinch to zoom, double tap to zoom in." : "Drag to move, scroll to zoom, + and − keys, 0 to fit, Esc to close."));
    document.body.appendChild(box);
    document.documentElement.classList.add("qd-open");
    let sc = 1, tx = 0, ty = 0, minSc = 0.2, fitted = true;
    const apply = () => { stage.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + sc + ")"; zoomLbl.textContent = Math.round(sc * 100) + "%"; };
    const clampPan = () => {
        const r = area.getBoundingClientRect(), w = W * sc, hh = H * sc;
        const kx = Math.max(40, Math.min(w, r.width) * 0.3), ky = Math.max(40, Math.min(hh, r.height) * 0.3);
        tx = Math.min(r.width - kx, Math.max(kx - w, tx));
        ty = Math.min(r.height - ky, Math.max(ky - hh, ty));
    };
    function fit() {
        const r = area.getBoundingClientRect();
        if (!r.width || !r.height) return;
        sc = Math.min(r.width / W, r.height / H) * 0.96;
        minSc = sc * 0.5;
        tx = (r.width - W * sc) / 2; ty = (r.height - H * sc) / 2;
        fitted = true; apply();
    }
    function zoomAt(f, cx, cy) {
        fitted = false;
        const ns = Math.max(minSc, Math.min(6, sc * f));
        tx = cx - (cx - tx) * (ns / sc); ty = cy - (cy - ty) * (ns / sc); sc = ns;
        clampPan(); apply();
    }
    function zoomBy(f) { const r = area.getBoundingClientRect(); zoomAt(f, r.width / 2, r.height / 2); }
    const local = (e) => { const r = area.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pts = new Map();
    let last = null, lastTap = 0;
    area.addEventListener("pointerdown", (e) => {
        try { area.setPointerCapture(e.pointerId); } catch (x) { /* not capturable */ }
        pts.set(e.pointerId, local(e));
        if (pts.size === 1) {
            const now = Date.now();
            if (e.pointerType !== "mouse" && now - lastTap < 300) { const [x, y] = local(e); zoomAt(2, x, y); lastTap = 0; }
            else lastTap = now;
        }
        last = null;
    });
    area.addEventListener("pointermove", (e) => {
        if (!pts.has(e.pointerId)) return;
        const prev = pts.get(e.pointerId), p = local(e);
        pts.set(e.pointerId, p);
        if (pts.size === 1) { tx += p[0] - prev[0]; ty += p[1] - prev[1]; fitted = false; clampPan(); apply(); return; }
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (last) { tx += c[0] - last.c[0]; ty += c[1] - last.c[1]; if (last.d > 0) zoomAt(d / last.d, c[0], c[1]); else apply(); }
        last = { d, c };
    });
    const up = (e) => { pts.delete(e.pointerId); last = null; };
    area.addEventListener("pointerup", up);
    area.addEventListener("pointercancel", up);
    area.addEventListener("wheel", (e) => { e.preventDefault(); const [x, y] = local(e); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), x, y); }, { passive: false });
    const onKey = (e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); }
        else if (e.key === "+" || e.key === "=") zoomBy(1.25);
        else if (e.key === "-") zoomBy(0.8);
        else if (e.key === "0") fit();
    };
    document.addEventListener("keydown", onKey, true);
    let aw = 0, ah = 0;
    const onResize = () => {
        const r = area.getBoundingClientRect();
        if (!r.width || !r.height || (r.width === aw && r.height === ah)) return;
        if (fitted || !aw) fit();
        else { tx += (r.width - aw) / 2; ty += (r.height - ah) / 2; clampPan(); apply(); }
        aw = r.width; ah = r.height;
    };
    const ro = window.ResizeObserver ? new ResizeObserver(onResize) : null;
    if (ro) ro.observe(area); else window.addEventListener("resize", onResize);
    onResize();
    const back = document.activeElement;
    const xb = box.querySelector(".qd-btn--x");
    if (xb) xb.focus({ preventScroll: true });
    let done = false;
    function close() {
        if (done) return;
        done = true;
        document.removeEventListener("keydown", onKey, true);
        if (ro) ro.disconnect(); else window.removeEventListener("resize", onResize);
        box.remove();
        document.documentElement.classList.remove("qd-open");
        const to = back && back.isConnected ? back : fig && fig.querySelector(".qd-scroll svg");
        if (to && to.focus) to.focus({ preventScroll: true });
    }
}

function enhanceProse(scope) {
    playgrounds(scope);
    diagrams(scope);
    // Maths in pages unlocked after load (notebooks and books with math: true)
    if (scope !== document && scope.querySelector(".katex")) math.css();
    codeColor.colorBlocks(scope);
    if (/^\/locked\//.test(location.pathname)) glossary.mark(scope);
    // Copy buttons on code blocks
    scope.querySelectorAll(".prose pre").forEach((pre) => {
        const code = pre.querySelector("code");
        if (!code || code.classList.contains("language-markmap") || code.classList.contains("language-playground")) return;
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
        // Try it: opens the block in the Code pad (locked pages, languages the editor knows), next to Copy
        if (/^\/locked\//.test(location.pathname) && window.__codePad && window.__codePad.langOf(pre) && !pre.closest(".ce, .ai-card, .fc, .hl-pop")) {
            const tb = document.createElement("button");
            tb.type = "button";
            tb.className = "code-copy-btn code-try-btn";
            tb.textContent = "Try it";
            tb.title = "Open this code in the Code pad to run it and ask the AI about it";
            tb.addEventListener("click", () => window.__codePad.send(codeText(code.textContent), pre));
            pre.appendChild(tb);
        }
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
            if (!code || code.classList.contains("language-markmap") || code.classList.contains("language-playground")) return;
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

// ── Layers: the back gesture closes what is open, and pop-ups keep the keyboard inside ──
// Cards, dialogs and panels that sit over the page (flashcards, Ask AI, the Data dialog, the Paper sheet, the code
// editor, a diagram in full screen, a part's comment card, a zoomed image...) are layers. While any is open the page
// holds ONE extra history entry (state {__lg: 1}), so Android's back gesture (or the browser's Back) closes the top
// layer through its own close button instead of leaving the page. Closing a layer any other way takes that entry back
// out (history.back()), unless the page is navigating away. Layers are found by watching the page, so each tool keeps
// its own code. While a modal layer (aria-modal) is on top, Tab and Shift+Tab stay inside it, and Esc closes the top
// layer when its own code did not already handle the key. window.__layers.top() is the top layer, for tests.
(function () {
    const H = document.documentElement;
    const shown = (el) => !el.hidden && el.isConnected && el.getClientRects().length > 0;
    const click = (sel) => (el) => { const b = el.querySelector(sel); if (b) { b.click(); return true; } return false; };
    const esc = (el) => { el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true })); return true; };
    // Most specific first: a part's card inside the diagram viewer is its own layer
    const DEFS = [
        { s: ".qd-view", open: shown, close: click(".qd-btn--x") },
        { s: ".qd-ps.qd-pop", open: shown, close: click(".qd-ps__x") },
        { s: ".sc-done", open: shown, close: click(".sc-done__skip") },
        { s: ".img-zoom", open: shown, close: (el) => { el.click(); return true; } },
        { s: ".kb-help", open: shown, close: click(".fc__x") },
        { s: ".rd-pop", open: shown, close: click(".rd-pop__x") },
        { s: ".pal", open: shown, close: (el) => { const i = el.querySelector("input"); return i ? esc(i) : false; } },
        { s: ".hl-cpop", open: shown, close: click(".hl-cpop__x") },
        { s: ".hl-pop", open: shown, close: (el) => { el.hidden = true; return true; } },
        { s: ".ai-card", open: shown, close: click(".ai-x") },
        { s: ".fc", open: shown, close: click(".fc__x") },
        { s: ".gl-card", open: (el) => shown(el) && !!(window.matchMedia && matchMedia("(hover: none)").matches), close: click(".gl-card__x") }, // a tapped term on a touch screen, not a mouse hover
        { s: ".mu", open: shown, close: click(".mu__x") },
        { s: ".sc-pop", open: shown, close: (el) => { const c = document.querySelector(".sc-chip"); if (c) { c.click(); return true; } el.hidden = true; return true; } },
        { s: ".bk-sheet", open: shown, close: (el) => { const s = el.parentElement && el.parentElement.querySelector(".bk-scrim"); if (s) { s.click(); return true; } return false; } },
        { s: ".rp", open: () => H.classList.contains("rp-open"), close: click('[data-r="close"]') },
        { s: ".ce", open: () => H.classList.contains("ce-on"), close: click('[data-a="close"]') },
    ];
    let stack = []; // [{el, d}], oldest first
    let guard = false; // our history entry is on top
    let skipPop = 0; // pops we caused ourselves
    let leaving = 0; // the page is navigating away (time it started)
    const isGuard = () => !!(history.state && history.state.__lg);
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
        if (skipPop > 0) { skipPop--; guard = isGuard(); later(); return; }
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
    window.__layers = { top: () => (stack.length ? stack[stack.length - 1].el : null), count: () => stack.length, scan };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start, { once: true });
    if (document.prerendering) document.addEventListener("prerenderingchange", () => scan(), { once: true });
})();

/* Same-page view changes, one helper for every app view (question bank, Speaking Lab and any other hash view):
   window.__viewSwap(update, {dir, scroll}) runs update() inside a view transition where the browser has one, so the
   old view slides or fades out and the new one in while the header and the tab bar stay put. dir is "next" (deeper),
   "prev" (back) or "swap" (a crossfade between views of the same level); left out, Back and Forward pick it from the
   history (a step back is "prev"). scroll: each history entry keeps its own scroll, so Back lands where you were and
   a new view starts at the top (false leaves the scroll alone). No transition with reduced motion, while the pen
   writes, while a text field has the focus, in a hidden or prerendered page, or past 4000 nodes changing, and a new
   change skips one still running. When the focus was on something the change removed, the new view's title takes it
   (focus: false leaves it, root: the element to look in). window.__viewSwap.dir() gives the direction of the last
   history move. */
(function () {
    const H = document.documentElement;
    const ys = new Map();
    let last = { kind: "", back: false }, cur = null;
    const NAV = window.navigation && navigation.addEventListener && "currentEntry" in navigation;
    const keyNow = () => (NAV && navigation.currentEntry ? navigation.currentEntry.key : location.href);
    if (NAV) navigation.addEventListener("navigate", (e) => {
        if (!e.destination || !e.destination.sameDocument) return;
        try { ys.set(keyNow(), window.scrollY); } catch (err) { /* no entry */ }
        const from = navigation.currentEntry ? navigation.currentEntry.index : -1;
        last = { kind: e.navigationType, back: e.navigationType === "traverse" && e.destination.index > -1 && e.destination.index < from };
    });
    else window.addEventListener("hashchange", (e) => { ys.set(e.oldURL, window.scrollY); last = { kind: "", back: false }; }, true);
    const typing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(button|checkbox|radio|submit|reset|range|color|file)$/.test(a.type || ""))); };
    const calm = () => !document.startViewTransition || document.hidden || document.prerendering || prefersReducedMotion()
        || H.classList.contains("ink-on") || typing();
    const dir = () => (last.kind === "traverse" ? (last.back ? "prev" : "next") : "");
    const swap = (update, opt) => {
        opt = opt || {};
        const d = opt.dir || dir() || "swap";
        const trav = last.kind === "traverse";
        const y = opt.scroll === false ? null : (trav && ys.has(keyNow()) ? ys.get(keyNow()) : 0);
        last = { kind: "", back: false };
        // The new view can still grow after it is drawn (a list filled in, a font arriving) and Chrome may put back
        // its own idea of the scroll on Back, so for half a second the scroll is held at y, until a person scrolls
        const hold = () => {
            let n = 0, ok = 0, gone = false;
            const stop = () => { gone = true; };
            const evs = ["wheel", "touchstart", "keydown", "pointerdown"];
            evs.forEach((t) => window.addEventListener(t, stop, { once: true, passive: true, capture: true }));
            const tick = () => {
                if (gone || ++n > 30 || ok >= 3) { evs.forEach((t) => window.removeEventListener(t, stop, true)); return; }
                if (Math.abs(window.scrollY - y) <= 2) ok++;
                else { ok = 0; if (document.documentElement.scrollHeight - innerHeight >= y - 1) window.scrollTo({ top: y, left: 0, behavior: "instant" }); }
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        };
        // Where the focus goes: a tap or key that drew a new view usually leaves the focus on a button that no longer
        // exists, which drops a keyboard or screen reader user back at the top of the page with nothing said. Then the
        // new view's title takes the focus (read out by a screen reader, no ring drawn), as in app frameworks' routers.
        const refocus = () => {
            if (opt.focus === false || typing()) return;
            const a = document.activeElement;
            if (a && a !== document.body && a.isConnected) return;
            const pick = (root) => root && [...root.querySelectorAll("h1, h2")].find((x) => x.getClientRects().length && !x.closest("[hidden], dialog, .app-tabs, nav"));
            const h = pick(opt.root && opt.root.isConnected && opt.root) || pick(document.querySelector("[data-locked-content], main, article") || document.body);
            if (!h) return;
            if (!h.hasAttribute("tabindex")) { h.setAttribute("tabindex", "-1"); h.setAttribute("data-vfocus", ""); }
            try { h.focus({ preventScroll: true }); } catch (e) { /* not focusable */ }
        };
        const run = () => {
            update();
            if (y !== null) { window.scrollTo({ top: y, left: 0, behavior: "instant" }); if (y > 0) hold(); }
            refocus();
        };
        if (cur) { try { cur.skipTransition(); } catch (e) { /* finished */ } cur = null; }
        if (calm() || opt.instant || (opt.size && opt.size > 4000)) { run(); return Promise.resolve(); }
        let vt = null;
        try { vt = document.startViewTransition({ update: run, types: [d] }); }
        catch (e) {
            try { vt = document.startViewTransition(run); } catch (e2) { run(); return Promise.resolve(); } // no types yet: the plain crossfade
        }
        cur = vt;
        const done = () => { if (cur === vt) cur = null; };
        vt.finished.then(done, done);
        vt.ready.catch(() => { /* skipped by a newer move: not an error */ });
        return vt.updateCallbackDone.catch(() => { /* update threw: the view is as update left it */ });
    };
    swap.dir = dir;
    window.__viewSwap = swap;
})();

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

    // Nothing but headings (or the chapter's own bars) before it in its section of the page
    function atTop(pre) {
        const box = pre.closest("[data-locked-content], .prose, article, main");
        if (!box) return false;
        for (let el = pre; el && el !== box; el = el.parentElement) {
            for (let p = el.previousElementSibling; p; p = p.previousElementSibling) {
                if (/^(P|UL|OL|TABLE|PRE|BLOCKQUOTE|FIGURE|DL)$/.test(p.tagName) && p.textContent.trim()) return false;
            }
        }
        return true;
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
            if (pre.closest("details.mindmap-fold:not([open])")) continue; // drawn when opened
            const data = parse(code.textContent);
            if (!data) continue; // empty: leave the block as it is
            // A map above the page's first paragraph starts as one line that opens it, so the text starts near the
            // top. Opening one keeps the next ones open (localStorage mm-top-open), closing one folds them again.
            if (!pre.closest("details.mindmap-fold, .bk-map") && atTop(pre)) {
                let n = 0;
                walk(data, () => n++);
                const tmp0 = document.createElement("div");
                tmp0.innerHTML = data.content;
                const fold = document.createElement("details");
                fold.className = "mindmap-fold";
                const sum = document.createElement("summary");
                const t = document.createElement("span");
                t.className = "mindmap-fold__t";
                t.textContent = "Mind map";
                const k = document.createElement("span");
                k.className = "mindmap-fold__k";
                k.textContent = (tmp0.textContent.trim() ? tmp0.textContent.trim().slice(0, 60) + " · " : "") + (n - 1) + " topics";
                sum.append(t, k);
                pre.replaceWith(fold);
                fold.append(sum, pre);
                let keep = null;
                try { keep = localStorage.getItem("mm-top-open"); } catch (e) { /* storage blocked */ }
                fold.addEventListener("toggle", () => {
                    try { localStorage.setItem("mm-top-open", fold.open ? "1" : "0"); } catch (e) { /* storage blocked */ }
                    if (fold.open && fold.querySelector("pre > code.language-markmap")) render(fold);
                });
                if (keep !== "1") continue;
                fold.open = true; // toggle fires and draws it
                continue;
            }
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


// Display and data choices for the library (/locked/ pages, set in the Data dialog), applied as early as this
// script runs: text size, more contrast, and saving mobile data (no pages opened ahead of time). Device only.
(function () {
    if (!/^\/locked\//.test(location.pathname)) return;
    const get = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
    const set = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* storage blocked */ } };
    const root = document.documentElement;
    const saving = () => get("save-data") === "1" || !!(navigator.connection && navigator.connection.saveData);
    const apply = () => {
        const fs = get("text-size");
        if (/^(s|l|xl)$/.test(fs)) root.setAttribute("data-text", fs); else root.removeAttribute("data-text");
        if (get("contrast") === "more") root.setAttribute("data-contrast", "more"); else root.removeAttribute("data-contrast");
        // Save data: drop the speculation rules, so no page is opened ahead of time
        if (saving()) document.querySelectorAll('script[type="speculationrules"]').forEach((s) => s.remove());
    };
    apply();
    window.__display = {
        get: () => ({ text: get("text-size") || "m", contrast: get("contrast") === "more", saveData: get("save-data") === "1", saving: saving() }),
        set: (o) => { if ("text" in o) set("text-size", o.text === "m" ? "" : o.text); if ("contrast" in o) set("contrast", o.contrast ? "more" : ""); if ("saveData" in o) set("save-data", o.saveData ? "1" : ""); apply(); },
        saving,
    };
    addEventListener("storage", (e) => { if (e.key === "text-size" || e.key === "contrast" || e.key === "save-data") apply(); });
})();

// Problems log (/locked/ pages): script errors are kept on this device only (the newest 50), so a problem can be
// copied from the Data dialog and reported. Nothing is sent anywhere.
(function () {
    if (!/^\/locked\//.test(location.pathname)) return;
    const K = "problems-log";
    const read = () => { try { const l = JSON.parse(localStorage.getItem(K) || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
    const add = (kind, msg, where) => {
        try {
            const l = read(), m = String(msg || "").slice(0, 300), last = l[l.length - 1];
            if (!m || (last && last.m === m && Date.now() - last.t < 10000)) return;
            l.push({ t: Date.now(), k: kind, m, w: String(where || "").replace(location.origin, "").slice(0, 160), p: location.pathname });
            while (l.length > 50) l.shift();
            localStorage.setItem(K, JSON.stringify(l));
        } catch (e) { /* storage blocked or full */ }
    };
    addEventListener("error", (e) => { if (e && e.message) add("error", e.message, (e.filename || "") + ":" + (e.lineno || 0)); });
    addEventListener("unhandledrejection", (e) => {
        const r = e && e.reason;
        if (r && (r.name === "AbortError")) return; // a request we stopped ourselves
        add("promise", r ? r.message || r.name || String(r) : "unknown", r && r.stack ? String(r.stack).split("\n").slice(1, 2).join("").trim() : "");
    });
    window.__problems = { list: read, clear: () => { try { localStorage.removeItem(K); } catch (e) { /* blocked */ } }, add };
})();

// How pages opened on this device (/locked/ pages, kept here only, the newest 60): ahead of time (prerendered, so a tap
// shows it at once), straight back from Back or Forward (the back/forward cache), or loaded. Shown in the Data dialog,
// so it can be checked on a phone or tablet that opening ahead of time really works. Nothing is written while a page
// is still being opened ahead of time.
(function () {
    if (!/^\/locked\//.test(location.pathname)) return;
    const K = "nav-stats";
    const read = () => { try { const l = JSON.parse(localStorage.getItem(K) || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
    const note = (kind) => {
        try { const l = read(); l.push([Date.now(), kind]); while (l.length > 60) l.shift(); localStorage.setItem(K, JSON.stringify(l)); } catch (e) { /* storage blocked or full */ }
    };
    const first = () => {
        const n = (performance.getEntriesByType && performance.getEntriesByType("navigation")[0]) || {};
        note(n.activationStart > 0 ? "pre" : n.type === "back_forward" ? "bfload" : n.type === "reload" ? "reload" : "load");
    };
    if (document.prerendering) document.addEventListener("prerenderingchange", first, { once: true }); else first();
    addEventListener("pageshow", (e) => { if (e.persisted) note("bf"); });
    window.__navStats = {
        list: read,
        sum: () => { const o = { all: 0, pre: 0, bf: 0, bfload: 0 }; read().forEach((x) => { o.all++; if (x[1] in o) o[x[1]]++; }); return o; },
    };
})();
