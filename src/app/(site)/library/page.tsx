import Link from "next/link";
import type { ReactNode } from "react";
import { userDb } from "@/lib/server/user-db";
import { listHarnesses, type HarnessSummary } from "@/lib/server/store";
import { harnessNotices } from "@/lib/server/installs";
import type { HarnessNotice } from "@/lib/notices";
import { CardNotices } from "./notices";
import { getSetupState } from "@/lib/server/setup";
import type { SetupStep } from "@/lib/setup";
import { partsSummary } from "@/lib/labels";
import { INSTALL_PROMPT, SAVE_PROMPT, installCommand } from "@/lib/install-command";
import { CopyButton } from "@/components/copy-button";
import { ArrowIcon, DownloadIcon, KindIcon, Kicker, LayersIcon, RocketIcon, UploadIcon, formatDate } from "./ui";

import { starterCards } from "@/lib/starters/cards";
import { ensureSeeded } from "@/lib/server/seed";
import { StarterPicker } from "@/components/starters/starter-picker";
import { SparkIcon } from "@/components/marketplace/glyphs";

export const metadata = { title: "My harnesses · Hangar" };

const linkCls = "font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** One quiet link in the "More you can do" line under the list (the top bar has most of the same pages; on phones
 * this is also where Starter packs lives, so the header button doesn't push the list down). */
const MORE: { href: string; label: string; icon: ReactNode }[] = [
  { href: "/make", label: "Combine harnesses", icon: <LayersIcon /> },
  { href: "/skills/new", label: "Write a skill", icon: <KindIcon kind="skill" /> },
  { href: "/marketplace", label: "Browse the Marketplace", icon: <SparkIcon size={16} /> },
  { href: "/library/starters", label: "Starter packs", icon: <RocketIcon /> },
];

export default async function LibraryPage() {
  const { db, userId } = await userDb();
  await ensureSeeded(userId);
  const [harnesses, step, notices] = await Promise.all([
    listHarnesses(userId, db),
    // If setup can't be read, show the "Get set up" step rather than claim a connection.
    getSetupState(userId, db).then(
      (s): SetupStep => s.step,
      (): SetupStep => 1,
    ),
    harnessNotices(userId, db),
  ]);

  return (
    <main className="mx-auto max-w-[1240px] px-5 pb-24 pt-32 sm:px-8 sm:pb-28 sm:pt-32">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Kicker n="01">Your Claude Code setups</Kicker>
          <h1 className="ds-h1 mt-5">My harnesses</h1>
          <p className="ds-lead mt-4 max-w-[56ch] !text-[clamp(17px,1.8vw,21px)]">
            Each harness is a saved Claude Code setup (rules, skills, tools and safety settings) you can install into any new folder.
          </p>
        </div>
        <div className="hidden shrink-0 flex-wrap gap-3 self-start sm:flex sm:self-auto">
          <Link href="/library/starters" className="ds-btn ds-btn-glass ds-btn-lg">
            Starter packs
          </Link>
        </div>
      </header>

      {harnesses.length === 0 ? (
        <>
          <EmptyState />
          <section className="mt-16" aria-labelledby="starters-title">
            <div className="flex items-center gap-3">
              <span className="ds-label !text-accent">Or</span>
              <span className="h-px w-8 bg-hairline-2" aria-hidden />
              <span className="ds-label">Starter packs</span>
            </div>
            <h2 id="starters-title" className="ds-h2 mt-4">
              Start with ready-made harnesses
            </h2>
            <p className="ds-small mt-2 max-w-[60ch]">
              Add three example harnesses for the kind of work you do. Open them to see what&apos;s inside, combine them, or install one into a new folder.
            </p>
            <div className="mt-8">
              <StarterPicker packs={starterCards()} />
            </div>
          </section>
        </>
      ) : (
        <>
          <NextAction step={step} />

          <section aria-labelledby="list-title" className="mt-10 sm:mt-12">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="list-title" className="ds-h3">
                Your harnesses
              </h2>
              <p className="ds-small !text-[13.5px]">Open one to see everything inside, or copy its install command.</p>
            </div>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {harnesses.map((h) => (
                <li key={h.id} className="flex min-w-0">
                  <HarnessCard h={h} notice={notices.get(h.id)} />
                </li>
              ))}
            </ul>
          </section>

          <MoreYouCanDo />
        </>
      )}
    </main>
  );
}

/**
 * The one next step, in a single compact row above the list. Until Claude Code is connected it is "Get set up";
 * after that it is the install command, with a quiet "Connected · Manage" link to /connect.
 */
function NextAction({ step }: { step: SetupStep }) {
  const connected = step === 3 || step === "done";
  return (
    <section aria-labelledby="next-title" className="ds-card mt-8 flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:gap-6">
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-ds-md ds-mark" aria-hidden>
          {connected ? <DownloadIcon /> : <RocketIcon />}
        </span>
        <div className="min-w-0">
          <h2 id="next-title" className="font-semibold text-ink">
            {connected ? "Install one into a new folder" : step === 2 ? "Finish connecting Claude Code" : "Connect Claude Code to use these"}
          </h2>
          <p className="ds-small mt-0.5 !text-[14px]">
            {connected
              ? "Open Claude Code in a new, empty folder and run this. Claude asks which harness you want."
              : step === 2
                ? "One step left before you can install a harness into a folder."
                : "One command adds Hangar to Claude Code. It takes about two minutes, then you can install any harness below."}
          </p>
        </div>
      </div>
      {connected ? (
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center lg:shrink-0">
          <div className="flex min-w-0 items-center gap-2">
            <code className="ds-code min-w-0 flex-1 !px-3 !py-2 !text-[12.5px] ![word-break:normal] [overflow-wrap:anywhere]">{INSTALL_PROMPT}</code>
            <CopyButton text={INSTALL_PROMPT} />
          </div>
          <Link
            href="/connect"
            className="ds-chip ds-chip-ok self-start no-underline hover:!border-[var(--ok)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:self-auto"
          >
            <span className="ds-dot" /> Connected<span aria-hidden> · </span>
            <span className="underline underline-offset-2">Manage</span>
          </Link>
        </div>
      ) : (
        <Link href="/welcome" className="ds-btn ds-btn-brand self-start lg:self-auto lg:shrink-0">
          {step === 2 ? "Continue setup (step 2 of 3)" : "Get set up"} <ArrowIcon />
        </Link>
      )}
    </section>
  );
}

/** Everything else this page used to show as cards, as one quiet line under the list. */
function MoreYouCanDo() {
  return (
    <section aria-labelledby="more-title" className="mt-12 border-t border-hairline pt-6">
      <h2 id="more-title" className="ds-label">
        More you can do
      </h2>
      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <p className="ds-small shrink-0 !text-[14px]">
            <span className="inline-flex align-[-3px] text-accent" aria-hidden>
              <UploadIcon />
            </span>{" "}
            Save another project&apos;s setup: run this there
          </p>
          <div className="flex min-w-0 items-center gap-2">
            <code className="ds-code min-w-0 !px-3 !py-1.5 !text-[12.5px] ![word-break:normal] [overflow-wrap:anywhere]">{SAVE_PROMPT}</code>
            <CopyButton text={SAVE_PROMPT} />
          </div>
        </div>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {MORE.map((m) => (
            <li key={m.href}>
              <Link href={m.href} className={`${linkCls} inline-flex items-center gap-1.5 text-[14px]`}>
                <span aria-hidden className="inline-flex">
                  {m.icon}
                </span>
                {m.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function HarnessCard({ h, notice }: { h: HarnessSummary; notice?: HarnessNotice }) {
  const isComposed = h.source === "compose";
  const titleId = `harness-${h.id}`;
  return (
    <article className="ds-glow ds-lift group relative flex w-full flex-col gap-3 p-6 text-ink has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-accent">
      {/* The whole card opens the harness; the copy button sits above this link. */}
      <Link href={`/library/${h.id}`} aria-labelledby={titleId} className="absolute inset-0 z-[1] rounded-[inherit] outline-none">
        <span className="sr-only">{h.name}</span>
      </Link>
      <div className="relative flex items-start justify-between gap-3">
        <span
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-ds-md ${isComposed ? "ds-mark" : "border border-hairline bg-sunken text-ink-2"}`}
          aria-hidden
        >
          <RocketIcon />
        </span>
        <span className={`ds-chip ${isComposed ? "ds-chip-brand" : ""}`}>{isComposed ? "Combined" : "Saved"}</span>
      </div>
      <h3 id={titleId} className="ds-h3 relative mt-2 [overflow-wrap:anywhere]">
        {h.name}
      </h3>
      {h.description ? (
        <p className="ds-small relative line-clamp-3 [overflow-wrap:anywhere]">{h.description}</p>
      ) : (
        <p className="ds-small relative !text-ink-3">No description.</p>
      )}
      <div className="relative mt-auto pt-2">
        <p className="text-[14px] font-medium leading-snug text-ink">
          <span className="sr-only">Inside: </span>
          {partsSummary(h.counts)}
        </p>
        <p className="ds-label mt-2">Updated {formatDate(h.updated_at)}</p>
      </div>
      <CardNotices id={h.id} notice={notice} />
      <div className="relative mt-1 flex items-center justify-between gap-3 border-t border-hairline pt-4">
        <div className="relative z-[2]" role="group" aria-label={`Install ${h.name}`}>
          <CopyButton text={installCommand(h.name)} label="Copy install command" />
        </div>
        <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink-2 group-hover:text-accent" aria-hidden>
          Open
          <ArrowIcon className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
        </span>
      </div>
    </article>
  );
}

function EmptyState() {
  const steps = [
    {
      t: "Connect Claude Code",
      d: (
        <>
          One command adds Hangar to Claude Code for every folder.{" "}
          <Link href="/welcome" className={linkCls}>
            Get set up
          </Link>
          .
        </>
      ),
    },
    {
      t: "Save your setup",
      d: (
        <>
          Open Claude Code in a project you like and run:
          <span className="mt-3 flex flex-col items-start gap-2 sm:flex-row">
            <code className="ds-code w-full min-w-0 flex-1 !break-normal">{SAVE_PROMPT}</code>
            <CopyButton text={SAVE_PROMPT} />
          </span>
        </>
      ),
    },
    { t: "Find it here", d: "It shows up on this page as soon as Claude saves it. Refresh to see it." },
  ];
  return (
    <section className="ds-glow ds-noise relative mt-10 overflow-hidden !rounded-ds-xl px-6 py-12 sm:px-12 sm:py-16" aria-labelledby="empty-title">
      <div className="pointer-events-none absolute -right-32 -top-40 h-96 w-96 rounded-full opacity-35 blur-[90px]" style={{ background: "var(--brand)" }} aria-hidden />
      <div className="relative grid gap-12 lg:grid-cols-[1fr_1.15fr] lg:items-center">
        <div>
          <span className="grid h-12 w-12 place-items-center rounded-ds-md ds-mark" aria-hidden>
            <RocketIcon />
          </span>
          <h2 id="empty-title" className="ds-h2 mt-6">
            You have no harnesses yet
          </h2>
          <p className="ds-lead mt-3 max-w-[42ch] !text-[18px]">
            Save the setup you already use in Claude Code (its rules, skills, tools and safety settings) and reuse it in any new folder. It takes about a minute.
          </p>
          <Link href="/welcome" className="ds-btn ds-btn-brand ds-btn-lg mt-8">
            Get set up <ArrowIcon />
          </Link>
        </div>
        <ol className="flex flex-col gap-3">
          {steps.map((s, i) => (
            <li key={s.t} className="flex gap-4 rounded-ds-lg border border-hairline bg-canvas/60 p-5">
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full font-[family-name:var(--font-code)] text-[12px] ds-mark"
                aria-hidden
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{s.t}</p>
                <div className="ds-small mt-1">{s.d}</div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
