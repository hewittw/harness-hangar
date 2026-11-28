import { describe, expect, it } from "vitest";
import { demoVideoSource } from "./demo-video";

describe("demoVideoSource", () => {
  it("shows the placeholder when nothing is set", () => {
    expect(demoVideoSource({})).toEqual({ kind: "placeholder" });
  });

  it("embeds YouTube ids from youtube-nocookie.com", () => {
    const s = demoVideoSource({ youtubeId: "dQw4w9WgXcQ" });
    expect(s.kind).toBe("youtube");
    expect(s.kind === "youtube" && new URL(s.src).hostname).toBe("www.youtube-nocookie.com");
    expect(s.kind === "youtube" && s.src).toContain("/embed/dQw4w9WgXcQ");
  });

  it("ignores anything that isn't a YouTube id", () => {
    expect(demoVideoSource({ youtubeId: "https://youtu.be/dQw4w9WgXcQ" })).toEqual({ kind: "placeholder" });
    expect(demoVideoSource({ youtubeId: "abc\"><script>" })).toEqual({ kind: "placeholder" });
  });

  it("plays an mp4 with its poster", () => {
    expect(demoVideoSource({ mp4: "/demo.mp4", poster: "/demo.jpg" })).toEqual({ kind: "mp4", src: "/demo.mp4", poster: "/demo.jpg" });
    expect(demoVideoSource({ mp4: "/demo.mp4", poster: " " })).toEqual({ kind: "mp4", src: "/demo.mp4", poster: undefined });
  });

  it("prefers YouTube when both are set", () => {
    expect(demoVideoSource({ youtubeId: "dQw4w9WgXcQ", mp4: "/demo.mp4" }).kind).toBe("youtube");
  });
});
