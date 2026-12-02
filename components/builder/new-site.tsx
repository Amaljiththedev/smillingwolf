"use client";

import { Globe, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { createSite } from "@/lib/actions/pages";
import { slugProblem, slugify } from "@/lib/site-address";
import { cn } from "@/lib/utils";

/*
  "New site": a name, and the web address it gets. The address follows the
  name until it is edited by hand. WordPress makes the scheme's site and the
  editor opens on it.
*/

export function NewSite({ base, disabledReason }: { base: string; disabledReason: string | null }) {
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
      {open && <NewSiteDialog base={base} onClose={() => setOpen(false)} />}
    </>
  );
}

function NewSiteDialog({ base, onClose }: { base: string; onClose: () => void }) {
  const router = useRouter();
  const titleId = useId();
  const nameId = useId();
  const slugId = useId();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  const address = slug || "your-site-name";
  const problem = slug ? slugProblem(slug) : null;
  const ready = name.trim().length >= 2 && slug.length > 0 && !problem;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || pending) return;
    setError(null);
    start(async () => {
      const result = await createSite({ name, slug });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/builder/${result.data.id}`);
    });
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <form onSubmit={submit} className="w-full max-w-[30rem] rounded-[1.75rem] bg-white p-6 shadow-2xl md:p-7">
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

        <label htmlFor={nameId} className="mt-6 block text-[0.85rem] text-ink">
          Site name
        </label>
        <input
          id={nameId}
          autoFocus
          value={name}
          maxLength={80}
          placeholder="Millbrook Yards"
          onChange={(event) => {
            setName(event.target.value);
            if (!slugEdited) setSlug(slugify(event.target.value));
          }}
          className="mt-2 h-12 w-full rounded-xl bg-paper px-4 text-[0.95rem] text-ink outline-none focus:ring-2 focus:ring-ink/20"
        />

        <label htmlFor={slugId} className="mt-4 block text-[0.85rem] text-ink">
          Web address
        </label>
        <div className="mt-2 flex h-12 items-center overflow-hidden rounded-xl bg-paper focus-within:ring-2 focus-within:ring-ink/20">
          <span className="shrink-0 truncate border-r border-ink/10 px-3 text-[0.82rem] leading-[3rem] text-ink/50">{base.replace(/^https?:\/\//, "")}/</span>
          <input
            id={slugId}
            value={slug}
            maxLength={40}
            spellCheck={false}
            onChange={(event) => {
              setSlugEdited(true);
              setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
            }}
            className="h-full min-w-0 flex-1 bg-transparent px-3 text-[0.92rem] text-ink outline-none"
            aria-describedby={`${slugId}-hint`}
          />
        </div>
        <p id={`${slugId}-hint`} className={cn("mt-1.5 flex items-center gap-1.5 text-[0.76rem]", problem ? "text-[#b3261e]" : "text-ink/55")}>
          <Globe className="size-3.5 shrink-0" aria-hidden="true" />
          {problem ?? `Visitors will find it at ${base.replace(/^https?:\/\//, "")}/${address}`}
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
            disabled={!ready || pending}
            className="h-12 flex-1 rounded-xl bg-ink text-[0.92rem] text-white hover:bg-[#2c322c] disabled:opacity-40"
          >
            {pending ? "Creating site" : "Create site"}
          </button>
        </div>
      </form>
    </div>
  );
}
