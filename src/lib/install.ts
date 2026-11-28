import type { PartInput } from "./harness";

/**
 * Turns a harness's parts into the files a new Claude Code project needs.
 * Pure function: the MCP's get_harness returns this tree and Claude writes it.
 */

export type InstallFile = { path: string; content: string };
/** A file to write plus its size, so Claude can preview "AGENTS.md (2.1 KB)" before writing anything. */
export type SizedInstallFile = InstallFile & { bytes: number; size: string };
export type InstallTree = { files: SizedInstallFile[]; envVars: string[]; summary: string };

/** Where an install records what it wrote, so the next install in that folder knows it's an update. */
export const HANGAR_JSON = ".claude/hangar.json";

/**
 * The contents of .claude/hangar.json. `version` is the harness's updated_at when it was fetched.
 * `parts` maps every part's kind:name key to a short fingerprint of its content, so a later install
 * can say which parts were added, removed or changed. `files` lists every other file the install
 * wrote, so an update knows which files belonged only to removed parts.
 */
export type HangarJson = {
  harness_id: string;
  name: string;
  installed_at: string;
  version: string;
  parts: Record<string, string>;
  files: string[];
};

const PLACEHOLDER_G = /\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-[^}]*)?\}/g;

function agentsMd(name: string, description: string | undefined, rules: Extract<PartInput, { kind: "rule" }>[]): string {
  const out = [`# ${name}`, ""];
  if (description) out.push(description, "");
  out.push("<!-- Installed from Hangar. Rules are distilled: portable ideas, no project-specific paths. -->", "");
  const sections = new Map<string, string[]>();
  for (const r of rules) {
    const s = r.content.section?.trim() || "Rules";
    sections.set(s, [...(sections.get(s) ?? []), r.content.text.trim()]);
  }
  for (const [section, texts] of sections) {
    out.push(`## ${section}`, "", ...texts.map((t) => `- ${t.replace(/\n+/g, " ")}`), "");
  }
  return out.join("\n").trimEnd() + "\n";
}

/**
 * `harness.id` and `harness.updated_at` (both set for stored harnesses) add .claude/hangar.json.
 * Its installed_at is `opts.installedAt` (the MCP passes the time it sent the files); the install
 * instructions tell Claude to replace it with the time it actually writes the file.
 */
export function buildInstallTree(
  harness: { id?: string; updated_at?: string; name: string; description?: string | null; parts: PartInput[] },
  opts: { installedAt?: string } = {},
): InstallTree {
  const files: InstallFile[] = [];
  const by = <K extends PartInput["kind"]>(k: K) =>
    harness.parts.filter((p): p is Extract<PartInput, { kind: K }> => p.kind === k);

  const rules = by("rule");
  files.push({ path: "AGENTS.md", content: agentsMd(harness.name, harness.description ?? undefined, rules) });
  // Claude Code reads CLAUDE.md; importing AGENTS.md keeps one source of truth for other agents too.
  files.push({ path: "CLAUDE.md", content: "@AGENTS.md\n" });

  for (const s of by("skill")) {
    for (const f of s.content.files) files.push({ path: `.claude/skills/${s.name}/${f.path}`, content: f.content });
  }
  for (const a of by("agent")) files.push({ path: `.claude/agents/${a.name}.md`, content: a.content.content });

  const servers = by("mcp_server");
  if (servers.length) {
    const mcpServers = Object.fromEntries(servers.map((s) => [s.name, s.content.config]));
    files.push({ path: ".mcp.json", content: JSON.stringify({ mcpServers }, null, 2) + "\n" });
  }

  const perms = by("permission");
  const hooks = by("hook");
  if (perms.length || hooks.length) {
    const settings: Record<string, unknown> = {};
    if (perms.length) {
      const permissions: Record<string, string[]> = {};
      for (const effect of ["allow", "ask", "deny"] as const) {
        const rules = [...new Set(perms.filter((p) => p.content.effect === effect).map((p) => p.content.rule))];
        if (rules.length) permissions[effect] = rules;
      }
      settings.permissions = permissions;
    }
    if (hooks.length) {
      const byEvent: Record<string, { matcher?: string; hooks: unknown[] }[]> = {};
      for (const h of hooks) {
        const entry = { ...(h.content.matcher ? { matcher: h.content.matcher } : {}), hooks: h.content.hooks };
        (byEvent[h.content.event] ??= []).push(entry);
        for (const f of h.content.files ?? []) files.push({ path: `.claude/hooks/${f.path}`, content: f.content });
      }
      settings.hooks = byEvent;
    }
    files.push({ path: ".claude/settings.json", content: JSON.stringify(settings, null, 2) + "\n" });
  }

  // Env vars come only from config files. Skill and hook source code uses ${...} for its own purposes.
  const envVars = new Set<string>();
  for (const f of files) {
    if (f.path !== ".mcp.json" && f.path !== ".claude/settings.json") continue;
    for (const m of f.content.matchAll(PLACEHOLDER_G)) envVars.add(m[1]);
  }

  const count = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const summary =
    [
      [rules.length, "rule"],
      [by("skill").length, "skill"],
      [by("agent").length, "subagent"],
      [servers.length, "MCP server"],
      [perms.length, "permission"],
      [hooks.length, "hook"],
    ]
      .filter(([n]) => (n as number) > 0)
      .map(([n, w]) => count(n as number, w as string))
      .join(", ") || "empty";

  const written = dedupeByPath(files);
  if (harness.id && harness.updated_at) {
    const record: HangarJson = {
      harness_id: harness.id,
      name: harness.name,
      installed_at: opts.installedAt ?? harness.updated_at,
      version: harness.updated_at,
      parts: Object.fromEntries(harness.parts.map((p) => [`${p.kind}:${p.name}`, partFingerprint(p)])),
      files: written.map((f) => f.path),
    };
    written.push({ path: HANGAR_JSON, content: JSON.stringify(record, null, 2) + "\n" });
  }
  return { files: written.map(sized), envVars: [...envVars].sort(), summary };
}

const encoder = new TextEncoder();

function sized(f: InstallFile): SizedInstallFile {
  const bytes = encoder.encode(f.content).length;
  return { ...f, bytes, size: formatSize(bytes) };
}

/** "512 bytes", "2.1 KB", "1.4 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} ${bytes === 1 ? "byte" : "bytes"}`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

/** JSON with object keys sorted, so the same content always gives the same text. */
function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** A short fingerprint of a part's content (FNV-1a, 8 hex digits). Not for security: only to spot changes. */
export function partFingerprint(p: Pick<PartInput, "content">): string {
  const text = stableJson(p.content);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Hooks often share a script (e.g. a common rules file). Write each path once; the first version wins. */
function dedupeByPath(files: InstallFile[]): InstallFile[] {
  const seen = new Set<string>();
  return files.filter((f) => (seen.has(f.path) ? false : (seen.add(f.path), true)));
}
