"use client";

import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition, type FormEvent } from "react";
import { DraftNote, FieldError, focusFirst, invalidClass } from "@/components/ui/form-bits";
import { createClientSiteAction } from "@/lib/actions/admin";
import { useFormDraft } from "@/lib/form-draft";
import { siteAddress, slugify, slugProblem } from "@/lib/site-address";
import { cn } from "@/lib/utils";
import { checkNewSite, type FieldErrors } from "@/lib/validation";

const field = "h-11 w-full rounded-xl bg-paper px-3.5 text-[0.92rem] text-ink placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-ink/20";

/* "Create a site" on a client's admin page: within their site limit, linked to them, and optionally inviting their contact. */
export function ClientSite({
  clientId,
  clientName,
  contactEmail,
  blocked,
  base,
  sitesDomain,
}: {
  clientId: string;
  clientName: string;
  contactEmail: string;
  /** Why no site can be added (closed, at the limit), or null. */
  blocked: string | null;
  base: string;
  sitesDomain: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<{ site: string; invited: boolean; note: string | null } | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={Boolean(blocked)}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-ink px-4 text-[0.86rem] text-white hover:bg-[#2c322c] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="size-4" aria-hidden="true" />
          Create a site
        </button>
        {blocked && <span className="text-[0.82rem] text-ink/60">{blocked}</span>}
      </div>
      {done && (
        <p role="status" className="rounded-xl bg-[#c2c698]/35 px-4 py-3 text-[0.86rem] text-ink">
          Created {done.site}
          {done.invited ? ` and invited ${contactEmail}` : ""}.{" "}
          <Link href={`/builder/${done.site}`} className="underline underline-offset-4">
            Open it in the builder
          </Link>
          {done.note && <span className="mt-1 block text-ink/75">{done.note}</span>}
        </p>
      )}
      {open && (
        <Dialog
          clientId={clientId}
          clientName={clientName}
          contactEmail={contactEmail}
          base={base}
          sitesDomain={sitesDomain}
          onClose={() => setOpen(false)}
          onDone={(result) => {
            setOpen(false);
            setDone(result);
          }}
        />
      )}
    </div>
  );
}

function Dialog({
  clientId,
  clientName,
  contactEmail,
  base,
  sitesDomain,
  onClose,
  onDone,
}: {
  clientId: string;
  clientName: string;
  contactEmail: string;
  base: string;
  sitesDomain: string | null;
  onClose: () => void;
  onDone: (result: { site: string; invited: boolean; note: string | null }) => void;
}) {
  const id = useId();
  const router = useRouter();
  const draft = useFormDraft(`client-site:${clientId}`, { name: "", slug: "", slugEdited: false as boolean, invite: true as boolean });
  const { name, slug, slugEdited, invite } = draft.values;
  const [errors, setErrors] = useState<FieldErrors<"name" | "slug">>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const problem = errors.slug ?? (slug ? slugProblem(slug) : null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !pending && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const checked = checkNewSite({ name, slug });
    if (!checked.ok) {
      setErrors(checked.errors);
      focusFirst(checked.errors, ["name", "slug"], (key) => `${id}-${key}`);
      return;
    }
    setErrors({});
    setError(null);
    start(async () => {
      const result = await createClientSiteAction(clientId, { ...checked.value, invite });
      if (!result.ok) {
        setError(result.error);
        if (result.fields) setErrors(result.fields as FieldErrors<"name" | "slug">);
        return;
      }
      draft.clear();
      router.refresh();
      onDone({ site: result.site, invited: result.invited, note: result.note });
    });
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
      <form noValidate onSubmit={submit} className="max-h-[calc(100svh-2rem)] w-full max-w-[30rem] overflow-y-auto rounded-[1.75rem] bg-white p-6 shadow-2xl md:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={`${id}-title`} className="font-serif text-[1.9rem] font-normal leading-none tracking-[-0.035em] text-ink">
              New site
            </h2>
            <p className="mt-2 text-[0.86rem] text-ink/60">For {clientName}. It counts towards their site limit.</p>
          </div>
          <button type="button" onClick={onClose} disabled={pending} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-xl text-ink/50 hover:bg-paper hover:text-ink">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <DraftNote className="mt-5" restored={draft.restored} savedAt={draft.savedAt} onDiscard={() => { draft.discard(); setErrors({}); }} />

        <div className="mt-5 flex flex-col gap-2">
          <label htmlFor={`${id}-name`} className="text-[0.85rem] text-ink">
            Site name
          </label>
          <input
            id={`${id}-name`}
            autoFocus
            maxLength={80}
            placeholder="Millbrook Yards"
            value={name}
            onChange={(event) => {
              const next = event.target.value;
              draft.patch(slugEdited ? { name: next } : { name: next, slug: slugify(next) });
              if (errors.name) setErrors((previous) => ({ ...previous, name: undefined }));
            }}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${id}-name-error` : undefined}
            className={cn(field, invalidClass(errors.name))}
          />
          <FieldError id={`${id}-name`}>{errors.name}</FieldError>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <label htmlFor={`${id}-slug`} className="text-[0.85rem] text-ink">
            Web address
          </label>
          <input
            id={`${id}-slug`}
            maxLength={40}
            spellCheck={false}
            value={slug}
            onChange={(event) => {
              const next = event.target.value.toLowerCase().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-{2,}/g, "-");
              draft.patch({ slug: next, slugEdited: true });
              if (errors.slug) setErrors((previous) => ({ ...previous, slug: undefined }));
            }}
            aria-invalid={problem ? true : undefined}
            aria-describedby={`${id}-slug-hint`}
            className={cn(field, "font-mono text-[0.86rem]", invalidClass(problem))}
          />
          <p id={`${id}-slug-hint`} className={cn("text-[0.78rem]", problem ? "text-[#b3261e]" : "text-ink/55")}>
            {problem ?? siteAddress(slug || "site-name", { sitesDomain, base }).display}
          </p>
        </div>

        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl bg-paper px-4 py-3">
          <input type="checkbox" checked={invite} onChange={(event) => draft.set("invite", event.target.checked)} className="mt-1 size-4 accent-[#131713]" />
          <span className="text-[0.88rem] text-ink">
            Invite {contactEmail}
            <span className="block text-[0.8rem] text-ink/55">Makes their login if they have none, and emails a link to choose a password.</span>
          </span>
        </label>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-coral/25 px-4 py-3 text-[0.88rem] text-ink">
            {error}
          </p>
        )}

        <div className="mt-6 flex gap-2">
          <button type="button" onClick={onClose} disabled={pending} className="h-12 flex-1 rounded-xl bg-paper text-[0.92rem] text-ink hover:bg-[#ece6e1]">
            Cancel
          </button>
          <button type="submit" disabled={pending} className="h-12 flex-1 rounded-xl bg-ink text-[0.92rem] text-white hover:bg-[#2c322c] disabled:opacity-50">
            {pending ? "Creating" : "Create site"}
          </button>
        </div>
      </form>
    </div>
  );
}
