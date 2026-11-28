import { Suspense } from "react";
import { userDb } from "@/lib/server/user-db";
import { ensureSeeded } from "@/lib/server/seed";
import { listHarnesses } from "@/lib/server/store";
import { getSetupState } from "@/lib/server/setup";
import { installCommand, pickTryName } from "@/lib/install-command";
import { siteUrl } from "@/lib/site";
import { SetupGuide } from "./setup-guide";

export const metadata = { title: "Get set up · Hangar" };

/**
 * "Get set up": the first stop after sign-up, and the place the landing page's "Continue setup" button points.
 * Three steps, one open at a time, each with one thing to do. It works the same after setup is done.
 */
export default function WelcomePage() {
  return (
    <main className="mx-auto max-w-[920px] px-5 pb-24 pt-32 sm:px-8 sm:pb-28">
      <div className="flex items-center gap-3">
        <span className="ds-pulse" aria-hidden />
        <span className="ds-label">Get set up</span>
      </div>
      <Suspense fallback={<GuideSkeleton />}>
        <Guide />
      </Suspense>
    </main>
  );
}

async function Guide() {
  const { db, userId } = await userDb(); // signed-in only; sends visitors to sign-in
  await ensureSeeded(userId);
  const [state, harnesses] = await Promise.all([
    getSetupState(userId, db),
    listHarnesses(userId, db).catch(() => []),
  ]);
  const tryName = pickTryName(harnesses.map((h) => h.name));
  return <SetupGuide state={state} mcpUrl={`${siteUrl()}/api/mcp`} tryName={tryName} tryCmd={installCommand(tryName)} />;
}

function GuideSkeleton() {
  return (
    <div aria-hidden>
      <div className="mt-6 h-16 max-w-[520px] animate-pulse rounded-ds-md bg-sunken" />
      <div className="mt-10 h-2 animate-pulse rounded-full bg-sunken" />
      <div className="mt-8 h-72 animate-pulse rounded-ds-lg bg-sunken" />
    </div>
  );
}
