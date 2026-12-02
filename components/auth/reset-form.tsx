"use client";

import Link from "next/link";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useActionState, useId, useState, type FormEvent } from "react";
import { confirmReset, type ResetState } from "@/lib/actions/password";
import { MIN_PASSWORD, passwordProblem } from "@/lib/password";
import { cn } from "@/lib/utils";
import { FormNote, authButtonClass, authInputClass, authLinkClass } from "./auth-shell";

/* Choose a password from an emailed link (a reset or an invite). */
export function ResetForm({ login, resetKey, invite }: { login: string; resetKey: string; invite: boolean }) {
  const id = useId();
  const [state, formAction, pending] = useActionState<ResetState, FormData>(confirmReset, {});
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [local, setLocal] = useState<string | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const problem = passwordProblem(password) ?? (password !== confirm ? "The two passwords do not match." : null);
    setLocal(problem);
    if (problem) event.preventDefault();
  }

  const error = local ?? state.error;

  return (
    <form noValidate action={formAction} onSubmit={onSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="login" value={login} />
      <input type="hidden" name="key" value={resetKey} />
      {/* Lets password managers save the new password against the right account. */}
      <input type="text" name="username" value={login} autoComplete="username" readOnly hidden />

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-password`} className="text-[0.94rem] font-medium text-ink">
          {invite ? "Password" : "New password"}
        </label>
        <div className="relative">
          <input
            id={`${id}-password`}
            name="password"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            aria-describedby={`${id}-hint`}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setLocal(null);
            }}
            className={cn(authInputClass, "border-ink/20 pr-12 hover:border-ink/35")}
          />
          <button
            type="button"
            onClick={() => setShow((current) => !current)}
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-sw text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
          >
            {show ? <EyeOff className="size-4.5" aria-hidden="true" /> : <Eye className="size-4.5" aria-hidden="true" />}
          </button>
        </div>
        <p id={`${id}-hint`} className="text-[0.82rem] text-ink/65">
          At least {MIN_PASSWORD} characters. A few words you will remember work well.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-confirm`} className="text-[0.94rem] font-medium text-ink">
          Type it again
        </label>
        <input
          id={`${id}-confirm`}
          name="confirm"
          type={show ? "text" : "password"}
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => {
            setConfirm(event.target.value);
            setLocal(null);
          }}
          className={cn(authInputClass, "border-ink/20 hover:border-ink/35")}
        />
      </div>

      <button type="submit" disabled={pending} className={authButtonClass}>
        {pending ? "Saving…" : invite ? "Set password" : "Save new password"}
        {!pending && <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true" />}
      </button>

      <div aria-live="polite" className="flex flex-col gap-2">
        {error && <FormNote>{error}</FormNote>}
        {!local && state.expired && (
          <Link href="/forgot-password" className={`text-[0.94rem] ${authLinkClass}`}>
            Email me a new link
          </Link>
        )}
      </div>

      {!invite && <p className="text-[0.84rem] text-ink/65">Saving signs you out on every other device.</p>}
    </form>
  );
}
