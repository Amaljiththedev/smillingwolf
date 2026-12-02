"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { EASE_CARD } from "@/lib/motion";
import { cn } from "@/lib/utils";

/* Small building blocks shared by the landing sections. */

/** Rises and fades in once, when it scrolls into view. */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduce = useReducedMotion() ?? false;
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.9, ease: EASE_CARD, delay }}
    >
      {children}
    </motion.div>
  );
}

/** The little label above each section heading. */
export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center rounded-lg bg-sand px-3 font-text text-[0.8rem] text-cocoa",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Serif heading with an optional phrase in the muted second tone. */
export function Heading({
  id,
  lead,
  muted,
  tail,
  as: Tag = "h2",
  className,
}: {
  id?: string;
  lead: string;
  muted?: string;
  tail?: string;
  as?: "h1" | "h2";
  className?: string;
}) {
  return (
    <Tag
      id={id}
      className={cn(
        "text-balance font-serif font-normal leading-[1.02] tracking-[-0.035em] text-cocoa",
        Tag === "h1" ? "text-[clamp(2.9rem,6.4vw,5.4rem)]" : "text-[clamp(2.4rem,5vw,4rem)]",
        className,
      )}
    >
      {lead}
      {muted && <span className="text-dust"> {muted}</span>}
      {tail && <> {tail}</>}
    </Tag>
  );
}

const BUTTON = {
  dark: "bg-cocoa text-cream hover:bg-[#2c322c]",
  light: "bg-sand text-cocoa hover:bg-[#ece6e1]",
  white: "bg-cream text-cocoa hover:bg-white",
  glass: "border border-white/30 bg-white/15 text-white backdrop-blur-md hover:bg-white/25",
} as const;

/** Rounded button-styled link. */
export function ButtonLink({
  href,
  children,
  variant = "dark",
  className,
  external,
}: {
  href: string;
  children: ReactNode;
  variant?: keyof typeof BUTTON;
  className?: string;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 font-text text-[0.95rem] transition-colors duration-300",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cocoa",
        BUTTON[variant],
        className,
      )}
    >
      {children}
    </a>
  );
}
