"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "./glyphs";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The item dialog. A native modal <dialog>: the page behind it is inert, Esc closes it, Tab stays inside,
 * the page doesn't scroll behind it, and focus goes back to whatever opened it when it closes.
 */
export function Modal({
  labelledBy,
  onClose,
  returnFocus,
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  /** The element to focus after closing (the card that opened it). */
  returnFocus: () => HTMLElement | null;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  const focusRef = useRef(returnFocus);
  useEffect(() => {
    closeRef.current = onClose;
    focusRef.current = returnFocus;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    // Start at the dialog itself so screen readers read the title first, and Tab goes to the first control.
    dialog.focus();

    const html = document.documentElement;
    const gap = window.innerWidth - html.clientWidth;
    const prev = { overflow: html.style.overflow, paddingRight: html.style.paddingRight };
    html.style.overflow = "hidden";
    if (gap > 0) html.style.paddingRight = `${gap}px`;

    const onCancel = (e: Event) => {
      e.preventDefault(); // we close through the router so the URL changes back too
      closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("keydown", onKey);
    return () => {
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("keydown", onKey);
      if (dialog.open) dialog.close();
      html.style.overflow = prev.overflow;
      html.style.paddingRight = prev.paddingRight;
      const back = focusRef.current();
      // After React has removed the dialog.
      requestAnimationFrame(() => back?.focus({ preventScroll: true }));
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      tabIndex={-1}
      className="mk-dialog"
      onClick={(e) => {
        // A click on the dim area around the sheet (the dialog box itself) closes it.
        if (e.target === e.currentTarget) closeRef.current();
      }}
    >
      {/* overflow-clip (not hidden) so the close button can stick while the sheet scrolls. */}
      <div className="mk-sheet ds-glow relative mx-auto w-full max-w-[880px] overflow-clip rounded-t-[26px] rounded-b-none sm:rounded-ds-xl">
        <div className="sticky top-0 z-10 flex h-0 justify-end">
          <button
            type="button"
            onClick={() => closeRef.current()}
            className="ds-icon-btn mk-glass mr-4 mt-4 shrink-0 !text-white"
            aria-label="Close"
          >
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
