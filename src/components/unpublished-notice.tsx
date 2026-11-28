import Link from "next/link";
import { UNPUBLISHED_NOTICE } from "@/lib/marketplace/community";

/**
 * #57: shown after any website save that made a shared harness private again because it changed.
 * The link goes to the harness page's "Share it" section, which runs the usual review and leak scan.
 */
export function UnpublishedNotice({ harnessId, className = "" }: { harnessId: string; className?: string }) {
  return (
    <div
      role="status"
      className={`flex flex-col gap-3 rounded-ds-md border px-4 py-3 text-[14.5px] sm:flex-row sm:items-center sm:justify-between ${className}`}
      style={{ borderColor: "color-mix(in oklab, var(--warn) 45%, transparent)", background: "color-mix(in oklab, var(--warn) 8%, var(--raised))" }}
    >
      <p className="font-semibold text-ink">{UNPUBLISHED_NOTICE}</p>
      <Link href={`/library/${harnessId}#share`} className="ds-btn ds-btn-glass ds-btn-sm shrink-0">
        Check and re-share
      </Link>
    </div>
  );
}
