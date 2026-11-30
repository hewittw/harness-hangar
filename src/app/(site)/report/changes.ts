// The "What changed for the final" list on /report: one item per issue in the "Final (Dec 1)" milestone,
// written for the TA. Each item says what you saw before and what is different now, and links its issue and PR.

/**
 * PRs that are still open (built; being reviewed, not merged into prod yet). Every item that links one of these shows
 * "In review" instead of "Done". When a PR merges, delete its number here; nothing else needs to change.
 */
export const IN_REVIEW_PRS: ReadonlySet<number> = new Set<number>([]);

export type Change = {
  title: string;
  before: string;
  now: string;
  /** GitHub issues this item closes. Empty for the two PRs that had no issue of their own. */
  issues: number[];
  /** Pull requests into prod. Empty for review-only issues (their findings were fixed in other items). */
  prs: number[];
  /** Issues opened from this one's findings, shown as "Led to". */
  ledTo?: number[];
  /** PRs that hold fixes for this item's findings, shown as "Fixes in". They don't change the item's own status. */
  fixesIn?: number[];
};

export type ChangeGroup = { id: string; title: string; lede: string; items: Change[] };

export type ChangeStatus = "done" | "review";

export function changeStatus(c: Change): ChangeStatus {
  return c.prs.some((n) => IN_REVIEW_PRS.has(n)) ? "review" : "done";
}

export const CHANGE_GROUPS: ChangeGroup[] = [
  {
    id: "ta-fixes",
    title: "TA feedback fixes",
    lede: "Each of these answers a point from the v1 grading, or a problem the fresh-eyes test found later.",
    items: [
      {
        title: "One Sign in button and a plain headline",
        before: "The top bar had “Get started” and “Sign in”, and they looked like the same button. The headline read “Launch your whole Claude.”",
        now: "There is one Sign in button. New users find Sign up inside the sign-in window. The headline says what Hangar does: “Your AI coding environment, everywhere.”",
        issues: [],
        prs: [21],
      },
      {
        title: "Same top bar everywhere, clearer names, About became this report",
        before: "Signing up dropped you on a page with a different top bar. “Library” and “Make” were unclear. About read like homework.",
        now: "The top bar keeps the same shape signed in and out. Signing in only adds items. “Library” is now My harnesses and “Make” is now Combine. About and the process notes became this Project report, linked from the footer.",
        issues: [22],
        prs: [41],
      },
      {
        title: "Home page explains Hangar in plain words",
        before: "The home page jumped from the headline into terms like MCP and hooks. It never said what a harness is or why you would want one.",
        now: "Right under the headline, “In plain words” explains Claude Code, defines a harness, and shows a new folder without and with Hangar. A new “Why a harness” section follows. Nothing was removed.",
        issues: [23],
        prs: [40],
      },
      {
        title: "Demo is a short page, not a manual",
        before: "The Demo guide was a long manual written for graders.",
        now: "Demo has a video slot at the top, then “Stop rebuilding your agent’s environment” (plain Claude next to Claude with your harness), three cards for Save, Combine and Install, one button to try it, and a short FAQ.",
        issues: [24],
        prs: [42],
      },
      {
        title: "Get set up: one guided first run",
        before: "After signing up there were many options and no obvious next step.",
        now: "Get set up (/welcome) has three steps with a progress bar. Only the current step is open, and it has one main button. Steps check themselves off when Claude Code connects and installs. The home page button says which step you are on.",
        issues: [25],
        prs: [44],
      },
      {
        title: "My harnesses explains itself",
        before: "My harnesses opened with a strip of numbers and no word on what a harness is.",
        now: "The numbers are gone. A one-line explanation sits under the title. Each card says what is inside in plain words (“9 rules · 2 skills · 1 MCP tool”) and has a Copy install command button. Each harness page has an Install box.",
        issues: [26],
        prs: [43],
      },
      {
        title: "The Connect page can be reached after setup",
        before: "Once setup was done, nothing linked to the Connect page, so you couldn’t reach your tokens.",
        now: "The account menu has Connect Claude Code. My harnesses shows a Connected · Manage chip, and the finished Get set up page links to Connect too.",
        issues: [63],
        prs: [69],
      },
      {
        title: "My harnesses: your harnesses come first",
        before: "My harnesses opened with five equal action cards before your own harnesses, so the next step was unclear again.",
        now: "One compact row shows the single next step (Get set up, or the install command once you are connected). Your harnesses come right after it. Other actions sit on one quiet “More you can do” line.",
        issues: [65],
        prs: [69],
      },
      {
        title: "Small things a first-time visitor tripped on",
        before: "The fresh-eyes test found rough edges: a badge cut off on phones, searches like “faster” finding nothing, a token revoked with no confirm, and a phone top bar that didn’t fit.",
        now: "All fixed. Search knows common synonyms and falls back to close matches. Revoking asks first. All five signed-in nav items fit on a 390px phone. Each harness also lists which files it adds.",
        issues: [66],
        prs: [69],
      },
      {
        title: "Demo opens on a walkthrough, not an empty box",
        before: "The Demo page opened on a box that said “Demo video coming soon”.",
        now: "Until the real video is in, the box plays a short (about 16-second) animated walkthrough: pick a harness, paste one line into Claude Code, and the project gets your setup. It has Pause and step buttons, and still frames for reduced motion.",
        issues: [61],
        prs: [68],
      },
      {
        title: "No “isn’t set up” message when the AI guide is off",
        before: "Combine and Write a skill opened with “The AI guide isn’t set up on this server yet.”",
        now: "Without an AI key, the pages show one calm line (“AI help is coming soon”) and the manual flow fills the page. With a key, the AI guide appears as before.",
        issues: [62],
        prs: [68],
      },
      {
        title: "Home page: insider words replaced",
        before: "The home page still said “MCP”, “deny rules” and “hooks” before explaining them, and used “harness” before defining it.",
        now: "The home page says “tools” and “safety rules”. MCP is explained once, in brackets. The Connect intro lost its jargon too.",
        issues: [64],
        prs: [68],
      },
    ],
  },
  {
    id: "features",
    title: "New features",
    lede: "These come from the v2 plan above. In v1 none of them existed.",
    items: [
      {
        title: "Marketplace catalog: 248 real add-ons",
        before: "Hangar only knew about your own harnesses.",
        now: "We researched 248 real Claude Code skills, MCP tools, subagents, plugins, hooks and full setups, checked each one at its source on Nov 27, and grouped them into 10 collections. Tests check that every entry passes the leak scan.",
        issues: [27],
        prs: [45],
      },
      {
        title: "Marketplace: a shop with one search box",
        before: "There was no way to find skills or tools that other people made.",
        now: "The Marketplace is a public shop with one big search box, collections, kind filters and endless scroll. Each item has its own page with plain words on what it adds. Signed in, you can heart items and add one to a harness in one click.",
        issues: [29],
        prs: [49],
      },
      {
        title: "Write a skill",
        before: "You could only get a skill into Hangar by saving it from a project in Claude Code.",
        now: "Write a skill has three fields, a live preview of the skill file, and three examples to start from. The leak scan runs as you type. You can edit any skill later from its harness page.",
        issues: [30],
        prs: [48],
      },
      {
        title: "What’s new",
        before: "Nothing told you about new Claude Code features that could improve your setup.",
        now: "What’s new (/news, in the footer) lists 17 hand-checked updates with their sources (many link to a Marketplace item to try), and the latest Claude Code release notes. It refreshes every 6 hours.",
        issues: [31],
        prs: [47],
      },
      {
        title: "Safer installs, review on the website, update notices",
        before: "Install wrote files into any folder, even a full one or one synced to iCloud. You couldn’t check what a save collected. Nothing told you when a harness changed.",
        now: "Install checks that the folder is empty and not synced, previews every file, backs up anything it replaces, and prints an undo command. After a save, a “Review what was saved” page lets you untick parts and edit rules. A badge says when a harness changed since you installed it.",
        issues: [32],
        prs: [53],
      },
      {
        title: "Publish and share harnesses",
        before: "A harness could only be used by the person who saved it.",
        now: "Share to Marketplace runs the leak scan again and shows exactly what becomes public. You get a link that can’t be guessed. Other people can copy the harness. Hooks and allow rules from a stranger get a stronger review before they install. Unpublish removes it at once.",
        issues: [33],
        prs: [52],
      },
      {
        title: "AI guide",
        before: "You had to pick every part yourself.",
        now: "On Combine you describe what you are building, and Claude proposes a harness from your parts and the Marketplace, with a reason for each part. You edit the checklist, then create it. On Write a skill, Claude drafts the skill from one line. The guide can’t write anything itself, and it is capped at 30 requests a day. It turns on when the server has an Anthropic key.",
        issues: [34],
        prs: [51],
      },
      {
        title: "Connect by signing in (OAuth)",
        before: "Setup showed a secret token on screen and asked you to paste it into a terminal command. Testers shared it in screenshots by accident.",
        now: "The setup command has nothing secret in it. Claude Code opens the browser, you sign in and click Allow. Tokens still work, under “Advanced: use a token instead”.",
        issues: [35],
        prs: [54],
      },
    ],
  },
  {
    id: "quality",
    title: "Quality",
    lede: "Checks that make the final safer and easier to use, plus the fixes they led to.",
    items: [
      {
        title: "Accessibility: full contrast in light and dark",
        before: "Some white text on the gradient buttons and some small grey text were too faint to read easily.",
        now: "Every button, chip, link and form control meets WCAG AA contrast in light and dark mode and in all three color themes. The look stayed the same. Focus rings are visible everywhere.",
        issues: [28],
        prs: [50],
      },
      {
        title: "Clean-up after the first wave",
        before: "After the first wave of changes (PRs #40 to #45), some pages still said “library” or “compose”, and the install command was built in two different ways.",
        now: "One shared helper builds every install command. The old words are gone. My harnesses knows how far you got in setup.",
        issues: [],
        prs: [46],
      },
      {
        title: "End-to-end tests",
        before: "Browser tests covered only v1: signing in, making a token and the privacy check between accounts.",
        now: "Browser tests now sign in as two real test users. They cover Get set up from scratch, the Marketplace, Write a skill, and one user publishing a harness that the other finds and copies. They also check that unpublishing breaks the link.",
        issues: [36],
        prs: [58],
      },
      {
        title: "Security review",
        before: "Everything new for the final (sharing, copying, the AI guide, OAuth) had not been reviewed yet.",
        now: "A read-only review checked the code and the live database rules. It found no high-risk problems, two medium ones and seven small ones. The two medium ones (the two items below) and four of the small ones are fixed in PR #67. The other three small ones were judged not exploitable, or inherent to how Hangar works, so they were left as is. The re-review of that fix also caught a slow database query for very large accounts, and it was fixed before merge (from 18–37 seconds down to about 0.1 seconds).",
        issues: [38],
        prs: [],
        ledTo: [56, 57],
        fixesIn: [67],
      },
      {
        title: "Stranger review survives Combine and re-saves",
        before: "If you combined a copied harness with your own, the stronger review for a stranger’s hooks was lost.",
        now: "Hangar remembers that a harness has parts someone else wrote, through Combine, the AI guide and every re-save. The stronger review stays until you accept those parts yourself.",
        issues: [56],
        prs: [67],
      },
      {
        title: "Changing a shared harness unpublishes it",
        before: "Saving new parts into a shared harness made them public at once, with no warning.",
        now: "Any change to a shared harness’s parts, name or description makes it private again. Sharing it again runs the full review and leak scan, and keeps the same link.",
        issues: [57],
        prs: [67],
      },
      {
        title: "Fresh-eyes test",
        before: "Nobody new had walked through the final version yet.",
        now: "An agent played a first-time visitor (the TA) and walked through every page on phone and desktop. Each problem it found became its own issue, listed above.",
        issues: [37],
        prs: [],
        ledTo: [61, 62, 63, 64, 65, 66],
      },
      {
        title: "Small fixes from the reviews",
        before: "A made-up Marketplace link didn’t send a real “not found” to browsers and search engines. The Marketplace card focus ring was hard to see in dark mode.",
        now: "Unknown Marketplace links show a real 404 page with a way back. The focus ring matches the rest of the site. The setup file lists the optional AI key.",
        issues: [55],
        prs: [59],
      },
    ],
  },
];

export const NOT_DONE: Change[] = [
  {
    title: "Move a skill to a different harness",
    before: "You can edit a skill, but only inside the harness it is in.",
    now: "Not built yet. A safe move needs a way to remove a part and a save that can’t leave the skill in both harnesses. We left it for after the fair.",
    issues: [60],
    prs: [],
  },
];
