"use client";

import { CheckCircle2, Clock, Globe, RefreshCw } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { DraftNote, FieldError } from "@/components/ui/form-bits";
import { checkDomainAction, saveDomainAction, type DomainState } from "@/lib/actions/domains";
import { customDomainProblem, normaliseDomain } from "@/lib/custom-domains";
import { useFormDraft } from "@/lib/form-draft";
import { cn } from "@/lib/utils";

const control =
  "w-full rounded-xl border border-transparent bg-white px-3 py-2 text-[0.88rem] text-ink transition-colors duration-150 focus:border-ink/20 focus:outline-none focus:ring-2 focus:ring-ink/15";
const smallButton =
  "inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[0.8rem] text-ink/75 transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-ink disabled:pointer-events-none disabled:opacity-50";

/*
  The site's addresses, in the editor's page settings: the one it always has,
  and the client's own domain (decision 4), with the DNS record to add and
  whether it is connected yet.
*/
export function DomainSettings({ siteId, address, initial }: { siteId: string; address: string; initial: DomainState }) {
  const id = useId();
  const [state, setState] = useState(initial);
  const draft = useFormDraft(`domain:${siteId}`, { domain: initial.domain ?? "" });
  const value = draft.values.domain;
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(initial.note ?? null);
  const [pending, start] = useTransition();

  const typed = normaliseDomain(value);
  const changed = typed !== (state.domain ?? "");

  function save(next: string) {
    const domain = normaliseDomain(next);
    const problem = domain ? customDomainProblem(domain) : null;
    if (problem) {
      setError(problem);
      document.getElementById(`${id}-domain`)?.focus();
      return;
    }
    setError(null);
    start(async () => {
      const result = await saveDomainAction(siteId, domain);
      if (!result.ok) return setError(result.error);
      setState(result.data);
      setNote(result.data.note ?? null);
      draft.set("domain", result.data.domain ?? "");
      draft.clear();
    });
  }

  function check() {
    setError(null);
    start(async () => {
      const result = await checkDomainAction(siteId, state.domain ?? "");
      if (!result.ok) return setError(result.error);
      setState(result.data);
      setNote(result.data.note ?? null);
    });
  }

  return (
    <div className="flex flex-col gap-3 border-t border-ink/10 pt-5">
      <div className="flex flex-col gap-1">
        <p className="text-[0.8rem] text-ink/60">Web address</p>
        <p className="flex items-center gap-1.5 break-all text-[0.88rem] text-ink">
          <Globe className="size-3.5 shrink-0 text-ink/50" aria-hidden="true" />
          {address}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-domain`} className="text-[0.8rem] text-ink/60">
          Your own domain <span className="text-ink/40">(optional)</span>
        </label>
        <DraftNote restored={draft.restored && changed} savedAt={changed ? draft.savedAt : null} onDiscard={() => { draft.discard(); setError(null); }} />
        <div className="flex gap-1.5">
          <input
            id={`${id}-domain`}
            value={value}
            placeholder="consult.yourcouncil.gov.uk"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={253}
            onChange={(event) => {
              draft.set("domain", event.target.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                save(value);
              }
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-domain-error` : `${id}-help`}
            className={cn(control, "min-w-0 flex-1", error && "border-coral")}
          />
          <button type="button" onClick={() => save(value)} disabled={pending || !changed} className={cn(smallButton, "bg-ink px-3 text-white hover:bg-[#2c322c] hover:text-white")}>
            {pending ? "Saving" : "Save"}
          </button>
        </div>
        <FieldError id={`${id}-domain`}>{error}</FieldError>
        {!state.domain && (
          <p id={`${id}-help`} className="text-[0.72rem] leading-snug text-ink/50">
            Use an address your organisation owns. The site stays at its web address above too.
          </p>
        )}
      </div>

      {state.domain && (
        <div role="status" className={cn("flex flex-col gap-2 rounded-xl px-3 py-3 text-[0.78rem] leading-snug", state.connected ? "bg-[#c2c698]/35" : "bg-[#e5ca65]/30")}>
          <p className="flex items-center gap-1.5 text-[0.84rem] text-ink">
            {state.connected ? <CheckCircle2 className="size-4" aria-hidden="true" /> : <Clock className="size-4" aria-hidden="true" />}
            {state.connected ? `Connected: ${state.domain}` : `Waiting for ${state.domain}`}
          </p>
          {!state.connected &&
            (state.target ? (
              <>
                <p className="text-ink/75">Ask whoever manages your domain to add this DNS record:</p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg bg-white/70 px-3 py-2 font-mono text-[0.74rem] text-ink">
                  <dt className="text-ink/50">Type</dt>
                  <dd>CNAME</dd>
                  <dt className="text-ink/50">Name</dt>
                  <dd className="break-all">{state.domain}</dd>
                  <dt className="text-ink/50">Value</dt>
                  <dd className="break-all">{state.target}</dd>
                </dl>
                {note && <p className="text-ink/70">{note}</p>}
              </>
            ) : (
              <p className="text-ink/75">Saved. Own domains are still being set up by the Smiling Wolf team; this will connect once they are ready.</p>
            ))}
          <div className="flex flex-wrap gap-1.5">
            {state.target && (
              <button type="button" onClick={check} disabled={pending} className={smallButton}>
                <RefreshCw className={cn("size-3", pending && "animate-spin")} aria-hidden="true" />
                Check again
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                draft.set("domain", "");
                save("");
              }}
              disabled={pending}
              className={smallButton}
            >
              Remove
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
