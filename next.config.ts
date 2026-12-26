import type { NextConfig } from "next";
import thumbnailPaths from "./src/lib/thumbnail-paths.json";

const nextConfig: NextConfig = {
  experimental: {
    agentUpgrade: "security",
  },
  images: {
    // Article thumbnail paths are stable; cache optimized variants for a month to reduce repeat-view transfers.
    minimumCacheTTL: 2_678_400,
    formats: ["image/avif", "image/webp"],
    maximumRedirects: 0,
    remotePatterns: Object.entries(thumbnailPaths).map(([hostname, prefix]) => ({
      protocol: "https" as const,
      hostname,
      port: "",
      pathname: prefix + (hostname === "cdn-images-1.medium.com" ? "*/**" : "**"),
      search: "",
    })),
  },
};

export default nextConfig;
