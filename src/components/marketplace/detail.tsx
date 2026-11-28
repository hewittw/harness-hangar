"use client";

import Link from "next/link";
import type { MarketplaceItem } from "@/lib/marketplace/item";
import { kindLabel, marketplaceHref } from "@/lib/marketplace/kinds";
import { whatItAdds } from "@/lib/marketplace/explain";
import { CopyButton } from "@/components/copy-button";
import { AddToHarness } from "./add-to-harness";
import { Avatar } from "./avatar";
import { HeartButton } from "./card";
import { Cover } from "./cover";
import { CheckBadgeIcon, ExternalIcon } from "./glyphs";

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { dateStyle: "medium" });
const linkCls = "font-semibold text-accent underline-offset-4 hover:underline";

/** Everything about one item. Used in the modal and on its own page (/marketplace/[slug]). */
export function ItemDetail({ item, variant, titleId }: { item: MarketplaceItem; variant: "modal" | "page"; titleId: string }) {
  const Title = variant === "page" ? "h1" : "h2";
  const Sub = variant === "page" ? "h2" : "h3";
  const cmds = item.install.commands ?? [];
  const config = item.install.config ? JSON.stringify(item.install.config, null, 2) : null;
  const configWhere =
    item.kind === "mcp_server" ? "Or add this inside \"mcpServers\" in .mcp.json:" : item.kind === "hook" ? "The settings to add:" : "The settings:";

  return (
    <div>
      <Cover
        slug={item.slug}
        name={item.name}
        kind={item.kind}
        size="hero"
        className={variant === "page" ? "aspect-[16/7] rounded-ds-xl" : "aspect-[16/6]"}
      />
      <div className={variant === "page" ? "mt-8" : "p-5 sm:p-8"}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="ds-chip">{kindLabel(item.kind)}</span>
          {item.official && (
            <span className="ds-chip ds-chip-accent mk-chip-official">
              <CheckBadgeIcon size={13} /> Official
            </span>
          )}
          {item.tags.map((t) => (
            <Link key={t} href={marketplaceHref({ q: t.replace(/-/g, " ") })} className="ds-chip no-underline hover:!text-ink">
              #{t}
            </Link>
          ))}
        </div>
        <Title id={titleId} className={`${variant === "page" ? "ds-h1" : "ds-h2"} mt-4 break-words`}>
          {item.name}
        </Title>
        <p className="ds-lead mt-2 !text-[18px] sm:!text-[20px]">{item.tagline}</p>
        <div className="mt-4 flex items-center gap-2.5">
          <Avatar author={item.author} handle={item.authorHandle} size={28} />
          <p className="text-[14.5px] text-ink-2">
            by <span className="font-semibold text-ink">{item.author}</span>
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <AddToHarness item={item} />
          <HeartButton item={item} withLabel />
          <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="ds-btn ds-btn-ghost ds-btn-sm">
            Source <ExternalIcon />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>

        <p className="mt-7 max-w-[68ch] text-[16px] leading-relaxed">{item.description}</p>

        <section className="mt-8" aria-labelledby={`${titleId}-adds`}>
          <Sub id={`${titleId}-adds`} className="ds-h3">
            What this adds to your setup
          </Sub>
          <ul className="mt-3 flex flex-col gap-2">
            {whatItAdds(item).map((line) => (
              <li key={line} className="ds-small flex gap-2.5 !text-[15px]">
                <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: "var(--brand)" }} aria-hidden />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-8" aria-labelledby={`${titleId}-install`}>
          <Sub id={`${titleId}-install`} className="ds-h3">
            Install it yourself
          </Sub>
          {cmds.length > 0 ? (
            <>
              <p className="ds-small mt-2">
                {cmds.every((c) => c.startsWith("/"))
                  ? "Type these in Claude Code, in order."
                  : cmds.some((c) => c.startsWith("/"))
                    ? "Run these in order. Lines that start with / go in Claude Code; the others go in a terminal."
                    : "Run these in a terminal, in order."}
              </p>
              <ol className="mt-3 flex flex-col gap-2">
                {cmds.map((c, i) => (
                  <li key={c} className="flex items-center gap-2">
                    <span className="ds-label w-5 shrink-0 text-right">{i + 1}</span>
                    <code className="ds-code min-w-0 flex-1 !px-3 !py-2 !text-[12.5px] ![word-break:normal] [overflow-wrap:anywhere]">{c}</code>
                    <CopyButton text={c} label="Copy" />
                  </li>
                ))}
              </ol>
            </>
          ) : !config ? (
            <p className="ds-small mt-2">
              Follow the steps at the{" "}
              <a href={item.sourceUrl} target="_blank" rel="noreferrer" className={linkCls}>
                source<span className="sr-only"> (opens in a new tab)</span>
              </a>
              .
            </p>
          ) : null}
          {config && (
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <p className="ds-small">{configWhere}</p>
                <CopyButton text={config} label="Copy settings" />
              </div>
              <pre className="ds-code mt-2 max-h-72 overflow-auto !text-[12.5px] ![white-space:pre] ![word-break:normal]">{config}</pre>
            </div>
          )}
          {item.install.notes && <p className="ds-small mt-3 max-w-[68ch] !text-[14px]">{item.install.notes}</p>}
        </section>

        <dl className="mt-8 grid gap-x-6 gap-y-3 border-t border-hairline pt-5 text-[14px] sm:grid-cols-2">
          <Meta label="Author">{item.author}</Meta>
          <Meta label="License">{item.license ?? "Not listed at the source"}</Meta>
          <Meta label="Source">
            <a href={item.sourceUrl} target="_blank" rel="noreferrer" className={`${linkCls} [overflow-wrap:anywhere]`}>
              {item.sourceUrl.replace(/^https:\/\//, "")}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </Meta>
          {item.homepage && (
            <Meta label="Homepage">
              <a href={item.homepage} target="_blank" rel="noreferrer" className={`${linkCls} [overflow-wrap:anywhere]`}>
                {item.homepage.replace(/^https:\/\//, "")}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </Meta>
          )}
          {item.verifiedAt && <Meta label="Checked">{fmtDate(item.verifiedAt)}</Meta>}
        </dl>

        {variant === "modal" && (
          <p className="mt-6">
            <Link href={`/marketplace/${item.slug}`} className={`${linkCls} text-[14px]`}>
              Open as a page (to share a link)
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="ds-label">{label}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}
