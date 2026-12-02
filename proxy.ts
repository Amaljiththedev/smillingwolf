import { NextResponse, type NextRequest } from "next/server";
import { IMAGE_CSP, isImagePath, newNonce, pageCsp } from "@/lib/csp";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { allowedHosts } from "@/lib/app-url";
import { normaliseSitesDomain, siteFromHost } from "@/lib/site-address";

/*
  Runs before every request (except Next's own static files).

  1. Content Security Policy with a fresh nonce per request (lib/csp.ts).
     The policy goes on the request too, so Next.js can read the nonce and
     add it to its scripts, and on the response for the browser.
  2. Sites' own subdomains (decision 4): with SITES_DOMAIN set, the home page
     of millbrook.<SITES_DOMAIN> shows the "millbrook" site. The app's own
     screens are sent back to the app's address, so sign-in cookies stay there.
     Clients' own domains: with CUSTOM_DOMAIN_TARGET set, the home page of any
     host that is not ours goes to /domain/{host}, which finds its site.
  3. Guards the builder and the admin area. An unsigned, tampered or expired cookie sends the
     person to the log-in page, carrying where they were headed so they land
     back there afterwards.
*/
const APP_SCREENS = ["/builder", "/admin", "/login", "/forgot-password", "/reset-password", "/payment"];

function hostOf(url: string | undefined): string | null {
  try {
    return url ? new URL(url).host.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** A host that is not the app, the public address, the sites domain (or its subdomains) or this machine: a client's own domain. */
function customDomain(host: string | null, sitesDomain: string | null): string | null {
  if (!host || !process.env.CUSTOM_DOMAIN_TARGET) return null;
  const name = host.toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  const ours = [...allowedHosts(process.env), hostOf(process.env.PUBLIC_SITE_URL), sitesDomain, process.env.CUSTOM_DOMAIN_TARGET]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.toLowerCase().replace(/:\d+$/, ""));
  if (name === "localhost" || name.endsWith(".localhost") || /^[\d.]+$/.test(name) || name.includes("[")) return null;
  if (ours.some((own) => name === own || name.endsWith(`.${own}`))) return null;
  return /^[a-z0-9.-]+$/.test(name) ? name : null;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const sitesDomain = normaliseSitesDomain(process.env.SITES_DOMAIN);
  const host = request.headers.get("host");
  const subdomainSite = siteFromHost(host, sitesDomain);
  const ownDomain = subdomainSite ? null : customDomain(host, sitesDomain);
  if ((subdomainSite || ownDomain) && APP_SCREENS.some((area) => pathname === area || pathname.startsWith(`${area}/`))) {
    const app = process.env.APP_URL?.replace(/\/+$/, "");
    return app ? NextResponse.redirect(`${app}${pathname}${search}`) : new NextResponse("Not found", { status: 404 });
  }

  const gated = ["/builder", "/admin"].some((area) => pathname === area || pathname.startsWith(`${area}/`));
  if (gated) {
    const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!session) {
      const url = new URL("/login", request.url);
      url.searchParams.set("next", pathname + search);
      const response = NextResponse.redirect(url);
      /* Clear a bad cookie so it cannot keep failing. */
      response.cookies.delete(SESSION_COOKIE);
      return response;
    }
  }

  if (isImagePath(pathname)) {
    const response = NextResponse.next();
    response.headers.set("Content-Security-Policy", IMAGE_CSP);
    return response;
  }

  const csp = pageCsp(newNonce(), process.env.NODE_ENV !== "production");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  const response =
    pathname === "/" && (subdomainSite || ownDomain)
      ? NextResponse.rewrite(new URL(subdomainSite ? `/${subdomainSite}` : `/domain/${ownDomain}`, request.url), { request: { headers: requestHeaders } })
      : NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  /* Everything except build output and the favicon, which never run as a page. */
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
