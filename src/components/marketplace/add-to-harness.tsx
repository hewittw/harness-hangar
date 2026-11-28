"use client";

import Link from "next/link";
import { useEffect, useId, useState, useTransition } from "react";
import { useAuth } from "@clerk/nextjs";
import type { MarketplaceItem } from "@/lib/marketplace/item";
import { MARKETPLACE_PICKS, planPart } from "@/lib/marketplace/to-part";
import { UnpublishedNotice } from "@/components/unpublished-notice";
import { addMarketplaceItem, listHarnessChoices, type AddResult, type HarnessChoice } from "@/app/(site)/marketplace/actions";
import { PlusIcon } from "./glyphs";

const PICKS = "__picks__";

/**
 * "Add to a harness". Signed out: a link to sign in that comes back here.
 * Signed in: pick one of your harnesses or "Marketplace picks" (made for you if you don't have it yet).
 */
export function AddToHarness({ item }: { item: MarketplaceItem }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<HarnessChoice[] | null>(null);
  const [target, setTarget] = useState<string>(PICKS);
  const [result, setResult] = useState<AddResult | null>(null);
  const [pending, start] = useTransition();
  const panelId = useId();
  const groupId = useId();

  useEffect(() => {
    if (!open || choices) return;
    let live = true;
    listHarnessChoices()
      .then((c) => live && setChoices(c ?? []))
      .catch(() => live && setChoices([]));
    return () => {
      live = false;
    };
  }, [open, choices]);

  if (!isLoaded) {
    return (
      <button type="button" className="ds-btn ds-btn-brand ds-btn-sm" disabled>
        <PlusIcon /> Add to a harness
      </button>
    );
  }
  if (!isSignedIn) {
    return (
      <Link href={`/sign-in?redirect_url=${encodeURIComponent(`/marketplace/${item.slug}`)}`} className="ds-btn ds-btn-brand ds-btn-sm">
        <PlusIcon /> Sign in to add
      </Link>
    );
  }

  const picks = choices?.find((c) => c.name === MARKETPLACE_PICKS);
  const others = choices?.filter((c) => c.name !== MARKETPLACE_PICKS) ?? [];

  const submit = () => {
    setResult(null);
    start(async () => {
      const r = await addMarketplaceItem(item.slug, target === PICKS ? { picks: true } : { harnessId: target }).catch(
        (): AddResult => ({ ok: false, message: "Couldn't reach Hangar. Check your connection and try again." }),
      );
      setResult(r);
      if (r.ok && r.created) setChoices(null); // refresh the list next time ("Marketplace picks" now exists)
    });
  };

  return (
    <div className="contents">
      <button
        type="button"
        className="ds-btn ds-btn-brand ds-btn-sm"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <PlusIcon /> Add to a harness
      </button>
      {open && (
        <div id={panelId} className="mk-rise order-last basis-full rounded-ds-lg border border-hairline bg-sunken p-4 sm:p-5">
          {result?.ok ? (
            <div className="flex flex-col gap-3" role="status">
              {planPart(item).as === "rule" ? (
                <>
                  <p className="font-semibold">
                    <span className="text-ok">Added.</span> The install steps for &ldquo;{item.name}&rdquo; are now in {result.harnessName}
                    {result.created ? " (a new harness)" : ""}.
                  </p>
                  <p className="ds-small">
                    When you install that harness into a folder, its CLAUDE.md tells Claude how to install {item.name}, and Claude asks you first.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold">
                    <span className="text-ok">Added.</span> &ldquo;{item.name}&rdquo; is now in {result.harnessName}
                    {result.created ? " (a new harness)" : ""}.
                  </p>
                  <p className="ds-small">Install that harness into a folder and it comes along. You can see it on My harnesses.</p>
                </>
              )}
              {result.unpublished && <UnpublishedNotice harnessId={result.harnessId} />}
              <div className="flex flex-wrap gap-2">
                <Link href={`/library/${result.harnessId}`} className="ds-btn ds-btn-solid ds-btn-sm">
                  Open {result.harnessName}
                </Link>
                <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setResult(null)}>
                  Add to another
                </button>
              </div>
            </div>
          ) : (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <fieldset className="flex flex-col gap-2" aria-describedby={groupId}>
                <legend className="mb-1 font-semibold">Which harness?</legend>
                <p id={groupId} className="ds-small -mt-1 mb-1 !text-[13.5px]">
                  A harness is your whole Claude Code setup. Pick where this goes.
                </p>
                {choices === null ? (
                  <p className="ds-small" role="status">
                    Loading your harnesses…
                  </p>
                ) : (
                  <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto pr-1">
                    <li>
                      <Choice id={PICKS} name="target" checked={target === PICKS} onChange={setTarget}>
                        {MARKETPLACE_PICKS}
                        <span className="ds-small !text-[12.5px]">{picks ? " · yours" : " · new, made for you"}</span>
                      </Choice>
                    </li>
                    {others.map((h) => (
                      <li key={h.id}>
                        <Choice id={h.id} name="target" checked={target === h.id} onChange={setTarget}>
                          {h.name}
                        </Choice>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>
              {result && !result.ok && (
                <div className="rounded-ds-md border border-[color-mix(in_oklab,var(--danger)_35%,transparent)] p-3" role="alert">
                  <p className="text-[14px] font-medium text-danger">{result.message}</p>
                  {result.findings?.length ? (
                    <ul className="ds-small mt-2 list-disc pl-5 !text-[13.5px]">
                      {result.findings.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" className="ds-btn ds-btn-solid ds-btn-sm" disabled={pending || choices === null}>
                  {pending ? "Adding…" : "Add it"}
                </button>
                <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setOpen(false)}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

function Choice({
  id,
  name,
  checked,
  onChange,
  children,
}: {
  id: string;
  name: string;
  checked: boolean;
  onChange: (id: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-3 rounded-ds-md border px-3 py-2.5 text-[14.5px] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${checked ? "border-accent bg-accent-soft" : "border-hairline bg-raised hover:border-hairline-2"}`}
    >
      <input type="radio" name={name} value={id} checked={checked} onChange={() => onChange(id)} className="ds-check" />
      <span className="min-w-0 truncate">{children}</span>
    </label>
  );
}
