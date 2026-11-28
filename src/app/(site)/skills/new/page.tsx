import { userDb } from "@/lib/server/user-db";
import { listHarnesses } from "@/lib/server/store";
import { guideConfigured } from "@/lib/server/guide";
import { MY_SKILLS } from "../constants";
import { SkillEditor } from "../skill-editor";
import { NEW_LEAD, SkillsShell } from "../shell";

export const metadata = { title: "Write a skill · Hangar" };

export default async function NewSkillPage({ searchParams }: PageProps<"/skills/new">) {
  const { to } = await searchParams;
  const { db, userId } = await userDb();
  const harnesses = (await listHarnesses(userId, db)).map((h) => ({ id: h.id, name: h.name }));
  // "Add a skill" on a harness page passes ?to=<id>. Otherwise "My skills" (made on first save).
  const fromLink = typeof to === "string" ? harnesses.find((h) => h.id === to) : undefined;
  const defaultSaveTo = fromLink?.id ?? harnesses.find((h) => h.name === MY_SKILLS)?.id ?? MY_SKILLS;

  return (
    <SkillsShell title="Write a skill" lead={NEW_LEAD} back={fromLink ? { href: `/library/${fromLink.id}`, label: fromLink.name } : undefined}>
      <SkillEditor harnesses={harnesses} defaultSaveTo={defaultSaveTo} guideReady={guideConfigured()} />
    </SkillsShell>
  );
}
