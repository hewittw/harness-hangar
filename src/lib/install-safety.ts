import { HANGAR_JSON } from "./install";
import { strangerReviewSteps } from "./stranger-review";

/**
 * The safety steps every install follows, shared by the install-harness prompt and the
 * instructions get_harness returns (Claude may call the tool without the prompt).
 * Claude runs these checks itself in the user's folder: Hangar never sees the folder.
 *
 * Shell snippets work in macOS's sh/zsh and in Linux's sh, and are unit-tested by running them.
 */

/** Prints every entry in the folder except .git and .DS_Store. Empty output means the folder is empty. */
export const FOLDER_CHECK_SH = `ls -A | grep -v -x -e .git -e .DS_Store`;

/**
 * Prints "synced: <path>" when the folder is inside iCloud Drive or another sync folder, else "ok".
 * ~/Documents and ~/Desktop count as iCloud only when "Desktop & Documents Folders" sync is on:
 * macOS then tags them with the com.apple.icloud.desktop attribute and mirrors them under
 * ~/Library/Mobile Documents/com~apple~CloudDocs/.
 */
export const SYNC_CHECK_SH = [
  `d="$(pwd -P)"; case "$d/" in`,
  `  "$HOME/Library/Mobile Documents/"*|"$HOME/Library/CloudStorage/"*) echo "synced: $d";;`,
  `  "$HOME/Documents/"*|"$HOME/Desktop/"*) top="$(printf '%s' "\${d#"$HOME"/}" | cut -d/ -f1)";`,
  `    if xattr "$HOME/$top" 2>/dev/null | grep -q com.apple.icloud.desktop || [ -d "$HOME/Library/Mobile Documents/com~apple~CloudDocs/$top" ]; then echo "synced: $d"; else echo ok; fi;;`,
  `  *) echo ok;;`,
  `esac`,
].join("\n");

const q = (path: string) => `'${path.replace(/'/g, `'\\''`)}'`;

/** Copies each existing file into .hangar-backup/<stamp>/, keeping its folder structure. */
export function backupCommand(stamp: string, files: string[]): string {
  const dir = `.hangar-backup/${stamp}`;
  return files.map((f) => `mkdir -p ${q(`${dir}/${parentOf(f)}`)} && cp -p ${q(f)} ${q(`${dir}/${f}`)}`).join(" && ");
}

/**
 * Puts the backed-up files back and deletes the files the install created.
 * `restore` is false when nothing was backed up (nothing was overwritten).
 */
export function undoCommand(stamp: string, opts: { restore: boolean; created: string[] }): string {
  const steps: string[] = [];
  if (opts.created.length) steps.push(`rm -f ${opts.created.map(q).join(" ")}`);
  if (opts.restore) steps.push(`cp -Rp ${q(`.hangar-backup/${stamp}`)}/. .`);
  return steps.join(" && ");
}

const parentOf = (f: string) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : ".");

/** Shown to the user when the folder isn't empty or is synced, so they can decide. */
export const NOT_EMPTY_WARNING =
  "This folder already has files in it. Hangar is meant for a new, empty folder, so nothing you made gets mixed up or replaced.";
export const SYNCED_WARNING =
  "This folder is inside iCloud Drive (or another sync service). Sync can remove files from your Mac to save space and can break project files, so Claude Code projects work best outside it.";
export const SAFE_FOLDER_TIP = "For example: mkdir -p ~/Developer/my-project && cd ~/Developer/my-project, then start Claude Code there.";

/**
 * Prints .claude/hangar.json when it exists. Exits 0 either way: a plain `test -f … && cat …` exits 1 in a
 * new folder, and Claude then reports the check as an error.
 */
export const HANGAR_JSON_CHECK_SH = `if [ -f ${HANGAR_JSON} ]; then cat ${HANGAR_JSON}; fi`;

/** Steps 1-2 of every install: check the folder, decide whether this is an update. */
export function folderCheckSteps(): string {
  return `## Check the folder first (before writing anything)
Run these in one Bash call in this folder and read the output:
\`\`\`sh
pwd -P
${FOLDER_CHECK_SH}
${SYNC_CHECK_SH}
${HANGAR_JSON_CHECK_SH}
\`\`\`
- If ${HANGAR_JSON} exists, Hangar already set up this folder: this is an **update**. Skip the empty-folder check and follow "Updating a folder" below.
- Otherwise the folder must be empty apart from .git and .DS_Store (the second command prints nothing). If it printed anything, tell the user in plain words: "${NOT_EMPTY_WARNING}" Name a few of the files, suggest a new folder (${SAFE_FOLDER_TIP}), and ask whether to continue here anyway. Wait for their answer.
- If the sync check printed "synced:", tell the user: "${SYNCED_WARNING}" Suggest a folder outside it (${SAFE_FOLDER_TIP}) and ask whether to continue here anyway. Wait for their answer.
- If they say stop, stop. Write nothing.`;
}

/** Preview, back up, write, record and undo: the same for a new install and an update. */
export function writeSteps(): string {
  return `## Preview every file and ask
Before writing anything, show the user one list of every file you will write, with its size (each file from get_harness has a "size"), marked "new" or "replaces your file (backed up first)". For an update, also list files_to_remove as "removed (backed up first)".
Under the list, show the parts that can run code or widen access, and get an explicit yes:
- every hook command in .claude/settings.json
- every "allow" permission rule
- every MCP server's command, args and URL in .mcp.json
If the user declines any of them, leave those entries out.
If get_harness returns stranger_review, another person wrote parts of the harness (a Marketplace copy, or one combined from it): follow its steps in get_harness's instructions instead, asking about each hook, MCP server and allow rule on its own. One yes for the whole list is not enough.
For an existing .mcp.json or .claude/settings.json that Hangar didn't write, offer to merge instead of replace. Wait for a yes before writing.

## Back up anything you would overwrite or remove
If any file you will replace or remove already exists, copy each one into .hangar-backup/<stamp>/ first, keeping its folder structure. Get the stamp with \`date +%Y%m%d-%H%M%S\`. For example, for AGENTS.md and .claude/settings.json:
\`\`\`sh
${backupCommand("<stamp>", ["AGENTS.md", ".claude/settings.json"])}
\`\`\`
If the folder is a git repository, add the line .hangar-backup/ to .git/info/exclude so backups are never committed.

## Write the files
Write the approved files exactly as returned, at the paths given. Only write paths inside this folder; refuse any path that is absolute or contains "..". Do not otherwise change skills, subagents, settings or MCP configs.
${HANGAR_JSON} is one of the files: write it last, and set its "installed_at" to the current time from \`date -u +%Y-%m-%dT%H:%M:%SZ\`. It tells the next install in this folder that it's an update.

## Tell Hangar it's installed
Once every write has succeeded (including ${HANGAR_JSON}, the last file), call record_install with the harness_id and version from get_harness. Make it its own separate step after the writes have finished: never in the same batch of tool calls as a write, because a write in that batch can still fail or be blocked. Hangar uses it to show when the harness was installed and whether it changed since. Don't call it for a preview, if the user stopped, or if any write failed.

## Print the undo command
When you're done, print one command that undoes the install: it deletes the files that are new and copies the backups back. For example:
\`\`\`sh
${undoCommand("<stamp>", { restore: true, created: ["CLAUDE.md", ".mcp.json"] })}
\`\`\`
If nothing was backed up, the undo command only deletes the new files. Tell the user it's there if they change their mind.`;
}

/** The update flow, used when the folder already has .claude/hangar.json. */
export function updateSteps(): string {
  return `## Updating a folder
When ${HANGAR_JSON} exists, call get_harness with installed set to that file's full text (and id set to its harness_id, so a renamed harness is still found). The response has an "update" section.
- If update.same_harness is false, this folder has a different harness ("installed_name"). Ask the user whether to replace it with this one. Every file you replace is backed up first.
- Show the user update.summary: the parts that are new, changed and removed. If nothing changed, say it's already up to date and stop unless they want to reinstall.
- Then follow the same preview, backup, write, record_install and undo steps. Back up and then delete each file in update.files_to_remove (it belonged only to parts that were removed).
- AGENTS.md is rewritten on an update: keep the "## This project" section from the current AGENTS.md, and point out any other changes the user made by hand (they're in the backup).`;
}

/** Short version for get_harness's "instructions" field. The full flow is in the install-harness prompt. */
export function installInstructions(opts: { update: boolean; stranger?: { count: number } }): string[] {
  return [
    opts.update
      ? `This is an update: the folder already has ${HANGAR_JSON}. Show the user update.summary first (new, changed and removed parts) and ask before changing anything.`
      : `Before writing, check the folder: it should be empty apart from .git and .DS_Store (\`${FOLDER_CHECK_SH}\` prints nothing) and not inside iCloud Drive or another sync folder. If either check fails, warn the user in plain words and ask whether to continue. If ${HANGAR_JSON} exists, call get_harness again with installed set to its text: it's an update.`,
    ...(opts.stranger ? strangerReviewSteps(opts.stranger.count) : []),
    `Show every file you will write with its size, marked "new" or "replaces your file (backed up first)"${opts.update ? `, plus each file in update.files_to_remove` : ""}. ${opts.stranger ? "Hooks, MCP servers and allow rules: ask about each one on its own, as above (not one yes for the list). Leave every declined one out." : `Show every hook command, "allow" permission rule and MCP server command or URL, and get an explicit yes.`} Write nothing if the user says no or stops.`,
    `Copy every file you will overwrite or remove into .hangar-backup/<stamp>/ (stamp from \`date +%Y%m%d-%H%M%S\`), keeping folder structure, before writing.`,
    `Write each file at its path relative to this folder; refuse absolute paths or "..". Write ${HANGAR_JSON} last with "installed_at" set to \`date -u +%Y-%m-%dT%H:%M:%SZ\`.${opts.update ? " Then delete the files in update.files_to_remove." : ""}`,
    `Only after every write has succeeded (${HANGAR_JSON} included), call record_install with harness_id and version, as its own separate step: never in the same batch of tool calls as the writes. Not for a preview, not if the user stopped, and not if a write failed: it tells Hangar the harness is installed.`,
    `Print the undo command: rm the new files, then cp -Rp .hangar-backup/<stamp>/. . to put the backups back.`,
    `Tell the user which envVars to set (never ask them to paste secrets into chat) and to restart Claude Code in this folder.`,
  ];
}
