import Link from "next/link";
import { userDb } from "@/lib/server/user-db";
import { getHarness } from "@/lib/server/store";
import { parseSkillMarkdown } from "@/lib/skills";
import { SkillEditor } from "../skill-editor";
import { SkillsShell } from "../shell";

export const metadata = { title: "Edit a skill · Hangar" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** /skills/edit?harness=<id>&skill=<name>. Keyed by name because part ids change on every save. */
export default async function EditSkillPage({ searchParams }: PageProps<"/skills/edit">) {
  const { harness, skill, saved, unpublished } = await searchParams;
  const { db, userId } = await userDb();
  const h = typeof harness === "string" && UUID.test(harness) ? await getHarness(userId, { id: harness }, db) : null;
  const part = h && typeof skill === "string" ? h.parts.find((p) => p.kind === "skill" && p.name === skill) : undefined;

  if (!h || part?.kind !== "skill") {
    return (
      <SkillsShell title="Skill not found" lead={<p>This skill isn&apos;t in that harness anymore. It may have been renamed or removed.</p>}>
        <Link href={h ? `/library/${h.id}` : "/library"} className="ds-btn ds-btn-solid">
          {h ? `Back to ${h.name}` : "Back to My harnesses"}
        </Link>
      </SkillsShell>
    );
  }

  const skillMd = part.content.files.find((f) => f.path === "SKILL.md")?.content ?? "";
  const parsed = parseSkillMarkdown(skillMd);
  const initial = { name: part.name, description: parsed.description, instructions: parsed.instructions };

  return (
    <SkillsShell
      title={`Edit ${part.name}`}
      lead={<p>Change what the skill does, then save. Your changes go through the leak scan again.</p>}
      back={{ href: `/library/${h.id}`, label: h.name }}
    >
      <SkillEditor
        // A fresh editor after each save (the action reloads this page with &saved=1, maybe under a new name).
        key={`${part.name}:${saved === "1"}`}
        harnesses={[]}
        justSaved={saved === "1"}
        justUnpublished={saved === "1" && unpublished === "1"}
        initial={initial}
        edit={{
          harnessId: h.id,
          harnessName: h.name,
          name: part.name,
          extraFrontmatter: parsed.extraFrontmatter,
          otherFiles: part.content.files.filter((f) => f.path !== "SKILL.md").length,
        }}
      />
    </SkillsShell>
  );
}
