// Local database for the password-protected pages (/locked/).
// SQLite (WebAssembly) kept in this browser's private file system (OPFS)
// through the "opfs-sahpool" VFS, which needs no special server headers.
// Nothing here talks to the network. components.js ("Local database") is the
// only caller.
//
// One database file with a key/value table, versioned with PRAGMA user_version.
//
// RULES FOR CHANGING THE SCHEMA (so no one's data is lost on an update):
//   - Never edit or delete a migration that has shipped. Add a new one at the
//     end of MIGRATIONS and raise VERSION by one.
//   - Only add: new tables, new columns with a DEFAULT, new indexes. Do not
//     drop or rename anything, so an older page can still read the file.
//   - Each migration runs in its own transaction after a backup, and a
//     failure rolls it back and leaves the old data as it was.
import { t as sqlite3InitModule } from "./sqlite3.mjs";

const VERSION = 1; // the newest schema this code understands
const DB = "/locked.sqlite3";
const BK = "/bk-"; // backups live in the same pool: /bk-<kind>-<time>-v<version>.sqlite3
const KEEP = { auto: 3, "pre-migrate": 2, "pre-import": 2, "pre-restore": 2, corrupt: 2 };
const DAY = 864e5;
const MAX_IMPORT = 256 * 1024 * 1024;

// MIGRATIONS[n] upgrades a database from version n to version n + 1
const MIGRATIONS = [
    (db) => {
        db.exec(`
            CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT, t INTEGER NOT NULL) WITHOUT ROWID;
            CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID;`);
        db.exec({ sql: "INSERT INTO meta VALUES ('created', ?1)", bind: [new Date().toISOString()] });
    },
];

let sqlite3 = null, pool = null, db = null, readOnly = false, recovered = null, migrateError = "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const err = (code, message) => Object.assign(new Error(message || code), { code });

// ── Opening ──
async function load() {
    if (!sqlite3) sqlite3 = await sqlite3InitModule({ print() {}, printErr() {} });
    // The previous worker (a tab that just closed or reloaded) may still hold the files for a moment
    for (let i = 0; !pool; i++) {
        try { pool = await sqlite3.installOpfsSAHPoolVfs({ name: "locked-pool", directory: ".locked-pool", initialCapacity: 16, clearOnInit: false }); }
        catch (e) { if (i >= 6) throw e; await sleep(300 * (i + 1)); }
    }
    if (pool.getCapacity() < 16) await pool.reserveMinimumCapacity(16);
}

const userVersion = (d) => +d.selectValue("PRAGMA user_version") || 0;
const isHeader = (b) => b.length >= 100 && "SQLite format 3\0" === String.fromCharCode(...b.subarray(0, 16));
const stamp = () => new Date().toISOString().replace(/\D/g, "").slice(0, 14);

function backupsList() {
    return pool.getFileNames().filter((n) => n.startsWith(BK)).map((n) => {
        const m = n.match(/^\/bk-([a-z-]+)-(\d{14})-v(\d+)\.sqlite3$/);
        return m ? { name: n, kind: m[1], at: m[2], version: +m[3] } : null;
    }).filter(Boolean).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)); // newest first
}

// A copy of the database file, kept in the same pool. The newest few of each kind stay.
function backup(kind, version) {
    const bytes = pool.exportFile(DB);
    if (!isHeader(bytes)) return null;
    const name = `${BK}${kind}-${stamp()}-v${version}.sqlite3`;
    try { pool.importDb(name, bytes); } catch (e) { return null; } // a backup that cannot be made must never stop the save itself
    const same = backupsList().filter((b) => b.kind === kind);
    same.slice(KEEP[kind] || 2).forEach((b) => { try { pool.unlink(b.name); } catch (e) { /* ignore */ } });
    return name;
}

// Bring the file up to VERSION. A newer file than this code knows is only
// read, never written.
function migrate() {
    let v = userVersion(db);
    if (v > VERSION) { readOnly = true; return false; }
    if (v === VERSION) return false;
    if (v > 0) backup("pre-migrate", v);
    for (; v < VERSION; v++) {
        db.exec("BEGIN IMMEDIATE");
        try {
            MIGRATIONS[v](db);
            db.exec("PRAGMA user_version = " + (v + 1));
            db.exec("COMMIT");
        } catch (e) {
            try { db.exec("ROLLBACK"); } catch (x) { /* already rolled back */ }
            throw e;
        }
    }
    return true;
}

function openDb() {
    db = new pool.OpfsSAHPoolDb(DB);
    if (db.selectValue("PRAGMA quick_check") !== "ok") throw err("CORRUPT", "The database file is damaged.");
}

function closeDb() { try { if (db) db.close(); } catch (e) { /* ignore */ } db = null; }

// A damaged file: keep it aside, then bring back the newest backup (or start empty)
async function recover() {
    closeDb();
    let aside = null;
    try { const b = pool.exportFile(DB); if (b.length) { aside = `${BK}corrupt-${stamp()}-v0.sqlite3`; pool.importDb(aside, b); } } catch (e) { /* nothing readable */ }
    try { pool.unlink(DB); } catch (e) { /* ignore */ }
    ["-journal", "-wal"].forEach((s) => { try { pool.unlink(DB + s); } catch (e) { /* ignore */ } });
    let from = null;
    for (const b of backupsList()) {
        if (b.kind === "corrupt") continue;
        try {
            pool.importDb(DB, pool.exportFile(b.name));
            openDb();
            from = b;
            break;
        } catch (e) { closeDb(); try { pool.unlink(DB); } catch (x) { /* ignore */ } }
    }
    if (!from) openDb(); // a new empty file
    recovered = { from: from && from.at, kept: !!aside };
}

async function init() {
    await load();
    try { openDb(); } catch (e) { await recover(); }
    try { migrate(); } catch (e) {
        // The old data is still there and still readable: show it, keep new changes aside until the update works
        if (!userVersion(db)) throw e;
        readOnly = true;
        migrateError = String((e && e.message) || e);
    }
    if (!readOnly) {
        const rows = +db.selectValue("SELECT count(*) FROM kv WHERE v IS NOT NULL");
        const last = backupsList().find((b) => b.kind === "auto");
        const age = last ? Date.now() - Date.UTC(+last.at.slice(0, 4), +last.at.slice(4, 6) - 1, +last.at.slice(6, 8), +last.at.slice(8, 10), +last.at.slice(10, 12), +last.at.slice(12, 14)) : Infinity;
        if (rows && age > DAY) backup("auto", userVersion(db));
        db.exec({ sql: "DELETE FROM kv WHERE v IS NULL AND t < ?1", bind: [Date.now() - 30 * DAY] }); // old delete markers
    }
    return info();
}

function info() {
    const pages = +db.selectValue("PRAGMA page_count"), size = +db.selectValue("PRAGMA page_size");
    return {
        mode: "sqlite",
        sqlite: sqlite3.version.libVersion,
        version: userVersion(db),
        schema: VERSION,
        readOnly,
        migrateError,
        recovered,
        rows: +db.selectValue("SELECT count(*) FROM kv WHERE v IS NOT NULL"),
        size: pages * size,
        backups: backupsList().map((b) => ({ name: b.name, kind: b.kind, at: b.at, version: b.version, size: pool.exportFile(b.name).length })),
    };
}

// ── Reading and writing ──
function dump() {
    return db.exec({ sql: "SELECT k, v, t FROM kv", rowMode: "array", returnValue: "resultRows" });
}

// rows: [{ k, v (null deletes), t }]. A row only replaces a newer-or-equal one,
// so a late write from a slow tab can never undo a later change.
// Returns { n, kept }: kept lists [k, v, t] of the saved row for every write that a newer row beat, so the tab
// that wrote it shows what is really saved instead of a change that never went in.
function put(rows) {
    if (readOnly) throw migrateError ? err("MIGRATE", "The saved data could not be updated to this version yet.") : err("NEWER", "This page is older than the saved data. Reload to update it.");
    const kept = [];
    db.exec("BEGIN IMMEDIATE");
    try {
        for (const r of rows) {
            const k = String(r.k), v = r.v == null ? null : String(r.v), t = +r.t || 0;
            db.exec({ sql: "INSERT INTO kv (k, v, t) VALUES (?1, ?2, ?3) ON CONFLICT (k) DO UPDATE SET v = excluded.v, t = excluded.t WHERE excluded.t >= kv.t", bind: [k, v, t] });
            if (!db.changes()) {
                const row = db.exec({ sql: "SELECT k, v, t FROM kv WHERE k = ?1", bind: [k], rowMode: "array", returnValue: "resultRows" })[0];
                if (row) kept.push(row);
            }
        }
        db.exec("COMMIT");
    } catch (e) {
        try { db.exec("ROLLBACK"); } catch (x) { /* ignore */ }
        throw e;
    }
    return { n: rows.length, kept };
}

// ── Whole-file moves: restore, import ──
// Check a file before it replaces anything: a real SQLite file, not corrupt,
// not newer than this code, and holding the notes table.
function inspect(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 4096 || bytes.length > MAX_IMPORT || !isHeader(bytes)) throw err("NOTDB", "That is not a notes backup file.");
    const tmp = new sqlite3.oo1.DB(":memory:");
    try {
        const p = sqlite3.wasm.allocFromTypedArray(bytes);
        tmp.checkRc(sqlite3.capi.sqlite3_deserialize(tmp.pointer, "main", p, bytes.length, bytes.length, sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE | sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE));
        if (tmp.selectValue("PRAGMA integrity_check") !== "ok") throw err("CORRUPT", "That file is damaged.");
        const v = userVersion(tmp);
        if (v > VERSION) throw err("NEWER", "That file was made by a newer version of this page. Reload to update, then try again.");
        const cols = tmp.exec({ sql: "SELECT name FROM pragma_table_info('kv')", rowMode: "array", returnValue: "resultRows" }).map((r) => r[0]);
        if (!["k", "v", "t"].every((c) => cols.includes(c))) throw err("NOTDB", "That file is not a notes backup.");
        return { version: v, rows: +tmp.selectValue("SELECT count(*) FROM kv WHERE v IS NOT NULL") };
    } catch (e) {
        if (["NOTDB", "CORRUPT", "NEWER"].includes(e && e.code)) throw e;
        throw err("CORRUPT", "That file is damaged or is not a notes backup."); // SQLite's own message would only confuse
    } finally { tmp.close(); }
}

async function replaceWith(bytes, kind) {
    const was = pool.exportFile(DB);
    backup(kind, userVersion(db));
    closeDb();
    try {
        pool.importDb(DB, bytes);
        readOnly = false;
        migrateError = "";
        openDb();
        migrate();
    } catch (e) {
        // Put the old file back so nothing is lost
        closeDb();
        try { pool.importDb(DB, was); readOnly = false; openDb(); } catch (x) { /* surfaced below */ }
        throw e;
    }
    return info();
}

const OPS = {
    init,
    info: () => info(),
    dump: () => dump(),
    put: (a) => put(a.rows),
    export: (a) => pool.exportFile(a && a.name ? a.name : DB),
    snap: () => ({ name: readOnly ? null : backup("pre-import", userVersion(db)) }), // a copy before a .json file is merged in
    // Reads rows out of one backup without changing anything: the keys that start with one of pre (at most 20 prefixes)
    peek: (a) => {
        const b = backupsList().find((x) => x.name === a.name);
        if (!b) throw err("NOBACKUP", "That backup no longer exists.");
        const pre = (Array.isArray(a.pre) ? a.pre : []).filter((x) => typeof x === "string" && x.length > 1).slice(0, 20);
        if (!pre.length) return [];
        const bytes = pool.exportFile(b.name);
        inspect(bytes);
        const tmp = new sqlite3.oo1.DB(":memory:");
        try {
            const p = sqlite3.wasm.allocFromTypedArray(bytes);
            tmp.checkRc(sqlite3.capi.sqlite3_deserialize(tmp.pointer, "main", p, bytes.length, bytes.length, sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE | sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE));
            const out = [];
            pre.forEach((x) => {
                tmp.exec({ sql: "SELECT k, v, t FROM kv WHERE v IS NOT NULL AND substr(k, 1, ?2) = ?1", bind: [x, x.length], rowMode: "array", returnValue: "resultRows" }).forEach((r) => out.push(r));
            });
            return out;
        } finally { tmp.close(); }
    },
    import: async (a) => { inspect(a.bytes); return replaceWith(a.bytes, "pre-import"); },
    restore: async (a) => {
        const b = backupsList().find((x) => x.name === a.name);
        if (!b) throw err("NOBACKUP", "That backup no longer exists.");
        const bytes = pool.exportFile(b.name);
        inspect(bytes);
        return replaceWith(bytes, "pre-restore");
    },
};

// One request at a time: an import must finish before the next write starts
let chain = Promise.resolve();
self.onmessage = (e) => {
    const { id, op, a } = e.data || {};
    chain = chain.then(async () => {
        try {
            if (!OPS[op]) throw err("BADOP", "Unknown request.");
            if (op !== "init" && !db) throw err("NOTREADY", "The database is not open.");
            const r = await OPS[op](a || {});
            const tr = r instanceof Uint8Array ? [r.buffer] : [];
            self.postMessage({ id, ok: true, r }, tr);
        } catch (x) {
            self.postMessage({ id, ok: false, e: { name: String((x && x.name) || "Error"), code: String((x && (x.code || x.resultCode)) || ""), message: String((x && x.message) || x) } });
        }
    });
};
