import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHANGELOG_URL,
  changeKind,
  countChanges,
  loadChangelog,
  MAX_BULLET_CHARS,
  parseChangelog,
  parseInline,
  parseVersionHeading,
  safeHref,
  splitHighlights,
  versionAnchor,
  type Bullet,
  type Fetcher,
} from "./changelog";

const fixture = (name: string) => readFileSync(path.join(import.meta.dirname, "__fixtures__", name), "utf8");
const REAL = fixture("claude-code-changelog.md");
const QUIRKY = fixture("quirky-changelog.md");

/** Every link anywhere in a list of bullets. */
const allLinks = (bullets: Bullet[]): string[] =>
  bullets.flatMap((b) => [
    ...b.segments.flatMap((s) => (s.kind === "link" ? [s.href] : [])),
    ...allLinks(b.children),
  ]);

describe("parseChangelog on a real Claude Code excerpt", () => {
  const releases = parseChangelog(REAL);

  it("returns the latest 10 versions, newest first", () => {
    expect(releases).toHaveLength(10);
    expect(releases[0].version).toBe("2.1.332");
    expect(releases[1].version).toBe("2.1.331");
    expect(releases.map((r) => r.version)).not.toContain("2.1.321");
  });

  it("respects a custom limit", () => {
    expect(parseChangelog(REAL, 3).map((r) => r.version)).toEqual(["2.1.332", "2.1.331", "2.1.330"]);
  });

  it("reads each bullet, with code spans kept apart from the text", () => {
    const first = releases[0].bullets[0];
    expect(first.plain).toBe(
      "Added skills from MCP servers (beta). They show as server:skill in the / menu; other skills keep their names",
    );
    expect(first.segments).toContainEqual({ kind: "code", text: "server:skill" });
    expect(first.segments[0]).toEqual({ kind: "text", text: "Added skills from MCP servers (beta). They show as " });
    expect(releases[0].bullets).toHaveLength(6);
    expect(releases[0].date).toBeNull();
  });

  it("every release has bullets", () => {
    for (const r of releases) expect(r.bullets.length, r.version).toBeGreaterThan(0);
  });
});

describe("parseChangelog markdown quirks", () => {
  const releases = parseChangelog(QUIRKY);
  const byVersion = Object.fromEntries(releases.map((r) => [r.version, r]));

  it("finds versions in many heading styles and skips date-only headings", () => {
    expect(releases.map((r) => r.version)).toEqual(["3.0.0", "2.5.0", "2.4.1", "2.4.0"]);
    expect(byVersion["3.0.0"].date).toBe("2026-11-20");
    expect(byVersion["2.5.0"].date).toBe("2026-10-01");
    expect(byVersion["2.4.1"].bullets).toEqual([]);
  });

  it("ignores intro text, HTML comments and code fences", () => {
    const text = JSON.stringify(releases);
    expect(text).not.toContain("Intro paragraph");
    expect(text).not.toContain("hidden note");
    expect(text).not.toContain("inside a code fence");
    expect(releases.map((r) => r.version)).not.toContain("9.9.9");
  });

  it("joins wrapped lines and nests sub-bullets, flattening past three levels", () => {
    const [first] = byVersion["3.0.0"].bullets;
    expect(first.plain).toBe("Added bold support and inline code with a docs link that wraps onto a second line");
    expect(first.children).toHaveLength(1);
    const second = first.children[0];
    expect(second.plain).toBe("Nested bullet with code with ` backtick inside");
    expect(second.segments).toContainEqual({ kind: "code", text: "code with ` backtick" });
    // Third and fourth levels end up as siblings at the third level.
    expect(second.children.map((c) => c.plain)).toEqual(["Third level with a bad link", "Fourth level gets flattened"]);
    expect(second.children.every((c) => c.children.length === 0)).toBe(true);
  });

  it("keeps bold, links (with parentheses and titles) and autolinks as safe segments", () => {
    const [first, star] = byVersion["3.0.0"].bullets;
    expect(first.segments).toContainEqual({ kind: "strong", text: "bold" });
    expect(first.segments).toContainEqual({ kind: "link", text: "docs link", href: "https://docs.example.com/a_(b)" });
    expect(star.segments).toContainEqual({ kind: "link", text: "https://example.com/auto", href: "https://example.com/auto" });
    // Raw HTML stays as literal text; React escapes it when rendering.
    expect(star.plain).toContain("<b>raw html</b>");
  });

  it("drops unsafe links but keeps their words", () => {
    const links = allLinks(releases.flatMap((r) => r.bullets));
    expect(links.every((h) => h.startsWith("https://"))).toBe(true);
    expect(JSON.stringify(releases)).not.toContain("javascript:");
    const numbered = byVersion["3.0.0"].bullets[2];
    expect(numbered.plain).toBe("Numbered item with an http link plain");
    expect(numbered.segments.some((s) => s.kind === "link")).toBe(false);
  });

  it("leaves snake_case and globs alone, links issue refs, honors escapes and image alt text", () => {
    const [, , , snake, escaped] = byVersion["3.0.0"].bullets;
    expect(snake.plain).toContain("snake_case_names");
    expect(snake.segments).toContainEqual({ kind: "code", text: "temp_*" });
    expect(snake.segments).toContainEqual({
      kind: "link",
      text: "anthropics/claude-code#12345",
      href: "https://github.com/anthropics/claude-code/issues/12345",
    });
    expect(escaped.plain).toBe("Escaped *stars* and an image alt text");
  });

  it("keeps sub-heading sections in the same release and turns loose paragraphs into items", () => {
    const plains = byVersion["3.0.0"].bullets.map((b) => b.plain);
    expect(plains).toContain("Fixed a bug");
    expect(plains[plains.length - 1]).toBe("A loose paragraph after the list.");
  });

  it("handles tab indents, unclosed code spans, unclosed links and empty bullets", () => {
    expect(byVersion["2.5.0"].bullets.map((b) => b.plain)).toEqual(["Tab-indented bullet"]);
    expect(byVersion["2.4.0"].bullets.map((b) => b.plain)).toEqual([
      "Unclosed `code span stays as text",
      "Unclosed [link text](https://example.com",
      "Last bullet",
    ]);
  });

  it("returns nothing for empty or non-changelog input", () => {
    expect(parseChangelog("")).toEqual([]);
    expect(parseChangelog("<html><body>Not found</body></html>")).toEqual([]);
    expect(parseChangelog("# Title\n\nJust prose.")).toEqual([]);
  });

  it("caps very long bullets", () => {
    const long = "word ".repeat(400);
    const [r] = parseChangelog(`## 1.0.0\n\n- Added ${long}`);
    expect(r.bullets[0].plain.length).toBeLessThanOrEqual(MAX_BULLET_CHARS + 1);
    expect(r.bullets[0].plain.endsWith("…")).toBe(true);
  });

  it("handles CRLF line endings", () => {
    const [r] = parseChangelog("## 1.2.3\r\n\r\n- Added one\r\n- Fixed two\r\n");
    expect(r.bullets.map((b) => b.plain)).toEqual(["Added one", "Fixed two"]);
  });
});

describe("helpers", () => {
  it("safeHref only lets https through", () => {
    expect(safeHref("https://a.example/x")).toBe("https://a.example/x");
    expect(safeHref("<https://a.example>")).toBe("https://a.example/");
    expect(safeHref("http://a.example")).toBeNull();
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("/relative")).toBeNull();
    expect(safeHref("https://")).toBeNull();
  });

  it("parseInline merges adjacent text and handles double-backtick spans", () => {
    expect(parseInline("a ``b`c`` d")).toEqual([
      { kind: "text", text: "a " },
      { kind: "code", text: "b`c" },
      { kind: "text", text: " d" },
    ]);
  });

  it("parseVersionHeading", () => {
    expect(parseVersionHeading("2.1.332")).toEqual({ version: "2.1.332", date: null });
    expect(parseVersionHeading("[1.0.0-beta.2] - 2025-03-04")).toEqual({ version: "1.0.0-beta.2", date: "2025-03-04" });
    expect(parseVersionHeading("Unreleased")).toBeNull();
    expect(parseVersionHeading("2024-01-01")).toBeNull();
  });

  it("changeKind sorts by the first word, ignoring a platform prefix", () => {
    expect(changeKind("Added a thing")).toBe("new");
    expect(changeKind("Fixed a bug")).toBe("fixed");
    expect(changeKind("Linux: Fixed the diff")).toBe("fixed");
    expect(changeKind("Improved startup time")).toBe("improved");
    expect(changeKind("Self-hosted runner: Fixed git")).toBe("fixed");
    expect(changeKind("Remote Control: Fixed sessions")).toBe("fixed");
    expect(changeKind("[VSCode] Added /fork")).toBe("new");
    expect(changeKind("Removed an old flag")).toBe("other");
  });

  it("countChanges and splitHighlights put new things first", () => {
    const [r] = parseChangelog("## 1.0.0\n- Fixed a\n- Added b\n- Improved c\n- Fixed d\n- Added e\n- Removed f");
    expect(countChanges(r)).toEqual({ new: 2, improved: 1, fixed: 2, other: 1, total: 6 });
    const { highlights, rest } = splitHighlights(r, 3);
    expect(highlights.map((b) => b.plain)).toEqual(["Added b", "Improved c", "Added e"]);
    expect(rest.map((b) => b.plain)).toEqual(["Fixed a", "Fixed d", "Removed f"]);
  });

  it("splitHighlights puts preferred bullets first within each kind", () => {
    const [r] = parseChangelog("## 1.0.0\n- Added a\n- Added b\n- Added hook c\n- Fixed hook d");
    const { highlights } = splitHighlights(r, 2, (b) => b.plain.includes("hook"));
    // Order on the page stays the file order; the picks change.
    expect(highlights.map((b) => b.plain)).toEqual(["Added a", "Added hook c"]);
  });

  it("versionAnchor matches GitHub's heading ids", () => {
    expect(versionAnchor("2.1.332")).toBe("21332");
    expect(versionAnchor("1.0.0-beta.2")).toBe("100-beta2");
  });
});

describe("loadChangelog", () => {
  const ok: Fetcher = async () => new Response(REAL, { status: 200 });

  it("downloads from the Claude Code repo and parses", async () => {
    let asked = "";
    const releases = await loadChangelog({
      fetcher: async (url) => {
        asked = url;
        return new Response(REAL);
      },
    });
    expect(asked).toBe(CHANGELOG_URL);
    expect(releases?.map((r) => r.version).slice(0, 2)).toEqual(["2.1.332", "2.1.331"]);
  });

  it("stops reading once it has enough versions", async () => {
    let pulled = 0;
    const chunks = REAL.split(/(?=\n## )/);
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (pulled < chunks.length) controller.enqueue(new TextEncoder().encode(chunks[pulled++]));
        else controller.close();
      },
    });
    const releases = await loadChangelog({ fetcher: async () => new Response(stream), limit: 2 });
    expect(releases?.map((r) => r.version)).toEqual(["2.1.332", "2.1.331"]);
    expect(pulled).toBeLessThan(chunks.length);
  });

  it("returns null when the network fails", async () => {
    const offline: Fetcher = async () => {
      throw new TypeError("fetch failed");
    };
    expect(await loadChangelog({ fetcher: offline })).toBeNull();
  });

  it("returns null on a non-200 answer", async () => {
    expect(await loadChangelog({ fetcher: async () => new Response("Not found", { status: 404 }) })).toBeNull();
  });

  it("returns null when the file isn't a changelog", async () => {
    expect(await loadChangelog({ fetcher: async () => new Response("<html>rate limited</html>") })).toBeNull();
  });

  it("returns null when the server is too slow", async () => {
    const slow: Fetcher = (_url, init) =>
      new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
    expect(await loadChangelog({ fetcher: slow, timeoutMs: 20 })).toBeNull();
  });

  it("passes a working fetcher straight through", async () => {
    expect(await loadChangelog({ fetcher: ok, limit: 1 })).toHaveLength(1);
  });
});
