"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saveReview, type ReviewFinding } from "@/lib/server/review";

export type ReviewInput = { harnessId: string; version: string; remove: string[]; ruleText: Record<string, string> };
export type ReviewState = { error?: string; findings?: ReviewFinding[] };

/** Save the review page: remove unticked parts, save edited rules (through the leak scan), mark it reviewed. */
export async function submitReview(input: ReviewInput): Promise<ReviewState> {
  const { userId } = await auth();
  if (!userId) return { error: "You were signed out. Sign in again, then save." };
  const harnessId = String(input?.harnessId ?? "");
  const remove = Array.isArray(input?.remove) ? input.remove.map(String).slice(0, 1000) : [];
  const ruleText: Record<string, string> = {};
  for (const [k, v] of Object.entries(input?.ruleText ?? {}).slice(0, 1000)) ruleText[String(k)] = String(v);

  const r = await saveReview(userId, { harnessId, version: String(input?.version ?? ""), remove, ruleText });
  if (!r.ok) return { error: r.message, findings: r.findings };

  revalidatePath("/library");
  revalidatePath(`/library/${harnessId}`);
  const done = (r.changed ? `removed=${r.removed}&edited=${r.edited}` : "unchanged=1") + (r.unpublished ? "&unpublished=1" : "");
  redirect(`/library/${harnessId}/review?saved=1&${done}`);
}
