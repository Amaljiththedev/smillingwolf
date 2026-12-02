import { HeroMockup } from "@/components/sections/hero-mockup";
import { PRODUCT } from "@/lib/brand";
import { TRUSTED_BY } from "@/lib/trusted";
import { Aura } from "./aura";
import { ButtonLink, Heading, Pill, Reveal } from "./ui";

/* First screen: promise, two actions, the builder at work over a colour field, who uses it. */
export function LandingHero() {
  return (
    <section id="top" className="px-4 pb-10 pt-28 md:px-8 md:pb-14 md:pt-32">
      <div className="mx-auto flex max-w-[80rem] flex-col items-center text-center">
        <Reveal delay={1.3} className="flex flex-col items-center">
          <Pill>For planning and regeneration teams</Pill>
          <Heading as="h1" lead="Public consultation," muted="live in a day." className="mt-5 max-w-[20ch]" />
          <p className="mt-6 max-w-[38rem] text-pretty font-text text-[1.1rem] leading-[1.6] text-cocoa/60 md:text-[1.2rem]">
            {PRODUCT.name} is the white-label platform for consultation sites: modular pages, an interactive
            masterplan map, surveys and map comments, on your own brand and domain.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <ButtonLink href="#demo">Book a demo</ButtonLink>
            <ButtonLink href="#how-it-works" variant="light">
              How it works
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
                <circle cx="8" cy="8" r="8" fill="currentColor" />
                <path d="M6.5 5.2v5.6L11 8z" fill="#ffffff" />
              </svg>
            </ButtonLink>
          </div>
        </Reveal>

        <Reveal delay={1.45} className="mt-10 w-full md:mt-12">
          <Aura tone="dawn" className="rounded-[1.75rem] px-4 py-8 sm:px-10 sm:py-14 md:rounded-[2.25rem] lg:px-24 lg:py-20">
            <div className="mx-auto max-w-[56rem] text-left">
              <HeroMockup />
            </div>
          </Aura>
        </Reveal>

        {TRUSTED_BY.length > 0 && (
          <Reveal delay={0.1} className="mt-10 flex w-full flex-col items-center gap-4 md:flex-row md:justify-between">
            <p className="shrink-0 font-text text-[0.9rem] leading-snug text-cocoa/55 md:max-w-[11rem] md:text-left">
              Consultations run with {PRODUCT.maker} for:
            </p>
            {/* Marquee: two identical runs slide left by half their width, so the loop is
                seamless. Edges fade out, hovering pauses it, and with reduced motion it
                stands still. The second run is hidden from screen readers. */}
            <div
              className="group relative w-full min-w-0 overflow-hidden md:flex-1"
              style={{ maskImage: "linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)" }}
            >
              <div
                className="flex w-max motion-safe:animate-marquee group-hover:[animation-play-state:paused]"
                style={{ "--marquee-duration": "28s" } as React.CSSProperties}
              >
                {[0, 1].map((run) => (
                  <ul key={run} aria-hidden={run === 1 || undefined} className="flex shrink-0 items-center">
                    {Array.from({ length: 3 }, () => TRUSTED_BY)
                      .flat()
                      .map((name, i) => (
                        <li key={`${name}-${i}`} className="flex items-center">
                          <span className="whitespace-nowrap px-7 font-serif text-[1.7rem] leading-none tracking-[-0.03em] text-cocoa/45">
                            {name}
                          </span>
                          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-cocoa/20" />
                        </li>
                      ))}
                  </ul>
                ))}
              </div>
            </div>
          </Reveal>
        )}
      </div>
    </section>
  );
}
