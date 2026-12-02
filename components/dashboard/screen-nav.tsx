"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/*
  Screen tabs shared by a site's screens (site-nav.tsx) and the Smiling Wolf
  admin area (components/admin/admin-nav.tsx).

  Laptops and up: a sliding tab strip. Phones and tablets (below 1024px): the
  current screen's name is a button that opens a menu of all screens.
  The highlight moves the moment a tab is clicked; the old screen stays until
  the new one is ready, with a small dot on the tab meanwhile, so nothing flashes.
*/

export type NavTab = { href: string; label: string; hint: string; icon: LucideIcon };

/** Which tab is current, including the one just clicked while its screen loads. */
export function useScreenNav(base: string) {
  const pathname = usePathname();
  /* The tab just clicked, remembered against the page it was clicked on: once the
     address changes, the real current tab takes over again. */
  const [clicked, setClicked] = useState<{ from: string; href: string } | null>(null);
  const chosen = clicked && clicked.from === pathname ? clicked.href : null;
  const isCurrent = (href: string) => (chosen ? chosen === href : href === base ? pathname === base : pathname.startsWith(href));
  const pick = (href: string) => setClicked({ from: pathname, href });
  return { isCurrent, pick };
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

type Props = {
  tabs: readonly NavTab[];
  base: string;
  isCurrent: (href: string) => boolean;
  onPick: (href: string) => void;
  /** Accessible name for the tab list. */
  label: string;
  /** Unique per bar, so two strips never share a sliding highlight. */
  layoutId: string;
};

export function ScreenMenu({ tabs, base, isCurrent, onPick, label }: Omit<Props, "layoutId">) {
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
            aria-label={label}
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

export function TabStrip({ tabs, base, isCurrent, onPick, label, layoutId }: Props) {
  return (
    <nav aria-label={label} className="min-w-0 overflow-x-auto">
      <ul className="flex items-center gap-0.5 rounded-xl bg-paper p-1">
        {tabs.map((tab) => {
          const href = base + tab.href;
          const current = isCurrent(href);
          return (
            <li key={tab.label} className="relative">
              {current && (
                <motion.span
                  layoutId={layoutId}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-lg bg-ink"
                  transition={{ type: "spring", stiffness: 420, damping: 36 }}
                />
              )}
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                onClick={() => onPick(href)}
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
  );
}

/** Both forms, switching at 1024px. */
export function ScreenNav(props: Props) {
  return (
    <>
      <div className="min-w-0 lg:hidden">
        <ScreenMenu {...props} />
      </div>
      <div className="hidden min-w-0 lg:block">
        <TabStrip {...props} />
      </div>
    </>
  );
}
