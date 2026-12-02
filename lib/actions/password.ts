"use server";

import { redirect } from "next/navigation";
import { appAddress, clientAddress, destroySession } from "@/lib/auth";
import { passwordProblem } from "@/lib/password";
import { hit } from "@/lib/rate-limit";
import { emailProblem, normaliseEmail } from "@/lib/validation";
import { WordPressError, isDemo, requestPasswordReset, resetPassword } from "@/lib/wordpress";

/*
  Forgotten passwords and invite links. WordPress makes the single-use key,
  emails the link and sets the password; this only checks input and passes
  it on. The answer to "send me a link" never says whether the account
  exists.
*/

export type ForgotState = { sent?: boolean; email?: string; error?: string };

export async function requestReset(_previous: ForgotState, formData: FormData): Promise<ForgotState> {
  const email = normaliseEmail(formData.get("email"));
  const problem = emailProblem(email);
  if (problem) return { error: problem, email };
  if (isDemo()) return { error: "Password reset needs the WordPress back end. This is the demo copy." };

  const ip = await clientAddress();
  if (!hit(`reset:${ip}`, 5, 15 * 60_000)) return { error: "Too many requests. Wait 15 minutes and try again." };

  const app = await appAddress();
  if (!app) {
    console.error("[auth] password reset refused: APP_URL is not set");
    return { error: "Password reset is not set up on this copy yet. Contact the Smiling Wolf team." };
  }

  try {
    await requestPasswordReset(email, ip, app);
  } catch (error) {
    console.error("[auth] password reset request failed:", error instanceof Error ? error.message : error);
    return { error: "Could not send the link right now. Try again in a minute." };
  }
  return { sent: true, email };
}

export type ResetState = { error?: string; expired?: boolean };

export async function confirmReset(_previous: ResetState, formData: FormData): Promise<ResetState> {
  const login = String(formData.get("login") ?? "").slice(0, 200);
  const key = String(formData.get("key") ?? "").slice(0, 100);
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (!login || !key || !/^[A-Za-z0-9]{8,100}$/.test(key)) return { error: "This link is incomplete. Ask for a new one.", expired: true };
  const problem = passwordProblem(password, login.includes("@") ? login : "");
  if (problem) return { error: problem };
  if (password !== confirm) return { error: "The two passwords do not match." };

  if (!hit(`reset-confirm:${await clientAddress()}`, 10, 15 * 60_000)) {
    return { error: "Too many attempts. Wait 15 minutes and try again." };
  }

  try {
    await resetPassword(login, key, password);
  } catch (error) {
    if (error instanceof WordPressError && error.code === "swc_bad_key") return { error: error.message, expired: true };
    if (error instanceof WordPressError && error.code === "swc_weak_password") return { error: error.message };
    console.error("[auth] password reset failed:", error instanceof Error ? error.message : error);
    return { error: "Could not set the password right now. Try again in a minute." };
  }
  /* Whoever was signed in on this browser (maybe another account) is signed out, so the next screen is a clean log in. */
  await destroySession();
  redirect("/login?reset=1");
}
