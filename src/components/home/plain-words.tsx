/**
 * Landing page: "In plain words". What Hangar does for someone who has never used Claude Code,
 * plus a side-by-side of a new folder without Hangar and with it.
 * Rendered inside the landing page's <Section>, which supplies the kicker and title.
 */

const WITH_HANGAR = [
  ["AGENTS.md", "your rules"],
  [".claude/skills/", "your skills"],
  [".mcp.json", "your tools"],
  [".claude/settings.json", "your safety settings"],
] as const;

export function PlainWords() {
  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
      <div className="space-y-4 text-[clamp(17px,1.6vw,20px)] leading-[1.55] text-ink-2 lg:col-span-5">
        <p>
          <strong className="font-semibold text-ink">Claude Code</strong> is an AI assistant that works inside the folders on your computer.
        </p>
        <p>
          Over time you teach it how you like to work: rules to follow, skills it can use, tools it can connect to, and safety settings that
          block risky actions. That whole setup is your <strong className="font-semibold text-ink">harness</strong>.
        </p>
        <p>It lives in hidden files inside one folder, so every new project starts from zero.</p>
        <p className="font-medium text-ink">Hangar saves your harness to your account and puts it into any new folder with one command.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
        {/* Without Hangar: an empty folder, and Claude asking everything again. */}
        <figure className="ds-card flex flex-col p-6 sm:p-7">
          <figcaption>
            <span className="ds-label">Without Hangar</span>
            <p className="ds-h3 mt-2">A new folder</p>
          </figcaption>
          <div className="ds-mono mt-5 rounded-ds-md border border-dashed border-hairline-2 bg-sunken px-4 py-3.5 text-ink-2">
            <p className="text-ink">new-project/</p>
            <p className="mt-1 pl-4 italic text-ink-3">(empty)</p>
          </div>
          <div className="mt-4 flex-1 rounded-ds-md border border-hairline px-4 py-3.5 text-[14.5px] leading-[1.5]">
            <p className="ds-label !tracking-[0.14em]">Claude</p>
            <p className="mt-2 text-ink-2">
              What are you building? How do you like to work? Which tools can I use? What should I never touch?
            </p>
          </div>
          <p className="ds-small mt-4 flex items-center gap-2">
            <XIcon /> Claude asks everything again.
          </p>
        </figure>

        {/* With Hangar: the same folder, already set up. */}
        <figure className="ds-glow relative flex flex-col overflow-hidden p-6 sm:p-7">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-25 blur-[70px]" style={{ background: "var(--brand)" }} aria-hidden />
          <figcaption className="relative">
            <span className="ds-label !text-accent">With Hangar</span>
            <p className="ds-h3 mt-2">A new folder</p>
          </figcaption>
          <ul className="ds-mono relative mt-5 flex-1 space-y-2.5 rounded-ds-md border border-hairline bg-canvas/60 px-4 py-3.5">
            <li className="text-ink">new-project/</li>
            {WITH_HANGAR.map(([file, what]) => (
              <li key={file} className="flex flex-wrap items-baseline gap-x-2 pl-4">
                <span className="text-ok" aria-hidden>
                  ✓
                </span>
                <span className="text-ink">{file}</span>
                <span className="font-[family-name:var(--font-text)] text-[13.5px] text-ink-2">{what}</span>
              </li>
            ))}
          </ul>
          <p className="ds-small relative mt-4 flex items-center gap-2">
            <CheckIcon /> Claude works your way from the first message.
          </p>
        </figure>
      </div>
    </div>
  );
}

const ic = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const XIcon = () => (
  <svg {...ic} className="shrink-0 text-danger">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
const CheckIcon = () => (
  <svg {...ic} className="shrink-0 text-ok">
    <path d="m5 12 5 5 9-10" />
  </svg>
);
