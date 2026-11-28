"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AI_HELP_SOON, askGuide, GUIDE_NO_ANSWER } from "@/lib/guide/protocol";
import type { SkillFields } from "@/lib/skills";

/**
 * "Draft with Claude" on Write a skill: a one-line idea in, the three fields filled in.
 * Nothing is saved here; the person edits the draft and saves it with the normal Save button (leak-scanned).
 */

const MAX_IDEA = 300;

/** Rendered only when the server has an API key (the editor shows a one-line note otherwise). */
export function DraftWithClaude({ onDraft }: { onDraft: (fields: SkillFields) => boolean }) {
  const ids = useId();
  const [idea, setIdea] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const busy = status !== null;

  const draft = () => {
    const q = idea.trim();
    if (!q || busy) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setError(null);
    setNote(null);
    setStatus("Writing the draft…");
    let reply = "";
    let filled = false;
    let offered = false; // a draft arrived (filled, or the person chose to keep what they wrote)
    let failed = false;
    void askGuide(
      { mode: "skill", message: q },
      (e) => {
        if (ctrl.signal.aborted) return;
        if (e.type === "text") reply += e.text;
        else if (e.type === "rewind") reply = reply.slice(0, Math.max(0, reply.length - e.chars));
        else if (e.type === "skill") {
          offered = true;
          filled = onDraft(e.fields);
          if (filled) setNote("Draft filled in below. Read it, change anything you like, then save.");
        } else if (e.type === "error") {
          failed = true;
          setError(e.message);
          setStatus(null);
        } else if (e.type === "unavailable") {
          failed = true;
          setUnavailable(`${AI_HELP_SOON}.`); // The key went away after the page loaded.
          setStatus(null);
        } else if (e.type === "done") {
          setStatus(null);
          // No draft: the guide answered in words instead (for example, the idea isn't something a skill can do).
          // Cancel on "Replace what you've written?" keeps their text and shows nothing.
          if (offered) return;
          if (!filled && reply.trim()) setNote(reply.trim());
          else if (!filled && !failed) setError(GUIDE_NO_ANSWER);
        }
      },
      ctrl.signal,
    );
  };

  return (
    <div className="rounded-ds-lg border border-[var(--accent-line)] bg-accent-soft/60 p-4 sm:p-5">
      <p className="flex items-center gap-2 text-[15px] font-semibold text-ink" id={`${ids}-title`}>
        <span className="text-accent">
          <SparkIcon />
        </span>
        Draft with Claude
      </p>
      {unavailable ? (
        <p className="ds-small mt-2 !text-[14px]" role="status">
          {unavailable} You can still write the skill yourself or start from an example.
        </p>
      ) : (
        <>
          <p className="ds-small mt-1.5 !text-[14px]">Say in one line what the skill should do. Claude fills in the three fields; you check them before saving.</p>
          {/* Not a <form>: this sits inside the skill editor's form, and forms can't nest. Enter is handled on the input. */}
          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
            <label htmlFor={`${ids}-idea`} className="sr-only">
              Your skill idea, in one line
            </label>
            <input
              id={`${ids}-idea`}
              className="ds-input min-h-11 w-full sm:min-w-0 sm:flex-1"
              value={idea}
              maxLength={MAX_IDEA}
              onChange={(e) => setIdea(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault(); // Don't submit the editor's form (that would save the skill).
                  draft();
                }
              }}
              placeholder="For example: summarize a pull request for my team"
              disabled={busy}
              autoComplete="off"
            />
            <button type="button" className="ds-btn ds-btn-brand shrink-0" onClick={draft} disabled={busy || !idea.trim()}>
              {busy ? "Drafting…" : "Draft it"}
            </button>
          </div>
          <div aria-live="polite" className="empty:hidden">
            {status && (
              <p className="mt-3 flex items-center gap-2.5 text-[14px] font-semibold text-ink-2">
                <span className="ds-pulse" aria-hidden />
                {status}
              </p>
            )}
            {note && <p className="mt-3 whitespace-pre-wrap text-[14.5px] text-ink-2">{note}</p>}
          </div>
          {error && (
            <p role="alert" className="mt-3 text-[14px] font-semibold text-danger">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function SparkIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />
    </svg>
  );
}
