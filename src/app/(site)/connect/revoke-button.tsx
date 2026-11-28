"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { revokeToken } from "@/app/actions";

/** Revoke takes two clicks: the first asks to confirm (a stray click would disconnect a computer). */
export function RevokeButton({ id, label }: { id: string; label: string }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button type="button" className="ds-btn ds-btn-danger ds-btn-sm" aria-label={`Revoke ${label}`} onClick={() => setConfirming(true)}>
        Revoke
      </button>
    );
  }
  return (
    <form action={revokeToken} className="flex flex-wrap items-center gap-2" role="group" aria-label={`Confirm revoking ${label}`}>
      <input type="hidden" name="id" value={id} />
      <span className="ds-small !text-[13px]">Claude Code on that computer stops connecting.</span>
      <ConfirmButton label={label} />
      <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setConfirming(false)}>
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
