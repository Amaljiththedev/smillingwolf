import { PRODUCT } from "@/lib/brand";

/*
  Shown instead of a consultation once its client's grace period is over
  (decision 5). It replaces the page for visitors only; the team can still
  open the site in the builder.
*/
export function SiteWarning() {
  return (
    <main className="grid min-h-svh place-items-center bg-cream px-5 py-16 font-text text-ink">
      <div className="w-full max-w-[34rem] rounded-[1.75rem] bg-white p-8 md:p-10">
        <span className="inline-flex h-8 items-center rounded-lg bg-coral/40 px-3 text-[0.8rem] text-ink">Consultation unavailable</span>
        <h1 className="mt-5 text-balance font-serif text-[clamp(2rem,4vw,2.8rem)] font-normal leading-[1.05] tracking-[-0.035em]">
          This consultation is no longer available
        </h1>
        <p className="mt-4 text-[1rem] leading-[1.6] text-ink/70">
          The account that runs this consultation site has not been renewed.
        </p>
        <p className="mt-4 rounded-xl bg-paper px-4 py-3 text-[0.95rem] leading-[1.6] text-ink">
          <strong className="font-medium">If you run this consultation:</strong> all of its data, including the responses and comments
          it has collected, will be removed unless you get in touch with the {PRODUCT.maker} team.
        </p>
        <p className="mt-6 text-[0.85rem] text-ink/50">
          {PRODUCT.name} by {PRODUCT.maker}
        </p>
      </div>
    </main>
  );
}
