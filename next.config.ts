import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Marketplace author avatars. github.com/<owner>.png redirects to avatars.githubusercontent.com; the optimizer
  // follows that redirect itself, so only the github.com URL shape needs allowing (no query strings).
  images: {
    remotePatterns: [{ protocol: "https", hostname: "github.com", pathname: "/*.png", search: "" }],
  },
  // Security headers on every response. No other site may frame Hangar (stops clickjacking on Share, Revoke and
  // Delete); browsers must not guess content types; other sites get only our origin as the referrer.
  // A full Content-Security-Policy is left for later: Clerk's scripts and frames need a careful allowlist.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  // About and the process notes were merged into one Project report for the final version.
  async redirects() {
    return [
      { source: "/about", destination: "/report", permanent: true },
      { source: "/process", destination: "/report", permanent: true },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
