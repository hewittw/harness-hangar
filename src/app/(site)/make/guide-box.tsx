"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { AI_HELP_SOON, askGuide, GUIDE_NO_ANSWER, MAX_MESSAGE_CHARS } from "@/lib/guide/protocol";
import { MAX_RULE_CHARS, type GuideProposal } from "@/lib/guide/proposal";
import { KIND_LABEL } from "@/lib/labels";
import { kindLabel } from "@/lib/marketplace/kinds";
import { createFromGuide, type CreateFromGuideState } from "./guide-actions";

/**
 * Combine page: "Describe what you're building". The guide streams its thinking as plain text, then a
 * proposal the person edits as a checklist. "Create it" saves through createFromGuide (re-checked, leak-scanned).
 */

const EXAMPLES = [
  "A setup for my lab's Python projects",
  "Writing a React website with tests",
  "Data analysis in Jupyter notebooks",
];

type Phase =
  | { kind: "idle" }
  | { kind: "running"; status: string }
  | { kind: "proposal" }
  | { kind: "error"; message: string }
  | { kind: "unavailable"; message: string };

type Draft = {
  name: string;
  description: string;
  parts: Set<string>;
  items: Set<string>;
  rules: { text: string; why: string; on: boolean }[];
};

const alertStyle = {
  borderColor: "color-mix(in oklab, var(--danger) 35%, transparent)",
  background: "color-mix(in oklab, var(--danger) 9%, transparent)",
};

/** Rendered only when the server has an API key (the page shows a one-line note otherwise). */
export function GuideBox() {
  const ids = useId();
  const [message, setMessage] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [text, setText] = useState("");
  const [proposal, setProposal] = useState<GuideProposal | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [result, setResult] = useState<CreateFromGuideState>({});
  const [creating, startCreate] = useTransition();
  const abortRef = useRef<AbortController | null>(null);
  const proposalHeading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (phase.kind === "proposal") proposalHeading.current?.focus();
  }, [phase.kind]);
  useEffect(() => {
    if (result.error) errorRef.current?.focus();
  }, [result]);

  const ask = (q = message) => {
    const msg = q.trim();
    if (!msg) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setText("");
    setProposal(null);
    setDraft(null);
    setResult({});
    setPhase({ kind: "running", status: "Thinking…" });
    let gotProposal = false;
    let failed = false;
    let shown = 0; // Characters of streamed text currently on screen.
    void askGuide(
      { mode: "harness", message: msg },
      (e) => {
        if (ctrl.signal.aborted) return;
        if (e.type === "text") {
          shown += e.text.length;
          setText((t) => t + e.text);
        } else if (e.type === "rewind") {
          // A turn is being re-run: take back its text so it doesn't show twice.
          shown = Math.max(0, shown - e.chars);
          setText((t) => t.slice(0, Math.max(0, t.length - e.chars)));
        }
        else if (e.type === "status") setPhase((p) => (p.kind === "running" ? { kind: "running", status: e.message } : p));
        else if (e.type === "proposal") {
          gotProposal = true;
          setProposal(e.proposal);
          setDraft({
            name: e.proposal.name,
            description: e.proposal.description,
            parts: new Set(e.proposal.parts.map((p) => p.id)),
            items: new Set(e.proposal.marketplace.map((i) => i.slug)),
            rules: e.proposal.rules.map((r) => ({ ...r, on: true })),
          });
          setPhase({ kind: "proposal" });
        } else if (e.type === "error") {
          failed = true;
          setPhase({ kind: "error", message: e.message });
        } else if (e.type === "unavailable") {
          failed = true;
          // The key went away after the page loaded. Say it calmly; the server's own wording is for logs.
          setPhase({ kind: "unavailable", message: `${AI_HELP_SOON}.` });
        } else if (e.type === "done" && !gotProposal && !failed) {
          // A plain answer stays on screen; finishing with nothing at all gets a clear message instead of a silent reset.
          setPhase(shown > 0 ? { kind: "idle" } : { kind: "error", message: GUIDE_NO_ANSWER });
        }
      },
      ctrl.signal,
    );
  };

  const stop = () => {
    abortRef.current?.abort();
    setPhase({ kind: "idle" });
  };

  const reset = () => {
    abortRef.current?.abort();
    setText("");
    setProposal(null);
    setDraft(null);
    setResult({});
    setPhase({ kind: "idle" });
  };

  const safety = useMemo(() => {
    if (!proposal || !draft) return 0;
    const sources = new Set(proposal.parts.filter((p) => draft.parts.has(p.id)).map((p) => p.harnessId));
    return [...sources].reduce((n, id) => n + (proposal.safetyRules[id] ?? 0), 0);
  }, [proposal, draft]);

  const picked = draft ? draft.parts.size + draft.items.size + draft.rules.filter((r) => r.on && r.text.trim()).length : 0;

  const create = () => {
    if (!draft) return;
    setResult({});
    startCreate(async () => {
      const r = await createFromGuide({
        name: draft.name,
        description: draft.description,
        partIds: proposal!.parts.filter((p) => draft.parts.has(p.id)).map((p) => p.id),
        slugs: proposal!.marketplace.filter((i) => draft.items.has(i.slug)).map((i) => i.slug),
        rules: draft.rules.filter((r) => r.on && r.text.trim()).map((r) => r.text),
      });
      if (r?.error) setResult(r);
    });
  };

  const toggle = (key: "parts" | "items", id: string) =>
    setDraft((d) => {
      if (!d) return d;
      const next = new Set(d[key]);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...d, [key]: next };
    });

  const running = phase.kind === "running";

  return (
    <section aria-labelledby={`${ids}-title`} className="ds-glow ds-noise relative overflow-hidden !rounded-ds-xl">
      <div className="pointer-events-none absolute -left-24 -top-32 h-72 w-[520px] max-w-full rounded-full opacity-25 blur-[90px]" style={{ background: "var(--brand)" }} aria-hidden />
      <div className="relative p-6 sm:p-9">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="ds-chip ds-chip-accent">
            <SparkIcon /> AI guide
          </span>
          <span className="ds-small !text-[13px]">Uses Claude. Nothing is saved until you click Create it.</span>
        </div>
        <h2 id={`${ids}-title`} className="ds-h2 mt-4">
          Describe what you&apos;re building
        </h2>
        <p className="ds-small mt-2 max-w-[68ch] !text-[15px]">
          The guide builds you a harness: your whole Claude Code setup, with the rules, skills, tools and safety settings that help with that work. It
          reuses parts of your harnesses, suggests Marketplace add-ons and writes a few new rules, and says why each one helps.
        </p>

        {phase.kind === "unavailable" ? (
          <div className="mt-6 flex items-start gap-3 rounded-ds-md border border-hairline bg-sunken/60 px-4 py-3.5 text-[15px] text-ink-2" role="status">
            <span className="mt-0.5 shrink-0 text-ink-3">
              <InfoIcon />
            </span>
            <span>
              <span className="font-semibold text-ink">{phase.message}</span> You can still pick parts by hand below.
            </span>
          </div>
        ) : (
          <form
            className="mt-6 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
          >
            <label htmlFor={`${ids}-q`} className="sr-only">
              What are you building?
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <textarea
                id={`${ids}-q`}
                className="ds-input !h-auto min-h-[56px] flex-1 resize-y !py-3.5 !text-[16px] !leading-[1.5]"
                rows={2}
                value={message}
                maxLength={MAX_MESSAGE_CHARS}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    ask();
                  }
                }}
                placeholder="For example: a setup for my lab's Python projects"
                disabled={running}
                aria-describedby={`${ids}-hint`}
              />
              {running ? (
                <button type="button" className="ds-btn ds-btn-glass ds-btn-lg shrink-0" onClick={stop}>
                  Stop
                </button>
              ) : (
                <button type="submit" className="ds-btn ds-btn-brand ds-btn-lg shrink-0" disabled={!message.trim()}>
                  Build my harness
                </button>
              )}
            </div>
            <div id={`${ids}-hint`} className="flex flex-wrap items-center gap-2">
              <span className="ds-small !text-[13px]">Try:</span>
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  className="ds-btn ds-btn-ghost ds-btn-sm"
                  disabled={running}
                  onClick={() => {
                    setMessage(ex);
                    ask(ex);
                  }}
                >
                  {ex}
                </button>
              ))}
            </div>
          </form>
        )}

        {(running || text) && (
          <div className="mt-6 rounded-ds-md border border-hairline bg-sunken/50 px-4 py-3.5">
            {running && (
              <p className="flex items-center gap-2.5 text-[14px] font-semibold text-ink-2" role="status">
                <span className="ds-pulse" aria-hidden />
                {phase.status}
              </p>
            )}
            {text && (
              <p className={`whitespace-pre-wrap text-[15.5px] leading-[1.6] text-ink ${running ? "mt-2.5" : ""}`} aria-live="polite">
                {text}
              </p>
            )}
          </div>
        )}

        {phase.kind === "error" && (
          <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-ds-md border px-4 py-3 text-[15px] text-danger" style={alertStyle}>
            <span className="font-semibold">{phase.message}</span>
            <button type="button" className="ds-btn ds-btn-glass ds-btn-sm" onClick={() => ask()} disabled={!message.trim()}>
              Try again
            </button>
          </div>
        )}

        {phase.kind === "proposal" && proposal && draft && (
          <div className="mt-8 border-t border-hairline pt-7">
            <h3 ref={proposalHeading} tabIndex={-1} className="ds-h3 outline-none">
              Here&apos;s your harness. Untick anything you don&apos;t want.
            </h3>
            {proposal.summary && <p className="ds-lead mt-3 max-w-[70ch] !text-[17px]">{proposal.summary}</p>}

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <label className="ds-field">
                <span>Name</span>
                <input className="ds-input" value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </label>
              <label className="ds-field">
                <span>What it&apos;s for</span>
                <input className="ds-input" value={draft.description} maxLength={500} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </label>
            </div>

            {proposal.parts.length > 0 && (
              <Group title="From your harnesses" count={proposal.parts.filter((p) => draft.parts.has(p.id)).length} total={proposal.parts.length}>
                {proposal.parts.map((p) => (
                  <Row
                    key={p.id}
                    checked={draft.parts.has(p.id)}
                    onToggle={() => toggle("parts", p.id)}
                    title={p.title}
                    mono={p.kind !== "rule"}
                    chips={[KIND_LABEL[p.kind].one, p.harnessName]}
                    why={p.why}
                  />
                ))}
              </Group>
            )}

            {safety > 0 && (
              <p className="mt-4 flex items-start gap-3 rounded-ds-md border border-[var(--accent-line)] bg-accent-soft px-3.5 py-3 text-[14px] leading-snug text-ink-2">
                <span className="mt-px shrink-0 text-accent">
                  <ShieldIcon />
                </span>
                <span>
                  <span className="font-semibold text-ink">
                    {safety} safety rule{safety === 1 ? "" : "s"} come{safety === 1 ? "s" : ""} along
                  </span>{" "}
                  from the harnesses these parts are in, so the new harness is never less safe.
                </span>
              </p>
            )}

            {proposal.marketplace.length > 0 && (
              <Group title="From the Marketplace" count={proposal.marketplace.filter((i) => draft.items.has(i.slug)).length} total={proposal.marketplace.length}>
                {proposal.marketplace.map((i) => (
                  <Row
                    key={i.slug}
                    checked={draft.items.has(i.slug)}
                    onToggle={() => toggle("items", i.slug)}
                    title={i.name}
                    chips={[kindLabel(i.kind)]}
                    why={i.why}
                    extra={
                      <Link href={`/marketplace/${i.slug}`} target="_blank" className="text-[13px] font-semibold text-accent underline-offset-4 hover:underline">
                        Details<span className="sr-only"> about {i.name} (opens in a new tab)</span>
                      </Link>
                    }
                  />
                ))}
              </Group>
            )}

            {draft.rules.length > 0 && (
              <Group title="New rules for Claude" count={draft.rules.filter((r) => r.on).length} total={draft.rules.length}>
                {draft.rules.map((r, i) => (
                  <li key={i}>
                    <div className={`flex items-start gap-3 rounded-ds-md border px-3.5 py-3 transition-colors ${r.on ? "border-[var(--accent-line)] bg-accent-soft" : "border-hairline"}`}>
                      <input
                        type="checkbox"
                        className="ds-check mt-3 shrink-0"
                        checked={r.on}
                        aria-label={`Include rule ${i + 1}`}
                        onChange={() => setDraft({ ...draft, rules: draft.rules.map((x, j) => (j === i ? { ...x, on: !x.on } : x)) })}
                      />
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <label htmlFor={`${ids}-rule-${i}`} className="sr-only">
                          Rule {i + 1}
                        </label>
                        <textarea
                          id={`${ids}-rule-${i}`}
                          className="ds-input !h-auto min-h-[44px] resize-y !bg-raised !py-2.5 !text-[15px] !leading-[1.5]"
                          rows={2}
                          value={r.text}
                          maxLength={MAX_RULE_CHARS}
                          onChange={(e) => setDraft({ ...draft, rules: draft.rules.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })}
                        />
                        <p className="ds-small !text-[13.5px]">
                          <span className="font-semibold text-ink-2">Why: </span>
                          {r.why}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </Group>
            )}

            {result.error && (
              <div ref={errorRef} tabIndex={-1} role="alert" className="mt-6 rounded-ds-md border px-4 py-3 text-[14.5px] text-danger outline-none" style={alertStyle}>
                <p className="font-semibold">{result.error}</p>
                {result.findings && result.findings.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
                    {result.findings.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3">
              <button type="button" className="ds-btn ds-btn-brand ds-btn-lg" onClick={create} disabled={creating || picked === 0 || !draft.name.trim()}>
                {creating ? "Creating…" : "Create it"}
              </button>
              <button type="button" className="ds-btn ds-btn-ghost" onClick={reset} disabled={creating}>
                Start over
              </button>
              <span className="ds-small !text-[13px] !text-ink-3">
                {picked} {picked === 1 ? "thing" : "things"} picked · leak-scanned before it&apos;s saved
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Group({ title, count, total, children }: { title: string; count: number; total: number; children: React.ReactNode }) {
  return (
    <fieldset className="mt-7 min-w-0">
      <legend className="ds-label mb-3 flex items-center gap-2">
        {title}
        <span className="text-ink-3/80">
          {count}/{total}
        </span>
      </legend>
      <ul className="flex flex-col gap-2">{children}</ul>
    </fieldset>
  );
}

function Row({
  checked,
  onToggle,
  title,
  mono,
  chips,
  why,
  extra,
}: {
  checked: boolean;
  onToggle: () => void;
  title: string;
  mono?: boolean;
  chips: string[];
  why: string;
  extra?: React.ReactNode;
}) {
  return (
    <li>
      <div
        className={`flex items-start gap-3 rounded-ds-md border px-3.5 py-3 transition-colors duration-150 ${
          checked ? "border-[var(--accent-line)] bg-accent-soft" : "border-hairline hover:border-hairline-2"
        }`}
      >
        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
          <input type="checkbox" className="ds-check mt-[3px] shrink-0" checked={checked} onChange={onToggle} />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span className={`min-w-0 break-words text-[15px] font-semibold leading-snug text-ink ${mono ? "ds-mono !text-[14px]" : ""}`}>{title}</span>
              {chips.filter(Boolean).map((c) => (
                <span key={c} className="ds-chip !h-6 !text-[11.5px]">
                  {c}
                </span>
              ))}
            </span>
            <span className="ds-small !text-[14px] leading-snug">
              <span className="font-semibold text-ink-2">Why: </span>
              {why}
            </span>
          </span>
        </label>
        {extra && <span className="shrink-0 pt-0.5">{extra}</span>}
      </div>
    </li>
  );
}

function SparkIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" />
    </svg>
  );
}
