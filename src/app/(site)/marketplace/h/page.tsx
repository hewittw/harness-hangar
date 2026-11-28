import { notFound } from "next/navigation";

/**
 * /marketplace/h on its own is not a page. It is also where the proxy (src/proxy.ts) rewrites a shared-harness link
 * that doesn't work: notFound() runs while this page is prerendered, so the response is a real 404 status
 * (a notFound() inside the streamed /marketplace/h/[slug] page could only send 200 with noindex).
 */
export default function SharedHarnessIndex() {
  notFound();
}
