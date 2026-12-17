import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // SupportDesk v1 renders every authenticated page per request. Cache Components
  // (and the Partial Prefetching that depends on it) would require wrapping every
  // session read in <Suspense>; that complexity is deferred until the MVP is stable.
  cacheComponents: false,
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
