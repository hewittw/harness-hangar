import { SavesProvider } from "@/components/marketplace/saves";
import "./marketplace.css";

/** Marketplace pages share the hearts (saves) state and the Marketplace styles. */
export default function MarketplaceLayout({ children }: LayoutProps<"/marketplace">) {
  return <SavesProvider>{children}</SavesProvider>;
}
