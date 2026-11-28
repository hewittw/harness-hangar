"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useAuth } from "@clerk/nextjs";
import { copySharedHarness, type CopyResult } from "@/app/(site)/marketplace/actions";
import { PlusIcon } from "./glyphs";

/**
 * "Copy to my harnesses" for a shared harness. Signed out: a link to sign in that comes back here.
 * Signed in: copies it into your account (renamed if you already have one with that name).
 */
export function CopyHarnessButton({ slug }: { slug: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [result, setResult] = useState<CopyResult | null>(null);
  const [pending, start] = useTransition();

  if (!isLoaded) {
    return (
      <button type="button" className="ds-btn ds-btn-brand ds-btn-sm" disabled>
        <PlusIcon /> Copy to my harnesses
      </button>
    );
  }
  if (!isSignedIn) {
    return (
      <Link href={`/sign-in?redirect_url=${encodeURIComponent(`/marketplace/h/${slug}`)}`} className="ds-btn ds-btn-brand ds-btn-sm">
        <PlusIcon /> Sign in to copy
      </Link>
    );
  }

  return (
    <div className="contents">
      <button
        type="button"
        className="ds-btn ds-btn-brand ds-btn-sm"
        disabled={pending || result?.ok}
        onClick={() =>
          start(async () => {
            setResult(null);
            setResult(
              await copySharedHarness(slug).catch((): CopyResult => ({ ok: false, message: "Couldn't reach Hangar. Check your connection and try again." })),
            );
          })
        }
      >
        <PlusIcon /> {pending ? "Copying…" : result?.ok ? "Copied" : "Copy to my harnesses"}
      </button>
      <div className="order-last basis-full" aria-live="polite">
        {result?.ok && (
          <p className="ds-small mt-1 !text-[14.5px]">
            Saved to My harnesses as <span className="font-semibold text-ink">&ldquo;{result.harnessName}&rdquo;</span>.{" "}
            <Link href={`/library/${result.harnessId}`} className="font-semibold text-accent underline-offset-4 hover:underline">
              Open your copy
            </Link>
          </p>
        )}
        {result && !result.ok && (
          <p role="alert" className="mt-1 text-[14.5px] font-semibold text-danger">
            {result.message}
          </p>
        )}
      </div>
    </div>
  );
}
