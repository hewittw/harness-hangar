import { DemoAnimation } from "@/components/demo/demo-animation";
import { DEMO_CHAPTERS, DEMO_VIDEO, demoVideoSource } from "@/lib/demo-video";

/**
 * The video slot at the top of /demo: a 16:9 frame in a glow card, with the chapter list underneath.
 * What plays is set in src/lib/demo-video.ts. With nothing set, a short animated walkthrough shows instead.
 */
export function DemoVideo() {
  const source = demoVideoSource(DEMO_VIDEO);
  if (source.kind === "placeholder") return <DemoAnimation />;
  return (
    <section aria-labelledby="demo-video-title" className="ds-glow relative overflow-hidden !rounded-ds-xl p-2 sm:p-3">
      <h2 id="demo-video-title" className="sr-only">
        Demo video
      </h2>
      <div className="relative aspect-video w-full overflow-hidden rounded-ds-lg bg-[var(--code-bg)]">
        {source.kind === "youtube" && (
          <iframe
            src={source.src}
            title="Hangar demo video"
            className="absolute inset-0 h-full w-full border-0"
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        )}
        {source.kind === "mp4" && (
          <video controls preload="metadata" poster={source.poster} className="absolute inset-0 h-full w-full bg-black" aria-label="Hangar demo video">
            <source src={source.src} type="video/mp4" />
            Your browser can&apos;t play this video.{" "}
            <a href={source.src} className="underline">
              Download it
            </a>
            .
          </video>
        )}
      </div>

      <ol className="grid gap-x-4 gap-y-3 px-3 pb-3 pt-5 sm:grid-cols-5 sm:px-4 sm:pb-4" aria-label="Video chapters">
        {DEMO_CHAPTERS.map((c, i) => (
          <li key={c.title} className="flex gap-3 sm:flex-col sm:gap-1.5">
            <span className="flex shrink-0 items-center gap-2">
              <span
                className="grid h-6 w-6 place-items-center rounded-full font-[family-name:var(--font-code)] text-[11px] ds-mark"
                aria-hidden
              >
                {i + 1}
              </span>
              <span className="ds-mono w-9 text-ink-3 sm:w-auto">{c.time}</span>
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-ink">{c.title}</span>
              <span className="ds-small mt-0.5 block !text-[13.5px]">{c.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
