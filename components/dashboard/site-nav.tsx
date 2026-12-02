"use client";

import Link from "next/link";
import { ArrowLeft, FileText, LayoutDashboard, MessageSquareText, PenLine, Users } from "lucide-react";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { Site } from "@/lib/sites";
import { ScreenNav, useScreenNav, type NavTab } from "./screen-nav";

/*
  The middle of the top bar on every screen of one site: back to Sites, the
  site name, then the site's screens (tabs and phone menu in screen-nav.tsx).
  It lives in the shared layout, so it stays put while screens change.
*/

const EXTRA_SLOT = "site-nav-extra";

const TABS: NavTab[] = [
  { href: "", label: "Editor", hint: "Build and publish the page", icon: PenLine },
  { href: "/dashboard", label: "Dashboard", hint: "Results as they come in", icon: LayoutDashboard },
  { href: "/moderate", label: "Moderation", hint: "Approve comments", icon: MessageSquareText },
  { href: "/report", label: "Report", hint: "Print or download the results", icon: FileText },
  { href: "/people", label: "People", hint: "Who can open this site", icon: Users },
];

/** Puts a screen's own controls (the editor's save and publish) into the top bar's slot. */
export function SiteNavExtra({ children }: { children: React.ReactNode }) {
  const target = useSyncExternalStore(
    () => () => {},
    () => document.getElementById(EXTRA_SLOT),
    () => null,
  );
  return target ? createPortal(children, target) : null;
}

export function SiteNav({ site }: { site: Pick<Site, "id" | "name" | "wordpress"> }) {
  const base = `/builder/${site.id}`;
  const tabs = site.wordpress ? TABS : TABS.slice(0, 1);
  const { isCurrent, pick } = useScreenNav(base);

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
      <Link
        href="/builder"
        title="All sites"
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[0.85rem] text-ink/65 transition-colors hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Sites</span>
        <span className="sr-only sm:hidden">All sites</span>
      </Link>
      <span className="hidden max-w-[14rem] truncate text-[0.9rem] text-ink xl:inline" title={site.name}>{site.name}</span>

      <ScreenNav tabs={tabs} base={base} isCurrent={isCurrent} onPick={pick} label="Site screens" layoutId="site-nav-pill" />
      <div id={EXTRA_SLOT} className="flex shrink-0 items-center" />
    </div>
  );
}
