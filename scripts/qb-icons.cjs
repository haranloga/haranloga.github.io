// The illustrated icon library for the question bank's diagrams ("style icons" in a ```diagram block;
// QUESTION-BANK.md, "Diagrams"). Each icon is drawn once here and reused by every diagram, so a new
// diagram costs a few lines of text, and all of them look the same.
//
// Every icon is a 64 x 64 drawing made of shapes with these classes, so the page's CSS colours them
// (src/_css/qbank.css, .qd-i*) and they follow the light and dark themes:
//
//   qa   the icon's colour (the node's color=, or the icon's own colour below)
//   qb   a darker shade of it
//   qc   white details on top of the colour
//   qn   ink: dark grey in light mode, light grey in dark mode (people, server racks, gears)
//   qk   an outline in the icon's colour (no fill)
//   qg   a small green light (server status)
//   qv   details on ink: the page's own background colour
//   qw   a white line (no fill), for links drawn on top of the colour
//
// ICONS: name -> [default colour, drawing]. A name that is only in qb-diagram.cjs's line icons still
// works: it is drawn as a rounded tile in its colour with the line icon in white (tile() below).
// Product logos (logo=<name>) come from scripts/qb-logos.json, made by scripts/qb-logos.cjs.
"use strict";

// A gear with n teeth around (cx, cy): outer radius r, inner radius ri, hole radius h
function gear(cx, cy, r, ri, n, h) {
    const pts = [];
    for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, w = Math.PI / n;
        const at = (rad, ang) => [cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)];
        pts.push(at(ri, a - w * 0.62), at(r, a - w * 0.38), at(r, a + w * 0.38), at(ri, a + w * 0.62));
    }
    const f = (v) => Math.round(v * 10) / 10;
    let d = "M" + pts.map((p) => f(p[0]) + " " + f(p[1])).join("L") + "Z";
    // the hole, drawn the other way round so it stays empty
    d += `M${f(cx + h)} ${cy}a${h} ${h} 0 1 0 ${-2 * h} 0a${h} ${h} 0 1 0 ${2 * h} 0Z`;
    return `<path class="qn" fill-rule="evenodd" d="${d}"/>`;
}
const rack = (y) => `<rect class="qn" x="10" y="${y}" width="44" height="13" rx="3.5"/><path class="qv" d="M16 ${y + 5}h14v1.6H16zM16 ${y + 8.4}h10v1.6H16z"/><circle class="qg" cx="47" cy="${y + 6.5}" r="2.3"/>`;
const person = (cx, cy, s) => `<circle class="qn" cx="${cx}" cy="${cy}" r="${7 * s}"/><path class="qn" d="M${cx - 12 * s} ${cy + 22 * s}c0-8 5.4-12.5 ${12 * s}-12.5s${12 * s} 4.5 ${12 * s} 12.5z"/>`;

const ICONS = {
    users: ["gray", person(19, 22, 0.78) + person(45, 22, 0.78) + person(32, 19, 1.02)],
    user: ["gray", person(32, 18, 1.2)],
    analyst: ["red", person(26, 18, 1.05) + '<circle class="qk" cx="45" cy="42" r="8" stroke-width="4.5"/><path class="qa" d="M50 47l7 7-3.4 3.4-7-7z"/>'],
    attacker: ["red", '<circle class="qn" cx="32" cy="20" r="9"/><path class="qn" d="M14 50c0-10 8-16 18-16s18 6 18 16z"/><path class="qa" d="M21 14h22l3 7H18z"/><rect class="qa" x="24" y="17" width="16" height="5" rx="2"/><circle class="qc" cx="28" cy="19.5" r="1.4"/><circle class="qc" cx="36" cy="19.5" r="1.4"/>'],
    globe: ["blue", '<circle class="qk" cx="32" cy="32" r="22" stroke-width="4"/><path class="qk" stroke-width="3.4" d="M10 32h44M32 10c7 6 10.5 13.5 10.5 22S39 48 32 54c-7-6-10.5-13.5-10.5-22S25 16 32 10zM14 20h36M14 44h36"/>'],
    lb: ["purple", '<circle class="qa" cx="32" cy="32" r="25"/><path class="qw" stroke-width="3.2" d="M32 25v7M32 32l-9 9M32 32l9 9"/><circle class="qc" cx="32" cy="21" r="5.5"/><circle class="qc" cx="22" cy="43" r="5.5"/><circle class="qc" cx="42" cy="43" r="5.5"/>'],
    server: ["gray", rack(16) + rack(33)],
    servers: ["gray", rack(4) + rack(19) + rack(34) + rack(49)],
    db: ["blue", '<path class="qa" d="M10 14c0-5 10-8.5 22-8.5S54 9 54 14v36c0 5-10 8.5-22 8.5S10 55 10 50z"/><path class="qc" d="M10 26c0 5 10 8.5 22 8.5S54 31 54 26v3.6c0 5-10 8.5-22 8.5S10 34.6 10 29.6zM10 39c0 5 10 8.5 22 8.5S54 44 54 39v3.6c0 5-10 8.5-22 8.5S10 47.6 10 42.6z"/><ellipse class="qb" cx="32" cy="14" rx="22" ry="8.5"/>'],
    cache: ["red", '<path class="qb" d="M32 34l24 9-24 9-24-9z"/><path class="qa" d="M8 37l24 9 24-9v4l-24 9-24-9z"/><path class="qb" d="M32 21l24 9-24 9-24-9z"/><path class="qa" d="M8 24l24 9 24-9v4l-24 9-24-9z"/><path class="qa" d="M32 8l24 9-24 9-24-9z"/><path class="qc" d="M34.5 10.5l-6 7.5h4.4l-2.4 6 7-8.2h-4.6z"/>'],
    queue: ["orange", '<rect class="qk" x="5" y="20" width="54" height="24" rx="5" stroke-width="4"/><rect class="qa" x="11" y="26" width="9" height="12" rx="1.5"/><rect class="qa" x="22.5" y="26" width="9" height="12" rx="1.5"/><rect class="qa" x="34" y="26" width="9" height="12" rx="1.5"/><rect class="qa" x="45.5" y="26" width="7.5" height="12" rx="1.5"/>'],
    stream: ["orange", '<rect class="qa" x="4" y="22" width="56" height="20" rx="10"/><path class="qc" d="M13 26.5l6 5.5-6 5.5h5l6-5.5-6-5.5zM27 26.5l6 5.5-6 5.5h5l6-5.5-6-5.5zM41 26.5l6 5.5-6 5.5h5l6-5.5-6-5.5z"/><circle class="qb" cx="10" cy="14" r="4"/><circle class="qb" cx="54" cy="50" r="4"/>'],
    worker: ["gray", gear(20, 24, 14, 10.5, 8, 4.2) + gear(44, 42, 13, 9.6, 8, 3.8) + gear(46, 14, 8, 6, 6, 2.4)],
    storage: ["green", '<path class="qa" d="M9 16l4.5 38.5a5 5 0 0 0 5 4.5h27a5 5 0 0 0 5-4.5L55 16z"/><ellipse class="qb" cx="32" cy="16" rx="23" ry="7"/><path class="qc" d="M22 30c8 2 15 5 20 9l-1.4 2c-5-3.8-11.6-6.6-19.2-8.4z"/><circle class="qc" cx="43" cy="40.5" r="3.2"/>'],
    cloud: ["blue", '<path class="qa" d="M18 50a12 12 0 0 1-1.6-23.9A16 16 0 0 1 47 22a12 12 0 0 1 1 28z"/>'],
    cdn: ["blue", '<path class="qa" d="M18 40a11 11 0 0 1-1.4-21.9A15 15 0 0 1 45.5 14 11 11 0 0 1 47 40z"/><path class="qb" d="M20 46h24v4H20zM30 40h4v8h-4z"/><circle class="qb" cx="14" cy="53" r="4"/><circle class="qb" cx="32" cy="55" r="4"/><circle class="qb" cx="50" cy="53" r="4"/><path class="qk" stroke-width="2.6" d="M14 53l18-5 18 5M32 48v7"/>'],
    lock: ["amber", '<path class="qk" stroke-width="5" d="M21 28v-7a11 11 0 0 1 22 0v7"/><rect class="qa" x="12" y="27" width="40" height="30" rx="6"/><circle class="qc" cx="32" cy="39" r="4.2"/><path class="qc" d="M30.4 41h3.2l1 8h-5.2z"/>'],
    shield: ["purple", '<path class="qa" d="M32 4l23 8.5v15C55 43 45.5 54 32 60 18.5 54 9 43 9 27.5v-15z"/><path class="qb" d="M32 4l23 8.5v15C55 43 45.5 54 32 60z" opacity=".35"/><path class="qc" d="M22 31l3.5-3.5 4.5 4.5 10-10L43.5 25.5 30 39z"/>'],
    key: ["amber", '<circle class="qa" cx="20" cy="40" r="13"/><circle class="qc" cx="17" cy="43" r="4"/><path class="qa" d="M27 31L49 9l6 6-4 4-4-4-3 3 4 4-4 4-4-4-9 9z"/>'],
    chart: ["teal", '<rect class="qa" x="6" y="8" width="52" height="48" rx="7"/><rect class="qc" x="14" y="34" width="7" height="14" rx="1.5"/><rect class="qc" x="25" y="26" width="7" height="22" rx="1.5"/><rect class="qc" x="36" y="30" width="7" height="18" rx="1.5"/><rect class="qc" x="47" y="18" width="5" height="30" rx="1.5" opacity=".75"/>'],
    alert: ["red", '<path class="qa" d="M32 6a4 4 0 0 1 4 4v1.6c8 1.8 13 8.4 13 17.4v11l5 6v3H10v-3l5-6V29c0-9 5-15.6 13-17.4V10a4 4 0 0 1 4-4z"/><path class="qb" d="M25 52h14a7 7 0 0 1-14 0z"/>'],
    model: ["purple", '<rect class="qa" x="6" y="6" width="52" height="52" rx="12"/><path class="qw" stroke-width="2.4" d="M18 20l14 12-14 12M46 20L32 32l14 12M18 20h28M18 44h28"/><circle class="qc" cx="18" cy="20" r="4.4"/><circle class="qc" cx="18" cy="44" r="4.4"/><circle class="qc" cx="32" cy="32" r="5.2"/><circle class="qc" cx="46" cy="20" r="4.4"/><circle class="qc" cx="46" cy="44" r="4.4"/>'],
    container: ["blue", '<path class="qa" d="M32 4l24 13v30L32 60 8 47V17z"/><path class="qb" d="M32 31v29L8 47V17z"/><path class="qc" d="M32 4l24 13-24 14L8 17z" opacity=".9"/>'],
    doc: ["teal", '<path class="qa" d="M14 4h26l12 12v40a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z"/><path class="qb" d="M40 4l12 12H44a4 4 0 0 1-4-4z"/><path class="qc" d="M19 28h26v4H19zM19 37h26v4H19zM19 46h18v4H19z"/>'],
    log: ["gray", '<path class="qa" d="M14 4h26l12 12v40a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z"/><path class="qb" d="M40 4l12 12H44a4 4 0 0 1-4-4z"/><path class="qc" d="M18 26h6v3.5h-6zM27 26h18v3.5H27zM18 35h6v3.5h-6zM27 35h14v3.5H27zM18 44h6v3.5h-6zM27 44h18v3.5H27z"/>'],
    phone: ["gray", '<rect class="qn" x="16" y="3" width="32" height="58" rx="7"/><rect class="qv" x="19.5" y="10" width="25" height="40" rx="2"/><rect class="qv" x="27" y="54" width="10" height="3" rx="1.5"/>'],
    card: ["blue", '<rect class="qa" x="4" y="13" width="56" height="38" rx="6"/><rect class="qn" x="4" y="21" width="56" height="7"/><rect class="qc" x="10" y="35" width="10" height="8" rx="2"/><path class="qc" d="M26 39h20v3H26z"/>'],
    rules: ["purple", '<rect class="qa" x="8" y="5" width="48" height="54" rx="7"/><path class="qc" d="M15 18l3 3 6-6 2.4 2.4-8.4 8.4-5.4-5.4zM15 34l3 3 6-6 2.4 2.4-8.4 8.4-5.4-5.4zM15 50l3 3 6-6"/><path class="qc" d="M31 17h18v4H31zM31 33h18v4H31zM31 49h14v4H31z"/>'],
    search: ["blue", '<circle class="qk" cx="27" cy="27" r="16" stroke-width="6"/><path class="qa" d="M38 42l4-4 16 16-4 4z"/>'],
    mail: ["red", '<rect class="qa" x="5" y="12" width="54" height="40" rx="6"/><path class="qc" d="M7 16l25 18 25-18v5L32 39 7 21z"/>'],
    firewall: ["red", '<rect class="qa" x="5" y="8" width="54" height="48" rx="5"/><path class="qc" d="M5 23h54v3H5zM5 39h54v3H5zM22 8h3v15h-3zM40 26h3v13h-3zM22 42h3v14h-3z"/>'],
    dashboard: ["indigo", '<rect class="qa" x="4" y="8" width="56" height="42" rx="6"/><rect class="qc" x="9" y="13" width="20" height="14" rx="2"/><rect class="qc" x="33" y="13" width="22" height="32" rx="2" opacity=".85"/><rect class="qc" x="9" y="31" width="20" height="14" rx="2" opacity=".85"/><rect class="qn" x="24" y="52" width="16" height="6" rx="2"/>'],
    clock: ["gray", '<circle class="qa" cx="32" cy="32" r="26"/><circle class="qc" cx="32" cy="32" r="20"/><path class="qn" d="M30 15h4v17.6l10 6-2 3.4-12-7.2z"/>'],
    flag: ["purple", '<rect class="qn" x="11" y="5" width="5" height="55" rx="2.5"/><path class="qa" d="M16 8h36l-8 12 8 12H16z"/>'],
    layers: ["teal", '<path class="qb" d="M32 34l26 11-26 11L6 45z"/><path class="qa" d="M32 22l26 11-26 11L6 33z"/><path class="qc" d="M32 22l26 11-26 11L6 33z" opacity=".25"/><path class="qa" d="M32 8l26 11-26 11L6 19z"/>'],
    bank: ["gray", '<path class="qn" d="M32 4l28 14v5H4v-5z"/><path class="qn" d="M9 26h7v22H9zM22 26h7v22h-7zM35 26h7v22h-7zM48 26h7v22h-7zM4 51h56v8H4z"/><circle class="qv" cx="32" cy="15" r="3.4"/>'],
    lab: ["teal", '<path class="qn" d="M22 4h20v5H22z"/><path class="qk" stroke-width="4" d="M26 8v16L10 52a5 5 0 0 0 4.4 7.5h35.2A5 5 0 0 0 54 52L38 24V8"/><path class="qa" d="M17 40h30l6 11a4 4 0 0 1-3.5 6h-35A4 4 0 0 1 11 51z"/><circle class="qc" cx="27" cy="49" r="2.6"/><circle class="qc" cx="36" cy="45" r="1.8"/>'],
    code: ["indigo", '<rect class="qa" x="4" y="8" width="56" height="48" rx="7"/><path class="qc" d="M23 21l3 3-8 8 8 8-3 3-11-11zM41 21l-3 3 8 8-8 8 3 3 11-11zM34.5 17l3.5 1-8.5 29-3.5-1z"/>'],
    terminal: ["gray", '<rect class="qn" x="4" y="8" width="56" height="48" rx="7"/><path class="qg" d="M12 24l3-3 11 11-11 11-3-3 8-8z"/><path class="qv" d="M30 40h20v4H30z"/>'],
    network: ["blue", '<rect class="qa" x="23" y="4" width="18" height="14" rx="3"/><rect class="qa" x="4" y="46" width="18" height="14" rx="3"/><rect class="qa" x="42" y="46" width="18" height="14" rx="3"/><path class="qn" d="M30 18h4v12h-4zM11 30h42v4H11zM11 30h4v16h-4zM49 30h4v16h-4z"/>'],
    bug: ["red", '<path class="qn" d="M8 24l9 4-1.6 3.6-9-4zM56 24l-9 4 1.6 3.6 9-4zM5 40h11v4H5zM48 40h11v4H48zM8 58l9-8 2.6 3-9 8zM56 58l-9-8-2.6 3 9 8z"/><ellipse class="qa" cx="32" cy="40" rx="15" ry="18"/><path class="qb" d="M20 22a12 12 0 0 1 24 0z"/><path class="qc" d="M30.5 26h3v30h-3z"/>'],
    eye: ["indigo", '<path class="qa" d="M2 32S13 12 32 12s30 20 30 20-11 20-30 20S2 32 2 32z"/><circle class="qc" cx="32" cy="32" r="13"/><circle class="qb" cx="32" cy="32" r="7"/>'],
    agent: ["indigo", '<rect class="qa" x="9" y="16" width="46" height="38" rx="10"/><path class="qn" d="M30 6h4v10h-4z"/><circle class="qn" cx="32" cy="6" r="4"/><circle class="qc" cx="23" cy="33" r="5"/><circle class="qc" cx="41" cy="33" r="5"/><path class="qc" d="M23 43h18v4H23z"/><rect class="qb" x="3" y="28" width="6" height="14" rx="2"/><rect class="qb" x="55" y="28" width="6" height="14" rx="2"/>'],
    check: ["green", '<circle class="qa" cx="32" cy="32" r="26"/><path class="qc" d="M18 33l4-4 7 7 14-14 4 4-18 18z"/>'],
    x: ["red", '<circle class="qa" cx="32" cy="32" r="26"/><path class="qc" d="M21 25l4-4 7 7 7-7 4 4-7 7 7 7-4 4-7-7-7 7-4-4 7-7z"/>'],
    gateway: ["blue", '<path class="qa" d="M6 58V26L32 6l26 20v32z"/><path class="qb" d="M6 58V26L32 6v52z" opacity=".3"/><rect class="qc" x="22" y="34" width="20" height="24" rx="2"/><path class="qa" d="M30.5 38h3v16h-3z"/>'],
    api: ["blue", '<rect class="qa" x="4" y="10" width="56" height="44" rx="8"/><path class="qc" d="M21 18c-4 0-6 2-6 6v3c0 2-1 3-3 3.4v3.2c2 .4 3 1.4 3 3.4v3c0 4 2 6 6 6v-3.6c-1.6 0-2.4-1-2.4-2.6v-3.4c0-2.2-1-3.6-2.8-4.4 1.8-.8 2.8-2.2 2.8-4.4v-3.4c0-1.6.8-2.6 2.4-2.6zM43 18c4 0 6 2 6 6v3c0 2 1 3 3 3.4v3.2c-2 .4-3 1.4-3 3.4v3c0 4-2 6-6 6v-3.6c1.6 0 2.4-1 2.4-2.6v-3.4c0-2.2 1-3.6 2.8-4.4-1.8-.8-2.8-2.2-2.8-4.4v-3.4c0-1.6-.8-2.6-2.4-2.6z"/><circle class="qc" cx="25.5" cy="32" r="2.6"/><circle class="qc" cx="32" cy="32" r="2.6"/><circle class="qc" cx="38.5" cy="32" r="2.6"/>'],
    app: ["blue", '<rect class="qa" x="4" y="8" width="56" height="48" rx="7"/><rect class="qb" x="4" y="8" width="56" height="11" rx="7"/><circle class="qc" cx="11" cy="13.5" r="2"/><circle class="qc" cx="17.5" cy="13.5" r="2"/><rect class="qc" x="11" y="26" width="18" height="22" rx="2"/><path class="qc" d="M34 26h19v4H34zM34 35h19v4H34zM34 44h13v4H34z"/>'],
};
// Icons whose drawing is the same as another's
ICONS.dns = ICONS.globe;
ICONS.loadbalancer = ICONS.lb;

const TILE = '<rect class="qa" x="4" y="4" width="56" height="56" rx="14"/><g transform="translate(12.8 12.8) scale(1.6)" class="qt">';
// A line icon from qb-diagram.cjs, drawn white on a rounded tile of its colour
const tile = (lineIcon) => TILE + lineIcon + "</g>";

module.exports = { ICONS, tile };
