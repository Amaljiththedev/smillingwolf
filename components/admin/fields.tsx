"use client";

import { CharCount, FieldError } from "@/components/ui/form-bits";
import { cn } from "@/lib/utils";

/* A labelled admin field with its error and, for long text, a character count. */
export function Labeled({
  id,
  label,
  note,
  error,
  count,
  className,
  children,
}: {
  id: string;
  label: string;
  note?: string;
  error?: string;
  count?: { value: string; max: number };
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[0.85rem] text-ink">
          {label} {note && <span className="text-ink/45">{note}</span>}
        </label>
        {count && <CharCount value={count.value} max={count.max} />}
      </div>
      {children}
      <FieldError id={id}>{error}</FieldError>
    </div>
  );
}

/** The attributes that link an input to its error message. */
export function a11y(id: string, error?: string) {
  return {
    id,
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  };
}
