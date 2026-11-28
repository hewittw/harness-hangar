"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { planGuideHarness, type CreateFromProposal } from "@/lib/guide/proposal";
import { getMarketplaceItem } from "@/lib/marketplace/providers";
import { plainFindings, plainSaveMessage, SCAN_FAILED_MESSAGE } from "@/lib/parts";
import { scanHarnessMeta, scanParts } from "@/lib/scan";
import { listHarnesses, loadParts, saveHarness } from "@/lib/server/store";

/**
 * "Create it" for an AI guide proposal. The only place the guide's work is written, and only after the
 * person reviewed and edited the checklist. Nothing from the model or the browser is trusted:
 * - part ids must belong to the signed-in person (looked up by user id, not taken from the request),
 * - Marketplace slugs must be in the catalog (the part is built from the catalog entry, not the model's words),
 * - everything goes through the leak scan, then saveHarness (scan again, caps, storage budget, hourly limit).
 */

export type CreateFromGuideState = { error?: string; findings?: string[] };

export async function createFromGuide(input: CreateFromProposal): Promise<CreateFromGuideState> {
  const { userId } = await auth();
  if (!userId) return { error: "You were signed out. Sign in again, then try again." };

  let id: string;
  try {
    const owned = await listHarnesses(userId);
    const ownParts = await loadParts(userId, owned.map((h) => h.id));
    const plan = planGuideHarness(input, { ownParts, item: getMarketplaceItem });
    if (!plan.ok) return { error: plan.message };

    const findings = [...scanHarnessMeta(plan.harness), ...scanParts(plan.harness.parts)];
    if (findings.length) return { error: SCAN_FAILED_MESSAGE, findings: plainFindings(findings) };

    const saved = await saveHarness(userId, plan.harness, { source: "compose", composedFrom: plan.harnessIds });
    if (!saved.ok) {
      if (saved.message.includes("already exists")) {
        return { error: `You already have a harness named "${plan.harness.name}". Pick another name.` };
      }
      return { error: plainSaveMessage(saved.message) };
    }
    id = saved.value.id;
  } catch (e) {
    console.error("createFromGuide", e instanceof Error ? e.name : typeof e);
    return { error: "Hangar hit a database error. Nothing was saved. Try again in a minute." };
  }
  revalidatePath("/library");
  redirect(`/library/${id}`);
}
