"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { KIND_LABEL } from "@/lib/labels";
import { PUBLISHER_MAX, type NewRisky } from "@/lib/marketplace/community";
import { CautionList } from "@/components/marketplace/shared-parts";
import { CopyButton } from "@/components/copy-button";
import { getShareReview, keepSharedChanges, shareToMarketplace, stopSharing, type ReviewState, type ShareState } from "./share-actions";

type Shared = { slug: string; publisherName: string } | null;

const errorBox = "rounded-ds-md border px-4 py-3 text-[14.5px] text-danger";
const errorStyle = { borderColor: "color-mix(in oklab, var(--danger) 35%, transparent)", background: "color-mix(in oklab, var(--danger) 9%, transparent)" };

/**
 * Share a harness in the Marketplace, or stop sharing it.
 * Sharing has a review step first: Hangar runs the leak scan on every part again, lists exactly what becomes
 * public, calls out hooks and allow rules, and asks for the name to show (never the email).
 */
export function ShareZone({
  harnessId,
  origin,
  shared: initial,
  changed: initialChanged,
  version,
}: {
  harnessId: string;
  /** The harness's updated_at when this page was rendered (for "I checked them, keep sharing"). */
  version: string;
  origin: string;
  shared: Shared;
  /** Hooks and allow rules a save added since it was shared (or last checked). */
  changed: NewRisky | null;
}) {
  const [shared, setShared] = useState<Shared>(initial);
  const [changed, setChanged] = useState<NewRisky | null>(initialChanged);
  const [keepResult, setKeepResult] = useState<ShareState | null>(null);
  const [review, setReview] = useState<ReviewState | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [result, setResult] = useState<ShareState | null>(null);
  const [stopError, setStopError] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const nameId = useId();
  const listId = useId();

  if (shared) {
    const link = `${origin}/marketplace/h/${shared.slug}`;
    const fresh = changed && (changed.hooks.length > 0 || changed.allows.length > 0) ? changed : null;
    return (
      <div className="flex flex-col gap-4">
        {fresh && (
          <div role="status" className="flex flex-col gap-3">
            <p className="text-[15.5px] font-semibold text-ink">
              This harness is public: new hooks and allow rules are now visible to everyone.
            </p>
            <p className="ds-small">
              A save since you shared it added the {fresh.hooks.length && fresh.allows.length ? "hooks and allow rules" : fresh.hooks.length ? (fresh.hooks.length === 1 ? "hook" : "hooks") : fresh.allows.length === 1 ? "allow rule" : "allow rules"} below. Anyone who copies or installs it gets them. Check them, then keep them shared or unpublish.
            </p>
            <CautionList hooks={fresh.hooks} allows={fresh.allows} who="you" />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="ds-btn ds-btn-glass ds-btn-sm"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setKeepResult(null);
                    const r = await keepSharedChanges(harnessId, version).catch((): ShareState => ({ ok: false, message: "Couldn't reach Hangar. Try again." }));
                    setKeepResult(r);
                    if (r.ok) setChanged(null);
                    // Changed since this page loaded: reload it to show what's there now.
                    else if (r.changed) router.refresh();
                  })
                }
              >
                {pending ? "Checking…" : "I checked them, keep sharing"}
              </button>
            </div>
            {keepResult && !keepResult.ok && (
              <div role="alert" className={errorBox} style={errorStyle}>
                <p className="font-semibold">{keepResult.message}</p>
                {keepResult.findings && keepResult.findings.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
                    {keepResult.findings.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
        <p className="ds-small">
          Anyone with the link can see it and copy it, and it shows up under Community in the Marketplace, shared by{" "}
          <span className="font-semibold text-ink">{shared.publisherName}</span>. If you change this harness later, it becomes private again until you check it and share it again.
        </p>
        <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
          <code className="ds-code w-full min-w-0 flex-1 !px-3 !py-2 !text-[12.5px] ![word-break:normal] [overflow-wrap:anywhere]">{link}</code>
          <CopyButton text={link} label="Copy link" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/marketplace/h/${shared.slug}`} className="ds-btn ds-btn-glass ds-btn-sm">
            See it in the Marketplace
          </Link>
          {confirmStop ? (
            <>
              <button
                type="button"
                className="ds-btn ds-btn-danger ds-btn-sm"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    setStopError(null);
                    const r = await stopSharing(harnessId).catch(() => ({ ok: false as const, message: "Couldn't reach Hangar. Try again." }));
                    if (r.ok) {
                      setShared(null);
                      setConfirmStop(false);
                      setReview(null);
                      setResult(null);
                    } else setStopError(r.message);
                  })
                }
              >
                {pending ? "Unpublishing…" : "Yes, unpublish"}
              </button>
              <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setConfirmStop(false)}>
                Keep it shared
              </button>
            </>
          ) : (
            <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setConfirmStop(true)}>
              Unpublish
            </button>
          )}
        </div>
        {confirmStop && <p className="ds-small !text-[13.5px]">It disappears from the Marketplace and the link stops working. Copies people already made stay theirs.</p>}
        {stopError && (
          <p role="alert" className={errorBox} style={errorStyle}>
            {stopError}
          </p>
        )}
      </div>
    );
  }

  const openReview = () =>
    start(async () => {
      setResult(null);
      const r = await getShareReview(harnessId).catch((): ReviewState => ({ ok: false, message: "Couldn't reach Hangar. Check your connection and try again." }));
      setReview(r);
      if (r.ok) {
        setDisplayName(r.defaultName);
        setAgreed(false);
      }
    });

  if (!review) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="ds-small">
          Let other people find this harness in the Marketplace and copy it. You&apos;ll see exactly what becomes public before anything is shared.
        </p>
        <button type="button" className="ds-btn ds-btn-brand" onClick={openReview} disabled={pending}>
          {pending ? "Checking…" : "Share to Marketplace"}
        </button>
      </div>
    );
  }

  if (!review.ok) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className={errorBox} style={errorStyle}>
          {review.message}
        </p>
        <button type="button" className="ds-btn ds-btn-glass ds-btn-sm" onClick={openReview} disabled={pending}>
          Try again
        </button>
      </div>
    );
  }

  const r = review.review;
  const findings = result && !result.ok && result.findings?.length ? result.findings : r.findings;

  if (findings.length) {
    return (
      <div className="flex flex-col gap-4">
        <div role="alert" className={errorBox} style={errorStyle}>
          <p className="font-semibold">The leak scan found something that looks private, so this harness can&apos;t be shared yet.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
            {findings.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
        <p className="ds-small">Fix each item (in Claude Code, then save the harness again), and come back to share it.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ds-btn ds-btn-glass ds-btn-sm" onClick={openReview} disabled={pending}>
            {pending ? "Checking…" : "Check again"}
          </button>
          <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setReview(null)}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  const submit = () =>
    start(async () => {
      const s = await shareToMarketplace(harnessId, displayName, r.version).catch(
        (): ShareState => ({ ok: false, message: "Couldn't reach Hangar. Check your connection and try again." }),
      );
      setResult(s);
      // The harness changed while the owner was reviewing it: load the review again, keeping the message on screen.
      if (!s.ok && s.changed) {
        const fresh = await getShareReview(harnessId).catch((): ReviewState => ({ ok: false, message: "Couldn't reach Hangar. Check your connection and try again." }));
        setReview(fresh);
        setAgreed(false);
        return;
      }
      if (s.ok) {
        setShared({ slug: s.slug, publisherName: s.publisherName });
        setChanged(null);
      }
    });

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (agreed) submit();
      }}
    >
      <div>
        <h4 className="ds-h3 !text-[17px]">What becomes public</h4>
        <p className="ds-small mt-1">
          The scan found nothing private. Anyone will be able to see and copy the name, the description and all {r.parts.length}{" "}
          {r.parts.length === 1 ? "part" : "parts"} below.
        </p>
        <div className="mt-3 rounded-ds-md border border-hairline bg-sunken px-4 py-3 text-[14px]">
          <p>
            <span className="ds-label !normal-case !tracking-normal">Name</span> <span className="ml-2 font-semibold [overflow-wrap:anywhere]">{r.name}</span>
          </p>
          <p className="mt-1">
            <span className="ds-label !normal-case !tracking-normal">Description</span>{" "}
            <span className="ml-2 [overflow-wrap:anywhere]">{r.description || "None"}</span>
          </p>
        </div>
        <ul id={listId} className="ds-divide mt-3 max-h-80 overflow-auto rounded-ds-md border border-hairline" tabIndex={0} aria-label="Parts that become public">
          {r.parts.map((p, i) => (
            <li key={`${p.kind}:${p.name}:${i}`} className="px-4 py-2.5 text-[14px]">
              <span className="ds-chip !h-6 !px-2 !text-[11.5px]">{KIND_LABEL[p.kind].one}</span>{" "}
              <span className="font-semibold [overflow-wrap:anywhere]">{p.name}</span>
              <span className="mt-0.5 block text-ink-2 [overflow-wrap:anywhere]">{p.detail}</span>
            </li>
          ))}
        </ul>
      </div>

      <CautionList hooks={r.hooks} allows={r.allows} who="you" />

      <label className="ds-field" htmlFor={nameId}>
        <span>Name to show as the publisher</span>
        <input
          id={nameId}
          className="ds-input"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={PUBLISHER_MAX}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={`${nameId}-hint`}
        />
        <span id={`${nameId}-hint`} className="!text-[13px] !font-normal text-ink-3">
          Your username, or Anonymous. Hangar never shows your email.
        </span>
      </label>

      <label className="flex items-start gap-3 text-[14.5px]">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--accent)]" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>I checked the list above and want to share this harness publicly.</span>
      </label>

      {result && !result.ok && (
        <p role="alert" className={errorBox} style={errorStyle}>
          {result.message}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="ds-btn ds-btn-brand" disabled={!agreed || pending}>
          {pending ? "Sharing…" : "Share publicly"}
        </button>
        <button type="button" className="ds-btn ds-btn-ghost" onClick={() => setReview(null)} disabled={pending}>
          Cancel
        </button>
      </div>
    </form>
  );
}
