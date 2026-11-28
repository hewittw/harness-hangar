import { describe, expect, it } from "vitest";
import {
  BLANK_SKILL,
  SKILL_EXAMPLES,
  buildSkillPart,
  normalizeSkillName,
  parseSkillMarkdown,
  scanSkillFields,
  skillMarkdown,
  skillPath,
  typeSkillName,
  validateSkill,
  yamlString,
} from "./skills";
import { partInput } from "./harness";
import { buildInstallTree } from "./install";
import { scanPart } from "./scan";

describe("skill names", () => {
  it("converts to lowercase letters, numbers and hyphens", () => {
    expect(normalizeSkillName("Commit Message Style!")).toBe("commit-message-style");
    expect(normalizeSkillName("  --Café_au lait 2.0--  ")).toBe("cafe-au-lait-2-0");
    expect(normalizeSkillName("!!!")).toBe("");
  });

  it("keeps a trailing hyphen while typing so words can be separated", () => {
    expect(typeSkillName("Commit ")).toBe("commit-");
    expect(typeSkillName("Commit m")).toBe("commit-m");
    expect(typeSkillName(" leading")).toBe("leading");
  });

  it("caps names at 64 characters", () => {
    expect(normalizeSkillName("a".repeat(80))).toHaveLength(64);
    expect(normalizeSkillName(`${"a".repeat(63)}-b`)).toBe("a".repeat(63));
  });

  it("shows the folder install creates", () => {
    expect(skillPath("Explain like I'm new")).toBe(".claude/skills/explain-like-i-m-new/SKILL.md");
    expect(skillPath("")).toBe(".claude/skills/your-skill-name/SKILL.md");
  });
});

describe("yamlString", () => {
  it("leaves ordinary text plain", () => {
    expect(yamlString("Use when writing commit messages.")).toBe("Use when writing commit messages.");
    expect(yamlString("commit-message-style")).toBe("commit-message-style");
  });

  it("quotes text YAML would misread, and escapes quotes and backslashes", () => {
    expect(yamlString("Use when: the user asks")).toBe('"Use when: the user asks"');
    expect(yamlString("- starts with a dash")).toBe('"- starts with a dash"');
    expect(yamlString("ends with a colon:")).toBe('"ends with a colon:"');
    expect(yamlString("Say \"hi\" #1")).toBe('"Say \\"hi\\" #1"');
    expect(yamlString('C:\\path "x"')).toBe('C:\\path "x"'); // nothing ambiguous: stays plain
    expect(yamlString('"quoted" C:\\x')).toBe('"\\"quoted\\" C:\\\\x"');
    expect(yamlString("true")).toBe('"true"');
    expect(yamlString("null")).toBe('"null"');
    expect(yamlString("2026-11-27")).toBe('"2026-11-27"');
    expect(yamlString("123")).toBe('"123"');
    expect(yamlString("")).toBe('""');
    expect(yamlString("tab\there")).toBe('"tab\\there"');
  });
});

describe("skillMarkdown", () => {
  it("writes frontmatter and the instructions", () => {
    const md = skillMarkdown({ name: "Commit Style", description: "Use when committing.\nKeep it short.", instructions: "\n\nDo this.\n\n" });
    expect(md).toBe("---\nname: commit-style\ndescription: Use when committing. Keep it short.\n---\n\nDo this.\n");
  });

  it("keeps extra frontmatter lines of an edited skill", () => {
    const md = skillMarkdown({ name: "x", description: "d", instructions: "b" }, "allowed-tools: Read, Grep");
    expect(md).toBe("---\nname: x\ndescription: d\nallowed-tools: Read, Grep\n---\n\nb\n");
  });
});

describe("validateSkill", () => {
  it("accepts every example", () => {
    for (const e of SKILL_EXAMPLES) expect(validateSkill(e.fields)).toEqual({});
  });

  it("asks for each missing field in plain words", () => {
    const errors = validateSkill({ name: "!!", description: "  ", instructions: "\n" });
    expect(Object.keys(errors).sort()).toEqual(["description", "instructions", "name"]);
  });

  it("limits the description to 1024 characters", () => {
    expect(validateSkill({ name: "x", description: "a".repeat(1024), instructions: "b" })).toEqual({});
    expect(validateSkill({ name: "x", description: "a".repeat(1025), instructions: "b" }).description).toMatch(/under 1024 characters \(now 1025\)/);
  });

  it("the blank template still needs a name and a description", () => {
    expect(Object.keys(validateSkill(BLANK_SKILL)).sort()).toEqual(["description", "name"]);
  });
});

describe("parseSkillMarkdown", () => {
  it("round-trips what the editor writes, including tricky descriptions", () => {
    const descriptions = [
      "Use when: the user asks #1",
      'He said "hi" and C:\\x',
      "true",
      "- dash first",
      "Plain words, nothing special.",
    ];
    for (const description of descriptions) {
      const fields = { name: "my-skill", description, instructions: "# Title\n\n1. Step one.\n" };
      expect(parseSkillMarkdown(skillMarkdown(fields))).toEqual({ ...fields, instructions: "# Title\n\n1. Step one.", extraFrontmatter: "" });
    }
  });

  it("reads uploaded skills with other keys, block scalars and single quotes", () => {
    const md = [
      "---",
      "name: 'deploy'",
      "description: >",
      "  Use when deploying.",
      "  Checks first.",
      "allowed-tools:",
      "  - Bash",
      "---",
      "# Deploy",
      "",
      "Run it.",
    ].join("\n");
    expect(parseSkillMarkdown(md)).toEqual({
      name: "deploy",
      description: "Use when deploying. Checks first.",
      instructions: "# Deploy\n\nRun it.",
      extraFrontmatter: "allowed-tools:\n  - Bash",
    });
  });

  it("reads multi-line plain descriptions and Windows line endings", () => {
    const md = "---\r\nname: x\r\ndescription: one\r\n  two\r\n---\r\n\r\nBody\r\n";
    expect(parseSkillMarkdown(md)).toMatchObject({ name: "x", description: "one two", instructions: "Body" });
  });

  it("treats a file without frontmatter as all instructions", () => {
    expect(parseSkillMarkdown("# Just text\n")).toEqual({ name: "", description: "", instructions: "# Just text", extraFrontmatter: "" });
  });
});

describe("buildSkillPart", () => {
  it("has the same shape as an uploaded skill", () => {
    const part = buildSkillPart(SKILL_EXAMPLES[0].fields);
    expect(partInput.safeParse(part).success).toBe(true);
    expect(part.name).toBe("commit-message-style");
    expect(part.content.files.map((f) => f.path)).toEqual(["SKILL.md"]);
  });

  it("keeps the other files of an edited skill and replaces only SKILL.md", () => {
    const part = buildSkillPart(
      { name: "deploy", description: "d", instructions: "new" },
      { files: [{ path: "SKILL.md", content: "old" }, { path: "scripts/run.sh", content: "echo" }] },
    );
    expect(part.content.files).toEqual([
      { path: "SKILL.md", content: "---\nname: deploy\ndescription: d\n---\n\nnew\n" },
      { path: "scripts/run.sh", content: "echo" },
    ]);
  });

  it("installs as .claude/skills/<name>/SKILL.md with the right frontmatter", () => {
    const fields = { name: "Explain like I'm new", description: "Use when: the user is new.", instructions: "Use plain words." };
    const tree = buildInstallTree({ name: "My skills", parts: [buildSkillPart(fields)] });
    const file = tree.files.find((f) => f.path.startsWith(".claude/skills/"));
    expect(file?.path).toBe(".claude/skills/explain-like-i-m-new/SKILL.md");
    expect(file?.content).toBe('---\nname: explain-like-i-m-new\ndescription: "Use when: the user is new."\n---\n\nUse plain words.\n');
    expect(tree.summary).toBe("1 skill");
    expect(parseSkillMarkdown(file!.content)).toMatchObject({ name: "explain-like-i-m-new", description: "Use when: the user is new." });
  });

  it("every example passes the leak scan", () => {
    for (const e of SKILL_EXAMPLES) expect(scanPart(buildSkillPart(e.fields))).toEqual([]);
  });
});

describe("scanSkillFields", () => {
  it("points at the field and line, and never repeats the secret", () => {
    const secret = "sk-ant-" + "x".repeat(30);
    const email = "jane@realcompany.com";
    const findings = scanSkillFields({ name: "x", description: `Mail ${email}`, instructions: `Step one.\nUse ${secret}.` });
    expect(findings).toEqual([
      { field: "description", message: expect.stringMatching(/^This looks like an email address\. Remove it/) },
      { field: "instructions", message: expect.stringMatching(/^Line 2: this looks like an Anthropic API key\. Remove it\./) },
    ]);
    const all = findings.map((f) => f.message).join("\n");
    expect(all).not.toContain(secret);
    expect(all).not.toContain(email);
  });

  it("finds nothing in clean fields", () => {
    expect(scanSkillFields(SKILL_EXAMPLES[1].fields)).toEqual([]);
  });
});
