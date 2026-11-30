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

module.exports = { text, links, escape };
