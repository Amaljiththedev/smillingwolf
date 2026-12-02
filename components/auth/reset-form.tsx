"use client";

import Link from "next/link";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useActionState, useId, useState, type FormEvent } from "react";
import { confirmReset, type ResetState } from "@/lib/actions/password";
import { FieldError } from "@/components/ui/form-bits";
import { MAX_PASSWORD, MIN_PASSWORD, passwordProblem } from "@/lib/password";
import { cn } from "@/lib/utils";
import { FormNote, authButtonClass, authInputClass, authLinkClass } from "./auth-shell";

/* Choose a password from an emailed link (a reset or an invite). */
export function ResetForm({ login, resetKey, invite }: { login: string; resetKey: string; invite: boolean }) {
  const id = useId();
  const [state, formAction, pending] = useActionState<ResetState, FormData>(confirmReset, {});
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const email = login.includes("@") ? login : "";

  /* The same rules the server action and WordPress run (lib/password.ts). */
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const found = {
      password: passwordProblem(password, email) ?? undefined,
      confirm: !confirm ? "Type the password again." : password !== confirm ? "The two passwords do not match." : undefined,
    };
    setErrors(found);
    if (found.password || found.confirm) {
      event.preventDefault();
      document.getElementById(`${id}-${found.password ? "password" : "confirm"}`)?.focus();
    }
  }

  const local = errors.password || errors.confirm;
  const error = local ? null : state.error;
  const length = [...password].length;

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
            maxLength={MAX_PASSWORD}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={`${id}-hint${errors.password ? ` ${id}-password-error` : ""}`}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setErrors((previous) => ({ ...previous, password: undefined }));
            }}
            className={cn(authInputClass, "pr-12", errors.password ? "border-coral" : "border-ink/20 hover:border-ink/35")}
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
        <p id={`${id}-hint`} className="flex items-center justify-between gap-3 text-[0.82rem] text-ink/65">
          <span>At least {MIN_PASSWORD} characters. A few words you will remember work well.</span>
          {length > 0 && (
            <span className={cn("shrink-0 tabular-nums", length >= MIN_PASSWORD ? "text-ink" : "text-ink/55")} aria-live="polite">
              {length >= MIN_PASSWORD ? "Long enough" : `${MIN_PASSWORD - length} to go`}
            </span>
          )}
        </p>
        <FieldError id={`${id}-password`}>{errors.password}</FieldError>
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
          maxLength={MAX_PASSWORD}
          aria-invalid={errors.confirm ? true : undefined}
          aria-describedby={errors.confirm ? `${id}-confirm-error` : undefined}
          value={confirm}
          onChange={(event) => {
            setConfirm(event.target.value);
            setErrors((previous) => ({ ...previous, confirm: undefined }));
          }}
          className={cn(authInputClass, errors.confirm ? "border-coral" : "border-ink/20 hover:border-ink/35")}
        />
        <FieldError id={`${id}-confirm`}>{errors.confirm}</FieldError>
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
