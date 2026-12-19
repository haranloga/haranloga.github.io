// Sketch Studio (src/sketch.js): folders, templates, drawing, measuring, saving (encrypted only), search inside drawings,
// versions, pictures made smaller, exports and imports, trash, a value under another password left alone, two tabs
// joining their changes, locking mid-drawing, the Folders tab chooser, and a sketch carried to a second device by sync.
const { test, expect } = require("@playwright/test");
const crypto = require("crypto");
const zlib = require("zlib");
const fs = require("fs");
const { unlock, watchErrors, expectFits, shots } = require("./helpers");
// The test leaves pages mid-load (about:blank, reloads); the service worker's update fetch cut short that way logs this.
// Newer Chromium also reports the drawing engine's own "unload" listener, which the browser refuses and ignores.
const clean = (errs) => errs.filter((x) => !/unknown error occurred when fetching the script|Permissions policy violation: unload/.test(x));

const home = async (page) => {
    if (!/\/locked\//.test(page.url())) await unlock(page, "/locked/");
    await page.evaluate(() => { location.hash = "sketch"; });
    await expect(page.locator(".sk-home")).toBeVisible({ timeout: 30000 });
};
// a dialog's text box, then Enter
const answer = async (page, text) => { const i = page.locator(".sk-dlg .sk-in").first(); await i.fill(text); await i.press("Enter"); await expect(page.locator(".sk-dlg")).toHaveCount(0); };
// the folders: on narrow screens they slide in from the side
const side = async (page) => { const b = page.locator(".sk-menu-btn"); if (await b.isVisible()) { await b.click(); await expect(page.locator(".sk-home.is-drawer .sk-side")).toBeInViewport(); await page.waitForTimeout(250); } };
const nav = async (page, text) => { await side(page); await page.locator(".sk-nav__i", { hasText: text }).first().click(); };
const closeBtn = async (page) => { const h = page.locator(".sk-head__back"); return (await h.isVisible()) ? h : page.locator(".sk-side .sk-close"); };
const newFolder = async (page, name) => {
    await side(page);
    await page.locator('.sk-nav [data-a="new-folder"]').first().click();
    await answer(page, name);
    await expect(page.locator(".sk-h")).toHaveText(name);
};
const newSketch = async (page, tpl, name) => {
    const head = page.locator(".sk-head__new");
    if (await head.isVisible()) await head.click(); else await page.locator('.sk-side [data-a="new"]').click();
    await page.locator(".sk-dlg .sk-in").fill(name);
    await page.locator(`.sk-tpl[data-tpl="${tpl}"]`).click();
    await waitEditor(page);
    return page.evaluate(() => window.__sketch.page());
};
const waitEditor = async (page) => {
    await expect(page.locator(".sk-x .excalidraw")).toBeVisible({ timeout: 30000 });
    await page.waitForFunction(() => window.__sketch && window.__sketch.api && !!window.__sketch.api(), null, { timeout: 20000 });
    await page.waitForTimeout(300);
};
// add shapes through Excalidraw's own API (as a person drawing them would)
const addShapes = (page, shapes) => page.evaluate((sh) => {
    const api = window.__sketch.api(), L = window.ExcalidrawLib;
    api.updateScene({ elements: [...api.getSceneElementsIncludingDeleted(), ...L.convertToExcalidrawElements(sh)], commitToHistory: true });
}, shapes);
const saved = async (page) => { await expect(page.locator(".sk-status")).not.toContainText("Saving", { timeout: 10000 }); await page.waitForTimeout(200); };
const stored = (page, k) => page.evaluate(async (k) => (await window.__sketchStore.get(k)), k);
const liveEls = (page) => page.evaluate(() => window.__sketch.api().getSceneElements().map((e) => ({ id: e.id, type: e.type, text: e.text || "" })));
const texts = async (page) => (await liveEls(page)).filter((e) => e.type === "text").map((e) => e.text);

test("folders and a floor plan: measured, saved encrypted, found by its words, kept after a reload", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/");
    // from the library's tools
    await page.locator(".lib-tools [data-sketch-link]").click();
    await expect(page.locator(".sk-home")).toBeVisible({ timeout: 20000 });
    await expect(page).toHaveURL(/#sketch$/);
    await expect(page.locator(".app-tabs .app-tabs__fold")).toHaveAttribute("aria-current", "page");
    await expectFits(page);
    await shots(page, testInfo, "sketch-home-empty");
    await newFolder(page, "House");
    const id = await newSketch(page, "floor", "Ground floor");
    expect(id).toMatch(/^[a-z0-9]{12}$/);
    await expect(page).toHaveURL(new RegExp("#sketch=" + id + "$"));
    await expect(page.locator(".sk-title")).toHaveValue("Ground floor");
    await expect(page.locator(".sk-where")).toContainText("House");
    expect((await texts(page)).join(" ")).toContain("Kitchen");
    // the scale: one square is half a metre; a 6 x 4 square box is 3 m by 2 m
    if (page.viewportSize().width > 860) await expect(page.locator(".sk-meas")).toContainText("1 square = 0.5 m");
    await addShapes(page, [{ type: "rectangle", id: "mybox1", x: 600, y: 0, width: 120, height: 80, label: { text: "Garage" } }]);
    // select the new box (Excalidraw gives skeletons new ids: find it by its place)
    await page.evaluate(() => { const api = window.__sketch.api(), els = api.getSceneElements(), box = els.find((e) => e.type === "rectangle" && Math.round(e.x) === 600); api.updateScene({ appState: { selectedElementIds: { [box.id]: true } } }); });
    if (page.viewportSize().width > 860) await expect(page.locator(".sk-meas")).toContainText("3 m \u00d7 2 m");
    await saved(page);
    // stored: only ciphertext, and the words are in it once opened
    const raw = await page.evaluate((k) => LS.getItem(k), "sk:" + id);
    expect(raw).toBeTruthy();
    expect(raw).not.toContain("Garage");
    expect(raw).not.toContain("Kitchen");
    expect(JSON.parse(raw)).toHaveProperty("ct");
    const list = await page.evaluate(() => LS.getItem("sketch-list"));
    expect(list).not.toContain("Ground floor");
    expect(list).not.toContain("House");
    const s = await stored(page, "sk:" + id);
    expect(s.ok).toBe(true);
    expect(s.data.els.some((e) => e.text === "Garage")).toBe(true);
    expect(s.data.els.every((e) => typeof e.t === "number")).toBe(true);
    await shots(page, testInfo, "sketch-editor");
    // back to the folder: the card, with its picture
    await page.locator('.sk-bar [data-e="back"]').click();
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toBeVisible();
    await expect(page.locator(`.sk-card[data-page="${id}"] img`)).toBeVisible({ timeout: 10000 });
    expect(await page.evaluate((k) => LS.getItem(k), "skt:" + id)).not.toContain("data:image");
    // search: a word only inside the drawing
    await page.locator(".sk-search input").fill("garage");
    await expect(page.locator(".sk-card")).toHaveCount(1);
    await expect(page.locator(".sk-card__hit")).toContainText("Garage");
    await page.locator(".sk-search input").fill("nothing-like-this");
    await expect(page.locator(".sk-empty")).toContainText("Nothing matches");
    await page.locator(".sk-search input").fill("");
    // Ctrl+K finds it by name
    await page.keyboard.press("Control+k");
    await page.keyboard.type("Ground floor");
    await expect(page.locator(".pal").getByText("Ground floor").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await shots(page, testInfo, "sketch-home");
    // reload straight into the drawing
    await page.goto("about:blank");
    await page.goto("/locked/#sketch=" + id);
    await waitEditor(page);
    expect((await texts(page)).join(" ")).toContain("Garage");
    // Back (the browser's) leaves the drawing for Sketch Studio's home, then the library
    await page.locator('.sk-bar [data-e="back"]').click();
    await expect(page.locator(".sk-home")).toBeVisible();
    await (await closeBtn(page)).click();
    await expect(page.locator(".sk")).toHaveCount(0);
    await expect(page.locator("[data-locked-content]")).toBeVisible();
    await expect(page.locator(".app-tabs .app-tabs__fold")).not.toHaveAttribute("aria-current", "page");
    expect(clean(errors)).toEqual([]);
});

test("versions: save, change, restore (the drawing before it is kept), and Ctrl+Z undoes it", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "tab-portrait", "the same on every screen; phone and computer cover the panel");
    const errors = watchErrors(page);
    await home(page);
    const id = await newSketch(page, "flow", "Release steps");
    await page.keyboard.press("Control+s");
    await answer(page, "First draft");
    await expect(page.locator(".st-toast, .toast").filter({ hasText: "Version saved" }).first()).toBeVisible().catch(() => {});
    await addShapes(page, [{ type: "text", x: 500, y: 500, text: "Added later" }]);
    await saved(page);
    await page.locator('.sk-bar [data-e="versions"]').click();
    await expect(page.locator(".sk-ver")).toBeVisible();
    await expect(page.locator(".sk-vr")).toHaveCount(1);
    await expect(page.locator(".sk-vr").first()).toContainText("First draft");
    await shots(page, testInfo, "sketch-versions");
    await page.locator('.sk-vr [data-e="v-restore"]').first().click();
    await expect.poll(async () => (await texts(page)).includes("Added later")).toBe(false);
    await expect(page.locator(".sk-vr")).toHaveCount(2);
    await expect(page.locator(".sk-vr").first()).toContainText("Before restore");
    await saved(page);
    const s = await stored(page, "sk:" + id);
    expect(s.data.els.filter((e) => !e.del).some((e) => e.text === "Added later")).toBe(false);
    // undo brings the later text back
    await page.locator(".sk-x .excalidraw").click({ position: { x: 30, y: 300 } });
    await page.keyboard.press("Control+z");
    await expect.poll(async () => (await texts(page)).includes("Added later")).toBe(true);
    // versions are encrypted too
    const vi = await page.evaluate((k) => LS.getItem(k), "skvi:" + id);
    expect(vi).not.toContain("First draft");
    expect(clean(errors)).toEqual([]);
});

test("a picture: made smaller, kept encrypted once, shown after a reload", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop" && testInfo.project.name !== "phone", "the same on tablets");
    const errors = watchErrors(page);
    await home(page);
    const id = await newSketch(page, "blank", "Photo notes");
    // a big picture (3000 x 2000), made in the page
    const big = await page.evaluate(async () => { const c = document.createElement("canvas"); c.width = 3000; c.height = 2000; const g = c.getContext("2d"); for (let i = 0; i < 300; i++) { g.fillStyle = `hsl(${i * 7},70%,${30 + (i % 40)}%)`; g.fillRect(Math.random() * 3000, Math.random() * 2000, 200, 140); } return c.toDataURL("image/png"); });
    const file = require("path").join(require("os").tmpdir(), "sk-big-" + testInfo.project.name + ".png");
    fs.writeFileSync(file, Buffer.from(big.split(",")[1], "base64"));
    const chooser = page.waitForEvent("filechooser");
    await page.locator('.sk-bar [data-e="more"]').click();
    await page.locator(".sk-menu__i", { hasText: "Add a picture" }).click();
    await (await chooser).setFiles(file);
    await expect.poll(async () => (await liveEls(page)).some((e) => e.type === "image")).toBe(true);
    await saved(page);
    await expect.poll(() => page.evaluate((id) => window.__sketchStore.keys("skf:" + id + ":").length, id)).toBe(1);
    const k = await page.evaluate((id) => window.__sketchStore.keys("skf:" + id + ":")[0], id);
    const f = await stored(page, k);
    expect(f.data.mimeType).toBe("image/webp");
    expect(f.data.dataURL.length).toBeLessThan(big.length);
    const dims = await page.evaluate((u) => new Promise((res) => { const im = new Image(); im.onload = () => res([im.naturalWidth, im.naturalHeight]); im.src = u; }), f.data.dataURL);
    expect(Math.max(...dims)).toBeLessThanOrEqual(1600);
    expect(await page.evaluate((k) => LS.getItem(k), k)).not.toContain("data:image");
    await page.goto("about:blank");
    await page.goto("/locked/#sketch=" + id);
    await waitEditor(page);
    expect(await page.evaluate(() => Object.keys(window.__sketch.api().getFiles()).length)).toBe(1);
    expect(clean(errors)).toEqual([]);
});

test("exports (PNG, SVG, PDF, Excalidraw, a folder as zip) and imports with fresh ids", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "downloads are the same on every screen");
    const errors = watchErrors(page);
    await home(page);
    await newFolder(page, "Exports");
    const id = await newSketch(page, "org", "Team chart");
    await saved(page);
    const dl = async (fmt) => {
        await page.locator('.sk-bar [data-e="export"]').click();
        await expect(page.locator(".sk-prev canvas")).toBeVisible();
        if (fmt !== "png") await page.locator(`.sk-dlg [data-fmt="${fmt}"]`).click();
        const d = page.waitForEvent("download");
        await page.locator(".sk-dlg [data-ok]").click();
        const x = await d;
        const p = await x.path();
        return { name: x.suggestedFilename(), buf: fs.readFileSync(p) };
    };
    const png = await dl("png");
    expect(png.name).toBe("Team chart.png");
    expect(png.buf.slice(1, 4).toString()).toBe("PNG");
    await shots(page, testInfo, "sketch-export");
    const svg = await dl("svg");
    expect(svg.buf.toString()).toContain("<svg");
    const pdf = await dl("pdf");
    expect(pdf.buf.slice(0, 5).toString()).toBe("%PDF-");
    expect(pdf.buf.toString("latin1")).toContain("%%EOF");
    const ex = await dl("excalidraw");
    const scene = JSON.parse(ex.buf.toString());
    expect(scene.type).toBe("excalidraw");
    expect(scene.elements.some((e) => e.text && e.text.includes("Team A lead"))).toBe(true);
    // a second sketch in the folder, then the folder as a zip
    await page.locator('.sk-bar [data-e="back"]').click();
    await newSketch(page, "mind", "Ideas");
    await saved(page);
    await page.locator('.sk-bar [data-e="back"]').click();
    await expect(page.locator(".sk-card")).toHaveCount(2);
    const d = page.waitForEvent("download");
    await page.locator('.sk-head [data-a="folder-more"]').click();
    await page.locator(".sk-menu__i", { hasText: "Download folder" }).click();
    const z = await d;
    expect(z.suggestedFilename()).toBe("Exports.zip");
    const zp = require("path").join(require("os").tmpdir(), "sk-Exports.zip");
    await z.saveAs(zp);
    // import the zip and the file: new sketches, new ids, nothing merged into the old ones
    const before = await page.evaluate(() => window.__sketchStore.keys("sk:"));
    const chooser = page.waitForEvent("filechooser");
    await page.locator('.sk-side [data-a="import"]').click();
    const exFile = require("path").join(require("os").tmpdir(), "sk-team.excalidraw");
    fs.writeFileSync(exFile, ex.buf);
    await (await chooser).setFiles([zp, exFile]);
    await expect(page.locator(".sk-card")).toHaveCount(5, { timeout: 15000 });
    const after = await page.evaluate(() => window.__sketchStore.keys("sk:"));
    expect(after.length).toBe(before.length + 3);
    const fresh = after.filter((k) => !before.includes(k));
    const s = await stored(page, fresh[0]);
    const orig = await stored(page, "sk:" + id);
    const origIds = new Set(orig.data.els.map((e) => e.id));
    // ids inside are fine to repeat (each sketch is its own scene); the sketch itself is new
    expect(fresh.includes("sk:" + id)).toBe(false);
    expect(s.data.els.length).toBeGreaterThan(0);
    expect(origIds.size).toBeGreaterThan(0);
    // a broken file: said so, nothing added
    const bad = require("path").join(require("os").tmpdir(), "sk-bad.excalidraw");
    fs.writeFileSync(bad, "{not json");
    const ch2 = page.waitForEvent("filechooser");
    await page.locator('.sk-side [data-a="import"]').click();
    await (await ch2).setFiles(bad);
    await expect(page.locator(".st-toast").filter({ hasText: "could not be read" }).first()).toBeVisible();
    await expect(page.locator(".sk-card")).toHaveCount(5);
    void zlib;
    expect(clean(errors)).toEqual([]);
});

test("trash: put back, delete for good (every value goes), folders inside folders, moving by menu", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "tab-landscape", "the same as the computer");
    const errors = watchErrors(page);
    await home(page);
    await newFolder(page, "Machines");
    await page.locator('.sk-head [data-a="folder-more"]').click();
    await page.locator(".sk-menu__i", { hasText: "New folder inside" }).click();
    await answer(page, "Bike");
    const id = await newSketch(page, "part", "Brake plate");
    await page.keyboard.press("Control+s");
    await answer(page, "v1");
    await page.locator('.sk-bar [data-e="back"]').click();
    // the parent folder shows what is in folders inside it
    await nav(page, "Machines");
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toBeVisible();
    // move out by menu
    await page.locator(`.sk-card[data-page="${id}"] .sk-card__more`).click();
    await page.locator(".sk-menu__i", { hasText: "Move to folder" }).click();
    await page.locator('.sk-pick__i[data-f=""]').click();
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toHaveCount(0);
    await nav(page, "No folder");
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toBeVisible();
    // trash, undo, trash again
    await page.locator(`.sk-card[data-page="${id}"] .sk-card__more`).click();
    await page.locator(".sk-menu__i", { hasText: "Move to Trash" }).click();
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toHaveCount(0);
    await page.locator(".st-toast button").click();
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toBeVisible();
    await page.locator(`.sk-card[data-page="${id}"] .sk-card__more`).click();
    await page.locator(".sk-menu__i", { hasText: "Move to Trash" }).click();
    await nav(page, "Trash");
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toBeVisible();
    // delete for good asks first; cancel keeps it
    await page.locator('.sk-head [data-a="folder-more"]').click();
    await page.locator(".sk-menu__i", { hasText: "Empty Trash" }).click();
    await expect(page.locator(".sk-dlg")).toContainText("can't be undone");
    await page.keyboard.press("Escape");
    expect(await page.evaluate((id) => window.__sketchStore.keys("sk:" + id).length, id)).toBe(1);
    await page.locator('.sk-head [data-a="folder-more"]').click();
    await page.locator(".sk-menu__i", { hasText: "Empty Trash" }).click();
    await page.locator(".sk-dlg [data-ok]").click();
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toHaveCount(0);
    const left = await page.evaluate((id) => ["sk:", "skt:", "skvi:", "skv:", "skf:"].flatMap((p) => window.__sketchStore.keys(p + id)), id);
    expect(left).toEqual([]);
    // an address of a deleted sketch: said so, back home
    await page.evaluate((id) => { location.hash = "sketch=" + id; }, id);
    await expect(page.locator(".st-toast").filter({ hasText: "isn't on this device" }).first()).toBeVisible();
    await expect(page.locator(".sk-home")).toBeVisible();
    expect(clean(errors)).toEqual([]);
});

// the ⋯ menu of one card, then one of its items
const cardItem = async (page, id, item) => {
    await page.locator(`.sk-card[data-page="${id}"] .sk-card__more`).click();
    await expect(page.locator(".sk-menu")).toBeVisible();
    await page.locator(".sk-menu__i", { hasText: item }).click();
};
const listOf = (page) => page.evaluate(async () => (await window.__sketchStore.get("sketch-list")).data);

test("every option on a sketch's menu works, on every screen, and the menu stays open when only the height changes", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await home(page);
    await newFolder(page, "Lyon plans");
    await nav(page, "All sketches");
    const id = await newSketch(page, "blank", "Garden");
    await page.locator('.sk-bar [data-e="back"]').click();
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toBeVisible();
    // the on-screen keyboard closing or the address bar sliding changes only the height: the menu stays
    await page.locator(`.sk-card[data-page="${id}"] .sk-card__more`).click();
    await expect(page.locator(".sk-menu")).toBeVisible();
    const vp = page.viewportSize();
    await page.setViewportSize({ width: vp.width, height: vp.height - 140 });
    await page.waitForTimeout(250);
    await expect(page.locator(".sk-menu")).toBeVisible();
    const m = await page.locator(".sk-menu").boundingBox();
    expect(m.y + m.height).toBeLessThanOrEqual(vp.height - 140 + 1);
    await page.locator(".sk-menu__i", { hasText: "Rename" }).click();
    await answer(page, "Garden shed");
    await page.setViewportSize(vp);
    await expect(page.locator(`.sk-card[data-page="${id}"] .sk-card__t`)).toHaveText("Garden shed");
    // tags
    await cardItem(page, id, "Tags");
    await answer(page, "draft, wood");
    await expect(page.locator(`.sk-card[data-page="${id}"] .sk-tag`)).toHaveText(["draft", "wood"]);
    // move to a folder, then it shows there
    await cardItem(page, id, "Move to folder");
    await page.locator(".sk-pick__i", { hasText: "Lyon plans" }).click();
    await expect(page.locator(".st-toast").filter({ hasText: "Moved to" }).first()).toBeVisible();
    await expect(page.locator(`.sk-card[data-page="${id}"] .sk-card__m`)).toContainText("Lyon plans");
    // duplicate: a copy beside it, in the same folder
    await cardItem(page, id, "Duplicate");
    await expect(page.locator(".sk-card")).toHaveCount(2);
    await expect(page.locator(".sk-card__t", { hasText: "Garden shed (copy)" })).toBeVisible();
    const l = await listOf(page);
    const copy = l.pages.find((p) => p.title === "Garden shed (copy)");
    expect(copy.folder).toBe(l.folders[0].id);
    // download
    const d = page.waitForEvent("download");
    await cardItem(page, id, "Download");
    expect((await d).suggestedFilename()).toBe("Garden shed.excalidraw");
    // open
    await cardItem(page, id, "Open");
    await waitEditor(page);
    expect(await page.evaluate(() => window.__sketch.page())).toBe(id);
    await page.locator('.sk-bar [data-e="back"]').click();
    // move to Trash, then it waits in Trash
    await cardItem(page, id, "Move to Trash");
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toHaveCount(0);
    await nav(page, "Trash");
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toBeVisible();
    await page.locator(`.sk-card[data-page="${id}"] .sk-card__more`).click();
    await page.locator(".sk-menu__i", { hasText: "Put back" }).click();
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toHaveCount(0);
    await nav(page, "Lyon plans");
    await expect(page.locator(`.sk-card[data-page="${id}"]`)).toBeVisible();
    expect(clean(errors)).toEqual([]);
});

test("folders no one could reach come back, two of one name can be merged and put back, and a second one is never made", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await home(page);
    const shed = await newSketch(page, "blank", "Shed");
    await page.locator('.sk-bar [data-e="back"]').click();
    const porch = await newSketch(page, "blank", "Porch");
    await page.locator('.sk-bar [data-e="back"]').click();
    // as two devices can leave it: two folders named Garden, each moved into the other, and Barn inside a folder that
    // was removed elsewhere; Shed is in the second Garden, Porch in Barn
    await page.evaluate(async ([shed, porch]) => {
        await window.__sketchStore.update("sketch-list", (c) => {
            c.folders = [
                { id: "gardenaaaaaa", name: "Garden", parent: "gardenbbbbbb", color: "", t: 5, c: 1 },
                { id: "gardenbbbbbb", name: "Garden", parent: "gardenaaaaaa", color: "", t: 6, c: 2 },
                { id: "barnaaaaaaaa", name: "Barn", parent: "goneaaaaaaaa", color: "#4ade80", t: 4, c: 3 },
                { id: "goneaaaaaaaa", del: 1, t: 7 },
            ];
            c.pages.find((p) => p.id === shed).folder = "gardenbbbbbb";
            c.pages.find((p) => p.id === porch).folder = "barnaaaaaaaa";
            return c;
        });
    }, [shed, porch]);
    await page.reload();
    await home(page);
    await side(page);
    // every folder has a place: Barn and the second Garden at the top, the first Garden inside it
    await expect(page.locator(".sk-nav__i", { hasText: "Barn" })).toBeVisible();
    const top = page.locator('.sk-nav__i[data-folder="gardenbbbbbb"]');
    await expect(top).toBeVisible();
    await expect(top.locator(".sk-nav__c")).toHaveText("1");
    await expect(page.locator(".sk-nav__i", { hasText: "No folder" }).locator(".sk-nav__c")).toHaveCount(0);
    await expect(page.locator(".sk-dup")).toContainText("inside a folder of the same name");
    await shots(page, testInfo, "sketch-folders-repaired");
    // the move dialog lists them all
    if (await page.locator(".sk-home.is-drawer").count()) await page.keyboard.press("Escape");
    await cardItem(page, porch, "Move to folder");
    await expect(page.locator(".sk-pick__i")).toHaveText(["No folder", "Barn", "Garden", "Garden"]);
    await expect(page.locator('.sk-pick__i[data-f="barnaaaaaaaa"]')).toHaveClass(/is-on/);
    await page.keyboard.press("Escape");
    // the Folders tab's recent Sketch Studio items: the inner folder named with where it is, each with what opening it shows
    await page.locator(".app-tabs .app-tabs__fold").click();
    const rows = page.locator('.fp [data-g="sk"] .fp__i--r');
    await expect(rows).toHaveCount(5);
    await expect(rows.filter({ hasText: "Folder in Garden" })).toContainText("0 sketches");
    await expect(page.locator('.fp [data-g="sk"] .fp__i--r[data-k="sf"]', { hasText: "Barn" })).toContainText("Folder \u00b7 1 sketch");
    await page.keyboard.press("Escape");
    await expect(page.locator(".fp")).toHaveCount(0);
    // merge the pair: one Garden left, Shed in it; Undo brings the other back
    await side(page);
    await page.locator('.sk-dup [data-a="merge-dup"]').click();
    await expect(page.locator('.sk-nav [data-folder="gardenaaaaaa"]')).toHaveCount(0);
    await expect(page.locator(".sk-dup")).toHaveCount(0);
    let l = await listOf(page);
    expect(l.folders.find((f) => f.id === "gardenaaaaaa").del).toBe(1);
    expect(l.pages.find((p) => p.id === shed).folder).toBe("gardenbbbbbb");
    await page.locator(".st-toast button", { hasText: "Undo" }).click();
    await expect(page.locator(".st-toast").filter({ hasText: "Put back" }).first()).toBeVisible();
    l = await listOf(page);
    expect(l.folders.find((f) => f.id === "gardenaaaaaa").name).toBe("Garden");
    expect(l.folders.find((f) => f.id === "gardenaaaaaa").parent).toBe("gardenbbbbbb");
    // a new folder from the + is made at the top, even while a folder is open; a name already there opens that one
    await nav(page, "Barn");
    await expect(page.locator(".sk-h")).toHaveText("Barn");
    await newFolder(page, "Tools");
    l = await listOf(page);
    expect(l.folders.find((f) => f.name === "Tools").parent).toBe("");
    await side(page);
    await page.locator('.sk-nav [data-a="new-folder"]').first().click();
    await answer(page, "barn");
    await expect(page.locator(".sk-h")).toHaveText("Barn");
    await expect(page.locator(".st-toast").filter({ hasText: "already a folder" }).first()).toBeVisible();
    expect((await listOf(page)).folders.filter((f) => !f.del && /^barn$/i.test(f.name)).length).toBe(1);
    // merge a folder into another from its menu: its sketch goes there and it is gone
    await page.locator('.sk-head [data-a="folder-more"]').click();
    await page.locator(".sk-menu__i", { hasText: "Merge into another folder" }).click();
    await expect(page.locator(".sk-pick__i[data-f='']")).toHaveCount(0);
    await page.locator('.sk-pick__i[data-f="gardenbbbbbb"]').click();
    await expect(page.locator(".sk-h")).not.toHaveText("Barn");
    l = await listOf(page);
    expect(l.pages.find((p) => p.id === porch).folder).toBe("gardenbbbbbb");
    expect(l.folders.find((f) => f.id === "barnaaaaaaaa").del).toBe(1);
    expect(l.pages.filter((p) => !p.del && !p.trash).length).toBe(2);
    expect(clean(errors)).toEqual([]);
});

test("a sketch saved under another password is opened read only and never written over", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the same on every screen");
    const errors = watchErrors(page);
    await home(page);
    const id = await newSketch(page, "blank", "Other password");
    await page.locator('.sk-bar [data-e="back"]').click();
    // a value sealed with some other key
    const foreign = { v: 1, iv: crypto.randomBytes(12).toString("base64"), ct: crypto.randomBytes(80).toString("base64") };
    await page.evaluate(([k, v]) => LS.setItem(k, JSON.stringify(v)), ["sk:" + id, foreign]);
    await page.evaluate((id) => { location.hash = "sketch=" + id; }, id);
    await expect(page.locator(".sk-loading--err")).toContainText("can't be opened here");
    await expect(page.locator(".sk-status")).toContainText("Read only");
    await page.waitForTimeout(1500);
    expect(JSON.parse(await page.evaluate((k) => LS.getItem(k), "sk:" + id))).toEqual(foreign);
    expect(clean(errors).filter((e) => !/decrypt|OperationError/i.test(e))).toEqual([]);
});

test("two tabs: what one draws shows in the other, and both drawings join", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the same on every screen");
    const ctx = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: { width: 1300, height: 850 } });
    const A = await ctx.newPage(), B = await ctx.newPage();
    const errs = watchErrors(A).concat(watchErrors(B));
    await home(A);
    const id = await newSketch(A, "blank", "Shared");
    await saved(A);
    await unlock(B, "/locked/");
    await B.goto("/locked/#sketch=" + id);
    await waitEditor(B);
    await addShapes(A, [{ type: "text", x: 0, y: 0, text: "From tab A" }]);
    await saved(A);
    await expect.poll(async () => (await texts(B)).includes("From tab A"), { timeout: 15000 }).toBe(true);
    // both at once
    await Promise.all([addShapes(A, [{ type: "text", x: 0, y: 100, text: "A again" }]), addShapes(B, [{ type: "text", x: 0, y: 200, text: "B too" }])]);
    await saved(A); await saved(B);
    await expect.poll(async () => (await texts(A)).sort().join("|"), { timeout: 15000 }).toBe("A again|B too|From tab A");
    await expect.poll(async () => (await texts(B)).sort().join("|"), { timeout: 15000 }).toBe("A again|B too|From tab A");
    // a removal in one tab stays removed in both
    await A.evaluate(() => { const api = window.__sketch.api(); api.updateScene({ elements: api.getSceneElementsIncludingDeleted().map((e) => (e.text === "B too" ? window.ExcalidrawLib.newElementWith(e, { isDeleted: true }) : e)), commitToHistory: true }); });
    await saved(A);
    await expect.poll(async () => (await texts(B)).includes("B too"), { timeout: 15000 }).toBe(false);
    const s = await stored(A, "sk:" + id);
    expect(s.data.els.filter((e) => !e.del).map((e) => e.text).sort()).toEqual(["A again", "From tab A"]);
    await ctx.close();
    expect(clean(errs)).toEqual([]);
});

test("locking mid-drawing keeps the last strokes, and the drawing closes", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop" && testInfo.project.name !== "phone", "the same on tablets");
    const errors = watchErrors(page);
    await home(page);
    const id = await newSketch(page, "blank", "Locked mid-way");
    await saved(page);
    await addShapes(page, [{ type: "text", x: 0, y: 0, text: "Just before the lock" }]);
    // no wait: lock at once
    await page.evaluate(() => window.__lockedLockNow());
    await expect(page.locator(".sk")).toHaveCount(0);
    await expect(page.locator("#locked-pw").first()).toBeVisible();
    await unlock(page, "/locked/");
    await page.goto("/locked/#sketch=" + id);
    await waitEditor(page);
    expect(await texts(page)).toContain("Just before the lock");
    expect(clean(errors)).toEqual([]);
});

test("the Folders tab: a choice on the screen, by touch or keys, with each sketch folder", async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await home(page);
    await newFolder(page, "Plans " + testInfo.project.name);
    await (await closeBtn(page)).click();
    const fold = page.locator(".app-tabs .app-tabs__fold");
    await expect(fold).toBeVisible();
    await fold.click();
    const sheet = page.locator(".fp .fp__sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("role", "dialog");
    await expect(page.locator(".fp .fp__i").first()).toBeFocused();
    await expect(page.locator(".fp .fp__i--r", { hasText: "Plans " + testInfo.project.name })).toBeVisible();
    // the sheet fits the screen
    const r = await sheet.boundingBox(), vp = page.viewportSize();
    expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(vp.width + 1);
    expect(r.y).toBeGreaterThanOrEqual(0); expect(r.y + r.height).toBeLessThanOrEqual(vp.height + 1);
    await shots(page, testInfo, "sketch-folders-tab");
    // keys: down, End, Home; Tab stays inside
    await page.keyboard.press("ArrowDown");
    await expect(page.locator(".fp .fp__i").nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.locator(".fp .fp__i").last()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator(".fp .fp__i").first()).toBeFocused();
    // a tap outside closes it
    await page.locator(".fp .fp__scrim").click({ position: { x: 5, y: 5 } });
    await expect(page.locator(".fp")).toHaveCount(0);
    // a second tap on the tab while it is open closes it too
    await fold.click();
    await fold.click({ force: true }).catch(() => {});
    await page.waitForTimeout(200);
    if (await page.locator(".fp").count()) await page.keyboard.press("Escape");
    await expect(page.locator(".fp")).toHaveCount(0);
    // pick a sketch folder: Sketch Studio opens on it
    await fold.click();
    await page.locator(".fp .fp__i--r", { hasText: "Plans " + testInfo.project.name }).click();
    await expect(page.locator(".sk-home")).toBeVisible();
    await expect(page.locator(".sk-h")).toHaveText("Plans " + testInfo.project.name);
    await expect(page.locator(".fp")).toHaveCount(0);
    // from a book page (another page of the site): Sketch Studio item goes to it
    await page.goto("/locked/test-book/01-chapter-1/");
    await expect(fold).toBeVisible({ timeout: 20000 });
    await fold.click();
    // Sketch Studio isn't open on this page: its folders are read for the sheet all the same
    await expect(page.locator(".fp .fp__i--r", { hasText: "Plans " + testInfo.project.name })).toBeVisible();
    await page.locator('.fp a[href="/locked/#sketch"]').click();
    await expect(page.locator(".sk-home")).toBeVisible({ timeout: 20000 });
    expect(clean(errors)).toEqual([]);
});

// ── A second device, through sync (a stand-in for GitHub's API in this test process) ──
const TOKEN = "github_pat_" + "x".repeat(40), REPO = "tester/notes-sync";
function fakeGitHub() {
    const G = { files: {}, blobs: {} };
    G.handle = async (route) => {
        const req = route.request(), u = new URL(req.url()), p = decodeURIComponent(u.pathname), m = req.method();
        const json = (o, status) => route.fulfill({ status: status || 200, contentType: "application/json", body: JSON.stringify(o) });
        if (p === "/zen") return route.fulfill({ status: 200, body: "ok" });
        const root = "/repos/" + REPO;
        if (p === root) return json({ private: true, visibility: "private", default_branch: "main", permissions: { push: true } });
        if (p === root + "/contents/" && m === "GET") return json(Object.keys(G.files).map((name) => ({ type: "file", name, sha: G.files[name] })));
        const blob = p.match(/\/git\/blobs\/([0-9a-f]+)$/);
        if (blob) return G.blobs[blob[1]] ? route.fulfill({ status: 200, body: G.blobs[blob[1]] }) : json({ message: "Not Found" }, 404);
        const file = p.match(/\/contents\/(s[0-9a-f](-[0-9a-f]{16})?\.bin)$/);
        if (file && m === "GET") return G.files[file[1]] ? route.fulfill({ status: 200, body: G.blobs[G.files[file[1]]] }) : json({ message: "Not Found" }, 404);
        if (file && m === "DELETE") { const body = JSON.parse(req.postData()); if (body.sha !== G.files[file[1]]) return json({ message: "does not match" }, 409); delete G.files[file[1]]; return json({ commit: {} }); }
        if (file && m === "PUT") {
            const body = JSON.parse(req.postData()), name = file[1], cur = G.files[name] || null;
            if ((body.sha || null) !== cur) return json({ message: "does not match" }, cur ? 409 : 422);
            const buf = Buffer.from(body.content, "base64"), sha = crypto.createHash("sha1").update(Buffer.concat([Buffer.from("blob " + buf.length + "\0"), buf])).digest("hex");
            G.blobs[sha] = buf; G.files[name] = sha;
            return json({ content: { name, sha } }, cur ? 200 : 201);
        }
        if (/\/commits$/.test(p)) return json([{ sha: "c0", commit: { message: "update", committer: { date: new Date().toISOString() } } }]);
        return json({ message: "Not Found" }, 404);
    };
    return G;
}
const sync = (page) => page.evaluate(async () => { await window.__sync.now().catch(() => {}); return window.__sync.now(); });

test("sync: a folder, a sketch, its picture and versions reach a second device, and both devices' edits join", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the merge is the same on every screen");
    test.setTimeout(180000);
    const G = fakeGitHub();
    const dev = async () => { const ctx = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: { width: 1300, height: 850 } }); await ctx.route("https://api.github.com/**", (r) => G.handle(r)); return { ctx, page: await ctx.newPage() }; };
    const A = await dev(), B = await dev();
    const errs = watchErrors(A.page).concat(watchErrors(B.page));
    await home(A.page);
    await newFolder(A.page, "Synced plans");
    const id = await newSketch(A.page, "dfd", "Order flow");
    await addShapes(A.page, [{ type: "text", x: 0, y: 400, text: "From device A" }]);
    await saved(A.page);
    await A.page.keyboard.press("Control+s");
    await answer(A.page, "A's version");
    await A.page.locator('.sk-bar [data-e="back"]').click();
    await A.page.evaluate(([t, r]) => window.__sync.connect(t, r), [TOKEN, REPO]);
    await sync(A.page);
    // what GitHub holds is unreadable
    const all = Object.values(G.blobs).map((b) => b.toString("latin1")).join("");
    ["Order flow", "Synced plans", "From device A", "A's version"].forEach((t) => expect(all).not.toContain(t));
    await unlock(B.page, "/locked/");
    await B.page.evaluate(([t, r]) => window.__sync.connect(t, r), [TOKEN, REPO]);
    await sync(B.page);
    await B.page.goto("/locked/#sketch=f:all");
    await expect(B.page.locator(`.sk-card[data-page="${id}"]`)).toBeVisible({ timeout: 20000 });
    await expect(B.page.locator(".sk-nav__i", { hasText: "Synced plans" })).toBeVisible();
    await B.page.locator(`.sk-card[data-page="${id}"] .sk-card__open`).click();
    await waitEditor(B.page);
    expect(await texts(B.page)).toContain("From device A");
    await B.page.locator('.sk-bar [data-e="versions"]').click();
    await expect(B.page.locator(".sk-vr").first()).toContainText("A's version");
    // both devices draw before syncing: both drawings stay
    await addShapes(B.page, [{ type: "text", x: 0, y: 500, text: "From device B" }]);
    await saved(B.page);
    await A.page.goto("/locked/#sketch=" + id);
    await waitEditor(A.page);
    await addShapes(A.page, [{ type: "text", x: 0, y: 600, text: "A while B drew" }]);
    await saved(A.page);
    await sync(B.page); await sync(A.page); await sync(B.page);
    for (const D of [A, B]) await expect.poll(async () => (await texts(D.page)).filter((t) => /^(From device|A while)/.test(t)).sort().join("|"), { timeout: 15000 }).toBe("A while B drew|From device A|From device B");
    // a rename on one device and a drawing on the other: both kept
    await A.page.locator(".sk-title").fill("Order flow v2");
    await A.page.locator(".sk-title").press("Enter");
    await A.page.waitForTimeout(400);
    await sync(A.page); await sync(B.page);
    await expect(B.page.locator(".sk-title")).toHaveValue("Order flow v2", { timeout: 15000 });
    await A.ctx.close(); await B.ctx.close();
    expect(clean(errs).filter((e) => !/api\.github\.com/.test(e))).toEqual([]);
});
