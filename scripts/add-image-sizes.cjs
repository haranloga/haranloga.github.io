#!/usr/bin/env node
// Adds width and height to every <img> in the posts that doesn't have them,
// read from the image file itself. With both set, the browser reserves the
// space before a lazy image loads, so the text below doesn't jump.
//
//   node scripts/add-image-sizes.cjs
//
// Safe to re-run: images that already have width and height are left alone.
// scripts/check-code-blocks.cjs fails the build if one is missing.

const fs = require("fs");
const path = require("path");

const postsDir = path.resolve(__dirname, "../src/posts");

// Width and height from the file header, for the formats posts use
function imageSize(file) {
    const b = fs.readFileSync(file);
    if (b.toString("ascii", 1, 4) === "PNG") return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (b.toString("ascii", 0, 3) === "GIF") return [b.readUInt16LE(6), b.readUInt16LE(8)];
    if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
        const kind = b.toString("ascii", 12, 16);
        if (kind === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
        if (kind === "VP8L") {
            const bits = b.readUInt32LE(21);
            return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
        }
        if (kind === "VP8X") return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    }
    if (b[0] === 0xff && b[1] === 0xd8) {
        // JPEG: walk the segments to the start-of-frame marker
        let i = 2;
        while (i < b.length) {
            const marker = b[i + 1];
            const len = b.readUInt16BE(i + 2);
            if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
                return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
            }
            i += 2 + len;
        }
    }
    return null;
}

let changed = 0;
for (const dir of fs.readdirSync(postsDir)) {
    const file = path.join(postsDir, dir, "index.md");
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    const out = text.replace(/<img\b[^>]*>/g, (tag) => {
        if (/\swidth=/.test(tag) && /\sheight=/.test(tag)) return tag;
        const src = (tag.match(/\ssrc="([^"]+)"/) || [])[1];
        if (!src || /^(https?:)?\/\//.test(src)) return tag;
        const imgPath = src.startsWith("/") ? path.resolve(__dirname, "../src", "." + src) : path.join(postsDir, dir, src);
        if (!fs.existsSync(imgPath)) {
            console.warn(`  ${dir}: missing image ${src}`);
            return tag;
        }
        const size = imageSize(imgPath);
        if (!size) {
            console.warn(`  ${dir}: can't read the size of ${src}`);
            return tag;
        }
        changed++;
        return tag.replace(/\s(width|height)="[^"]*"/g, "").replace(/<img\b/, `<img width="${size[0]}" height="${size[1]}"`);
    });
    if (out !== text) fs.writeFileSync(file, out);
}
console.log(`Added sizes to ${changed} image(s).`);
