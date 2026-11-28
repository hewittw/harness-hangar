"use client";

import Image from "next/image";
import { useState } from "react";
import { initials } from "@/lib/marketplace/item";

/** The author's GitHub avatar (lazy), or their initials when there is none or it fails to load. */
export function Avatar({ author, handle, size = 24 }: { author: string; handle: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size };
  if (!handle || failed) {
    return (
      <span
        className="grid shrink-0 place-items-center rounded-full border border-hairline bg-sunken font-[family-name:var(--font-code)] font-semibold text-ink-2"
        style={{ ...box, fontSize: Math.round(size * 0.38) }}
        aria-hidden
      >
        {initials(author)}
      </span>
    );
  }
  return (
    <Image
      src={`https://github.com/${handle}.png`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className="shrink-0 rounded-full border border-hairline bg-sunken"
      style={box}
      onError={() => setFailed(true)}
    />
  );
}
