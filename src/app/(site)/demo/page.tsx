import type { ReactNode } from "react";
import { DemoVideo } from "@/components/demo/demo-video";
import { DEMO_VIDEO, demoVideoSource } from "@/lib/demo-video";
import { DemoSection, Disclosure } from "@/components/demo/section";
import { BAD, GOOD, Prompt, Reply, Terminal } from "@/components/demo/terminal";
import { TryItButton } from "@/components/demo/try-it-button";
import { Walkthrough } from "@/components/demo/walkthrough";
import { INSTALL_PROMPT, SAVE_PROMPT, installCommand } from "@/lib/install-command";

export const metadata = {
  title: "Demo · Hangar",
  description: "See what Hangar does in seconds: your whole Claude Code setup, installed into any new folder with one command.",
};

// The real video runs about 75 seconds; until it's set, the animated walkthrough takes about ten.
/** The recorded live demo (Google Drive), linked under the walkthrough. */
const LIVE_DEMO_URL = "https://drive.google.com/file/d/1SbgJ4-YNz-XlDHHyhbpoGu70hu1p7wN4/view?usp=sharing";

const HAS_VIDEO = demoVideoSource(DEMO_VIDEO).kind !== "placeholder";

const INSTALL = installCommand("Research papers");

export default function DemoPage() {
  return (
    <>
      {/* ================= hero + video ================= */}
      <section className="ds-noise relative overflow-hidden pt-16">
        <div className="ds-mesh !opacity-50" aria-hidden>
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="ds-mesh-fade" aria-hidden />
        <div className="ds-stars" aria-hidden />
        <div className="relative z-10 mx-auto max-w-[1240px] px-5 pb-6 pt-20 sm:px-8 sm:pt-20">
          <div className="ds-eyebrow">
            <span className="ds-pulse" aria-hidden />
            <span className="ds-label !text-ink-2">{HAS_VIDEO ? "See Hangar in 75 seconds" : "See Hangar in 10 seconds"}</span>
          </div>
          <div className="mt-6 grid gap-5 lg:grid-cols-[auto_1fr] lg:items-end lg:gap-14">
            <h1 className="ds-display !text-[clamp(52px,8vw,112px)]">
              <span className="ds-brand-text">Demo</span>
            </h1>
            <p className="ds-lead max-w-[58ch] !text-[clamp(17px,1.7vw,20px)] !text-ink-2 lg:pb-3">
              A <b className="font-semibold text-ink">harness</b> is your whole Claude Code setup: the rules, skills, tools and safety
              settings that make Claude work your way. Hangar saves yours once and installs it into any new folder with{" "}
              <b className="font-semibold text-ink">one command</b>.
            </p>
          </div>
          <div className="mt-10 sm:mt-12">
            <DemoVideo />
            <div className="mt-6 flex justify-center">
              <a href={LIVE_DEMO_URL} target="_blank" rel="noreferrer" className="ds-btn ds-btn-brand ds-btn-lg">
                Watch the live demo <span aria-hidden>↗</span>
                <span className="sr-only"> (video, opens in a new tab)</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-[1240px] px-5 sm:px-8">
        {/* ================= the point ================= */}
        <DemoSection
          id="point"
          n="01"
          kicker="Why it exists"
          title="Stop rebuilding your agent's environment"
          lede="Every new folder starts Claude Code from zero. Here is the same request in two brand-new folders."
        >
          <div className="relative grid gap-10 lg:grid-cols-2 lg:gap-8">
            <div
              className="pointer-events-none absolute -right-24 top-1/2 hidden h-[380px] w-[560px] -translate-y-1/2 rounded-full opacity-30 blur-[90px] lg:block"
              style={{ background: "var(--brand)" }}
              aria-hidden
            />
            <Side
              title="New folder, plain Claude"
              tone="bad"
              points={["No rules", "Asks the same questions again", "No skills or tools", "Can read your .env file"]}
            >
              <Terminal title="~/new-folder" label="plain" tone="bad">
                <Prompt>add a sign-up form to the home page</Prompt>
                {"\n"}
                <Reply>Sure. A few questions first:</Reply>
                {"  "}Which framework? Tests? What style?{"\n"}
                {"  "}
                <span className="text-white/55">(same questions as your last project)</span>
                {"\n"}
                <Reply>No skills or tools in this folder.</Reply>
                {"\n"}
                <Prompt>check the database settings</Prompt>
                <Reply>
                  Read(.env) <span style={{ color: BAD }}>allowed</span>
                </Reply>
                {"  "}SUPABASE_SECRET_KEY=<span style={{ color: BAD }}>sb_secret_••••</span>
              </Terminal>
            </Side>
            <Side
              title="New folder + your harness"
              tone="good"
              points={["Follows your rules", "Has your skills", "Has your tools", "Safety rules block .env"]}
            >
              <Terminal title="~/new-folder" label="your harness" tone="good">
                <Prompt>add a sign-up form to the home page</Prompt>
                {"\n"}
                <Reply>Following your rules: tests first,</Reply>
                {"  "}then check it in a real browser.{"\n"}
                <Reply>
                  Skill{"  "}<span style={{ color: "var(--g1)" }}>form-builder</span>
                </Reply>
                <Reply>
                  Tool{"   "}
                  <span style={{ color: "var(--g1)" }}>supabase</span> <span className="text-white/55">· list_tables</span>
                </Reply>
                {"\n"}
                <Prompt>check the database settings</Prompt>
                <Reply>
                  Read(.env) <span style={{ color: GOOD }}>blocked by your safety rule</span>
                </Reply>
                {"  "}Keys stay in env vars, never printed.
              </Terminal>
            </Side>
          </div>
          <p className="ds-h3 mx-auto mt-12 max-w-[40ch] text-center !text-[clamp(19px,2.2vw,26px)]">
            Build, share, and install <span className="ds-brand-text font-bold">complete agent environments</span> without manually
            recreating their configurations.
          </p>
          <div className="mt-4 flex justify-center">
            <code className="ds-chip ds-mono max-w-full !whitespace-normal [overflow-wrap:anywhere]">{INSTALL}</code>
          </div>
        </DemoSection>

        {/* ================= what Hangar does ================= */}
        <DemoSection
          id="what"
          n="02"
          kicker="What Hangar does"
          title="Save, combine, install"
          lede={
            <>
              A <b className="font-semibold text-ink">harness</b> is everything that shapes how Claude works in a folder: your
              instructions, skills, MCP tools (connections to apps like Notion or a database), and permissions such as &quot;never
              read .env&quot;. Hangar does three things with it.
            </>
          }
        >
          <ol className="grid gap-4 lg:grid-cols-3">
            <Step
              n={1}
              icon={<SaveIcon />}
              title="Save"
              where="In Claude Code"
              code={SAVE_PROMPT}
              text="In a project you like, one command saves its whole setup to Hangar, after a leak scan for keys and personal details."
            />
            <Step
              n={2}
              icon={<CombineIcon />}
              title="Combine"
              where="On the website, under Combine"
              text="Pick rules, skills and tools from different harnesses to make a new one. Every safety rule from each source comes along."
            />
            <Step
              n={3}
              icon={<InstallIcon />}
              title="Install"
              where="In Claude Code"
              code={INSTALL_PROMPT}
              text="In a new, empty folder, one command writes the whole setup. Copy it for any harness from My harnesses on the website."
              last
            />
          </ol>
        </DemoSection>

        {/* ================= try it ================= */}
        <DemoSection id="try" n="03" kicker="Try it" title="Try it in 2 minutes" lede="Three steps. You need Claude Code installed and a terminal.">
          <div className="ds-glow ds-noise relative overflow-hidden !rounded-ds-xl p-6 sm:p-10">
            <div
              className="pointer-events-none absolute -bottom-40 left-1/2 h-80 w-[720px] -translate-x-1/2 rounded-full opacity-35 blur-[90px]"
              style={{ background: "var(--brand)" }}
              aria-hidden
            />
            <ol className="relative grid gap-7 md:grid-cols-3 md:gap-8">
              <TryStep n={1} title="Sign in">
                It&apos;s free. Four basic harnesses are already waiting under My harnesses.
              </TryStep>
              <TryStep n={2} title="Connect Claude Code">
                The setup page gives you one command. Paste it into your terminal.
              </TryStep>
              <TryStep n={3} title="Install one">
                In an empty folder, start <code className="ds-mono text-ink">claude</code> and run:
                <span className="mt-2 block">
                  <code className="ds-chip ds-mono max-w-full !whitespace-normal !text-[12.5px] [overflow-wrap:anywhere]">{INSTALL}</code>
                </span>
              </TryStep>
            </ol>
            <div className="relative mt-9 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
              <TryItButton />
              <span className="ds-small">Nothing in your existing projects changes.</span>
            </div>
          </div>
        </DemoSection>

        {/* ================= FAQ ================= */}
        <DemoSection id="faq" n="04" kicker="Questions" title="Good to know">
          <div className="flex max-w-[860px] flex-col gap-3">
            <Faq q="Do I need Claude Code?">
              Yes. Hangar sets up Claude Code, Anthropic&apos;s assistant that works in your terminal. You can look through and
              combine harnesses on this site without it, but saving and installing happen inside Claude Code.
            </Faq>
            <Faq q="Will it change my existing projects?">
              No. Connecting only adds Hangar to Claude Code&apos;s list of tools. Files are written only when you run the install
              command, only in the folder you run it in, and Claude shows what it will write and waits for your OK first.
            </Faq>
            <Faq q="What gets uploaded, and is it safe?">
              Only what you choose to save: your rules, skills, tool settings and permissions. Claude shows you exactly what will be
              uploaded first. Every upload then goes through a <b className="font-semibold text-ink">leak scan</b> that rejects keys,
              tokens, email addresses and home-folder paths before anything is stored, and keys in MCP settings are replaced with
              placeholders. Your harnesses are private to your account.
            </Faq>
            <Faq q="Does it cost anything?">No, Hangar is free. Claude Code itself needs a Claude plan or an Anthropic API account.</Faq>
          </div>
        </DemoSection>

        {/* ================= full walkthrough ================= */}
        <section id="walkthrough" aria-label="Full walkthrough for testers" className="scroll-mt-28 pb-28">
          <Disclosure big summary="Full walkthrough for testers" sub="Every step of the core task, about ten minutes, with what you should see after each one.">
            <div className="max-w-[860px]">
              <Walkthrough />
            </div>
          </Disclosure>
        </section>
      </main>
    </>
  );
}

function Side({ title, tone, points, children }: { title: string; tone: "bad" | "good"; points: string[]; children: ReactNode }) {
  const chip = tone === "bad" ? "ds-chip-danger" : "ds-chip-ok";
  return (
    <div className="relative flex min-w-0 flex-col gap-4">
      <h3 className="ds-h3 flex flex-wrap items-center gap-2.5">
        <span className={`ds-chip ${chip}`}>{tone === "bad" ? "Before" : "After"}</span>
        {title}
      </h3>
      <div className="flex-1">{children}</div>
      <ul className="flex flex-wrap gap-2" aria-label={tone === "bad" ? "What's missing" : "What you get"}>
        {points.map((p) => (
          <li key={p} className={`ds-chip ${chip}`}>
            <span aria-hidden>{tone === "bad" ? "✕" : "✓"}</span> {p}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Step({ n, icon, title, where, code, text, last }: { n: number; icon: ReactNode; title: string; where: string; code?: string; text: string; last?: boolean }) {
  return (
    <li className="relative">
      <div className="ds-glow flex h-full flex-col p-6 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <span className="relative grid h-11 w-11 place-items-center rounded-ds-md border border-hairline bg-sunken text-ink">{icon}</span>
          <span className="ds-label !text-accent">0{n}</span>
        </div>
        <h3 className="ds-caps mt-5 text-[22px]">{title}</h3>
        <p className="mt-2 text-[16px] leading-[1.6] text-ink-2">{text}</p>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
          <span className="ds-chip ds-chip-accent">
            <span className="ds-dot" /> {where}
          </span>
          {code && <code className="ds-chip ds-mono !text-[12px] [overflow-wrap:anywhere]">{code}</code>}
        </div>
      </div>
      {!last && (
        <span
          className="absolute -right-[13px] top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 place-items-center rounded-full ds-mark lg:grid"
          aria-hidden
        >
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      )}
    </li>
  );
}

function TryStep({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4 md:flex-col md:gap-0">
      <span
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full font-[family-name:var(--font-code)] text-[13px] ds-mark"
        style={{ boxShadow: "0 0 24px color-mix(in oklab, var(--g3) 45%, transparent)" }}
        aria-hidden
      >
        0{n}
      </span>
      <div className="min-w-0 md:mt-5">
        <h3 className="ds-h3">{title}</h3>
        <div className="ds-small mt-1.5 !text-[15px]">{children}</div>
      </div>
    </li>
  );
}

function Faq({ q, children }: { q: string; children: ReactNode }) {
  return (
    <Disclosure summary={q}>
      <p className="max-w-[70ch] text-[16px] leading-[1.65] text-ink-2">{children}</p>
    </Disclosure>
  );
}

const ic = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const SaveIcon = () => (
  <svg {...ic}>
    <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
  </svg>
);
const CombineIcon = () => (
  <svg {...ic}>
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <path d="M6.5 10v3.5a2 2 0 0 0 2 2H12m5.5-5.5v3.5a2 2 0 0 1-2 2H12m0 0V21" />
  </svg>
);
const InstallIcon = () => (
  <svg {...ic}>
    <path d="M4 17V7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
    <path d="m9 13 2 2 4-4" />
  </svg>
);
