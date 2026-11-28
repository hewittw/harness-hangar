import { expect, test, type Page } from "@playwright/test";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { loadEnvConfig } from "@next/env";
import { AUTH_FILE_A, baseURL, skipNoServer, skipNoSignIn } from "./env";

// The AI guide (#34). These tests never call the Claude API.
// - Signed out: POST /api/guide is refused (401).
// - Signed in, on a server without ANTHROPIC_API_KEY: the guide says it isn't set up, and Combine and
//   Write a skill keep working. Skipped when the key is set (then a real request would cost money).
loadEnvConfig(process.cwd(), true, { info: () => {}, error: console.error });
const keySet = Boolean(process.env.ANTHROPIC_API_KEY);

test.describe("AI guide, signed out", () => {
  test.skip(!!skipNoServer, skipNoServer);

  test("POST /api/guide needs a signed-in user", async ({ request }) => {
    const res = await request.post("/api/guide", { data: { mode: "harness", message: "a setup for my Python projects" } });
    expect(res.status()).toBe(401);
    expect((await res.json()).error).toBe("unauthorized");
  });
});

test.describe.serial("AI guide, signed in, no API key on the server", () => {
  test.skip(!!skipNoSignIn, skipNoSignIn);
  test.skip(keySet, "ANTHROPIC_API_KEY is set; these tests check the not-set-up state");

  let page: Page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ baseURL, storageState: AUTH_FILE_A });
    await setupClerkTestingToken({ context });
    page = await context.newPage();
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  test("Combine shows the guide box with a plain not-set-up note, and picking parts still works", async () => {
    await page.goto("/make");
    await expect(page.getByRole("heading", { level: 2, name: "Describe what you're building" })).toBeVisible();
    await expect(page.getByText("The AI guide isn't set up on this server yet.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Build my harness" })).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2, name: "Or pick parts yourself" })).toBeVisible();
    // The hand-picking composer is still there.
    await expect(page.getByRole("region", { name: "Your harnesses" }).or(page.getByRole("link", { name: "Connect Claude Code" }))).toBeVisible();
  });

  test("the API answers 503 not_configured for a signed-in user", async () => {
    const status = await page.evaluate(async () => {
      const res = await fetch("/api/guide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "skill", message: "x" }) });
      return { status: res.status, body: await res.json() };
    });
    expect(status.status).toBe(503);
    expect(status.body.error).toBe("not_configured");
  });

  test("the API rejects bad bodies before anything else", async () => {
    const r = await page.evaluate(async () => {
      const post = (body: string) => fetch("/api/guide", { method: "POST", headers: { "Content-Type": "application/json" }, body }).then((x) => x.status);
      return [await post("not json"), await post(JSON.stringify({ mode: "admin", message: "x" })), await post(JSON.stringify({ mode: "harness", message: "x".repeat(5000) }))];
    });
    expect(r).toEqual([400, 400, 413]);
  });

  test("Write a skill shows Draft with Claude as not set up, and the examples still fill the form", async () => {
    await page.goto("/skills/new");
    await expect(page.getByText("Draft with Claude")).toBeVisible();
    await expect(page.getByText("The AI guide isn't set up on this server yet.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Draft it" })).toHaveCount(0);
    await page.getByRole("button", { name: "Commit message style" }).click();
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("commit-message-style");
  });
});
