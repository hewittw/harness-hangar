import type { ReactNode } from "react";

// The fresh-session review of the whole project (Nov 30): a new agent with no notes from the builders read every
// route, server action and migration and checked the live database's grants and policies (metadata only).
// Keep the statuses honest: "Fixed" only when the fix is merged and checked.

type Status = "Fixed" | "Accepted" | "Open";
type Row = { sev: "Medium" | "Low" | "Info"; status: Status; what: string; done: string };

const ROWS: Row[] = [
  {
    sev: "Medium",
    status: "Open",
    what: "A Claude Code sign-in (OAuth) can't be disconnected from Hangar's website, and any sign-in issued for Hangar gets full access whatever scopes it asked for.",
    done: "Next step: a Disconnect button that revokes the grant through Clerk, and a scope check on the MCP server. Until then, a sign-in ends when its token expires or is revoked in Clerk.",
  },
  {
    sev: "Medium",
    status: "Accepted",
    what: "A shared harness can contain hooks and MCP commands that run on the installer's computer.",
    done: "That is what a harness is for, so it stays. Parts written by someone else get the stranger review on every install, through Combine and re-saves, and Claude asks before writing anything that can run code.",
  },
  {
    sev: "Low",
    status: "Fixed",
    what: "No frame protection, so another site could frame Hangar and trick a click on Share, Revoke or Delete.",
    done: "Every page now sends X-Frame-Options DENY and frame-ancestors 'none', plus nosniff and a referrer policy. A full Content-Security-Policy is still to do.",
  },
  {
    sev: "Low",
    status: "Fixed",
    what: "A user could set a revoked personal token back to active through the database API, which made revoking not final and got around the 10-token cap.",
    done: "A database trigger now refuses to clear a revocation. Tested as a signed-in user: revoking works, un-revoking is refused.",
  },
  {
    sev: "Low",
    status: "Accepted",
    what: "The AI guide's worst-case cost per request is several model runs, and ten accounts could use up the site-wide daily cap.",
    done: "The caps fail closed, so the worst case is the guide resting for the day. The key goes in only with an Anthropic spending limit.",
  },
  {
    sev: "Low",
    status: "Open",
    what: "The agent deny rules block reading .env files and cat, but other shell commands (head, grep, cp) aren't named.",
    done: "Next step: broader deny patterns or a hook that refuses any command touching .env files.",
  },
  {
    sev: "Low",
    status: "Open",
    what: "The MCP rate limit counts per token, so one person with several tokens gets several times the limit.",
    done: "Next step: count per person. Saving is already limited per person.",
  },
  {
    sev: "Info",
    status: "Accepted",
    what: "The AI guide route relies on the sign-in cookie's SameSite setting against cross-site requests.",
    done: "Fine today: the cookie isn't sent on cross-site POSTs.",
  },
];

const statusChip: Record<Status, string> = { Fixed: "ds-chip-ok", Accepted: "", Open: "ds-chip-accent" };

export const FRESH_REVIEW: ReactNode = (
  <>
    <p>
      <b>Fresh-session review of the whole project</b> (Nov 30): a new agent that had seen none of the builders&apos; notes
      read every route, server action and migration and checked the live database&apos;s grants and policies. It found{" "}
      <b>no high problems</b>, 2 medium, 5 low and 1 note. It confirmed that one account can&apos;t read another&apos;s
      data, that every privileged database function is locked down, that no secret was ever committed, and that{" "}
      <code>npm audit</code> finds 0 vulnerabilities.
    </p>
    <ol className="flex list-decimal flex-col gap-3 pl-5 marker:font-semibold marker:text-accent">
      {ROWS.map((r) => (
        <li key={r.what}>
          <span className="inline-flex gap-1.5 align-middle">
            <span className={`ds-chip !h-6 ${r.sev === "Medium" ? "ds-chip-accent" : ""}`}>{r.sev}</span>
            <span className={`ds-chip !h-6 ${statusChip[r.status]}`}>{r.status}</span>
          </span>{" "}
          {r.what} <span className="text-ink">{r.done}</span>
        </li>
      ))}
    </ol>
  </>
);
