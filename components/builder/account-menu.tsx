"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, LayoutGrid, LogOut, MonitorSmartphone, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { clearAllDrafts } from "@/lib/form-draft";

/*
  Who is signed in, and the two ways out, in one menu. The log-out actions are
  server actions passed in from the top bar, used as plain form actions, so they
  work before the page's JavaScript has loaded too.
*/
export function AccountMenu({
  name,
  email,
  admin = false,
  logout,
  logoutEverywhere,
}: {
  name: string;
  email: string;
  /** Smiling Wolf network admins also get a link to the admin area. */
  admin?: boolean;
  logout: () => Promise<void>;
  logoutEverywhere: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);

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

  const initial = name.charAt(0).toUpperCase() || "?";

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex h-10 items-center gap-2 rounded-xl pl-1.5 pr-2.5 text-ink transition-colors duration-200",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
          open ? "bg-paper" : "hover:bg-paper",
        )}
      >
        <span aria-hidden="true" className="grid size-7 place-items-center rounded-lg bg-ink text-[0.78rem] text-white">
          {initial}
        </span>
        <span className="hidden max-w-[9rem] truncate text-[0.88rem] sm:inline">{name}</span>
        <ChevronDown
          className={cn("size-3.5 text-ink/50 transition-transform duration-200", open && "rotate-180")}
          aria-hidden="true"
        />
        <span className="sr-only">Account menu</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="absolute right-0 z-50 mt-2 w-64 origin-top-right rounded-2xl bg-white p-1.5 shadow-[0_24px_50px_-20px_rgba(19,23,19,0.45)] ring-1 ring-ink/5"
          >
            <div className="px-3 pb-2.5 pt-2">
              <p className="truncate text-[0.92rem] text-ink">{name}</p>
              <p className="truncate text-[0.78rem] text-ink/50">{email}</p>
            </div>
            <div className="border-t border-ink/[0.07] py-1.5">
              <Link
                href="/builder"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.88rem] text-ink transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-ink"
              >
                <LayoutGrid className="size-4 text-ink/60" aria-hidden="true" />
                Your sites
              </Link>
              {admin && (
                <Link
                  href="/admin"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.88rem] text-ink transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-ink"
                >
                  <ShieldCheck className="size-4 text-ink/60" aria-hidden="true" />
                  Smiling Wolf admin
                </Link>
              )}
            </div>
            <div className="border-t border-ink/[0.07] pt-1.5">
              <form action={logout} onSubmit={clearAllDrafts}>
                <button
                  type="submit"
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[0.88rem] text-ink transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-ink"
                >
                  <LogOut className="size-4 text-ink/60" aria-hidden="true" />
                  Log out
                </button>
              </form>
              <form action={logoutEverywhere} onSubmit={clearAllDrafts}>
                <button
                  type="submit"
                  className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left text-[0.88rem] text-ink transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-ink"
                >
                  <MonitorSmartphone className="mt-0.5 size-4 shrink-0 text-ink/60" aria-hidden="true" />
                  <span>
                    Log out everywhere
                    <span className="block text-[0.76rem] text-ink/50">Every device and browser</span>
                  </span>
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
