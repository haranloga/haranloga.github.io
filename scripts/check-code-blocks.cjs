#!/usr/bin/env node
// Checks every post's fenced code blocks so they can't silently render
// without highlighting. Runs before each deploy (.github/workflows/deploy.yml)
// and each commit (.githooks/pre-commit). Exits 1 and lists every problem.
//
//   node scripts/check-code-blocks.cjs
//
// Rules:
//   1. Every fence names a language. A bare ``` renders as plain text.
//   2. A ```terminal block has at least one prompt the highlighter knows.
//      Pure output goes in ```text; code goes in its own language.
//   3. In a ```terminal block, a line that looks like a prompt must be a
//      known one. Otherwise it renders as muted output. Add new prompt
//      styles to src/_partials/terminal-prompts.js.
//   4. A ```bash / ```powershell block with prompt lines should be
//      ```terminal, or the prompts render as part of the command.
//   5. A post with ```terminal blocks loads _partials/hljs-terminal.js in
//      its header, or every terminal block renders as plain text.
//   6. Every <img> on every page has width and height, so the page doesn't jump while
//      it loads. Fix with: node scripts/add-image-sizes.cjs

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const { ANY: KNOWN_PROMPT } = require(path.join(root, "src/_partials/terminal-prompts.js"));

// Prompt-shaped: a short first word or path, then $ # > or », a space, a
// command. Output lines rarely look like this, and known prompts are
// checked first.
const PROMPT_LIKE = /^(?:[*\w.@:~\\\/\[\] -]{1,60}?[$#>»%]) +\S/;
// Output from these tools that happens to look prompt-shaped
const NOT_A_PROMPT = [
    /^[\w\\.-]+\s+:\s/,  // "name : value" listings (not "[Agent : ..] »")
    /^#/,                 // comments and root shells without a prefix
    /^\[[*+!-]\] /,       // impacket / netexec status lines
    /^-+>/,               // arrows in output
];

const SHELL_LANGS = new Set(["bash", "sh", "shell", "zsh", "powershell", "ps1", "cmd", "console"]);

const problems = [];
const postsDir = path.join(root, "src/posts");

// Rule 6 covers every page source, not only posts (partials and vendored code excluded)
function* pages(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith("_") || entry.name === "pdfjs" || entry.name === "media") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) yield* pages(full);
        else if (/\.(md|html)$/.test(entry.name)) yield full;
    }
}
for (const file of pages(path.join(root, "src"))) {
    const rel = path.relative(root, file).replace(/\\/g, "/");
    for (const tag of fs.readFileSync(file, "utf8").match(/<img\b[^>]*>/g) || []) {
        if (/\swidth=/.test(tag) && /\sheight=/.test(tag)) continue;
        if (/\ssrc="[^"]*<%/.test(tag)) continue; // templated src: sized by its partial
        problems.push(`${rel}  image without width/height, run: node scripts/add-image-sizes.cjs  > ${tag.slice(0, 70)}`);
    }
}

for (const dir of fs.readdirSync(postsDir)) {
    const file = path.join(postsDir, dir, "index.md");
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    const lines = text.split(/\r?\n/);
    const rel = path.relative(root, file).replace(/\\/g, "/");

    if (/^`{3,}terminal\b/m.test(text) && !text.includes("_partials/hljs-terminal.js")) {
        problems.push(`${rel}  has terminal blocks but doesn't load the highlighter; add to the header: require(path.resolve(path.dirname(inputPath), "../../_partials/hljs-terminal.js"));`);
    }

    for (let i = 0; i < lines.length; i++) {
        const open = lines[i].match(/^(`{3,})(.*)$/);
        if (!open) continue;
        const fence = open[1];
        const lang = open[2].trim().split(/\s+/)[0].toLowerCase();
        const start = i + 1;
        let end = start;
        while (end < lines.length && !lines[end].startsWith(fence)) end++;
        const body = lines.slice(start, end);
        const at = `${rel}:${i + 1}`;
        const first = (body.find((l) => l.trim()) || "").slice(0, 70);

        if (!lang) {
            problems.push(`${at}  code block has no language (use terminal, text, python, ...)  > ${first}`);
        } else if (lang === "terminal") {
            if (!body.some((l) => KNOWN_PROMPT.test(l))) {
                problems.push(`${at}  terminal block has no known prompt; use text for pure output, or the code's language  > ${first}`);
            }
            body.forEach((l, j) => {
                if (KNOWN_PROMPT.test(l) || !PROMPT_LIKE.test(l) || NOT_A_PROMPT.some((re) => re.test(l))) return;
                problems.push(`${rel}:${start + j + 1}  unrecognised prompt, add it to src/_partials/terminal-prompts.js  > ${l.slice(0, 70)}`);
            });
        } else if (SHELL_LANGS.has(lang) && body.some((l) => KNOWN_PROMPT.test(l))) {
            problems.push(`${at}  ${lang} block contains prompts; use terminal  > ${first}`);
        }
        i = end;
    }
}

if (problems.length) {
    console.error(`Code block check failed (${problems.length}):\n`);
    for (const p of problems) console.error("  " + p);
    console.error("\nSee the rules at the top of scripts/check-code-blocks.cjs.");
    process.exit(1);
}
console.log("Code block check passed.");
