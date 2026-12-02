"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition, type FormEvent } from "react";
import { DraftNote, focusFirst, invalidClass } from "@/components/ui/form-bits";
import { createClientAction } from "@/lib/actions/admin";
import { KIND_LABELS, PLANS, TRIAL_DAYS, type PlanKey } from "@/lib/admin/model";
import { useFormDraft } from "@/lib/form-draft";
import { cn } from "@/lib/utils";
import { EMAIL_MAX, NOTES_MAX, QUOTA_MAX, checkClient, type FieldErrors } from "@/lib/validation";
import { Labeled, a11y } from "./fields";

const field = "h-11 w-full rounded-xl bg-paper px-3.5 text-[0.92rem] text-ink placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-ink/20";

/* "Add a client": a dialog with the client's details, plan and site limit. */
export function NewClient({ startOpen = false }: { startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-[0.92rem] text-white transition-colors hover:bg-[#2c322c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <Plus className="size-4" aria-hidden="true" />
        Add a client
      </button>
      {open && <Dialog onClose={() => setOpen(false)} />}
    </>
  );
}

type Field = "name" | "kind" | "plan" | "contactName" | "contactEmail" | "siteQuota" | "monthlyValue" | "notes";
const ORDER: Field[] = ["name", "kind", "plan", "contactName", "contactEmail", "siteQuota", "monthlyValue", "notes"];

const START = {
  name: "",
  kind: "council",
  plan: "monthly",
  contactName: "",
  contactEmail: "",
  siteQuota: String(PLANS.monthly.defaultQuota),
  monthlyValue: "",
  notes: "",
};

function Dialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const router = useRouter();
  /* What is typed is kept in this browser until the client is added or the draft discarded. */
  const draft = useFormDraft("new-client", START);
  const values = draft.values;
  const plan = (values.plan in PLANS ? values.plan : "monthly") as PlanKey;
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fieldId = (field: Field) => `${id}-${field}`;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !pending && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  function change(field: Field, value: string) {
    draft.set(field, value);
    if (errors[field]) setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  /* Check one field when it is left, with the same rule the server uses. */
  function blur(field: Field) {
    if (!String(values[field]).trim()) return;
    const checked = checkClient(values, field === "monthlyValue" ? ["plan", "monthlyValue"] : [field]);
    setErrors((previous) => ({ ...previous, [field]: checked.ok ? undefined : checked.errors[field] }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const checked = checkClient({ ...values, status: plan === "trial" ? "trial" : "active" }, ORDER);
    if (!checked.ok) {
      setErrors(checked.errors);
      setError(null);
      focusFirst(checked.errors, ORDER, fieldId);
      return;
    }
    setErrors({});
    start(async () => {
      const result = await createClientAction({ ...values, plan });
      if (!result.ok) {
        setError(result.error);
        if (result.fields) setErrors(result.fields as FieldErrors<Field>);
        return;
      }
      draft.clear();
      router.push(`/admin/clients/${result.id}`);
    });
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
      <form noValidate onSubmit={submit} className="max-h-[calc(100svh-2rem)] w-full max-w-[34rem] overflow-y-auto rounded-[1.75rem] bg-white p-6 shadow-2xl md:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={`${id}-title`} className="font-serif text-[1.9rem] font-normal leading-none tracking-[-0.035em] text-ink">Add a client</h2>
            <p className="mt-2 text-[0.88rem] text-ink/60">Their account, plan and how many consultation sites they can have.</p>
          </div>
          <button type="button" onClick={onClose} disabled={pending} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-xl text-ink/50 hover:bg-paper hover:text-ink">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <DraftNote className="mt-5" restored={draft.restored} savedAt={draft.savedAt} onDiscard={() => { draft.discard(); setErrors({}); setError(null); }} />

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Labeled id={fieldId("name")} label="Client name" error={errors.name} count={{ value: values.name, max: 120 }} className="sm:col-span-2">
            <input
              {...a11y(fieldId("name"), errors.name)}
              autoFocus
              autoComplete="organization"
              maxLength={120}
              placeholder="Riverside Borough Council"
              value={values.name}
              onChange={(event) => change("name", event.target.value)}
              onBlur={() => blur("name")}
              className={cn(field, invalidClass(errors.name))}
            />
          </Labeled>
          <Labeled id={fieldId("kind")} label="Type" error={errors.kind}>
            <select {...a11y(fieldId("kind"), errors.kind)} value={values.kind} onChange={(event) => change("kind", event.target.value)} className={cn(field, invalidClass(errors.kind))}>
              {Object.entries(KIND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </Labeled>
          <Labeled id={fieldId("plan")} label="Plan" error={errors.plan}>
            <select
              {...a11y(fieldId("plan"), errors.plan)}
              value={plan}
              onChange={(event) => {
                const next = event.target.value as PlanKey;
                /* A new plan brings its usual site limit; programmes keep their monthly value. */
                draft.patch({ plan: next, siteQuota: String(PLANS[next].defaultQuota), monthlyValue: next === "programme" ? values.monthlyValue : "" });
                setErrors((previous) => ({ ...previous, plan: undefined, siteQuota: undefined, monthlyValue: undefined }));
              }}
              className={cn(field, invalidClass(errors.plan))}
            >
              {Object.entries(PLANS).map(([value, info]) => (
                <option key={value} value={value}>{info.label} · {info.price}</option>
              ))}
            </select>
          </Labeled>
          <Labeled id={fieldId("contactName")} label="Contact name" error={errors.contactName}>
            <input
              {...a11y(fieldId("contactName"), errors.contactName)}
              autoComplete="off"
              maxLength={120}
              value={values.contactName}
              onChange={(event) => change("contactName", event.target.value)}
              onBlur={() => blur("contactName")}
              className={cn(field, invalidClass(errors.contactName))}
            />
          </Labeled>
          <Labeled id={fieldId("contactEmail")} label="Contact email" error={errors.contactEmail}>
            <input
              {...a11y(fieldId("contactEmail"), errors.contactEmail)}
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={EMAIL_MAX}
              placeholder="name@council.gov.uk"
              value={values.contactEmail}
              onChange={(event) => change("contactEmail", event.target.value)}
              onBlur={() => blur("contactEmail")}
              className={cn(field, invalidClass(errors.contactEmail))}
            />
          </Labeled>
          <Labeled id={fieldId("siteQuota")} label="Site limit" error={errors.siteQuota}>
            <input
              {...a11y(fieldId("siteQuota"), errors.siteQuota)}
              type="number"
              inputMode="numeric"
              min={0}
              max={QUOTA_MAX}
              step={1}
              value={values.siteQuota}
              onChange={(event) => change("siteQuota", event.target.value)}
              onBlur={() => blur("siteQuota")}
              className={cn(field, invalidClass(errors.siteQuota))}
            />
          </Labeled>
          <Labeled id={fieldId("monthlyValue")} label="Monthly value (£, programmes)" error={errors.monthlyValue} className={cn(plan !== "programme" && "opacity-40")}>
            <input
              {...a11y(fieldId("monthlyValue"), errors.monthlyValue)}
              inputMode="decimal"
              maxLength={14}
              disabled={plan !== "programme"}
              placeholder="850"
              value={values.monthlyValue}
              onChange={(event) => change("monthlyValue", event.target.value)}
              onBlur={() => blur("monthlyValue")}
              className={cn(field, invalidClass(errors.monthlyValue))}
            />
          </Labeled>
          <Labeled id={fieldId("notes")} label="Notes" note="(only the team sees these)" error={errors.notes} count={{ value: values.notes, max: NOTES_MAX }} className="sm:col-span-2">
            <textarea
              {...a11y(fieldId("notes"), errors.notes)}
              rows={3}
              maxLength={NOTES_MAX}
              value={values.notes}
              onChange={(event) => change("notes", event.target.value)}
              onBlur={() => blur("notes")}
              className={cn(field, "h-auto py-3", invalidClass(errors.notes))}
            />
          </Labeled>
        </div>

        {plan === "trial" && <p className="mt-4 rounded-xl bg-[#bfe9ff]/60 px-4 py-3 text-[0.85rem] text-ink">Trials can build but not publish, and end after {TRIAL_DAYS} days.</p>}
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-coral/25 px-4 py-3 text-[0.88rem] text-ink">
            {error}
          </p>
        )}

        <div className="mt-6 flex gap-2">
          <button type="button" onClick={onClose} disabled={pending} className="h-12 flex-1 rounded-xl bg-paper text-[0.92rem] text-ink hover:bg-[#ece6e1]">
            {draft.savedAt ? "Close, keep draft" : "Cancel"}
          </button>
          <button type="submit" disabled={pending} className="h-12 flex-1 rounded-xl bg-ink text-[0.92rem] text-white hover:bg-[#2c322c] disabled:opacity-50">
            {pending ? "Adding" : "Add client"}
          </button>
        </div>
      </form>
    </div>
  );
}
