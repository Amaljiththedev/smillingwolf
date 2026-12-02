/*
  Signed session token. Pure Web Crypto, so this file is safe to import from
  middleware (edge runtime) as well as from server components and actions.
  Cookie helpers that need next/headers live in lib/auth.ts instead.

  The token says who signed in (their WordPress user id) and which session
  version they signed in under. It holds no permissions: what a user may
  open is looked up from WordPress on each request (lib/auth.ts), so taking
  away access, or changing a password, takes effect straight away.
*/

export const SESSION_COOKIE = "openplan_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days, in seconds

const DEV_SECRET = "openplan-dev-secret-not-for-production-use";
const MIN_SECRET_LENGTH = 32;

/**
 * The signing secret. Production refuses to run without a real one
 * (AUTH_SECRET, 32+ characters), so a deployment can never fall back to a
 * value that is written in the source code.
 */
export function signingSecret(env: { AUTH_SECRET?: string; NODE_ENV?: string } = process.env): string {
  const secret = env.AUTH_SECRET ?? "";
  if (secret.length >= MIN_SECRET_LENGTH) return secret;
  if (env.NODE_ENV === "production") {
    throw new Error(`AUTH_SECRET must be set to at least ${MIN_SECRET_LENGTH} random characters in production.`);
  }
  return DEV_SECRET;
}

export type Session = {
  /** WordPress user id; 0 for the demo copy, which has no WordPress. */
  uid: number;
  email: string;
  /** Display name from WordPress. */
  name: string;
  /** Session version at sign-in; WordPress bumps it to end every session. */
  sv: number;
  /** Issued-at, epoch ms. */
  iat: number;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = base64.length % 4 === 0 ? "" : "=".repeat(4 - (base64.length % 4));
  const binary = atob(base64 + padding);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const keys = new Map<string, Promise<CryptoKey>>();

function signingKey(secret: string): Promise<CryptoKey> {
  let key = keys.get(secret);
  if (!key) {
    key = crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
    keys.set(secret, key);
  }
  return key;
}

function isSession(value: unknown): value is Session {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Record<string, unknown>;
  return (
    Number.isInteger(s.uid) &&
    (s.uid as number) >= 0 &&
    typeof s.email === "string" &&
    typeof s.name === "string" &&
    Number.isInteger(s.sv) &&
    typeof s.iat === "number"
  );
}

export async function signSession(session: Session, secret: string = signingSecret()): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify(session)));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

/**
 * The session when the token is well formed, correctly signed and unexpired;
 * otherwise null. Never throws: a missing production secret also gives null.
 */
export async function verifySession(token: string | undefined, now: number = Date.now(), secret?: string): Promise<Session | null> {
  if (!token || token.length > 4096) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  try {
    const key = await signingKey(secret ?? signingSecret());
    if (!(await crypto.subtle.verify("HMAC", key, fromBase64Url(signature), encoder.encode(payload)))) return null;
    const session: unknown = JSON.parse(decoder.decode(fromBase64Url(payload)));
    if (!isSession(session)) return null;
    if (session.iat > now + 60_000 || now - session.iat > SESSION_MAX_AGE * 1000) return null;
    return session;
  } catch {
    return null;
  }
}
