import Link from "next/link";
import { logout, logoutEverywhere } from "@/lib/actions/auth";
import { PRODUCT } from "@/lib/brand";
import type { Session } from "@/lib/session";
import { AccountMenu } from "./account-menu";

/* The bar across every builder screen: wordmark, the screen's own controls, the account menu. */
export function TopBar({ session, children }: { session: Pick<Session, "email" | "name"> & { admin?: boolean }; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-ink/[0.06] bg-white/85 px-3 backdrop-blur-md sm:gap-4 min-[810px]:px-5 print:hidden">
      <Link
        href="/builder"
        className="shrink-0 rounded-lg font-serif text-[1.35rem] leading-none tracking-[-0.04em] text-ink sm:text-[1.6rem] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
      >
        {PRODUCT.name}
      </Link>

      {/* Screen-specific controls sit in the middle */}
      <div className="flex min-w-0 flex-1 items-center">{children}</div>

      <AccountMenu name={session.name} email={session.email} admin={Boolean(session.admin)} logout={logout} logoutEverywhere={logoutEverywhere} />
    </header>
  );
}
