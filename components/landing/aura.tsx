import type { CSSProperties, ReactNode } from "react";
import type { AuraTone } from "@/lib/landing";
import { cn } from "@/lib/utils";

/*
  A soft, out-of-focus field of colour with film grain: the landing page's
  imagery, drawn in CSS so there are no photos to license or load.
  Each tone is a base colour plus a few blurred light sources that drift slowly
  (still for people who prefer reduced motion).
*/

type Light = { colour: string; x: string; y: string; size: string; delay?: string };

/*
  Colours are the Smiling Wolf accents (brand tokens artifact). Ink-based tones
  (lagoon, dusk, ember, night) carry white text, so their lights are partly
  transparent and the ink stays dominant under the words. Light tones (dawn,
  meadow) carry ink text.
*/
const TONES: Record<AuraTone, { base: string; lights: Light[] }> = {
  dawn: {
    base: "#ffd2bf",
    lights: [
      { colour: "#d9bfff", x: "88%", y: "8%", size: "70%" },
      { colour: "#edffc0", x: "8%", y: "30%", size: "60%", delay: "-5s" },
      { colour: "#ff8c88", x: "52%", y: "55%", size: "50%", delay: "-9s" },
      { colour: "#bfe9ff", x: "30%", y: "100%", size: "55%", delay: "-13s" },
    ],
  },
  lagoon: {
    base: "#131713",
    lights: [
      { colour: "rgba(191, 233, 255, 0.55)", x: "85%", y: "15%", size: "75%" },
      { colour: "rgba(237, 255, 192, 0.4)", x: "8%", y: "95%", size: "65%", delay: "-6s" },
      { colour: "rgba(255, 140, 136, 0.35)", x: "50%", y: "55%", size: "30%", delay: "-11s" },
    ],
  },
  dusk: {
    base: "#131713",
    lights: [
      { colour: "rgba(217, 191, 255, 0.6)", x: "80%", y: "20%", size: "75%" },
      { colour: "rgba(255, 140, 136, 0.5)", x: "15%", y: "85%", size: "65%", delay: "-7s" },
      { colour: "rgba(255, 210, 191, 0.35)", x: "45%", y: "40%", size: "35%", delay: "-4s" },
    ],
  },
  ember: {
    base: "#131713",
    lights: [
      { colour: "rgba(255, 140, 136, 0.6)", x: "50%", y: "10%", size: "70%" },
      { colour: "rgba(255, 210, 191, 0.4)", x: "12%", y: "85%", size: "55%", delay: "-8s" },
      { colour: "rgba(229, 202, 101, 0.35)", x: "90%", y: "90%", size: "50%", delay: "-12s" },
    ],
  },
  night: {
    base: "#131713",
    lights: [
      { colour: "rgba(194, 198, 152, 0.35)", x: "50%", y: "45%", size: "50%" },
      { colour: "rgba(30, 34, 31, 1)", x: "15%", y: "20%", size: "55%", delay: "-6s" },
      { colour: "rgba(247, 243, 240, 0.18)", x: "58%", y: "40%", size: "18%", delay: "-10s" },
    ],
  },
  meadow: {
    base: "#edffc0",
    lights: [
      { colour: "#c2c698", x: "85%", y: "80%", size: "65%" },
      { colour: "#bfe9ff", x: "90%", y: "5%", size: "50%", delay: "-4s" },
      { colour: "#ffd2bf", x: "15%", y: "15%", size: "55%", delay: "-7s" },
      { colour: "#e5ca65", x: "55%", y: "45%", size: "25%", delay: "-11s" },
    ],
  },
};

export function Aura({
  tone,
  className,
  children,
}: {
  tone: AuraTone;
  className?: string;
  children?: ReactNode;
}) {
  const { base, lights } = TONES[tone];
  return (
    <div className={cn("lp-grain relative isolate overflow-hidden", className)} style={{ backgroundColor: base }}>
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        {lights.map((light, i) => (
          <span
            key={i}
            className="absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl motion-safe:animate-drift"
            style={
              {
                left: light.x,
                top: light.y,
                width: light.size,
                background: `radial-gradient(circle, ${light.colour} 0%, transparent 68%)`,
                animationDelay: light.delay,
              } as CSSProperties
            }
          />
        ))}
      </div>
      {children}
    </div>
  );
}
