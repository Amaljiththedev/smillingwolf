"use client";

import { RotateCcw } from "lucide-react";
import type { FieldErrors } from "@/lib/validation";
import { cn } from "@/lib/utils";

/*
  Small shared pieces for forms: the message under a field, the attributes
  that tie a field to it, a character count, and the "draft kept" note.
*/

/** aria-invalid and aria-describedby for a field, given the form's errors. */
export function invalidProps<K extends string>(errors: FieldErrors<K>, name: K, id: string, hint?: string) {
  const described = [errors[name] ? `${id}-error` : null, hint].filter(Boolean).join(" ");
  return {
    "aria-invalid": errors[name] ? (true as const) : undefined,
    "aria-describedby": described || undefined,
  };
}

/** Red edge on a field with a problem. */
export function invalidClass(problem: string | undefined | null): string {
  return problem ? "ring-2 ring-[#d4403a]/70 focus:ring-[#d4403a]" : "";
}

export function FieldError({ id, children }: { id: string; children?: string | null }) {
  if (!children) return null;
  return (
    <p id={`${id}-error`} className="flex items-start gap-1.5 text-[0.8rem] leading-snug text-ink">
      <span className="mt-[0.4rem] inline-block size-1.5 shrink-0 rounded-full bg-[#d4403a]" aria-hidden="true" />
      {children}
    </p>
  );
}

/** "12 / 120" under a field, turning red past the limit. Only shown once someone is near it. */
export function CharCount({ value, max, id }: { value: string; max: number; id?: string }) {
  const count = [...value].length;
  if (count < max * 0.8) return null;
  return (
    <span id={id} className={cn("text-[0.74rem] tabular-nums", count > max ? "text-[#b3261e]" : "text-ink/50")} aria-live="polite">
      {count} / {max}
    </span>
  );
}

/** Moves focus to the first field with a problem, in the order the form lists them. */
export function focusFirst<K extends string>(errors: FieldErrors<K>, order: readonly K[], id: (name: K) => string) {
  const first = order.find((name) => errors[name]);
  if (first) document.getElementById(id(first))?.focus();
}

function time(savedAt: number): string {
  const date = new Date(savedAt);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + ", " + date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** Tells people their unsaved input is being kept, and lets them throw it away. */
export function DraftNote({
  restored,
  savedAt,
  onDiscard,
  className,
}: {
  restored: boolean;
  savedAt: number | null;
  onDiscard: () => void;
  className?: string;
}) {
  if (savedAt === null) return null;
  return (
    <p role="status" className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-[#e5ca65]/35 px-3.5 py-2.5 text-[0.82rem] text-ink", className)}>
      <span className="min-w-0 flex-1">
        {restored ? `Your unsaved draft from ${time(savedAt)} is back.` : "Not saved yet. A draft is kept in this browser."}
      </span>
      <button
        type="button"
        onClick={onDiscard}
        className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/70 px-2.5 text-[0.78rem] text-ink hover:bg-white focus-visible:outline-2 focus-visible:outline-ink"
      >
        <RotateCcw className="size-3" aria-hidden="true" />
        Discard draft
      </button>
    </p>
  );
}
