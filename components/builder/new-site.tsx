"use client";

import { Globe, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { CharCount, DraftNote, FieldError, focusFirst, invalidClass } from "@/components/ui/form-bits";
import { createSite } from "@/lib/actions/pages";
import { useFormDraft } from "@/lib/form-draft";
import { siteAddress, slugProblem, slugify } from "@/lib/site-address";
import { cn } from "@/lib/utils";
import { checkNewSite, titleProblem, tidy, type FieldErrors } from "@/lib/validation";

/*
  "New site": a name, and the web address it gets. The address follows the
  name until it is edited by hand. WordPress makes the scheme's site and the
  editor opens on it.
*/

export function NewSite({ base, sitesDomain, disabledReason }: { base: string; sitesDomain: string | null; disabledReason: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={Boolean(disabledReason)}
        title={disabledReason ?? undefined}
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-[0.92rem] text-white",
          "transition-colors duration-200 hover:bg-[#2c322c] disabled:cursor-not-allowed disabled:opacity-40",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
        )}
      >
        <Plus className="size-4" aria-hidden="true" />
        New site
      </button>
      {open && <NewSiteDialog base={base} sitesDomain={sitesDomain} onClose={() => setOpen(false)} />}
    </>
  );
}

function NewSiteDialog({ base, sitesDomain, onClose }: { base: string; sitesDomain: string | null; onClose: () => void }) {
  const router = useRouter();
  const titleId = useId();
  const nameId = useId();
  const slugId = useId();
  /* Kept as a draft, so closing the dialog or reloading does not lose it. */
  const draft = useFormDraft("new-site", { name: "", slug: "", slugEdited: false as boolean });
  const { name, slug, slugEdited } = draft.values;
  const [errors, setErrors] = useState<FieldErrors<"name" | "slug">>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  const address = siteAddress(slug || "your-site-name", { sitesDomain, base }).display;
  const root = base.replace(/^https?:\/\//, "");
  /* The address is checked as it is typed; the name once the field is left or the form is sent. */
  const problem = errors.slug ?? (slug ? slugProblem(slug) : null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    const checked = checkNewSite({ name, slug });
    if (!checked.ok) {
      setErrors(checked.errors);
      focusFirst(checked.errors, ["name", "slug"], (field) => (field === "name" ? nameId : slugId));
      return;
    }
    setErrors({});
    setError(null);
    start(async () => {
      const result = await createSite(checked.value);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      draft.clear();
      router.push(`/builder/${result.data.id}`);
    });
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <form noValidate onSubmit={submit} className="w-full max-w-[30rem] rounded-[1.75rem] bg-white p-6 shadow-2xl md:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="font-serif text-[1.9rem] font-normal leading-none tracking-[-0.035em] text-ink">
              New site
            </h2>
            <p className="mt-1 text-[0.82rem] leading-snug text-ink/60">Name the consultation. Its web address comes from the name.</p>
          </div>
          <button type="button" onClick={onClose} disabled={pending} aria-label="Close" className="grid size-8 shrink-0 place-items-center rounded-full text-ink/50 hover:bg-ink/5 hover:text-ink">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <DraftNote className="mt-5" restored={draft.restored} savedAt={draft.savedAt} onDiscard={() => { draft.discard(); setErrors({}); }} />

        <div className="mt-6 flex items-baseline justify-between gap-3">
          <label htmlFor={nameId} className="block text-[0.85rem] text-ink">
            Site name
          </label>
          <CharCount value={name} max={80} />
        </div>
        <input
          id={nameId}
          autoFocus
          value={name}
          maxLength={80}
          placeholder="Millbrook Yards"
          onChange={(event) => {
            const next = event.target.value;
            draft.patch(slugEdited ? { name: next } : { name: next, slug: slugify(next) });
            if (errors.name || errors.slug) setErrors({});
          }}
          onBlur={() => name.trim() && setErrors((previous) => ({ ...previous, name: titleProblem(tidy(name), { label: "the site name", max: 80 }) ?? undefined }))}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${nameId}-error` : undefined}
          className={cn("mt-2 h-12 w-full rounded-xl bg-paper px-4 text-[0.95rem] text-ink outline-none focus:ring-2 focus:ring-ink/20", invalidClass(errors.name))}
        />
        <div className="mt-1.5"><FieldError id={nameId}>{errors.name}</FieldError></div>

        <label htmlFor={slugId} className="mt-4 block text-[0.85rem] text-ink">
          Web address
        </label>
        <div className={cn("mt-2 flex h-12 items-center overflow-hidden rounded-xl bg-paper focus-within:ring-2 focus-within:ring-ink/20", invalidClass(problem))}>
          {!sitesDomain && <span className="shrink-0 truncate border-r border-ink/10 px-3 text-[0.82rem] leading-[3rem] text-ink/50">{root}/</span>}
          <input
            id={slugId}
            value={slug}
            maxLength={40}
            spellCheck={false}
            onChange={(event) => {
              /* Only what an address can hold; spaces and underscores become hyphens. */
              const next = event.target.value.toLowerCase().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-{2,}/g, "-");
              draft.patch({ slug: next, slugEdited: true });
              if (errors.slug) setErrors((previous) => ({ ...previous, slug: undefined }));
            }}
            aria-invalid={problem ? true : undefined}
            className="h-full min-w-0 flex-1 bg-transparent px-3 text-[0.92rem] text-ink outline-none"
            aria-describedby={`${slugId}-hint`}
          />
          {sitesDomain && <span className="shrink-0 truncate border-l border-ink/10 px-3 text-[0.82rem] leading-[3rem] text-ink/50">.{sitesDomain}</span>}
        </div>
        <p id={`${slugId}-hint`} className={cn("mt-1.5 flex items-center gap-1.5 text-[0.76rem]", problem ? "text-[#b3261e]" : "text-ink/55")}>
          <Globe className="size-3.5 shrink-0" aria-hidden="true" />
          {problem ?? `Visitors will find it at ${address}`}
        </p>

        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-coral/25 px-4 py-3 text-[0.85rem] text-ink">
            {error}
          </p>
        )}

        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onClose} disabled={pending} className="h-12 flex-1 rounded-xl bg-paper text-[0.92rem] text-ink hover:bg-[#ece6e1]">
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending}
            className="h-12 flex-1 rounded-xl bg-ink text-[0.92rem] text-white hover:bg-[#2c322c] disabled:opacity-40"
          >
            {pending ? "Creating site" : "Create site"}
          </button>
        </div>
      </form>
    </div>
  );
}
