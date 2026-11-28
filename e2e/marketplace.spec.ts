import { expect, test, type Page } from "@playwright/test";
import { skipNoServer } from "./env";

// The public Marketplace: search, filters, endless scroll, the item modal and page, and hearts (signed out).
test.describe("marketplace (signed out)", () => {
  test.skip(!!skipNoServer, skipNoServer);

  const cards = (page: Page) => page.getByRole("list", { name: "Add-ons" }).getByRole("article");

  test("the first page renders on the server with 24 cards, and scrolling loads more until the end", async ({ page }) => {
    await page.goto("/marketplace");
    await expect(page.getByRole("heading", { level: 1, name: /Marketplace/ })).toBeVisible();
    await expect(cards(page)).toHaveCount(24);
    // Endless scroll: each time the bottom comes near, the next 24 load.
    await page.getByRole("button", { name: /Show more/ }).scrollIntoViewIfNeeded();
    await expect(cards(page)).toHaveCount(48);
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

    await box.fill("zzqxj nothing");
    await expect(page.getByRole("heading", { name: /Nothing matches/ })).toBeVisible();
    await page.getByRole("button", { name: "github", exact: true }).click();
    await expect(box).toHaveValue("github");
    await expect(cards(page).first()).toContainText(/github/i);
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

  test("double-click saves on this device, and the Saved chip shows it", async ({ page }) => {
    await page.goto("/marketplace?kind=hooks");
    const first = cards(page).first();
    const name = (await first.getByRole("heading").innerText()).trim();
    await first.locator("[data-card-link]").dblclick();
    await expect(page.getByRole("dialog")).toBeHidden(); // a double-click likes, it doesn't open
    await expect(first.getByRole("button", { name: `Remove ${name} from your saves` })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /^Saved/ }).click();
    await expect(page).toHaveURL(/kind=saved/);
    await expect(cards(page)).toHaveCount(1);
    await page.reload();
    await expect(cards(page)).toHaveCount(1);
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
