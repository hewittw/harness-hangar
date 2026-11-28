import Link from "next/link";
import { Suspense } from "react";
import { userDb } from "@/lib/server/user-db";
import { starterCards } from "@/lib/starters/cards";
import { StarterPicker } from "@/components/starters/starter-picker";
import { ensureSeeded } from "@/lib/server/seed";
import { listHarnesses } from "@/lib/server/store";

export const metadata = { title: "Starter packs · Hangar" };

export default function StartersPage() {
  return (
    <main className="mx-auto max-w-[1240px] px-5 pb-24 pt-32 sm:px-8 sm:pb-28">
      <Link href="/library" className="ds-label no-underline hover:text-ink">
        ← My harnesses
      </Link>
      <h1 className="ds-h1 mt-5">Starter packs</h1>
      <p className="ds-lead mt-4 max-w-[60ch] !text-[clamp(17px,1.8vw,21px)]">
        Ready-made sets of harnesses for different kinds of work. Each pack adds three harnesses you can open, rename,
        combine and install like your own. A check marks the harnesses you already have; loading a pack skips them.
      </p>
      <Suspense fallback={<div className="mt-12 h-96 animate-pulse rounded-ds-lg bg-sunken" />}>
        <Picker />
      </Suspense>
    </main>
  );
}

async function Picker() {
  const { db, userId } = await userDb(); // signed-in only; sends visitors to sign-in
  await ensureSeeded(userId);
  const have = (await listHarnesses(userId, db).catch(() => [])).map((h) => h.name);
  return (
    <div className="mt-12">
      <StarterPicker packs={starterCards()} have={have} />
    </div>
  );
}
