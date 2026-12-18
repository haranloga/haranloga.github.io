const { test, expect } = require("@playwright/test");
const { watchErrors, unlock } = require("./helpers");

// Which model answers, and what happens when one can't: the AI is a stand-in that answers as the plan for each
// model says (ok, busy 503, daily limit 429, project switched off 403). Logic only, so it runs at one size.
const GEM = "AIzaTestKeyForBrowserTests0123456789";
const GROQ = "gsk_TestKeyForBrowserTests0123456789abcd";
const sse = (obj) => "data: " + JSON.stringify(obj) + "\r\n\r\n";

async function fake(page, plan, calls) {
    await page.route(/api\.groq\.com\/openai\/v1\/models/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ id: "openai/gpt-oss-120b" }, { id: "qwen/qwen3.8-27b" }, { id: "openai/gpt-oss-20b" }] }) }));
    await page.route(/api\.groq\.com\/openai\/v1\/chat\/completions/, async (r) => {
        const m = JSON.parse(r.request().postData() || "{}").model;
        calls.push("groq:" + m);
        const how = plan[m] || "ok";
        if (how === "limit") return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { message: "Rate limit reached for tokens per day (TPD)" } }) });
        return r.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: sse({ choices: [{ delta: { content: "From " + m + ": the counter is read before the database." } }] }) + "data: [DONE]\r\n\r\n" });
    });
    await page.route(/generativelanguage\.googleapis\.com/, async (r) => {
        const m = r.request().url().replace(/\?.*$/, "").split("/models/")[1].split(":")[0];
        calls.push("gemini:" + m);
        const how = plan[m] || "ok";
        if (how === "busy") return r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: 503, message: "The model is overloaded.", status: "UNAVAILABLE" } }) });
        if (how === "limit") return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { code: 429, message: "Quota exceeded for requests per day", status: "RESOURCE_EXHAUSTED" } }) });
        if (how === "off") return r.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { code: 403, message: "Generative Language API has not been used in project 1 before or it is disabled.", status: "PERMISSION_DENIED", details: [{ reason: "SERVICE_DISABLED" }] } }) });
        return r.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: sse({ candidates: [{ content: { parts: [{ text: "From " + m + ": the counter is read before the database." }] } }] }) });
    });
}
async function saveKey(page, key) {
    await page.evaluate(() => window.__aiKeys());
    await page.locator(".ai-card #ai-k").fill(key);
    await page.locator('.ai-card [data-act="savekey"]').click();
    await expect(page.locator(".ai-card")).toBeHidden();
}
const ask = (page, mode) => page.evaluate(async (mode) => {
    localStorage.removeItem("ai-cool");
    const st = [];
    const r = await window.__aiStream("Explain the counter in one line.", { mode, onStatus: (s) => st.push(s) });
    return { text: r.text || "", by: r.by || "", msg: r.msg || "", st };
}, mode);

test("Ask AI: Groq answers first in each place, a busy Gemini is skipped at once, then the next model answers", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "model choice is the same at every size");
    const errors = watchErrors(page);
    const plan = {}, calls = [];
    await fake(page, plan, calls);
    await unlock(page, "/locked/test-notebook/");
    await saveKey(page, GEM);
    await saveKey(page, GROQ);

    // Notes: gpt-oss-120b on Groq first
    let r = await ask(page, "notes");
    expect(r.by).toBe("gpt-oss 120B (Groq)");
    expect(calls).toEqual(["groq:openai/gpt-oss-120b"]);

    // Code: Qwen on Groq first
    calls.length = 0;
    r = await ask(page, "code");
    expect(r.by).toBe("Qwen 3.8 27B (Groq)");
    expect(calls).toEqual(["groq:qwen/qwen3.8-27b"]);

    // Notes, gpt-oss-120b out of free use for today: Qwen answers
    calls.length = 0; plan["openai/gpt-oss-120b"] = "limit";
    r = await ask(page, "notes");
    expect(r.by).toBe("Qwen 3.8 27B (Groq)");
    expect(calls).toEqual(["groq:openai/gpt-oss-120b", "groq:qwen/qwen3.8-27b"]);

    // Code, both Groq models used up and Gemini 3.8 busy: asked only once, then Gemini 3.6 Flash answers
    calls.length = 0; plan["qwen/qwen3.8-27b"] = "limit"; plan["gemini-3.8-flash"] = "busy";
    r = await ask(page, "code");
    expect(r.by).toBe("Gemini 3.6 Flash");
    expect(calls).toEqual(["groq:qwen/qwen3.8-27b", "groq:openai/gpt-oss-120b", "gemini:gemini-3.8-flash", "gemini:gemini-3.6-flash"]);
    expect(r.st.join(" | ")).not.toContain("asking again");

    // Notes, the Gemini project switched off: no other Gemini model is tried, gpt-oss-20b on Groq answers
    calls.length = 0; plan["gemini-3.8-flash"] = "off";
    r = await ask(page, "notes");
    expect(r.by).toBe("gpt-oss 20B (Groq)");
    expect(calls).toEqual(["groq:openai/gpt-oss-120b", "groq:qwen/qwen3.8-27b", "gemini:gemini-3.8-flash", "groq:openai/gpt-oss-20b"]);

    // Everything out of free use: one plain message, no answer made up
    calls.length = 0;
    for (const m of ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-flash-latest", "openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]) plan[m] = "limit";
    r = await ask(page, "notes");
    expect(r.text).toBe("");
    expect(r.msg).toMatch(/free limit is used up/);
    console.log("AICHAIN all-limited calls: " + calls.join(", "));
    expect(errors).toEqual([]);
});
