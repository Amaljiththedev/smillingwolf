import { Aura } from "./aura";
import { Heading, Pill, Reveal } from "./ui";

/* Product facts, not results: each panel restates something the platform does. */
const FACTS = [
  { big: "1 day", small: "From brief to a live consultation site" },
  { big: "Your domain", small: "Your brand on every page, not ours" },
  { big: "On the map", small: "Comments pinned to the place they are about" },
];

export function LandingAbout() {
  return (
    <section aria-labelledby="about-title" className="px-4 py-16 md:px-8 md:py-24">
      <div className="mx-auto max-w-[80rem]">
        <Reveal className="grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-end md:gap-12">
          <div>
            <Pill>Why Openplan</Pill>
            <Heading id="about-title" lead="Consultation, built around" muted="the plan." className="mt-5 max-w-[15ch]" />
          </div>
          <p className="max-w-[30rem] text-pretty font-text text-[1.05rem] leading-[1.6] text-cocoa/60 md:justify-self-end">
            People respond best with the proposals in front of them. Openplan puts the pages, the
            masterplan and the questions in one place, so every comment arrives with its context.
          </p>
        </Reveal>

        <Reveal delay={0.1} className="mt-10 md:mt-14">
          <Aura tone="lagoon" className="rounded-[1.75rem] px-4 py-10 sm:px-10 md:rounded-[2.25rem] md:py-20">
            <ul className="mx-auto flex max-w-[46rem] flex-col gap-4">
              {FACTS.map((fact) => (
                <li
                  key={fact.big}
                  className="flex flex-col items-center gap-2 rounded-[1.5rem] border border-white/20 bg-white/15 px-6 py-8 text-center text-white backdrop-blur-md md:py-10"
                >
                  <span className="font-serif text-[clamp(2.6rem,6vw,4.2rem)] leading-none tracking-[-0.04em]">
                    {fact.big}
                  </span>
                  <span className="font-text text-[0.95rem] text-white/80">{fact.small}</span>
                </li>
              ))}
            </ul>
          </Aura>
        </Reveal>
      </div>
    </section>
  );
}
