"use client";

import { Loader2, UserPlus } from "lucide-react";
import { useId, useState, useTransition, type FormEvent } from "react";
import { DraftNote, FieldError, focusFirst, invalidClass, invalidProps } from "@/components/ui/form-bits";
import { inviteToSite, removeFromSite } from "@/lib/actions/people";
import { useFormDraft } from "@/lib/form-draft";
import { EMAIL_MAX, checkInvite, emailProblem, normaliseEmail, personNameProblem, tidy, type FieldErrors } from "@/lib/validation";
import type { Person } from "@/lib/wordpress";
import { SCREEN } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { Reveal } from "./charts";

/*
  Who can open this site. Everyone listed can edit its page and read its
  results; the Smiling Wolf team can always open it and is not listed.
*/

const inputClass =
  "h-12 w-full rounded-xl bg-[#ffffff] px-4 text-[0.95rem] text-ink placeholder:text-ink/40 transition-shadow focus:outline-none focus:ring-2 focus:ring-ink/20 disabled:opacity-60";

type Notice = { tone: "ok" | "error"; text: string } | null;

export function People({
  siteId,
  siteName,
  me,
  initial,
  demo,
}: {
  siteId: string;
  siteName: string;
  me: number;
  initial: Person[];
  demo: boolean;
}) {
  const id = useId();
  const [people, setPeople] = useState(initial);
  const draft = useFormDraft(`invite:${siteId}`, { email: "", name: "" });
  const { email, name } = draft.values;
  const [errors, setErrors] = useState<FieldErrors<"email" | "name">>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const [removing, setRemoving] = useState<number | null>(null);

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = checkInvite({ email, name });
    if (!checked.ok) {
      setErrors(checked.errors);
      setNotice(null);
      focusFirst(checked.errors, ["email", "name"], (field) => `${id}-${field}`);
      return;
    }
    if (people.some((p) => p.email.toLowerCase() === checked.value.email)) {
      setErrors({ email: "This person can already open this site." });
      return;
    }
    setErrors({});
    startTransition(async () => {
      const result = await inviteToSite(siteId, checked.value);
      if (!result.ok) {
        setNotice({ tone: "error", text: result.error });
        return;
      }
      const { person, emailed } = result.data;
      setPeople((current) => [...current.filter((p) => p.id !== person.id), person]);
      draft.discard();
      setNotice(
        emailed
          ? { tone: "ok", text: person.pending ? `Invite sent to ${person.email}.` : `${person.email} can now open this site. We have emailed them.` }
          : { tone: "error", text: `${person.email} was added, but the email did not send. Ask them to use "Forgot password?" on the login page.` },
      );
    });
  }

  function remove(person: Person) {
    setRemoving(person.id);
    startTransition(async () => {
      const result = await removeFromSite(siteId, person.id);
      setRemoving(null);
      setConfirming(null);
      if (!result.ok) {
        setNotice({ tone: "error", text: result.error });
        return;
      }
      setPeople((current) => current.filter((p) => p.id !== person.id));
      setNotice({ tone: "ok", text: `${person.email} can no longer open this site.` });
    });
  }

  const initialOf = (person: Person) => (person.name || person.email).charAt(0).toUpperCase();

  return (
    <div className={SCREEN}>
      <Reveal>
        <span className="inline-flex h-8 items-center rounded-lg bg-paper px-3 text-[0.8rem] text-ink">{siteName}</span>
        <h1 className="mt-4 text-[clamp(2.6rem,5vw,4.2rem)] leading-[1] text-ink">People</h1>
        <p className="mt-4 max-w-[38rem] text-[1rem] leading-[1.6] text-ink/60">
          Everyone here can edit and read the results of this consultation and the client&apos;s other consultations. The Smiling Wolf team can always open them.
        </p>
      </Reveal>

      <div className="mt-10 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:items-start">
        {/* Invite */}
        <Reveal>
          <form onSubmit={invite} noValidate className="rounded-[1.5rem] bg-paper p-6 md:p-8">
            <h2 className="font-serif text-[1.9rem] leading-none tracking-[-0.035em] text-ink">Invite someone</h2>
            <p className="mt-3 text-[0.92rem] leading-[1.55] text-ink/60">
              New people get an email with a link to choose their password. It works for 24 hours.
            </p>
            {!demo && <DraftNote className="mt-5" restored={draft.restored} savedAt={draft.savedAt} onDiscard={draft.discard} />}
            <div className="mt-6 flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label htmlFor={`${id}-email`} className="text-[0.88rem] text-ink">
                  Email
                </label>
                <input
                  id={`${id}-email`}
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="name@council.gov.uk"
                  maxLength={EMAIL_MAX}
                  value={email}
                  onChange={(event) => {
                    draft.set("email", event.target.value);
                    if (errors.email) setErrors((previous) => ({ ...previous, email: undefined }));
                  }}
                  onBlur={() => email.trim() && setErrors((previous) => ({ ...previous, email: emailProblem(normaliseEmail(email)) ?? undefined }))}
                  disabled={demo}
                  className={cn(inputClass, invalidClass(errors.email))}
                  {...invalidProps(errors, "email", `${id}-email`)}
                />
                <FieldError id={`${id}-email`}>{errors.email}</FieldError>
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor={`${id}-name`} className="text-[0.88rem] text-ink">
                  Name <span className="text-ink/50">(optional)</span>
                </label>
                <input
                  id={`${id}-name`}
                  autoComplete="off"
                  value={name}
                  maxLength={80}
                  onChange={(event) => {
                    draft.set("name", event.target.value);
                    if (errors.name) setErrors((previous) => ({ ...previous, name: undefined }));
                  }}
                  onBlur={() => name.trim() && setErrors((previous) => ({ ...previous, name: personNameProblem(tidy(name)) ?? undefined }))}
                  disabled={demo}
                  className={cn(inputClass, invalidClass(errors.name))}
                  {...invalidProps(errors, "name", `${id}-name`)}
                />
                <FieldError id={`${id}-name`}>{errors.name}</FieldError>
              </div>
              <button
                type="submit"
                disabled={pending || demo}
                className="mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ink px-5 text-[0.95rem] text-white transition-colors hover:bg-[#2c322c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pending && removing === null ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <UserPlus className="size-4" aria-hidden="true" />
                )}
                Send invite
              </button>
            </div>
            {demo && (
              <p className="mt-4 rounded-xl bg-white/70 px-4 py-3 text-[0.86rem] leading-snug text-ink/60">
                Inviting people needs the WordPress back end. This is the demo copy.
              </p>
            )}
            <div aria-live="polite" className="mt-4 empty:hidden">
              {notice && (
                <p className={cn("rounded-xl px-4 py-3 text-[0.9rem] text-ink", notice.tone === "ok" ? "bg-[#c2c698]/35" : "bg-coral/30")}>
                  {notice.text}
                </p>
              )}
            </div>
          </form>
        </Reveal>

        {/* Who has access */}
        <Reveal delay={0.08}>
          <section aria-labelledby={`${id}-list`} className="rounded-[1.5rem] bg-paper p-6 md:p-8">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id={`${id}-list`} className="font-serif text-[1.9rem] leading-none tracking-[-0.035em] text-ink">
                Who has access
              </h2>
              <span className="text-[0.88rem] tabular-nums text-ink/50">
                {people.length === 1 ? "1 person" : `${people.length} people`}
              </span>
            </div>
            {people.length === 0 ? (
              <p className="mt-6 rounded-xl bg-white/70 px-5 py-10 text-center font-serif text-[1.4rem] tracking-[-0.03em] text-ink/40">
                Nobody outside the Smiling Wolf team yet.
              </p>
            ) : (
              <ul className="mt-6 flex flex-col gap-2">
                {people.map((person) => (
                  <li key={person.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-white px-4 py-3.5">
                    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-paper font-serif text-[1.2rem] text-ink">
                      {initialOf(person)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.95rem] text-ink">
                        {person.name || person.email}
                        {person.id === me && <span className="ml-2 text-ink/50">(you)</span>}
                      </p>
                      <p className="truncate text-[0.84rem] text-ink/55">{person.email}</p>
                    </div>
                    {person.pending && (
                      <span className="rounded-lg bg-paper px-2.5 py-1 text-[0.78rem] text-ink/70">Invite sent</span>
                    )}
                    {person.id !== me &&
                      !demo &&
                      (confirming === person.id ? (
                        <span className="flex items-center gap-2 text-[0.86rem]">
                          <span className="text-ink/60">Remove access?</span>
                          <button
                            type="button"
                            onClick={() => remove(person)}
                            disabled={pending}
                            className="h-9 rounded-xl bg-ink px-3.5 text-white hover:bg-[#2c322c] focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-60"
                          >
                            {removing === person.id ? "Removing…" : "Remove"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirming(null)}
                            className="h-9 rounded-xl bg-paper px-3 text-ink/70 hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirming(person.id)}
                          className="h-9 rounded-xl bg-paper px-3.5 text-[0.86rem] text-ink/70 transition-colors hover:bg-[#ff8c88]/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
                        >
                          Remove
                        </button>
                      ))}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Reveal>
      </div>
    </div>
  );
}
