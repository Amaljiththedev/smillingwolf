"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { DraftNote, focusFirst, invalidClass } from "@/components/ui/form-bits";
import { createInvoiceAction, setInvoiceStatusAction } from "@/lib/actions/admin";
import { PAYMENT_TERMS_DAYS, formatPence, invoiceState, type Invoice } from "@/lib/admin/model";
import { useFormDraft } from "@/lib/form-draft";
import { cn } from "@/lib/utils";
import { DESCRIPTION_MAX, TERMS_MAX_DAYS, checkInvoice, pounds, type FieldErrors } from "@/lib/validation";
import { Labeled, a11y } from "./fields";
import { Empty, InvoiceChip, formatDay } from "./ui";

const field = "h-11 w-full rounded-xl bg-white px-3.5 text-[0.92rem] text-ink placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-ink/20";
const small = "h-9 rounded-xl px-3 text-[0.82rem] transition-colors disabled:opacity-50";

/* One client's invoices: add one, mark it sent or paid, or cancel it. */
export function Invoices({ clientId, invoices, today, suggestion }: { clientId: string; invoices: Invoice[]; today: string; suggestion: { description: string; amount: string } }) {
  const id = useId();
  const router = useRouter();
  const draft = useFormDraft(`invoice:${clientId}`, { description: suggestion.description, amount: suggestion.amount, dueInDays: String(PAYMENT_TERMS_DAYS) });
  const values = draft.values;
  const [opened, setAdding] = useState(false);
  /* An unsaved invoice from earlier keeps the form open. */
  const adding = opened || draft.savedAt !== null;
  const [errors, setErrors] = useState<FieldErrors<"description" | "amount" | "dueInDays">>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function add(event: FormEvent<HTMLFormElement>, send: boolean) {
    event.preventDefault();
    if (pending) return;
    const checked = checkInvoice(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      focusFirst(checked.errors, ["description", "amount", "dueInDays"], (name) => `${id}-${name}`);
      return;
    }
    setErrors({});
    start(async () => {
      const result = await createInvoiceAction(clientId, { ...values, send });
      if (!result.ok) {
        if (result.fields) setErrors(result.fields as FieldErrors<"description" | "amount" | "dueInDays">);
        return setError(result.error);
      }
      setError(null);
      draft.discard();
      setAdding(false);
      router.refresh();
    });
  }

  function mark(id: string, status: Invoice["status"]) {
    setBusy(id);
    start(async () => {
      const result = await setInvoiceStatusAction(id, status);
      setBusy(null);
      if (!result.ok) return setError(result.error);
      setError(null);
      router.refresh();
    });
  }

  const sorted = [...invoices].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="rounded-xl bg-coral/25 px-4 py-3 text-[0.88rem] text-ink">
          {error}
        </p>
      )}

      {adding ? (
        <form
          noValidate
          onSubmit={(event) => add(event, (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "send")}
          className="grid gap-3 rounded-xl bg-white/60 p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]"
        >
          <DraftNote className="sm:col-span-3" restored={draft.restored} savedAt={draft.savedAt} onDiscard={() => { draft.discard(); setErrors({}); }} />
          <Labeled id={`${id}-description`} label="What it is for" error={errors.description} count={{ value: values.description, max: DESCRIPTION_MAX }}>
            <input
              {...a11y(`${id}-description`, errors.description)}
              maxLength={DESCRIPTION_MAX}
              value={values.description}
              onChange={(event) => {
                draft.set("description", event.target.value);
                if (errors.description) setErrors((previous) => ({ ...previous, description: undefined }));
              }}
              className={cn(field, invalidClass(errors.description))}
            />
          </Labeled>
          <Labeled id={`${id}-amount`} label="Amount (£, before VAT)" error={errors.amount}>
            <input
              {...a11y(`${id}-amount`, errors.amount)}
              inputMode="decimal"
              maxLength={14}
              value={values.amount}
              onChange={(event) => {
                draft.set("amount", event.target.value);
                if (errors.amount) setErrors((previous) => ({ ...previous, amount: undefined }));
              }}
              onBlur={() => values.amount.trim() && setErrors((previous) => ({ ...previous, amount: pounds(values.amount, { label: "the amount" }).problem ?? undefined }))}
              className={cn(field, invalidClass(errors.amount))}
            />
          </Labeled>
          <Labeled id={`${id}-dueInDays`} label="Pay within (days)" error={errors.dueInDays}>
            <input
              {...a11y(`${id}-dueInDays`, errors.dueInDays)}
              type="number"
              inputMode="numeric"
              min={0}
              max={TERMS_MAX_DAYS}
              step={1}
              value={values.dueInDays}
              onChange={(event) => {
                draft.set("dueInDays", event.target.value);
                if (errors.dueInDays) setErrors((previous) => ({ ...previous, dueInDays: undefined }));
              }}
              className={cn(field, invalidClass(errors.dueInDays))}
            />
          </Labeled>
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <button type="submit" value="send" disabled={pending} className="h-11 rounded-xl bg-ink px-5 text-[0.9rem] text-white hover:bg-[#2c322c] disabled:opacity-50">
              Add and mark as sent
            </button>
            <button type="submit" value="draft" disabled={pending} className="h-11 rounded-xl bg-white px-5 text-[0.9rem] text-ink hover:bg-[#ece6e1] disabled:opacity-50">
              Save as draft
            </button>
            <button
              type="button"
              onClick={() => {
                draft.discard();
                setErrors({});
                setAdding(false);
              }}
              className="h-11 rounded-xl px-4 text-[0.9rem] text-ink/60 hover:text-ink"
            >
              {draft.savedAt ? "Discard" : "Cancel"}
            </button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="h-11 self-start rounded-xl bg-white px-5 text-[0.9rem] text-ink hover:bg-[#ece6e1]">
          Add an invoice
        </button>
      )}

      {sorted.length === 0 ? (
        <Empty>No invoices yet.</Empty>
      ) : (
        <ul className="flex flex-col gap-2">
          {sorted.map((invoice) => {
            const state = invoiceState(invoice, today);
            const working = busy === invoice.id;
            return (
              <li key={invoice.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-white px-4 py-3", working && "opacity-60")}>
                <span className="min-w-[12rem] flex-1">
                  <span className="block text-[0.92rem] text-ink">{invoice.description}</span>
                  <span className="block text-[0.8rem] text-ink/50">
                    {invoice.number} · issued {formatDay(invoice.issuedAt)}
                    {state === "paid" ? ` · paid ${formatDay(invoice.paidAt)}` : state === "void" ? "" : ` · due ${formatDay(invoice.dueAt)}`}
                  </span>
                </span>
                <InvoiceChip state={state} />
                <span className="w-24 text-right text-[0.95rem] tabular-nums text-ink">{formatPence(invoice.amount)}</span>
                <span className="flex gap-1.5">
                  {invoice.status === "draft" && (
                    <button type="button" disabled={working} onClick={() => mark(invoice.id, "sent")} className={cn(small, "bg-paper text-ink hover:bg-[#ece6e1]")}>
                      Mark sent
                    </button>
                  )}
                  {(invoice.status === "sent" || invoice.status === "draft") && (
                    <button type="button" disabled={working} onClick={() => mark(invoice.id, "paid")} className={cn(small, "bg-ink text-white hover:bg-[#2c322c]")}>
                      Mark paid
                    </button>
                  )}
                  {invoice.status !== "paid" && invoice.status !== "void" && (
                    <button type="button" disabled={working} onClick={() => mark(invoice.id, "void")} className={cn(small, "text-ink/55 hover:bg-paper hover:text-ink")}>
                      Cancel
                    </button>
                  )}
                  {invoice.status === "paid" && (
                    <button type="button" disabled={working} onClick={() => mark(invoice.id, "sent")} className={cn(small, "text-ink/55 hover:bg-paper hover:text-ink")} title="If it was marked paid by mistake">
                      Undo paid
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
