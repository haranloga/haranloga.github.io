// Architecture diagrams for the question bank's answers (QUESTION-BANK.md, "Writing an answer").
// An answer's ```diagram block is a small text description; this turns it into an inline SVG
// that takes its colours from the page's CSS (src/_css/qbank.css, .qd-*), so it follows the
// light and dark themes, stays sharp at any zoom and needs no image file.
//
//   style   icons                                    (optional: big illustrated icons with the label under them,
//                                                     from scripts/qb-icons.cjs; without it, boxes with a small icon)
//   title   Fraud scoring: the online path          (shown under the diagram)
//   grid    210 130                                  (cell width and height in px, optional)
//   node    gw 1,1 "API gateway" sub="auth, limits" icon=gateway color=blue [w=190]
//   node    bus 2,1 "Event bus" logo=kafka           (style icons only: a product logo, scripts/qb-logos.json)
//   group   blue "Online scoring" gw score features  (a dashed box around those nodes; label=right or label=bottom moves its name)
//   edge    users -> gw "card payment"               (-> one way, <-> both ways, ~> async (dashed), <~> both, dashed)
//   edge    score -> kafka "decision event" via=v bend=40 ao=-10 bo=10 color=orange
//   note    3,2.6 "p99 under 100 ms"                  (free text)
//
// Positions are grid cells (fractions allowed: 1.5 sits between two cells). via=h draws the edge
// across first then up or down, via=v down or up first; without it the edge leaves from the side
// that faces the other node and bends once in the middle (bend moves that middle by N px).
// ao and bo slide the start and end along the side, so two edges between one pair don't overlap.
"use strict";

const ILL = require("./qb-icons.cjs");
let LOGOS = {};
try { LOGOS = require("./qb-logos.json").logos || {}; } catch (e) { LOGOS = {}; }
const COLORS = new Set(["blue", "green", "orange", "purple", "red", "teal", "gray", "pink", "amber", "indigo"]);
const ICONS = {
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 13.6c2.7.3 4.5 2.2 4.5 5"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c0-3.9 3.1-6.5 7-6.5s7 2.6 7 6.5"/>',
    attacker: '<circle cx="11" cy="8" r="3.6"/><path d="M4 20c0-3.9 3.1-6.5 7-6.5 1.6 0 3 .4 4.2 1.2"/><path d="M17 15l4 4M21 15l-4 4"/>',
    analyst: '<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20c0-3.7 2.9-6.3 6.5-6.3 1.5 0 2.8.4 3.9 1.2"/><circle cx="17" cy="15.5" r="3"/><path d="M19.2 17.7L21.5 20"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.7 3.8 5.7 3.8 9s-1.2 6.3-3.8 9c-2.6-2.7-3.8-5.7-3.8-9S9.4 5.7 12 3z"/>',
    dns: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.7 3.8 5.7 3.8 9s-1.2 6.3-3.8 9c-2.6-2.7-3.8-5.7-3.8-9S9.4 5.7 12 3z"/>',
    lb: '<rect x="9" y="2.5" width="6" height="4.5" rx="1"/><path d="M12 7v4M5 11h14M5 11v3M12 11v3M19 11v3"/><rect x="2.5" y="14" width="5" height="5" rx="1"/><rect x="9.5" y="14" width="5" height="5" rx="1"/><rect x="16.5" y="14" width="5" height="5" rx="1"/>',
    server: '<rect x="4" y="3.5" width="16" height="7" rx="1.6"/><rect x="4" y="13.5" width="16" height="7" rx="1.6"/><path d="M8 7h.01M8 17h.01M12 7h4M12 17h4"/>',
    app: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M9.5 12.5l-2.5 2.5 2.5 2.5M14.5 12.5l2.5 2.5-2.5 2.5"/>',
    api: '<path d="M8 4c-2 0-3 1-3 3v2c0 1.5-.7 2.5-2 3 1.3.5 2 1.5 2 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1.5.7 2.5 2 3-1.3.5-2 1.5-2 3v2c0 2-1 3-3 3"/>',
    gateway: '<path d="M4 21V9l8-5.5L20 9v12"/><path d="M9 21v-6.5h6V21"/><path d="M4 21h16"/>',
    db: '<ellipse cx="12" cy="6" rx="7" ry="2.8"/><path d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6"/><path d="M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/>',
    cache: '<path d="M13 2.5L5 13.5h6.2L10.5 21.5l8-11h-6.2z"/>',
    queue: '<rect x="2.5" y="7.5" width="5" height="9" rx="1.2"/><rect x="9.5" y="7.5" width="5" height="9" rx="1.2"/><rect x="16.5" y="7.5" width="5" height="9" rx="1.2"/>',
    stream: '<path d="M3 7c3 0 3-2.5 6-2.5S12 7 15 7s3-2.5 6-2.5"/><path d="M3 13c3 0 3-2.5 6-2.5s3 2.5 6 2.5 3-2.5 6-2.5"/><path d="M3 19c3 0 3-2.5 6-2.5s3 2.5 6 2.5 3-2.5 6-2.5"/>',
    worker: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    storage: '<ellipse cx="12" cy="6" rx="8" ry="2.4"/><path d="M4 6l1.6 13a2 2 0 0 0 2 1.7h8.8a2 2 0 0 0 2-1.7L20 6"/>',
    cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.6 1 4 4 0 0 1-.5 8z"/>',
    cdn: '<path d="M7 16.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.6 1 4 4 0 0 1-.5 8z"/><path d="M9 20.5h6M12 16.5v4"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    shield: '<path d="M12 3l8 3v5c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V6z"/><path d="M9 12l2 2 4-4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l2.5 2.5M14.5 8.5L17 11"/>',
    chart: '<path d="M4 20V4M4 20h16"/><path d="M7.5 16l4-5 3 3 5-7"/>',
    alert: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    model: '<circle cx="5" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="12" cy="12" r="2.5"/><circle cx="19" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M6.6 7.3l3.4 3.2M6.6 16.7l3.4-3.2M17.4 7.3L14 10.5M17.4 16.7L14 13.5"/>',
    graph: '<circle cx="6" cy="6" r="2.4"/><circle cx="18" cy="9" r="2.4"/><circle cx="9" cy="18" r="2.4"/><circle cx="19" cy="19" r="1.8"/><path d="M8.3 6.7l7.4 1.7M7 8.2l1.4 7.4M16.4 10.8l-5.7 5.4M11.4 18.2l5.8.6"/>',
    vector: '<path d="M4 20L18 6"/><path d="M12 6h6v6"/><circle cx="6" cy="7" r="1.2"/><circle cx="17" cy="17" r="1.2"/><circle cx="9" cy="12" r="1.2"/>',
    function: '<path d="M9.5 20c2 0 2.5-2 3-5l1.5-7c.5-3 1-4 3-4"/><path d="M8.5 11h8"/>',
    container: '<path d="M12 2.5l8.5 4.9v9.2L12 21.5l-8.5-4.9V7.4z"/><path d="M12 12v9.5M12 12l8.5-4.6M12 12L3.5 7.4"/>',
    doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h7"/>',
    log: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 11h2M9 14.5h7M9 18h5"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
    card: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 14.5h3"/>',
    rules: '<path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17"/><path d="M11 6h9M11 12h9M11 18h9"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7.5l9 6 9-6"/>',
    firewall: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 9.7h18M3 14.3h18M9 5v4.7M15 9.7v4.6M9 14.3V19"/>',
    dashboard: '<rect x="3" y="3" width="8" height="9" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="14" width="8" height="7" rx="1.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
    layers: '<path d="M12 3l9 4.5-9 4.5-9-4.5z"/><path d="M3 12l9 4.5 9-4.5"/><path d="M3 16.5l9 4.5 9-4.5"/>',
    bank: '<path d="M3 9l9-5 9 5"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18"/>',
    lab: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
    code: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9.5l3 2.5-3 2.5M12 15h5"/>',
    network: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>',
    bug: '<rect x="7" y="8" width="10" height="12" rx="5"/><path d="M9 8a3 3 0 0 1 6 0M3 13h4M17 13h4M4 8l3 2M20 8l-3 2M4 19l3-2M20 19l-3-2"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    agent: '<rect x="5" y="7" width="14" height="12" rx="3"/><path d="M12 7V4M9.5 12h.01M14.5 12h.01M9.5 15.5h5"/><circle cx="12" cy="3.5" r="1"/>',
    tool: '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3z"/><path d="M14.5 6.5a4 4 0 0 1 5-3.5l-2.5 2.5.5 2 2 .5 2.5-2.5a4 4 0 0 1-3.5 5"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    x: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/%/g, "&#37;");
// Rough text widths (Inter): enough to size boxes and label backgrounds
const textW = (s, px) => [...String(s)].reduce((a, c) => a + (/[il.,:;'|!]/.test(c) ? 0.3 : /[mwMW@]/.test(c) ? 0.88 : /[A-Z0-9]/.test(c) ? 0.68 : c === " " ? 0.3 : 0.58), 0) * px;

function tokens(line) {
    const out = [];
    const re = /\s*(?:"((?:[^"\\]|\\.)*)"|(\S+="(?:[^"\\]|\\.)*")|(\S+))/g;
    let m;
    while ((m = re.exec(line))) {
        if (m[1] !== undefined) out.push({ q: m[1].replace(/\\(.)/g, "$1") });
        else if (m[2] !== undefined) { const i = m[2].indexOf("="); out.push({ k: m[2].slice(0, i), v: m[2].slice(i + 2, -1).replace(/\\(.)/g, "$1") }); }
        else if (m[3] !== undefined) { const i = m[3].indexOf("="); if (i > 0) out.push({ k: m[3].slice(0, i), v: m[3].slice(i + 1) }); else out.push({ w: m[3] }); }
        if (!m[0]) break;
    }
    return out;
}
// Wrap a label into lines of about max characters (or at most px wide at a font size), keeping explicit \n breaks
function wrap(s, max, px, fontPx) {
    const lines = [];
    const tooLong = (t) => (px ? textW(t, fontPx) > px : t.length > max);
    String(s).split(/\\n|\n/).forEach((part) => {
        let cur = "";
        part.split(/\s+/).filter(Boolean).forEach((w) => {
            if (cur && tooLong(cur + " " + w)) { lines.push(cur); cur = w; } else cur = cur ? cur + " " + w : w;
        });
        lines.push(cur);
    });
    return lines;
}

function render(src, where, opt) {
    const tall = !!(opt && opt.tall); // the same diagram laid out top to bottom, for narrow screens (figure() offers it)
    const fail = (n, msg) => { throw new Error(`${where || "diagram"}, line ${n}: ${msg}`); };
    let cw = 210, ch = 130, title = "", icons = false;
    const nodes = new Map(), groups = [], edges = [], notes = [];
    String(src).split(/\r?\n/).forEach((raw, i) => {
        const line = raw.trim(), n = i + 1;
        if (!line || line.startsWith("#")) return;
        const t = tokens(line);
        const kw = t[0] && t[0].w;
        const opts = {};
        t.forEach((x) => { if (x.k) opts[x.k] = x.v; });
        if (kw === "title") { title = line.slice(5).trim(); return; }
        if (kw === "style") { const v = t[1] && t[1].w; if (v !== "icons" && v !== "boxes") fail(n, "style is icons or boxes"); icons = v === "icons"; return; }
        if (kw === "grid") { cw = +t[1].w || cw; ch = +(t[2] && t[2].w) || ch; return; }
        if (kw === "node") {
            const id = t[1] && t[1].w, pos = t[2] && t[2].w, label = t.find((x) => x.q !== undefined);
            if (!id || !pos || !/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(pos)) fail(n, 'node needs: node <id> <x>,<y> "Label"');
            if (nodes.has(id)) fail(n, "node " + id + " is defined twice");
            if (opts.icon && !ICONS[opts.icon] && !ILL.ICONS[opts.icon]) fail(n, "unknown icon " + opts.icon + " (known: " + [...new Set([...Object.keys(ILL.ICONS), ...Object.keys(ICONS)])].sort().join(", ") + ")");
            if (opts.logo && !LOGOS[opts.logo]) fail(n, "unknown logo " + opts.logo + " (known: " + Object.keys(LOGOS).join(", ") + "; add one with scripts/qb-logos.cjs)");
            if (opts.color && !COLORS.has(opts.color)) fail(n, "unknown color " + opts.color);
            const [x, y] = pos.split(",").map(Number);
            nodes.set(id, { id, x, y, label: label ? label.q : id, sub: opts.sub || "", icon: opts.icon || "", logo: opts.logo || "", color: opts.color || "", w: +opts.w || 0, n });
            return;
        }
        if (kw === "group") {
            const color = t[1] && t[1].w, label = t.find((x) => x.q !== undefined);
            if (!COLORS.has(color)) fail(n, 'group needs: group <color> "Label" <node> <node> ...');
            const ids = t.slice(2).filter((x) => x.w).map((x) => x.w);
            if (!ids.length) fail(n, "group has no nodes");
            groups.push({ color, label: label ? label.q : "", ids, pad: +opts.pad || 16, right: opts.label === "right", bottom: opts.label === "bottom", n });
            return;
        }
        if (kw === "edge") {
            const a = t[1] && t[1].w, op = t[2] && t[2].w, b = t[3] && t[3].w;
            if (!a || !b || !/^(<?->|<?~>)$/.test(op || "")) fail(n, 'edge needs: edge <a> -> <b> ["label"]  (or <->, ~>, <~>)');
            const label = t.find((x) => x.q !== undefined);
            if (opts.color && !COLORS.has(opts.color)) fail(n, "unknown color " + opts.color);
            edges.push({ a, b, both: op[0] === "<", dash: op.includes("~"), label: label ? label.q : "", via: opts.via || "", bend: +opts.bend || 0, ao: +opts.ao || 0, bo: +opts.bo || 0, color: opts.color || "", n });
            return;
        }
        if (kw === "note") {
            const pos = t[1] && t[1].w, label = t.find((x) => x.q !== undefined);
            if (!pos || !/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(pos) || !label) fail(n, 'note needs: note <x>,<y> "text"');
            const [x, y] = pos.split(",").map(Number);
            notes.push({ x, y, text: label.q, n });
            return;
        }
        fail(n, "unknown line: " + line);
    });
    if (!nodes.size) fail(0, "no nodes");
    for (const nd of nodes.values()) {
        if (nd.logo && !icons) fail(nd.n, "logo= needs style icons");
        if (!icons && nd.icon && !ICONS[nd.icon]) fail(nd.n, "icon " + nd.icon + " is drawn only with style icons");
        if (icons && !nd.icon && !nd.logo) fail(nd.n, "with style icons every node needs icon= or logo=");
        if (!nd.color) nd.color = icons && ILL.ICONS[nd.icon] ? ILL.ICONS[nd.icon][0] : "gray";
    }
    // Top to bottom: columns become rows and rows become columns. An edge drawn across then down is drawn down then
    // across, and a group's name on its right goes to its bottom (and the other way round). The rows are spaced by
    // the tallest box (set once the boxes are measured, below)
    if (tall) {
        for (const nd of nodes.values()) { const x = nd.x; nd.x = nd.y; nd.y = x; }
        notes.forEach((nt) => { const x = nt.x; nt.x = nt.y; nt.y = x; });
        edges.forEach((e) => { if (e.via === "h") e.via = "v"; else if (e.via === "v") e.via = "h"; });
        groups.forEach((g) => { const r = g.right; g.right = g.bottom; g.bottom = r; });
    }

    // Node boxes
    // Text sizes: big enough to read on a phone without zooming (label, sub line, edge label, group label)
    const PAD = 20, BOX_H = 54, LINE = 18, IC = 56, FL = 15, FS = 12.5, FE = 12.5, FG = 12;
    for (const nd of icons ? nodes.values() : []) {
        // Style icons: the icon on top, its label and sub under it, all centred in the cell
        const max = nd.w || Math.min(cw - 34, 176);
        nd.lines = wrap(nd.label, 0, max, FL);
        nd.subLines = nd.sub ? wrap(nd.sub, 0, max, FS) : [];
        const tw = Math.max(...nd.lines.map((l) => textW(l, FL)), ...nd.subLines.map((l) => textW(l, FS)));
        nd.bw = Math.max(IC + 8, Math.ceil(tw * 1.08 + 10));
        nd.bh = IC + 10 + nd.lines.length * 17 + nd.subLines.length * 15;
    }
    for (const nd of icons ? [] : nodes.values()) {
        const inner = (nd.w || cw - 56) - (nd.icon ? 64 : 30); // room for text inside the widest box this cell allows
        nd.lines = wrap(nd.label, 0, inner, FL);
        nd.subLines = nd.sub ? wrap(nd.sub, 0, inner, FS) : [];
        const tw = Math.max(...nd.lines.map((l) => textW(l, FL)), ...nd.subLines.map((l) => textW(l, FS)));
        nd.bw = nd.w || Math.max(140, Math.min(cw - 56, Math.ceil(tw + (nd.icon ? 64 : 30)))); // at least 56 px between boxes, for edges and their labels
        nd.bh = Math.max(BOX_H, 22 + nd.lines.length * LINE + nd.subLines.length * 15.5);
    }
    // Top to bottom: each row is as tall as the tallest box plus room for an arrow and its label
    const cw0 = cw, ch0 = ch; // the wide layout's cells, so an edge takes the same turn in both layouts
    if (tall) ch = Math.max(...[...nodes.values()].map((nd) => nd.bh)) + 64;
    for (const nd of icons ? nodes.values() : []) {
        nd.cx = PAD + nd.x * cw + cw / 2;
        nd.cy = PAD + nd.y * ch + ch / 2;
        // The icon's middle sits a fixed 14 px above the cell's middle, so icons in one row line up
        // whatever the length of their labels; the text hangs under it
        nd.t = nd.cy - 14 - IC / 2; nd.b = nd.t + nd.bh; nd.l = nd.cx - nd.bw / 2; nd.r = nd.cx + nd.bw / 2;
        nd.iy = nd.t + IC / 2; // the icon's middle: side edges meet it there
        nd.al = nd.cx - IC / 2 - 5; nd.ar = nd.cx + IC / 2 + 5; nd.ay = nd.iy; nd.at = nd.t - 4; nd.ab = nd.b + 4;
    }
    for (const nd of icons ? [] : nodes.values()) {
        nd.cx = PAD + nd.x * cw + cw / 2;
        nd.cy = PAD + nd.y * ch + ch / 2;
        nd.l = nd.cx - nd.bw / 2; nd.r = nd.cx + nd.bw / 2; nd.t = nd.cy - nd.bh / 2; nd.b = nd.cy + nd.bh / 2;
        nd.al = nd.l; nd.ar = nd.r; nd.ay = nd.cy; nd.at = nd.t; nd.ab = nd.b;
    }
    const get = (id, n) => nodes.get(id) || fail(n, "no node called " + id);

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const grow = (x1, y1, x2, y2) => { minX = Math.min(minX, x1); minY = Math.min(minY, y1); maxX = Math.max(maxX, x2); maxY = Math.max(maxY, y2); };
    for (const nd of nodes.values()) grow(nd.l, nd.t, nd.r, nd.b);

    const out = [], glabels = [], rects = []; // rects: words on the diagram (edge labels, notes, group names), for overlaps()
    // Each part says what it is (data-qp), so Ask AI can be asked about one box, arrow, group or note by tapping it
    const pName = (id) => (nodes.get(id) ? nodes.get(id).label.replace(/\\n/g, " ") : id);
    const pGroups = (id) => groups.filter((g) => g.label && g.ids.includes(id)).map((g) => g.label);
    const qpNode = (nd) => "Box: " + pName(nd.id) + (nd.sub ? " (" + nd.sub + ")" : "") + (pGroups(nd.id).length ? " [in " + pGroups(nd.id).join(", ") + "]" : "");
    const qpEdge = (e) => "Arrow: " + pName(e.a) + (e.both ? " <-> " : " -> ") + pName(e.b) + (e.label ? ": " + e.label : "") + (e.dash ? " (dashed)" : "");
    const qpGroup = (g) => "Group: " + g.label + " (holds " + g.ids.map(pName).join(", ") + ")";
    const qp = (t) => ` data-qp="${esc(String(t).slice(0, 300))}"`;
    // Groups first, so they sit behind
    groups.forEach((g) => {
        const ns = g.ids.map((id) => get(id, g.n));
        const l = Math.min(...ns.map((x) => x.l)) - g.pad, r = Math.max(...ns.map((x) => x.r)) + g.pad;
        const tp = Math.min(...ns.map((x) => x.t)) - g.pad - (g.label && !g.bottom ? 18 : 0), b = Math.max(...ns.map((x) => x.b)) + g.pad + (g.label && g.bottom ? 18 : 0);
        grow(l, tp, r, b);
        out.push(`<g class="qd-grp qd-c-${g.color}"${g.label ? qp(qpGroup(g)) : ""}><rect x="${l}" y="${tp}" width="${r - l}" height="${b - tp}" rx="14"/></g>`);
        // Its name goes on top of any edge that crosses it, on a patch of page colour
        if (g.label) { const gl = g.label.toUpperCase(), gw = textW(gl, FG) * 1.12 + 10; const gx = g.right ? r - 9 - Math.round(gw) : l + 9, gy = g.bottom ? b - 24 : tp + 6; rects.push([gx, gy, gx + Math.round(gw), gy + 20]); glabels.push(`<g class="qd-grp qd-c-${g.color}"${qp(qpGroup(g))}><rect class="qd-glb" x="${gx}" y="${gy}" width="${Math.round(gw)}" height="20" rx="4"/><text class="qd-gl" x="${gx + 5}" y="${gy + 14.5}">${esc(gl)}</text></g>`); }
    });

    // Edges (their labels are drawn last, over everything)
    const labels = [];
    const fmt = (v) => Math.round(v * 10) / 10;
    edges.forEach((e) => {
        const A = get(e.a, e.n), B = get(e.b, e.n);
        const dx = B.cx - A.cx, dy = B.ay - A.ay;
        let pts;
        // An edge leaves from the side that faces the other node. Top to bottom, it takes the turn it took in the wide
        // layout, turned a quarter (rows are spaced differently there, so the pixels alone could choose otherwise)
        const horiz = tall ? !(Math.abs(B.y - A.y) * cw0 >= Math.abs(B.x - A.x) * ch0 * 1.1) : Math.abs(dx) >= Math.abs(dy) * 1.1;
        if (e.via === "h") {
            const sx = dx >= 0 ? A.ar : A.al, sy = A.ay + e.ao, ex = B.cx + e.bo, ey = dy >= 0 ? B.at : B.ab;
            pts = [[sx, sy], [ex, sy], [ex, ey]];
        } else if (e.via === "v") {
            const sx = A.cx + e.ao, sy = dy >= 0 ? A.ab : A.at, ex = dx >= 0 ? B.al : B.ar, ey = B.ay + e.bo;
            pts = [[sx, sy], [sx, ey], [ex, ey]];
        } else if (horiz) {
            const sx = dx >= 0 ? A.ar : A.al, ex = dx >= 0 ? B.al : B.ar, sy = A.ay + e.ao, ey = B.ay + e.bo;
            const mx = (sx + ex) / 2 + e.bend;
            pts = Math.abs(sy - ey) < 1 ? [[sx, sy], [ex, ey]] : [[sx, sy], [mx, sy], [mx, ey], [ex, ey]];
        } else {
            const sy = dy >= 0 ? A.ab : A.at, ey = dy >= 0 ? B.at : B.ab, sx = A.cx + e.ao, ex = B.cx + e.bo;
            const my = (sy + ey) / 2 + e.bend;
            pts = Math.abs(sx - ex) < 1 ? [[sx, sy], [ex, ey]] : [[sx, sy], [sx, my], [ex, my], [ex, ey]];
        }
        // Rounded corners at each bend
        let d = `M${fmt(pts[0][0])} ${fmt(pts[0][1])}`;
        for (let i = 1; i < pts.length; i++) {
            const [x, y] = pts[i];
            if (i < pts.length - 1) {
                const [px, py] = pts[i - 1], [nx, ny] = pts[i + 1];
                const r = Math.min(10, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2);
                const ux = Math.sign(x - px), uy = Math.sign(y - py), vx = Math.sign(nx - x), vy = Math.sign(ny - y);
                d += ` L${fmt(x - ux * r)} ${fmt(y - uy * r)} Q${fmt(x)} ${fmt(y)} ${fmt(x + vx * r)} ${fmt(y + vy * r)}`;
            } else d += ` L${fmt(x)} ${fmt(y)}`;
        }
        const head = (p, q) => { // an arrowhead at p, pointing away from q
            const ang = Math.atan2(p[1] - q[1], p[0] - q[0]), s = 8.5, w = 4.6;
            const bx = p[0] - Math.cos(ang) * s, by = p[1] - Math.sin(ang) * s;
            return `<path class="qd-ah" d="M${fmt(p[0])} ${fmt(p[1])} L${fmt(bx - Math.sin(ang) * w)} ${fmt(by + Math.cos(ang) * w)} L${fmt(bx + Math.sin(ang) * w)} ${fmt(by - Math.cos(ang) * w)}z"/>`;
        };
        let lab = "";
        if (e.label) {
            // On the longest straight piece, in its middle
            let best = 0, bi = 1;
            for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (L > best) { best = L; bi = i; } }
            let lx = (pts[bi][0] + pts[bi - 1][0]) / 2, ly = (pts[bi][1] + pts[bi - 1][1]) / 2;
            const flat = Math.abs(pts[bi][1] - pts[bi - 1][1]) < 1;
            let lines = wrap(e.label, 22), w = Math.max(...lines.map((l) => textW(l, FE))) + 12;
            // Too short a piece to hold the label: narrower lines, above the line, so it stays off the boxes
            if (flat && best < w + 14) { lines = wrap(e.label, 0, Math.max(44, best - 22), FE); w = Math.max(...lines.map((l) => textW(l, FE))) + 12; }
            const hh = lines.length * 15.5 + 6;
            if (flat && best < w + 14) ly -= hh / 2 + 5;
            else if (flat && best < w + 30) ly -= hh / 2 + 5;
            else if (!flat && best < hh + 14) lx += w / 2 + 6;
            grow(lx - w / 2, ly - hh / 2, lx + w / 2, ly + hh / 2);
            rects.push([lx - w / 2, ly - hh / 2, lx + w / 2, ly + hh / 2]);
            lab = `<rect class="qd-elb" x="${fmt(lx - w / 2)}" y="${fmt(ly - hh / 2)}" width="${fmt(w)}" height="${hh}" rx="5"/>` +
                lines.map((l, i) => `<text class="qd-et" x="${fmt(lx)}" y="${fmt(ly - hh / 2 + 15 + i * 15.5)}" text-anchor="middle">${esc(l)}</text>`).join("");
        }
        e.pts = pts;
        const n = pts.length;
        out.push(`<g class="qd-e${e.dash ? " qd-e--dash" : ""}${e.color ? " qd-c-" + e.color : ""}"${qp(qpEdge(e))}><path class="qd-ep" d="${d}"/>${head(pts[n - 1], pts[n - 2])}${e.both ? head(pts[0], pts[1]) : ""}</g>`);
        if (lab) labels.push(`<g class="qd-lab"${qp(qpEdge(e))}>${lab}</g>`);
    });

    // Nodes on top
    for (const nd of icons ? nodes.values() : []) {
        const ix = nd.cx - IC / 2;
        let art;
        if (nd.logo) {
            const lg = LOGOS[nd.logo], s = 34 / 24;
            art = `<rect class="qd-lt" x="${fmt(ix)}" y="${fmt(nd.t)}" width="${IC}" height="${IC}" rx="14"/><path d="${lg.path}" fill="${esc(lg.hex)}" transform="translate(${fmt(ix + (IC - 34) / 2)} ${fmt(nd.t + (IC - 34) / 2)}) scale(${fmt(s * 100) / 100})"/>`;
        } else {
            const body = ILL.ICONS[nd.icon] ? ILL.ICONS[nd.icon][1] : ILL.tile(ICONS[nd.icon]);
            art = `<g class="qd-ia" transform="translate(${fmt(ix)} ${fmt(nd.t)}) scale(${IC / 64})">${body}</g>`;
        }
        let y = nd.t + IC + 20, txt = "";
        nd.lines.forEach((l) => { txt += `<text class="qd-l" x="${fmt(nd.cx)}" y="${fmt(y)}" text-anchor="middle">${esc(l)}</text>`; y += 17; });
        y -= 1.5;
        nd.subLines.forEach((l) => { txt += `<text class="qd-s" x="${fmt(nd.cx)}" y="${fmt(y)}" text-anchor="middle">${esc(l)}</text>`; y += 15; });
        out.push(`<g class="qd-n qd-ni qd-c-${nd.color}"${qp(qpNode(nd))}>${art}${txt}</g>`);
    }
    for (const nd of icons ? [] : nodes.values()) {
        const tx = nd.icon ? nd.l + 50 : nd.cx, anchor = nd.icon ? "start" : "middle";
        const total = nd.lines.length * LINE + nd.subLines.length * 15.5;
        let y = nd.cy - total / 2 + 13;
        let txt = "";
        nd.lines.forEach((l) => { txt += `<text class="qd-l" x="${fmt(tx)}" y="${fmt(y)}" text-anchor="${anchor}">${esc(l)}</text>`; y += LINE; });
        y -= 1;
        nd.subLines.forEach((l) => { txt += `<text class="qd-s" x="${fmt(tx)}" y="${fmt(y)}" text-anchor="${anchor}">${esc(l)}</text>`; y += 15.5; });
        const icon = nd.icon ? `<circle class="qd-ic" cx="${fmt(nd.l + 25)}" cy="${fmt(nd.cy)}" r="16"/><g class="qd-ig" transform="translate(${fmt(nd.l + 25 - 10.8)} ${fmt(nd.cy - 10.8)}) scale(0.9)">${ICONS[nd.icon]}</g>` : "";
        out.push(`<g class="qd-n qd-c-${nd.color}"${qp(qpNode(nd))}><rect class="qd-box" x="${fmt(nd.l)}" y="${fmt(nd.t)}" width="${fmt(nd.bw)}" height="${fmt(nd.bh)}" rx="11"/>${icon}${txt}</g>`);
    }
    notes.forEach((nt) => {
        const x = PAD + nt.x * cw + cw / 2, y = PAD + nt.y * ch + ch / 2;
        const lines = wrap(nt.text, 30), w = Math.max(...lines.map((l) => textW(l, FE)));
        grow(x - w / 2 - 4, y - 13, x + w / 2 + 4, y + lines.length * 15.5);
        rects.push([x - w / 2 - 4, y - 13, x + w / 2 + 4, y + lines.length * 15.5]);
        out.push(`<g class="qd-nt"${qp("Note: " + nt.text)}>` + lines.map((l, i) => `<text class="qd-note" x="${fmt(x)}" y="${fmt(y + i * 15.5)}" text-anchor="middle">${esc(l)}</text>`).join("") + "</g>");
    });

    out.push(...glabels, ...labels);
    const M = 14;
    const vx = Math.floor(minX - M), vy = Math.floor(minY - M), vw = Math.ceil(maxX - minX + 2 * M), vh = Math.ceil(maxY - minY + 2 * M);
    const label = (title ? title + ". " : "") + "Parts: " + [...nodes.values()].map((x) => x.label.replace(/\\n/g, " ")).join(", ") + ".";
    const svg = `<svg class="qd${icons ? " qd--icons" : ""}" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg">${out.join("")}</svg>`;
    // The diagram as plain text, for Ask AI: the boxes (with their notes and groups), the arrows with their labels, the notes
    const nm = (id) => (nodes.get(id) ? nodes.get(id).label.replace(/\\n/g, " ") : id);
    const inGroup = (id) => groups.filter((g) => g.label && g.ids.includes(id)).map((g) => g.label);
    const desc = [
        "Diagram: " + (title || "untitled"),
        "Boxes:",
        ...[...nodes.values()].map((x) => "- " + nm(x.id) + (x.sub ? " (" + x.sub + ")" : "") + (inGroup(x.id).length ? " [in " + inGroup(x.id).join(", ") + "]" : "")),
        edges.length ? "Arrows:" : "",
        ...edges.map((e) => "- " + nm(e.a) + (e.both ? " <-> " : " -> ") + nm(e.b) + (e.label ? ": " + e.label : "") + (e.dash ? " (dashed)" : "")),
        notes.length ? "Notes on the diagram:" : "",
        ...notes.map((x) => "- " + x.text),
    ].filter(Boolean).join("\n").slice(0, 3000);
    return { svg, title, width: vw, height: vh, desc, overlaps: overlaps(nodes, edges, rects) };
}

// How many things in a laid-out diagram sit on top of each other: two boxes, a box and some words, two sets of words, or
// an arrow running through a box it does not start or end at. figure() offers the top to bottom layout only when it
// has no more of these than the wide one
function overlaps(nodes, edges, rects) {
    const hit = (a, b, m) => a[0] < b[2] - m && a[2] > b[0] + m && a[1] < b[3] - m && a[3] > b[1] + m;
    const boxes = [...nodes.values()].map((nd) => ({ id: nd.id, r: [nd.l, nd.t, nd.r, nd.b] }));
    let n = 0;
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (hit(boxes[i].r, boxes[j].r, 1)) n++;
    for (const w of rects) for (const b of boxes) if (hit(w, b.r, 2)) n++;
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) if (hit(rects[i], rects[j], 1)) n++;
    for (const e of edges) {
        for (const b of boxes) {
            if (b.id === e.a || b.id === e.b || !e.pts) continue;
            for (let i = 1; i < e.pts.length; i++) {
                const [x1, y1] = e.pts[i - 1], [x2, y2] = e.pts[i];
                if (hit([Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)], [b.r[0] + 4, b.r[1] + 4, b.r[2] - 4, b.r[3] - 4], -0.5)) { n++; break; }
            }
        }
    }
    return n;
}

// The figure an answer shows: the diagram, its title, and a button for full screen (wired up by src/qbank.js)
// A wide, flat diagram also carries the same diagram laid out top to bottom, in a <template class="qd-alt">, which the
// page shows instead on a narrow screen (src/qbank.js, diagramFlow). Only when the wide one is over 560 px wide and
// more than 1.25 times as wide as it is tall, the tall one is at most 0.72 times as wide, and it overlaps no more
function tallOf(src, where, d) {
    if (!(d.width > 560 && d.width > d.height * 1.25)) return null;
    const t = render(src, where, { tall: true });
    return t.width <= d.width * 0.72 && t.overlaps <= d.overlaps ? t : null;
}
function figure(src, where) {
    const d = render(src, where), t = tallOf(src, where, d);
    const alt = t ? `<template class="qd-alt" data-w="${t.width}" data-h="${t.height}">${t.svg}</template>` : "";
    return `<figure class="qd-fig" data-qd data-qd-desc="${esc(d.desc)}"><div class="qd-scroll" style="--qd-w:${d.width}px">${d.svg}</div>${alt}<figcaption class="qd-cap"><span>${esc(d.title || "Diagram")}</span><button type="button" class="qd-full" data-qd-full>Full screen</button></figcaption></figure>`;
}

module.exports = { render, figure, tallOf, ICONS, COLORS, ILL: ILL.ICONS, LOGOS };
