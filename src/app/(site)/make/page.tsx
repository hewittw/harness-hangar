import Link from "next/link";
import { userDb } from "@/lib/server/user-db";
import { ensureSeeded } from "@/lib/server/seed";
import { listHarnesses, loadParts } from "@/lib/server/store";
import { guideConfigured } from "@/lib/server/guide";
import { Composer } from "./composer";
import { AiHelpSoon } from "@/components/ai-help-soon";
import { GuideBox } from "./guide-box";
import { MakeShell } from "./shell";

export const metadata = { title: "Combine harnesses · Hangar" };

export default async function MakePage() {
  const { db, userId } = await userDb();
  await ensureSeeded(userId);
  const harnesses = await listHarnesses(userId, db);
  const parts = await loadParts(userId, harnesses.map((h) => h.id), db);
  // Request time (userDb reads the session), so this is the live server value. Without a key the guide
  // is replaced by one calm line, and picking parts by hand is the whole page.
  const guideReady = guideConfigured();

  return (
    <MakeShell>
      {guideReady ? <GuideBox /> : <AiHelpSoon>For now, pick the parts you want below.</AiHelpSoon>}
      <div className={`${guideReady ? "my-10 sm:my-12" : "mb-10 mt-8 sm:mb-12"} flex items-center gap-4`}>
        <span className="h-px flex-1 bg-hairline" aria-hidden />
        <h2 className="ds-label">{guideReady ? "Or pick parts yourself" : "Pick parts yourself"}</h2>
        <span className="h-px flex-1 bg-hairline" aria-hidden />
      </div>
      {harnesses.length === 0 ? (
        <div className="ds-glow ds-noise relative overflow-hidden !rounded-ds-xl px-6 py-14 text-center sm:px-12 sm:py-16">
          <div
            className="pointer-events-none absolute -bottom-40 left-1/2 h-72 w-[620px] -translate-x-1/2 rounded-full opacity-35 blur-[90px]"
            style={{ background: "var(--brand)" }}
            aria-hidden
          />
          <div className="relative flex flex-col items-center">
            <span className="grid h-12 w-12 place-items-center rounded-ds-md border border-hairline bg-sunken text-ink">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m12 3 9 5-9 5-9-5 9-5Z" />
                <path d="m3 13 9 5 9-5" />
              </svg>
            </span>
            <h2 className="ds-h2 mt-6">Nothing to combine yet</h2>
            <p className="ds-small mx-auto mt-3 max-w-[44ch]">
              Save a harness from Claude Code first. Once you have one, you can pick parts from it here.
            </p>
            <Link href="/connect" className="ds-btn ds-btn-brand mt-7">
              Connect Claude Code
            </Link>
          </div>
        </div>
      ) : (
        <Composer harnesses={harnesses.map((h) => ({ id: h.id, name: h.name, description: h.description }))} parts={parts} />
      )}
    </MakeShell>
  );
}
