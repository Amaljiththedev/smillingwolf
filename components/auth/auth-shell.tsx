import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Aura } from "@/components/landing/aura";
import { ChecklistVisual } from "@/components/ui/feature-ui-row";
import { PRODUCT } from "@/lib/brand";

/* The two-column frame shared by log in, forgot password and choose a password,
   in the landing page's style: paper, serif heading, a soft colour field beside. */
export function AuthShell({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <main className="grid min-h-svh w-full grid-cols-[minmax(0,1fr)] bg-cream font-text text-cocoa lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Form column */}
      <div className="flex flex-col px-5 pb-8 pt-[max(1.25rem,env(safe-area-inset-top))] md:px-8">
        <header className="flex h-[52px] items-center justify-between gap-4">
          <Link
            href="/"
            className="rounded-md font-serif text-[1.7rem] leading-none tracking-[-0.04em] text-cocoa focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cocoa"
          >
            {PRODUCT.name}
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sand px-4 text-[0.92rem] text-cocoa transition-colors hover:bg-[#ece6e1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cocoa"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to site
          </Link>
        </header>

        <div className="flex flex-1 items-center py-12">
          <div className="mx-auto w-full max-w-[25rem]">
            <span className="inline-flex h-8 items-center rounded-lg bg-sand px-3 text-[0.8rem] text-cocoa">{eyebrow}</span>
            <h1 className="mt-5 text-balance font-serif text-[clamp(2.4rem,4.5vw,3.4rem)] font-normal leading-[1.02] tracking-[-0.035em]">
              {title}
            </h1>
            <p className="mt-4 text-[1.02rem] leading-[1.6] text-cocoa/60">{intro}</p>
            <div className="mt-8">{children}</div>
          </div>
        </div>

        <p className="text-center text-[0.82rem] text-cocoa/50 lg:text-left">© {PRODUCT.maker} Ltd</p>
      </div>

      {/* Brand panel */}
      <div className="hidden p-3 lg:block">
        <Aura tone="dawn" className="flex h-full flex-col items-center justify-center gap-10 rounded-[2rem] p-10">
          <p className="max-w-[16ch] text-center font-serif text-[clamp(2rem,3.2vw,2.9rem)] leading-[1.05] tracking-[-0.035em] text-cocoa">
            Every consultation, in one place.
          </p>
          <div className="rounded-[1.4rem] border border-white/40 bg-white/30 p-2 backdrop-blur-md">
            <ChecklistVisual
              title="Your consultations"
              rows={[
                { label: "Millbrook Yards", value: "Live" },
                { label: "Canal-side homes", value: "Live" },
                { label: "Station Quarter", value: "Draft", done: false },
              ]}
            />
          </div>
        </Aura>
      </div>
    </main>
  );
}

/** A small dot-led line for errors and confirmations under a form. */
export function FormNote({ children, tone = "error" }: { children: React.ReactNode; tone?: "error" | "ok" }) {
  return (
    <p role="status" className="text-[0.88rem] text-ink">
      <span
        className={`mr-1.5 inline-block size-1.5 rounded-full align-middle ${tone === "ok" ? "bg-ink" : "bg-coral"}`}
        aria-hidden="true"
      />
      {children}
    </p>
  );
}

export const authInputClass =
  "h-12 w-full rounded-xl border bg-[#ffffff] px-4 text-[1rem] text-ink placeholder:text-ink/40 transition-[border-color,box-shadow] duration-200 focus:outline-none focus:ring-2 focus:ring-ink/70 focus:ring-offset-1 focus:ring-offset-cream";

export const authButtonClass =
  "group mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ink px-5 text-[1rem] text-white transition-colors duration-300 hover:bg-[#2c322c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-wait disabled:opacity-70";

export const authLinkClass =
  "text-ink/70 underline decoration-ink/30 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
