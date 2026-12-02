"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Check, ChevronDown, FileText, LayoutDashboard, MessageSquareText, PenLine, Users } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { Site } from "@/lib/sites";
import { cn } from "@/lib/utils";

/*
  The middle of the top bar on every screen of one site: back to Sites, the
  site name, then the site's screens. The pill under the current screen
  slides between tabs.

  It lives in the shared layout, so it stays put while screens change. The pill
  moves the moment a tab is clicked (the old screen stays until the new one is
  ready, with a small dot on the tab meanwhile), so switching never flashes.
*/

const EXTRA_SLOT = "site-nav-extra";

const TABS = [
  { href: "", label: "Editor", hint: "Build and publish the page", icon: PenLine },
  { href: "/dashboard", label: "Dashboard", hint: "Results as they come in", icon: LayoutDashboard },
  { href: "/moderate", label: "Moderation", hint: "Approve comments", icon: MessageSquareText },
  { href: "/report", label: "Report", hint: "Print or download the results", icon: FileText },
  { href: "/people", label: "People", hint: "Who can open this site", icon: Users },
] as const;

type Tab = (typeof TABS)[number];

/** Puts a screen's own controls (the editor's save and publish) into the top bar's slot. */
export function SiteNavExtra({ children }: { children: React.ReactNode }) {
  const target = useSyncExternalStore(
    () => () => {},
    () => document.getElementById(EXTRA_SLOT),
    () => null,
  );
  return target ? createPortal(children, target) : null;
}

/** A small pulsing dot while the tab's screen is loading. */
function Pending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-coral transition-opacity duration-200",
        pending ? "opacity-100 motion-safe:animate-pulse" : "opacity-0",
      )}
    />
  );
}

/*
  Phones and tablets (below 1024px): the five tabs do not fit in the bar, so the current
  screen's name becomes a button that opens a menu of all screens.
*/
function ScreenMenu({
  tabs,
  base,
  isCurrent,
  onPick,
}: {
  tabs: readonly Tab[];
  base: string;
  isCurrent: (href: string) => boolean;
  onPick: (href: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const current = tabs.find((tab) => isCurrent(base + tab.href)) ?? tabs[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const Icon = current.icon;
  return (
    <div ref={root} className="relative min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex h-10 min-w-0 items-center gap-2 rounded-xl px-3 text-[0.9rem] text-ink transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
          open ? "bg-ink text-white" : "bg-paper",
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{current.label}</span>
        <ChevronDown className={cn("size-3.5 shrink-0 transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
        <span className="sr-only">, choose a screen</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.nav
            id={menuId}
            aria-label="Site screens"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-x-3 top-[3.75rem] z-50 origin-top rounded-2xl bg-white p-1.5 shadow-[0_24px_50px_-20px_rgba(19,23,19,0.45)] ring-1 ring-ink/5 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-72"
          >
            <ul>
              {tabs.map((tab) => {
                const href = base + tab.href;
                const active = isCurrent(href);
                const TabIcon = tab.icon;
                return (
                  <li key={tab.label}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => {
                        onPick(href);
                        setOpen(false);
                      }}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors",
                        "focus-visible:outline-2 focus-visible:outline-ink",
                        active ? "bg-paper" : "hover:bg-paper",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn("relative grid size-9 shrink-0 place-items-center rounded-lg", active ? "bg-ink text-white" : "bg-paper text-ink")}
                      >
                        <TabIcon className="size-4" />
                        <Pending />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.95rem] text-ink">{tab.label}</span>
                        <span className="block truncate text-[0.8rem] text-ink/55">{tab.hint}</span>
                      </span>
                      {active && <Check className="size-4 shrink-0 text-ink" aria-hidden="true" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}

export function SiteNav({ site }: { site: Pick<Site, "id" | "name" | "wordpress"> }) {
  const pathname = usePathname();
  const base = `/builder/${site.id}`;
  const tabs = site.wordpress ? TABS : TABS.slice(0, 1);
  /* The tab just clicked, remembered against the page it was clicked on: once the
     address changes, the real current tab takes over again. */
  const [clicked, setClicked] = useState<{ from: string; href: string } | null>(null);
  const chosen = clicked && clicked.from === pathname ? clicked.href : null;
  const isCurrent = (href: string) =>
    chosen ? chosen === href : href === base ? pathname === base : pathname.startsWith(href);
  const pick = (href: string) => setClicked({ from: pathname, href });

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

      {/* Phones and tablets: one button that opens a menu of screens */}
      <div className="min-w-0 lg:hidden">
        <ScreenMenu tabs={tabs} base={base} isCurrent={isCurrent} onPick={pick} />
      </div>

      {/* Laptops and up: the sliding tab switcher */}
      <nav aria-label="Site screens" className="hidden min-w-0 overflow-x-auto lg:block">
        <ul className="flex items-center gap-0.5 rounded-xl bg-paper p-1">
          {tabs.map((tab) => {
            const href = base + tab.href;
            const current = isCurrent(href);
            return (
              <li key={tab.label} className="relative">
                {current && (
                  <motion.span
                    layoutId="site-nav-pill"
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-ink"
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  />
                )}
                <Link
                  href={href}
                  aria-current={current ? "page" : undefined}
                  onClick={() => pick(href)}
                  className={cn(
                    "relative z-10 block whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[0.85rem] transition-colors duration-200",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                    current ? "text-white" : "text-ink/60 hover:text-ink",
                  )}
                >
                  {tab.label}
                  <Pending />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div id={EXTRA_SLOT} className="flex shrink-0 items-center" />
    </div>
  );
}
