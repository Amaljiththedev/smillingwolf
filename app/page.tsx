import { cookies } from "next/headers";
import { connection } from "next/server";
import { LandingAbout } from "@/components/landing/about";
import { LandingCta, LandingFooter } from "@/components/landing/closing";
import { LandingFaq } from "@/components/landing/faq";
import { LandingCompare } from "@/components/landing/compare";
import { LandingFeatures } from "@/components/landing/features";
import { LandingHero } from "@/components/landing/hero";
import { LandingLoader } from "@/components/landing/loader";
import { LandingNav } from "@/components/landing/nav";
import { LandingPricing } from "@/components/landing/pricing";
import { LandingProcess } from "@/components/landing/process";
import { SmoothScroll } from "@/components/providers/smooth-scroll";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

export default async function Home() {
  /* Only the cookie's signature is checked here (no WordPress call), to pick the navbar
     button. The builder does the full check, so a revoked session just gets sent to log in. */
  /* Rendered per request; the session check reads the clock, which Next only allows after this. */
  await connection();
  const signedIn = (await verifySession((await cookies()).get(SESSION_COOKIE)?.value)) !== null;

  /* Smooth scrolling on the landing page only. App-wide it took over the mouse wheel,
     so the builder's own scrolling panels (blocks, canvas, settings) stopped scrolling. */
  return (
    <SmoothScroll>
    <div className="min-h-svh w-full bg-cream font-text text-cocoa">
      <LandingLoader />
      <LandingNav signedIn={signedIn} />
      <main>
        <LandingHero />
        <LandingAbout />
        <LandingProcess />
        <LandingFeatures />
        <LandingCompare />
        <LandingPricing />
        <LandingFaq />
        <LandingCta signedIn={signedIn} />
      </main>
      <LandingFooter signedIn={signedIn} />
    </div>
    </SmoothScroll>
  );
}
