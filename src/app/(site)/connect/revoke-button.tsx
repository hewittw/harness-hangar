"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { revokeToken } from "@/app/actions";

/** id of the "Your tokens" heading on /connect: focus goes there once a token is revoked and its row is gone. */
export const TOKENS_HEADING_ID = "tokens-title";

/**
 * Revoke takes two clicks: the first asks to confirm (a stray click would disconnect a computer).
 * Keyboard: the confirm button gets focus; Cancel or Escape closes it and puts focus back on Revoke;
 * after revoking, focus moves to the "Your tokens" heading (the row itself is gone).
 */
export function RevokeButton({ id, label }: { id: string; label: string }) {
  const [confirming, setConfirming] = useState(false);
  const revokeRef = useRef<HTMLButtonElement>(null);
  const reopened = useRef(false);

  useEffect(() => {
    // Back from the confirm (Cancel or Escape): return focus to Revoke instead of dropping it on <body>.
    if (!confirming && reopened.current) revokeRef.current?.focus();
  }, [confirming]);

  const cancel = () => {
    reopened.current = true;
    setConfirming(false);
  };

  if (!confirming) {
    return (
      <button ref={revokeRef} type="button" className="ds-btn ds-btn-danger ds-btn-sm" aria-label={`Revoke ${label}`} onClick={() => setConfirming(true)}>
        Revoke
      </button>
    );
  }
  return (
    <form
      action={async (fd) => {
        await revokeToken(fd);
        document.getElementById(TOKENS_HEADING_ID)?.focus();
      }}
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label={`Confirm revoking ${label}`}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          cancel();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <span className="ds-small !text-[13px]">Claude Code on that computer stops connecting.</span>
      <ConfirmButton label={label} />
      <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={cancel}>
        Cancel
      </button>
    </form>
  );
}

function ConfirmButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      autoFocus
      disabled={pending}
      aria-label={`Yes, revoke ${label}`}
      className="ds-btn ds-btn-sm border-transparent text-white"
      style={{ background: "var(--danger-strong)", boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.25), 0 10px 30px -12px var(--danger)" }}
    >
      {pending ? "Revoking…" : "Yes, revoke"}
    </button>
  );
}
