#!/usr/bin/env node
// Interview question bank: the best questions from meganotes' company question
// banks, by round, for the locked page /locked/questions/. Read QUESTION-BANK.md
// first: it says how the monthly update works and what each command does.
//
//   node scripts/question-bank.cjs fetch                 latest meganotes backup -> private/question-bank/bank.json
//   node scripts/question-bank.cjs fetch --zip <file>    a backup zip you downloaded
//   node scripts/question-bank.cjs fetch --url http://localhost:3000   meganotes running on this computer
//   node scripts/question-bank.cjs fetch --snapshot      the bank saved in meganotes by snapshot (the GitHub workflow uses this)
//   node scripts/question-bank.cjs snapshot --to <meganotes folder>   save the bank there after an update, for the workflow
//   node scripts/question-bank.cjs update [--dry-run]    pick this month's new questions, record every decision in the ledger
//   node scripts/question-bank.cjs update --more 10 [--round "System Design"] [--dry-run]   add the next 10 best questions to every round (or one)
//   node scripts/question-bank.cjs review                write private/question-bank/review.md (every added question, with ids)
//   node scripts/question-bank.cjs find "<words>"        what the ledger says about a question
//   node scripts/question-bank.cjs drop <section>:<id> --reason "<why>"   take an added question out (stays out next month too)
//   node scripts/question-bank.cjs same <section>:<id> <section>:<id>   the first is another wording of the second (merged)
//   node scripts/question-bank.cjs move <section>:<id> "<round>"   file a question under another round
//   node scripts/question-bank.cjs status                counts per round, from the ledger
//   node scripts/question-bank.cjs answers [--from <dir>]   check full answer files, record their ids in question-bank/answers.json
//   node scripts/question-bank.cjs audit <id | file> [--from <dir>]   strict review of an answer: scripted checks, facts to source, edge cases (ANSWER-GUIDE.md)
//   node scripts/question-bank.cjs build --password-file private/courses.password.txt   lock the page (with the full answers)
//        add --skip-unchanged to leave the page alone when its questions and answers are the same (the GitHub workflow does)
//
// Nothing readable goes into git: the ledger (question-bank/ledger.json) holds
// only ids (a hash of each question's normalised text), rounds, months and
// reasons. The question text lives in meganotes and, once locked, only inside
// the encrypted page.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const { execSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const privDir = path.join(root, "private", "question-bank");
const BANK_FILE = path.join(privDir, "bank.json");
const LEDGER_FILE = path.join(root, "question-bank", "ledger.json");
const REVIEW_FILE = path.join(root, "question-bank", "review.json");
const lockedDir = path.join(root, "src", "locked");
const PAGE_DIR = path.join(lockedDir, "questions");
const ROUNDS = 1000000; // PBKDF2 rounds, the same as protect.cjs
// Full answers: one Markdown file per question, <progress id>.md, kept in the private meganotes repository
// (never in this public one). fetch copies them to private/question-bank/answers/, build puts them inside the
// locked page, and question-bank/answers.json records which questions have one (ids only). QUESTION-BANK.md
// "Full answers" says how to write one.
const ANSWERS_REPO = "haranloga/meganotes";
const ANSWERS_PATH = "question-bank-answers";
const ANSWERS_REF = "claude/project-thread-wjtjm2"; // the branch that holds them; main is tried when it is gone
const ANS_DIR = path.join(privDir, "answers");
const BANK_SNAPSHOT = "question-bank-data/bank.json.gz"; // in meganotes, written by snapshot, read by fetch --snapshot
const ANSWERS_FILE = path.join(root, "question-bank", "answers.json");

const die = (msg) => { console.error(msg); process.exit(1); };
const args = process.argv.slice(2);
const cmd = args[0] || "";
const flag = (name) => args.includes("--" + name);
function opt(name, dflt = "") {
    const i = args.indexOf("--" + name);
    if (i < 0) return dflt;
    const v = args[i + 1];
    if (v === undefined || v.startsWith("--")) die(`--${name} needs a value`);
    return v;
}

// ── Settings: change them here, and say so in QUESTION-BANK.md ─────────────

const PER_ROUND = 100; // the top N of each round on the first build
const MONTHLY_CAP = 25; // at most this many new questions per round in one monthly update
const PER_ROLE = 30; // each role in a round gets at least its own top N (role picks), on top of the round's top 100

// The rounds, in the order the page lists them (the user's order, 2026-12-14)
const ROUND_ORDER = ["Coding", "CS Fundamentals", "System Design", "Behavioral", "Linux & Networking", "ML System Design", "Security", "Troubleshooting", "CI/CD & IaC", "Cloud", "Kubernetes", "Security Design", "Incident Response", "AI Security", "Observability", "Threat Modeling", "Secure Code Review", "AI / LLM", "HR", "Customer Scenario", "LLD", "Decomposition", "OOP", "Take-home / Presentation", "Learning", "Other"];
// The AI engineer section puts the AI rounds first
const AI_ROUND_ORDER = ["AI / LLM", "ML System Design", "AI Security"].concat(ROUND_ORDER.filter((r) => !["AI / LLM", "ML System Design", "AI Security"].includes(r)));
// Rounds used in the banks that are not in the list above
const ROUND_ALIAS = { "Values / Culture": "Behavioral", "Project Deep Dive": "Behavioral", "Debugging": "Troubleshooting" };
// Rounds where AI, agent and LLM questions fill the list first (main section). In the AI section every round does.
const AI_FIRST_MAIN = new Set(["ML System Design", "AI / LLM"]);
// Roles whose questions also go to the AI engineer section
const AI_ROLES = new Set(["LLM Engineer", "AI Platform Engineer", "AI Security", "AI Safety", "AI Application Security", "AI / Identity Security", "MLOps Engineer", "MLOps Security Engineer", "Machine Learning Engineer", "Forward Deployed Engineer"]);
// Words that make a question an AI question
const AI_RE = /\b(llms?|large language|ai|genai|gen ?ai|generative|agents?|agentic|multi-agent|rag|retrieval|embeddings?|vector|prompts?|prompting|fine-?tun\w*|chatbots?|transformers?|attention|gpt\w*|claude|gemini|copilot|inference|model serving|serving models?|mcp|guardrails?|hallucinat\w*|tokeni[sz]\w*|diffusion|multimodal|evals?|evaluation of models?|context window|kv cache|lora|rlhf)\b/i;

// ── Small helpers ───────────────────────────────────────────────────────────

const today = () => new Date().toISOString().slice(0, 10);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return d; } };
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 10);
function ensurePrivate() {
    try { execSync("git check-ignore -q private/x", { cwd: root, stdio: "ignore" }); }
    catch (e) { die("private/ is not git-ignored. Add 'private/' to .gitignore first."); }
    fs.mkdirSync(privDir, { recursive: true });
}

// The text a question is matched by: a LeetCode problem by its link, anything
// else by its words (lower case, punctuation out). Its id is a hash of this.
function keyOf(item) {
    const m = String(item.sourceUrl || "").match(/leetcode\.com\/problems\/([a-z0-9-]+)/);
    if (m && /^LeetCode|^NeetCode|^DSA/.test(item.hint || "")) return "lc:" + m[1];
    return normText(item.title);
}
function normText(t) {
    return String(t || "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9+#]+/g, " ").trim();
}
const STOP = new Set("a an the you your yours how would what whats do does did is are was were be been of to for in on at and or with me i we our it its that this these those can could should will explain describe tell about walk through give us some any by from as into when why which who".split(" "));
// Words that do not change what a question asks for, when two wordings are compared
const FILLER = new Set(("design architect create develop build implement construct propose approach make manage handle " +
    "system platform mechanism service solution application app tool framework " +
    "distribut scalable scale large highly available global simple basic robust reliable efficient efficiently " +
    "real time realtime live online automat automate based new little bit something " +
    "had faced face someone member situation handle handled resolve resolved deal dealt either work worked working").split(" "));
// Different words for the same thing, when two wordings are compared
const SYN = { detecting: "detect", detection: "detect", detector: "detect", identify: "detect", identifying: "detect", identification: "detect", spot: "detect", spotting: "detect", catch: "detect",
    fraudulent: "fraud", antifraud: "fraud", transactions: "transaction", payments: "payment", moderating: "moderation", moderate: "moderation",
    processing: "process", analyz: "process", analyse: "process", analysis: "process", analyzing: "process", analysing: "process", monitor: "process", monitoring: "process",
    intrusions: "intrusion", shortener: "shorten", shortening: "shorten", url: "url", urls: "url" };
const stem = (w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w);
const tokensOf = (t) => [...new Set(normText(t).split(" ").filter((w) => w && !STOP.has(w)).map(stem))];
// The words that carry the meaning, for finding reworded repeats
const coreOf = (t) => [...new Set(normText(t).replace(/\breal[- ]time\b/g, " ").split(" ").filter((w) => w && !STOP.has(w)).map((w) => SYN[w] || SYN[stem(w)] || stem(w)).filter((w) => !FILLER.has(w)))];

// ── fetch: the banks out of meganotes ───────────────────────────────────────

// A zip file's entries, without any library (stored and deflated entries)
function unzipEntry(buf, wanted) {
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) die("That file is not a zip file (no end of central directory).");
    const n = buf.readUInt16LE(eocd + 10);
    let p = buf.readUInt32LE(eocd + 16);
    for (let k = 0; k < n; k++) {
        if (buf.readUInt32LE(p) !== 0x02014b50) die("The zip file's directory is damaged.");
        const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
        const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
        const off = buf.readUInt32LE(p + 42);
        const name = buf.toString("utf8", p + 46, p + 46 + nlen);
        if (name === wanted) {
            const ln = buf.readUInt16LE(off + 26), lx = buf.readUInt16LE(off + 28);
            const data = buf.subarray(off + 30 + ln + lx, off + 30 + ln + lx + csize);
            if (method === 0) return data;
            if (method === 8) return zlib.inflateRawSync(data);
            die(`${wanted}: compression method ${method} is not supported.`);
        }
        p += 46 + nlen + xlen + clen;
    }
    return null;
}
// One state from the backup's attack_tree table, joined from its pieces when it was saved in pieces
function stateFromBackup(tree, chunks, key) {
    const ci = tree.columns.indexOf("id"), cs = tree.columns.indexOf("state");
    const row = tree.rows.find((r) => r[ci] === key);
    if (!row) return null;
    let text = row[cs];
    if (typeof text === "string" && text.startsWith('{"__chunks":')) {
        const m = JSON.parse(text);
        const hi = chunks.columns.indexOf("hash"), di = chunks.columns.indexOf("data");
        const have = new Map(chunks.rows.map((r) => [r[hi], r[di]]));
        const missing = m.__chunks.filter((h) => !have.has(h));
        if (missing.length) die(`${key}: ${missing.length} of its pieces are missing from the backup.`);
        text = m.__chunks.map((h) => have.get(h)).join("");
        if (text.length !== m.len) die(`${key}: its pieces join to ${text.length} characters, expected ${m.len}.`);
    }
    return JSON.parse(text);
}
async function fetchCmd() {
    ensurePrivate();
    let company, ai, from;
    const url = opt("url");
    if (flag("snapshot")) {
        // The copy of the bank that the last update saved in meganotes (snapshot --to). The GitHub workflow uses it:
        // its read-only token can't see the backups release (a draft), and the page should match the ledger's bank.
        const gz = ghFile(BANK_SNAPSHOT, true);
        if (!gz) die(`No ${BANK_SNAPSHOT} in ${ANSWERS_REPO} (${ANSWERS_REF} or main) that this gh account can read.`);
        fs.writeFileSync(BANK_FILE, zlib.gunzipSync(gz.data));
        const b = JSON.parse(fs.readFileSync(BANK_FILE, "utf8"));
        console.log(`Saved the bank snapshot from ${ANSWERS_REPO} (${gz.ref}, taken from ${b.from}) -> private/question-bank/bank.json (git-ignored).`);
        if (!flag("no-answers")) fetchAnswers();
        return;
    }
    if (url) {
        if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url)) die("--url is for meganotes on this computer, e.g. http://localhost:3000");
        const get = async (k) => { const r = await fetch(url.replace(/\/$/, "") + "/api/attack-tree/" + encodeURIComponent(k), { cache: "no-store" }); if (!r.ok) die(`meganotes answered ${r.status} for ${k}.`); return r.json(); };
        company = await get("interview-prep:company-bank");
        ai = await get("interview-prep:ai-companies");
        from = "meganotes at " + url + " on " + today();
    } else {
        let zipFile = opt("zip");
        if (!zipFile) {
            // The newest daily backup in meganotes' private release "app-backups" (needs gh, signed in with access to it)
            let rel;
            try { rel = JSON.parse(execSync('gh api "repos/haranloga/meganotes/releases?per_page=100"', { encoding: "utf8", maxBuffer: 64 << 20 })); }
            catch (e) { die("Could not list meganotes' releases with gh. Sign in with `gh auth login` (an account that can read haranloga/meganotes), or use --zip <backup.zip> or --url http://localhost:3000."); }
            const r = rel.find((x) => x.tag_name === "app-backups");
            if (!r) die("meganotes has no app-backups release that this gh account can see.");
            let assets = [];
            for (let page = 1; page < 20; page++) {
                const a = JSON.parse(execSync(`gh api "repos/haranloga/meganotes/releases/${r.id}/assets?per_page=100&page=${page}"`, { encoding: "utf8", maxBuffer: 64 << 20 }));
                assets = assets.concat(a);
                if (a.length < 100) break;
            }
            const zips = assets.filter((a) => /^notes-backup-.*\.zip$/.test(a.name)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
            if (!zips.length) die("No notes-backup-*.zip in meganotes' app-backups release.");
            const last = zips[zips.length - 1];
            zipFile = path.join(privDir, "backup.zip");
            console.log(`Downloading ${last.name} (${(last.size / 1048576).toFixed(1)} MB)...`);
            const bytes = execSync(`gh api -H "Accept: application/octet-stream" repos/haranloga/meganotes/releases/assets/${last.id}`, { maxBuffer: 1 << 30 });
            fs.writeFileSync(zipFile, bytes);
            from = last.name;
        } else from = path.basename(zipFile);
        const buf = fs.readFileSync(zipFile);
        const treeBuf = unzipEntry(buf, "db/attack_tree.json");
        if (!treeBuf) die("The backup has no db/attack_tree.json.");
        const chBuf = unzipEntry(buf, "db/attack_tree_chunks.json");
        const tree = JSON.parse(treeBuf.toString("utf8"));
        const chunks = chBuf ? JSON.parse(chBuf.toString("utf8")) : { columns: ["hash", "data"], rows: [] };
        company = stateFromBackup(tree, chunks, "interview-prep:company-bank");
        ai = stateFromBackup(tree, chunks, "interview-prep:ai-companies");
        if (!opt("zip")) fs.rmSync(zipFile, { force: true }); // the whole backup is not needed after this
    }
    if (!company || !Array.isArray(company.items)) die("The company question bank was not found.");
    if (!ai || !Array.isArray(ai.items)) ai = { lists: [], items: [] };
    const out = { fetched: today(), from, company: { lists: company.lists, items: company.items }, ai: { lists: ai.lists, items: ai.items } };
    fs.writeFileSync(BANK_FILE, JSON.stringify(out));
    console.log(`Saved ${company.items.length} company-bank and ${ai.items.length} AI-bank questions from ${from} -> private/question-bank/bank.json (git-ignored).`);
    if (!flag("no-answers")) fetchAnswers();
}

// One file from meganotes (ANSWERS_REF, then main): { data, ref }, or null
function ghFile(file, binary) {
    for (const r of [ANSWERS_REF, "main"]) {
        try { return { data: execSync(`gh api -H "Accept: application/vnd.github.raw" "repos/${ANSWERS_REPO}/contents/${file}?ref=${encodeURIComponent(r)}"`, { encoding: binary ? "buffer" : "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 30 }), ref: r }; }
        catch (e) { /* try the next ref */ }
    }
    return null;
}
// snapshot --to <meganotes folder>: save this bank there (gzipped), for the workflow's fetch --snapshot
function snapshotCmd() {
    const to = opt("to");
    if (!to) die("Usage: snapshot --to <your meganotes folder>   (then commit and push it there)");
    if (!fs.existsSync(BANK_FILE)) die("No private/question-bank/bank.json yet. Run: node scripts/question-bank.cjs fetch");
    const out = path.join(path.resolve(to), BANK_SNAPSHOT);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, zlib.gzipSync(fs.readFileSync(BANK_FILE), { level: 9 }));
    console.log(`Wrote ${out}. Commit and push it in meganotes (branch ${ANSWERS_REF}), then push the ledger here.`);
}

// The full answers, from meganotes (needs gh with access to it). The copy in private/question-bank/answers/
// is replaced only once every file has downloaded, so a failed fetch leaves the last copy as it was.
function fetchAnswers() {
    const refs = [opt("answers-ref") || ANSWERS_REF].concat(opt("answers-ref") ? [] : ["main"]);
    let list = null, ref = "";
    for (const r of refs) {
        try { list = JSON.parse(execSync(`gh api "repos/${ANSWERS_REPO}/contents/${ANSWERS_PATH}?ref=${encodeURIComponent(r)}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 << 20 })); ref = r; break; }
        catch (e) { list = null; }
    }
    if (!Array.isArray(list)) { console.warn(`Note: no answers found in ${ANSWERS_REPO}/${ANSWERS_PATH} (${refs.join(" or ")}); the copy in private/question-bank/answers/ is kept as it was.`); return; }
    const files = list.filter((f) => f.type === "file" && /^[0-9a-f]{10}\.md$/.test(f.name));
    const tmp = ANS_DIR + ".new";
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    for (const f of files) {
        const text = execSync(`gh api -H "Accept: application/vnd.github.raw" "repos/${ANSWERS_REPO}/contents/${ANSWERS_PATH}/${f.name}?ref=${encodeURIComponent(ref)}"`, { encoding: "utf8", maxBuffer: 64 << 20 });
        fs.writeFileSync(path.join(tmp, f.name), text);
    }
    fs.rmSync(ANS_DIR, { recursive: true, force: true });
    fs.renameSync(tmp, ANS_DIR);
    console.log(`Saved ${files.length} full answer(s) from ${ANSWERS_REPO} (${ref}) -> private/question-bank/answers/ (git-ignored).`);
}

// ── The analysis: merge repeats, score, sort ───────────────────────────────

function loadBank() {
    const b = readJson(BANK_FILE, null);
    if (!b) die("No private/question-bank/bank.json yet. Run: node scripts/question-bank.cjs fetch");
    return b;
}
// Where a question came from, best first: R reported by a candidate or a company list, G a prep guide, P a practice question
function kindOf(item) {
    const h = String(item.hint || "");
    if (/^LeetCode/.test(h)) return "L";
    if (/^(Reported|From your Notion)/.test(h)) return "R";
    if (/^(Practice|DSA pattern|NeetCode|Study topic)/.test(h)) return "P";
    return "G";
}
const KIND_W = { R: 3, L: 3, G: 2, P: 1 };
// How recently it was asked, 0 to 1
function recencyOf(item) {
    const a = String(item.asked || "");
    if (a === "30d" || a === "3m") return 1;
    if (a === "6m") return 0.9;
    if (a === "6m+" || a === "1y") return 0.7;
    if (a === "1y+") return 0.5;
    const y = +a.slice(0, 4);
    if (y >= 2026) return 0.9;
    if (y === 2025) return 0.75;
    if (y === 2024) return 0.55;
    if (y === 2023) return 0.4;
    if (y >= 2000) return 0.25;
    return 0.3;
}
function askedLabel(item) {
    const a = String(item.asked || "");
    const w = { "30d": "last 30 days", "3m": "last 3 months", "6m": "last 6 months", "6m+": "over 6 months ago", "1y": "last year", "1y+": "over a year ago" }[a];
    if (w) return w + (item.askedAsOf ? " (list of " + item.askedAsOf + ")" : "");
    return /^\d{4}/.test(a) ? a : "";
}
// A question that cannot be practised as written
function unclear(item) {
    const t = String(item.title || "").trim();
    if (kindOf(item) === "L") return "";
    const words = t.split(/\s+/).filter((w) => /[a-z]/i.test(w));
    if (t.length < 12 || words.length < 3) return "unclear";
    if (!/[aeiou]/i.test(t)) return "unclear";
    return "";
}
const roundOf = (tag) => { const r = ROUND_ALIAS[tag] || tag; return ROUND_ORDER.includes(r) ? r : "Other"; };
// A question about the candidate, filed under a technical round in the bank: it belongs in Behavioral
const BEHAV_RE = /^(tell (me|us)\b|describe a time|give (me )?an example of a time|walk me through your (resume|background|career)|what (are|is) your (greatest|biggest|strengths?|weakness|salary)|why (do you want|should we|are you leaving)|where do you see yourself|what have you worked on|what (was|were) (your |the )?(role|past project)|how would you manage a team|explain your (roles|previous work)|what makes you unique|do you prefer working|are you comfortable working|how well do you collaborate|what kind of manager|talk about your management|how would you define work.life|anything you want to know|what is your favou?rite programming|how many years of experience|what did you do\??$|what was the one thing|what challenges have you faced|how does your current project|describe a project (that )?you have done|have you ever contributed to open)/i;
const CONCEPT_ROUNDS = new Set(["CS Fundamentals", "Linux & Networking", "Cloud", "Kubernetes", "Security", "Observability", "CI/CD & IaC"]);
const STAY = new Set(["Behavioral", "HR", "Take-home / Presentation", "Customer Scenario", "Learning"]);
const roundFor = (it) => { const r = roundOf(it.tag); return !STAY.has(r) && BEHAV_RE.test(String(it.title || "").trim()) ? "Behavioral" : r; };
// What each round is about: a question that matches its round counts for more than one filed there loosely
const TOPIC = {
    "CS Fundamentals": /\b(process|thread|memory|virtual memory|paging|deadlock|mutex|semaphore|lock|race|concurren\w*|scheduling|kernel|system call|syscall|interrupt|file system|inode|tcp|udp|dns|http|tls|ssl|ip|socket|osi|routing|index\w*|transaction|acid|isolation|normali[sz]\w*|join|sql|nosql|b-?tree|hash\w*|cap theorem|consistency|replication|sharding|cach\w*|garbage collect\w*|heap|stack|compiler|polymorphism|encryption|big o|complexity)\b/i,
    "Linux & Networking": /\b(linux|unix|kernel|process|tcp|udp|dns|dhcp|http|ip|subnet\w*|rout\w*|socket|systemd|inode|bash|shell|ssh|cpu|memory|network\w*|firewall|iptables|bgp|ospf|vlan|arp|nat|tls|osi|load average|signal|file ?system|permission|grep|awk|sed)\b/i,
    "Security": /\b(secur\w*|vulnerab\w*|xss|csrf|ssrf|sql injection|injection|auth\w*|oauth|jwt|saml|encrypt\w*|tls|certificate|hash\w*|owasp|threat|attack\w*|exploit|cve|iam|zero trust|firewall|malware|phishing|pki|secret\w*|least privilege)\b/i,
    "Troubleshooting": /\b(troubleshoot\w*|debug\w*|slow|latency|outage|errors?|fail\w*|down|high cpu|memory leak|disk|crash\w*|timeout|5\d\d|degrad\w*|unreachable|investigat\w*|root cause)\b/i,
    "CI/CD & IaC": /\b(ci|cd|ci\/cd|pipeline\w*|jenkins|github actions|gitlab|terraform|ansible|helm|deploy\w*|gitops|argo\w*|iac|infrastructure as code|cloudformation|pulumi|build\w*|release|rollback|blue.green|canary)\b/i,
    "Cloud": /\b(aws|gcp|azure|s3|ec2|vpc|iam|lambda|cloud|region|availability zone|serverless|eks|gke|aks|rds|dynamodb|cloudfront|route ?53|load balancer|autoscal\w*)\b/i,
    "Kubernetes": /\b(kubernetes|k8s|pods?|deployment|ingress|helm|kubelet|etcd|operator|crd|hpa|statefulset|daemonset|configmap|namespace|scheduler|container\w*|cni|service mesh|istio)\b/i,
    "Observability": /\b(metric\w*|logs?|logging|trac\w*|monitor\w*|alert\w*|slo|sli|sla|prometheus|grafana|opentelemetry|dashboard\w*|on.call|observab\w*|telemetry)\b/i,
    "Incident Response": /\b(incident\w*|breach\w*|compromis\w*|ransomware|forensic\w*|contain\w*|phishing|triage|post.?mortem|on.call|escalat\w*|outage)\b/i,
    "System Design": /\b(design|architect\w*|scal\w*|distributed|system)\b/i,
    "Behavioral": /\b(time (you|when)|conflict|fail\w*|mistake|disagree\w*|feedback|deadline|lead\w*|ownership|challeng\w*|proud|difficult|team\w*|yourself|why)\b/i,
};

// Clusters per section: { id, round, members[], title, url, companies, roles, kind, score, ai, ... }
// Every question in both banks, partitioned into "the same question", so a question is one
// question everywhere: once per section and with one progress id in both sections.
//  - the same text or LeetCode problem (the same id), and the same wording under another key
//    (a LeetCode problem and a candidate's report of it);
//  - in the same round, a rewording: the same words that carry the meaning, nearly the same
//    (Jaccard 0.75+), or one wording inside the other with at most 2 extra words;
//  - in different rounds, only exactly the same meaning words (at least 2), because looser
//    matching across rounds chains different questions together (an LRU cache to implement
//    and one to design for a crash);
//  - a pair recorded with "same" in review.json, whichever section it names.
// Returns Map(id -> gid), gid being the id of the component's most asked wording.
let GP = null;
function globalPartition(bank) {
    if (GP && GP.bank === bank) return GP.map;
    const review = loadReview();
    const byKey = new Map();
    for (const st of [bank.company, bank.ai]) for (const it of (st && st.items) || []) {
        if (!String(it.title || "").trim()) continue;
        const k = keyOf(it);
        if (!byKey.has(k)) byKey.set(k, { key: k, id: hash(k), n: 0, title: String(it.title), rc: {} });
        const g = byKey.get(k);
        g.n++;
        const r = roundFor(it);
        g.rc[r] = (g.rc[r] || 0) + 1;
    }
    const groups = [...byKey.values()];
    groups.forEach((g) => {
        g.round = Object.keys(g.rc).sort((a, b) => g.rc[b] - g.rc[a] || ROUND_ORDER.indexOf(a) - ROUND_ORDER.indexOf(b))[0];
        const moved = (review.round || {})["main:" + g.id] || (review.round || {})["ai:" + g.id];
        if (moved && ROUND_ORDER.includes(moved)) g.round = moved;
        g.core = g.key.startsWith("lc:") ? [] : coreOf(g.title);
        g.sig = g.core.length >= 2 ? g.core.slice().sort().join(" ") : "";
    });
    const parent = groups.map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    // In the same round: rewordings
    const byRound = new Map();
    groups.forEach((g, i) => { if (g.core.length) { if (!byRound.has(g.round)) byRound.set(g.round, []); byRound.get(g.round).push(i); } });
    for (const idx of byRound.values()) {
        const df = new Map(), inv = new Map();
        idx.forEach((i) => groups[i].core.forEach((t) => { df.set(t, (df.get(t) || 0) + 1); if (!inv.has(t)) inv.set(t, []); inv.get(t).push(i); }));
        for (const i of idx) {
            const A = groups[i].core;
            const rare = A.slice().sort((a, b) => df.get(a) - df.get(b) || (a < b ? -1 : 1))[0];
            const aset = new Set(A);
            for (const j of inv.get(rare)) {
                if (j <= i || find(i) === find(j)) continue;
                const B = groups[j].core;
                let inter = 0;
                B.forEach((t) => { if (aset.has(t)) inter++; });
                const small = Math.min(A.length, B.length), big = Math.max(A.length, B.length);
                const jac = inter / (A.length + B.length - inter);
                if (A.length === 1 || B.length === 1) { if (jac === 1) parent[find(i)] = find(j); continue; }
                if (jac >= 0.75 || (inter === small && small >= 2 && big - small <= 2 && small / big >= 0.5)) parent[find(i)] = find(j);
            }
        }
    }
    // The same wording, whatever its key: a LeetCode problem and a candidate's report of it
    const byText = new Map();
    groups.forEach((g, i) => { const t = normText(g.title); if (!t) return; if (byText.has(t)) parent[find(i)] = find(byText.get(t)); else byText.set(t, i); });
    // Across rounds: exactly the same meaning words
    const bySig = new Map();
    groups.forEach((g, i) => { if (!g.sig) return; if (bySig.has(g.sig)) parent[find(i)] = find(bySig.get(g.sig)); else bySig.set(g.sig, i); });
    // Pairs found by reading hold in both sections, whichever section they were recorded in
    const at = new Map(groups.map((g, i) => [g.id, i]));
    for (const [a, b] of Object.entries(review.same || {})) {
        const ia = a.split(":")[1], ib = b.split(":")[1];
        if (at.has(ia) && at.has(ib)) parent[find(at.get(ia))] = find(at.get(ib));
    }
    const comp = new Map();
    groups.forEach((g, i) => { const r = find(i); if (!comp.has(r)) comp.set(r, []); comp.get(r).push(g); });
    const map = new Map();
    for (const gs of comp.values()) {
        const best = gs.slice().sort((a, b) => b.n - a.n || Math.min(220, b.title.length) - Math.min(220, a.title.length) || (a.id < b.id ? -1 : 1))[0];
        gs.forEach((g) => map.set(g.id, best.id));
    }
    GP = { bank, map };
    return map;
}

let REVIEW = null;
function analyse(bank, section) {
    REVIEW = loadReview();
    const items = [];
    const take = (state, src) => {
        const co = new Map((state.lists || []).map((l) => [l.id, String(l.title || "").trim()]));
        for (const it of state.items || []) items.push({ it, company: co.get(it.listId) || "", src });
    };
    if (section === "main") take(bank.company, "c");
    else {
        take(bank.ai, "a");
        for (const x of (bank.company.items || [])) {
            if (AI_ROLES.has(x.role) || (x.alsoRoles || []).some((r) => AI_ROLES.has(r)) || AI_RE.test(x.title || "")) items.push({ it: x, company: "", src: "c" });
        }
        const co = new Map((bank.company.lists || []).map((l) => [l.id, String(l.title || "").trim()]));
        items.forEach((x) => { if (x.src === "c") x.company = co.get(x.it.listId) || ""; });
    }
    // 1. The same text (or the same LeetCode problem) is one question, whatever the company
    const byKey = new Map();
    for (const x of items) {
        if (!String(x.it.title || "").trim()) continue;
        const k = keyOf(x.it);
        if (!byKey.has(k)) byKey.set(k, { key: k, id: hash(k), xs: [] });
        byKey.get(k).xs.push(x);
    }
    const groups = [...byKey.values()];
    groups.forEach((g) => {
        const rc = {};
        g.xs.forEach((x) => { const r = roundFor(x.it); rc[r] = (rc[r] || 0) + 1; });
        g.round = Object.keys(rc).sort((a, b) => rc[b] - rc[a] || ROUND_ORDER.indexOf(a) - ROUND_ORDER.indexOf(b))[0];
        const moved = (REVIEW.round || {})[section + ":" + g.id];
        if (moved && ROUND_ORDER.includes(moved)) g.round = moved;
        g.tokens = tokensOf(g.xs[0].it.title);
    });
    // 2. Reworded repeats, and repeats across rounds and across the two sections, come from one
    //    partition of every question in both banks (globalPartition), so a question is one
    //    question everywhere: once per section, and with one progress id (pid) in both sections
    const gp = globalPartition(bank);
    const parent = groups.map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const firstOf = new Map();
    groups.forEach((g, i) => {
        g.gid = gp.get(g.id) || g.id;
        if (firstOf.has(g.gid)) parent[find(i)] = find(firstOf.get(g.gid)); else firstOf.set(g.gid, i);
    });
    const clusters = new Map();
    groups.forEach((g, i) => { const p = find(i); if (!clusters.has(p)) clusters.set(p, []); clusters.get(p).push(g); });
    // 3. One record per cluster, scored
    const out = [];
    for (const gs of clusters.values()) {
        const xs = gs.flatMap((g) => g.xs);
        const companies = [...new Set(xs.map((x) => x.company).filter(Boolean))].sort((a, b) => a.localeCompare(b));
        const roles = [...new Set(xs.flatMap((x) => [x.it.role].concat(x.it.alsoRoles || [])).filter(Boolean))].sort();
        const kinds = xs.map((x) => kindOf(x.it));
        const kind = ["R", "L", "G", "P"].find((k) => kinds.includes(k));
        const lc = xs.filter((x) => kindOf(x.it) === "L");
        const askedBy = Math.max(0, ...xs.map((x) => +x.it.askedBy || 0));
        const freq = lc.length ? Math.max(...lc.map((x) => +x.it.freq || 0)) : 0;
        const best = xs.slice().sort((a, b) => recencyOf(b.it) - recencyOf(a.it))[0];
        const rec = recencyOf(best.it);
        const must = xs.some((x) => Array.isArray(x.it.must) && x.it.must.length);
        const mine = xs.some((x) => /^From your Notion/.test(x.it.hint || ""));
        // The title shown: the version asked by most companies, then the clearest (longest under 220 characters)
        const canon = gs.slice().sort((a, b) => b.xs.length - a.xs.length || Math.min(220, b.xs[0].it.title.length) - Math.min(220, a.xs[0].it.title.length) || (a.id < b.id ? -1 : 1))[0];
        const t0 = canon.xs[0].it;
        const n = Math.max(companies.length, askedBy);
        const round = canon.round;
        const ai = AI_RE.test(xs.map((x) => x.it.title).join(" "));
        const onTopic = TOPIC[round] ? TOPIC[round].test(t0.title) : false;
        // Knowledge rounds want questions you answer by explaining, not build tasks filed there
        const concept = CONCEPT_ROUNDS.has(round) ? (/^(what|explain|difference|how (does|do|is|are)|why|compare|define|describe|walk me through how)\b/i.test(t0.title) ? 1 : /^(implement|build|write|code|create|design)\b/i.test(t0.title) || (!/\?$/.test(t0.title) && t0.title.split(/\s+/).length >= 6) ? -1.5 : 0) : 0;
        const score = 3 * Math.log2(1 + n) + KIND_W[kind] + 2 * rec + 1.5 * (freq / 100) + (must ? 1.5 : 0) + (mine ? 2 : 0) + (onTopic ? 2 : 0) + concept;
        const urls = [...new Set(xs.map((x) => String(x.it.sourceUrl || "")).filter((u) => /^https:\/\/[^\s<>"]+$/.test(u)))];
        const lcUrl = urls.find((u) => /leetcode\.com\/problems\//.test(u));
        out.push({
            id: canon.id, pid: canon.gid, ids: gs.map((g) => g.id), round, title: t0.title.trim(), kind, n, companies, roles,
            asked: askedLabel(best.it), freq, diff: (xs.find((x) => x.it.difficulty) || { it: {} }).it.difficulty || "",
            url: lcUrl || urls[0] || "", sources: urls.length, ai, score: Math.round(score * 1000) / 1000,
            unclear: xs.every((x) => unclear(x.it)) ? "unclear" : "",
        });
    }
    return out;
}

// Order within a round: AI questions first where the section or round asks for it, then the score
function rankRound(list, section, round) {
    const aiFirst = section === "ai" || AI_FIRST_MAIN.has(round);
    return list.slice().sort((a, b) => (aiFirst ? (b.ai ? 1 : 0) - (a.ai ? 1 : 0) : 0) || b.score - a.score || (a.id < b.id ? -1 : 1));
}

// ── The ledger ──────────────────────────────────────────────────────────────
// sections.<main|ai>.<id> = [status, round, month first seen or added, reason, of]
//   status: "added" (on the page), "removed" (was added, taken out: reason says why),
//           "left" (not added: reason below-cut | unclear | removed-by-review), "repeat" (another wording of <of>)

function loadLedger() {
    const l = readJson(LEDGER_FILE, null);
    if (l) return l;
    return { v: 1, note: "Every interview question the question bank has seen, by id. See QUESTION-BANK.md. Ids are the first 10 hex characters of sha256 of the question's normalised text (keyOf in scripts/question-bank.cjs). Each entry: [status, round, month first seen or added, reason, id it repeats]. status: added (reason \"role\" = a role pick, shown when that role is picked), removed, left (reason below-cut, unclear or removed-by-review), repeat. An added entry may have a 6th field: its progress id, shared by the same question in the other section.", runs: [], sections: { main: {}, ai: {} } };
}
// One line per question, so a diff shows exactly what changed
function saveLedger(l) {
    const lines = ["{", `  "v": ${l.v},`, `  "note": ${JSON.stringify(l.note)},`, `  "runs": ${JSON.stringify(l.runs, null, 2).replace(/\n/g, "\n  ")},`, '  "sections": {'];
    const secs = Object.keys(l.sections);
    secs.forEach((s, si) => {
        const ids = Object.keys(l.sections[s]).sort((a, b) => { const x = l.sections[s][a], y = l.sections[s][b]; return (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0) || (a < b ? -1 : 1); });
        lines.push(`    ${JSON.stringify(s)}: {`);
        ids.forEach((id, i) => lines.push(`      ${JSON.stringify(id)}: ${JSON.stringify(l.sections[s][id])}${i < ids.length - 1 ? "," : ""}`));
        lines.push(`    }${si < secs.length - 1 ? "," : ""}`);
    });
    lines.push("  }", "}");
    fs.mkdirSync(path.dirname(LEDGER_FILE), { recursive: true });
    fs.writeFileSync(LEDGER_FILE, lines.join("\n") + "\n");
}
// Review decisions (ids only): { exclude: { "<section>:<id>": "reason" } }
const loadReview = () => Object.assign({ note: "Decisions made by reading the lists, by section and id. exclude: taken out, with the reason. same: a wording that repeats another question (merged into it). round: a question moved to another round. Read by update, review and build.", exclude: {}, same: {}, round: {} }, readJson(REVIEW_FILE, {}));
const saveReview = (r) => { fs.mkdirSync(path.dirname(REVIEW_FILE), { recursive: true }); fs.writeFileSync(REVIEW_FILE, JSON.stringify(r, null, 2) + "\n"); };

// The ledger entry a cluster belongs to: an id of it that was added (or removed) before, else its own id
function entryOf(c, led) {
    for (const id of [c.id].concat(c.ids)) { const e = led[id]; if (e && (e[0] === "added" || e[0] === "removed")) return id; }
    for (const id of c.ids) { const e = led[id]; if (e && e[0] === "repeat" && e[4] && led[e[4]] && ["added", "removed"].includes(led[e[4]][0])) return e[4]; }
    return null;
}

function updateCmd() {
    const bank = loadBank();
    const led = loadLedger();
    const review = loadReview();
    const month = opt("month", today().slice(0, 7));
    const first = !led.runs.length;
    // --more N: add up to N more questions to every round (or only --round "<name>"), the next best ones not on the page yet
    const more = opt("more") ? Math.max(0, Math.min(100, parseInt(opt("more"), 10) || 0)) : 0;
    if (opt("more") && !more) die("--more needs a number from 1 to 100");
    const onlyRound = opt("round") || "";
    if (onlyRound && !ROUND_ORDER.includes(onlyRound)) die(`No round "${onlyRound}". Rounds: ${ROUND_ORDER.join(", ")}`);
    const run = { month, date: today(), source: bank.from, first, sections: {} };
    if (more) run.more = onlyRound ? more + " in " + onlyRound : more;
    for (const section of ["main", "ai"]) {
        const L = led.sections[section] || (led.sections[section] = {});
        const clusters = analyse(bank, section);
        const stat = { added: 0, repeats: 0, left: 0, rounds: {} };
        const rounds = new Map();
        clusters.forEach((c) => { if (!rounds.has(c.round)) rounds.set(c.round, []); rounds.get(c.round).push(c); });
        for (const [round, list] of rounds) {
            const ranked = rankRound(list, section, round);
            let rank = 0, newHere = 0;
            const bump = more && (!onlyRound || onlyRound === round);
            // with --more, this round may grow by that many past what it has now; otherwise the usual cut and monthly cap
            const have = ranked.filter((c) => { const o = entryOf(c, L); return o && L[o][0] === "added" && L[o][3] !== "role"; }).length;
            const cut = bump ? have + more : more ? have : PER_ROUND, cap = bump ? more : more ? 0 : MONTHLY_CAP;
            const rs = { added: 0, total: 0 };
            for (const c of ranked) {
                const owner = entryOf(c, L);
                const excluded = review.exclude[section + ":" + (owner || c.id)];
                // every other wording of this question is a repeat of its entry
                const main = owner || c.id;
                c.ids.forEach((id) => { if (id !== main && (!L[id] || L[id][0] === "left" || L[id][0] === "added")) { if (!L[id]) stat.repeats++; L[id] = ["repeat", round, L[id] ? L[id][2] : month, "", main]; } });
                if (owner) {
                    if (L[owner][0] === "added" && excluded) L[owner] = ["removed", L[owner][1], L[owner][2], excluded];
                    else if (L[owner][0] === "added" && L[owner][3] === "role") { if (rank < PER_ROUND) { L[owner][3] = ""; rank++; rs.added++; } }
                    else if (L[owner][0] === "added") { rank++; rs.added++; }
                    rs.total++;
                    continue;
                }
                rs.total++;
                const seen = L[main] ? L[main][2] : month;
                let reason = "";
                if (excluded) reason = "removed-by-review";
                else if (c.unclear) reason = "unclear";
                else if (rank >= Math.max(cut, more ? 0 : PER_ROUND) || (more && !bump)) reason = "below-cut";
                else if ((!first || more) && newHere >= cap) reason = "below-cut";
                if (reason) { L[main] = ["left", round, seen, reason]; if (!seen || seen === month) stat.left++; continue; }
                L[main] = ["added", round, month, ""];
                rank++; newHere++; rs.added++; stat.added++;
                rs.new = (rs.new || 0) + 1;
            }
            // Role picks: a role's own best questions in this round, so picking a
            // role shows a full list even when few of them made the round's top 100
            const roleHave = {}, roleNew = {};
            let picksNew = 0;
            for (const c of ranked) {
                const owner = entryOf(c, L);
                const e = owner ? L[owner] : null;
                if (e && e[0] === "added") { c.roles.forEach((r) => { roleHave[r] = (roleHave[r] || 0) + 1; }); continue; }
                if (e || review.exclude[section + ":" + c.id] || c.unclear) continue;
                if (more && !bump) continue; // --more for one round leaves the others as they are
                const want = c.roles.filter((r) => (roleHave[r] || 0) < PER_ROLE && (first || (roleNew[r] || 0) < MONTHLY_CAP));
                if (!want.length) continue;
                const seen = L[c.id] ? L[c.id][2] : month;
                L[c.id] = ["added", round, L[c.id] && L[c.id][0] === "left" ? month : seen, "role"];
                c.roles.forEach((r) => { roleHave[r] = (roleHave[r] || 0) + 1; });
                want.forEach((r) => { roleNew[r] = (roleNew[r] || 0) + 1; });
                picksNew++; stat.added++;
            }
            rs.picks = picksNew;
            stat.rounds[round] = rs;
        }
        // The progress id of each question on the page, when it differs from its id here:
        // the same question in the other section or another round has the same one
        for (const c of clusters) {
            const o = entryOf(c, L);
            if (!o || L[o][0] !== "added") continue;
            const e = L[o];
            if (c.pid && c.pid !== o) { while (e.length < 5) e.push(""); e[5] = c.pid; } else if (e.length > 5) e.length = 5;
        }
        run.sections[section] = { added: stat.added, newRepeats: stat.repeats };
        console.log(`\n${section === "main" ? "All rounds" : "AI engineer"}: ${stat.added} new question(s) added this run.`);
        (section === "ai" ? AI_ROUND_ORDER : ROUND_ORDER).forEach((r) => { const s = stat.rounds[r]; if (s) console.log(`  ${r.padEnd(26)} top ${String(s.added).padStart(4)}   new now ${String(s.new || 0).padStart(3)}   role picks added ${String(s.picks || 0).padStart(4)}   of ${s.total} distinct`); });
    }
    if (flag("dry-run")) { console.log("\n--dry-run: the ledger was not changed."); return; }
    led.runs.push(run);
    saveLedger(led);
    console.log(`\nLedger saved: question-bank/ledger.json. Next: node scripts/question-bank.cjs review, read it, then build.`);
}

// ── review / find / drop / status ───────────────────────────────────────────

function reviewCmd() {
    ensurePrivate();
    const bank = loadBank(), led = loadLedger();
    const lines = ["# Question bank review", "", `Bank: ${bank.from}. Every question on the page, by section and round, best first. To take one out: node scripts/question-bank.cjs drop <section>:<id> --reason "<why>"`, ""];
    for (const section of ["main", "ai"]) {
        const L = led.sections[section] || {};
        const clusters = analyse(bank, section);
        lines.push(`## ${section === "main" ? "All rounds" : "AI engineer"} (${section})`, "");
        for (const round of section === "ai" ? AI_ROUND_ORDER : ROUND_ORDER) {
            const list = rankRound(clusters.filter((c) => c.round === round), section, round).filter((c) => { const o = entryOf(c, L); return o && L[o][0] === "added"; });
            if (!list.length) continue;
            lines.push(`### ${round} (${list.length})`, "");
            list.forEach((c, i) => lines.push(`${i + 1}. \`${section}:${entryOf(c, L)}\` ${c.title.replace(/\s+/g, " ")}  [${c.kind}, ${c.n} co, ${c.ai ? "AI, " : ""}${c.score}]`));
            lines.push("");
        }
    }
    const f = path.join(privDir, "review.md");
    fs.writeFileSync(f, lines.join("\n"));
    console.log("Wrote private/question-bank/review.md (git-ignored).");
}
function findCmd() {
    const q = args.slice(1).filter((a) => !a.startsWith("--")).join(" ");
    if (!q) die('Usage: find "<words of the question>" | <id> | <link>');
    const led = loadLedger(), bank = loadBank();
    // a link (#q=<id>, #a=<id> or #a=<section>/<id>) or a bare 10-character id finds that question by id
    const idm = q.trim().match(/(?:#[qa]=(?:[a-z0-9-]+\/)?|^)([0-9a-f]{10})\s*$/);
    const want = idm ? [] : tokensOf(q);
    for (const section of ["main", "ai"]) {
        const L = led.sections[section] || {};
        for (const c of analyse(bank, section)) {
            if (idm) { const o0 = entryOf(c, L) || c.id; if (o0 !== idm[1] && c.pid !== idm[1] && !(c.ids || []).includes(idm[1])) continue; }
            const toks = new Set(c.tokens || tokensOf(c.title));
            if (!want.every((w) => toks.has(w))) continue;
            const o = entryOf(c, L) || c.id;
            const e = L[o];
            console.log(`${section}:${o}  ${e ? e.join(" | ") : "not in the ledger yet"}  ${c.title}`);
        }
    }
}
function dropCmd() {
    const target = args[1] || "";
    const m = target.match(/^(main|ai):([0-9a-f]{10})$/);
    if (!m) die('Usage: drop <main|ai>:<id> --reason "<why>"   (ids are in review.md or from find)');
    const reason = opt("reason") || "taken out by hand";
    const review = loadReview(), led = loadLedger();
    review.exclude[target] = reason;
    saveReview(review);
    const L = led.sections[m[1]];
    if (L && L[m[2]]) { const e = L[m[2]]; L[m[2]] = [e[0] === "added" ? "removed" : "left", e[1], e[2], e[0] === "added" ? reason : "removed-by-review"]; saveLedger(led); }
    console.log(`${target} is out, and stays out on later updates. Build again to update the page.`);
}
function sameCmd() {
    const a = args[1] || "", b = args[2] || "";
    const re = /^(main|ai):[0-9a-f]{10}$/;
    if (!re.test(a) || !re.test(b)) die("Usage: same <section>:<id> <section>:<id it repeats>   (it holds in both sections)");
    const review = loadReview();
    review.same[a] = b;
    saveReview(review);
    console.log(`${a} is now a repeat of ${b}. Run update (it records the repeat), then build.`);
}
function moveCmd() {
    const a = args[1] || "", r = args.slice(2).filter((x) => !x.startsWith("--")).join(" ");
    if (!/^(main|ai):[0-9a-f]{10}$/.test(a) || !ROUND_ORDER.includes(r)) die('Usage: move <section>:<id> "<round>"   rounds: ' + ROUND_ORDER.join(", "));
    const review = loadReview();
    review.round[a] = r;
    saveReview(review);
    const led = loadLedger(), [sec, id] = a.split(":");
    if (led.sections[sec] && led.sections[sec][id]) { led.sections[sec][id][1] = r; saveLedger(led); }
    console.log(`${a} now belongs to ${r}. Build again to update the page.`);
}
function statusCmd() {
    const led = loadLedger();
    for (const section of Object.keys(led.sections)) {
        const L = led.sections[section];
        const by = {};
        Object.values(L).forEach((e) => { const r = (by[e[1]] = by[e[1]] || { added: 0, role: 0, removed: 0, left: 0, repeat: 0 }); if (e[0] === "left") r.left++; else if (e[0] === "added" && e[3] === "role") r.role++; else r[e[0]]++; });
        console.log(`\n${section === "main" ? "All rounds" : "AI engineer"}`);
        (section === "ai" ? AI_ROUND_ORDER : ROUND_ORDER).forEach((r) => { const s = by[r]; if (s) console.log(`  ${r.padEnd(26)} top ${String(s.added).padStart(4)}  role picks ${String(s.role).padStart(4)}  removed ${String(s.removed).padStart(3)}  not added ${String(s.left).padStart(5)}  repeats ${String(s.repeat).padStart(4)}`); });
    }
    console.log("\nRuns:");
    led.runs.forEach((r) => console.log(`  ${r.month}  ${r.date}  ${r.source}  added ${Object.entries(r.sections).map(([k, v]) => k + " " + v.added).join(", ")}`));
}

// ── build: the locked page ─────────────────────────────────────────────────

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/%/g, "&#37;");
const unsafeJson = new RegExp("[<" + String.fromCharCode(0x2028, 0x2029) + "]", "g");
const jsonTag = (o) => JSON.stringify(o).replace(unsafeJson, (c) => String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
const deriveKey = (password, salt) => crypto.pbkdf2Sync(Buffer.from(password, "utf8"), salt, ROUNDS, 32, "sha256");
function decrypt(p, key) {
    const ct = Buffer.from(p.ct, "base64");
    const dc = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(p.iv, "base64"));
    dc.setAuthTag(ct.subarray(ct.length - 16));
    return Buffer.concat([dc.update(ct.subarray(0, ct.length - 16)), dc.final()]).toString("utf8");
}
function encrypt(html, key, salt) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([cipher.update(html, "utf8"), cipher.final(), cipher.getAuthTag()]);
    const p = { v: 1, i: ROUNDS, s: salt.toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64") };
    if (decrypt(p, key) !== html) die("Self-test failed: the encrypted page does not decrypt back. Nothing was written.");
    return JSON.stringify(p);
}
// The same public shell as protect.cjs pages (keep the two in step)
function pageHtml(payload) {
    return `<% meta("../../meta.json") %><% meta() %><% url = url + "/locked/questions/"; %>
<%= render("../../_partials/header.html", { title, description, url, noindex: true, extras: true, locked: true }) %>

<article class="locked locked--wide" data-locked>
<header class="page-header">
<p class="eyebrow">Protected</p>
<h1 class="page-title">${esc("Question bank")}</h1>
</header>
<form class="locked__form" data-locked-form autocomplete="off">
<label for="locked-pw">Password</label>
<div class="locked__row"><input id="locked-pw" type="password" required autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn btn-primary" type="submit">Unlock</button></div>
<p class="locked__error" data-locked-error role="alert" hidden></p>
</form>
<noscript><p>This page needs JavaScript to unlock.</p></noscript>
<div class="prose locked__content" data-locked-content tabindex="-1" hidden></div>
<p class="locked__lock" data-locked-lock hidden><button class="btn btn-ghost" type="button">Lock again</button></p>
<script type="application/json" data-locked-payload>${payload}</script>
</article>

<%= render("../../_partials/footer.html", { locked: true }) %>
`;
}
// The library's key: the password must open the library page (src/locked/index.html)
function libraryKey(password) {
    const lib = path.join(lockedDir, "index.html");
    const m = fs.existsSync(lib) && fs.readFileSync(lib, "utf8").match(/data-locked-payload>([^<]*)</);
    let p = null;
    try { p = m && JSON.parse(m[1]); } catch (e) { p = null; }
    if (!p || !p.s) die("No library page at src/locked/index.html to take the key from.");
    const salt = Buffer.from(p.s, "base64");
    if (flag("test-key") && !opt("out")) die("--test-key only writes to a test folder: add --out <folder>.");
    // As written first; then without spaces or line breaks at either end (pasted into a GitHub secret, for instance)
    const tries = [password].concat(password.trim() !== password ? [password.trim()] : []);
    for (const pw of tries) {
        const key = deriveKey(pw, salt);
        try { decrypt(p, key); return { key, salt }; } catch (e) { if (flag("test-key")) return { key, salt }; }
    }
    die("That password does not open the library. Use the library's password file (private/courses.password.txt).");
}
// The page's data: every added question with what the page shows
// The NeetCode books' problems, from their folder names (public anyway): "004-two-sum" in src/locked/neetcode-250 is
// LeetCode's two-sum. A coding question that is one of them opens that page, so code and progress stay in one place.
function neetcodeLinks() {
    const base = lockedDir, map = new Map();
    let books = [];
    try { books = fs.readdirSync(base).filter((b) => /^neetcode[a-z0-9-]*$/.test(b)).sort(); } catch (e) { return map; }
    for (const b of books) {
        let dirs = [];
        try { dirs = fs.readdirSync(path.join(base, b), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(); } catch (e) { continue; }
        for (const d of dirs) { const m = d.match(/^\d+-([a-z0-9-]+)$/); if (m && !map.has(m[1])) map.set(m[1], "/locked/" + b + "/" + d + "/"); }
    }
    return map;
}
const lcSlugOf = (u) => (String(u || "").match(/^https:\/\/(?:www\.)?leetcode\.com\/problems\/([a-z0-9-]+)/) || [])[1] || "";
function pageData(bank, led) {
    const NC = neetcodeLinks();
    // A LeetCode link names the problem in any round; a title alone only in Coding ("Design Twitter" is also a system design question)
    const ncOf = (c, round) => NC.get(lcSlugOf(c.url)) || (round === "Coding" ? NC.get(String(c.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")) : "") || undefined;
    const month = led.runs.length ? led.runs[led.runs.length - 1].month : "";
    const data = { v: 1, built: today(), month, source: bank.from, rounds: ROUND_ORDER, aiRounds: AI_ROUND_ORDER, sections: {}, left: {}, next: {}, runs: led.runs.map((r) => ({ m: r.month, d: r.date, src: r.source, a: Object.fromEntries(Object.entries(r.sections).map(([k, v]) => [k, v.added])) })), missing: {} };
    for (const section of ["main", "ai"]) {
        const L = led.sections[section] || {};
        const clusters = analyse(bank, section);
        const qs = [], left = {}, next = {}, hit = new Set();
        const roundsHere = new Map();
        clusters.forEach((c) => { if (!roundsHere.has(c.round)) roundsHere.set(c.round, []); roundsHere.get(c.round).push(c); });
        for (const [round, list] of roundsHere) {
            const ranked = rankRound(list, section, round);
            let rank = 0, pos = 0;
            const lf = left[round] = { "below-cut": 0, unclear: 0, removed: 0, repeat: 0 };
            const nx = next[round] = [];
            for (const c of ranked) {
                const o = entryOf(c, L);
                c.ids.forEach((id) => { if (L[id] && L[id][0] === "repeat") lf.repeat++; });
                if (o && L[o][0] === "added") {
                    if (hit.has(o)) continue; // two clusters for one entry: the first (best) stands
                    hit.add(o);
                    const pick = L[o][3] === "role";
                    if (!pick) rank++;
                    pos++;
                    const co = c.companies.filter((x) => !/^\u2605/.test(x)); // "★ Practice: ..." is not a company
                    qs.push({ i: o, t: c.title, r: round, k: c.kind, n: co.length ? Math.max(c.n, co.length) : 0, co: co.slice(0, 80), ro: c.roles, a: c.asked, f: c.freq, d: c.diff, u: c.url, ai: c.ai ? 1 : 0, m: L[o][2], o: pick ? 0 : rank, p: pos, x: pick ? 1 : 0,
                        g: c.pid !== o ? c.pid : undefined, // progress id, the same in both sections
                        nc: ncOf(c, round), // the NeetCode book's page for this problem
                        al: (() => { const a = c.ids.filter((x) => x !== o && x !== c.pid).slice(0, 20); return a.length ? a : undefined; })() }); // older ids a mark may be under
                } else if (o && L[o][0] === "removed") lf.removed++;
                else {
                    const e = L[c.id];
                    const why = e && e[0] === "left" ? e[3] : "below-cut";
                    if (why === "unclear") lf.unclear++;
                    else if (why === "removed-by-review") lf.removed++;
                    else { lf["below-cut"]++; if (nx.length < 20) nx.push({ t: c.title, n: c.n, k: c.kind, ai: c.ai ? 1 : 0 }); }
                }
            }
        }
        data.sections[section] = qs;
        data.left[section] = left;
        data.next[section] = next;
        const lost = Object.entries(L).filter(([id, e]) => e[0] === "added" && !hit.has(id)).length;
        if (lost) { data.missing[section] = lost; console.warn(`Note: ${lost} added question(s) in ${section} are no longer in the bank; they are not on the page.`); }
    }
    return data;
}
// ── Full answers ────────────────────────────────────────────────────────────
const loadAnswerLog = () => Object.assign({ note: "Questions that have a full answer, by progress id: [round, date the answer was last changed, hash of its file]. The answers themselves are in the private meganotes repository (" + ANSWERS_PATH + "/<id>.md), never here. Read by build: an answer listed here must be there.", answers: {} }, readJson(ANSWERS_FILE, {}));
const fileHash = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 12);
const answerFiles = (dir) => { try { return fs.readdirSync(dir).filter((f) => /^[0-9a-f]{10}\.md$/.test(f)).sort().map((f) => path.join(dir, f)); } catch (e) { return []; } };
// Every progress id the ledger knows, so an answer is filed under a question that exists
function knownIds(led) {
    const ids = new Set();
    for (const sec of Object.values(led.sections || {})) for (const [id, e] of Object.entries(sec)) { if (e[0] === "added") { ids.add(id); if (e[5]) ids.add(e[5]); } }
    return ids;
}
function answersCmd() {
    const dir = path.resolve(opt("from") || ANS_DIR);
    const files = answerFiles(dir);
    if (!files.length) die("No answer files (<id>.md) in " + dir);
    const { renderFile } = require("./qb-answers.cjs");
    const log = loadAnswerLog(), known = knownIds(loadLedger());
    let n = 0;
    for (const f of files) {
        const a = renderFile(f, root); // throws with the file name when something is wrong
        if (!known.has(a.id)) die(path.basename(f) + ": no question in the ledger has this id. Use the progress id from `find`.");
        const h = fileHash(f), was = log.answers[a.id];
        if (!was || was[2] !== h) { log.answers[a.id] = [a.r, a.u || today(), h]; n++; }
        console.log(`${a.id}  ${was ? (was[2] === h ? "same " : "changed") : "new  "}  ${a.r}: ${a.s.length} sections, ${a.d || 0} diagram(s)`);
    }
    fs.mkdirSync(path.dirname(ANSWERS_FILE), { recursive: true });
    fs.writeFileSync(ANSWERS_FILE, JSON.stringify(log, null, 2) + "\n");
    console.log(`${files.length} answer file(s) checked, ${n} new or changed -> question-bank/answers.json (${Object.keys(log.answers).length} in all).`);
}
// The answers for the page. An answer the record lists but this computer does not have stops the build,
// so a page is never locked without answers it had before.
function pageAnswers() {
    const dir = path.resolve(opt("answers") || ANS_DIR);
    const log = loadAnswerLog(), files = answerFiles(dir), have = new Set(files.map((f) => path.basename(f, ".md")));
    const missing = Object.keys(log.answers).filter((id) => !have.has(id));
    if (missing.length) die(`${missing.length} full answer(s) listed in question-bank/answers.json are not in ${path.relative(root, dir) || dir}. Run: node scripts/question-bank.cjs fetch`);
    if (!files.length) return {};
    const { renderFile } = require("./qb-answers.cjs");
    const out = {};
    for (const f of files) {
        const a = renderFile(f, root);
        if (!log.answers[a.id]) console.warn(`Note: ${path.basename(f)} is not in question-bank/answers.json yet (run: node scripts/question-bank.cjs answers).`);
        out[a.id] = a;
    }
    return out;
}

// Does the locked page at file already hold data (apart from the build date and the backup's name)?
function sameAsPage(file, data, key) {
    try {
        const m = fs.readFileSync(file, "utf8").match(/data-locked-payload>([^<]*)</);
        const html = decrypt(JSON.parse(m[1]), key);
        const a = html.indexOf("data-qbank>"), b = html.indexOf("</script>", a);
        const old = JSON.parse(html.slice(a + "data-qbank>".length, b));
        const strip = (o) => JSON.stringify(Object.assign({}, o, { built: 0, source: 0 }));
        return strip(old) === strip(data);
    } catch (e) { return false; }
}
async function buildCmd() {
    const bank = loadBank(), led = loadLedger();
    if (!led.runs.length) die("The ledger is empty. Run update first.");
    const pwFile = opt("password-file");
    if (!pwFile) die("Usage: build --password-file private/courses.password.txt");
    if (!fs.existsSync(pwFile)) die("Password file not found: " + pwFile);
    let password = fs.readFileSync(pwFile, "utf8").replace(/^﻿/, "").replace(/\r?\n$/, "").normalize("NFC");
    const { key, salt } = libraryKey(password);
    password = null;
    const data = pageData(bank, led);
    data.answers = pageAnswers();
    const html = `<script type="application/json" data-qbank>${jsonTag(data)}</script>\n<p data-library-fallback>Loading the question bank...</p>`;
    const outDir = opt("out") ? path.resolve(opt("out")) : PAGE_DIR;
    // --skip-unchanged (used by the GitHub workflow): leave the page alone when it already holds the same
    // questions and answers. Each lock uses a fresh iv, so without this every run would make a new commit.
    // The build date and the backup's name change every day and are not compared.
    if (flag("skip-unchanged") && sameAsPage(path.join(outDir, "index.html"), data, key)) {
        console.log("Question bank: the locked page already holds these questions and answers. Nothing written.");
        return;
    }
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "meta.json"), JSON.stringify({ title: "Question bank - Araharan Loganayagam", description: "A password-protected page." }, null, 4) + "\n");
    fs.writeFileSync(path.join(outDir, "index.html"), pageHtml(encrypt(html, key, salt)));
    const n = (s) => data.sections[s].length;
    console.log(`Question bank: ${n("main")} questions in All rounds, ${n("ai")} in AI engineer, ${Object.keys(data.answers).length} full answers, ${(html.length / 1048576).toFixed(1)} MB -> /locked/questions/`);
    console.log("Next, one command per line (Windows PowerShell does not accept &&):");
    console.log("  git add src/locked/questions question-bank");
    console.log('  git commit -m "Question bank: lock this month\'s page"');
    console.log("  git push");
}

// A page to look at one full answer before it goes live, without the password: the answer as the real page draws it,
// with the site's built CSS and src/qbank.js inlined, and buttons for light and dark. Needs a built site (blargh --in src
// --out html) for the CSS. Writes private/question-bank/preview/<id>.page.html (git-ignored: it holds answer text).
//   node scripts/question-bank.cjs preview <id> [--site html] [--out file]
function previewCmd() {
    const id = process.argv[3];
    if (!/^[0-9a-f]{10}$/.test(id || "")) die("Usage: preview <10-character progress id> [--site html] [--out file]");
    const site = path.resolve(opt("site") || path.join(root, "html"));
    const css = ["style.css", "extras.css"].map((f) => path.join(site, f));
    css.forEach((f) => { if (!fs.existsSync(f)) die("No " + f + ". Build the site first: blargh --in src --out html"); });
    const bank = loadBank(), led = loadLedger();
    const data = pageData(bank, led);
    const dir = path.resolve(opt("answers") || ANS_DIR), file = path.join(dir, id + ".md");
    if (!fs.existsSync(file)) die("No answer file " + file);
    const a = require("./qb-answers.cjs").renderFile(file, root);
    data.answers = { [id]: a };
    // Only the answered question, so the page stays small
    for (const sec of Object.keys(data.sections)) data.sections[sec] = data.sections[sec].filter((q) => q.g === id || q.i === id || (q.al || []).includes(id));
    const strip = (t) => t.replace(/<\/(script|style)/gi, "<\\/$1");
    const html = `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Preview: ${esc(a.q || id)}</title><meta name="claude:search" content="A preview of one full interview answer from a study question bank, with coloured sections, a try-it-first gate, follow-ups to reveal, key takeaways, a self-check quiz and illustrated system design diagrams. Buttons switch between light and dark."><style>${strip(css.map((f) => fs.readFileSync(f, "utf8")).join("\n"))}
.pv-bar{position:fixed;right:12px;bottom:12px;z-index:900;display:flex;gap:6px}.pv-bar button{min-height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--border-strong);background:var(--bg-elev);color:var(--fg);font:600 14px Inter,sans-serif}
.pv-toast{position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:901;padding:10px 16px;border-radius:10px;background:var(--fg);color:var(--bg);font:14px Inter,sans-serif}</style></head>
<body class="locked-app"><main class="container"><div id="qb"></div></main>
<div class="pv-bar"><button type="button" data-th="light">Light</button><button type="button" data-th="dark">Dark</button></div>
<script type="application/json" id="qbdata">${jsonTag(data)}</script>
<script>window.__toast=function(m){var t=document.createElement("div");t.className="pv-toast";t.textContent=m;document.body.appendChild(t);setTimeout(function(){t.remove()},2600)};
document.querySelectorAll("[data-th]").forEach(function(b){b.onclick=function(){document.documentElement.setAttribute("data-theme",b.dataset.th)}});
if(/[?&]dark/.test(location.search))document.documentElement.setAttribute("data-theme","dark");</script>
<script>${strip(fs.readFileSync(path.join(root, "src", "qbank.js"), "utf8"))}</script>
<script>if(!location.hash)location.hash="#q=${id}";window.__renderQuestions(document.getElementById("qb"),document.getElementById("qbdata").textContent,document.body);</script>
</body></html>`;
    const out = path.resolve(opt("out") || path.join(root, "private", "question-bank", "preview", id + ".page.html"));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, html);
    console.log("Preview: " + out + " (" + (html.length / 1024).toFixed(0) + " KB). Open it in a browser; it holds answer text, so keep it out of git.");
}

// Strict review of answer files (ANSWER-GUIDE.md, "The strict process for every model"): scripted checks,
// the facts to source, the round's edge cases and the manual score. Exit 1 when a check fails.
function auditCmd() {
    const names = args.slice(1).filter((a, i, all) => !a.startsWith("--") && all[i - 1] !== "--from");
    if (!names.length) die("Usage: audit <id | answer file> [...] [--from <answers folder>]");
    const dir = path.resolve(opt("from") || ANS_DIR);
    let titles = null;
    if (fs.existsSync(BANK_FILE)) {
        const bank = loadBank(), led = loadLedger(), byId = new Map(), all = new Set();
        for (const section of ["main", "ai"]) {
            const L = led.sections[section] || {};
            for (const c of analyse(bank, section)) {
                all.add(c.title);
                [entryOf(c, L), c.id, c.pid].concat(c.ids || []).filter(Boolean).forEach((k) => { if (!byId.has(k)) byId.set(k, c.title); });
            }
        }
        titles = { byId, all };
    }
    const { audit } = require("./qb-audit.cjs");
    let bad = 0;
    for (const n of names) {
        const file = /^[0-9a-f]{10}$/.test(n) ? path.join(dir, n + ".md") : path.resolve(n);
        if (!fs.existsSync(file)) die("No answer file " + file);
        const r = audit(file, { root, titles });
        console.log(r.out);
        if (r.fails) bad++;
    }
    if (bad) { console.error(`\n${bad} answer file(s) failed the audit.`); process.exit(1); }
}

const CMDS = { preview: previewCmd, fetch: fetchCmd, update: updateCmd, review: reviewCmd, find: findCmd, drop: dropCmd, same: sameCmd, move: moveCmd, status: statusCmd, answers: answersCmd, audit: auditCmd, snapshot: snapshotCmd, build: buildCmd };
if (!CMDS[cmd]) die("Usage: node scripts/question-bank.cjs <fetch|update|review|find|drop|status|build> ...   (see QUESTION-BANK.md)");
Promise.resolve(CMDS[cmd]()).catch((e) => die(e && e.stack ? e.stack : String(e)));
