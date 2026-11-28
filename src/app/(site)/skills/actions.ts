"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addPartToHarness } from "@/lib/server/parts";
import { getHarness } from "@/lib/server/store";
import {
  buildSkillPart,
  normalizeSkillName,
  parseSkillMarkdown,
  scanSkillFields,
  validateSkill,
  type SkillErrors,
  type SkillFields,
  type SkillFinding,
} from "@/lib/skills";
import { MY_SKILLS, MY_SKILLS_DESCRIPTION } from "./constants";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SaveSkillInput = {
  fields: SkillFields;
  /** A harness id, or MY_SKILLS to use (or create) the "My skills" harness. Ignored when editing. */
  saveTo: string;
  /** Editing: the harness and the skill's current name (the key; part ids change on every save). */
  edit?: { harnessId: string; name: string };
};

export type SaveSkillState = {
  /** unpublished: the harness was shared and is private again because it changed (#57). */
  saved?: { harnessId: string; harnessName: string; skillName: string; created: boolean; unpublished?: boolean };
  error?: string;
  fieldErrors?: SkillErrors;
  /** Leak-scan problems in one of the three fields, shown next to that field. */
  findings?: SkillFinding[];
  /** Leak-scan problems elsewhere in the harness (rare), shown under the form. */
  otherFindings?: string[];
};

export async function saveSkill(input: SaveSkillInput): Promise<SaveSkillState> {
  const { userId } = await auth();
  if (!userId) return { error: "You were signed out. Sign in again, then save." };

  const fields: SkillFields = {
    name: String(input.fields?.name ?? ""),
    description: String(input.fields?.description ?? ""),
    instructions: String(input.fields?.instructions ?? ""),
  };
  const fieldErrors = validateSkill(fields);
  if (Object.keys(fieldErrors).length) return { error: "Fill in the highlighted fields, then save again.", fieldErrors };
  const findings = scanSkillFields(fields);
  if (findings.length) {
    return { error: "The leak scan found something that looks private, so nothing was saved. Fix the highlighted fields, then save again.", findings };
  }

  let saved: NonNullable<SaveSkillState["saved"]>;
  try {
    let keep: Parameters<typeof buildSkillPart>[1] = {};
    let target: { harnessId: string } | { newName: string; description: string };
    let replace: { kind: "skill"; name: string } | undefined;

    if (input.edit) {
      if (!UUID.test(input.edit.harnessId)) return { error: "That harness isn't valid. Reload the page and try again." };
      const h = await getHarness(userId, { id: input.edit.harnessId });
      if (!h) return { error: "That harness no longer exists. Go back to My harnesses." };
      const old = h.parts.find((p) => p.kind === "skill" && p.name === input.edit!.name);
      if (old?.kind === "skill") {
        // Keep what the editor doesn't show: other files and other frontmatter lines.
        const skillMd = old.content.files.find((f) => f.path === "SKILL.md")?.content ?? "";
        keep = { files: old.content.files, extraFrontmatter: parseSkillMarkdown(skillMd).extraFrontmatter };
      }
      target = { harnessId: h.id };
      replace = { kind: "skill", name: input.edit.name };
    } else if (input.saveTo === MY_SKILLS) {
      target = { newName: MY_SKILLS, description: MY_SKILLS_DESCRIPTION };
    } else if (UUID.test(input.saveTo)) {
      target = { harnessId: input.saveTo };
    } else {
      return { error: "Pick where to save the skill." };
    }

    const part = buildSkillPart(fields, keep);
    const r = await addPartToHarness(userId, target, part, { replace });
    if (!r.ok) return { error: r.message, otherFindings: "findings" in r ? r.findings : undefined };

    saved = { ...r.value, skillName: normalizeSkillName(fields.name) };
  } catch (e) {
    console.error("saveSkill", e);
    return { error: "Hangar hit a database error. Nothing was saved. Try again in a minute." };
  }
  revalidatePath("/library");
  revalidatePath(`/library/${saved.harnessId}`);
  // The edit page is keyed by the skill's name, which may have just changed: reload it under the new name.
  if (input.edit) {
    redirect(`/skills/edit?harness=${saved.harnessId}&skill=${encodeURIComponent(saved.skillName)}&saved=1${saved.unpublished ? "&unpublished=1" : ""}`);
  }
  return { saved };
}
