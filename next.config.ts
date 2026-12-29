import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `NEXT_DIST_DIR` lets a production build run beside a live `next dev` server
  // (which owns `.next`). Unset locally and on Vercel, so the default applies.
  distDir: process.env.NEXT_DIST_DIR?.trim() || ".next",
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: [
    "exceljs",
    "pdf-lib",
    "@prisma/client",
    "bcryptjs",
    "@aws-sdk/client-s3",
    "@vercel/blob",
  ],
  experimental: {
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
