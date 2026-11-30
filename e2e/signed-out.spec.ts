import { expect, test } from "@playwright/test";
import { skipNoServer } from "./env";

test.describe("signed out", () => {
  test.skip(!!skipNoServer, skipNoServer);

  test("visiting /library sends you to sign-in", async ({ page }) => {
    await page.goto("/library");
    // Local sign-in page (NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in) or Clerk's hosted Account Portal.
    await expect(page).toHaveURL(/\/sign-in|accounts\.dev/);
  });

  test("top bar shows Marketplace and Demo; footer links to the Project report", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link")).toHaveText(["Marketplace", "Demo"]);
    const footer = page.getByRole("navigation", { name: "Footer" });
    await expect(footer.getByRole("link", { name: "Project report" })).toHaveAttribute("href", "/report");
  });

  test("home page: the plain-words section explains Hangar, and the top bar has a single Sign in", async ({ page }) => {
    await page.goto("/");
    const plain = page.locator("section#plain-words");
    await expect(plain.getByRole("heading", { level: 2, name: "What Hangar does" })).toBeVisible();
    await expect(plain.getByText("In plain words")).toBeVisible();
    await expect(plain.getByText("is an AI assistant that works inside the folders on your computer.")).toBeVisible();
    await expect(plain.getByText("Hangar saves your harness to your account and puts it into any new folder with one command.")).toBeVisible();
    await expect(plain.getByText("Without Hangar")).toBeVisible();
    await expect(plain.getByText("With Hangar", { exact: true })).toBeVisible();

    // One account slot: one Sign in button on the whole page, and no Sign up link competing with it in the top bar.
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toHaveCount(1);
    await expect(page.locator("header").getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await expect(page.locator("header").getByRole("link", { name: /sign up|get started/i })).toHaveCount(0);
  });

  test("home page: no stats strip, and the launch sequence uses plain words", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Safety rules lost")).toHaveCount(0);
    // "How it works" jumps to the plain-words section.
    await expect(page.getByRole("link", { name: "How it works" })).toHaveAttribute("href", "#plain-words");
    await expect(page.getByText(/deny rules lost/i)).toHaveCount(0);
    // Slash commands stay in the terminal mockups, not the first sections.
    await expect(page.locator("section#how").getByText(/mcp__hangar/)).toHaveCount(0);
  });

  test("/demo walkthrough: step buttons jump, Pause stops it, and reduced motion shows still frames", async ({ page }) => {
    await page.goto("/demo");
    const step3 = page.getByRole("button", { name: /^Step 3:/ });
    test.skip((await step3.count()) === 0, "A real demo video is set, so the walkthrough isn't shown");
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
    // Picking a step while paused shows that step's finished frame, not a blank stage.
    await step3.click();
    await expect(step3).toHaveAttribute("aria-current", "step");
    await expect(page.getByText("Claude now works your way in this folder.").first()).toBeVisible();
    // Screen readers get all three steps as text.
    await expect(page.locator("ol.sr-only li")).toHaveCount(3);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(step3).toBeHidden();
    await expect(page.getByText("The project gets your rules, skills and tools").last()).toBeVisible();
  });

  test("/about and /process redirect to /report", async ({ page }) => {
    for (const old of ["/about", "/process"]) {
      await page.goto(old);
      await expect(page).toHaveURL(/\/report$/);
      await expect(page.getByRole("heading", { level: 1, name: "Project report" })).toBeVisible();
    }
    await expect(page.locator("#v2-plan")).toBeVisible();
    await expect(page.locator("#what-changed")).toBeVisible();
  });

  test("/demo shows the video slot, the point, and one Sign in button", async ({ page }) => {
    await page.goto("/demo");
    await expect(page).toHaveTitle("Demo · Hangar");
    await expect(page.getByRole("heading", { level: 1, name: "Demo" })).toBeVisible();
    // With no video configured in src/lib/demo-video.ts the slot plays the animated walkthrough; with one, an embed.
    const slot = page.getByRole("button", { name: /^Step 1:/ }).or(page.locator('iframe[src*="youtube-nocookie.com"], video'));
    await expect(slot.first()).toBeVisible();
    await expect(page.getByText(/coming soon/i)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Stop rebuilding your agent's environment" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Sign in to try it/ })).toBeVisible();
    // The long walkthrough starts collapsed.
    await expect(page.getByText("Advanced: use a token instead")).toBeHidden();
    await page.getByText("Full walkthrough for testers").click();
    await expect(page.getByText("Advanced: use a token instead")).toBeVisible();
  });

  test("MCP rejects a missing or unknown token with 401", async ({ request }) => {
    const body = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "hangar-e2e", version: "0.0.0" } } };
    const headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };

    const none = await request.post("/api/mcp", { headers, data: body });
    expect(none.status()).toBe(401);

    // Well-formed but never issued, so the lookup runs against the database and finds nothing.
    const unknown = await request.post("/api/mcp", {
      headers: { ...headers, Authorization: `Bearer hk_${"x".repeat(32)}` },
      data: body,
    });
    expect(unknown.status()).toBe(401);
    expect((await unknown.json()).error.code).toBe(-32001);

    // A forged OAuth-looking token is rejected by Clerk (bad signature), not accepted.
    const forged = await request.post("/api/mcp", {
      headers: { ...headers, Authorization: "Bearer eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyXzEifQ.c2ln" },
      data: body,
    });
    expect(forged.status()).toBe(401);
  });

  test("MCP 401 tells Claude Code where to sign in (OAuth discovery)", async ({ request, baseURL }) => {
    const res = await request.post("/api/mcp", {
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    expect(res.status()).toBe(401);
    const challenge = res.headers()["www-authenticate"] ?? "";
    const metadataUrl = /resource_metadata="([^"]+)"/.exec(challenge)?.[1];
    expect(metadataUrl, challenge).toBe(`${new URL(baseURL!).origin}/.well-known/oauth-protected-resource/api/mcp`);

    for (const path of ["/.well-known/oauth-protected-resource/api/mcp", "/.well-known/oauth-protected-resource"]) {
      const meta = await request.get(path);
      expect(meta.status()).toBe(200);
      const json = await meta.json();
      expect(json.resource).toBe(`${new URL(baseURL!).origin}/api/mcp`);
      expect(json.authorization_servers[0]).toMatch(/^https:\/\//);
    }
  });
});
