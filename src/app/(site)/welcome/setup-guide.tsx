"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { TokenMaker } from "../connect/token-maker";
import { ConnectCommand, SignInSteps, TokenDisclosure } from "../connect/connect-command";
import { CopyButton } from "@/components/copy-button";
import { SAVE_PROMPT } from "@/lib/install-command";
import { POLL_EVERY_MS, POLL_FOR_MS, SETUP_STEP_COUNT, stepStatus, type SetupState, type SetupStep } from "@/lib/setup";

const DEMO_DIR_CMD = "mkdir ~/hangar-demo && cd ~/hangar-demo && claude";

type StepNo = 1 | 2 | 3;
const STEPS: { n: StepNo; title: string; short: string; doneText: string }[] = [
  { n: 1, title: "Connect Claude Code", short: "Connect", doneText: "Hangar added to Claude Code." },
  { n: 2, title: "Sign in from Claude Code", short: "Sign in", doneText: "Claude Code reached Hangar." },
  { n: 3, title: "Install your first harness", short: "Install", doneText: "First harness installed." },
];

/**
 * The three setup steps. The server decides the step from real data (see src/lib/setup.ts);
 * steps 2 and 3 refresh it every few seconds, so they turn green on their own when Claude Code calls Hangar.
 */
export function SetupGuide({ state, mcpUrl, tryName, tryCmd }: { state: SetupState; mcpUrl: string; tryName: string | null; tryCmd: string }) {
  // With OAuth there is nothing for the server to see until Claude Code signs in, so step 1 moves on to step 2
  // when the user says they ran the command. "Back" (from step 2) shows step 1 again.
  const [added, setAdded] = useState(false);
  const [back, setBack] = useState(false);
  // A token is shown only once, so step 1 stays open until the user says they've copied its command,
  // even though the server already counts the token (and would move on to step 2).
  const [makerOpen, setMakerOpen] = useState(false);
  let current: SetupStep = state.step === 1 && added ? 2 : state.step;
  if (makerOpen || (back && (state.step === 1 || state.step === 2))) current = 1;
  const done = current === "done";
  const next = () => {
    setAdded(true);
    setBack(false);
  };

  return (
    <>
      {done ? (
        <>
          <h1 className="ds-display mt-6 !text-[clamp(36px,5.4vw,68px)]">
            You&apos;re <span className="ds-brand-text">set up.</span>
          </h1>
          <p className="ds-lead mt-5 max-w-[58ch] !text-[clamp(17px,1.8vw,20px)]">
            Claude Code is connected and your first harness is installed. Here is what you can do next.
          </p>
        </>
      ) : (
        <>
          <h1 className="ds-display mt-6 !text-[clamp(36px,5.4vw,68px)]">
            Get set up in <span className="ds-brand-text">three steps.</span>
          </h1>
          <p className="ds-lead mt-5 max-w-[60ch] !text-[clamp(17px,1.8vw,20px)]">
            Hangar saves your harnesses and puts them into any new folder. A harness is your whole Claude Code setup: the
            rules, skills, tools and safety settings that make Claude work your way. This takes about two minutes.
          </p>
        </>
      )}

      <Progress current={current} />

      {done ? (
        <NextSteps />
      ) : (
        <ol className="mt-10" aria-label="Setup steps">
          {STEPS.map((s, i) => (
            <Step key={s.n} step={s} status={stepStatus(s.n, current)} last={i === STEPS.length - 1}>
              {s.n === 1 && (
                <>
                  <p className="ds-small max-w-[62ch]">
                    Copy this command into your terminal. It has nothing secret in it: Claude Code signs in through your browser in
                    the next step.
                  </p>
                  <div className="mt-5">
                    <ConnectCommand mcpUrl={mcpUrl}>
                      <button type="button" className="ds-btn ds-btn-solid mt-6" onClick={next}>
                        I&apos;ve run it: next step
                      </button>
                    </ConnectCommand>
                    <TokenDisclosure activeTokens={state.hasToken ? 1 : 0}>
                      <TokenMaker
                        mcpUrl={mcpUrl}
                        tryCmd={tryCmd}
                        connected={null}
                        embedded={{
                          onToken: () => setMakerOpen(true),
                          onDone: () => {
                            setMakerOpen(false);
                            next();
                          },
                        }}
                      />
                    </TokenDisclosure>
                  </div>
                </>
              )}
              {s.n === 2 && (
                <RunCommand
                  onBack={() => {
                    setBack(true);
                    setAdded(false);
                  }}
                />
              )}
              {s.n === 3 && <InstallFirst tryName={tryName} tryCmd={tryCmd} />}
            </Step>
          ))}
        </ol>
      )}

      <p className="ds-small mt-10 border-t border-hairline pt-6">
        Every account starts with four basic harnesses in My harnesses, so you can try an install right away. Want more?{" "}
        <Link href="/library/starters" className="font-medium text-accent">
          Add a starter pack
        </Link>
        .
      </p>
    </>
  );
}

/* ---------------- progress ---------------- */

function Progress({ current }: { current: SetupStep }) {
  const doneCount = current === "done" ? SETUP_STEP_COUNT : current - 1;
  return (
    <div className="mt-10">
      <p className="ds-label" aria-live="polite">
        {current === "done" ? "All 3 steps done" : `Step ${current} of ${SETUP_STEP_COUNT}`}
      </p>
      <ol className="mt-3 grid grid-cols-3 gap-2" aria-label={`Setup progress: ${doneCount} of ${SETUP_STEP_COUNT} steps done`}>
        {STEPS.map((s) => {
          const status = stepStatus(s.n, current);
          return (
            <li key={s.n} aria-current={status === "current" ? "step" : undefined}>
              <span
                className={`block h-1.5 rounded-full ${status === "upcoming" ? "bg-hairline-2" : ""}`}
                style={status === "done" ? { background: "var(--ok)" } : status === "current" ? { background: "var(--brand)" } : undefined}
              />
              <span className={`mt-2 flex items-center gap-1.5 text-[13px] ${status === "upcoming" ? "text-ink-3" : "text-ink-2"}`}>
                {status === "done" && <Check size={13} className="text-ok" />}
                <span className="sm:hidden">{s.short}</span>
                <span className="hidden sm:inline">{s.title}</span>
                <span className="sr-only">{status === "done" ? " (done)" : status === "current" ? " (current step)" : ""}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ---------------- one step ---------------- */

function Step({
  step,
  status,
  last,
  children,
}: {
  step: (typeof STEPS)[number];
  status: "done" | "current" | "upcoming";
  last: boolean;
  children: ReactNode;
}) {
  const id = `setup-step-${step.n}`;
  return (
    <li className="relative flex gap-4 sm:gap-5" aria-current={status === "current" ? "step" : undefined} aria-labelledby={id}>
      {/* the rail: marker plus a line down to the next step */}
      <div className="flex flex-col items-center">
        {status === "done" ? (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border text-ok" style={{ borderColor: "color-mix(in oklab, var(--ok) 45%, transparent)", background: "color-mix(in oklab, var(--ok) 12%, transparent)" }}>
            <Check size={17} />
          </span>
        ) : status === "current" ? (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full font-[family-name:var(--font-code)] text-[13px] font-semibold ds-mark">
            {step.n}
          </span>
        ) : (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-hairline-2 font-[family-name:var(--font-code)] text-[13px] text-ink-3">
            {step.n}
          </span>
        )}
        {!last && <span className="my-2 w-px flex-1 bg-hairline-2" aria-hidden />}
      </div>

      <div className={`min-w-0 flex-1 ${last ? "" : "pb-8"}`}>
        <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id={id} className={`ds-h3 ${status === "upcoming" ? "!text-ink-3" : ""}`}>
            <span className="sr-only">Step {step.n}: </span>
            {step.title}
          </h2>
          {status === "done" && (
            <span className="ds-chip ds-chip-ok">
              <span className="ds-dot" /> Done
            </span>
          )}
        </div>
        {status === "done" && <p className="ds-small mt-1">{step.doneText}</p>}
        {status === "current" && <div className="mt-3">{children}</div>}
      </div>
    </li>
  );
}

/* ---------------- step 2 and 3 bodies ---------------- */

function RunCommand({ onBack }: { onBack: () => void }) {
  return (
    <div className="ds-glow p-5 sm:p-7">
      <div className="relative">
        <SignInSteps />
        <p className="ds-small mt-4">Used a token instead? Skip the sign-in: just start Claude Code and it connects on its own.</p>
        <Waiting what="Waiting for Claude Code…" />
        <p className="ds-small mt-5 border-t border-hairline pt-4">
          Claude Code was already open? Type <kbd className="ds-kbd">/exit</kbd>, then <kbd className="ds-kbd">claude</kbd> again so
          it loads Hangar. Need the command again?{" "}
          <button type="button" className="font-medium text-accent underline-offset-2 hover:underline" onClick={onBack}>
            Go back to step 1
          </button>
          .
        </p>
      </div>
    </div>
  );
}

function InstallFirst({ tryName, tryCmd }: { tryName: string | null; tryCmd: string }) {
  return (
    <div className="ds-glow p-5 sm:p-7">
      <div className="relative">
        <p className="ds-small max-w-[62ch]">
          {tryName ? (
            <>
              Try <span className="font-semibold text-ink">{tryName}</span>, the simplest harness you have. Claude Code makes a new
              folder and writes the harness into it.
            </>
          ) : (
            <>Claude Code makes a new folder, shows your harnesses and installs the one you pick.</>
          )}
        </p>
        <div className="mt-5 divide-y divide-hairline rounded-ds-md border border-hairline bg-sunken/60">
          <CommandRow label="1 · In your terminal" cmd={DEMO_DIR_CMD} />
          <CommandRow label="2 · Then in Claude Code" cmd={tryCmd} />
        </div>
        <div className="mt-4 flex items-start gap-2.5 rounded-ds-md border border-hairline px-4 py-3">
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="mt-[3px] shrink-0 text-accent" aria-hidden>
            <path d="M12 9v4M12 17h.01" />
            <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
          </svg>
          <p className="ds-small">
            <span className="font-semibold text-ink">Use a new, empty folder outside iCloud.</span> If iCloud syncs your Documents
            or Desktop, don&apos;t put it there: iCloud can move files away while Claude Code works. The command above makes one in
            your home folder.
          </p>
        </div>
        <Waiting what="Waiting for the install…" />
      </div>
    </div>
  );
}

function CommandRow({ label, cmd }: { label: string; cmd: string }) {
  return (
    <div className="p-4">
      <p className="ds-label">{label}</p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-start">
        <pre className="ds-code min-w-0 flex-1 [overflow-wrap:anywhere] [word-break:normal]">{cmd}</pre>
        <CopyButton text={cmd} />
      </div>
    </div>
  );
}

/**
 * Re-asks the server every few seconds (router.refresh re-renders this page's server data, keeping client state),
 * so the step turns green on its own. Stops after a few minutes and offers "Check again".
 */
function Waiting({ what }: { what: string }) {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const started = Date.now();
    const tick = setInterval(() => {
      if (Date.now() - started >= POLL_FOR_MS) {
        clearInterval(tick);
        setTimedOut(true);
        return;
      }
      if (document.visibilityState === "visible") router.refresh();
    }, POLL_EVERY_MS);
    return () => clearInterval(tick);
  }, [router, round]);

  return (
    <div className="mt-6 flex flex-col gap-3 rounded-ds-md border border-hairline bg-sunken/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between" role="status">
      {timedOut ? (
        <>
          <p className="ds-small">
            <span className="font-semibold text-ink">Still waiting.</span> Did you run the commands above? Check again when you have.
          </p>
          <button
            type="button"
            className="ds-btn ds-btn-brand ds-btn-sm self-start sm:self-center"
            onClick={() => {
              setTimedOut(false);
              setRound((r) => r + 1);
              router.refresh();
            }}
          >
            Check again
          </button>
        </>
      ) : (
        <p className="flex items-center gap-3 text-[14.5px] text-ink-2">
          <span className="ds-pulse ml-1 shrink-0" aria-hidden />
          <span>
            {what} <span className="text-ink-3">This turns green on its own.</span>
          </span>
        </p>
      )}
    </div>
  );
}

/* ---------------- done ---------------- */

function NextSteps() {
  return (
    <>
      <ul className="mt-10 grid gap-4 md:grid-cols-3">
        <li className="ds-glow flex flex-col p-6">
          <div className="relative flex flex-1 flex-col">
            <span className="ds-label">Next</span>
            <h2 className="ds-h3 mt-3">Save your own setup</h2>
            <p className="ds-small mt-2">
              Open a terminal in a project whose Claude setup you like, start <code className="ds-mono text-ink">claude</code>, then
              run this. Claude shows what it will upload before it saves.
            </p>
            <div className="mt-auto flex flex-col gap-2 pt-5">
              <pre className="ds-code [overflow-wrap:anywhere] [word-break:normal]">{SAVE_PROMPT}</pre>
              <CopyButton text={SAVE_PROMPT} />
            </div>
          </div>
        </li>
        <li className="ds-glow flex flex-col p-6">
          <div className="relative flex flex-1 flex-col">
            <span className="ds-label">Next</span>
            <h2 className="ds-h3 mt-3">Combine harnesses</h2>
            <p className="ds-small mt-2">Take the parts you like from two or more harnesses and make a new one.</p>
            <div className="mt-auto pt-5">
              <Link href="/make" className="ds-btn ds-btn-glass">
                Combine harnesses →
              </Link>
            </div>
          </div>
        </li>
        <li className="ds-glow flex flex-col p-6">
          <div className="relative flex flex-1 flex-col">
            <span className="ds-label">Next</span>
            <h2 className="ds-h3 mt-3">Open My harnesses</h2>
            <p className="ds-small mt-2">See every harness you have, what is inside each one, and rename or delete them.</p>
            <div className="mt-auto pt-5">
              <Link href="/library" className="ds-btn ds-btn-brand">
                Open My harnesses →
              </Link>
            </div>
          </div>
        </li>
      </ul>
      <p className="ds-small mt-6">
        Adding Hangar on another computer, or need to revoke a token? Open the{" "}
        <Link href="/connect" className="font-semibold text-accent underline underline-offset-4 hover:no-underline">
          Connect page
        </Link>
        . You can always reach it from your account menu, top right.
      </p>
    </>
  );
}

/* ---------------- bits ---------------- */

function Check({ size, className }: { size: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="m5 12 5 5 9-10" />
    </svg>
  );
}
