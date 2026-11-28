/**
 * The video at the top of /demo. Leave it empty to show the short animated walkthrough instead
 * (src/components/demo/demo-animation.tsx). Setting either field below replaces the animation with the video.
 * Set `youtubeId` (the 11-character id from the YouTube URL) to embed it from youtube-nocookie.com,
 * or `mp4` (a URL, for example "/demo.mp4" in public/) to play it with the browser's own player.
 * `poster` is the still image shown before an mp4 starts. If both are set, YouTube wins.
 */
export const DEMO_VIDEO: { youtubeId?: string; mp4?: string; poster?: string } = {};

/** Chapters of the planned ~75-second video, shown under the frame. Update the times once it's recorded. */
export const DEMO_CHAPTERS: readonly { time: string; title: string; text: string }[] = [
  { time: "0:00", title: "The problem", text: "A new folder means plain Claude: no rules, no tools, no safety settings." },
  { time: "0:15", title: "Sign in", text: "Four basic harnesses are already waiting under My harnesses." },
  { time: "0:25", title: "Connect", text: "One command adds Hangar to Claude Code on your computer." },
  { time: "0:40", title: "Install", text: "In an empty folder, one command writes your whole setup." },
  { time: "1:00", title: "It works", text: "Claude follows your rules and blocks your .env file." },
];

export type DemoVideoSource =
  | { kind: "youtube"; src: string }
  | { kind: "mp4"; src: string; poster?: string }
  | { kind: "placeholder" }; // no video: the animated walkthrough shows

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** Decides what the video slot shows. An id that isn't a valid YouTube id is ignored rather than put in a URL. */
export function demoVideoSource(video: typeof DEMO_VIDEO = DEMO_VIDEO): DemoVideoSource {
  const id = video.youtubeId?.trim();
  if (id && YOUTUBE_ID.test(id)) {
    return { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1` };
  }
  const mp4 = video.mp4?.trim();
  if (mp4) return { kind: "mp4", src: mp4, poster: video.poster?.trim() || undefined };
  return { kind: "placeholder" };
}
