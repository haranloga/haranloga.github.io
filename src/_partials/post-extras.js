// Helpers for the post header and footer partials (TL;DR, ATT&CK, References).
//
//   text(s)       escapes a meta.json string for HTML and turns `code` into
//                 <code>, so a TL;DR step can say `<?php` or "a & b" safely.
//                 (blargh's <%= %> doesn't escape.)
//   links(md)     every outside link in a post's Markdown, in order of first
//                 use: [text](url "title"), reference-style [text][id],
//                 <https://autolinks>, and raw <a href> in HTML. Code blocks
//                 and inline code are skipped.
//
// Links are found with the same marked instance blargh uses, taken from the
// module cache (like hljs-terminal.js), so every Markdown link form parses
// exactly the way it renders.

const escape = (s) => String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function text(s) {
    return String(s ?? "").split(/(`[^`]+`)/).map((part) =>
        /^`[^`]+`$/.test(part) ? "<code>" + escape(part.slice(1, -1)) + "</code>" : escape(part)
    ).join("");
}

const loaded = Object.keys(require.cache).find((k) => /[\\/]marked[\\/]lib[\\/]marked\.(esm|umd|cjs)\.js$/.test(k));
const marked = loaded ? require(loaded) : null;

// Lab and local addresses aren't references
const SKIP_HOST = /^(\d{1,3}(\.\d{1,3}){3}|localhost|.*\.htb|.*\.local|haranloga\.github\.io)$/i;

function plain(tokens) {
    return (tokens || []).map((t) => (t.tokens ? plain(t.tokens) : t.text || t.raw || "")).join("");
}

function links(md) {
    // EJS blocks are template code, not prose
    const src = String(md).replace(/<%[\s\S]*?%>/g, "");
    const found = [];
    const add = (href, label) => {
        if (!/^https?:\/\//i.test(href || "")) return;
        found.push({ href, label: String(label || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() });
    };
    const fromHtml = (html) => {
        for (const m of html.matchAll(/<a\s[^>]*href\s*=\s*(["'])(https?:\/\/[^"']+)\1[^>]*>([\s\S]*?)<\/a>/gi)) add(m[2], m[3]);
    };

    if (marked) {
        const tokens = marked.lexer(src);
        // Inline HTML arrives as separate tokens: <a href>, its text, </a>
        let open = null;
        const OPEN = /^<a\s[^>]*href\s*=\s*(["'])(https?:\/\/[^"']+)\1[^>]*>$/i;
        marked.walkTokens(tokens, (t) => {
            if (t.type === "link") add(t.href, plain(t.tokens) || t.text);
            else if (t.type === "html") {
                const raw = (t.raw || t.text || "").trim();
                const m = raw.match(OPEN);
                if (m) open = { href: m[2], label: "" };
                else if (/^<\/a>$/i.test(raw) && open) { add(open.href, open.label); open = null; }
                else fromHtml(raw);
            } else if (open && (t.type === "text" || t.type === "codespan")) open.label += t.text || "";
        });
        if (open) add(open.href, open.label);
    } else {
        // Fallback if blargh ever stops loading marked: inline links and <a> only
        const stripped = src.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, "").replace(/`[^`\n]*`/g, "");
        for (const m of stripped.matchAll(/\[([^\]]+)\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^"]*")?\)/g)) add(m[2], m[1]);
        fromHtml(stripped);
    }

    const seen = new Set();
    const out = [];
    for (const l of found) {
        let url;
        try { url = new URL(l.href); } catch (e) { continue; }
        if (SKIP_HOST.test(url.hostname)) continue;
        const key = url.href.split("#")[0].replace(/\/$/, "");
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ href: url.href, text: l.label || url.hostname, host: url.hostname.replace(/^www\./, "") });
    }
    return out;
}

// A weekly TL;DR's topics and items: every "## Topic" heading, and every
// "### [Title](url)" heading under it. Parsed with marked, so a "## " line
// inside a code block isn't a topic, and links with parentheses, titles or
// <angle brackets> work. An item heading without a link keeps an empty href.
function weekTopics(md) {
    const src = String(md).replace(/<%[\s\S]*?%>/g, "");
    const out = [];
    let cur = null;
    const topic = (name) => { cur = { name, items: [] }; out.push(cur); };
    const headings = marked
        ? marked.lexer(src).filter((t) => t.type === "heading")
        : [...src.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, "").matchAll(/^(#{2,3})\s+(.+?)\s*#*\s*$/gm)]
            .map((m) => ({ depth: m[1].length, text: m[2], tokens: null }));
    for (const h of headings) {
        if (h.depth === 2) topic(plain(h.tokens) || h.text);
        else if (h.depth === 3) {
            let link = null;
            if (h.tokens) link = h.tokens.find((t) => t.type === "link");
            else {
                const m = h.text.match(/^\[([^\]]+)\]\((\S+?)\)$/);
                if (m) link = { href: m[2], tokens: null, text: m[1] };
            }
            if (!cur) topic("");
            const href = link ? String(link.href || "").trim().replace(/ /g, "%20") : "";
            let host = "";
            if (/^https?:\/\//i.test(href)) { try { host = new URL(href).hostname.replace(/^www\./, ""); } catch (e) { host = ""; } }
            const title = (link ? (plain(link.tokens) || link.text) : (plain(h.tokens) || h.text)).replace(/\s+/g, " ").trim();
            cur.items.push({ title, href, host });
        }
    }
    return out.map((t) => ({ name: String(t.name).replace(/\s+/g, " ").trim(), items: t.items })).filter((t) => t.items.length);
}

// "Cite this post": a plain citation and a BibTeX entry, from meta.json
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function citation({ title, date, url, slug, author = "Loganayagam, Araharan" }) {
    const [y, m] = String(date || "").split("-");
    const mon = MONTHS[+m - 1] || "";
    const t = String(title || "").replace(/\s+/g, " ").trim();
    const words = String(slug || "").replace(/^\d{4}-\d{2}-\d{2}-/, "").split("-").filter(Boolean).slice(0, 3).join("");
    const key = ("loganayagam" + (y || "") + words).toLowerCase().replace(/[^a-z0-9]/g, "");
    const bib = (s) => String(s).replace(/([&%$#_{}])/g, "\\$1");
    return {
        text: `${author}. (${mon ? mon + " " : ""}${y || ""}). ${t}. haranloga.github.io. ${url}`,
        bibtex: [
            `@article{${key},`,
            `  title   = {${bib(t)}},`,
            `  author  = {${author}},`,
            `  journal = {haranloga.github.io},`,
            `  year    = {${y || ""}},`,
            mon ? `  month   = {${mon}},` : null,
            `  url     = {${url}}`,
            `}`,
        ].filter((l) => l !== null).join("\n"),
    };
}

// A TL;DR week folder is its Monday's date (YYYY-MM-DD)
function isWeek(dir) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dir))) return false;
    const d = new Date(dir + "T00:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === dir && d.getUTCDay() === 1;
}

// "Nov 30 – Dec 6, 2026" for the week starting on that Monday
function weekRange(dir) {
    const a = new Date(dir + "T00:00:00Z"), b = new Date(a.getTime() + 6 * 864e5);
    const md = (d) => MONTHS[d.getUTCMonth()] + " " + d.getUTCDate();
    if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${md(a)}, ${a.getUTCFullYear()} – ${md(b)}, ${b.getUTCFullYear()}`;
    if (a.getUTCMonth() === b.getUTCMonth()) return `${md(a)} – ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
    return `${md(a)} – ${md(b)}, ${b.getUTCFullYear()}`;
}

// Only web links and site-relative links are rendered as links
const safeHref = (href) => /^(https?:\/\/|\/(?!\/))/i.test(String(href || "")) ? String(href) : "";

module.exports = { text, links, escape, weekTopics, citation, isWeek, weekRange, safeHref };
