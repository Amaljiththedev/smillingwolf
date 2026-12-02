import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell, FormNote } from "@/components/auth/auth-shell";
import { BackGuard } from "@/components/auth/back-guard";
import { LoginForm } from "@/components/auth/login-form";
import { getSession } from "@/lib/auth";
import { PRODUCT } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Log in – ${PRODUCT.name}`,
};

/* Reads the session cookie to bounce people who are already signed in,
   so this route is rendered per request rather than prerendered. */
export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  /* Already signed in? Go straight through. */
  if (await getSession()) redirect("/builder");

  const { next, reset } = await searchParams;
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/builder";

  return (
    <AuthShell
      eyebrow="Client login"
      title="Log in to your consultations"
      intro="Manage pages, read comments and download survey results."
    >
      {reset === "1" && (
        <div className="mb-6 rounded-sw border border-ink/10 bg-paper p-3.5">
          <FormNote tone="ok">Your password is set. Log in with it below.</FormNote>
        </div>
      )}
      <BackGuard />
      <LoginForm next={target} />
    </AuthShell>
  );
}
