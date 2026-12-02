/*
  Content Security Policy, built per request by proxy.ts.

  Scripts only run if they carry this request's nonce, or were loaded by a
  script that did ('strict-dynamic'). Next.js reads the nonce from the
  policy on the request and adds it to its own scripts. Styles keep
  'unsafe-inline' because MapLibre and Framer Motion set inline styles.
  The map, tiles, aerial imagery and WordPress media come over https.
  Development adds what hot reloading and the local WordPress (http) need.

  Pure (no Next.js imports), so tests can load it directly.
*/

/** Images served from this app's address (plan drawings may be SVG). Opened on their own
    they would run as a page here, so they get no scripts and a sandbox. */
export const IMAGE_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox";

/** Paths that get IMAGE_CSP instead of the page policy. */
export function isImagePath(pathname: string): boolean {
  return pathname === "/plan-image" || /^\/builder\/[^/]+\/plan\/[^/]+\/?$/.test(pathname);
}

/** A fresh, unguessable nonce (128 random bits, base64). */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function pageCsp(nonce: string, dev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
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
}
