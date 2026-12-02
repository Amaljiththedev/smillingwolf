"use client";

import { useEffect } from "react";

/*
  Browsers can restore a page from their back/forward cache without asking the
  server. On the builder that could show a screen after logging out, and on the
  log-in page a sign-in form while already signed in. Reloading such a restored
  page sends it back through the server's session check, which redirects.
*/
export function BackGuard() {
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);
  return null;
}
