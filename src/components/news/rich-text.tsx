import type { Segment } from "@/lib/news/changelog";

/**
 * Renders parsed changelog text. Everything is a React text node or element, never raw HTML,
 * and links were already limited to https by the parser.
 */
export function RichText({ segments }: { segments: Segment[] }) {
  return (
    <>
      {segments.map((s, i) => {
        switch (s.kind) {
          case "code":
            return (
              <code
                key={i}
                className="rounded-[5px] border border-hairline bg-sunken px-1 py-px font-[family-name:var(--font-code)] text-[0.84em] text-ink [overflow-wrap:anywhere]"
              >
                {s.text}
              </code>
            );
          case "strong":
            return (
              <strong key={i} className="font-semibold text-ink">
                {s.text}
              </strong>
            );
          case "link":
            return (
              <a key={i} href={s.href} target="_blank" rel="noopener noreferrer nofollow" className="text-ink underline decoration-hairline-2 underline-offset-2 hover:decoration-accent [overflow-wrap:anywhere]">
                {s.text}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            );
          default:
            return <span key={i}>{s.text}</span>;
        }
      })}
    </>
  );
}
