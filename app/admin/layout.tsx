import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { BackGuard } from "@/components/auth/back-guard";
import { TopBar } from "@/components/builder/top-bar";
import { getSession } from "@/lib/auth";
import { PRODUCT } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Admin – ${PRODUCT.name}`,
  robots: { index: false, follow: false },
};

/* Behind the session cookie, so always rendered per request. */
export const instant = false;

/*
  The Smiling Wolf team's area: clients, plans, sites and revenue. Network
  admins only. Anyone else signed in gets "not found", so the area does not
  even show that it exists. The top bar lives here so it stays put between tabs.
*/
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login?next=/admin");
  if (!session.admin) notFound();

  return (
    <div className="app-chrome min-h-svh bg-white text-ink">
      <BackGuard />
      <TopBar session={session}>
        <AdminNav />
      </TopBar>
      {children}
    </div>
  );
}
