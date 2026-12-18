// The site's version: a hash of the files every page runs (components.js, the styles). header.html adds it to
// their URLs as ?v=, and src/index.html writes it to /version.txt, which open pages read to tell that an update is out.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
module.exports = function siteVersion(srcDir) {
    const h = crypto.createHash("sha256");
    const files = ["components.js", "study.js", "calendar.js", "qbank.js", "speaking.js", "vendor/meganotes/speaking-lab.js", "vendor/meganotes/lang-lab.js", "vendor/coderun/ui.js", "vendor/coderun/py.js", "vendor/coderun/js.js", "extras.css", "style.css", "glossary.json"].concat(fs.readdirSync(path.join(srcDir, "_css")).sort().map((x) => "_css/" + x));
    for (const f of files) { try { h.update(fs.readFileSync(path.join(srcDir, f))); } catch (e) { /* optional file */ } }
    return h.digest("hex").slice(0, 10);
};
