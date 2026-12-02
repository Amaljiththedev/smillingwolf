import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/*
  Security headers on every response.

  The Content Security Policy only lets the page load code from this app,
  and talk to https services (map tiles, aerial imagery, WordPress media).
  Inline scripts and styles are allowed because Next.js and the blocks use
  them; tightening that needs per-request nonces, which is a later step.
  Development adds what hot reloading and the local WordPress (http) need.
*/
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  `img-src 'self' data: blob: https:${dev ? " http://localhost" : ""}`,
  "font-src 'self' data: https://fonts.gstatic.com",
  /* data: lets the map load SVG plans it has drawn to PNG (no network involved). */
  `connect-src 'self' data: https:${dev ? " http://localhost ws://localhost:* ws://127.0.0.1:*" : ""}`,
  "media-src 'self' blob: https:",
  "worker-src 'self' blob:",
  "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

export const IMAGE_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox";

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      /* Images served from this app's address (plan drawings may be SVG). Opened on their
         own they would run as a page here, so they get no scripts and a sandbox. Later
         rules win, so this replaces the page policy for these paths only. */
      ...["/builder/:id/plan/:layer", "/plan-image"].map((source) => ({
        source,
        headers: [{ key: "Content-Security-Policy", value: IMAGE_CSP }],
      })),
    ];
  },
};

export default nextConfig;
