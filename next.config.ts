import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
