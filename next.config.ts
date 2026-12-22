import type { NextConfig } from "next";

// Browser security rules for every page. The Content Security Policy is set per request by the
// middleware (lib/csp.ts), because it carries a fresh nonce each time.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noai, noimageai" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
];

const nextConfig: NextConfig = {
  // The end-to-end tests build into their own folder so they never clash with `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  // Parts of the Supabase library no page uses in the browser (see the file).
  turbopack: {
    resolveAlias: Object.fromEntries(["realtime-js", "storage-js", "functions-js"].map((m) => [`@supabase/${m}`, { browser: "./lib/supabase/unused.ts" }])),
  },
  // Networks that block supabase.co (seen from Qatar): the browser falls back to this site's own address,
  // which passes the request on to Supabase (lib/supabase/client.ts). Only used after a direct try fails.
  async rewrites() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    return url ? [{ source: "/sbx/:path*", destination: `${url.replace(/\/$/, "")}/:path*` }] : [];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Only charts may be framed, and only by this site (the split view); every other page: never.
      { source: "/((?!chart/).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
      { source: "/chart/:path*", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
      // The service worker is always checked for a newer version.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
      // Stock logos change rarely (re-collected every few months): browsers keep them for 30 days.
      { source: "/logos/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }] },
    ];
  },
};

export default nextConfig;
