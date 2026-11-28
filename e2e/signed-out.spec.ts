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
    // With no video configured in src/lib/demo-video.ts the slot shows a placeholder; with one, an embed.
    const slot = page.getByText("Demo video coming soon").or(page.locator('iframe[src*="youtube-nocookie.com"], video'));
    await expect(slot.first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "The point, in 30 seconds" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Sign in to try it/ })).toBeVisible();
    // The long walkthrough starts collapsed.
    await expect(page.getByText("Make token and show command")).toBeHidden();
    await page.getByText("Full walkthrough for testers").click();
    await expect(page.getByText("Make token and show command")).toBeVisible();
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
  });
});
