"use client";

import { Check, Copy, CreditCard, ExternalLink } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { FieldError, invalidClass } from "@/components/ui/form-bits";
import { createPaymentLinkAction } from "@/lib/actions/admin";
import { PRICES, formatPence } from "@/lib/admin/model";
import { cn } from "@/lib/utils";
import { QUOTA_MAX, wholeNumber } from "@/lib/validation";

const field = "h-11 w-full rounded-xl bg-white px-3.5 text-[0.92rem] text-ink focus:outline-none focus:ring-2 focus:ring-ink/20";

/*
  Card payments for one client. The team makes a Stripe payment page and
  sends its link to the client; Stripe holds the card details, and tells the
  app when the payment goes through, which adds a paid invoice below.
*/
export function CardPayments({
  clientId,
  contact,
  defaultKind,
  defaultSites,
  setupProblem,
  webhookProblem,
  subscribed,
}: {
  clientId: string;
  contact: string;
  defaultKind: "single" | "monthly";
  defaultSites: number;
  /** Why Stripe cannot be used yet, or null when it can. */
  setupProblem: string | null;
  webhookProblem: string | null;
  subscribed: boolean;
}) {
  const id = useId();
  const [kind, setKind] = useState<"single" | "monthly">(defaultKind);
  const [sites, setSites] = useState(String(defaultSites));
  const [sitesError, setSitesError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<{ url: string; total: string; recurring: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  const n = wholeNumber(sites, { label: "the number of sites", min: 1, max: QUOTA_MAX });
  const total = kind === "single" ? PRICES.singleOneOff : n.value ? PRICES.monthlyPerSite * n.value : null;

  function create() {
    if (kind === "monthly" && n.problem) {
      setSitesError(n.problem);
      document.getElementById(`${id}-sites`)?.focus();
      return;
    }
    setError(null);
    setLink(null);
    start(async () => {
      const result = await createPaymentLinkAction(clientId, { kind, sites });
      if (!result.ok) return setError(result.error);
      setLink({ url: result.url, total: result.total, recurring: result.recurring });
      setCopied(false);
    });
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (setupProblem) {
    return (
      <div className="rounded-xl bg-white/70 px-4 py-4 text-[0.9rem] leading-relaxed text-ink/70">
        <p className="text-ink">Card payments are not switched on yet.</p>
        <p className="mt-1">{setupProblem}</p>
        <p className="mt-1">Until then, record payments as invoices below.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-[#e5ca65]/40 px-2.5 py-1 text-[0.78rem] text-ink">
        Stripe test mode: no real money moves. Test card 4242 4242 4242 4242, any future date, any CVC.
      </p>

      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">What the client is paying for</legend>
        {(
          [
            ["single", "Single consultation", `${formatPence(PRICES.singleOneOff)} one-off, live for a year`],
            ["monthly", "Ongoing plan", `${formatPence(PRICES.monthlyPerSite)} per site a month`],
          ] as const
        ).map(([value, label, sub]) => (
          <label
            key={value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl bg-white px-4 py-3 ring-1 transition-shadow",
              kind === value ? "ring-2 ring-ink" : "ring-ink/10 hover:ring-ink/25",
            )}
          >
            <input type="radio" name={`${id}-kind`} value={value} checked={kind === value} onChange={() => setKind(value)} className="mt-1 accent-[#131713]" />
            <span>
              <span className="block text-[0.92rem] text-ink">{label}</span>
              <span className="block text-[0.8rem] text-ink/55">{sub}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {kind === "monthly" && (
        <div className="flex max-w-[14rem] flex-col gap-2">
          <label htmlFor={`${id}-sites`} className="text-[0.85rem] text-ink">
            Number of sites
          </label>
          <input
            id={`${id}-sites`}
            type="number"
            inputMode="numeric"
            min={1}
            max={QUOTA_MAX}
            step={1}
            value={sites}
            onChange={(event) => {
              setSites(event.target.value);
              setSitesError(null);
            }}
            aria-invalid={sitesError ? true : undefined}
            aria-describedby={sitesError ? `${id}-sites-error` : undefined}
            className={cn(field, invalidClass(sitesError))}
          />
          <FieldError id={`${id}-sites`}>{sitesError}</FieldError>
        </div>
      )}

      {subscribed && kind === "monthly" && (
        <p className="text-[0.84rem] text-ink/65">This client already has a card subscription. A new link starts a second one; change the existing one in Stripe instead.</p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={create}
          disabled={pending}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-[0.9rem] text-white hover:bg-[#2c322c] disabled:opacity-50"
        >
          <CreditCard className="size-4" aria-hidden="true" />
          {pending ? "Creating" : "Create payment link"}
        </button>
        {total !== null && (
          <span className="text-[0.88rem] text-ink/60">
            {formatPence(total)}
            {kind === "monthly" ? " a month" : ""}, before VAT
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-coral/25 px-4 py-3 text-[0.88rem] text-ink">
          {error}
        </p>
      )}

      {link && (
        <div role="status" className="flex flex-col gap-3 rounded-xl bg-white px-4 py-4">
          <p className="text-[0.9rem] text-ink">
            Send this link to {contact}. It asks for {link.total}
            {link.recurring ? " a month" : ""} and works for 24 hours.
          </p>
          <div className="flex flex-wrap gap-2">
            <input readOnly value={link.url} aria-label="Payment link" onFocus={(event) => event.currentTarget.select()} className={cn(field, "min-w-0 flex-1 bg-paper font-mono text-[0.78rem]")} />
            <button type="button" onClick={copy} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-paper px-4 text-[0.86rem] text-ink hover:bg-[#ece6e1]">
              {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
              {copied ? "Copied" : "Copy"}
            </button>
            <a href={link.url} target="_blank" rel="noreferrer noopener" className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-paper px-4 text-[0.86rem] text-ink hover:bg-[#ece6e1]">
              <ExternalLink className="size-4" aria-hidden="true" />
              Open
            </a>
          </div>
          <p className="text-[0.8rem] text-ink/55">When the client pays, a paid invoice appears below and their status becomes Active.</p>
        </div>
      )}

      {webhookProblem && <p className="text-[0.82rem] text-ink/65">Note: {webhookProblem} Payments will go through but will not show here.</p>}
    </div>
  );
}
