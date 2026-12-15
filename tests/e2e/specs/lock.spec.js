const { test, expect } = require("@playwright/test");
const { watchErrors, unlock, shots, PASSWORD } = require("./helpers");

test("idle lock: after 30 minutes away a key kept for 7 days is forgotten", async ({ page }) => {
    const errors = watchErrors(page);
    await unlock(page, "/locked/", { keep: "7" });
    expect(await page.evaluate(() => window.__lockIdle.get())).toBe(30); // on by default
    // Back within the time: opens by itself
    await page.reload();
    await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 20000 });
    // Away for 40 minutes: asks again, and the kept key is gone
    await page.evaluate(() => localStorage.setItem("lock-active", String(Date.now() - 40 * 60000)));
    await page.reload();
    await expect(page.locator("[data-locked-form]")).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.locator("[data-locked-content]")).toBeHidden();
    await page.reload();
    await page.waitForTimeout(1500);
    await expect(page.locator("[data-locked-content]")).toBeHidden();
    // The password still opens it
    await unlock(page, "/locked/");
    await expect(page.locator(".lib-card").first()).toBeVisible();
    expect(errors).toEqual([]);
});

// A virtual platform authenticator with PRF stands in for the fingerprint sensor
test("fingerprint unlock: set up with the password, unlock, failure falls back to the password", async ({ page, browserName }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "one size is enough for the unlock logic");
    const errors = watchErrors(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: true } });
    await page.goto("/locked/");
    const box = page.locator(".locked__bioset input");
    await expect(box).toBeVisible({ timeout: 15000 });
    await shots(page, testInfo, "lock-screen-bio-offer");
    await box.check();
    await page.fill("#locked-pw", PASSWORD);
    await page.locator('[data-locked-form] button[type="submit"]').click();
    await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
    const rec = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open("locked-bio", 1); r.onsuccess = () => { const q = r.result.transaction("b").objectStore("b").getAll(); q.onsuccess = () => res(q.result.map((x) => Object.keys(x).sort().join(","))); }; r.onerror = () => res(null); }));
    expect(rec && rec.length, "no fingerprint record").toBe(1);
    expect(rec[0]).toBe("at,ct,id,iv,ps,v"); // ids, salt and sealed bytes only
    // Lock, then the fingerprint opens it (by itself on load, or with the button)
    await page.evaluate(() => window.__lockedLockNow());
    await expect(page.locator(".locked__bio")).toBeVisible();
    await shots(page, testInfo, "lock-screen-bio");
    await page.locator(".locked__bio").click();
    await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 15000 });
    // A failed check: a message, and the password still works
    await page.evaluate(() => window.__lockedLockNow());
    await cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: false });
    await page.locator(".locked__bio").click();
    await expect(page.locator("[data-locked-error]")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("[data-locked-content]")).toBeHidden();
    await shots(page, testInfo, "lock-screen-bio-failed");
    await page.fill("#locked-pw", PASSWORD);
    await page.locator('[data-locked-form] button[type="submit"]').click();
    await expect(page.locator("[data-locked-content]")).toBeVisible({ timeout: 30000 });
    // Turned off in the Data dialog
    await page.evaluate(() => window.__bio.off());
    await page.evaluate(() => window.__lockedLockNow());
    await expect(page.locator(".locked__bio")).toBeHidden();
    expect(errors).toEqual([]);
});
