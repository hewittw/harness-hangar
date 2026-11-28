"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import { getMarketplaceSaves, importMarketplaceSaves, setMarketplaceSave } from "@/app/(site)/marketplace/actions";
import { readStoredList, useStoredList, writeStoredList } from "./use-stored-list";

/**
 * Hearts. Signed in: saved in your account (marketplace_saves). Signed out: saved in this browser (localStorage),
 * and moved into your account the next time you sign in.
 */

const KEY = "hangar:marketplace:saves";

type Notice = { id: number; text: string };
const NONE: ReadonlySet<string> = new Set();

type SavesState = {
  saved: ReadonlySet<string>;
  /** False until we know the saves (account fetch, or auth loaded for this browser's list). */
  ready: boolean;
  signedIn: boolean;
  toggle: (slug: string, force?: boolean) => void;
};

const Ctx = createContext<SavesState | null>(null);

export function useSaves(): SavesState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSaves needs <SavesProvider>");
  return v;
}

export function SavesProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const signedIn = Boolean(isSignedIn);
  const [local, setLocal] = useStoredList(KEY);
  const localSet = useMemo(() => new Set(local), [local]);
  const [account, setAccount] = useState<{ user: boolean; set: Set<string> } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const toldLocal = useRef(false);
  /** Hearts toggled while the account's saves were still loading; applied on top of what loads. */
  const early = useRef(new Map<string, boolean>());

  const say = useCallback((text: string) => setNotice({ id: Date.now(), text }), []);

  // Signed in: load the account's saves, first moving in any hearts made while signed out.
  useEffect(() => {
    if (!isLoaded || !signedIn) return;
    let live = true;
    const pending = readStoredList(KEY);
    (pending.length ? importMarketplaceSaves(pending) : getMarketplaceSaves())
      .then((slugs) => {
        if (!live) return;
        if (pending.length) writeStoredList(KEY, null);
        const set = new Set(slugs);
        for (const [slug, on] of early.current) {
          if (on) set.add(slug);
          else set.delete(slug);
        }
        early.current.clear();
        setAccount({ user: true, set });
      })
      .catch(() => live && setAccount({ user: true, set: new Set() }));
    return () => {
      live = false;
    };
  }, [isLoaded, signedIn]);

  const saved: ReadonlySet<string> = signedIn ? (account?.set ?? NONE) : localSet;
  const ready = isLoaded && (!signedIn || account !== null);

  const toggle = useCallback(
    (slug: string, force?: boolean) => {
      const want = force ?? !saved.has(slug);
      if (want === saved.has(slug)) return;
      const next = new Set(saved);
      if (want) next.add(slug);
      else next.delete(slug);
      if (!signedIn) {
        setLocal(next);
        if (want && !toldLocal.current) {
          toldLocal.current = true;
          say("Saved on this device. Sign in to keep your saves everywhere.");
        } else say(want ? "Saved." : "Removed from your saves.");
        return;
      }
      setAccount({ user: true, set: next });
      if (!account) early.current.set(slug, want);
      say(want ? "Saved." : "Removed from your saves.");
      const undo = () =>
        setAccount((cur) => {
          const back = new Set(cur?.set ?? []);
          if (want) back.delete(slug);
          else back.add(slug);
          return { user: true, set: back };
        });
      setMarketplaceSave(slug, want)
        .then((r) => {
          if (r.ok) return;
          undo();
          say(r.message);
        })
        .catch(() => {
          undo();
          say("Couldn't save that. Check your connection and try again.");
        });
    },
    [saved, signedIn, say, setLocal, account],
  );

  const value = useMemo(() => ({ saved, ready, signedIn, toggle }), [saved, ready, signedIn, toggle]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <Toast notice={notice} />
    </Ctx.Provider>
  );
}

/**
 * One quiet toast at the bottom, also read out by screen readers. It is a popover, so it shows in the top layer,
 * above the item dialog too.
 */
function Toast({ notice }: { notice: Notice | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hiddenId, setHiddenId] = useState(0);
  const shown = notice && notice.id !== hiddenId ? notice : null;
  useEffect(() => {
    if (!notice) return;
    const el = ref.current;
    try {
      // Re-show so it lands above anything opened since (like the item dialog).
      if (el?.matches(":popover-open")) el.hidePopover();
      el?.showPopover();
    } catch {}
    const t = setTimeout(() => setHiddenId(notice.id), 2600);
    return () => clearTimeout(t);
  }, [notice]);
  return (
    <div ref={ref} popover="manual" className="mk-toast-layer" role="status" aria-live="polite">
      {shown && (
        <p key={shown.id} className="mk-toast ds-glass rounded-full border border-hairline-2 px-4 py-2.5 text-[14px] font-medium text-ink">
          {shown.text}
        </p>
      )}
    </div>
  );
}
