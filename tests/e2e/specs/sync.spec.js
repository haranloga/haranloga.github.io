// Sync across devices, against a stand-in for GitHub's API kept in this test process, so two browser contexts
// (two "devices") share one repository. Checks the merge (what one device deleted stays deleted, an edit beats a
// delete, both sides' additions are kept), the first sync on a new device, offline changes, a lost upload answer,
// a clash on the same file, a repository made public, encryption, and the sync chip at every size.
const { test, expect } = require("@playwright/test");
const crypto = require("crypto");
const { unlock, watchErrors, expectFits, shots } = require("./helpers");

const TOKEN = "github_pat_" + "x".repeat(40), REPO = "tester/notes-sync";

function fakeGitHub() {
    const G = { files: {}, blobs: {}, private: true, puts: 0, inject: [], log: [] };
    G.handle = async (route) => {
        const req = route.request(), u = new URL(req.url()), p = decodeURIComponent(u.pathname), m = req.method();
        G.log.push(m + " " + p);
        const json = (o, status) => route.fulfill({ status: status || 200, contentType: "application/json", body: JSON.stringify(o) });
        if (p === "/zen") return route.fulfill({ status: 200, body: "ok" });
        const root = "/repos/" + REPO;
        if (p === root) return json({ private: G.private, visibility: G.private ? "private" : "public", default_branch: "main", permissions: { push: true } });
        if (p === root + "/contents/" && m === "GET") return json(Object.keys(G.files).map((name) => ({ type: "file", name, sha: G.files[name] })));
        const blob = p.match(/\/git\/blobs\/([0-9a-f]+)$/);
        if (blob) return G.blobs[blob[1]] ? route.fulfill({ status: 200, body: G.blobs[blob[1]] }) : json({ message: "Not Found" }, 404);
        // the 16 files and the parts of a big one (named by a hash of their bytes)
        const file = p.match(/\/contents\/(s[0-9a-f](-[0-9a-f]{16})?\.bin)$/);
        if (file && m === "GET") return G.files[file[1]] ? route.fulfill({ status: 200, body: G.blobs[G.files[file[1]]] }) : json({ message: "Not Found" }, 404);
        if (file && m === "DELETE") {
            const body = JSON.parse(req.postData()), name = file[1];
            if (!G.files[name]) return json({ message: "Not Found" }, 404);
            if (body.sha !== G.files[name]) return json({ message: "does not match" }, 409);
            delete G.files[name]; G.deletes = (G.deletes || 0) + 1;
            return json({ commit: {} });
        }
        if (file && m === "PUT") {
            const body = JSON.parse(req.postData()), name = file[1], cur = G.files[name] || null;
            const hook = file[2] ? "" : G.inject.shift();
            if (hook === "clash") return json({ message: "conflict" }, 409);
            if ((body.sha || null) !== cur) return json({ message: "does not match" }, cur ? 409 : 422);
            // a git blob's sha, as GitHub gives it: the same bytes always have the same sha
            const buf = Buffer.from(body.content, "base64"), sha = crypto.createHash("sha1").update(Buffer.concat([Buffer.from("blob " + buf.length + "\0"), buf])).digest("hex");
            G.blobs[sha] = buf; G.files[name] = sha; G.puts++;
            if (!file[2]) G.mainPuts = (G.mainPuts || 0) + 1;
            if (hook === "lose") return route.abort("failed"); // saved on GitHub, but the answer never arrives
            return json({ content: { name, sha } }, cur ? 200 : 201);
        }
        if (/\/commits$/.test(p)) return json([{ sha: "c0", commit: { message: "update", committer: { date: new Date().toISOString() } } }]);
        return json({ message: "Not Found" }, 404);
    };
    return G;
}

const put = (page, k, v) => page.evaluate(([k, v]) => { if (v === null) LS.removeItem(k); else LS.setItem(k, JSON.stringify(v)); }, [k, v]);
const get = (page, k) => page.evaluate((k) => { const v = LS.getItem(k); return v == null ? null : JSON.parse(v); }, k);
const ids = async (page, k) => { const v = await get(page, k); return v ? v.map((x) => x.id + ":" + x.t).sort() : null; };
// A run started by a change may already be going: run once more after it, so everything here is on GitHub
const sync = (page) => page.evaluate(async () => { await window.__sync.now().catch(() => {}); return window.__sync.now(); });
const syncErr = (page) => page.evaluate(() => window.__sync.now().then(() => "", (e) => e.code || "?"));

async function device(browser, testInfo, G) {
    const u = testInfo.project.use, o = { baseURL: "http://localhost:8123" };
    ["viewport", "isMobile", "hasTouch", "deviceScaleFactor", "userAgent"].forEach((k) => { if (u[k] !== undefined) o[k] = u[k]; });
    const ctx = await browser.newContext(o), D = { ctx, off: false };
    // offline: the browser says so and GitHub can't be reached
    D.offline = async (on) => { D.off = on; await ctx.setOffline(on); };
    await ctx.route("https://api.github.com/**", (r) => (D.off ? r.abort("internetdisconnected") : G.handle(r)));
    D.page = await ctx.newPage();
    return D;
}

test("two devices: merges, deletes, offline, lost answers, clashes and encryption", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the merge itself is the same on every screen");
    test.setTimeout(180000);
    const G = fakeGitHub();
    const A = await device(browser, testInfo, G), B = await device(browser, testInfo, G);
    const errs = watchErrors(A.page).concat(watchErrors(B.page));
    await unlock(A.page, "/locked/");
    await unlock(B.page, "/locked/");
    const K = "library-synctest";

    // first device sets up sync with two notes
    await put(A.page, K, [{ id: "h1", t: 1 }, { id: "h2", t: 1 }]);
    await A.page.evaluate(([t, r]) => window.__sync.connect(t, r), [TOKEN, REPO]);
    await sync(A.page);
    // second device: first sync brings everything in, and its own notes go up
    await put(B.page, "library-onlyb", [{ id: "b1", t: 3 }]);
    await B.page.evaluate(([t, r]) => window.__sync.connect(t, r), [TOKEN, REPO]);
    await sync(B.page);
    expect(await ids(B.page, K)).toEqual(["h1:1", "h2:1"]);
    await sync(A.page);
    expect(await ids(A.page, "library-onlyb")).toEqual(["b1:3"]);

    // both change the same list: A removes h2, B adds h3. h2 must stay removed, h3 must arrive
    await put(A.page, K, [{ id: "h1", t: 1 }]);
    await put(B.page, K, [{ id: "h1", t: 1 }, { id: "h2", t: 1 }, { id: "h3", t: 5 }]);
    await sync(A.page); await sync(B.page); await sync(A.page);
    expect(await ids(A.page, K)).toEqual(["h1:1", "h3:5"]);
    expect(await ids(B.page, K)).toEqual(["h1:1", "h3:5"]);

    // an edit beats a delete: A edits h1, B deletes the whole entry. Only the edit survives, h3 stays deleted
    await put(A.page, K, [{ id: "h1", t: 9 }, { id: "h3", t: 5 }]);
    await put(B.page, K, null);
    await sync(B.page); await sync(A.page); await sync(B.page);
    expect(await ids(A.page, K)).toEqual(["h1:9"]);
    expect(await ids(B.page, K)).toEqual(["h1:9"]);

    // both change different fields of one settings object: both kept
    await put(A.page, "library-settest", { v: 1, a: 1, b: 1 });
    await sync(A.page); await sync(B.page);
    await put(A.page, "library-settest", { v: 1, a: 2, b: 1 });
    await put(B.page, "library-settest", { v: 1, a: 1, b: 3 });
    await sync(A.page); await sync(B.page); await sync(A.page);
    expect(await get(A.page, "library-settest")).toEqual({ v: 1, a: 2, b: 3 });
    expect(await get(B.page, "library-settest")).toEqual({ v: 1, a: 2, b: 3 });

    // offline: the change waits, the chip says Offline, and it goes up once back online
    await B.offline(true);
    await put(B.page, "library-offline", [{ id: "o1", t: 7 }]);
    expect(await syncErr(B.page)).toBe("OFFLINE");
    await expect(B.page.locator(".sy-chip")).toHaveClass(/is-off/);
    await B.offline(false);
    await sync(B.page); await sync(A.page);
    expect(await ids(A.page, "library-offline")).toEqual(["o1:7"]);

    // an upload GitHub saved but whose answer was lost: the next run notices and nothing is doubled or lost
    await put(A.page, "library-lost", [{ id: "l1", t: 2 }]);
    await A.page.waitForTimeout(100);
    G.inject.push("lose");
    expect(await syncErr(A.page)).not.toBe("");
    await sync(A.page); await sync(B.page);
    expect(await ids(B.page, "library-lost")).toEqual(["l1:2"]);
    expect(await ids(A.page, "library-lost")).toEqual(["l1:2"]);

    // another device wrote the same file a moment earlier (409): it downloads, joins and tries again by itself
    await put(B.page, "library-clash", [{ id: "c1", t: 4 }]);
    G.inject.push("clash");
    await sync(B.page); await sync(A.page);
    expect(await ids(A.page, "library-clash")).toEqual(["c1:4"]);

    // GitHub only ever got encrypted files: no key names, ids or values in them
    const all = Object.values(G.blobs).join("\n");
    expect(all).not.toMatch(/library-|synctest|"h1"|"o1"|"c1"/);
    Object.keys(G.files).forEach((name) => { const f = JSON.parse(G.blobs[G.files[name]]); expect(f.v).toBe(2); expect(typeof f.s).toBe("string"); expect(f.iv.length).toBeGreaterThan(10); });
    // the device's own record of what it synced holds no entry names either
    for (const D of [A, B]) {
        const kept = await D.page.evaluate(() => [localStorage.getItem("sync-base"), localStorage.getItem("sync-bx")]);
        expect(kept[0]).toBeNull();
        expect(kept[1]).toMatch(/"ct"/);
        expect(kept[1]).not.toMatch(/library-|synctest/);
    }

    // the repository made public later: sync stops (after a reload, since it checks once an hour) and says why
    G.private = false;
    await B.page.reload();
    await unlock(B.page, "/locked/");
    expect(await syncErr(B.page)).toBe("PUBLIC");
    await expect(B.page.locator(".sy-chip")).toHaveClass(/is-bad/);
    G.private = true;
    await sync(B.page);
    await expect(B.page.locator(".sy-chip")).toHaveClass(/is-ok/);

    expect(errs).toEqual([]);
    await A.ctx.close(); await B.ctx.close();
});

test("the merge keeps removals with the last synced copy", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "pure logic");
    await unlock(page, "/locked/");
    const r = await page.evaluate(() => {
        const j3 = window.__sync.join3, O = [{ id: "a", t: 1 }, { id: "b", t: 1 }];
        return {
            del: j3(O, [{ id: "a", t: 1 }], [...O, { id: "c", t: 2 }]).map((x) => x.id).sort(),
            edit: j3(O, [{ id: "a", t: 1 }, { id: "b", t: 5 }], [{ id: "a", t: 1 }]).map((x) => x.id + x.t).sort(),
            nobase: j3(undefined, [{ id: "a", t: 1 }], [{ id: "c", t: 1 }]).map((x) => x.id).sort(),
            fields: j3({ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 3 }),
            day: j3({ t: 1, td: [{ id: "a", t: 1 }, { id: "b", t: 1 }] }, { t: 3, td: [{ id: "a", t: 1 }] }, { t: 2, td: [{ id: "a", t: 1 }, { id: "b", t: 1 }, { id: "c", t: 2 }] }).td.map((x) => x.id).sort(),
        };
    });
    expect(r).toEqual({ del: ["a", "c"], edit: ["a1", "b5"], nobase: ["a", "c"], fields: { x: 2, y: 3 }, day: ["a", "c"] });
});

test("sync chip and settings fit every screen", async ({ browser }, testInfo) => {
    const G = fakeGitHub();
    const D = await device(browser, testInfo, G);
    const errs = watchErrors(D.page);
    await unlock(D.page, "/locked/");
    await D.page.evaluate(([t, r]) => window.__sync.connect(t, r), [TOKEN, REPO]);
    await sync(D.page);
    const chip = D.page.locator(".sy-chip");
    await expect(chip).toHaveClass(/is-ok/);
    await expect(chip).toBeVisible();
    await expect(chip).toHaveAttribute("aria-label", /Synced/);
    await expectFits(D.page);
    // the chip opens the Data dialog at its sync part
    await chip.click();
    await expect(D.page.locator(".ldb [data-sync]")).toContainText("tester/notes-sync");
    await expect(D.page.locator(".ldb [data-sync]")).toContainText("stays deleted");
    await expectFits(D.page);
    await shots(D.page, testInfo, "sync-data");
    // Stop syncing asks in the app's own dialog first; Cancel keeps it on
    await D.page.locator('.ldb [data-sy="forget"]').click();
    const ask = D.page.locator(".ayn");
    await expect(ask).toBeVisible();
    await expect(ask).toContainText("Stop syncing on this device?");
    await ask.locator('[data-act="no"]').click();
    await expect(ask).toHaveCount(0);
    expect(await D.page.evaluate(() => window.__sync.state().then((s) => s.on))).toBe(true);
    await D.page.keyboard.press("Escape");
    // offline: the chip says so
    await D.offline(true);
    await D.page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(chip).toHaveClass(/is-off/);
    await shots(D.page, testInfo, "sync-offline");
    await D.offline(false);
    expect(errs).toEqual([]);
    await D.ctx.close();
});

// Big notes go up in parts, files swapped on GitHub are refused, encrypted highlights from two devices are joined,
// and taking in another device's change sends nothing back up
test("two devices: big notes in parts, swapped files, encrypted highlights, no extra uploads", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the merge itself is the same on every screen");
    test.setTimeout(180000);
    const G = fakeGitHub();
    const A = await device(browser, testInfo, G), B = await device(browser, testInfo, G);
    const errs = watchErrors(A.page).concat(watchErrors(B.page));
    await unlock(A.page, "/locked/");
    await unlock(B.page, "/locked/");
    for (const D of [A, B]) expect(await D.page.evaluate(() => window.__sync.partSize(2048))).toBe(2048);
    const rnd = () => crypto.randomBytes(12000).toString("base64"); // does not compress, so the file is about 16 KB
    const BIG = "library-bignote", shard = (name) => name.slice(0, 2);
    const partsOf = (main) => Object.keys(G.files).filter((n) => n.startsWith(shard(main) + "-")).sort();
    const mainWith = () => Object.keys(G.files).find((n) => /^s[0-9a-f]\.bin$/.test(n) && JSON.parse(G.blobs[G.files[n]]).p);

    const big1 = rnd();
    await put(A.page, BIG, [{ id: "g1", t: 1, d: big1 }]);
    await A.page.evaluate(([t, r]) => window.__sync.connect(t, r), [TOKEN, REPO]);
    await sync(A.page);
    const main = mainWith();
    expect(main).toBeTruthy();
    let listed = JSON.parse(G.blobs[G.files[main]]).p.map((x) => x.n).sort();
    expect(listed.length).toBeGreaterThan(4);
    expect(partsOf(main)).toEqual(listed);
    await B.page.evaluate(([t, r]) => window.__sync.connect(t, r), [TOKEN, REPO]);
    await sync(B.page);
    expect((await get(B.page, BIG))[0].d).toBe(big1);
    // a new version: its parts replace the old ones, which are deleted
    const big2 = rnd();
    await put(B.page, BIG, [{ id: "g1", t: 2, d: big2 }]);
    await sync(B.page); await sync(A.page);
    expect((await get(A.page, BIG))[0].d).toBe(big2);
    listed = JSON.parse(G.blobs[G.files[main]]).p.map((x) => x.n).sort();
    expect(partsOf(main)).toEqual(listed);
    expect(G.deletes).toBeGreaterThan(0);

    // encrypted highlights changed on both devices: what each added or edited is kept, what one removed stays removed
    const HL = "hl:/locked/synctest/", hp = "/locked/synctest/";
    const setHl = (page, list) => page.evaluate(async ([k, l]) => LS.setItem(k, await window.__sync.seal(l)), [HL, list]);
    const hls = (page) => page.evaluate((p) => window.__highlightsOf(p).then((l) => l.map((h) => h.id + ":" + h.note).sort()), hp);
    const h = (id, note, ts) => ({ id, q: "words " + id, pre: "", suf: "", note, at: 0, ts, c: 1 });
    await setHl(A.page, [h("hla1", "", 1), h("hlb2", "", 1)]);
    await sync(A.page); await sync(B.page);
    expect(await hls(B.page)).toEqual(["hla1:", "hlb2:"]);
    await setHl(A.page, [h("hla1", "", 1), h("hlc3", "", 4)]);
    await setHl(B.page, [h("hla1", "edited", 5), h("hlb2", "", 1), h("hld4", "", 6)]);
    await sync(A.page); await sync(B.page); await sync(A.page);
    expect(await hls(A.page)).toEqual(["hla1:edited", "hlc3:", "hld4:"]);
    expect(await hls(B.page)).toEqual(["hla1:edited", "hlc3:", "hld4:"]);
    expect(await A.page.evaluate((k) => LS.getItem(k), HL)).toMatch(/"ct"/);
    expect(Object.values(G.blobs).map(String).join("\n")).not.toMatch(/hla1|edited|synctest/);

    // taking in another device's change sends nothing back up, here or there
    await put(A.page, "library-quiet", [{ id: "q1", t: 3 }]);
    await sync(A.page);
    const before = G.mainPuts;
    await sync(B.page); await sync(B.page); await sync(A.page); await sync(B.page);
    expect(await ids(B.page, "library-quiet")).toEqual(["q1:3"]);
    expect(G.mainPuts).toBe(before);

    // two files swapped on GitHub: refused, and nothing here changes; put back, sync goes on
    const two = Object.keys(G.files).filter((n) => /^s[0-9a-f]\.bin$/.test(n)).slice(0, 2), keep = [G.files[two[0]], G.files[two[1]]];
    G.files[two[0]] = keep[1]; G.files[two[1]] = keep[0];
    expect(await syncErr(B.page)).toBe("MOVED");
    await expect(B.page.locator(".sy-chip")).toHaveClass(/is-bad/);
    expect(await ids(B.page, "library-quiet")).toEqual(["q1:3"]);
    G.files[two[0]] = keep[0]; G.files[two[1]] = keep[1];
    await sync(B.page);
    await expect(B.page.locator(".sy-chip")).toHaveClass(/is-ok/);

    // a file put back to an older version on GitHub, or deleted: refused, nothing here changes; put back, sync goes on
    const qName = await B.page.evaluate(() => window.__sync.fileOf("library-quiet"));
    const qOld = G.files[qName];
    await put(A.page, "library-quiet", [{ id: "q1", t: 3 }, { id: "q2", t: 7 }]);
    await sync(A.page); await sync(B.page);
    expect(await ids(B.page, "library-quiet")).toEqual(["q1:3", "q2:7"]);
    const qNew = G.files[qName];
    expect(qNew).not.toBe(qOld);
    G.files[qName] = qOld;
    expect(await syncErr(B.page)).toBe("ROLLBACK");
    expect(await ids(B.page, "library-quiet")).toEqual(["q1:3", "q2:7"]);
    delete G.files[qName];
    expect(await syncErr(B.page)).toBe("ROLLBACK");
    expect(await ids(B.page, "library-quiet")).toEqual(["q1:3", "q2:7"]);
    G.files[qName] = qNew;
    await sync(B.page);
    await expect(B.page.locator(".sy-chip")).toHaveClass(/is-ok/);
    expect(await ids(B.page, "library-quiet")).toEqual(["q1:3", "q2:7"]);

    // a new version in which an entry's time went down (an older version of this app, or a device whose clock is
    // behind, stamps an edit that way): merged, not refused, and sync goes on both ways
    await put(A.page, "library-clock", [{ id: "c1", t: 1 }]);
    await sync(A.page); await sync(B.page);
    expect(await ids(B.page, "library-clock")).toEqual(["c1:1"]);
    const cName = await B.page.evaluate(() => window.__sync.fileOf("library-clock")), cOld = G.files[cName];
    await A.page.evaluate(() => window.__sync.stampBack("library-clock", 3600000));
    await put(A.page, "library-clock", [{ id: "c1", t: 1 }, { id: "c2", t: 2 }]);
    await sync(A.page);
    expect(G.files[cName]).not.toBe(cOld);
    expect(await syncErr(B.page)).toBe("");
    expect(await ids(B.page, "library-clock")).toEqual(["c1:1", "c2:2"]);
    await expect(B.page.locator(".sy-chip")).toHaveClass(/is-ok/);
    await put(B.page, "library-clock", [{ id: "c1", t: 1 }, { id: "c2", t: 2 }, { id: "c3", t: 3 }]);
    await sync(B.page); await sync(A.page);
    expect(await ids(A.page, "library-clock")).toEqual(["c1:1", "c2:2", "c3:3"]);
    // the version before those, which this device has seen, put back: still refused, and nothing here changes
    const cNew = G.files[cName];
    G.files[cName] = cOld;
    expect(await syncErr(B.page)).toBe("ROLLBACK");
    expect(await ids(B.page, "library-clock")).toEqual(["c1:1", "c2:2", "c3:3"]);
    G.files[cName] = cNew;
    await sync(B.page);
    await expect(B.page.locator(".sy-chip")).toHaveClass(/is-ok/);

    expect(errs).toEqual([]);
    await A.ctx.close(); await B.ctx.close();
});
