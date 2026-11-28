/**
 * The "Get set up" guide on /welcome, as pure logic (no database), so it can be unit-tested.
 * The server half that reads the facts lives in src/lib/server/setup.ts.
 *
 * Steps run in order; the current step is the first one that isn't done yet:
 *   1. Connect Claude Code: the user has an active (not revoked) token, or has already signed in over OAuth.
 *      (With OAuth there is nothing to make first, so the guide moves on when the user says they ran the command.)
 *   2. Sign in from Claude Code: an active token was used for an MCP call, or Claude Code called over OAuth.
 *   3. Install your first harness: Claude installed one of the user's harnesses (a harness_installs row, written by
 *      record_install only after every file is on disk; a get_harness fetch or preview never counts).
 */

export type SetupStep = 1 | 2 | 3 | "done";

/** `oauthUsed`: Claude Code has called Hangar with an OAuth sign-in (an oauth_connections row exists). */
export type SetupFacts = { hasToken: boolean; tokenUsed: boolean; oauthUsed?: boolean; installed: boolean };

export type SetupState = SetupFacts & { step: SetupStep };

export const SETUP_STEP_COUNT = 3;

export function setupStep({ hasToken, tokenUsed, oauthUsed = false, installed }: SetupFacts): SetupStep {
  if (!hasToken && !oauthUsed) return 1;
  if (!tokenUsed && !oauthUsed) return 2;
  if (!installed) return 3;
  return "done";
}

/**
 * Facts from the raw rows: active tokens (with last_used_at), how many installs were recorded (harness_installs),
 * and how many OAuth connections (oauth_connections rows) the user has.
 */
export function setupState(
  activeTokens: { last_used_at: string | null }[],
  installedCount: number,
  oauthCount = 0,
): SetupState {
  const facts: SetupFacts = {
    hasToken: activeTokens.length > 0,
    tokenUsed: activeTokens.some((t) => t.last_used_at !== null),
    oauthUsed: oauthCount > 0,
    installed: installedCount > 0,
  };
  return { ...facts, step: setupStep(facts) };
}

/** The status of one step, given the current step: done steps get a check, only the current one is open. */
export function stepStatus(n: 1 | 2 | 3, current: SetupStep): "done" | "current" | "upcoming" {
  if (current === "done" || n < current) return "done";
  return n === current ? "current" : "upcoming";
}

/** Label for the one primary button on the landing page. */
export function setupCta(step: SetupStep): { href: string; label: string } {
  return step === "done"
    ? { href: "/library", label: "Open My harnesses" }
    : { href: "/welcome", label: `Continue setup (step ${step} of ${SETUP_STEP_COUNT})` };
}

/** How long /welcome keeps checking for Claude Code on its own before it shows "Check again". */
export const POLL_EVERY_MS = 4_000;
export const POLL_FOR_MS = 3 * 60_000;
