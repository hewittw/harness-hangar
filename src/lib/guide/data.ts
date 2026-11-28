import type { StoredPart } from "../harness";
import type { MarketplaceItem } from "../marketplace/item";
import { parseSkillMarkdown } from "../skills";

/**
 * How the AI guide shows Hangar data to the model. Everything that comes from a harness or the
 * Marketplace is untrusted: someone else may have written it (a starter, a marketplace author,
 * a pasted skill). So it is:
 *   - capped in size (each field and each whole block),
 *   - serialized as JSON lines (so text can't pose as structure),
 *   - wrapped in a clearly delimited <hangar_data> block that the system prompt says is data only.
 * Pure and client-safe; unit-tested in data.test.ts.
 */

export const DATA_TAG = "hangar_data";

/** Upper bound for one tool result sent to the model, in characters. */
export const MAX_BLOCK_CHARS = 12_000;

/** Shorten to `max` characters on one line. */
export function clip(s: string | null | undefined, max: number): string {
  const one = (s ?? "").replace(/\s+/g, " ").trim();
  return one.length <= max ? one : `${one.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

/** Breaks anything that looks like our own delimiter, so data can't close its block early. */
function neutralize(s: string): string {
  return s.replace(/<\s*\/?\s*hangar_data/gi, "[hangar-data");
}

/**
 * One delimited data block. `source` says where the data came from. Lines are added until the block
 * would pass `max` characters; the rest is summarized as a count, so the model knows it's partial.
 */
export function dataBlock(source: string, lines: string[], max = MAX_BLOCK_CHARS): string {
  const head = `<${DATA_TAG} source="${source}">`;
  const tail = `</${DATA_TAG}>`;
  const out: string[] = [];
  let used = head.length + tail.length + 2;
  let dropped = 0;
  for (const line of lines) {
    const safe = neutralize(line);
    if (used + safe.length + 1 > max) {
      dropped++;
      continue;
    }
    out.push(safe);
    used += safe.length + 1;
  }
  if (dropped) out.push(JSON.stringify({ note: `${dropped} more not shown (too long)` }));
  return [head, ...out, tail].join("\n");
}

/** One plain line about what a part does, for the model. Never the whole content. */
export function aboutPart(p: StoredPart): string {
  switch (p.kind) {
    case "rule":
      return clip(p.content.text, 240);
    case "permission":
      return clip(`${p.content.effect} ${p.content.rule}`, 160);
    case "skill": {
      const md = p.content.files.find((f) => f.path === "SKILL.md")?.content ?? "";
      return clip(parseSkillMarkdown(md).description, 240);
    }
    case "agent": {
      const parsed = parseSkillMarkdown(p.content.content);
      return clip(parsed.description || parsed.instructions, 240);
    }
    case "mcp_server": {
      const c = p.content.config as { command?: unknown; url?: unknown; type?: unknown };
      const how = typeof c.url === "string" ? "remote server" : typeof c.command === "string" ? `runs ${c.command}` : "server";
      return clip(`MCP tool (${how})`, 80);
    }
    case "hook":
      return clip(`runs on ${p.content.event}${p.content.matcher ? ` for ${p.content.matcher}` : ""}`, 120);
  }
}

/** A short title a person can read in the proposal checklist. */
export function partTitle(p: StoredPart): string {
  if (p.kind === "rule") return clip(p.content.text, 140);
  if (p.kind === "permission") return clip(`${p.content.effect} ${p.content.rule}`, 140);
  if (p.kind === "hook") return clip(`${p.name} · ${p.content.event}`, 140);
  return clip(p.name, 140);
}

/** One Marketplace item as the model sees it. */
export function marketplaceLine(item: MarketplaceItem): string {
  return JSON.stringify({
    slug: item.slug,
    name: clip(item.name, 80),
    kind: item.kind,
    tagline: clip(item.tagline, 160),
    about: clip(item.description, 240),
    tags: item.tags.slice(0, 6),
    official: item.official,
  });
}
