"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { STEPS } from "@/lib/landing";
import { cn } from "@/lib/utils";
import { Aura } from "./aura";
import { Heading, Pill, Reveal } from "./ui";

/*
  How it works: five steps as large serif words. Hovering, focusing or tapping a
  step brings it forward.

  Smoothness: nothing is mounted or unmounted while you move between steps.
  The highlight is one shape that glides between rows (shared layout, spring),
  and every picture, number and caption is already on the page, stacked in the
  same place, cross-fading by opacity. So moving the pointer quickly down the
  list never waits for an exit animation and never jumps.
*/

const EASE = "duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]";

export function LandingProcess() {
  const [active, setActive] = useState(0);
  const reduce = useReducedMotion() ?? false;

  return (
    <section id="how-it-works" aria-labelledby="process-title" className="scroll-mt-20 px-4 py-16 md:px-8 md:py-24">
      <div className="mx-auto max-w-[80rem]">
        <Reveal className="flex flex-col items-center text-center">
          <Pill>How it works</Pill>
          <Heading id="process-title" lead="From brief to live" muted="in five steps." className="mt-5 max-w-[18ch]" />
          <p className="mt-5 max-w-[34rem] text-pretty font-text text-[1.05rem] leading-[1.6] text-cocoa/60">
            Set your brand once, build the pages, add the plan and publish. Feedback starts arriving the
            moment the site is live.
          </p>
        </Reveal>

        <Reveal delay={0.1} className="mt-12 grid gap-8 md:mt-16 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          <ol className="flex flex-col gap-1">
            {STEPS.map((item, i) => {
              const current = i === active;
              return (
                <li key={item.title} className="relative">
                  {current && (
                    <motion.span
                      layoutId="process-highlight"
                      aria-hidden="true"
                      className="absolute inset-0 z-0 rounded-[1.5rem] bg-sand"
                      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 38, mass: 0.9 }}
                    />
                  )}
                  <button
                    type="button"
                    aria-pressed={current}
                    onClick={() => setActive(i)}
                    onPointerEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    className={cn(
                      /* z-10 keeps every word above the gliding highlight, whichever row it is passing. */
                      "relative z-10 flex w-full items-start gap-2 rounded-[1.5rem] px-5 py-4 text-left md:px-7 md:py-5",
                      "transition-[color,transform]",
                      EASE,
                      "focus-visible:outline-2 focus-visible:outline-cocoa",
                      current ? "translate-x-1.5 text-cocoa" : "text-dust hover:text-cocoa/70",
                    )}
                  >
                    <span className="font-serif text-[clamp(2.4rem,5.5vw,4rem)] leading-none tracking-[-0.04em]">
                      {item.title}
                    </span>
                    <span className="mt-1 font-text text-[0.85rem] tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="lg:sticky lg:top-28 lg:self-start">
            {/* Pictures: all five stacked, the current one faded in. */}
            <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem]">
              {STEPS.map((item, i) => (
                <div
                  key={item.title}
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-0 transition-[opacity,transform]",
                    EASE,
                    /* Hidden pictures pause their drifting light, so only one animates at a time. */
                    i === active ? "scale-100 opacity-100" : "scale-[1.04] opacity-0 [&_*]:[animation-play-state:paused]",
                  )}
                >
                  <Aura tone={item.tone} className="h-full w-full" />
                </div>
              ))}
              {/* The number: one glass disc, digits cross-fading inside it. */}
              <div className="absolute inset-0 grid place-items-center">
                <span className="relative grid size-28 place-items-center rounded-full border border-white/60 bg-white/70 backdrop-blur-md md:size-36">
                  {STEPS.map((item, i) => (
                    <span
                      key={item.title}
                      aria-hidden="true"
                      className={cn(
                        "absolute font-serif text-[3.2rem] leading-none tracking-[-0.04em] text-ink transition-[opacity,filter,transform] md:text-[4.2rem]",
                        EASE,
                        i === active ? "opacity-100 blur-0" : "translate-y-2 opacity-0 blur-sm",
                      )}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  ))}
                </span>
              </div>
            </div>

            {/* Captions: stacked in one grid cell so the height never jumps. */}
            <div className="mt-6 grid">
              {STEPS.map((item, i) => (
                <div
                  key={item.title}
                  aria-hidden={i !== active}
                  className={cn(
                    "col-start-1 row-start-1 transition-[opacity,transform]",
                    EASE,
                    i === active ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0",
                  )}
                >
                  <h3 className="font-text text-[1.05rem] font-medium text-cocoa">{item.title}</h3>
                  <p className="mt-2 max-w-[26rem] font-text text-[1rem] leading-[1.6] text-cocoa/60">{item.body}</p>
                </div>
              ))}
            </div>
            <a
              href="#demo"
              className="mt-5 inline-flex items-center gap-2 rounded-md font-text text-[0.95rem] text-cocoa hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cocoa"
            >
              <span aria-hidden="true">↳</span> Book a demo
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
