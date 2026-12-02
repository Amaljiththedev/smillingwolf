import { FEATURES } from "@/lib/landing";
import { Aura } from "./aura";
import { Heading, Pill, Reveal } from "./ui";

/* What the platform does, one card each, with a colour field and a glass tag. */
export function LandingFeatures() {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 px-4 py-16 md:px-8 md:py-24">
      <div className="mx-auto max-w-[80rem]">
        <Reveal className="grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-end md:gap-12">
          <div>
            <Pill>Features</Pill>
            <Heading id="features-title" lead="Everything a consultation" muted="needs." className="mt-5 max-w-[16ch]" />
          </div>
          <p className="max-w-[30rem] text-pretty font-text text-[1.05rem] leading-[1.6] text-cocoa/60 md:justify-self-end">
            From the first page to the final report, the whole consultation runs in one place, under
            your name.
          </p>
        </Reveal>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 md:mt-14 lg:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <li key={feature.tag}>
              <Reveal delay={(i % 3) * 0.08} className="h-full">
                <article className="flex h-full flex-col rounded-[1.75rem] bg-sand p-2.5">
                  <Aura tone={feature.tone} className="flex aspect-[16/10] items-end rounded-[1.35rem] p-4">
                    <span className="rounded-lg border border-white/20 bg-cocoa/35 px-3 py-1.5 font-text text-[0.8rem] text-white backdrop-blur-md">
                      {feature.tag}
                    </span>
                  </Aura>
                  <div className="flex flex-1 flex-col gap-2 px-3.5 pb-4 pt-5">
                    <h3 className="font-serif text-[1.75rem] leading-[1.05] tracking-[-0.03em] text-cocoa">
                      {feature.title}
                    </h3>
                    <p className="font-text text-[0.97rem] leading-[1.55] text-cocoa/60">{feature.body}</p>
                  </div>
                </article>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
