import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { chromium, type Browser } from "@playwright/test";
import { clerk, clerkSetup } from "@clerk/testing/playwright";
import { AUTH_FILE_A, AUTH_FILE_B, baseURL, needsClerkSetup, USER_A_EMAIL, USER_B_EMAIL } from "./env";
import { ensureClerkUser } from "./helpers";

// Runs once, after the dev server is up, and only when sign-in tests will run:
// 1. fetch a Clerk testing token (bypasses bot protection),
// 2. make sure both test users exist,
// 3. sign in as user A and as user B once each and save their browser states, which every signed-in test reuses.
//    Clerk rate-limits sign-ins, so the suite signs in nowhere else, and a saved state that is still
//    signed in (from an earlier run) is reused instead of signing in again.
//    User A is the main test user; user B is the "second user" (Get set up from scratch, copying A's shared harness).
export default async function globalSetup() {
  if (!needsClerkSetup) return;
  await clerkSetup();

  const userA = await ensureClerkUser(USER_A_EMAIL);
  const userB = await ensureClerkUser(USER_B_EMAIL);
  // Env set here is passed on to the test workers.
  process.env.E2E_USER_A_ID = userA;
  process.env.E2E_USER_B_ID = userB;

  const browser = await chromium.launch();
  try {
    await signInOnce(browser, "A", USER_A_EMAIL, userA, AUTH_FILE_A);
    await signInOnce(browser, "B", USER_B_EMAIL, userB, AUTH_FILE_B);
  } finally {
    await browser.close();
  }
}

/** Saves a signed-in browser state for one test user, reusing the saved one when it is still signed in. */
async function signInOnce(browser: Browser, who: string, email: string, userId: string, file: string) {
  if (await savedStateStillSignedIn(browser, userId, file)) {
    console.log(`e2e: reusing the saved sign-in for user ${who}`);
    return;
  }
  console.log(`e2e: signing in user ${who}`);
  const context = await browser.newContext({ baseURL });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await clerk.signIn({ page, emailAddress: email });
    const signedInAs = await page.evaluate(() => window.Clerk.user?.id);
    if (signedInAs !== userId) throw new Error(`Signed in as ${signedInAs}, expected ${userId}`);
    await mkdir(dirname(file), { recursive: true });
    await context.storageState({ path: file });
  } finally {
    await context.close();
  }
}

/** True if the saved browser state from an earlier run still has a live Clerk session for this user. */
async function savedStateStillSignedIn(browser: Browser, userId: string, file: string): Promise<boolean> {
  if (!existsSync(file)) return false;
  const context = await browser.newContext({ baseURL, storageState: file });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await page.waitForFunction(() => window.Clerk?.loaded, undefined, { timeout: 30_000 });
    return (await page.evaluate(() => window.Clerk.user?.id ?? null)) === userId;
  } catch {
    return false;
  } finally {
    await context.close();
  }
}
