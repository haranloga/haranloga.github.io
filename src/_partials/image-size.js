// Width and height of an image, read from the file header. Shared by
// scripts/add-image-sizes.cjs and the post-header partial (cover images).
// Covers the formats the site uses: PNG, GIF, WebP and JPEG.

const fs = require("fs");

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

module.exports = { imageSize };
