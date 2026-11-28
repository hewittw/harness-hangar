import Link from "next/link";
import { Suspense } from "react";
import { Show, SignInButton } from "@clerk/nextjs";

const Arrow = () => (
  <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** The one next step on /demo: "Get set up" when signed in, "Sign in" (which also offers Sign up) when not. */
export function TryItButton() {
  return (
    <Suspense fallback={<div className="h-[52px] w-56" />}>
      <Show when="signed-in">
        <Link href="/welcome" className="ds-btn ds-btn-brand ds-btn-lg">
          Get set up <Arrow />
        </Link>
      </Show>
      <Show when="signed-out">
        <SignInButton mode="modal" forceRedirectUrl="/welcome" signUpForceRedirectUrl="/welcome">
          <button type="button" className="ds-btn ds-btn-brand ds-btn-lg">
            Sign in to try it <Arrow />
          </button>
        </SignInButton>
      </Show>
    </Suspense>
  );
}
