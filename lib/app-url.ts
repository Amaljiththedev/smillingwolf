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

type Env = { APP_URL?: string; NODE_ENV?: string; ALLOWED_ORIGINS?: string };

/** Addresses the app is served at besides APP_URL. Add more with ALLOWED_ORIGINS (comma-separated). */
export const KNOWN_ORIGINS: readonly string[] = ["https://smillingwolf.vercel.app"];

/** Every origin that counts as this app: APP_URL, the known addresses, and ALLOWED_ORIGINS. Exact origins only. */
export function allowedOrigins(env: Env): string[] {
  const list = [env.APP_URL, ...KNOWN_ORIGINS, ...(env.ALLOWED_ORIGINS ?? "").split(",")];
  const out = new Set<string>();
  for (const value of list) {
    const text = value?.trim();
    if (!text) continue;
    try {
      const origin = new URL(text).origin;
      if (ORIGIN_RE.test(origin)) out.add(origin);
    } catch {
      /* Not an address: ignored. */
    }
  }
  return [...out];
}

/** The host names in allowedOrigins, for telling the app's own addresses from clients' domains. */
export function allowedHosts(env: Env): string[] {
  return allowedOrigins(env).map((origin) => new URL(origin).host.toLowerCase());
}

/**
 * Whether a browser request's Origin header is this app. Compared with
 * APP_URL when it is set, otherwise with the Host header the request was
 * sent to. X-Forwarded-Host is never trusted: anyone outside a browser can
 * set it to match their own Origin.
 */
export function originAllowed(origin: string | null, env: Env, host: string | null): boolean {
  if (!origin || origin === "null") return false;
  let sent: URL;
  try {
    sent = new URL(origin);
  } catch {
    return false;
  }
  if (allowedOrigins(env).includes(sent.origin)) return true;
  const configured = appOrigin({ APP_URL: env.APP_URL }, null, null);
  if (configured) return false;
  return Boolean(host) && sent.host === host;
}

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
