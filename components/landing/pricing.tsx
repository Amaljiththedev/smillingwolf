import { PLANS } from "@/lib/landing";
import { cn } from "@/lib/utils";
import { Aura } from "./aura";
import { ButtonLink, Heading, Pill, Reveal } from "./ui";

/* Three plans: one-off, monthly, and programme (price on application). */
export function LandingPricing() {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-20 px-4 py-16 md:px-8 md:py-24">
      <div className="mx-auto max-w-[80rem]">
        <Reveal className="flex flex-col items-center text-center">
          <Pill>Pricing</Pill>
          <Heading id="pricing-title" lead="Clear pricing," muted="no surprises." className="mt-5" />
          <p className="mt-5 max-w-[34rem] text-pretty font-text text-[1.05rem] leading-[1.6] text-cocoa/60">
            Run a single consultation, keep one live for as long as it takes, or talk to us about a
            whole programme.
          </p>
        </Reveal>

        <ul className="mt-10 grid gap-4 md:mt-14 lg:grid-cols-3">
          {PLANS.map((plan, i) => {
            const dark = plan.featured;
            const body = (
              <div className="relative flex h-full flex-col p-7 md:p-8">
                <h3 className={cn("font-text text-[1rem] font-medium", dark ? "text-white" : "text-cocoa")}>{plan.name}</h3>
                <p className="mt-6 flex items-baseline gap-2">
                  <span
                    className={cn(
                      "font-serif text-[3.6rem] leading-none tracking-[-0.045em]",
                      dark ? "text-white" : "text-cocoa",
                    )}
                  >
                    {plan.price}
                  </span>
                  <span className={cn("font-text text-[0.9rem]", dark ? "text-white/70" : "text-cocoa/55")}>{plan.unit}</span>
                </p>
                <p className={cn("mt-4 font-text text-[0.97rem] leading-[1.55]", dark ? "text-white/75" : "text-cocoa/60")}>
                  {plan.description}
                </p>
                <ButtonLink href="#demo" variant={dark ? "white" : "dark"} className="mt-7 w-full">
                  {plan.cta}
                </ButtonLink>
                <ul className={cn("mt-7 flex flex-col gap-3 border-t pt-7", dark ? "border-white/20" : "border-cocoa/10")}>
                  {plan.includes.map((item) => (
                    <li
                      key={item}
                      className={cn("flex items-start gap-3 font-text text-[0.95rem]", dark ? "text-white" : "text-cocoa")}
                    >
                      <svg viewBox="0 0 20 20" className="mt-0.5 size-[1.1rem] shrink-0" aria-hidden="true">
                        <path
                          d="M5 10.4l3.2 3.1L15 6.7"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            );
            return (
              <li key={plan.name}>
                <Reveal delay={i * 0.08} className="h-full">
                  {dark ? (
                    <Aura tone="ember" className="h-full rounded-[1.75rem]">
                      {body}
                    </Aura>
                  ) : (
                    <div className="h-full rounded-[1.75rem] bg-sand">{body}</div>
                  )}
                </Reveal>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
