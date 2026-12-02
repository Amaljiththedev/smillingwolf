"use client";

import { Globe, LayoutDashboard, PoundSterling, Users } from "lucide-react";
import { ScreenNav, useScreenNav, type NavTab } from "@/components/dashboard/screen-nav";

/* The admin area's screens, in the top bar. Same behaviour as a site's tabs. */

const TABS: NavTab[] = [
  { href: "", label: "Overview", hint: "What needs attention today", icon: LayoutDashboard },
  { href: "/clients", label: "Clients", hint: "Accounts, plans and invoices", icon: Users },
  { href: "/sites", label: "Sites", hint: "Every consultation site", icon: Globe },
  { href: "/revenue", label: "Revenue", hint: "Money in and money owed", icon: PoundSterling },
];

export function AdminNav() {
  const base = "/admin";
  const { isCurrent, pick } = useScreenNav(base);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
      <span className="hidden shrink-0 rounded-lg bg-ink px-2.5 py-1 text-[0.78rem] text-white sm:inline">Smiling Wolf admin</span>
      <ScreenNav tabs={TABS} base={base} isCurrent={isCurrent} onPick={pick} label="Admin screens" layoutId="admin-nav-pill" />
    </div>
  );
}
