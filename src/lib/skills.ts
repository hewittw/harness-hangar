import type { PartInput } from "./harness";
import { scanPart } from "./scan";
import { plainFix } from "./parts";

/**
 * "Write a skill": the three fields a person fills in, and the SKILL.md they become.
 * Pure, shared by the editor (live preview, live scan) and the server action (validation, save).
 * A written skill is stored exactly like an uploaded one: { files: [{ path: "SKILL.md", content }] },
 * so install writes .claude/skills/<name>/SKILL.md.
 */

export type SkillFields = { name: string; description: string; instructions: string };
export type SkillField = keyof SkillFields;

export const SKILL_NAME_MAX = 64;
export const SKILL_DESCRIPTION_MAX = 1024;
export const SKILL_INSTRUCTIONS_MAX = 50_000;

/** Prefilled in "What should Claude do?" for a blank skill. */
export const INSTRUCTIONS_TEMPLATE = `## Steps

1. Describe the first thing Claude should do.
2. Then the next thing.
3. Say what a good result looks like.

## Avoid

- Anything Claude should not do.
`;

export const BLANK_SKILL: SkillFields = { name: "", description: "", instructions: INSTRUCTIONS_TEMPLATE };

const toAscii = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * The name as the person types it, converted to Claude's rules (lowercase letters, numbers, hyphens,
 * at most 64). A trailing hyphen is kept so typing "commit " then "m" gives "commit-m".
 */
export function typeSkillName(raw: string): string {
  return toAscii(raw).replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, SKILL_NAME_MAX);
}

/** The final skill name: like typeSkillName, without a trailing hyphen. */
export function normalizeSkillName(raw: string): string {
  return typeSkillName(raw).replace(/-+$/, "");
}

/** Where install puts the skill. */
export const skillPath = (name: string) => `.claude/skills/${normalizeSkillName(name) || "your-skill-name"}/SKILL.md`;

/** Descriptions are one line in the frontmatter. */
export const cleanDescription = (s: string) => s.replace(/\s+/g, " ").trim();
const cleanInstructions = (s: string) => s.replace(/\r\n?/g, "\n").replace(/^\n+/, "").trimEnd();

const YAML_KEYWORD = /^(?:true|false|yes|no|on|off|y|n|null|~)$/i;

/**
 * A YAML scalar for a frontmatter value: plain when that is unambiguous, otherwise double-quoted with escapes.
 * Quoting covers values that YAML would read as something else (booleans, numbers, dates, null),
 * or that contain characters with a meaning in YAML (": ", " #", a leading "-", quotes, brackets...).
 */
export function yamlString(value: string): string {
  const plainOk =
    value.length > 0 &&
    value === value.trim() &&
    !/^[-?:,[\]{}#&*!|>'"%@`]/.test(value) &&
    !/: |:$| #|\t/.test(value) &&
    !/[\u0000-\u001f\u007f\u2028\u2029\ufeff]/.test(value) &&
    !YAML_KEYWORD.test(value) &&
    !/^[-+.]?\d/.test(value) &&
    !/^\.(?:inf|nan)$/i.test(value);
  if (plainOk) return value;
  const escaped = value.replace(/[\\"\u0000-\u001f\u007f\u2028\u2029\ufeff]/g, (c) => {
    if (c === "\\") return "\\\\";
    if (c === '"') return '\\"';
    if (c === "\n") return "\\n";
    if (c === "\t") return "\\t";
    const code = c.charCodeAt(0);
    return code <= 0xff ? `\\x${code.toString(16).padStart(2, "0")}` : `\\u${code.toString(16).padStart(4, "0")}`;
  });
  return `"${escaped}"`;
}

/**
 * The SKILL.md for the three fields. `extraFrontmatter` keeps other frontmatter lines of an
 * existing skill (for example allowed-tools) when it is edited.
 */
export function skillMarkdown(fields: SkillFields, extraFrontmatter = ""): string {
  const name = normalizeSkillName(fields.name) || "your-skill-name";
  const extra = extraFrontmatter.replace(/\s+$/, "");
  const body = cleanInstructions(fields.instructions);
  return [
    "---",
    `name: ${yamlString(name)}`,
    `description: ${yamlString(cleanDescription(fields.description))}`,
    ...(extra ? [extra] : []),
    "---",
    "",
    body,
    "",
  ].join("\n");
}

export type SkillErrors = Partial<Record<SkillField, string>>;

/** What's missing or too long, in plain words, per field. Empty when the skill can be saved. */
export function validateSkill(fields: SkillFields): SkillErrors {
  const errors: SkillErrors = {};
  const name = normalizeSkillName(fields.name);
  if (!name) errors.name = "Give the skill a name, for example commit-message-style.";
  const description = cleanDescription(fields.description);
  if (!description) errors.description = "Say when Claude should use this skill. Claude reads this to decide.";
  else if (description.length > SKILL_DESCRIPTION_MAX)
    errors.description = `Keep this under ${SKILL_DESCRIPTION_MAX} characters (now ${description.length}).`;
  const instructions = cleanInstructions(fields.instructions);
  if (!instructions) errors.instructions = "Tell Claude what to do when it uses this skill.";
  else if (instructions.length > SKILL_INSTRUCTIONS_MAX)
    errors.instructions = `Keep this under ${SKILL_INSTRUCTIONS_MAX.toLocaleString("en-US")} characters (now ${instructions.length.toLocaleString("en-US")}).`;
  return errors;
}

/**
 * The stored part. `keep` carries what an edited skill had besides the three fields:
 * its other files (scripts, references) and other frontmatter lines.
 */
export function buildSkillPart(
  fields: SkillFields,
  keep: { files?: { path: string; content: string }[]; extraFrontmatter?: string } = {},
): Extract<PartInput, { kind: "skill" }> {
  const others = (keep.files ?? []).filter((f) => f.path !== "SKILL.md");
  return {
    kind: "skill",
    name: normalizeSkillName(fields.name),
    content: { files: [{ path: "SKILL.md", content: skillMarkdown(fields, keep.extraFrontmatter) }, ...others] },
  };
}

/* ---------------- parsing an existing SKILL.md (for Edit) ---------------- */

export type ParsedSkill = SkillFields & { extraFrontmatter: string };

function unquoteDouble(s: string): string {
  return s.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/g, (_, e: string) => {
    if (e.length > 1) return String.fromCodePoint(parseInt(e.slice(1), 16));
    return ({ n: "\n", t: "\t", r: "\r", "0": "\0", " ": " ", "/": "/", '"': '"', "\\": "\\" } as Record<string, string>)[e] ?? e;
  });
}

/** One frontmatter value: plain (possibly folded over lines), single- or double-quoted, or a | / > block. */
function scalar(first: string, more: string[]): string {
  const v = first.trim();
  const rest = more.map((l) => l.trim());
  if (/^[|>][-+]?$/.test(v)) {
    const lines = more.map((l) => l.replace(/^\s+/, ""));
    return v.startsWith("|") ? lines.join("\n").trim() : rest.filter(Boolean).join(" ").trim();
  }
  const joined = [v, ...rest].join(" ").trim();
  if (joined.startsWith('"') && joined.endsWith('"') && joined.length >= 2) return unquoteDouble(joined.slice(1, -1));
  if (joined.startsWith("'") && joined.endsWith("'") && joined.length >= 2) return joined.slice(1, -1).replace(/''/g, "'");
  return joined.replace(/\s+#.*$/, "");
}

/** Split a SKILL.md back into the three fields, keeping any other frontmatter lines as they were. */
export function parseSkillMarkdown(md: string): ParsedSkill {
  const text = md.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  if (lines[0]?.trim() !== "---") return { name: "", description: "", instructions: cleanInstructions(text), extraFrontmatter: "" };
  const end = lines.findIndex((l, i) => i > 0 && (l.trim() === "---" || l.trim() === "..."));
  if (end === -1) return { name: "", description: "", instructions: cleanInstructions(text), extraFrontmatter: "" };

  // Group frontmatter into top-level keys, each with its indented continuation lines.
  const entries: { key: string | null; first: string; more: string[]; raw: string[] }[] = [];
  for (const line of lines.slice(1, end)) {
    const m = /^([A-Za-z0-9_-]+):(?:\s(.*)|)$/.exec(line);
    if (m) entries.push({ key: m[1], first: m[2] ?? "", more: [], raw: [line] });
    else if (entries.length) {
      entries[entries.length - 1].more.push(line);
      entries[entries.length - 1].raw.push(line);
    } else entries.push({ key: null, first: "", more: [], raw: [line] });
  }
  const out: ParsedSkill = { name: "", description: "", instructions: "", extraFrontmatter: "" };
  const extra: string[] = [];
  for (const e of entries) {
    if (e.key === "name") out.name = scalar(e.first, e.more);
    else if (e.key === "description") out.description = scalar(e.first, e.more);
    else extra.push(...e.raw);
  }
  out.extraFrontmatter = extra.join("\n").replace(/\s+$/, "");
  out.instructions = cleanInstructions(lines.slice(end + 1).join("\n"));
  return out;
}

/* ---------------- leak scan, per field ---------------- */

export const FIELD_LABEL: Record<SkillField, string> = {
  name: "Name",
  description: "When should Claude use this?",
  instructions: "What should Claude do?",
};

export type SkillFinding = { field: SkillField; message: string };

const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");

/**
 * The same leak scan saves go through, run on each field so problems show next to the field
 * that has them. Messages say where and what, never the flagged value itself.
 */
export function scanSkillFields(fields: SkillFields): SkillFinding[] {
  const values: Record<SkillField, string> = {
    name: normalizeSkillName(fields.name),
    description: cleanDescription(fields.description),
    instructions: cleanInstructions(fields.instructions),
  };
  const out: SkillFinding[] = [];
  for (const field of ["name", "description", "instructions"] as const) {
    if (!values[field]) continue;
    const findings = scanPart({ kind: "skill", name: "x", content: { files: [{ path: "SKILL.md", content: values[field] }] } });
    for (const f of findings) {
      if (!f.where.startsWith("files/SKILL.md") || f.where.endsWith("(path)")) continue;
      const line = /line (\d+)$/.exec(f.where)?.[1];
      out.push({
        field,
        message: `${line ? `Line ${line}: t` : "T"}his looks like ${article(f.issue)} ${f.issue}. ${plainFix(f)}`,
      });
    }
  }
  return out;
}

/* ---------------- one-click examples ---------------- */

export const SKILL_EXAMPLES: { label: string; fields: SkillFields }[] = [
  {
    label: "Commit message style",
    fields: {
      name: "commit-message-style",
      description:
        "Use when writing a git commit message or when the user asks to commit changes. Writes short, clear commit messages in one consistent style.",
      instructions: `When you write a commit message:

1. Start with a summary line under 60 characters, written as a command: "Add search box", not "Added search box".
2. Leave one blank line after the summary.
3. In the body, say what changed and why, in plain sentences. Skip what the code already makes obvious.
4. If there is an issue number, end with "Closes #<number>".
5. Never put passwords, keys or personal details in a commit message.

Show the message to the user before you commit.
`,
    },
  },
  {
    label: "Code review checklist",
    fields: {
      name: "code-review-checklist",
      description:
        "Use when the user asks for a code review, or before saying a change is finished. Checks the change against a short checklist and reports problems, most important first.",
      instructions: `Review the change against this checklist:

- [ ] It does what was asked, and nothing unrelated.
- [ ] It handles empty, missing and unexpected input.
- [ ] Errors are caught and explained, not hidden.
- [ ] No passwords, keys or personal details are written into the code.
- [ ] Names say what things are. A new reader could follow it.
- [ ] There is a test for the new behavior, and the tests pass.

Then report:

1. Problems, most important first, each with the file and line.
2. One or two things that are done well.

Don't rewrite the code unless the user asks you to.
`,
    },
  },
  {
    label: "Explain like I'm new",
    fields: {
      name: "explain-like-im-new",
      description:
        "Use when the user is new to coding, says they are confused, or asks what something means. Explains code, errors and commands in plain words without jargon.",
      instructions: `When you explain something:

1. Start with a one-sentence answer.
2. Use everyday words. The first time you use a technical term, say what it means.
3. Give one small, concrete example.
4. Go one step at a time. Don't explain everything at once.
5. If there's an error, say what it means, why it happened and the one thing to try next.

End by asking if they'd like more detail on any part.
`,
    },
  },
];
