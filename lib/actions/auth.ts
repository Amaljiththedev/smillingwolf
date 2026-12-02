"use server";

import { RedirectType, redirect } from "next/navigation";
import { authenticate, clientAddress, createSession, destroySession, getSession } from "@/lib/auth";
import { hit } from "@/lib/rate-limit";
import { endAllSessions, isDemo } from "@/lib/wordpress";

export type LoginState = { error?: string };

/** Only allow redirects back into this app, never to another host. */
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/builder";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").slice(0, 200);
  const password = String(formData.get("password") ?? "").slice(0, 4096);
  const next = safeNext(formData.get("next"));

  if (!EMAIL_RE.test(email.trim()) || !password) {
    return { error: "Enter an email address and a password." };
  }

  /* A first brake here; WordPress also locks accounts after repeated failures. */
  if (!hit(`login:${await clientAddress()}`, 20, 15 * 60_000)) {
    return { error: "Too many attempts. Wait 15 minutes and try again." };
  }

  const result = await authenticate(email, password);
  if (!result.ok) return { error: result.error };

  await createSession(result.user, formData.get("remember") === "on");
  /* Replace the log-in page in the history, so Back after signing in does not show it again. */
  redirect(next, RedirectType.replace);
}

export async function logout(): Promise<void> {
  await destroySession();
  /* Replace, so Back from the log-in page does not land on the screen just left. */
  redirect("/login", RedirectType.replace);
}

/** Ends this user's sessions on every device, then this one. */
export async function logoutEverywhere(): Promise<void> {
  const session = await getSession();
  if (session && !isDemo() && session.uid > 0) {
    try {
      await endAllSessions(session.uid);
    } catch (error) {
      console.error("[auth] could not end other sessions:", error instanceof Error ? error.message : error);
    }
  }
  await destroySession();
  redirect("/login", RedirectType.replace);
}
