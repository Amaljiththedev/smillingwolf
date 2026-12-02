import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotForm } from "@/components/auth/forgot-form";
import { PRODUCT } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Forgot password – ${PRODUCT.name}`,
  robots: { index: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="Client login"
      title="Forgot your password?"
      intro="Enter the email you log in with and we will send you a link to choose a new one."
    >
      <ForgotForm />
    </AuthShell>
  );
}
