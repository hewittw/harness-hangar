"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { installCommand } from "@/lib/install-command";
import "./demo-animation.css";

/**
 * The top of /demo until a real video is set in src/lib/demo-video.ts: a ~11-second looping walkthrough
 * drawn in the design system. Pick a harness on the site, paste one line into Claude Code, and the
 * project gets its rules, skills and tools.
 *
 * Accessibility: the moving picture is decorative (aria-hidden); the three steps are real text in an
 * ordered list, and the step buttons and Pause control are keyboard-reachable. With
 * prefers-reduced-motion the player is hidden by CSS and three still frames show instead.
 */

const HARNESS = "Product engineer";
const COMMAND = installCommand(HARNESS);

const STEPS = [
  { short: "Pick", title: "Pick a harness on Hangar", text: "Your saved setups are under My harnesses. Copy the install line.", ms: 3600 },
  { short: "Paste", title: "Paste one line into Claude Code", text: "Open Claude Code in a new, empty folder and paste it.", ms: 3200 },
  { short: "Done", title: "The project gets your rules, skills and tools", text: "Plus your safety settings. Nothing to set up by hand.", ms: 4400 },
] as const;

const FILES = [
  ["AGENTS.md", "32 rules"],
  [".claude/skills/", "3 skills"],
  [".mcp.json", "2 tools"],
  [".claude/settings.json", "6 safety rules"],
] as const;

export function DemoAnimation() {
  const ids = useId();
  return (
    <section aria-labelledby={`${ids}-title`} className="ds-glow relative overflow-hidden !rounded-ds-xl p-2 sm:p-3">
      <h2 id={`${ids}-title`} className="sr-only">
        How Hangar works, in three steps
      </h2>
      {/* Full story for screen readers, whatever frame is on screen. */}
      <ol className="sr-only">
        {STEPS.map((s) => (
          <li key={s.short}>
            {s.title}. {s.text}
          </li>
        ))}
      </ol>
      <div className="motion-reduce:hidden">
        <Player />
      </div>
      <StillFrames />
    </section>
  );
}

function Player() {
  const [step, setStep] = useState(0);
  const [loop, setLoop] = useState(0); // bumps on every step start so scenes remount and replay
  const [paused, setPaused] = useState(false); // the person pressed Pause
  const [inView, setInView] = useState(true); // on screen and the tab is visible
  const [frozen, setFrozen] = useState(false); // a step was picked while paused: show its end frame
  const rootRef = useRef<HTMLDivElement>(null);

  // Timer model: one timeout per step start. `remaining` is reset to the step's full time whenever a new
  // step starts, and only shrinks when playback stops partway (pause, scrolled away, tab hidden).
  const remaining = useRef<number>(STEPS[0].ms);
  const startedAt = useRef(0);
  const runKey = useRef("");

  const running = !paused && inView;

  const go = useCallback(
    (next: number) => {
      setStep(next);
      setLoop((l) => l + 1);
      if (paused) setFrozen(true);
    },
    [paused],
  );

  // Hold still while the player is off screen or the tab is hidden.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let visible = true;
    let shown = !document.hidden;
    const update = () => setInView(visible && shown);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    }, { threshold: 0.2 });
    io.observe(el);
    const onVis = () => {
      shown = !document.hidden;
      update();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    const key = `${step}-${loop}`;
    if (runKey.current !== key) {
      runKey.current = key;
      remaining.current = STEPS[step].ms; // a new step always gets its full time
    }
    if (!running) return;
    // Nothing moves for people who asked for less motion (the player is hidden for them anyway).
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    startedAt.current = performance.now();
    const t = window.setTimeout(() => {
      setStep((s) => (s + 1) % STEPS.length);
      setLoop((l) => l + 1);
    }, remaining.current);
    return () => {
      window.clearTimeout(t);
      // Only matters when playback stopped partway; a new step resets `remaining` above.
      remaining.current = Math.max(0, remaining.current - (performance.now() - startedAt.current));
    };
  }, [step, loop, running]);

  const togglePause = () => {
    if (paused && frozen) {
      // Resuming from a step picked while paused: replay that step from its start.
      setFrozen(false);
      setLoop((l) => l + 1);
    }
    setPaused((p) => !p);
  };

  const current = STEPS[step];

  return (
    <div ref={rootRef} className={running ? undefined : "demo-anim-paused"}>
      <div
        className="relative flex w-full flex-col overflow-hidden rounded-ds-lg bg-[var(--code-bg)] sm:block sm:aspect-[4/3] md:aspect-auto md:h-[clamp(440px,54vh,560px)]"
        aria-hidden
      >
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[80%] w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-35 blur-[80px]" style={{ background: "var(--brand)" }} />
        <div className="ds-stars !opacity-30" />
        <div className="relative grid h-[340px] grid-cols-1 overflow-hidden place-items-center px-3 py-4 sm:absolute sm:inset-0 sm:h-auto sm:px-8 sm:pb-28 sm:pt-6 md:px-10">
          <div key={`${loop}-${step === 0 ? "site" : "term"}-${frozen}`} className={`${frozen ? "" : "demo-anim-scene "}w-full min-w-0 max-w-[760px]`}>
            {step === 0 ? <SiteScene still={frozen} /> : <TerminalScene stage={step} still={frozen} />}
          </div>
        </div>
        {/* Big caption over the bottom of the stage. */}
        <div key={`cap-${loop}-${frozen}`} className={`${frozen ? "" : "demo-anim-in "}relative h-[138px] border-t border-white/10 px-4 pb-4 pt-3 text-center text-white sm:absolute sm:inset-x-0 sm:bottom-0 sm:border-0 sm:bg-gradient-to-t sm:from-black/75 sm:via-black/45 sm:to-transparent sm:h-auto sm:px-8 sm:pb-6 sm:pt-12`}>
          <p className="ds-caps text-[15px] sm:text-[22px]">
            <span className="text-white/60">{step + 1}/3 · </span>
            {current.title}
          </p>
          <p className="mx-auto mt-1 max-w-[52ch] text-[13px] text-white/85 sm:text-[15.5px]">{current.text}</p>
        </div>
      </div>

      {/* Controls: jump to a step, or pause. */}
      <div className="flex flex-wrap items-center gap-2 px-2 pb-2 pt-3 sm:gap-3 sm:px-3 sm:pb-3">
        <div className="flex flex-1 gap-2" role="group" aria-label="Steps">
          {STEPS.map((s, i) => (
            <button
              key={s.short}
              type="button"
              onClick={() => go(i)}
              aria-current={i === step ? "step" : undefined}
              aria-label={`Step ${i + 1}: ${s.title}`}
              className={`ds-btn ds-btn-sm relative flex-1 overflow-hidden ${i === step ? "ds-btn-solid" : "ds-btn-glass"}`}
            >
              <span className="font-[family-name:var(--font-code)] text-[11px] opacity-70">{i + 1}</span> {s.short}
              {i === step && (
                <span
                  key={`p-${loop}`}
                  className="demo-anim-progress absolute inset-x-0 bottom-0 h-[3px]"
                  style={{ background: "var(--brand)", "--dur": `${s.ms}ms` } as CSSProperties}
                  aria-hidden
                />
              )}
            </button>
          ))}
        </div>
        <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm shrink-0" onClick={togglePause}>
          {paused ? <PlayIcon /> : <PauseIcon />}
          <span className="max-sm:sr-only">{paused ? "Play" : "Pause"}</span>
        </button>
      </div>
    </div>
  );
}

/** Three still frames, side by side on wide screens: shown instead of the player with prefers-reduced-motion. */
function StillFrames() {
  return (
    <ol className="hidden gap-3 p-1 motion-reduce:grid md:grid-cols-3" aria-hidden>
      {STEPS.map((s, i) => (
        <li key={s.short} className="flex flex-col overflow-hidden rounded-ds-lg bg-[var(--code-bg)]">
          <div className="relative grid flex-1 grid-cols-1 place-items-center p-3 sm:p-4">
            <div className="w-full min-w-0">{i === 0 ? <SiteScene still /> : <TerminalScene stage={i} still compact />}</div>
          </div>
          <div className="border-t border-white/10 px-4 py-3 text-white">
            <p className="ds-caps text-[14px]">
              <span className="text-white/60">{i + 1}/3 · </span>
              {s.title}
            </p>
            <p className="mt-1 text-[13px] text-white/80">{s.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------------- scenes ---------------- */

/** Delay for a one-shot animation, or nothing in a still frame (which shows the end state). */
const at = (ms: number, still?: boolean) => (still ? undefined : ({ "--d": `${ms}ms` } as CSSProperties));

function SiteScene({ still }: { still?: boolean }) {
  const cards = [
    { name: "Research papers", what: "12 rules · 1 skill" },
    { name: HARNESS, what: "32 rules · 3 skills · 2 tools", pick: true },
    { name: "Landing page studio", what: "18 rules · 2 skills · 1 tool" },
  ];
  return (
    <div className="overflow-hidden rounded-ds-lg border border-hairline bg-canvas text-ink shadow-[var(--shadow-pop)]">
      {/* browser bar */}
      <div className="flex items-center gap-2 border-b border-hairline bg-sunken px-3 py-2 sm:px-4">
        <i className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <i className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <i className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-2 min-w-0 flex-1 truncate rounded-full border border-hairline bg-canvas px-3 py-0.5 text-center font-[family-name:var(--font-code)] text-[11px] text-ink-3">
          hangar · My harnesses
        </span>
      </div>
      <div className="relative p-4 sm:p-6">
        <p className="ds-label">My harnesses</p>
        <ul className="mt-3 flex flex-col gap-2 sm:gap-2.5">
          {cards.map((c) => (
            <li
              key={c.name}
              className={`relative flex items-center gap-3 rounded-ds-md border px-3 py-2.5 sm:px-4 sm:py-3 ${
                c.pick ? (still ? "border-accent shadow-[0_0_0_4px_var(--accent-soft)]" : "demo-anim-pick border-hairline") : "border-hairline"
              }`}
              style={c.pick ? at(500, still) : undefined}
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-ds-sm border border-hairline bg-sunken text-[13px] font-semibold">
                {c.name[0]}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold sm:text-[15px]">{c.name}</span>
                <span className="block truncate text-[12px] text-ink-3 sm:text-[13px]">{c.what}</span>
              </span>
              {c.pick && (
                <span className="relative inline-grid shrink-0 [&>*]:[grid-area:1/1]">
                  {still ? (
                    <span className="ds-btn ds-btn-brand ds-btn-sm pointer-events-none">Copied ✓</span>
                  ) : (
                    <>
                      <span className="ds-btn ds-btn-glass ds-btn-sm demo-anim-swap-out pointer-events-none justify-center" style={at(1600)}>
                        Copy<span className="max-sm:hidden"> install line</span>
                      </span>
                      <span className="ds-btn ds-btn-brand ds-btn-sm demo-anim-swap-in pointer-events-none justify-center" style={at(1600)}>
                        Copied ✓
                      </span>
                    </>
                  )}
                  {!still && (
                    <span className="demo-anim-cursor z-10 text-ink" style={{ "--x": "55%", "--y": "45%" } as CSSProperties}>
                      <CursorIcon />
                    </span>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function TerminalScene({ stage, still, compact }: { stage: number; still?: boolean; compact?: boolean }) {
  // Stage 1: the line is pasted. Stage 2: Claude writes the setup (the pasted line stays on screen).
  const pasteAt = stage === 1 ? 500 : 0;
  const anim = still ? "" : "demo-anim-in";
  return (
    <div className="ds-terminal">
      <div className="ds-terminal-bar">
        <i style={{ background: "#ff5f57" }} />
        <i style={{ background: "#febc2e" }} />
        <i style={{ background: "#28c840" }} />
        <span className="ml-3 min-w-0 flex-1 truncate font-[family-name:var(--font-code)] text-[12px] text-white/55">~/new-project — claude</span>
      </div>
      <pre className={`!whitespace-pre-wrap [overflow-wrap:anywhere] ${compact ? "!px-3.5 !py-3 !text-[11.5px]" : "max-sm:!px-3.5 max-sm:!py-3 max-sm:!text-[11.5px]"}`}>
        <span className="text-white/55">{"> "}</span>
        {stage === 1 && !still ? (
          <span className="demo-anim-paste rounded-sm text-white" style={at(pasteAt)}>
            {COMMAND}
          </span>
        ) : (
          <span className="text-white">{COMMAND}</span>
        )}
        {stage === 1 && !still && <span className="demo-anim-caret" />}
        {"\n"}
        {stage === 1 && (
          <>
            {"\n"}
            <Line className={anim} style={at(1700, still)}>
              <span className="text-white/50">{"⏺ "}</span>Installing <span style={{ color: "var(--g1)" }}>&quot;{HARNESS}&quot;</span> from Hangar…
            </Line>
          </>
        )}
        {stage === 2 && (
          <>
            {"\n"}
            <Line className={anim} style={at(150, still)}>
              <span className="text-white/50">{"⏺ "}</span>Writing your setup…
            </Line>
            {FILES.map(([file, what], i) => (
              <Line key={file} className={anim} style={at(550 + i * 450, still)}>
                {"  "}
                <span style={{ color: "#3dd68c" }}>✓</span> {file} <span className="text-white/55">{what}</span>
              </Line>
            ))}
            {"\n"}
            <Line className={anim} style={at(2600, still)}>
              <span style={{ color: "var(--g3)" }}>Done.</span> <span className="text-white/75">Claude now works your way in this folder.</span>
            </Line>
          </>
        )}
      </pre>
    </div>
  );
}

function Line({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <span className={`block ${className ?? ""}`} style={style}>
      {children}
    </span>
  );
}

/* ---------------- icons ---------------- */

const CursorIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden style={{ filter: "drop-shadow(0 2px 3px rgb(0 0 0 / 0.35))" }}>
    <path d="M5 3l14 8-6.2 1.6L10 19 5 3Z" fill="white" stroke="#0b1020" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);
const PauseIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <rect x="6" y="5" width="4" height="14" rx="1" />
    <rect x="14" y="5" width="4" height="14" rx="1" />
  </svg>
);
const PlayIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M7 5v14l12-7L7 5Z" />
  </svg>
);
