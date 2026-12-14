// Makes scripts/qb-logos.json: the product logos a question-bank diagram can show with logo=<name>
// (QUESTION-BANK.md, "Diagram icons and logos"). Only the logos that answers use are kept.
//
//   npm install --prefix /tmp/si simple-icons
//   node scripts/qb-logos.cjs /tmp/si/node_modules/simple-icons kafka=siApachekafka redis=siRedis flink=siApacheflink
//
// Every logo comes from Simple Icons (https://simpleicons.org). Their collection is CC0-1.0; a few
// drawings carry their own licence (Kafka and Flink: Apache-2.0), which is copied into the file with
// the brand's own trademark guidelines. A logo names the product in a diagram, never our own work.
"use strict";
const fs = require("fs"), path = require("path");
const [dir, ...pairs] = process.argv.slice(2);
if (!dir || !pairs.length) { console.error("usage: node scripts/qb-logos.cjs <simple-icons dir> name=siExport ..."); process.exit(1); }
const si = require(path.resolve(dir));
const version = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version;
const out = path.join(__dirname, "qb-logos.json");
const old = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")).logos : {};
const logos = { ...old };
for (const p of pairs) {
    const [name, key] = p.split("=");
    const i = si[key];
    if (!i || !/^[a-z][a-z0-9-]*$/.test(name)) { console.error("unknown: " + p); process.exit(1); }
    logos[name] = { title: i.title, hex: "#" + i.hex, path: i.path, license: i.license ? i.license.type : "CC0-1.0", guidelines: i.guidelines || "", source: i.source || "" };
}
const file = {
    note: "Logos from Simple Icons " + version + " (https://github.com/simple-icons/simple-icons, CC0-1.0 unless a logo names its own licence). Brand names and logos are trademarks of their owners and are used only to name their products in diagrams; follow each brand's guidelines. Apache Kafka, Apache Flink and their logos are trademarks of The Apache Software Foundation (Apache-2.0 drawings).",
    logos,
};
fs.writeFileSync(out, JSON.stringify(file, null, 1) + "\n");
console.log("wrote " + Object.keys(logos).join(", "));
