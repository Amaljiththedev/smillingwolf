import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { PRODUCT } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Payment not completed – ${PRODUCT.name}`,
  robots: { index: false, follow: false },
};

/* Where Stripe sends a client who leaves the payment page without paying. */
export default function PaymentCancelled() {
  return (
    <AuthShell eyebrow="Payment" title="Payment not completed" intro="Nothing has been charged.">
      <p className="text-[0.95rem] leading-relaxed text-ink/80">
        You can use the same payment link again for 24 hours. If it has run out, or you would rather pay by invoice, contact the {PRODUCT.maker} team.
      </p>
    </AuthShell>
  );
}
