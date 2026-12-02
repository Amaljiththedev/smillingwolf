"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { DraftNote, focusFirst, invalidClass } from "@/components/ui/form-bits";
import { updateClientAction } from "@/lib/actions/admin";
import { PLANS, STATUS_LABELS, type Client, type ClientStatus, type PlanKey } from "@/lib/admin/model";
import { useFormDraft } from "@/lib/form-draft";
import { cn } from "@/lib/utils";
import { EMAIL_MAX, NOTES_MAX, QUOTA_MAX, checkClient, type FieldErrors } from "@/lib/validation";
import { Labeled, a11y } from "./fields";

const field = "h-11 w-full rounded-xl bg-white px-3.5 text-[0.92rem] text-ink placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-ink/20";

type Field = "plan" | "status" | "siteQuota" | "monthlyValue" | "paidUntil" | "contactName" | "contactEmail" | "notes";
const ORDER: Field[] = ["plan", "status", "siteQuota", "monthlyValue", "paidUntil", "contactName", "contactEmail", "notes"];

/* Plan, status, site limit, contact and notes for one client. Saves as one change; unsaved edits are kept as a draft. */
export function ClientSettings({ client }: { client: Client }) {
  const id = useId();
  const router = useRouter();
  const draft = useFormDraft(`client:${client.id}`, {
    plan: client.plan as string,
    status: client.status as string,
    siteQuota: String(client.siteQuota),
    monthlyValue: client.monthlyValue ? String(client.monthlyValue / 100) : "",
    contactName: client.contactName,
    contactEmail: client.contactEmail,
    notes: client.notes,
    paidUntil: client.paidUntil ?? "",
  });
  const values = draft.values;
  const plan = (values.plan in PLANS ? values.plan : client.plan) as PlanKey;
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const fieldId = (name: Field) => `${id}-${name}`;

  function change(name: Field, value: string) {
    draft.set(name, value);
    setMessage(null);
    if (errors[name]) setErrors((previous) => ({ ...previous, [name]: undefined }));
  }

  function blur(name: Field) {
    const checked = checkClient(values, name === "monthlyValue" || name === "paidUntil" ? ["plan", name] : [name]);
    setErrors((previous) => ({ ...previous, [name]: checked.ok ? undefined : checked.errors[name] }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const changes = { ...values, plan, monthlyValue: plan === "programme" ? values.monthlyValue : "", paidUntil: plan === "single" ? values.paidUntil : "" };
    const checked = checkClient(changes, ORDER);
    if (!checked.ok) {
      setErrors(checked.errors);
      setMessage({ tone: "error", text: "Check the highlighted fields." });
      focusFirst(checked.errors, ORDER, fieldId);
      return;
    }
    setErrors({});
    start(async () => {
      const result = await updateClientAction(client.id, changes);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        if (result.fields) setErrors(result.fields as FieldErrors<Field>);
        return;
      }
      draft.clear();
      setMessage({ tone: "ok", text: "Saved." });
      router.refresh();
    });
  }

  return (
    <form noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <DraftNote
        className="sm:col-span-2"
        restored={draft.restored}
        savedAt={draft.savedAt}
        onDiscard={() => {
          draft.discard();
          setErrors({});
          setMessage(null);
        }}
      />
      <Labeled id={fieldId("plan")} label="Plan" error={errors.plan}>
        <select
          {...a11y(fieldId("plan"), errors.plan)}
          value={plan}
          onChange={(event) => {
            const next = event.target.value as PlanKey;
            draft.patch({ plan: next, monthlyValue: next === "programme" ? values.monthlyValue : "" });
            setMessage(null);
          }}
          className={cn(field, invalidClass(errors.plan))}
        >
          {Object.entries(PLANS).map(([value, info]) => (
            <option key={value} value={value}>{info.label} · {info.price}</option>
          ))}
        </select>
      </Labeled>
      <Labeled id={fieldId("status")} label="Status" error={errors.status}>
        <select {...a11y(fieldId("status"), errors.status)} value={values.status} onChange={(event) => change("status", event.target.value)} className={cn(field, invalidClass(errors.status))}>
          {(Object.keys(STATUS_LABELS) as ClientStatus[]).map((value) => (
            <option key={value} value={value}>{STATUS_LABELS[value]}</option>
          ))}
        </select>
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
      {plan === "single" && (
        <Labeled id={fieldId("paidUntil")} label="Hosting paid until" note="(one-off sites; move it on to extend)" error={errors.paidUntil} className="sm:col-span-2">
          <input
            {...a11y(fieldId("paidUntil"), errors.paidUntil)}
            type="date"
            min="2000-01-01"
            max="2100-12-31"
            value={values.paidUntil}
            onChange={(event) => change("paidUntil", event.target.value)}
            onBlur={() => blur("paidUntil")}
            className={cn(field, "sm:max-w-[16rem]", invalidClass(errors.paidUntil))}
          />
        </Labeled>
      )}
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
          value={values.contactEmail}
          onChange={(event) => change("contactEmail", event.target.value)}
          onBlur={() => blur("contactEmail")}
          className={cn(field, invalidClass(errors.contactEmail))}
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
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={pending} className="h-11 rounded-xl bg-ink px-5 text-[0.92rem] text-white hover:bg-[#2c322c] disabled:opacity-50">
          {pending ? "Saving" : "Save changes"}
        </button>
        <span aria-live="polite" className={cn("text-[0.88rem]", message?.tone === "error" ? "rounded-xl bg-coral/25 px-3 py-2 text-ink" : "text-ink/60")}>
          {message?.text}
        </span>
      </div>
    </form>
  );
}
