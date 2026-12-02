"use client";

import { useId, useState } from "react";
import { PRODUCT } from "@/lib/brand";
import { FAQS } from "@/lib/landing";
import { cn } from "@/lib/utils";
import { Aura } from "./aura";
import { ButtonLink, Heading, Pill, Reveal } from "./ui";

/*
  FAQ: heading and a contact card on the left (it stays in view while the list
  scrolls), an open list of numbered questions on the right. One answer is open
  at a time; it slides open by animating the row height (grid 0fr to 1fr), so
  nothing jumps. Each question is a real button with aria-expanded.
*/

const EASE = "duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]";

export function LandingFaq() {
  const [open, setOpen] = useState<number | null>(0);
  const baseId = useId();

  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 px-4 py-16 md:px-8 md:py-24">
      <div className="mx-auto grid max-w-[80rem] gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-20">
        <Reveal className="lg:sticky lg:top-28 lg:self-start">
          <Pill>FAQ</Pill>
          <Heading id="faq-title" lead="Questions," muted="answered." className="mt-5" />
          <p className="mt-5 max-w-[24rem] font-text text-[1.05rem] leading-[1.6] text-cocoa/60">
            The things teams ask most before running a consultation with {PRODUCT.name}.
          </p>

          <Aura tone="ember" className="mt-10 rounded-[1.75rem] p-7 text-white md:p-8">
            <p className="font-serif text-[2rem] leading-[1.05] tracking-[-0.035em]">Still have a question?</p>
            <p className="mt-3 max-w-[22rem] font-text text-[0.98rem] leading-[1.55] text-white/80">
              Talk to the {PRODUCT.maker} team about your scheme. We will show you how it would work.
            </p>
            <ButtonLink href="#demo" variant="white" className="mt-7">
              Book a demo
            </ButtonLink>
          </Aura>
        </Reveal>

        <Reveal delay={0.1}>
          <ul className="border-t border-cocoa/10">
            {FAQS.map((item, i) => {
              const isOpen = open === i;
              const buttonId = `${baseId}-q${i}`;
              const panelId = `${baseId}-a${i}`;
              return (
                <li key={item.q} className="border-b border-cocoa/10">
                  <h3>
                    <button
                      id={buttonId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpen(isOpen ? null : i)}
                      className="group flex w-full items-start gap-5 py-6 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cocoa md:gap-8 md:py-7"
                    >
                      <span className="mt-1.5 w-6 shrink-0 font-text text-[0.85rem] tabular-nums text-dust">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={cn(
                          "flex-1 font-serif text-[clamp(1.45rem,2.2vw,1.9rem)] leading-[1.15] tracking-[-0.03em] transition-colors",
                          EASE,
                          isOpen ? "text-cocoa" : "text-cocoa/70 group-hover:text-cocoa",
                        )}
                      >
                        {item.q}
                      </span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "relative mt-1 grid size-9 shrink-0 place-items-center rounded-full transition-[background-color,transform]",
                          EASE,
                          isOpen ? "rotate-45 bg-cocoa text-cream" : "bg-sand text-cocoa group-hover:bg-[#ece6e1]",
                        )}
                      >
                        <span className="absolute h-[1.5px] w-3.5 rounded-full bg-current" />
                        <span className="absolute h-3.5 w-[1.5px] rounded-full bg-current" />
                      </span>
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className={cn("grid transition-[grid-template-rows,opacity]", EASE, isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}
                  >
                    <div className="overflow-hidden">
                      <p className="max-w-[38rem] pb-7 pl-11 pr-14 font-text text-[1.02rem] leading-[1.65] text-cocoa/60 md:pl-14">
                        {item.a}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
