/**
 * Claude Code changelog: download, parse and summarize.
 *
 * Everything here is plain TypeScript with no Next.js imports, so it runs in unit tests.
 * The cached server loader that the /news page uses lives in `./latest-changelog.ts`.
 *
 * Remote text is never turned into HTML. The parser returns plain data (strings, code
 * spans, links with checked https URLs) and React renders it as text.
 */

export const CHANGELOG_URL = "https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md";
/** The human-friendly page for the same file. */
export const CHANGELOG_PAGE_URL = "https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md";

/** How many versions the page shows by default. */
export const DEFAULT_RELEASE_LIMIT = 10;
/** Safety caps, so one odd or huge entry can't bloat the page. */
export const MAX_BULLETS_PER_RELEASE = 400;
export const MAX_BULLET_CHARS = 700;
const MAX_DEPTH = 3;

/** A piece of a bullet's text. */
export type Segment =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "link"; text: string; href: string };

export type Bullet = {
  /** The bullet's text, split into plain text, code, bold and link pieces. */
  segments: Segment[];
  /** The same text with all formatting removed (for searching and counting). */
  plain: string;
  /** Nested bullets under this one. */
  children: Bullet[];
};

export type Release = {
  /** Like "2.1.332". */
  version: string;
  /** "YYYY-MM-DD" if the heading carries a date; Claude Code's headings usually don't. */
  date: string | null;
  bullets: Bullet[];
};

/* ------------------------------------------------------------------ */
/* Inline text                                                         */
/* ------------------------------------------------------------------ */

/** Only https links survive; anything else (http, javascript:, relative) becomes plain text. */
export function safeHref(raw: string): string | null {
  const href = raw.trim().replace(/^<|>$/g, "");
  if (!/^https:\/\//i.test(href)) return null;
  try {
    const u = new URL(href);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Collapses whitespace and strips HTML comments. Tags stay as text; React escapes them. */
function tidy(s: string): string {
  return s.replace(/<!--[\s\S]*?(-->|$)/g, "").replace(/\s+/g, " ");
}

/** Strips light emphasis markers (`*word*`, `_word_`, `~~word~~`) but leaves snake_case and globs alone. */
function stripEmphasis(s: string): string {
  return s
    .replace(/~~(\S(?:[^~]*\S)?)~~/g, "$1")
    .replace(/(^|[\s(])\*(\S(?:[^*]*\S)?)\*(?=$|[\s).,;:!?])/g, "$1$2")
    .replace(/(^|[\s(])_(\S(?:[^_]*\S)?)_(?=$|[\s).,;:!?])/g, "$1$2");
}

const ISSUE_REF = /\b([\w.-]+\/[\w.-]+)#(\d+)\b/g;

/** Turns "owner/repo#123" into GitHub links inside a plain text run. */
function textWithIssueLinks(text: string, out: Segment[]) {
  let last = 0;
  for (const m of text.matchAll(ISSUE_REF)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ kind: "text", text: text.slice(last, i) });
    out.push({ kind: "link", text: m[0], href: `https://github.com/${m[1]}/issues/${m[2]}` });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
}

function pushText(text: string, out: Segment[]) {
  if (!text) return;
  // Bold, then links inside the remaining text.
  const re = /\*\*(.+?)\*\*|__(.+?)__/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) textWithIssueLinks(stripEmphasis(text.slice(last, i)), out);
    out.push({ kind: "strong", text: stripEmphasis(m[1] ?? m[2] ?? "") });
    last = i + m[0].length;
  }
  if (last < text.length) textWithIssueLinks(stripEmphasis(text.slice(last)), out);
}

/** Finds the end of a `[label](url)` link starting at `start` (which points at "["). */
function matchLink(s: string, start: number): { label: string; url: string; end: number } | null {
  let depth = 0;
  let i = start;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (c === "[") depth++;
    else if (c === "]") {
      depth--;
      if (depth === 0) break;
    }
  }
  if (depth !== 0 || s[i + 1] !== "(") return null;
  const label = s.slice(start + 1, i);
  let j = i + 2;
  let parens = 1;
  for (; j < s.length; j++) {
    if (s[j] === "(") parens++;
    else if (s[j] === ")") {
      parens--;
      if (parens === 0) break;
    }
  }
  if (parens !== 0) return null;
  // Drop an optional link title: [x](https://a "title")
  const url = s.slice(i + 2, j).trim().split(/\s+/)[0] ?? "";
  return { label, url, end: j + 1 };
}

const ESCAPE_BASE = 0xe000;
const ESCAPED = /[\ue000-\ue07f]/g;

/** Parses one line of inline markdown into safe segments. */
export function parseInline(input: string): Segment[] {
  const s = tidy(input).trim();
  const out: Segment[] = [];
  let buf = "";
  let i = 0;
  const flush = () => {
    pushText(buf, out);
    buf = "";
  };
  while (i < s.length) {
    const c = s[i];
    if (c === "\\" && i + 1 < s.length && /[\\`*_{}[\]()#+\-.!<>~|]/.test(s[i + 1])) {
      // Park escaped characters in the private-use area so emphasis stripping can't touch them.
      buf += String.fromCharCode(ESCAPE_BASE + s.charCodeAt(i + 1));
      i += 2;
      continue;
    }
    if (c === "`") {
      // A code span closes with the same number of backticks.
      let n = 1;
      while (s[i + n] === "`") n++;
      const fence = "`".repeat(n);
      const close = s.indexOf(fence, i + n);
      if (close !== -1) {
        flush();
        const code = s.slice(i + n, close).replace(/^ (.*) $/, "$1");
        out.push({ kind: "code", text: code });
        i = close + n;
        continue;
      }
      buf += fence;
      i += n;
      continue;
    }
    if (c === "!" && s[i + 1] === "[") {
      // Images: keep only the alt text.
      const m = matchLink(s, i + 1);
      if (m) {
        buf += m.label;
        i = m.end;
        continue;
      }
    }
    if (c === "[") {
      const m = matchLink(s, i);
      if (m) {
        flush();
        const label = plainText(parseInline(m.label)) || m.url;
        const href = safeHref(m.url);
        out.push(href ? { kind: "link", text: label, href } : { kind: "text", text: label });
        i = m.end;
        continue;
      }
    }
    if (c === "<") {
      const m = /^<(https?:\/\/[^\s>]+)>/i.exec(s.slice(i));
      if (m) {
        flush();
        const href = safeHref(m[1]);
        out.push(href ? { kind: "link", text: m[1], href } : { kind: "text", text: m[1] });
        i += m[0].length;
        continue;
      }
    }
    buf += c;
    i++;
  }
  flush();
  return mergeText(out).map((seg) => ({ ...seg, text: seg.text.replace(ESCAPED, (ch) => String.fromCharCode(ch.charCodeAt(0) - ESCAPE_BASE)) }));
}

function mergeText(segs: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const seg of segs) {
    if (seg.text === "") continue;
    const prev = out[out.length - 1];
    if (seg.kind === "text" && prev?.kind === "text") prev.text += seg.text;
    else out.push({ ...seg });
  }
  return out;
}

export function plainText(segs: Segment[]): string {
  return segs.map((s) => s.text).join("").replace(/\s+/g, " ").trim();
}

/** Cuts long text at a word boundary, keeping the segment structure. */
function truncateSegments(segs: Segment[], max: number): Segment[] {
  let used = 0;
  const out: Segment[] = [];
  for (const seg of segs) {
    if (used + seg.text.length <= max) {
      out.push(seg);
      used += seg.text.length;
      continue;
    }
    const room = Math.max(0, max - used);
    let cut = seg.text.slice(0, room);
    const space = cut.lastIndexOf(" ");
    if (space > room * 0.6) cut = cut.slice(0, space);
    if (seg.kind === "link") out.push({ kind: "text", text: cut.trimEnd() + "…" });
    else out.push({ ...seg, text: cut.trimEnd() + "…" });
    break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Blocks                                                              */
/* ------------------------------------------------------------------ */

const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const BULLET = /^(\s*)(?:[-*+]|\d{1,3}[.)])(?:\s+(.*)|$)/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const FENCE = /^\s*(```|~~~)/;
const VERSION = /\bv?(\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?)\b/;
const DATE = /\b(\d{4}-\d{2}-\d{2})\b/;

/** Expands tabs to 4 spaces so indentation compares fairly. */
const indentOf = (ws: string) => ws.replace(/\t/g, "    ").length;

/** Reads a version heading like "2.1.3", "[1.0.0] - 2025-01-02" or "v1.2.0 (2025-01-02)". */
export function parseVersionHeading(text: string): { version: string; date: string | null } | null {
  const clean = text.replace(/[[\]]/g, " ");
  const v = VERSION.exec(clean);
  if (!v) return null;
  const d = DATE.exec(clean);
  // A heading whose only "version" is part of a date isn't a release.
  if (d && d[1].includes(v[1])) return null;
  return { version: v[1], date: d ? d[1] : null };
}

type Draft = { indent: number; lines: string[]; children: Draft[] };

function finishBullets(drafts: Draft[], depth = 0): Bullet[] {
  const out: Bullet[] = [];
  for (const d of drafts) {
    const segments = truncateSegments(parseInline(d.lines.join(" ")), MAX_BULLET_CHARS);
    const plain = plainText(segments);
    const children = finishBullets(d.children, depth + 1);
    if (!plain && children.length === 0) continue;
    out.push({ segments, plain, children });
  }
  return out;
}

/**
 * Parses a Keep-a-Changelog-style markdown file into releases, newest first (file order).
 * Robust to nested bullets, `*` or numbered bullets, wrapped lines, code fences, HTML comments,
 * sub-headings ("### Added") and headings with or without dates.
 */
export function parseChangelog(markdown: string, limit = DEFAULT_RELEASE_LIMIT): Release[] {
  const lines = markdown.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const releases: Release[] = [];
  let release: (Release & { drafts: Draft[] }) | null = null;
  let releaseLevel = 0;
  let stack: Draft[] = [];
  let inFence = false;
  let inComment = false;
  let count = 0;
  let blankBefore = false;

  const close = () => {
    if (release) {
      releases.push({ version: release.version, date: release.date, bullets: finishBullets(release.drafts) });
    }
    release = null;
    stack = [];
  };

  const addDraft = (indent: number, text: string) => {
    if (!release || count >= MAX_BULLETS_PER_RELEASE) return;
    const draft: Draft = { indent, lines: [text], children: [] };
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    // Too deep: flatten to the deepest level we show.
    if (stack.length >= MAX_DEPTH) stack = stack.slice(0, MAX_DEPTH - 1);
    const parent = stack[stack.length - 1];
    (parent ? parent.children : release.drafts).push(draft);
    stack.push(draft);
    count++;
  };

  for (const line of lines) {
    if (inComment) {
      if (line.includes("-->")) inComment = false;
      continue;
    }
    if (/^\s*<!--/.test(line) && !line.includes("-->")) {
      inComment = true;
      continue;
    }
    if (FENCE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const h = HEADING.exec(line);
    if (h) {
      const level = h[1].length;
      const parsed = level >= 2 ? parseVersionHeading(h[2]) : null;
      if (parsed && (releaseLevel === 0 || level <= releaseLevel)) {
        close();
        if (releases.length >= limit) break;
        releaseLevel = level;
        release = { ...parsed, bullets: [], drafts: [] };
        count = 0;
        continue;
      }
      if (release && level > releaseLevel) {
        // "### Added" style sub-headings: start a fresh list, keep the release.
        stack = [];
        continue;
      }
      // Any other heading at or above the release level ends the current release.
      if (release && level <= releaseLevel) close();
      continue;
    }

    if (!release) continue;
    if (line.trim() === "") {
      blankBefore = true;
      continue;
    }
    const wasBlank = blankBefore;
    blankBefore = false;

    if (RULE.test(line)) continue;
    const b = BULLET.exec(line);
    if (b) {
      addDraft(indentOf(b[1]), b[2] ?? "");
      continue;
    }
    // A wrapped line continues the last bullet. After a blank line, an unindented
    // paragraph ends the list and becomes its own item.
    const top = stack[stack.length - 1];
    const indent = indentOf(/^\s*/.exec(line)?.[0] ?? "");
    if (top && !(wasBlank && indent <= top.indent)) top.lines.push(line.trim());
    else {
      stack = [];
      addDraft(0, line.trim());
    }
  }
  close();
  return releases.slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Summaries                                                           */
/* ------------------------------------------------------------------ */

export type ChangeKind = "new" | "improved" | "fixed" | "other";

/** Sorts a bullet into new / improved / fixed / other by its first word. */
export function changeKind(plain: string): ChangeKind {
  // Drop a platform prefix: "Linux: Fixed ...", "Remote Control: Fixed ...", "[VSCode] Added ...".
  const first = plain.replace(/^(?:\[[^\]]{1,30}\]\s*|[A-Za-z][\w -]{0,30}:\s+)/, "").toLowerCase();
  if (/^(added|add|new|introduced|introducing|launched|now supports?)\b/.test(first)) return "new";
  if (/^(fixed|fix|fixes|resolved)\b/.test(first)) return "fixed";
  if (/^(improved|improve|made|faster|reduced|updated|changed|enhanced|increased|optimi[sz]ed|better|renamed|moved|expanded)\b/.test(first))
    return "improved";
  return "other";
}

export type ReleaseCounts = Record<ChangeKind, number> & { total: number };

export function countChanges(release: Release): ReleaseCounts {
  const counts: ReleaseCounts = { new: 0, improved: 0, fixed: 0, other: 0, total: 0 };
  for (const b of release.bullets) {
    counts[changeKind(b.plain)]++;
    counts.total++;
  }
  return counts;
}

/**
 * The few bullets worth showing first: new things, then improvements, then whatever comes first.
 * Within each kind, bullets that `prefer` picks (for example, ones about a harness) come first.
 * Returns the highlights and the rest, both in their original order.
 */
export function splitHighlights(
  release: Release,
  max = 5,
  prefer: (b: Bullet) => boolean = () => false,
): { highlights: Bullet[]; rest: Bullet[] } {
  const rank = (b: Bullet) => ({ new: 0, improved: 1, other: 2, fixed: 3 })[changeKind(b.plain)] * 2 + (prefer(b) ? 0 : 1);
  const order = release.bullets.map((b, i) => ({ b, i })).sort((x, y) => rank(x.b) - rank(y.b) || x.i - y.i);
  const picked = new Set(order.slice(0, max).map((x) => x.i));
  return {
    highlights: release.bullets.filter((_, i) => picked.has(i)),
    rest: release.bullets.filter((_, i) => !picked.has(i)),
  };
}

/** GitHub's heading anchor for a version, like "2.1.332" → "21332". */
export function versionAnchor(version: string): string {
  return version.toLowerCase().replace(/[^a-z0-9 -]/g, "").replace(/ /g, "-");
}

/* ------------------------------------------------------------------ */
/* Download                                                            */
/* ------------------------------------------------------------------ */

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export type LoadOptions = {
  fetcher?: Fetcher;
  url?: string;
  limit?: number;
  /** Give up after this long, so a slow network can't hang the build. */
  timeoutMs?: number;
};

/**
 * Reads the response body only until it holds `limit + 1` version headings, then stops.
 * The full file is well over a megabyte; the latest ten versions are a small part of it.
 */
async function readEnough(res: Response, limit: number): Promise<string> {
  const body = res.body;
  if (!body || typeof body.getReader !== "function") return res.text();
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let headings = 0;
  let scanFrom = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    // Count headings in the newly complete lines only.
    const lastNl = text.lastIndexOf("\n");
    if (lastNl > scanFrom) {
      headings += (text.slice(scanFrom, lastNl).match(/(^|\n)##\s/g) ?? []).length;
      scanFrom = lastNl;
    }
    if (headings > limit + 1) {
      await reader.cancel().catch(() => {});
      return text;
    }
  }
  return text + decoder.decode();
}

/**
 * Downloads and parses the changelog. Returns `null` on any failure (offline, timeout,
 * non-200, empty or unparseable file), so callers can quietly leave the section out.
 */
export async function loadChangelog(opts: LoadOptions = {}): Promise<Release[] | null> {
  const { fetcher = fetch, url = CHANGELOG_URL, limit = DEFAULT_RELEASE_LIMIT, timeoutMs = 8000 } = opts;
  try {
    const res = await fetcher(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: "text/plain, text/markdown;q=0.9, */*;q=0.1" },
    });
    if (!res.ok) return null;
    const text = await readEnough(res, limit);
    const releases = parseChangelog(text, limit);
    return releases.length > 0 && releases.some((r) => r.bullets.length > 0) ? releases : null;
  } catch {
    return null;
  }
}
