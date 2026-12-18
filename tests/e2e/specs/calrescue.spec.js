// Calendar pages are never lost to a sync, and anything hidden before the fix comes back.
// 1. Two devices changed one day: the pages, the first page's name and the typed note added on one are kept, even when
//    the other device's copy of the day is newer (it carried a to-do over).
// 2. The day's pages, the first page's name, its note, a folder and a folder page that went missing come back from
//    the copy this device keeps; a page removed on purpose stays removed; nothing there now is changed; a page whose
//    drawing is here but which no list names comes back as "Recovered page"; running it again adds nothing.
const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

const open = async (page, hash) => {
    if (!/\/locked\//.test(page.url())) await unlock(page, "/locked/");
    await page.goto("about:blank");
    await page.goto("/locked/" + hash);
    await expect(page.locator(".cal .cal-title__t")).not.toHaveText("", { timeout: 20000 });
    await page.waitForTimeout(300);
};

test("sync join: a day's pages and names from one device survive a newer copy from the other", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, "#cal=d/2027-02-10");
    const r = await page.evaluate(() => {
        const o = { t: 1, tx: "Lyon", td: [{ id: "tda1", t: 1, x: "Read a chapter" }] };
        // this device: two pages and a name for the first, and a changed note
        const a = { t: 5, tx: "Lyon and Perth", pn: "Study plan", pg: [{ id: "pqqq01", t: 5, n: "Plan 2" }, { id: "pqqq02", t: 5, n: "Plan 3" }], td: [{ id: "tda1", t: 1, x: "Read a chapter" }] };
        // the other device, later: only its to-do carried over to a new day
        const b = { t: 9, tx: "Lyon", td: [{ id: "tda1", t: 9, x: "Read a chapter", mv: "2027-02-11" }] };
        const sum = (x) => ({ pn: x.pn || "", tx: x.tx || "", pg: (x.pg || []).map((e) => e.n).sort(), td: (x.td || []).map((e) => e.id + (e.mv ? ">" : "")).sort() });
        return { two: sum(window.__sync.join(a, b)), twoRev: sum(window.__sync.join(b, a)), three: sum(window.__sync.join3(o, a, b)), threeRev: sum(window.__sync.join3(o, b, a)) };
    });
    for (const k of ["two", "three", "threeRev"]) {
        expect(r[k].pg, k).toEqual(["Plan 2", "Plan 3"]);
        expect(r[k].pn, k).toBe("Study plan");
        expect(r[k].td, k).toEqual(["tda1>"]);
    }
    expect(r.twoRev.pg).toEqual(["Plan 2", "Plan 3"]);
    // the note changed only on this device since the last sync: its change is kept
    expect(r.three.tx).toBe("Lyon and Perth");
    expect(r.threeRev.tx).toBe("Lyon and Perth");
    expect(errors).toEqual([]);
});

test("lost pages, names, notes and folder pages come back from this device's copy, and only what was missing", async ({ page }) => {
    const errors = watchErrors(page);
    const day = "2027-02-12", y = 2027, base = "/locked/calendar/d/" + day + "/";
    await open(page, "#cal=d/" + day);
    const mode = await page.evaluate(() => LS.dbState().mode);
    test.skip(mode !== "sqlite", "the copies are kept by the database");
    // before: a day with three named pages (one with a drawing), a folder with a page, and a drawing whose page no list names
    const made = await page.evaluate(async ([day, y, base]) => {
        const st = window.__calStore, now = Date.now();
        await st.update(y, (c) => { c.d[day] = { t: now, pn: "Study plan", tx: "London notes", pg: [{ id: "pkeep01", t: now, n: "Plan 2" }, { id: "pgone01", t: now, n: "Plan 3" }, { id: "pdel001", t: now, n: "Old plan" }] }; return c; });
        await st.docSet("notes", (c) => { c.f.push({ id: "fresc01", t: now, n: "Perth folder" }); c.n.push({ id: "nresc01", t: now, d: day, f: "fresc01", ti: "Perth page", tx: "Folder text" }); c.n.push({ id: "nresc02", t: now, d: day, f: "fresc01", ti: "Lyon page", tx: "Second text" }); return c; });
        const stroke = { v: 1, s: [{ id: "abcd1234", k: "p", c: "#ef4444", w: 3, h: "", d: [1000, 40, 50, 300, 20, 0, 300, 20, 0] }], n: [] };
        LS.setItem("ink:" + base + "pgone01/", await window.__sync.seal(stroke));
        await LS.snapshot();
        // after: the day lost its names, note and two pages (one hidden by a sync, one removed on purpose), the folder
        // and one of its pages are gone, the other page lost its text, and the hidden page's drawing is gone too
        await st.update(y, (c) => { c.d[day] = { t: now + 10, pg: [{ id: "pkeep01", t: now, n: "Plan 2 renamed" }, { id: "pdel001", t: now + 5, del: 1 }], td: [{ id: "tdz1", t: now + 10, x: "Kept to-do" }] }; return c; });
        await st.docSet("notes", (c) => { c.f = c.f.filter((f) => f.id !== "fresc01"); c.n = c.n.filter((n) => n.id !== "nresc01"); const x = c.n.find((n) => n.id === "nresc02"); delete x.tx; return c; });
        LS.removeItem("ink:" + base + "pgone01/");
        LS.setItem("ink:" + base + "porph01/", await window.__sync.seal(stroke)); // drawn, named by no list
        return true;
    }, [day, y, base]);
    expect(made).toBe(true);
    const rep = await page.evaluate(() => window.__calStore.rescue({ local: true }));
    expect(rep.pages).toBe(2); // the hidden one and the recovered one
    expect(rep.names).toBe(1);
    expect(rep.folders).toBe(1);
    expect(rep.notes).toBe(1);
    expect(rep.inks).toBe(1);
    expect(rep.texts).toBe(2);
    const now = await page.evaluate(async ([day, y, base]) => {
        const d = (await window.__calStore.read(y)).d[day], n = await window.__calStore.doc("notes");
        return {
            pn: d.pn, tx: d.tx, td: (d.td || []).map((e) => e.x),
            pg: (d.pg || []).filter((e) => !e.del).map((e) => e.n).sort(),
            del: (d.pg || []).filter((e) => e.del).map((e) => e.id),
            folder: n.f.filter((f) => !f.del).map((f) => f.n),
            notes: n.n.filter((x) => !x.del && x.f === "fresc01").map((x) => x.ti + ":" + (x.tx || "")).sort(),
            ink: !!LS.getItem("ink:" + base + "pgone01/"),
        };
    }, [day, y, base]);
    expect(now.pn).toBe("Study plan");
    expect(now.tx).toBe("London notes");
    expect(now.td).toEqual(["Kept to-do"]);
    expect(now.pg).toEqual(["Plan 2 renamed", "Plan 3", "Recovered page 4"]);
    expect(now.del).toEqual(["pdel001"]);
    expect(now.folder).toContain("Perth folder");
    expect(now.notes).toEqual(["Lyon page:Second text", "Perth page:Folder text"]);
    expect(now.ink).toBe(true);
    // a second run finds nothing more
    const again = await page.evaluate(() => window.__calStore.rescue({ local: true }));
    expect(Object.values(again).every((v) => v === 0)).toBe(true);
    // the day page shows them, by name
    await open(page, "#cal=d/" + day);
    const tabs = page.locator(".cal-pages .cal-pg:not(.cal-pg--add)");
    await expect(tabs).toHaveText(["Study plan", "Plan 2 renamed", "Plan 3", "Recovered page 4"]);
    expect(errors).toEqual([]);
});
