"use client";

import { Loader2, UserPlus } from "lucide-react";
import { useId, useState, useTransition, type FormEvent } from "react";
import { inviteToSite, removeFromSite } from "@/lib/actions/people";
import type { Person } from "@/lib/wordpress";
import { cn } from "@/lib/utils";

/*
  Who can open this site. Everyone listed can edit its page and read its
  results; the Smiling Wolf team can always open it and is not listed.
*/

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputClass =
  "h-10 w-full rounded-sw border border-ink/20 bg-white px-3 text-[0.94rem] text-ink placeholder:text-ink/40 transition-[border-color,box-shadow] hover:border-ink/35 focus:outline-none focus:ring-2 focus:ring-ink/80 focus:ring-offset-1";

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
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const [removing, setRemoving] = useState<number | null>(null);

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setNotice({ tone: "error", text: "Enter an email address like name@council.gov.uk." });
      return;
    }
    startTransition(async () => {
      const result = await inviteToSite(siteId, { email, name });
      if (!result.ok) {
        setNotice({ tone: "error", text: result.error });
        return;
      }
      const { person, emailed } = result.data;
      setPeople((current) => [...current.filter((p) => p.id !== person.id), person]);
      setEmail("");
      setName("");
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

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-14">
      <p className="font-mono text-[0.65rem] uppercase tracking-[0.1em] text-ink/55">People</p>
      <h1 className="mt-2 text-[1.8rem] font-medium tracking-[-0.02em] text-ink">Who can open {siteName}</h1>
      <p className="mt-2 max-w-prose text-[0.95rem] leading-relaxed text-ink/70">
        Everyone here can edit this site&apos;s page and read its results. The Smiling Wolf team can always open it.
      </p>

      <form onSubmit={invite} noValidate className="mt-8 rounded-sw border border-ink/10 bg-white p-4 sm:p-5">
        <h2 className="text-[1rem] font-medium text-ink">Invite someone</h2>
        <p className="mt-1 text-[0.86rem] text-ink/65">
          New people get an email with a link to choose their password. It works for 24 hours.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-email`} className="text-[0.86rem] font-medium text-ink">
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
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={demo}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-name`} className="text-[0.86rem] font-medium text-ink">
              Name <span className="font-normal text-ink/55">(optional)</span>
            </label>
            <input
              id={`${id}-name`}
              autoComplete="off"
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              disabled={demo}
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            disabled={pending || demo}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-sw bg-ink px-4 text-[0.9rem] font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending && removing === null ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <UserPlus className="size-4" aria-hidden="true" />
            )}
            Invite
          </button>
        </div>
        {demo && <p className="mt-3 text-[0.84rem] text-ink/65">Inviting people needs the WordPress back end. This is the demo copy.</p>}
        <div aria-live="polite" className="mt-3 empty:hidden">
          {notice && (
            <p className="text-[0.88rem] text-ink">
              <span
                className={cn("mr-1.5 inline-block size-1.5 rounded-full align-middle", notice.tone === "ok" ? "bg-ink" : "bg-coral")}
                aria-hidden="true"
              />
              {notice.text}
            </p>
          )}
        </div>
      </form>

      <section aria-labelledby={`${id}-list`} className="mt-8">
        <h2 id={`${id}-list`} className="text-[1rem] font-medium text-ink">
          {people.length === 1 ? "1 person" : `${people.length} people`}
        </h2>
        {people.length === 0 ? (
          <p className="mt-3 text-[0.92rem] text-ink/65">Nobody outside the Smiling Wolf team yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-ink/10 rounded-sw border border-ink/10 bg-white">
            {people.map((person) => (
              <li key={person.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.94rem] font-medium text-ink">
                    {person.name || person.email}
                    {person.id === me && <span className="ml-2 font-normal text-ink/55">(you)</span>}
                  </p>
                  <p className="truncate text-[0.84rem] text-ink/65">{person.email}</p>
                </div>
                {person.pending && (
                  <span className="rounded-full border border-ink/15 px-2 py-0.5 font-mono text-[0.62rem] uppercase tracking-[0.08em] text-ink/65">
                    Invite sent
                  </span>
                )}
                {person.id !== me &&
                  !demo &&
                  (confirming === person.id ? (
                    <span className="flex items-center gap-2 text-[0.86rem]">
                      <span className="text-ink/70">Remove access?</span>
                      <button
                        type="button"
                        onClick={() => remove(person)}
                        disabled={pending}
                        className="rounded-sw bg-coral px-2.5 py-1 font-medium text-ink hover:bg-peach focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-60"
                      >
                        {removing === person.id ? "Removing…" : "Remove"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirming(null)}
                        className="rounded-sw px-2 py-1 text-ink/70 hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirming(person.id)}
                      className="rounded-sw px-2 py-1 text-[0.86rem] text-ink/65 underline decoration-ink/25 underline-offset-4 hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
                    >
                      Remove
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
