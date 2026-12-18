#!/usr/bin/env node
// Adds width and height to every <img> on the site's pages that doesn't
// have them, read from the image file itself. With both set, the browser
// reserves the space before a lazy image loads, so the text below doesn't jump.
//
//   node scripts/add-image-sizes.cjs
//
// Safe to re-run: images that already have width and height are left alone.
// scripts/check-code-blocks.cjs fails the build if one is missing.

const fs = require("fs");
const path = require("path");

const srcDir = path.resolve(__dirname, "../src");
const { imageSize } = require(path.join(srcDir, "_partials/image-size.js"));

// Every page source: posts, about, projects, index... (not partials or vendored code)
function* pages(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith("_") || entry.name === "pdfjs" || entry.name === "media") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) yield* pages(full);
        else if (/\.(md|html)$/.test(entry.name)) yield full;
    }
}

let changed = 0;
for (const file of pages(srcDir)) {
    const dir = path.dirname(file);
    const rel = path.relative(srcDir, file).replace(/\\/g, "/");
    const text = fs.readFileSync(file, "utf8");
    const out = text.replace(/<img\b[^>]*>/g, (tag) => {
        if (/\swidth=/.test(tag) && /\sheight=/.test(tag)) return tag;
        const src = (tag.match(/\ssrc="([^"]+)"/) || [])[1];
        if (!src || src.includes("<%") || /^(https?:)?\/\//.test(src) || src.startsWith("data:")) return tag;
        const imgPath = src.startsWith("/") ? path.join(srcDir, "." + src) : path.join(dir, src);
        if (!fs.existsSync(imgPath)) {
            console.warn(`  ${rel}: missing image ${src}`);
            return tag;
        }
        const size = imageSize(imgPath);
        if (!size) {
            console.warn(`  ${rel}: can't read the size of ${src}`);
            return tag;
        }
        changed++;
        return tag.replace(/\s(width|height)="[^"]*"/g, "").replace(/<img\b/, `<img width="${size[0]}" height="${size[1]}"`);
    });
    if (out !== text) fs.writeFileSync(file, out);
}
console.log(`Added sizes to ${changed} image(s).`);
