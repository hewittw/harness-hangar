import { SkillsShell } from "../shell";

/** Skeleton of the skill editor: fields on the left, preview on the right. */
export default function Loading() {
  return (
    <SkillsShell title="Edit a skill" lead={<p>Loading the skill…</p>}>
      <div className="grid gap-10 lg:grid-cols-2" aria-busy="true" aria-label="Loading the editor">
        <div className="flex flex-col gap-7">
          <div className="h-[68px] animate-pulse rounded-ds-md bg-ink/[0.05]" />
          <div className="h-[110px] animate-pulse rounded-ds-md bg-ink/[0.05]" />
          <div className="h-[160px] animate-pulse rounded-ds-md bg-ink/[0.05]" />
          <div className="h-[320px] animate-pulse rounded-ds-md bg-ink/[0.05]" />
        </div>
        <div className="h-[420px] animate-pulse rounded-ds-lg bg-ink/[0.05]" />
      </div>
    </SkillsShell>
  );
}
