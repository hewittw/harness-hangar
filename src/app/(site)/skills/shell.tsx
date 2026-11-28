import Link from "next/link";
import type { ReactNode } from "react";
import { BackIcon, Kicker } from "../library/ui";

/** Page frame for writing and editing a skill, shared with the loading skeleton so the layout doesn't jump. */
export function SkillsShell({ title, lead, back, children }: { title: string; lead: ReactNode; back?: { href: string; label: string }; children: ReactNode }) {
  return (
    <main className="relative mx-auto max-w-[1240px] px-5 pb-24 pt-32 sm:px-8 sm:pb-28 sm:pt-32">
      <div
        className="pointer-events-none absolute -top-10 right-0 h-72 w-[520px] max-w-full rounded-full opacity-20 blur-[100px]"
        style={{ background: "var(--brand)" }}
        aria-hidden
      />
      <div className="relative">
        {back ? (
          <Link href={back.href} className="ds-label inline-flex items-center gap-2 no-underline transition-colors hover:!text-ink">
            <BackIcon /> {back.label}
          </Link>
        ) : (
          <Kicker n="01">Teach Claude something new</Kicker>
        )}
        <h1 className="ds-h1 mt-5 max-w-[20ch] break-words">{title}</h1>
        <div className="ds-lead mt-5 max-w-[62ch] !text-[clamp(17px,1.8vw,21px)]">{lead}</div>
      </div>
      <div className="relative mt-10 sm:mt-12">{children}</div>
    </main>
  );
}

export const NEW_LEAD = (
  <p>
    A skill is a short set of instructions Claude follows for one kind of task, like writing commit messages. Fill in three fields, or start from an example, then
    save it.
  </p>
);
