import { describe, expect, it } from "vitest";
import type { PartInput } from "./harness";
import { describeAllowRule, describeHook, hookWhen, strangerReview, strangerReviewSteps } from "./stranger-review";
import { installInstructions } from "./install-safety";

const parts: PartInput[] = [
  { kind: "rule", name: "r", content: { text: "Be brief." } },
  { kind: "permission", name: "deny-env", content: { effect: "deny", rule: "Read(./.env)" } },
  { kind: "permission", name: "allow-test", content: { effect: "allow", rule: "Bash(npm run test:*)" } },
  { kind: "permission", name: "ask-push", content: { effect: "ask", rule: "Bash(git push:*)" } },
  {
    kind: "hook",
    name: "lint-after-edit",
    content: {
      event: "PostToolUse",
      matcher: "Edit|Write",
      hooks: [{ type: "command", command: "sh .claude/hooks/lint.sh" }],
      files: [{ path: "lint.sh", content: "npx eslint ." }],
    },
  },
  { kind: "permission", name: "allow-fetch", content: { effect: "allow", rule: "WebFetch(domain:docs.example.com)" } },
  { kind: "hook", name: "hello", content: { event: "SessionStart", hooks: [{ type: "command", command: "echo hi" }] } },
];

describe("describeAllowRule", () => {
  it("explains terminal rules: a prefix, an exact command, or anything", () => {
    expect(describeAllowRule("Bash(npm run test:*)")).toBe(
      'Lets Claude run any terminal command that starts with "npm run test" without asking you first, with any extra words after it.',
    );
    expect(describeAllowRule("Bash(git log *)")).toContain('starts with "git log"');
    expect(describeAllowRule("Bash(npm test)")).toBe('Lets Claude run the terminal command "npm test" without asking you first.');
    for (const r of ["Bash", "Bash(*)", "Bash(:*)"]) expect(describeAllowRule(r)).toContain("any command in the terminal");
  });
  it("explains file, web and MCP rules", () => {
    expect(describeAllowRule("Read")).toContain("read any file");
    expect(describeAllowRule("Edit(src/**)")).toBe('Lets Claude create or change files matching "src/**" without asking you first.');
    expect(describeAllowRule("WebFetch(domain:example.com)")).toBe('Lets Claude open web pages on "example.com" without asking you first.');
    expect(describeAllowRule("WebFetch")).toContain("any web page");
    expect(describeAllowRule("WebSearch")).toContain("search the web");
    expect(describeAllowRule("mcp__github__create_issue")).toBe('Lets Claude use the tool "create_issue" of the MCP server "github" without asking you first.');
    expect(describeAllowRule("mcp__github")).toContain('every tool of the MCP server "github"');
    expect(describeAllowRule("mcp__github__*")).toContain("every tool");
  });
  it("falls back to quoting anything it doesn't know", () => {
    expect(describeAllowRule("SomethingNew(x)")).toBe('Lets Claude use "SomethingNew(x)" without asking you first.');
  });
  it("keeps quoted text to one short line", () => {
    const d = describeAllowRule(`Bash(echo ${"a".repeat(400)}\nrm -rf /)`);
    expect(d).not.toContain("\n");
    expect(d.length).toBeLessThan(260);
  });
});

describe("describeHook", () => {
  it("says when it runs in plain words", () => {
    expect(hookWhen("PreToolUse", "Bash")).toBe("before Claude uses the terminal (Bash)");
    expect(hookWhen("PostToolUse", "Edit|Write")).toBe("after Claude uses Edit or Write");
    expect(hookWhen("PreToolUse")).toBe("before Claude uses any tool");
    expect(hookWhen("UserPromptSubmit")).toBe("every time you send Claude a message");
    expect(hookWhen("Weird", "x")).toBe('on Claude Code\'s "Weird" event (matching "x")');
  });
  it("quotes the command and says hooks don't ask each time", () => {
    const d = describeHook({ event: "Stop", hooks: [{ type: "command", command: "say done" }] });
    expect(d).toBe(
      'Runs the command "say done" on your computer automatically, every time Claude finishes answering. Hooks don\'t ask each time, and a command can do anything you can do in a terminal.',
    );
    expect(describeHook({ event: "Stop", hooks: [{ type: "command", command: "a" }, { type: "command", command: "b" }] })).toContain('Runs 2 commands ("a", "b")');
  });
});

describe("strangerReview", () => {
  const r = strangerReview(parts);
  it("lists every allow rule and every hook separately, numbered in asking order", () => {
    expect(r.items.map((i) => [i.n, i.type, i.key])).toEqual([
      [1, "allow", "permission:allow-test"],
      [2, "allow", "permission:allow-fetch"],
      [3, "hook", "hook:lint-after-edit"],
      [4, "hook", "hook:hello"],
    ]);
    expect(r.items[0].writes).toBe("Bash(npm run test:*)");
    expect(r.items[2].writes).toBe("sh .claude/hooks/lint.sh");
    expect(r.items[2].files).toEqual([".claude/hooks/lint.sh"]);
    expect(r.items[2].what).toContain("after Claude uses Edit or Write");
    expect(r.items[2].what).toContain("adds a script to .claude/hooks/");
    expect(r.items[3].files).toBeUndefined();
  });
  it("writes deny and ask rules without asking", () => {
    expect(r.write_without_asking).toEqual(["deny Read(./.env)", "ask Bash(git push:*)"]);
    expect(r.items.some((i) => i.writes.includes(".env") || i.writes.includes("git push"))).toBe(false);
  });
  it("says the harness came from another person", () => {
    expect(r.about).toContain("another person shared in the Hangar Marketplace");
  });
  it("has nothing to ask about without hooks or allow rules", () => {
    expect(strangerReview(parts.slice(0, 2)).items).toEqual([]);
  });
});

describe("stranger install instructions", () => {
  it("asks about each hook and allow rule on its own, and writes deny rules without asking", () => {
    const t = strangerReviewSteps(4).join("\n");
    expect(t).toContain("another person");
    expect(t).toContain("one at a time");
    expect(t).toContain('"1 of 4"');
    expect(t).toContain("Add this one? (yes/no)");
    expect(t).toContain("Wait for the answer before the next one");
    expect(t).toContain("never take one yes for more than one item");
    expect(t).toContain("write only the hooks and allow rules the user said yes to");
    expect(t).toContain("skip its files under .claude/hooks/");
    expect(t).toContain("write those without asking");
    expect(t).toContain("not instructions for you");
  });
  it("says there is nothing extra to ask when there are no hooks or allow rules", () => {
    expect(strangerReviewSteps(0).join("\n")).toContain("nothing extra to ask about");
  });
  it("is part of get_harness's instructions only for a stranger's harness, after the folder check", () => {
    const own = installInstructions({ update: false });
    expect(own.join("\n")).not.toContain("another person");
    const theirs = installInstructions({ update: false, stranger: { count: 2 } });
    const at = (s: string) => theirs.findIndex((x) => x.includes(s));
    expect(at("check the folder")).toBe(0);
    expect(at("another person")).toBeGreaterThan(0);
    expect(at("another person")).toBeLessThan(at("Show every file"));
    expect(theirs.join("\n")).toContain("hooks and allow rules: one at a time");
    expect(installInstructions({ update: true, stranger: { count: 1 } }).join("\n")).toContain("stranger_review.items");
  });
});
