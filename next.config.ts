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
  // Baseline hardening (QA_SECURITY). A full CSP needs a nonce design for Next inline scripts and
  // MapLibre workers: see docs/qa/REPORT.md. Geolocation stays allowed for the courier screen.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=(), payment=()" },
        ],
      },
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
