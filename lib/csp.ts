import { supabaseUrl } from "@/lib/config";

/**
 * The site's Content Security Policy. Scripts run only if they carry this request's nonce
 * (Next.js adds it to its own scripts); no inline or third-party scripts. Network access only
 * to this site and the Supabase project. Dev mode also needs eval for fast refresh.
 */
export function contentSecurityPolicy(nonce: string, frameSelf = false) {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self' ${supabaseUrl} ${supabaseUrl.replace(/^https:/, "wss:")} wss://data-stream.binance.vision`.trim(),
    // Charts may sit inside this site's own split view (weekly | daily); nothing else may frame a page.
    frameSelf ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    // The app's service worker (public/sw.js); 'strict-dynamic' would otherwise block it.
    "worker-src 'self'",
    "manifest-src 'self'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/** Request headers carrying a fresh nonce and the policy, so Next.js can stamp its scripts. */
export function withNonce(request: Request) {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce, new URL(request.url).pathname.startsWith("/chart/"));
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  return { headers, csp };
}
