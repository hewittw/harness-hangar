import Link from "next/link";
import type { HarnessNotice } from "@/lib/notices";
import { installCommand } from "@/lib/install-command";
import { CopyButton } from "@/components/copy-button";
import { ArrowIcon } from "./ui";

/**
 * "New: review what was saved" and "Updated since you installed it", on My harnesses cards and the
 * harness page. Data comes from harnessNotices() (src/lib/server/installs.ts).
 */

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** On a My harnesses card. Sits above the card's full-size link, like the copy button. */
export function CardNotices({ id, notice }: { id: string; notice?: HarnessNotice }) {
  if (!notice?.needsReview && !notice?.updatedSinceInstall) return null;
  return (
    <div className="relative z-[2] flex flex-col items-start gap-2">
      {notice.needsReview && (
        <Link href={`/library/${id}/review`} className={`ds-chip ds-chip-accent no-underline hover:underline ${focusRing}`}>
          <span className="ds-dot" /> New: review what was saved
        </Link>
      )}
      {notice.updatedSinceInstall && (
        <p className="text-[13.5px] leading-snug text-ink-2">
          <span className="ds-chip ds-chip-brand mb-1.5">Updated since you installed it</span>
          <span className="block">To update a folder, copy the install command below and run it there.</span>
        </p>
      )}
    </div>
  );
}

/** On the harness page, under the header. */
export function HarnessNotices({ id, name, notice }: { id: string; name: string; notice?: HarnessNotice }) {
  if (!notice) return null;
  const cmd = installCommand(name);
  return (
    <div className="mt-6 flex flex-col gap-3">
      {notice.needsReview ? (
        <section aria-labelledby="review-notice" className="ds-card flex flex-col gap-3 p-5" style={{ borderColor: "var(--accent-line)" }}>
          <h2 id="review-notice" className="flex items-center gap-2 font-semibold text-accent">
            <span className="ds-dot" aria-hidden /> New: review what was saved
          </h2>
          <p className="ds-small !text-[14px]">Claude saved this harness for you. Check each part, untick anything you don&apos;t want, and fix the wording of rules.</p>
          <Link href={`/library/${id}/review`} className="ds-btn ds-btn-solid ds-btn-sm self-start">
            Review what was saved <ArrowIcon />
          </Link>
        </section>
      ) : (
        <Link href={`/library/${id}/review`} className={`ds-small self-start font-semibold !text-accent underline-offset-4 hover:underline ${focusRing}`}>
          Remove parts or reword rules
        </Link>
      )}
      {notice.updatedSinceInstall && (
        <section aria-labelledby="update-notice" className="ds-card flex flex-col gap-3 p-5">
          <h2 id="update-notice" className="flex items-center gap-2 font-semibold">
            <span className="ds-chip ds-chip-brand">Updated since you installed it</span>
          </h2>
          <p className="ds-small !text-[14px]">
            This harness changed after you last installed it. To update a folder, open Claude Code in that folder and run this command. Claude shows what
            changed and backs up your files before it replaces anything.
          </p>
          <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
            <code className="ds-code w-full min-w-0 flex-1 ![word-break:normal] [overflow-wrap:anywhere]">{cmd}</code>
            <CopyButton text={cmd} />
          </div>
        </section>
      )}
    </div>
  );
}
