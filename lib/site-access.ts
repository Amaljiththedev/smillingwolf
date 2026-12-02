import { notFound, redirect } from "next/navigation";
import { getSession, type SignedIn } from "@/lib/auth";
import { canOpenSite } from "@/lib/authz";
import { isSlug } from "@/lib/site-address";
import { loadSite } from "@/lib/site-directory";
import { getSite, type Site } from "@/lib/sites";
import { isDemo } from "@/lib/wordpress";

/*
  The one gate for every screen, download, upload and action on a site.
  Access is checked before the site's page is even loaded, and a site the
  user may not open looks exactly like one that does not exist.
*/

export type SiteAccess = { ok: true; session: SignedIn; site: Site } | { ok: false; reason: "login" | "missing" };

export async function openSite(id: string): Promise<SiteAccess> {
  const session = await getSession();
  if (!session) return { ok: false, reason: "login" };

  const example = getSite(id);
  if (example) {
    return canOpenSite(session, example.wordpress) ? { ok: true, session, site: example } : { ok: false, reason: "missing" };
  }

  if (isDemo() || !isSlug(id) || !canOpenSite(session, id)) return { ok: false, reason: "missing" };
  const site = await loadSite(id);
  return site ? { ok: true, session, site } : { ok: false, reason: "missing" };
}

/** For pages: signs the visitor in first, and shows 404 for anything they may not open. */
export async function requireSite(id: string, returnTo: string): Promise<{ session: SignedIn; site: Site }> {
  const access = await openSite(id);
  if (access.ok) return access;
  if (access.reason === "login") redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  notFound();
}

/** For route handlers: a ready-made error response, or the site. */
export async function siteForRequest(id: string): Promise<{ session: SignedIn; site: Site } | Response> {
  const access = await openSite(id);
  if (access.ok) return access;
  return access.reason === "login"
    ? Response.json({ error: "Log in first." }, { status: 401 })
    : Response.json({ error: "Not found." }, { status: 404 });
}

/**
 * For browser-sent POSTs to route handlers: the request must come from this
 * app's own pages. Server actions get the same check from Next.js itself.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
