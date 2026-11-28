/**
 * Generated cover art: a mesh gradient built only from CSS, seeded by the slug so each item always gets the
 * same cover. Colors are the palette variables (--g1 to --g5), so covers follow the palette the visitor picks.
 * No images, nothing to download.
 */

/** FNV-1a: a small, stable 32-bit string hash. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a tiny seeded random number generator (0 <= n < 1). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const G = ["var(--g1)", "var(--g2)", "var(--g3)", "var(--g4)", "var(--g5)"];

export type CoverStyle = {
  backgroundColor: string;
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition: string;
};

/** Texture overlays; each slug gets one, very faint. */
const TEXTURES: ((r: () => number) => { image: string; size: string })[] = [
  // Rings around a point
  (r) => ({
    image: `repeating-radial-gradient(circle at ${pct(r())} ${pct(r())}, rgb(255 255 255 / 0.13) 0 1px, transparent 1px 15px)`,
    size: "100% 100%",
  }),
  // Dot grid
  () => ({ image: "radial-gradient(rgb(255 255 255 / 0.22) 1px, transparent 1.6px)", size: "14px 14px" }),
  // Diagonal lines
  (r) => ({
    image: `repeating-linear-gradient(${Math.round(r() * 180)}deg, rgb(255 255 255 / 0.1) 0 1px, transparent 1px 11px)`,
    size: "100% 100%",
  }),
  // Plain
  () => ({ image: "linear-gradient(transparent, transparent)", size: "100% 100%" }),
];

const pct = (n: number) => `${Math.round(n * 100)}%`;

export function coverStyle(seed: string): CoverStyle {
  const r = seeded(hashString(seed));
  const pick = () => G[Math.floor(r() * G.length)];
  const base = Math.floor(r() * G.length);
  const angle = Math.round(r() * 360);
  const texture = TEXTURES[Math.floor(r() * TEXTURES.length)](r);
  const blobs = Array.from({ length: 4 }, () => {
    const size = 38 + Math.round(r() * 30);
    return `radial-gradient(at ${pct(r())} ${pct(r())}, ${pick()} 0, transparent ${size}%)`;
  });
  // A soft shade at the bottom keeps the white glyph and monogram readable on light palettes.
  const shade = "linear-gradient(180deg, transparent 45%, rgb(10 18 38 / 0.28))";
  const layers = [texture.image, shade, ...blobs, `linear-gradient(${angle}deg, ${G[base]}, ${G[(base + 2) % G.length]})`];
  const sizes = [texture.size, ...layers.slice(1).map(() => "100% 100%")];
  return {
    backgroundColor: G[(base + 1) % G.length],
    backgroundImage: layers.join(", "),
    backgroundSize: sizes.join(", "),
    backgroundPosition: layers.map(() => "0 0").join(", "),
  };
}
