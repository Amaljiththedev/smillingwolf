"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useActionState, useId, useState, type FormEvent } from "react";
import { FieldError, invalidProps } from "@/components/ui/form-bits";
import { requestReset, type ForgotState } from "@/lib/actions/password";
import { cn } from "@/lib/utils";
import { EMAIL_MAX, emailProblem, normaliseEmail } from "@/lib/validation";
import { FormNote, authButtonClass, authInputClass, authLinkClass } from "./auth-shell";

/* Asks for a reset link. The answer is the same whether or not the account exists. */
export function ForgotForm() {
  const id = useId();
  const [state, formAction, pending] = useActionState<ForgotState, FormData>(requestReset, {});
  const [problem, setProblem] = useState<string | null>(null);

  /* Same rule as the server action, checked first so a typo shows at once. */
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const found = emailProblem(normaliseEmail(new FormData(event.currentTarget).get("email")));
    setProblem(found);
    if (found) {
      event.preventDefault();
      document.getElementById(`${id}-email`)?.focus();
    }
  }

  if (state.sent) {
    return (
      <div className="flex flex-col gap-5">
        <div className="rounded-sw border border-ink/10 bg-paper p-4 text-[0.95rem] leading-relaxed text-ink/85">
          <p>
            If an account uses <strong className="font-medium text-ink">{state.email}</strong>, we have emailed it a
            link to choose a new password. The link works once, for 24 hours.
          </p>
          <p className="mt-2 text-ink/70">Nothing after a few minutes? Check your spam folder, or ask again.</p>
        </div>
        <Link href="/login" className={`text-[0.94rem] ${authLinkClass}`}>
          Back to log in
        </Link>
      </div>
    );
  }

  return (
    <form noValidate action={formAction} onSubmit={onSubmit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-email`} className="text-[0.94rem] font-medium text-ink">
          Email
        </label>
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          required
          maxLength={EMAIL_MAX}
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={state.email}
          onChange={() => problem && setProblem(null)}
          className={cn(authInputClass, problem ? "border-coral" : "border-ink/20 hover:border-ink/35")}
          {...invalidProps({ email: problem ?? undefined }, "email", `${id}-email`)}
        />
        <FieldError id={`${id}-email`}>{problem}</FieldError>
      </div>

      <button type="submit" disabled={pending} className={authButtonClass}>
        {pending ? "Sending…" : "Email me a link"}
        {!pending && <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true" />}
      </button>

      <div aria-live="polite">{state.error && <FormNote>{state.error}</FormNote>}</div>

      <Link href="/login" className={`text-[0.94rem] ${authLinkClass}`}>
        Back to log in
      </Link>
    </form>
  );
}
