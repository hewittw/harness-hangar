import { expect, test, type Browser, type Page } from "@playwright/test";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { AUTH_FILE_A, AUTH_FILE_B, USER_B_EMAIL, baseURL, env, skipNoRls } from "./env";
import { mcpSession, serviceClient } from "./helpers";

// #36: flows that need a second signed-in user. User B is used only here, so B's setup state
// (tokens, OAuth connections, installs) is not changed by any other test file running at the same time.
// Every row made here is named "e2e-..." and removed in afterAll.

async function signedInPage(browser: Browser, file: string): Promise<Page> {
  const context = await browser.newContext({ baseURL, storageState: file });
  await setupClerkTestingToken({ context });
  return context.newPage();
}

/** Puts user B back at step 1 of Get set up: no tokens, no OAuth sign-ins, nothing installed. Test user rows only. */
async function resetSetup(userB: string) {
  // Destructive (deletes every token and OAuth sign-in of the user): refuse unless user B is a Clerk test user.
  if (!USER_B_EMAIL.toLowerCase().includes("+clerk_test")) {
    throw new Error("Refusing to reset Get set up: E2E_CLERK_USER_B_EMAIL must be a Clerk test address (containing +clerk_test).");
  }
  const svc = serviceClient();
  const results = await Promise.all([
    svc.from("api_tokens").delete().eq("user_id", userB),
    svc.from("oauth_connections").delete().eq("user_id", userB),
    svc.from("harnesses").update({ last_installed_at: null }).eq("user_id", userB).not("last_installed_at", "is", null),
    svc.from("harness_installs").delete().eq("user_id", userB),
  ]);
  const failed = results.find((r) => r.error);
  if (failed) throw new Error(`setup reset failed: ${failed.error!.message}`);
}

test.describe.serial("Get set up, from scratch (user B)", () => {
  test.skip(!!skipNoRls, skipNoRls);

  const stamp = Date.now().toString(36);
  let userB: string;
  let page: Page;
  let token: string | undefined;

  const steps = () => page.getByRole("list", { name: "Setup steps" }).getByRole("listitem");
  const progress = () => page.getByText(/^(Step [123] of 3|All 3 steps done)$/);

  test.beforeAll(async ({ browser }) => {
    userB = env("E2E_USER_B_ID");
    await resetSetup(userB);
    page = await signedInPage(browser, AUTH_FILE_B);
  });

  test.afterAll(async () => {
    await page?.context().close();
    if (userB) await resetSetup(userB);
  });

  test("step 1 -> step 2 after making a token", async () => {
    await page.goto("/welcome");
    await expect(page.getByRole("heading", { level: 1, name: "Get set up in three steps." })).toBeVisible();
    await expect(progress()).toHaveText("Step 1 of 3");
    await expect(steps().first()).toHaveAttribute("aria-current", "step");

    await page.getByText("Advanced: use a token instead").click();
    await page.getByLabel(/Name it after the computer/).fill(`e2e-setup-${stamp}`);
    await page.getByRole("button", { name: "Make token and show command" }).click();
    const command = page.locator("pre", { hasText: "Authorization: Bearer" });
    await expect(command).toBeVisible();
    token = (await command.innerText()).match(/Bearer (hk_[A-Za-z0-9]{32})/)?.[1];
    expect(token, "the command should include the new hk_ token").toBeTruthy();
    // The token is shown once, so step 1 stays open until the user says they've copied it.
    await expect(progress()).toHaveText("Step 1 of 3");

    await page.getByRole("button", { name: "I've run it: done" }).click();
    await expect(progress()).toHaveText("Step 2 of 3");
    await expect(steps().nth(0)).toContainText("Done");
    await expect(steps().nth(1)).toHaveAttribute("aria-current", "step");
    await expect(page.getByText("Waiting for Claude Code…")).toBeVisible();

    // The server agrees after a reload: a token exists but Claude Code hasn't used it yet.
    await page.reload();
    await expect(progress()).toHaveText("Step 2 of 3");
  });

  test("step 2 turns done on its own after an MCP call with that token", async ({ request }) => {
    expect(token, "the step 1 test must have produced a token").toBeTruthy();
    // Stand in for Claude Code: initialize an MCP session with the token and call a tool.
    const mcp = await mcpSession(request, token!);
    const { status, reply } = await mcp.callTool("list_harnesses");
    expect(status).toBe(200);
    expect(reply.error).toBeUndefined();

    // /welcome re-checks every few seconds; no reload here.
    await expect(progress()).toHaveText("Step 3 of 3", { timeout: 30_000 });
    await expect(steps().nth(1)).toContainText("Done");
    await expect(steps().nth(1)).toContainText("Claude Code reached Hangar.");
    await expect(steps().nth(2)).toHaveAttribute("aria-current", "step");
    await expect(page.getByText("Waiting for the install…")).toBeVisible();

    // The landing page's one button follows along.
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Continue setup (step 3 of 3)" }).first()).toHaveAttribute("href", "/welcome");
  });

  test("with OAuth instead of a token, the first call from Claude Code completes steps 1 and 2", async () => {
    await resetSetup(userB);
    await page.goto("/welcome");
    await expect(progress()).toHaveText("Step 1 of 3");

    // What src/lib/server/oauth.ts writes the first time Claude Code calls over OAuth.
    const { error } = await serviceClient().from("oauth_connections").insert({ user_id: userB, client_id: `e2e-oauth-${stamp}` });
    expect(error).toBeNull();
    await page.reload();
    await expect(progress()).toHaveText("Step 3 of 3");
    await expect(steps().nth(0)).toContainText("Done");
    await expect(steps().nth(1)).toContainText("Done");
  });
});

test.describe.serial("publish, then a second user finds and copies it (users A and B)", () => {
  test.skip(!!skipNoRls, skipNoRls);

  const stamp = Date.now().toString(36);
  const name = `e2e-publish ${stamp}`;
  const rule = `e2e rule ${stamp}: keep functions short.`;
  let userA: string;
  let userB: string;
  let harnessId: string;
  let slug: string;
  let pageA: Page;
  let pageB: Page;

  const cleanup = async () => {
    const svc = serviceClient();
    const { error } = await svc.from("harnesses").delete().in("user_id", [userA, userB]).like("name", "e2e-publish %");
    if (error) throw new Error(`cleanup failed: ${error.message}`);
  };

  test.beforeAll(async ({ browser }) => {
    userA = env("E2E_USER_A_ID");
    userB = env("E2E_USER_B_ID");
    await cleanup();
    const { data, error } = await serviceClient().rpc("save_harness", {
      p_user_id: userA,
      p_name: name,
      p_description: "e2e: shared by A, copied by B.",
      p_source: "upload",
      p_composed_from: [],
      p_parts: [{ kind: "rule", name: "short-functions", content: { text: rule, section: "Style" } }],
      p_replace: false,
    });
    if (error) throw error;
    harnessId = data as string;
    pageA = await signedInPage(browser, AUTH_FILE_A);
    pageB = await signedInPage(browser, AUTH_FILE_B);
  });

  test.afterAll(async () => {
    await pageA?.context().close();
    await pageB?.context().close();
    if (userA && userB) await cleanup();
  });

  test("A publishes the harness from its page", async () => {
    await pageA.goto(`/library/${harnessId}`);
    await pageA.getByRole("button", { name: "Share to Marketplace" }).click();
    await expect(pageA.getByRole("heading", { name: "What becomes public" })).toBeVisible();
    await pageA.getByLabel("Name to show as the publisher").fill("e2e Publisher");
    await pageA.getByLabel(/I checked the list above/).check();
    await pageA.getByRole("button", { name: "Share publicly" }).click();
    const link = pageA.locator("#share code", { hasText: "/marketplace/h/" });
    await expect(link).toBeVisible();
    slug = (await link.innerText()).split("/marketplace/h/")[1].trim();
    expect(slug).toMatch(/^e2e-publish-/);
  });

  test("B finds it in the Marketplace and copies it", async () => {
    await pageB.goto(`/marketplace?kind=community&q=${encodeURIComponent(name)}`);
    await pageB.waitForFunction(() => window.Clerk?.loaded && !!window.Clerk.user);
    const card = pageB.getByRole("article").filter({ hasText: name });
    await expect(card).toContainText("Community");
    await expect(card).toContainText("e2e Publisher");
    await card.getByRole("link", { name }).click();
    await expect(pageB).toHaveURL(new RegExp(`/marketplace/h/${slug}$`));
    await expect(pageB.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(pageB.getByText(rule)).toBeVisible();

    await pageB.getByRole("button", { name: "Copy to my harnesses" }).click();
    // B has no harness with that name, so the copy keeps it.
    await expect(pageB.getByText(`“${name}”`, { exact: true })).toBeVisible();
    const { data } = await serviceClient().from("harnesses").select("id, source, visibility, harness_parts(content)").eq("user_id", userB).eq("name", name).single();
    expect(data).toMatchObject({ source: "marketplace", visibility: "private" });
    expect(data?.harness_parts).toEqual([{ content: { text: rule, section: "Style" } }]);

    // The copy is B's own: it opens from My harnesses.
    await pageB.getByRole("link", { name: "Open your copy" }).click();
    await expect(pageB).toHaveURL(new RegExp(`/library/${data!.id}$`));
    await expect(pageB.getByRole("heading", { level: 1, name })).toBeVisible();
  });

  test("A unpublishes: B's link stops working, and B keeps the copy", async ({ request }) => {
    await pageA.goto(`/library/${harnessId}`);
    await pageA.getByRole("button", { name: "Unpublish" }).click();
    await pageA.getByRole("button", { name: "Yes, unpublish" }).click();
    await expect(pageA.getByRole("button", { name: "Share to Marketplace" })).toBeVisible();

    expect((await request.get(`/marketplace/h/${slug}`)).status()).toBe(404);
    await pageB.goto(`/marketplace/h/${slug}`);
    await expect(pageB.getByText(/This harness isn/)).toBeVisible();
    const { data } = await serviceClient().from("harnesses").select("id").eq("user_id", userB).eq("name", name);
    expect(data).toHaveLength(1);
  });
});
