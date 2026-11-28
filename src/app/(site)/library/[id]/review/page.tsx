import Link from "next/link";
import { notFound } from "next/navigation";
import { userDb } from "@/lib/server/user-db";
import { getHarness } from "@/lib/server/store";
import { harnessNotices } from "@/lib/server/installs";
import { KIND_LABEL, KIND_ORDER, partsSummary } from "@/lib/labels";
import type { PartKind, StoredPart } from "@/lib/harness";
import { BackIcon, Kicker, plural } from "../../ui";
import { ReviewForm, type ReviewGroup, type ReviewItem } from "./review-form";
import { UnpublishedNotice } from "@/components/unpublished-notice";

export const metadata = { title: "Review what was saved · Hangar" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** /library/<id>/review: the owner checks what Claude saved, unticks parts, fixes rule wording, and saves. */
export default async function ReviewPage({ params, searchParams }: PageProps<"/library/[id]/review">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const { db, userId } = await userDb();
  // Owner only: the query filters by the signed-in user's id (and RLS does too), so anyone else gets a 404.
  const h = await getHarness(userId, { id }, db);
  if (!h) notFound();
  const notice = (await harnessNotices(userId, db, [h.id])).get(h.id);

  const counts = Object.fromEntries(KIND_ORDER.map((k) => [k, h.parts.filter((p) => p.kind === k).length])) as Record<PartKind, number>;
  const groups: ReviewGroup[] = KIND_ORDER.filter((k) => counts[k] > 0).map((k) => ({
    kind: k,
    heading: KIND_LABEL[k].many,
    about: KIND_LABEL[k].about,
    one: KIND_LABEL[k].one,
    few: KIND_LABEL[k].few,
    items: h.parts.filter((p) => p.kind === k).map(toItem),
  }));

  const saved = sp.saved === "1";
  const removed = Number(sp.removed ?? 0) || 0;
  const edited = Number(sp.edited ?? 0) || 0;
  const savedText =
    removed || edited
      ? `Saved. ${[removed ? `Removed ${plural(removed, "part")}` : "", edited ? `updated ${plural(edited, "rule")}` : ""].filter(Boolean).join(" and ")}.`
      : "Marked as reviewed. Nothing needed to change.";

  return (
    <main className="mx-auto max-w-[960px] px-5 pb-24 pt-32 sm:px-8 sm:pb-28 sm:pt-32">
      <Link href={`/library/${h.id}`} className="ds-label inline-flex items-center gap-2 no-underline transition-colors hover:!text-ink">
        <BackIcon /> {h.name}
      </Link>

      <header className="mt-8">
        <Kicker>Review what was saved</Kicker>
        <h1 className="ds-h1 mt-5 [overflow-wrap:anywhere]">Review &ldquo;{h.name}&rdquo;</h1>
        <p className="ds-lead mt-4 max-w-[60ch] !text-[clamp(17px,1.8vw,20px)]">
          {notice?.needsReview ? "Claude saved this harness for you. " : ""}
          Look over each part below. Untick anything you don&apos;t want to keep, and fix the wording of any rule. Nothing changes until you press Save.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {notice?.needsReview ? (
            <span className="ds-chip ds-chip-accent">
              <span className="ds-dot" /> New: not reviewed yet
            </span>
          ) : (
            <span className="ds-chip ds-chip-ok">
              <span className="ds-dot" /> Reviewed
            </span>
          )}
          <span className="ds-chip">{partsSummary(counts)}</span>
        </div>
      </header>

      {saved && (
        <div role="status" className="ds-glow mt-8 flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="relative font-semibold">{savedText}</p>
          <Link href={`/library/${h.id}`} className="ds-btn ds-btn-glass ds-btn-sm relative">
            Back to {h.name}
          </Link>
        </div>
      )}
      {saved && sp.unpublished === "1" && <UnpublishedNotice harnessId={h.id} className="mt-4" />}

      {h.has_outside_parts && (
        <div
          role="note"
          className="mt-8 rounded-ds-md border px-4 py-3 text-[14.5px]"
          style={{ borderColor: "color-mix(in oklab, var(--warn) 45%, transparent)", background: "color-mix(in oklab, var(--warn) 8%, var(--raised))" }}
        >
          <p className="font-semibold text-ink">Someone else wrote parts of this harness.</p>
          <p className="ds-small mt-1.5">
            It is, or was combined from, a copy of a harness another person shared in the Marketplace. Until you save this review, Claude asks you about each
            hook, MCP tool and allow rule on its own when you install it. Check those parts below, untick any you don&apos;t want, then press Save review to
            accept the rest as your own.
          </p>
        </div>
      )}

      <ReviewForm
        // A fresh form after each save (part ids and the version change).
        key={h.updated_at}
        harnessId={h.id}
        version={h.updated_at}
        groups={groups}
      />
    </main>
  );
}

function toItem(p: StoredPart): ReviewItem {
  const key = `${p.kind}:${p.name}`;
  switch (p.kind) {
    case "rule":
      return { key, name: p.name, text: p.content.text, detail: p.content.section?.trim() || "Rules" };
    case "skill":
      return { key, name: p.name, detail: p.content.files.map((f) => f.path).join(", ") };
    case "agent":
      return { key, name: p.name, detail: firstLine(p.content.content.replace(/^---[\s\S]*?---\s*/, "")) };
    case "mcp_server":
      return { key, name: p.name, detail: mcpMeta(p.content.config), warn: "Connects Claude to an outside service." };
    case "permission":
      return {
        key,
        name: p.name,
        detail: `${p.content.effect} ${p.content.rule}`,
        warn: p.content.effect === "allow" ? "Lets Claude run this without asking you." : undefined,
      };
    case "hook":
      return {
        key,
        name: p.name,
        detail: `${p.content.event}${p.content.matcher ? ` · ${p.content.matcher}` : ""}: ${p.content.hooks.map((x) => x.command).join("; ")}`,
        warn: "Runs a command on your computer automatically.",
      };
  }
}

const firstLine = (s: string) => (s.split("\n").find((l) => l.trim()) ?? "").slice(0, 160);

function mcpMeta(config: Record<string, unknown>): string {
  if (typeof config.url === "string") return config.url;
  if (typeof config.command === "string") return [config.command, ...(Array.isArray(config.args) ? config.args : [])].join(" ");
  return "MCP server";
}
