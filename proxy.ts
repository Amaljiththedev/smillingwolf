import { NextResponse, type NextRequest } from "next/server";
import { IMAGE_CSP, isImagePath, newNonce, pageCsp } from "@/lib/csp";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/*
  Runs before every request (except Next's own static files).

  1. Content Security Policy with a fresh nonce per request (lib/csp.ts).
     The policy goes on the request too, so Next.js can read the nonce and
     add it to its scripts, and on the response for the browser.
  2. Guards the builder and the admin area. An unsigned, tampered or expired cookie sends the
     person to the log-in page, carrying where they were headed so they land
     back there afterwards.
*/
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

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
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  /* Everything except build output and the favicon, which never run as a page. */
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
