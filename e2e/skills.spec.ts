import { expect, test, type Page } from "@playwright/test";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { AUTH_FILE_A, baseURL, env, skipNoRls } from "./env";
import { serviceClient } from "./helpers";

// Write a skill from an example, save it to "My skills", see it on the harness page, then edit it.
// Reuses user A's saved sign-in from global setup. Needs the Supabase secret key to clean up "My skills".
test.describe.serial("write a skill", () => {
  test.skip(!!skipNoRls, skipNoRls);

  let page: Page;
  let userA: string;

  const removeMySkills = async () => {
    const { error } = await serviceClient().from("harnesses").delete().eq("user_id", userA).eq("name", "My skills");
    if (error) throw new Error(`cleanup failed: ${error.message}`);
  };

  test.beforeAll(async ({ browser }) => {
    userA = env("E2E_USER_A_ID");
    await removeMySkills();
    const context = await browser.newContext({ baseURL, storageState: AUTH_FILE_A });
    await setupClerkTestingToken({ context });
    page = await context.newPage();
  });

  test.afterAll(async () => {
    await page?.context().close();
    if (userA) await removeMySkills();
  });

  test("write from an example and save to My skills", async () => {
    await page.goto("/library");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Write a skill" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Write a skill" })).toBeVisible();

    await page.getByRole("button", { name: "Commit message style" }).click();
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("commit-message-style");
    await expect(page.locator("pre", { hasText: "name: commit-message-style" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Save to" })).toHaveValue("My skills");

    // A secret is flagged next to the field, and the message doesn't repeat it.
    const instructions = page.getByRole("textbox", { name: "What should Claude do?" });
    const original = await instructions.inputValue();
    const secret = `ghp_${"a".repeat(36)}`;
    await instructions.fill(`${original}\nPush with ${secret}`);
    const finding = page.getByText(/this looks like a GitHub token/);
    await expect(finding).toBeVisible();
    await expect(finding).not.toContainText(secret.slice(8));
    await instructions.fill(original);

    await page.getByRole("button", { name: "Save to My skills" }).click();
    await expect(page.getByRole("heading", { name: "Your skill is in My skills" })).toBeVisible();
  });

  test("the skill shows on the harness page and can be edited", async () => {
    await page.getByRole("link", { name: "See it in My skills" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "My skills" })).toBeVisible();
    await expect(page.locator("#skill").getByText("commit-message-style", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Edit commit-message-style" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Edit commit-message-style" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "When should Claude use this?" })).toHaveValue(/^Use when writing a git commit message/);

    await page.getByRole("textbox", { name: "Name", exact: true }).fill("commit-style");
    await page.getByRole("textbox", { name: "When should Claude use this?" }).fill("Use when: the user commits changes.");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("heading", { name: "Your changes are saved" })).toBeVisible();

    // Renamed in place: the old name is gone and the frontmatter is quoted where YAML needs it.
    const { data: h } = await serviceClient().from("harnesses").select("id").eq("user_id", userA).eq("name", "My skills").single();
    const { data: parts } = await serviceClient().from("harness_parts").select("kind, name, content").eq("harness_id", h!.id);
    expect(parts!.map((p) => `${p.kind}:${p.name}`)).toEqual(["skill:commit-style"]);
    expect(parts![0].content.files[0].content).toMatch(/^---\nname: commit-style\ndescription: "Use when: the user commits changes\."\n---\n/);
  });
});
