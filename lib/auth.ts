import { timingSafeEqual, createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { appOrigin } from "@/lib/app-url";
import type { Viewer } from "@/lib/authz";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifySession, type Session } from "@/lib/session";
import { WordPressError, checkPassword, getUser, isDemo, type AppUser } from "@/lib/wordpress";

/*
  Sign-in and sessions for server components, server actions and routes.
  The proxy (proxy.ts) only checks the cookie's signature (lib/session.ts); the full
  check is here, on every request:

  1. the cookie is signed by us and not expired,
  2. the WordPress account still exists,
  3. its session version still matches (a password change, or "log out
     everywhere", bumps it and ends older sessions),
  4. what it may open is read fresh from WordPress.

  If WordPress cannot be reached the check fails closed: no session.

  Demo copy (no WP_API_URL): there are no accounts. DEMO_LOGIN_PASSWORD lets
  people into the example sites; in development any password works; in
  production without it nobody can sign in.
*/

export type SignedIn = Session & Viewer;

const DEMO_USER = { uid: 0, admin: true, sites: [] as string[], sv: 0 };

/** The signed-in user for this request, or null. Cached per request. */
export const getSession = cache(async (): Promise<SignedIn | null> => {
  /* Sessions are per request (and the expiry check reads the clock), so never prerender this. */
  await connection();
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;

  if (isDemo()) return session.uid === 0 ? { ...session, ...DEMO_USER, sv: session.sv } : null;
  if (session.uid <= 0) return null;

  let user: AppUser | null;
  try {
    user = await getUser(session.uid);
  } catch (error) {
    console.error("[auth] could not check the session with WordPress:", error instanceof Error ? error.message : error);
    return null;
  }
  if (!user || user.sessionVersion !== session.sv) return null;
  return { ...session, email: user.email, name: user.name, admin: user.admin, sites: user.sites };
});

function sameText(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** The address the request came from, for WordPress's lockout. Best effort only. */
export async function clientAddress(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (forwarded || h.get("x-real-ip") || "").slice(0, 64);
}

/** This app's origin for links in emails; null when APP_URL is missing in production. */
export async function appAddress(): Promise<string | null> {
  const h = await headers();
  return appOrigin(process.env, h.get("x-forwarded-host") ?? h.get("host"), h.get("x-forwarded-proto"));
}

export type SignInResult = { ok: true; user: Session } | { ok: false; error: string };

/** Checks an email and password. Never says which of the two was wrong. */
export async function authenticate(login: string, password: string): Promise<SignInResult> {
  if (isDemo()) {
    const demoPassword = process.env.DEMO_LOGIN_PASSWORD ?? "";
    const allowed = demoPassword ? sameText(password, demoPassword) : process.env.NODE_ENV === "development";
    if (!demoPassword && process.env.NODE_ENV !== "development") {
      return { ok: false, error: "Sign-in is not set up on this copy." };
    }
    if (!allowed) return { ok: false, error: "That email and password do not match." };
    const email = login.trim().toLowerCase();
    return { ok: true, user: { uid: 0, email, name: email.split("@")[0] || "Demo", sv: 0, iat: Date.now() } };
  }

  try {
    const user = await checkPassword(login.trim(), password, await clientAddress());
    return { ok: true, user: { uid: user.id, email: user.email, name: user.name, sv: user.sessionVersion, iat: Date.now() } };
  } catch (error) {
    if (error instanceof WordPressError && (error.status === 401 || error.status === 429)) {
      return { ok: false, error: error.message };
    }
    console.error("[auth] sign-in check failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "Sign-in is unavailable right now. Try again in a minute." };
  }
}

/**
 * Sets the session cookie. Without "remember" it is a browser-session cookie
 * (gone when the browser closes); either way the token itself expires after
 * SESSION_MAX_AGE.
 */
export async function createSession(user: Session, remember = false): Promise<void> {
  const token = await signSession({ ...user, iat: Date.now() });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(remember ? { maxAge: SESSION_MAX_AGE } : {}),
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
