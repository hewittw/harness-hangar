import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { getSetupState } from "@/lib/server/setup";
import { setupCta, type SetupStep } from "@/lib/setup";

/** Where the signed-in user is in setup. Falls back to step 1 (the guide) if it can't be read. */
async function currentStep(): Promise<SetupStep> {
  const { userId } = await auth();
  if (!userId) return 1;
  try {
    return (await getSetupState(userId)).step;
  } catch (e) {
    console.error("signed-in ctas: setup state", e);
    return 1;
  }
}

const Arrow = () => (
  <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/**
 * The landing page's signed-in button: one primary action. Until setup is done it continues the
 * "Get set up" guide at the right step; after that it opens My harnesses.
 * The landing page shows it in two spots (hero and final call to action); both get the same button.
 */
export async function SignedInCtas({ variant }: { variant: "hero" | "final" }) {
  const { href, label } = setupCta(await currentStep());
  return (
    <Link href={href} className="ds-btn ds-btn-lg ds-btn-brand" data-cta={variant}>
      {label} <Arrow />
    </Link>
  );
}
