/*
  The app's own address, for links in emails (password reset, invites).

  In production it must come from APP_URL. Taking it from the request's Host
  header would let anyone who can send a request with a forged Host make
  WordPress email a reset link pointing at their own server, and the secret
  key in that link would go to them. In development the request's host is
  fine, so local copies work without extra set-up.
*/

const ORIGIN_RE = /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/i;
const HOST_RE = /^[a-z0-9.-]+(:\d{1,5})?$/i;

type Env = { APP_URL?: string; NODE_ENV?: string };

/** "https://app.example.com" (no trailing slash), or null when it cannot be trusted. */
export function appOrigin(env: Env, host: string | null, proto: string | null): string | null {
  const configured = env.APP_URL?.trim();
  if (configured) {
    try {
      const origin = new URL(configured).origin;
      return ORIGIN_RE.test(origin) ? origin : null;
    } catch {
      return null;
    }
  }
  if (env.NODE_ENV === "production" || !host || !HOST_RE.test(host)) return null;
  const scheme = proto === "https" ? "https" : "http";
  return `${scheme}://${host}`;
}
