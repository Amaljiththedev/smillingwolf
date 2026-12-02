import { COMPARISON } from "@/lib/landing";
import { Aura } from "./aura";
import { Heading, Pill, Reveal } from "./ui";

function Tick({ cross }: { cross?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className="mt-0.5 size-5 shrink-0" aria-hidden="true">
      <circle cx="10" cy="10" r="10" fill="currentColor" opacity="0.18" />
      {cross ? (
        <path d="M7 7l6 6M13 7l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      ) : (
        <path d="M6 10.3l2.6 2.6L14 7.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

/* The usual way of consulting beside the Openplan way. */
export function LandingCompare() {
  return (
    <section aria-labelledby="compare-title" className="px-4 py-16 md:px-8 md:py-24">
      <div className="mx-auto max-w-[80rem]">
        <Reveal className="flex flex-col items-center text-center">
          <Pill>Why it is different</Pill>
          <Heading id="compare-title" lead="Not another" muted="survey link." className="mt-5" />
          <p className="mt-5 max-w-[34rem] text-pretty font-text text-[1.05rem] leading-[1.6] text-cocoa/60">
            Consultation is often spread across documents, forms and inboxes. Openplan brings it into one
            site, with the proposals and the questions side by side.
          </p>
        </Reveal>

        <div className="mt-10 grid gap-4 md:mt-14 md:grid-cols-2">
          <Reveal>
            <Aura tone="night" className="flex h-full min-h-[24rem] flex-col justify-between rounded-[1.75rem] p-7 text-white md:p-10">
              <p className="font-serif text-[clamp(2.2rem,4vw,3.2rem)] leading-none tracking-[-0.035em] text-white/90">
                The usual way
              </p>
              <ul className="mt-10 flex flex-col gap-3.5">
                {COMPARISON.usual.map((item) => (
                  <li key={item} className="flex items-start gap-3 font-text text-[1rem] text-white/70">
                    <Tick cross />
                    {item}
                  </li>
                ))}
              </ul>
            </Aura>
          </Reveal>
          <Reveal delay={0.1}>
            <Aura tone="ember" className="flex h-full min-h-[24rem] flex-col justify-between rounded-[1.75rem] p-7 text-white md:p-10">
              <p className="font-serif text-[clamp(2.2rem,4vw,3.2rem)] leading-none tracking-[-0.035em]">With Openplan</p>
              <ul className="mt-10 flex flex-col gap-3.5">
                {COMPARISON.openplan.map((item) => (
                  <li key={item} className="flex items-start gap-3 font-text text-[1rem] text-white">
                    <Tick />
                    {item}
                  </li>
                ))}
              </ul>
            </Aura>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
