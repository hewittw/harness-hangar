"use client";

import { UserButton } from "@clerk/nextjs";

/** A small plug icon for the menu item, drawn like the other line icons (1.7 stroke, currentColor). */
function PlugIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 2v5M15 2v5" />
      <path d="M6 7h12v4a6 6 0 0 1-12 0V7Z" />
      <path d="M12 17v5" />
    </svg>
  );
}

/**
 * The avatar menu. "Connect Claude Code" sits first so the Connect page (connect command and tokens) can always be
 * reached after setup, then Clerk's own Manage account and Sign out.
 */
export function AccountButton() {
  return (
    <UserButton>
      <UserButton.MenuItems>
        <UserButton.Link label="Connect Claude Code" labelIcon={<PlugIcon />} href="/connect" />
        <UserButton.Action label="manageAccount" />
        <UserButton.Action label="signOut" />
      </UserButton.MenuItems>
    </UserButton>
  );
}
