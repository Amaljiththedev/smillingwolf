import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, authLinkClass } from "@/components/auth/auth-shell";
import { ResetForm } from "@/components/auth/reset-form";
import { PRODUCT } from "@/lib/brand";

/* The link carries a secret key: keep it out of Referer headers and search engines. */
export const metadata: Metadata = {
  title: `Choose a password – ${PRODUCT.name}`,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const instant = false;

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ login?: string; key?: string; invite?: string }>;
}) {
  const { login, key, invite } = await searchParams;
  const isInvite = invite === "1";
  const complete = typeof login === "string" && login.length > 0 && typeof key === "string" && /^[A-Za-z0-9]{8,100}$/.test(key);

  return (
    <AuthShell
      eyebrow={isInvite ? "Welcome" : "Client login"}
      title={isInvite ? "Choose your password" : "Choose a new password"}
      intro={
        isInvite
          ? "You have been given access to a consultation. Choose a password, then log in with your email."
          : "Pick a new password for your account."
      }
    >
      {complete ? (
        <ResetForm login={login.slice(0, 200)} resetKey={key} invite={isInvite} />
      ) : (
        <div className="flex flex-col gap-4 text-[0.95rem] text-ink/80">
          <p>This link is incomplete. Copy the whole link from the email, or ask for a new one.</p>
          <Link href="/forgot-password" className={authLinkClass}>
            Email me a new link
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
