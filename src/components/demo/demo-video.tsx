import { Wordmark } from "@/components/wordmark";
import { DEMO_CHAPTERS, DEMO_VIDEO, demoVideoSource } from "@/lib/demo-video";

/**
 * The video slot at the top of /demo: a 16:9 frame in a glow card, with the chapter list underneath.
 * What plays is set in src/lib/demo-video.ts; with nothing set it shows a "coming soon" placeholder.
 */
export function DemoVideo() {
  const source = demoVideoSource(DEMO_VIDEO);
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
        {source.kind === "placeholder" && <Placeholder />}
      </div>

      <ol className="grid gap-x-4 gap-y-3 px-3 pb-3 pt-5 sm:grid-cols-5 sm:px-4 sm:pb-4" aria-label="Video chapters">
        {DEMO_CHAPTERS.map((c, i) => (
          <li key={c.title} className="flex gap-3 sm:flex-col sm:gap-1.5">
            <span className="flex shrink-0 items-center gap-2">
              <span
                className="grid h-6 w-6 place-items-center rounded-full font-[family-name:var(--font-code)] text-[11px] text-[var(--on-brand)]"
                style={{ background: "var(--brand-strong)" }}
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

/** Shown until a video is configured: the Hangar mark, "coming soon", and a hint of the run time. */
function Placeholder() {
  return (
    <div className="absolute inset-0 grid place-items-center text-center text-white">
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-[70px]"
        style={{ background: "var(--brand)" }}
        aria-hidden
      />
      <div className="ds-stars !opacity-40" aria-hidden />
      <div className="relative flex flex-col items-center px-6">
        <span className="grid h-14 w-14 place-items-center rounded-full border border-white/15 bg-white/5 sm:h-20 sm:w-20 [&_svg]:h-7 [&_svg]:w-7 sm:[&_svg]:h-10 sm:[&_svg]:w-10">
          <Wordmark showText={false} />
        </span>
        <p className="ds-caps mt-4 text-[16px] sm:mt-6 sm:text-[26px]">Demo video coming soon</p>
        <p className="mt-1.5 text-[13px] text-white/85 sm:mt-2 sm:text-[16px]">About 75 seconds, from a plain folder to your own setup.</p>
      </div>
    </div>
  );
}
