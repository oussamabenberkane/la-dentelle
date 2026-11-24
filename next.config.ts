import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hidden: the badge overlaps sticky mobile CTAs. Errors are still surfaced.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Vercel Blob public stores: https://<storeId>.public.blob.vercel-storage.com/...
    // (private blobs use `.private.` and are never rendered through next/image).
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com", pathname: "/**" }],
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
