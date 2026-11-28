import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  FOLDER_CHECK_SH,
  HANGAR_JSON_CHECK_SH,
  SYNC_CHECK_SH,
  backupCommand,
  folderCheckSteps,
  installInstructions,
  undoCommand,
  updateSteps,
  writeSteps,
} from "./install-safety";
import { installHarnessPrompt } from "./prompts";

const root = realpathSync(mkdtempSync(join(tmpdir(), "hangar-safety-")));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Runs a snippet with sh in `cwd`, with HOME pointing at a fake home folder. */
function sh(script: string, cwd: string, home = root): string {
  try {
    return execFileSync("sh", ["-c", script], { cwd, env: { ...process.env, HOME: home }, encoding: "utf8" }).trim();
  } catch (e) {
    return String((e as { stdout?: string }).stdout ?? "").trim(); // grep -v exits 1 when it prints nothing
  }
}
const dir = (...p: string[]) => {
  const d = join(root, ...p);
  mkdirSync(d, { recursive: true });
  return d;
};

describe("folder check", () => {
  it("ignores .git and .DS_Store and prints everything else", () => {
    const d = dir("empty-ish");
    mkdirSync(join(d, ".git"));
    writeFileSync(join(d, ".DS_Store"), "");
    expect(sh(FOLDER_CHECK_SH, d)).toBe("");
    writeFileSync(join(d, "notes.txt"), "hi");
    mkdirSync(join(d, ".claude"));
    expect(sh(FOLDER_CHECK_SH, d).split("\n").sort()).toEqual([".claude", "notes.txt"]);
  });
});

describe("hangar.json check", () => {
  /** Runs a snippet and returns its exit code and output (sh() above swallows the exit code). */
  const run = (script: string, cwd: string) => {
    try {
      return { code: 0, out: execFileSync("sh", ["-c", script], { cwd, env: { ...process.env, HOME: root }, encoding: "utf8" }).trim() };
    } catch (e) {
      return { code: (e as { status?: number }).status ?? 1, out: String((e as { stdout?: string }).stdout ?? "").trim() };
    }
  };
  it("prints .claude/hangar.json when it exists and exits 0 when it doesn't", () => {
    const d = dir("hangar-json");
    expect(run(HANGAR_JSON_CHECK_SH, d)).toEqual({ code: 0, out: "" });
    mkdirSync(join(d, ".claude"));
    writeFileSync(join(d, ".claude", "hangar.json"), '{"harness_id":"x"}');
    expect(run(HANGAR_JSON_CHECK_SH, d)).toEqual({ code: 0, out: '{"harness_id":"x"}' });
  });
  it("the whole folder check exits 0 in a new, empty folder, so Claude doesn't report an error", () => {
    const block = folderCheckSteps().match(/```sh\n([\s\S]*?)```/)![1];
    expect(block).toContain(HANGAR_JSON_CHECK_SH);
    expect(block).not.toContain("test -f");
    expect(run(block, dir("fresh")).code).toBe(0);
  });
});

describe("sync check", () => {
  it("flags iCloud Drive and other sync folders", () => {
    expect(sh(SYNC_CHECK_SH, dir("Library", "Mobile Documents", "com~apple~CloudDocs", "proj"))).toMatch(/^synced: /);
    expect(sh(SYNC_CHECK_SH, dir("Library", "CloudStorage", "Dropbox", "proj"))).toMatch(/^synced: /);
  });
  it("flags ~/Documents only when Desktop & Documents sync is on", () => {
    const home = dir("home-off");
    const proj = dir("home-off", "Documents", "proj");
    expect(sh(SYNC_CHECK_SH, proj, home)).toBe("ok");
    dir("home-off", "Library", "Mobile Documents", "com~apple~CloudDocs", "Documents");
    expect(sh(SYNC_CHECK_SH, proj, home)).toBe(`synced: ${proj}`);
    expect(sh(SYNC_CHECK_SH, dir("home-off", "Desktop", "x"), home)).toBe("ok");
  });
  it("passes a normal folder", () => {
    expect(sh(SYNC_CHECK_SH, dir("Developer", "proj"))).toBe("ok");
  });
});

describe("backup and undo commands", () => {
  it("back up overwritten files, and undo puts them back and deletes new ones", () => {
    const d = dir("undo");
    mkdirSync(join(d, ".claude"));
    writeFileSync(join(d, "AGENTS.md"), "mine");
    writeFileSync(join(d, ".claude", "settings.json"), "{\"mine\":true}");
    writeFileSync(join(d, "it's.md"), "quote");
    sh(backupCommand("20261128-090000", ["AGENTS.md", ".claude/settings.json", "it's.md"]), d);
    expect(readFileSync(join(d, ".hangar-backup/20261128-090000/.claude/settings.json"), "utf8")).toBe("{\"mine\":true}");
    expect(readFileSync(join(d, ".hangar-backup/20261128-090000/it's.md"), "utf8")).toBe("quote");
    // The install overwrites two files and creates one.
    writeFileSync(join(d, "AGENTS.md"), "hangar");
    writeFileSync(join(d, ".claude", "settings.json"), "{}");
    writeFileSync(join(d, "CLAUDE.md"), "@AGENTS.md");
    sh(undoCommand("20261128-090000", { restore: true, created: ["CLAUDE.md"] }), d);
    expect(readFileSync(join(d, "AGENTS.md"), "utf8")).toBe("mine");
    expect(readFileSync(join(d, ".claude", "settings.json"), "utf8")).toBe("{\"mine\":true}");
    expect(existsSync(join(d, "CLAUDE.md"))).toBe(false);
  });
  it("only deletes new files when nothing was backed up", () => {
    expect(undoCommand("s", { restore: false, created: ["AGENTS.md"] })).toBe("rm -f 'AGENTS.md'");
  });
});

describe("install instructions", () => {
  const prompt = installHarnessPrompt("Web app");
  it("checks the folder is empty and not in iCloud, and asks when either fails", () => {
    const t = folderCheckSteps();
    expect(t).toContain("empty apart from .git and .DS_Store");
    expect(t).toContain("iCloud Drive");
    expect(t).toContain("com.apple.icloud.desktop");
    expect(t).toContain("~/Library/Mobile Documents".replace("~", "$HOME"));
    expect(t).toContain("ask whether to continue here anyway");
    expect(t).toContain("If they say stop, stop. Write nothing.");
  });
  it("previews every file with its size and asks for a yes", () => {
    const t = writeSteps();
    expect(t).toContain("every file you will write, with its size");
    expect(t).toContain("Wait for a yes before writing");
    expect(t).toContain("every hook command");
  });
  it("backs up overwritten files to .hangar-backup/<stamp>/ and prints the undo command", () => {
    const t = writeSteps();
    expect(t).toContain(".hangar-backup/<stamp>/");
    expect(t).toContain("date +%Y%m%d-%H%M%S");
    expect(t).toContain("print one command that undoes the install");
    expect(t).toContain("cp -Rp '.hangar-backup/<stamp>'/. .");
  });
  it("writes .claude/hangar.json with the install time", () => {
    expect(writeSteps()).toContain(".claude/hangar.json is one of the files");
    expect(writeSteps()).toContain("date -u +%Y-%m-%dT%H:%M:%SZ");
  });
  it("treats a folder with .claude/hangar.json as an update and shows what changed first", () => {
    const t = updateSteps();
    expect(t).toContain("call get_harness with installed set to that file's full text");
    expect(t).toContain("update.summary");
    expect(t).toContain("files_to_remove");
    expect(t).toContain('keep the "## This project" section');
  });
  it("records the install only after writing, never for a preview", () => {
    const t = writeSteps();
    expect(t).toContain("Once every write has succeeded");
    expect(t).toContain("call record_install with the harness_id and version");
    expect(t).toContain("its own separate step");
    expect(t).toContain("never in the same batch of tool calls as a write");
    expect(t).toContain("if any write failed");
    expect(updateSteps()).toContain("record_install");
    const short = installInstructions({ update: false }).join("\n");
    expect(short).toContain("call record_install");
    expect(short).toContain("Not for a preview");
    expect(short).toContain("Only after every write has succeeded");
    expect(short).toContain("never in the same batch of tool calls as the writes");
    expect(short.indexOf("Write each file")).toBeLessThan(short.indexOf("record_install"));
  });
  it("points to the one-at-a-time review when the harness came from another person", () => {
    expect(writeSteps()).toContain("If get_harness returns stranger_review");
    expect(writeSteps()).toContain("One yes for the whole list is not enough");
  });
  it("puts every step in the install-harness prompt, in order", () => {
    const order = ["Check the folder first", "Get the harness", "Preview every file", "Back up", "Write the files", "Tell Hangar it's installed", "Print the undo command", "Finish", "Updating a folder"];
    const at = order.map((h) => prompt.indexOf(`## ${h}`));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(prompt).toContain('get_harness with name "Web app"');
  });
  it("gives get_harness a short version for new installs and updates", () => {
    const fresh = installInstructions({ update: false }).join("\n");
    expect(fresh).toContain("empty apart from .git and .DS_Store");
    expect(fresh).toContain("iCloud");
    expect(fresh).toContain(".hangar-backup/<stamp>/");
    expect(fresh).toContain("undo command");
    const upd = installInstructions({ update: true }).join("\n");
    expect(upd).toContain("update.summary");
    expect(upd).toContain("update.files_to_remove");
  });
});
