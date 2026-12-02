import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, authLinkClass } from "@/components/auth/auth-shell";
import { PRODUCT } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Payment received – ${PRODUCT.name}`,
  robots: { index: false, follow: false },
};

/* Where Stripe sends a client after paying. The payment itself is recorded from Stripe's webhook, not from this page. */
export default function PaymentThanks() {
  return (
    <AuthShell eyebrow="Payment" title="Thank you" intro="Your payment has gone through. Stripe will email you a receipt.">
      <div className="flex flex-col gap-4 text-[0.95rem] leading-relaxed text-ink/80">
        <p>The {PRODUCT.maker} team will be in touch about setting up your consultation site. If you already have an account, you can log in now.</p>
        <Link href="/login" className={authLinkClass}>
          Log in
        </Link>
      </div>
    </AuthShell>
  );
}
