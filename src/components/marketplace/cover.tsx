import type { CatalogKind } from "@/lib/marketplace/catalog";
import { coverStyle } from "@/lib/marketplace/cover";
import { monogram } from "@/lib/marketplace/item";
import { CollectionGlyph, KindGlyph, hasCollectionGlyph } from "./glyphs";

/**
 * An item's generated cover: the slug's mesh gradient, the kind's glyph and a monogram.
 * Decorative (aria-hidden); the name and kind are always written out next to it.
 */
export function Cover({
  slug,
  name,
  kind,
  size = "card",
  className = "",
}: {
  slug: string;
  name: string;
  kind: CatalogKind;
  size?: "card" | "hero";
  className?: string;
}) {
  const hero = size === "hero";
  return (
    <div className={`mk-cover relative overflow-hidden ${className}`} aria-hidden>
      <div className="mk-cover-art absolute inset-0" style={coverStyle(slug)} />
      <span
        className={`mk-glass absolute grid place-items-center rounded-full text-white ${hero ? "left-5 top-5 h-11 w-11" : "left-3 top-3 h-8 w-8"}`}
      >
        <KindGlyph kind={kind} size={hero ? 20 : 15} />
      </span>
      <span
        className={`mk-monogram absolute inset-0 grid place-items-center font-[family-name:var(--font-display)] font-extrabold text-white ${hero ? "text-[clamp(64px,10vw,112px)]" : "text-[clamp(40px,7vw,64px)]"}`}
      >
        {monogram(name)}
      </span>
    </div>
  );
}

/** A collection's circle for the stories row: the collection id's gradient and its own icon (first letter if it has none). */
export function StoryArt({ id, label }: { id: string; label: string }) {
  return (
    <span className="relative block h-full w-full overflow-hidden rounded-full" aria-hidden>
      <span className="absolute inset-0" style={coverStyle(`collection:${id}`)} />
      <span className="mk-monogram absolute inset-0 grid place-items-center font-[family-name:var(--font-display)] text-[22px] font-extrabold text-white">
        {hasCollectionGlyph(id) ? <CollectionGlyph id={id} className="mk-story-glyph" /> : label.trim()[0]?.toUpperCase()}
      </span>
    </span>
  );
}
