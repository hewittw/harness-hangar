"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import {
  BLANK_SKILL,
  FIELD_LABEL,
  SKILL_DESCRIPTION_MAX,
  SKILL_EXAMPLES,
  SKILL_NAME_MAX,
  cleanDescription,
  normalizeSkillName,
  scanSkillFields,
  skillMarkdown,
  skillPath,
  typeSkillName,
  type SkillErrors,
  type SkillField,
  type SkillFields,
} from "@/lib/skills";
import { saveSkill, type SaveSkillState } from "./actions";
import { MY_SKILLS } from "./constants";
import { AiHelpSoon } from "@/components/ai-help-soon";
import { DraftWithClaude } from "./draft-with-claude";
import { UnpublishedNotice } from "@/components/unpublished-notice";

export type SkillEditorProps = {
  /** Harnesses the skill can be saved to. */
  harnesses: { id: string; name: string }[];
  /** Prefill. Anything that drafts a skill (for example a future "Draft with Claude") can pass fields here. */
  initial?: SkillFields;
  /** Preselected "Save to": a harness id, or MY_SKILLS. */
  defaultSaveTo?: string;
  /** Editing an existing skill instead of writing a new one. */
  edit?: { harnessId: string; harnessName: string; name: string; extraFrontmatter: string; otherFiles: number };
  /** Editing: the skill was just saved (show the confirmation first). */
  justSaved?: boolean;
  /** Editing: that save made a shared harness private again (#57). */
  justUnpublished?: boolean;
  /** Show "Draft with Claude" (new skills only). false (no API key on the server) shows a one-line "AI help is coming soon". */
  guideReady?: boolean;
};

const same = (a: SkillFields, b: SkillFields) => a.name === b.name && a.description === b.description && a.instructions === b.instructions;

const alertStyle = {
  borderColor: "color-mix(in oklab, var(--danger) 35%, transparent)",
  background: "color-mix(in oklab, var(--danger) 9%, transparent)",
};

/**
 * "Write a skill": three fields, a live SKILL.md preview, three one-click examples, then "Save to".
 * All state lives in `fields`; `fill` replaces it (used by the examples, and the way to prefill from elsewhere).
 */
export function SkillEditor({ harnesses, initial = BLANK_SKILL, defaultSaveTo = MY_SKILLS, edit, justSaved, justUnpublished, guideReady }: SkillEditorProps) {
  const [fields, setFields] = useState<SkillFields>(initial);
  const [saveTo, setSaveTo] = useState(defaultSaveTo);
  const [state, setState] = useState<SaveSkillState>(
    edit && justSaved
      ? { saved: { harnessId: edit.harnessId, harnessName: edit.harnessName, skillName: edit.name, created: false, unpublished: justUnpublished } }
      : {},
  );
  const [shownErrors, setShownErrors] = useState<SkillErrors>({});
  const [pending, start] = useTransition();
  const ids = useId();
  const errorRef = useRef<HTMLDivElement>(null);
  const savedRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const deferred = useDeferredValue(fields);
  const preview = useMemo(() => skillMarkdown(deferred, edit?.extraFrontmatter), [deferred, edit?.extraFrontmatter]);
  const liveFindings = useMemo(() => scanSkillFields(deferred), [deferred]);
  const findingsFor = (f: SkillField) => liveFindings.filter((x) => x.field === f).map((x) => x.message);

  useEffect(() => {
    if (state.saved) {
      // The Save button was at the bottom of a long form: bring the confirmation into view, then focus it.
      savedRef.current?.focus({ preventScroll: true });
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panelRef.current?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    }
    else if (state.error) errorRef.current?.focus();
  }, [state]);

  const set = (field: SkillField, value: string) => {
    setFields((f) => ({ ...f, [field]: value }));
    if (shownErrors[field]) setShownErrors((e) => ({ ...e, [field]: undefined }));
  };

  /** Replace every field at once (examples, or any outside prefill). */
  const fill = (next: SkillFields) => {
    setFields(next);
    setShownErrors({});
    setState({});
  };

  const pristine = same(fields, initial) || SKILL_EXAMPLES.some((e) => same(fields, e.fields));
  const pickExample = (next: SkillFields) => {
    if (!pristine && !window.confirm("Replace what you've written with this example?")) return;
    fill(next);
  };

  const myskillsExists = harnesses.some((h) => h.name === MY_SKILLS);
  const saveToName = edit ? edit.harnessName : saveTo === MY_SKILLS ? MY_SKILLS : (harnesses.find((h) => h.id === saveTo)?.name ?? MY_SKILLS);
  const descLength = cleanDescription(fields.description).length;

  const submit = () => {
    start(async () => {
      const r = await saveSkill({ fields, saveTo, edit: edit ? { harnessId: edit.harnessId, name: edit.name } : undefined });
      setState(r);
      setShownErrors(r.fieldErrors ?? {});
      if (r.saved) setFields((f) => ({ ...f, name: r.saved!.skillName }));
    });
  };

  if (state.saved) {
    const s = state.saved;
    return (
      <section ref={panelRef} className="ds-glow relative scroll-mt-28 overflow-hidden p-6 sm:p-9" aria-labelledby={`${ids}-saved`}>
        <div className="pointer-events-none absolute -right-24 -top-28 h-64 w-64 rounded-full opacity-25 blur-[70px]" style={{ background: "var(--brand)" }} aria-hidden />
        <span className="ds-chip ds-chip-ok relative">
          <span className="ds-dot" /> Saved and leak-scanned
        </span>
        <h2 id={`${ids}-saved`} ref={savedRef} tabIndex={-1} className="ds-h2 relative mt-5 break-words outline-none">
          {edit ? "Your changes are saved" : <>Your skill is in {s.harnessName}</>}
        </h2>
        <p className="ds-lead relative mt-4 max-w-[60ch] !text-[17px]">
          <code className="ds-mono text-ink">{s.skillName}</code> is saved in <strong className="text-ink">{s.harnessName}</strong>
          {s.created ? ", a new harness made for your skills" : ""}. When you install {s.harnessName} into a folder, Claude gets this skill at{" "}
          <code className="ds-mono text-ink">{skillPath(s.skillName)}</code>.
        </p>
        {s.unpublished && <UnpublishedNotice harnessId={s.harnessId} className="relative mt-5" />}
        <div className="relative mt-7 flex flex-wrap gap-3">
          <Link href={`/library/${s.harnessId}#skill`} className="ds-btn ds-btn-solid">
            See it in {s.harnessName}
          </Link>
          {edit ? (
            <button type="button" className="ds-btn ds-btn-glass" onClick={() => setState({})}>
              Keep editing
            </button>
          ) : (
            <button
              type="button"
              className="ds-btn ds-btn-glass"
              onClick={() => {
                fill(BLANK_SKILL);
                setSaveTo(s.harnessId);
              }}
            >
              Write another skill
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
      aria-describedby={state.error ? `${ids}-error` : undefined}
      noValidate
    >
      {/* ---------- fields ---------- */}
      <div className="flex min-w-0 flex-col gap-7">
        {!edit && guideReady === false && <AiHelpSoon>For now, write it yourself or start from an example.</AiHelpSoon>}
        {!edit && guideReady && (
          <DraftWithClaude
            onDraft={(next) => {
              if (!pristine && !window.confirm("Replace what you've written with Claude's draft?")) return false;
              fill(next);
              return true;
            }}
          />
        )}
        {!edit && (
          <div>
            <p className="ds-label" id={`${ids}-examples`}>
              Start from an example
            </p>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-labelledby={`${ids}-examples`}>
              {SKILL_EXAMPLES.map((e) => {
                const active = same(fields, e.fields);
                return (
                  <button
                    key={e.label}
                    type="button"
                    onClick={() => pickExample(e.fields)}
                    aria-pressed={active}
                    className={`ds-btn ds-btn-sm ${active ? "ds-btn-solid" : "ds-btn-glass"}`}
                  >
                    {e.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <Field
          id={`${ids}-name`}
          n="1"
          label={FIELD_LABEL.name}
          hint={
            <>
              Lowercase letters, numbers and hyphens. Claude saves it in{" "}
              <code className="ds-mono break-all text-ink">{skillPath(fields.name).replace(/SKILL\.md$/, "")}</code>
            </>
          }
          error={shownErrors.name}
          findings={findingsFor("name")}
        >
          {(describedBy, invalid) => (
            <input
              id={`${ids}-name`}
              className="ds-input font-[family-name:var(--font-code)] !text-[15px]"
              value={fields.name}
              onChange={(e) => set("name", typeSkillName(e.target.value))}
              onBlur={() => set("name", normalizeSkillName(fields.name))}
              maxLength={SKILL_NAME_MAX}
              placeholder="commit-message-style"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              required
            />
          )}
        </Field>

        <Field
          id={`${ids}-description`}
          n="2"
          label={FIELD_LABEL.description}
          hint={
            <>
              Claude reads this to decide when to use the skill, so say when. Start with &ldquo;Use when&hellip;&rdquo;.{" "}
              <span className={descLength > SKILL_DESCRIPTION_MAX ? "font-semibold text-danger" : "text-ink-3"}>
                {descLength} / {SKILL_DESCRIPTION_MAX}
              </span>
            </>
          }
          error={shownErrors.description}
          findings={findingsFor("description")}
        >
          {(describedBy, invalid) => (
            <textarea
              id={`${ids}-description`}
              className="ds-input !h-auto min-h-[88px] resize-y !py-3 !leading-[1.5]"
              value={fields.description}
              onChange={(e) => set("description", e.target.value)}
              rows={3}
              placeholder="Use when the user asks to write a commit message."
              aria-describedby={describedBy}
              aria-invalid={invalid}
              required
            />
          )}
        </Field>

        <Field
          id={`${ids}-instructions`}
          n="3"
          label={FIELD_LABEL.instructions}
          hint="The steps Claude follows when it uses the skill, in plain words. Headings (#), numbered lists and bullets (-) work."
          error={shownErrors.instructions}
          findings={findingsFor("instructions")}
        >
          {(describedBy, invalid) => (
            <textarea
              id={`${ids}-instructions`}
              className="ds-input !h-auto min-h-[280px] resize-y !py-3 font-[family-name:var(--font-code)] !text-[13.5px] !leading-[1.6]"
              value={fields.instructions}
              onChange={(e) => set("instructions", e.target.value)}
              rows={14}
              spellCheck
              aria-describedby={describedBy}
              aria-invalid={invalid}
              required
            />
          )}
        </Field>
      </div>

      {/* ---------- live preview (beside the fields on desktop, under them on phones) ---------- */}
      <aside className="min-w-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start" aria-labelledby={`${ids}-preview`}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={`${ids}-preview`} className="ds-label">
            Live preview
          </h2>
          <span className="ds-small !text-[13px]">The file Claude will read</span>
        </div>
        <figure className="ds-terminal relative m-0 mt-3">
          <div className="ds-terminal-bar">
            <i style={{ background: "#ff5f57" }} />
            <i style={{ background: "#febc2e" }} />
            <i style={{ background: "#28c840" }} />
            <span className="ml-3 min-w-0 flex-1 truncate font-[family-name:var(--font-code)] text-[12px] text-white/60">{skillPath(deferred.name)}</span>
          </div>
          <pre className="max-h-[70vh] overflow-auto [overflow-wrap:anywhere] max-sm:!px-4 max-sm:!text-[12px]" aria-live="off">
            <Highlighted md={preview} />
          </pre>
        </figure>
        {edit && edit.otherFiles > 0 && (
          <p className="ds-small mt-3 !text-[13px]">
            This skill also has {edit.otherFiles === 1 ? "1 other file" : `${edit.otherFiles} other files`}. They stay as they are.
          </p>
        )}
      </aside>

      {/* ---------- save ---------- */}
      <div className="flex min-w-0 flex-col gap-5 border-t border-hairline pt-7 lg:col-start-1">
        {edit ? (
          <p className="ds-small">
            Saving to <strong className="text-ink">{edit.harnessName}</strong>. A harness is your whole Claude Code setup: the rules, skills, tools and safety
            settings that make Claude work your way.
          </p>
        ) : (
          <label className="ds-field" htmlFor={`${ids}-saveto`}>
            <span>Save to</span>
            <select id={`${ids}-saveto`} className="ds-input cursor-pointer" value={saveTo} onChange={(e) => setSaveTo(e.target.value)} aria-describedby={`${ids}-saveto-hint`}>
              {!myskillsExists && <option value={MY_SKILLS}>{MY_SKILLS} (new)</option>}
              {harnesses.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <small id={`${ids}-saveto-hint`} className="ds-small !text-[13px] !font-normal">
              A harness is your whole Claude Code setup: the rules, skills, tools and safety settings that make Claude work your way. Install it in a folder and Claude
              gets this skill.
            </small>
          </label>
        )}

        {state.error && (
          <div id={`${ids}-error`} ref={errorRef} tabIndex={-1} role="alert" className="rounded-ds-md border px-4 py-3 text-[14.5px] text-danger outline-none" style={alertStyle}>
            <p className="font-semibold">{state.error}</p>
            {state.otherFindings && state.otherFindings.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
                {state.otherFindings.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <button type="submit" className="ds-btn ds-btn-brand ds-btn-lg" disabled={pending}>
            {pending ? "Saving…" : edit ? "Save changes" : `Save to ${saveToName}`}
          </button>
          <span className="ds-small !text-[13px] !text-ink-3">Leak-scanned before it&apos;s stored.</span>
        </div>
      </div>
    </form>
  );
}

function Field({
  id,
  n,
  label,
  hint,
  error,
  findings,
  children,
}: {
  id: string;
  n: string;
  label: string;
  hint: ReactNode;
  error?: string;
  findings: string[];
  children: (describedBy: string, invalid: boolean) => ReactNode;
}) {
  const invalid = Boolean(error) || findings.length > 0;
  const describedBy = [`${id}-hint`, error ? `${id}-error` : "", findings.length ? `${id}-scan` : ""].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="flex items-center gap-2.5 text-[15px] font-semibold text-ink">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-hairline bg-sunken font-[family-name:var(--font-code)] text-[12px] text-accent" aria-hidden>
          {n}
        </span>
        {label}
      </label>
      {children(describedBy, invalid)}
      <p id={`${id}-hint`} className="ds-small !text-[13.5px]">
        {hint}
      </p>
      {error && (
        <p id={`${id}-error`} className="text-[14px] font-semibold text-danger">
          {error}
        </p>
      )}
      {findings.length > 0 && (
        <div id={`${id}-scan`} className="rounded-ds-md border px-3.5 py-2.5 text-[14px] text-ink-2" style={alertStyle}>
          <p className="font-semibold text-danger">Looks private. This can&apos;t be saved until it&apos;s removed:</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            {findings.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Dims the frontmatter fences and keys so the three values stand out. Dark in both themes, so fixed colors. */
function Highlighted({ md }: { md: string }) {
  const lines = md.split("\n");
  const end = lines.indexOf("---", 1);
  return (
    <>
      {lines.map((line, i) => {
        const inFront = i <= end;
        let node: ReactNode = line;
        if (inFront && line === "---") node = <span className="text-white/40">{line}</span>;
        else if (inFront) {
          const m = /^([A-Za-z0-9_-]+:)(.*)$/.exec(line);
          node = m ? (
            <>
              <span style={{ color: "#8ab4ff" }}>{m[1]}</span>
              <span className="text-white">{m[2]}</span>
            </>
          ) : (
            <span className="text-white/70">{line}</span>
          );
        } else if (/^#{1,6} /.test(line)) node = <span className="font-semibold text-white">{line}</span>;
        else node = <span className="text-white/80">{line}</span>;
        return (
          <span key={i}>
            {node}
            {i < lines.length - 1 ? "\n" : ""}
          </span>
        );
      })}
    </>
  );
}
