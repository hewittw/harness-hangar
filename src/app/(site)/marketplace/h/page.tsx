import { notFound } from "next/navigation";

/**
 * /marketplace/h on its own is not a page. It is also where the proxy (src/proxy.ts) rewrites a shared-harness link
 * that doesn't work: notFound() runs while this page is prerendered, so the response is a real 404 status
 * (a notFound() inside the streamed /marketplace/h/[slug] page could only send 200 with noindex).
 */
// Nothing to navigate to instantly here: it only ever renders the 404 (also skips dev's instant-navigation check).
export const instant = false;

export default function SharedHarnessIndex() {
  notFound();
}
