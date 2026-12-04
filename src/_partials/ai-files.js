// Machine-readable copies of the site, written by src/index.html at build time:
//
//   /llms.txt                    what the site is, and a list of every post and
//                                weekly TL;DR with its URL and one-line summary
//                                (https://llmstxt.org)
//   /posts/<slug>/index.md       each post as plain Markdown (template code
//   /tldr/<week>/index.md        removed), linked from the page's <head>;
//                                written by each page's footer (writePage)
//
// Also returns site stats (post count, words) for the homepage.
//
// Only published, listed posts and published, dated weeks are included.

const fs = require("fs");
const path = require("path");

const EJS = /<%[\s\S]*?%>/g;

// Inline SVG charts and diagrams become a one-line description (their aria-label)
// so the Markdown copy stays readable
const SVG_BLOCK = /(?:<div\b[^>\n]*>\s*)?<svg\b[^>]*?aria-label="([^"]*)"[^>]*>[\s\S]*?<\/svg>(?:\s*<\/div>)?/g;
function figures(md) {
    return String(md).replace(SVG_BLOCK, (_, label) => "\n\n*Figure: " + label.replace(/&amp;/g, "&").replace(/&lt;/g, "<") + "*\n\n");
}

function clean(md) {
    return figures(md).replace(EJS, "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function words(md) {
    // Prose words: no code blocks, HTML tags or link targets
    return figures(md)
        .replace(EJS, "")
        .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\]\([^)]*\)/g, "]")
        .split(/\s+/)
        .filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

// Link text in llms.txt: brackets would end the Markdown link early
function linkText(s) {
    return oneLine(s).replace(/([\[\]])/g, "\\$1");
}

function oneLine(s) {
    return String(s || "").replace(/\s+/g, " ").trim();
}

// Called by post-footer.html and tldr-footer.html for their own page, so the
// copy lands next to the page's index.html (blargh replaces a post's output
// folder when it builds that post, which would drop a copy written earlier)
// outputPath here is the partial's own (html/_partials/...), so the page's
// folder is found from the site root: html/<kind>/<dir>/
function writePage({ srcFile, outputPath, kind, dir, pageUrl, meta, date }) {
    if (!fs.existsSync(srcFile) || !dir) return;
    const out = path.join(path.dirname(path.dirname(outputPath)), kind, dir);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, "index.md"), header(meta, date, pageUrl) + "\n" + clean(fs.readFileSync(srcFile, "utf8")));
}

function header(meta, date, pageUrl) {
    return [
        `# ${oneLine(meta.title) || "Untitled"}`,
        "",
        meta.description ? `> ${oneLine(meta.description)}` : null,
        meta.description ? "" : null,
        `Published ${date} on ${pageUrl}`,
        "",
    ].filter((l) => l !== null).join("\n");
}

function write({ srcDir, outDir, url, site, posts, weeks }) {
    const stats = { posts: 0, weeks: 0, words: 0, since: "" };
    const postLines = [];
    const weekLines = [];

    const copy = (kind, dir) => {
        const file = path.join(srcDir, kind, dir, "index.md");
        if (!fs.existsSync(file)) return null;
        return { raw: fs.readFileSync(file, "utf8"), pageUrl: `${url}/${kind}/${dir}/` };
    };

    for (const p of posts) {
        const done = copy("posts", p.directory);
        if (!done) continue;
        stats.posts++;
        stats.words += words(done.raw);
        if (!stats.since || p.meta.date < stats.since) stats.since = String(p.meta.date);
        postLines.push(`- [${linkText(p.meta.title)}](${done.pageUrl}index.md): ${oneLine(p.meta.description)}`);
    }
    for (const w of weeks) {
        const done = copy("tldr", w.directory);
        if (!done) continue;
        stats.weeks++;
        stats.words += words(done.raw);
        weekLines.push(`- [${linkText(w.meta.title) || "Week of " + w.directory}](${done.pageUrl}index.md)${w.meta.description ? ": " + oneLine(w.meta.description) : ""}`);
    }

    const llms = [
        `# ${site.name}`,
        "",
        `> ${oneLine(site.description)}`,
        "",
        `Every post on this site has a Markdown version: add \`index.md\` to its URL, for example ${url}/posts/${posts[0] ? posts[0].directory : "<slug>"}/index.md.`,
        "",
        "## Posts",
        "",
        ...postLines,
        "",
        ...(weekLines.length ? ["## Weekly TL;DR", "", "What I read each week, grouped by topic.", "", ...weekLines, ""] : []),
        "## Pages",
        "",
        `- [About](${url}/about/): who I am and what I work on`,
        `- [Start here](${url}/start/): the best posts to begin with, by theme`,
        `- [Projects](${url}/projects/): things I've built, with write-ups`,
        `- [RSS feed](${url}/rss.xml)`,
        "",
    ].join("\n");
    fs.writeFileSync(path.join(outDir, "llms.txt"), llms);
    return stats;
}

module.exports = { write, writePage };
