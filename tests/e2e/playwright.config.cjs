// Browser tests of the locked study app, on a test library (see build-test-site.cjs).
//   node tests/e2e/build-test-site.cjs /tmp/site-test
//   SITE=/tmp/site-test/html npx playwright test -c tests/e2e/playwright.config.cjs
const { defineConfig, devices } = require("@playwright/test");
const site = process.env.SITE || "/tmp/site-test/html";
const sizes = {
    desktop: { viewport: { width: 1440, height: 900 } },
    "tab-portrait": { viewport: { width: 800, height: 1280 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    "tab-landscape": { viewport: { width: 1280, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    phone: { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
};
module.exports = defineConfig({
    testDir: "./specs",
    timeout: 90000,
    expect: { timeout: 15000 },
    fullyParallel: true,
    workers: process.env.CI ? 2 : undefined,
    retries: process.env.CI ? 1 : 0,
    reporter: [["list"], ["html", { open: "never", outputFolder: process.env.REPORT || "/tmp/pw-report" }]],
    outputDir: process.env.RESULTS || "/tmp/pw-results",
    use: {
        baseURL: "http://localhost:8123",
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
        launchOptions: { args: ["--disable-accelerated-2d-canvas", "--disable-gpu"] },
    },
    projects: Object.entries(sizes).map(([name, o]) => ({ name, use: Object.assign({}, devices["Desktop Chrome"], o, { browserName: "chromium" }) })),
    webServer: { command: `python3 -m http.server 8123 --bind 127.0.0.1 --directory ${JSON.stringify(site)}`, url: "http://localhost:8123/", reuseExistingServer: !process.env.CI, timeout: 30000 },
});
