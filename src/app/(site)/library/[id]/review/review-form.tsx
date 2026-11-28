"use client";

import { useMemo, useState, useTransition } from "react";
import type { PartKind } from "@/lib/harness";
import { KindIcon } from "../../ui";
import { submitReview, type ReviewState } from "./actions";

export type ReviewItem = {
  /** kind:name, the part's key (part ids change on every save). */
  key: string;
  name: string;
  /** Rules only: the editable text. */
  text?: string;
  /** One line about the part: a rule's section, a skill's files, an MCP tool's address. */
  detail: string;
  /** Parts that run code or widen access say so in plain words. */
  warn?: string;
};

export type ReviewGroup = { kind: PartKind; heading: string; about: string; one: string; few: string; items: ReviewItem[] };

const count = (n: number, one: string, few: string) => `${n} ${n === 1 ? one : few}`;

export function ReviewForm({ harnessId, version, groups }: { harnessId: string; version: string; groups: ReviewGroup[] }) {
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [state, setState] = useState<ReviewState>({});
  const [pending, startTransition] = useTransition();

  const original = useMemo(() => new Map(groups.flatMap((g) => g.items).map((i) => [i.key, i.text])), [groups]);
  const total = original.size;
  const edited = Object.entries(texts).filter(([k, v]) => !removed.has(k) && v.trim() !== (original.get(k) ?? "").trim()).length;
  const findingsFor = (key: string | null) => (state.findings ?? []).filter((f) => f.key === key).map((f) => f.text);
  const harnessFindings = findingsFor(null);

  const toggle = (key: string, keep: boolean) =>
    setRemoved((s) => {
      const next = new Set(s);
      if (keep) next.delete(key);
      else next.add(key);
      return next;
    });

  function save() {
    setState({});
    const ruleText = Object.fromEntries(Object.entries(texts).filter(([k]) => !removed.has(k)));
    startTransition(async () => {
      // On success the action reloads this page with a "Saved" message; it only returns on a problem.
      const r = await submitReview({ harnessId, version, remove: [...removed], ruleText });
      if (r) setState(r);
    });
  }

  return (
    <form
      className="mt-10"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      aria-describedby={state.error ? "review-error" : undefined}
    >
      {groups.map((g) => (
        <section key={g.kind} aria-labelledby={`group-${g.kind}`} className="mt-12 first:mt-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id={`group-${g.kind}`} className="ds-h2 !text-[clamp(24px,3vw,32px)]">
              {g.heading}
            </h2>
            <span className="ds-chip">{count(g.items.length, g.one, g.few)}</span>
          </div>
          <p className="ds-small mt-2 max-w-[64ch]">{g.about}</p>
          <ul className="ds-glow ds-divide mt-5 overflow-hidden">
            {g.items.map((item) => {
              const keep = !removed.has(item.key);
              const inline = findingsFor(item.key);
              const fieldId = `text-${item.key}`;
              return (
                <li key={item.key} className={`relative px-5 py-4 transition-opacity sm:px-6 motion-reduce:transition-none ${keep ? "" : "opacity-60"}`}>
                  <label className="flex cursor-pointer items-start gap-3.5">
                    <input
                      type="checkbox"
                      className="ds-check mt-[3px] shrink-0"
                      checked={keep}
                      onChange={(e) => toggle(item.key, e.target.checked)}
                      aria-describedby={`detail-${item.key}`}
                    />
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-ds-md border border-hairline bg-sunken text-ink-2" aria-hidden>
                      <KindIcon kind={g.kind} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className={`font-semibold [overflow-wrap:anywhere] ${keep ? "" : "line-through"}`}>
                          <span className="sr-only">Keep {g.one} </span>
                          {item.name}
                        </span>
                        {!keep && <span className="ds-chip ds-chip-danger !h-6">Will be removed</span>}
                      </span>
                      <span id={`detail-${item.key}`} className="ds-mono mt-1 block !text-[12.5px] text-ink-3 [overflow-wrap:anywhere]">
                        {item.detail}
                      </span>
                      {item.warn && <span className="ds-small mt-1 block !text-[13px]">{item.warn}</span>}
                    </span>
                  </label>
                  {item.text !== undefined && keep && (
                    <div className="ds-field mt-3 sm:pl-[86px]">
                      <label htmlFor={fieldId} className="sr-only">
                        Wording of rule {item.name}
                      </label>
                      <textarea
                        id={fieldId}
                        className="ds-input !h-auto min-h-[72px] resize-y !py-2.5 !text-[15px] !leading-[1.5]"
                        rows={2}
                        maxLength={2000}
                        value={texts[item.key] ?? item.text}
                        onChange={(e) => setTexts((t) => ({ ...t, [item.key]: e.target.value }))}
                        aria-invalid={inline.length > 0 || undefined}
                        aria-describedby={inline.length ? `finding-${item.key}` : undefined}
                      />
                    </div>
                  )}
                  {inline.length > 0 && (
                    <ul id={`finding-${item.key}`} className="mt-3 space-y-1 text-[14px] leading-snug text-danger sm:pl-[86px]">
                      {inline.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <div className="ds-glass sticky bottom-4 z-10 mt-12 flex flex-col gap-3 rounded-ds-lg p-4 sm:p-5">
        {state.error && (
          <div
            id="review-error"
            role="alert"
            className="max-h-[40vh] overflow-auto rounded-ds-md border px-4 py-3 text-[14.5px] text-danger"
            style={{ borderColor: "color-mix(in oklab, var(--danger) 35%, transparent)", background: "color-mix(in oklab, var(--danger) 9%, transparent)" }}
          >
            <p className="font-semibold">{state.error}</p>
            {(state.findings?.length ?? 0) > 0 && (
              <p className="mt-1 text-ink-2">{harnessFindings.length ? harnessFindings.join(" ") : "Each problem is shown in red under its part above."}</p>
            )}
          </div>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-semibold" aria-live="polite">
              Keeping {total - removed.size} of {count(total, "part", "parts")}
              {edited > 0 ? ` · ${count(edited, "rule", "rules")} reworded` : ""}
            </p>
            <p className="ds-small !text-[13px]">Leak-scanned before it&apos;s stored. Saving also marks this harness as reviewed.</p>
          </div>
          <button type="submit" className="ds-btn ds-btn-solid shrink-0" disabled={pending}>
            {pending ? "Saving…" : "Save review"}
          </button>
        </div>
      </div>
    </form>
  );
}
