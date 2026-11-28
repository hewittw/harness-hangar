import { expect, test, type Page } from "@playwright/test";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { AUTH_FILE_A, baseURL, env, skipNoRls, skipNoServer } from "./env";
import { serviceClient } from "./helpers";

const cards = (page: Page) => page.getByRole("list", { name: "Add-ons" }).getByRole("article");

// The public Marketplace: search, filters, endless scroll, the item modal and page, and hearts (signed out).
test.describe("marketplace (signed out)", () => {
  test.skip(!!skipNoServer, skipNoServer);


  test("the first page renders on the server with 24 cards, and scrolling loads more until the end", async ({ page }) => {
    await page.goto("/marketplace");
    await expect(page.getByRole("heading", { level: 1, name: /Marketplace/ })).toBeVisible();
    await expect(cards(page)).toHaveCount(24);
    // Endless scroll: each time the bottom comes near, the next 24 load.
    // The next page's placeholders are already in place (aria-hidden), one per coming card.
    await expect(page.locator('[aria-label="Add-ons"] > li[aria-hidden]')).toHaveCount(24);
    await page.getByRole("button", { name: /Show more/ }).scrollIntoViewIfNeeded();
    await expect.poll(() => cards(page).count()).toBeGreaterThanOrEqual(48);
    for (let i = 0; i < 20 && !(await page.getByText("You've seen everything").isVisible()); i++) {
      await page.mouse.wheel(0, 4000);
      await page.waitForTimeout(250);
    }
    await expect(page.getByText("You've seen everything")).toBeVisible();
    const total = await cards(page).count();
    expect(total).toBeGreaterThanOrEqual(200);
    const slugs = await page.locator("[data-card-link]").evaluateAll((els) => els.map((e) => e.getAttribute("data-card-link")));
    expect(new Set(slugs).size).toBe(total);
  });

  test("search ranks by name, keeps ?q in the URL, and shows suggestions when nothing matches", async ({ page }) => {
    await page.goto("/marketplace");
    const box = page.getByRole("searchbox", { name: "Search the Marketplace" });
    await box.fill("playwright");
    await expect(page).toHaveURL(/\?q=playwright/);
    await expect(cards(page).first()).toContainText(/playwright/i);
    await page.getByRole("button", { name: /^MCP tools/ }).click();
    await expect(page).toHaveURL(/q=playwright&kind=mcp/);
    // A shared link restores the same search.
    await page.goto("/marketplace?q=playwright&kind=mcp");
    await expect(box).toHaveValue("playwright");
    await expect(page.getByRole("button", { name: /^MCP tools/ })).toHaveAttribute("aria-pressed", "true");

    // Pure nonsense: a real word next to it would now get close matches (see search.ts).
    await box.fill("zzqxj qqzzv");
    await expect(page.getByRole("heading", { name: /Nothing matches/ })).toBeVisible();
    await page.getByRole("button", { name: "github", exact: true }).click();
    await expect(box).toHaveValue("github");
    await expect(cards(page).first()).toContainText(/github/i);

    // A plain-English query that matches no item word for word gets close matches instead of nothing.
    await box.fill("make my react app faster");
    await expect(page.getByText(/No exact match\. \d+ close match/)).toBeVisible();
    await expect(cards(page).first()).toBeVisible();
  });

  test("a collection story filters the feed", async ({ page }) => {
    await page.goto("/marketplace");
    const story = page.getByRole("region", { name: "Collections" }).getByRole("button").first();
    await story.click();
    await expect(story).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/[?&]c=/);
  });

  test("clicking a card opens the modal at /marketplace/<slug>; Esc closes it and focus returns", async ({ page }) => {
    await page.goto("/marketplace?q=github");
    const link = page.locator("[data-card-link]").first();
    const slug = await link.getAttribute("data-card-link");
    await link.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/marketplace/${slug}$`));
    await expect(dialog.getByRole("heading", { name: "What this adds to your setup" })).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Sign in to add" })).toBeVisible();
    // Tab stays inside the dialog.
    for (let i = 0; i < 25; i++) await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("dialog"))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/marketplace\?q=github$/);
    await expect(page.locator(`[data-card-link="${slug}"]`)).toBeFocused();
  });

  test("the direct link is a full page", async ({ page }) => {
    await page.goto("/marketplace/github-mcp");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Install it yourself" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in to add" })).toHaveAttribute("href", /redirect_url=/);
  });

  test("an unknown item or shared-harness link is a real 404 with a way back", async ({ page }) => {
    const res = await page.goto("/marketplace/no-such-item-e2e");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "This item isn't in the Marketplace" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Browse the Marketplace/ })).toHaveAttribute("href", "/marketplace");
    const shared = await page.goto("/marketplace/h/no-such-share-e2e");
    expect(shared?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "This harness isn't shared" })).toBeVisible();
  });

  test("file-like junk links (/marketplace/x.png and friends) are a 404 too, not a rendered page", async ({ page, request }) => {
    for (const ext of ["png", "jpg", "svg", "css", "js", "webp", "ico", "zip", "csv"]) {
      const res = await request.get(`/marketplace/x.${ext}`);
      expect(res.status(), `/marketplace/x.${ext}`).toBe(404);
      expect((await request.get(`/marketplace/h/x.${ext}`)).status(), `/marketplace/h/x.${ext}`).toBe(404);
    }
    const res = await page.goto("/marketplace/x.png");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "This item isn't in the Marketplace" })).toBeVisible();
  });

  test("the heart saves on this device, and the Saved chip shows it after a reload", async ({ page }) => {
    await page.goto("/marketplace?kind=hooks");
    const first = cards(page).first();
    const name = (await first.getByRole("heading").innerText()).trim();
    await first.getByRole("button", { name: `Save ${name}` }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(first.getByRole("button", { name: `Remove ${name} from your saves` })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /^Saved/ }).click();
    await expect(page).toHaveURL(/kind=saved/);
    await expect(cards(page)).toHaveCount(1);
    await page.reload();
    await expect(cards(page)).toHaveCount(1);
  });

  test("a #tag inside the item dialog and the top bar's Marketplace link both update the results", async ({ page }) => {
    await page.goto("/marketplace");
    const box = page.getByRole("searchbox", { name: "Search the Marketplace" });
    const summary = page.locator("#mk-results");
    // The catalog plus any community harnesses shared right now (another test may be sharing one).
    const all = /^\d{3,} add-ons$/;
    await expect(summary).toHaveText(all);
    await page.locator('[data-card-link="anthropic-docx"]').click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("link", { name: "#docs" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/marketplace\?q=docs$/);
    await expect(box).toHaveValue("docs");
    await expect(summary).toHaveText(/^\d+ add-ons? for “docs”$/);
    await expect(cards(page).first()).toBeVisible();

    // While filtered, the top bar's Marketplace link goes back to everything.
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Marketplace" }).click();
    await expect(page).toHaveURL(/\/marketplace$/);
    await expect(box).toHaveValue("");
    await expect(summary).toHaveText(all);
  });

  test("endless scroll doesn't shift the layout, even with fast flicks", async ({ browser }) => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      await page.goto("/marketplace");
      await expect(cards(page)).toHaveCount(24);
      await page.evaluate(() => {
        (window as unknown as { __cls: number }).__cls = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
            if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
          }
        }).observe({ type: "layout-shift", buffered: false });
      });
      for (let i = 0; i < 40 && !(await page.getByText("You've seen everything").isVisible()); i++) {
        await page.evaluate(() => window.scrollBy(0, 1500));
        await page.waitForTimeout(300);
      }
      await expect(page.getByText("You've seen everything")).toBeVisible();
      const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
      console.log(`layout shift while scrolling at ${viewport.width}px: ${cls.toFixed(4)}`);
      expect(cls).toBeLessThan(0.02);
      await context.close();
    }
  });

  test("a double-tap on a touch screen likes the card (and doesn't open it)", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto("/marketplace?kind=hooks");
    const first = cards(page).first();
    const name = (await first.getByRole("heading").innerText()).trim();
    const link = first.locator("[data-card-link]");
    await link.tap();
    await link.tap();
    await page.waitForTimeout(500);
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(first.getByRole("button", { name: `Remove ${name} from your saves` })).toHaveAttribute("aria-pressed", "true");
    // One tap opens it.
    await cards(page).nth(1).locator("[data-card-link]").tap();
    await expect(page.getByRole("dialog")).toBeVisible();
    await context.close();
  });
});

test("GET /api/marketplace pages through results 24 at a time", async ({ request }) => {
  test.skip(!!skipNoServer, skipNoServer);
  const first = await (await request.get("/api/marketplace")).json();
  expect(first.items).toHaveLength(24);
  expect(first.nextCursor).toBe("24");
  const second = await (await request.get(`/api/marketplace?cursor=${first.nextCursor}`)).json();
  expect(second.items).toHaveLength(24);
  expect(second.items[0].slug).not.toBe(first.items[0].slug);
  const search = await (await request.get("/api/marketplace?q=github&kind=mcp")).json();
  expect(search.items[0].kind).toBe("mcp_server");
  expect(search.total).toBeLessThan(first.total);
});

// Signed in as test user A (saved by global setup): hearts go to the account, and "Add to a harness" writes a part.
test.describe.serial("marketplace (signed in)", () => {
  test.skip(!!skipNoRls, skipNoRls);
  const PICKS = "Marketplace picks";

  const cleanup = async () => {
    const userA = env("E2E_USER_A_ID");
    const db = serviceClient();
    await db.from("marketplace_saves").delete().eq("user_id", userA);
    await db.from("harnesses").delete().eq("user_id", userA).eq("name", PICKS);
  };
  test.beforeAll(cleanup);
  test.afterAll(cleanup);

  test("a heart is saved to the account, and an MCP tool lands in Marketplace picks as an mcp_server part", async ({ browser }) => {
    const context = await browser.newContext({ baseURL, storageState: AUTH_FILE_A });
    await setupClerkTestingToken({ context });
    const page = await context.newPage();
    await page.goto("/marketplace/github-mcp");
    await page.waitForFunction(() => window.Clerk?.loaded && !!window.Clerk.user);

    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toHaveAttribute("aria-pressed", "true");
    const db = serviceClient();
    const userA = env("E2E_USER_A_ID");
    await expect
      .poll(async () => (await db.from("marketplace_saves").select("item_slug").eq("user_id", userA)).data?.map((r) => r.item_slug))
      .toEqual(["github-mcp"]);

    await page.getByRole("button", { name: "Add to a harness" }).click();
    await page.getByRole("radio", { name: new RegExp(PICKS) }).check();
    await page.getByRole("button", { name: "Add it" }).click();
    await expect(page.getByText(/Added\./)).toBeVisible();
    const { data: h } = await db.from("harnesses").select("id, harness_parts(kind, name, content)").eq("user_id", userA).eq("name", PICKS).single();
    const parts = (h?.harness_parts ?? []) as { kind: string; name: string; content: { config: unknown } }[];
    expect(parts).toHaveLength(1);
    expect(parts[0].kind).toBe("mcp_server");
    expect(parts[0].name).toBe("github");
    expect(JSON.stringify(parts[0].content.config)).toContain("${GITHUB_PAT}");

    // Adding the same item again is refused in plain words.
    await page.getByRole("button", { name: "Add to another" }).click();
    await page.getByRole("radio", { name: new RegExp(PICKS) }).check();
    await page.getByRole("button", { name: "Add it" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "already" })).toContainText(`"${PICKS}" already has GitHub`);
    // The heart is still on after all that.
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
    await context.close();
  });

  test("adding from the item dialog keeps you in the feed, with the dialog open and Added. showing", async ({ browser }) => {
    await serviceClient().from("harnesses").delete().eq("user_id", env("E2E_USER_A_ID")).eq("name", PICKS);
    const context = await browser.newContext({ baseURL, storageState: AUTH_FILE_A });
    await setupClerkTestingToken({ context });
    const page = await context.newPage();
    await page.goto("/marketplace?q=github");
    await page.waitForFunction(() => window.Clerk?.loaded && !!window.Clerk.user);
    const before = await cards(page).count();
    await page.locator('[data-card-link="github-mcp"]').click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Add to a harness" }).click();
    await dialog.getByRole("radio", { name: new RegExp(PICKS) }).check();
    await dialog.getByRole("button", { name: "Add it" }).click();
    await expect(dialog.getByText("Added.")).toBeVisible();
    await page.waitForTimeout(1500); // a refresh used to swap the feed for the item page about a second later
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Added.")).toBeVisible();
    await expect(page).toHaveURL(/\/marketplace\/github-mcp$/);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/marketplace\?q=github$/);
    await expect(cards(page)).toHaveCount(before);
    await context.close();
  });
});
