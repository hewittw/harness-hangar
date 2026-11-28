import type { ReactNode } from "react";
import Link from "next/link";
import { Stage } from "@/components/prose/prose";
import { CopyButton } from "@/components/copy-button";
import { installCommand } from "@/lib/install-command";

/**
 * The detailed step-by-step run for testers (the old Demo guide), kept accurate to the app.
 * It sits collapsed at the bottom of /demo.
 */
export function Walkthrough() {
  return (
    <ol className="flex flex-col gap-6">
      <Stage n={0} title="Before you start" time="1 min">
        <p>
          You need <b>Claude Code</b> installed and a terminal. Everything else happens on this site. The whole run takes about
          ten minutes. Nothing you do here touches your existing projects as long as you install into a new, empty folder.
        </p>
        <Links />
      </Stage>

      <Stage n={1} title="Sign in" time="1 min">
        <p>
          Click <b>Sign in</b> in the top bar. New here? Choose <b>Sign up</b> in the same window and use email or Google. New
          accounts land on the setup page. If you already have an account, you land on <b>My harnesses</b> instead; the setup
          page is always at <code>/welcome</code>, and the home page button takes you there until setup is done. Either way, <b>My harnesses</b> already has
          four basic harnesses.
        </p>
        <p>
          Optional: load a <b>starter pack</b> (for example Parent &amp; home) to add more. The card confirms how many harnesses
          were added.
        </p>
        <Expect>The setup page (or My harnesses, for an existing account), and four harnesses under My harnesses.</Expect>
      </Stage>

      <Stage n={2} title="Look inside a harness" time="1 min">
        <p>
          Open <b>My harnesses</b> and click <b>Product engineer</b>. You see its rules grouped by section, its safety rules (deny
          rules in red), its skills, MCP tools and hook. Expand a skill to read its files. The card at the top shows the exact
          command to install it.
        </p>
        <p>
          Optional: rename it or edit its description at the bottom. Try putting an email address in the description: the leak
          scan rejects it without repeating it back.
        </p>
        <Expect>Parts grouped by kind; the install command with a Copy button.</Expect>
      </Stage>

      <Stage n={3} title="Combine a new harness" time="2 min">
        <p>
          Open <b>Combine</b>. Pick a few rules from <b>Product engineer</b> and a skill from <b>Landing page studio</b>. Switch
          the toggle to <b>By part type</b> to see the same choices grouped as Rules, Safety rules, Skills and MCP tools.
        </p>
        <p>
          Watch the panel on the right: it counts the parts and notes the <b>deny rules added automatically</b> from every source
          you used. Give the harness a name and click <b>Save harness</b>.
        </p>
        <Expect>The new harness opens, marked Combined, with every deny rule from its sources.</Expect>
      </Stage>

      <Stage n={4} title="Connect Claude Code" time="1 min">
        <p>
          Open <b>Connect</b> and copy the command at the top. Run it in your terminal. It adds Hangar to Claude Code for every
          folder on your computer, and it has nothing secret in it.
        </p>
        <Cmd text="claude mcp add --transport http --scope user hangar https://harness-hangar.vercel.app/api/mcp" />
        <p>
          Start Claude Code, type <code>/mcp</code>, pick <b>hangar</b> and choose <b>Authenticate</b>. Your browser opens: sign in
          to Hangar and click <b>Allow</b>. (No browser on that computer? Use <b>Advanced: use a token instead</b> on Connect.)
        </p>
        <Expect>
          <code>/mcp</code> shows <b>hangar</b> as connected.
        </Expect>
      </Stage>

      <Stage n={5} title="Install a harness in an empty folder" time="3 min">
        <p>Make a new folder and start Claude Code in it:</p>
        <Cmd text="mkdir -p ~/hangar-demo && cd ~/hangar-demo && claude" />
        <p>
          Type <code>/mcp</code> and check that <b>hangar</b> is connected. Then paste this command. It installs{" "}
          <b>Research papers</b>, one of the four basics every account starts with, and the simplest: no MCP servers, hooks or
          keys to set up.
        </p>
        <Cmd text={installCommand("Research papers")} />
        <p>
          Claude asks what the folder is for, shows the permission rules it is about to write, and waits for your OK. To pick a
          different harness, leave the name off and Claude lists yours. Names with spaces go in double quotes.
        </p>
        <Expect>Claude writes the files, says Research papers is installed, and tells you to restart Claude Code.</Expect>
      </Stage>

      <Stage n={6} title="Check that it worked" time="1 min">
        <p>Leave Claude Code and look at what was written:</p>
        <Cmd text="ls -a && cat AGENTS.md" />
        <p>
          You should see <code>AGENTS.md</code> with the harness&apos;s 9 rules, <code>CLAUDE.md</code>, three skills in{" "}
          <code>.claude/skills/</code> (<code>literature-matrix</code>, <code>cite-check</code> and <code>reverse-outline</code>)
          and <code>.claude/settings.json</code> with its permissions. Start <code>claude</code> again and ask it how it should
          help with a research paper: it answers from those rules and skills.
        </p>
      </Stage>

      <Stage n={7} title="Optional: save your own" time="3 min">
        <p>
          In a project whose Claude setup you like, run <code>/mcp__hangar__save-harness</code>. Claude collects the setup,
          distills it into portable rules, and shows exactly what will be uploaded before saving. To choose the name yourself, add
          it in double quotes: <code>/mcp__hangar__save-harness &quot;My web setup&quot;</code>. Refresh <b>My harnesses</b> to
          see it.
        </p>
        <p>
          To see the leak scan, ask Claude to include a fake key such as <code>sk-ant-test1234567890abcdef</code> in a rule. The
          upload is rejected and nothing is saved.
        </p>
      </Stage>

      <Stage n={8} title="Clean up" time="1 min" last>
        <p>Revoke your token on{" "}
          <Link href="/connect" className="font-semibold text-accent underline-offset-4 hover:underline">
            Connect
          </Link>
          , then remove Hangar from Claude Code and delete the demo folder:</p>
        <Cmd text="claude mcp remove hangar -s user && rm -rf ~/hangar-demo" />
      </Stage>
    </ol>
  );
}

/** A copyable one-line command in a small terminal. */
export function Cmd({ text }: { text: string }) {
  return (
    <div className="ds-terminal !shadow-none">
      <div className="ds-terminal-bar !h-9">
        <i style={{ background: "#ff5f57" }} />
        <i style={{ background: "#febc2e" }} />
        <i style={{ background: "#28c840" }} />
        <span className="ml-auto">
          <CopyButton text={text} />
        </span>
      </div>
      <pre className="!break-normal !whitespace-pre-wrap !py-3.5 [overflow-wrap:anywhere]">
        <span className="text-white/55">$ </span>
        {text}
      </pre>
    </div>
  );
}

function Expect({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-col gap-1.5 rounded-ds-md border border-[var(--accent-line)] bg-accent-soft px-4 py-3 text-[15px] leading-snug sm:flex-row sm:items-start sm:gap-3">
      <span className="ds-label mt-[3px] shrink-0 !text-accent">You should see</span>
      <span className="text-ink">{children}</span>
    </p>
  );
}

function Links() {
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      <a href="https://harness-hangar.vercel.app" className="ds-chip hover:border-hairline-2">
        harness-hangar.vercel.app
      </a>
      <a href="https://github.com/hewittw/harness-hangar" className="ds-chip hover:border-hairline-2">
        github.com/hewittw/harness-hangar
      </a>
    </div>
  );
}
