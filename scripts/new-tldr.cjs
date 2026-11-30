#!/usr/bin/env node
// Starts this week's TL;DR: creates src/tldr/<Monday's date>/ with meta.json
// and an index.md template. See WRITING-GUIDE.md, "Weekly TL;DR".
//
//   node scripts/new-tldr.cjs              this week
//   node scripts/new-tldr.cjs 2026-12-07   the week containing that date
//
// The week starts unpublished. Set "published": true in meta.json when it's done.

const fs = require("fs");
const path = require("path");

const arg = process.argv[2];
const day = arg ? new Date(arg + "T12:00:00") : new Date();
if (isNaN(day)) { console.error("Date must be YYYY-MM-DD"); process.exit(1); }
day.setDate(day.getDate() - ((day.getDay() + 6) % 7)); // back to Monday
const pad = (n) => String(n).padStart(2, "0");
const monday = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

const dir = path.resolve(__dirname, "../src/tldr", monday);
if (fs.existsSync(dir)) { console.log("Already exists: src/tldr/" + monday + "/"); process.exit(0); }
fs.mkdirSync(dir, { recursive: true });

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const label = `${months[day.getMonth()]} ${day.getDate()}, ${day.getFullYear()}`;

fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({
    title: `Week of ${label}`,
    description: "One sentence: the theme of this week's reading.",
    tags: ["AI Security", "Cloud"],
    published: false,
}, null, 4) + "\n");

fs.writeFileSync(path.join(dir, "index.md"), `<%
\tmeta("../../meta.json")
\tmeta()
\tconst path = require('path');
\trequire(path.resolve(path.dirname(inputPath), "../../_partials/hljs-terminal.js"));
\turl = url + "/tldr/" + path.basename(path.dirname(outputPath)) + "/";
%>
<%= render("../../_partials/tldr-header.html", { title, url, description: typeof description !== "undefined" ? description : "" }) %>

One or two sentences on what stood out this week.

## AI Security

### [Article title](https://example.com/article)
Source or author

- The main point, in one sentence.
- A second point worth remembering.
- Why it matters, or what I'll do with it.

## Cloud Security

### [Another article title](https://example.com/another)
Source or author

- The main point.

<%= render("../../_partials/tldr-footer.html", { url }) %>
`);

console.log("Created src/tldr/" + monday + "/ (unpublished). Fill in index.md and meta.json, then set \"published\": true.");
