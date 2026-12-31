import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content Security Policy. Next.js injects inline bootstrap scripts, so
 * 'unsafe-inline' is required for scripts unless nonces are used.
 * PayPal origins are pre-allowed for the platform subscription checkout.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval'" : ""} https://www.paypal.com https://www.paypalobjects.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://www.paypalobjects.com",
  "font-src 'self' data:",
  "connect-src 'self' https://www.paypal.com https://www.sandbox.paypal.com",
  "frame-src 'self' https://www.paypal.com https://www.sandbox.paypal.com",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  isDev ? "" : "upgrade-insecure-requests",
]
  .filter(Boolean)
  .join("; ");

/**
 * Gym landing pages may be framed by this app only (live preview in the page editor),
 * and show their address on an embedded Google map.
 */
const siteCsp = csp
  .replace("frame-ancestors 'none'", "frame-ancestors 'self'")
  .replace("frame-src 'self'", "frame-src 'self' https://www.google.com");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Camera is needed by the QR check-in scanner (same origin only).
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // 90 is for the landing and sign-in photos.
  images: { qualities: [75, 90] },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"] },
    },
  },
  serverExternalPackages: ["ws", "@neondatabase/serverless", "nodemailer"],
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
  // Old address (before the rename to MBNFit) → new one.
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "atlasfit-ten.vercel.app" }],
        destination: "https://mbnfit.vercel.app/:path*",
        permanent: true,
      },
    ];
  },
  // Short public address of a gym (/<slug>), tried only when no app route matches.
  async rewrites() {
    return { beforeFiles: [], afterFiles: [], fallback: [{ source: "/:slug([a-zA-Z0-9-]{3,40})", destination: "/g/:slug" }] };
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Later entries override earlier ones for the same key.
      {
        source: "/g/:path*",
        headers: [
          { key: "Content-Security-Policy", value: siteCsp },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
