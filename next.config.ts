import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Marketplace author avatars: github.com/<owner>.png redirects to avatars.githubusercontent.com.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "github.com", pathname: "/*.png" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
    ],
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
