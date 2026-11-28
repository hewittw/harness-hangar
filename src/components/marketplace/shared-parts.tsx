import type { ReactNode } from "react";
import type { PartInput, PartKind } from "@/lib/harness";
import { KIND_LABEL, KIND_ORDER, kindCount } from "@/lib/labels";
import type { HookWarning } from "@/lib/marketplace/community";
import { ChevronIcon, KindIcon } from "@/app/(site)/library/ui";

/**
 * Read-only views of a harness's parts, for shared (community) harnesses and the "Share to Marketplace" review.
 * Server-safe: no hooks, no client code. Every value is shown as text (React escapes it), never as HTML.
 */

type Part<K extends PartKind> = Extract<PartInput, { kind: K }>;
type Keyed = PartInput & { id?: string };

const keyOf = (p: Keyed, i: number) => p.id ?? `${p.kind}:${p.name}:${i}`;

/** Every hook and allow rule, listed one by one, because they act without asking. */
export function CautionList({ hooks, allows, who }: { hooks: HookWarning[]; allows: string[]; who: "you" | "them" }) {
  if (!hooks.length && !allows.length) return null;
  return (
    <div
      className="rounded-ds-lg border p-5 sm:p-6"
      style={{ borderColor: "color-mix(in oklab, var(--warn) 45%, transparent)", background: "color-mix(in oklab, var(--warn) 8%, var(--raised))" }}
    >
      <p className="ds-label" style={{ color: "var(--warn)" }}>
        Read these first
      </p>
      {hooks.length > 0 && (
        <div className="mt-3">
          <h3 className="ds-h3 !text-[17px]">
            {hooks.length === 1 ? "1 hook runs a command on its own" : `${hooks.length} hooks run commands on their own`}
          </h3>
          <p className="ds-small mt-1">
            {who === "you"
              ? "Anyone who installs this harness gets these commands, and Claude Code runs them automatically."
              : "If you install this harness, Claude Code runs these commands automatically, without asking each time."}
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {hooks.map((h, i) => (
              <li key={`${h.name}-${i}`} className="min-w-0">
                <p className="text-[14px] font-semibold">
                  {h.name} <span className="font-normal text-ink-2">· {h.when}</span>
                </p>
                <pre className="ds-code mt-1 max-h-40 overflow-auto !text-[12.5px] ![word-break:normal] [overflow-wrap:anywhere]">{h.commands.join("\n")}</pre>
              </li>
            ))}
          </ul>
        </div>
      )}
      {allows.length > 0 && (
        <div className={hooks.length ? "mt-5" : "mt-3"}>
          <h3 className="ds-h3 !text-[17px]">
            {allows.length === 1 ? "1 allow rule lets Claude act without asking" : `${allows.length} allow rules let Claude act without asking`}
          </h3>
          <p className="ds-small mt-1">
            {who === "you" ? "Anyone who installs this harness gives Claude these permissions." : "If you install this harness, Claude may do these things without checking with you."}
          </p>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {allows.map((rule, i) => (
              <li key={`${rule}-${i}`}>
                <code className="ds-mono inline-block break-all rounded-[6px] bg-sunken px-2 py-1 text-ink">{rule}</code>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Every part, grouped by kind, read-only. Long contents open on demand. */
export function SharedParts({ parts, headingLevel = 2 }: { parts: Keyed[]; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const byKind = <K extends PartKind>(k: K) => parts.filter((p): p is Part<K> & { id?: string } => p.kind === k);
  const kinds = KIND_ORDER.filter((k) => byKind(k).length);
  return (
    <div className="flex flex-col gap-10">
      {kinds.map((k) => (
        <section key={k} aria-labelledby={`shared-${k}`}>
          <div className="flex flex-wrap items-center gap-3">
            <H id={`shared-${k}`} className="ds-h3">
              {KIND_LABEL[k].many}
            </H>
            <span className="ds-chip">{kindCount(k, byKind(k).length)}</span>
          </div>
          <p className="ds-small mt-1.5 max-w-[64ch]">{KIND_LABEL[k].about}</p>
          <div className="ds-glow mt-4 overflow-hidden">
            <div className="ds-divide relative">
              {k === "rule" &&
                byKind("rule").map((p, i) => (
                  <Row key={keyOf(p, i)} kind="rule" name={p.content.section?.trim() || "Rule"}>
                    <p className="text-[15px] leading-[1.55] [overflow-wrap:anywhere]">{p.content.text}</p>
                  </Row>
                ))}
              {k === "permission" &&
                byKind("permission").map((p, i) => (
                  <Row key={keyOf(p, i)} kind="permission" name={p.content.effect}>
                    <code className="ds-mono break-all text-ink">{p.content.rule}</code>
                  </Row>
                ))}
              {k === "skill" &&
                byKind("skill").map((p, i) => (
                  <Expand key={keyOf(p, i)} kind="skill" name={p.name} meta={`${p.content.files.length} ${p.content.files.length === 1 ? "file" : "files"}`}>
                    {p.content.files.map((f) => (
                      <div key={f.path}>
                        <p className="ds-label mb-2 !normal-case !tracking-normal">{f.path}</p>
                        <Code>{f.content}</Code>
                      </div>
                    ))}
                  </Expand>
                ))}
              {k === "agent" &&
                byKind("agent").map((p, i) => (
                  <Expand key={keyOf(p, i)} kind="agent" name={p.name} meta={`${p.name}.md`}>
                    <Code>{p.content.content}</Code>
                  </Expand>
                ))}
              {k === "mcp_server" &&
                byKind("mcp_server").map((p, i) => (
                  <Expand key={keyOf(p, i)} kind="mcp_server" name={p.name} meta={mcpMeta(p.content.config)}>
                    <Code>{JSON.stringify(p.content.config, null, 2)}</Code>
                  </Expand>
                ))}
              {k === "hook" &&
                byKind("hook").map((p, i) => (
                  <Expand key={keyOf(p, i)} kind="hook" name={p.name} meta={`${p.content.event}${p.content.matcher ? ` · ${p.content.matcher}` : ""}`}>
                    <Code>{p.content.hooks.map((x) => x.command).join("\n")}</Code>
                    {(p.content.files ?? []).map((f) => (
                      <div key={f.path}>
                        <p className="ds-label mb-2 !normal-case !tracking-normal">.claude/hooks/{f.path}</p>
                        <Code>{f.content}</Code>
                      </div>
                    ))}
                  </Expand>
                ))}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

function Row({ kind, name, children }: { kind: PartKind; name: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-4 px-5 py-4 sm:px-6">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-ds-md border border-hairline bg-sunken text-ink-2">
        <KindIcon kind={kind} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="ds-label !normal-case !tracking-normal">{name}</p>
        <div className="mt-1">{children}</div>
      </div>
    </div>
  );
}

function Expand({ kind, name, meta, children }: { kind: PartKind; name: string; meta: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 transition-colors hover:bg-sunken/60 sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-ds-md border border-hairline bg-sunken text-ink-2 transition-colors group-open:text-accent">
          <KindIcon kind={kind} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{name}</span>
          <span className="ds-mono block truncate !text-[12px] text-ink-3">{meta}</span>
        </span>
        <ChevronIcon className="shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none" />
      </summary>
      <div className="flex flex-col gap-4 px-5 pb-5 sm:px-6">{children}</div>
    </details>
  );
}

function Code({ children }: { children: string }) {
  return <pre className="ds-code max-h-96 overflow-auto ![word-break:normal] [overflow-wrap:anywhere]">{children}</pre>;
}

function mcpMeta(config: Record<string, unknown>): string {
  if (typeof config.url === "string") return `${typeof config.type === "string" ? config.type : "http"} · ${config.url}`;
  if (typeof config.command === "string") return `stdio · ${[config.command, ...(Array.isArray(config.args) ? config.args : [])].join(" ")}`;
  return "MCP server";
}
