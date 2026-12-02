"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { PRODUCT } from "@/lib/brand";
import { LANDING_NAV } from "@/lib/landing";
import { accountLink } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/*
  Landing navigation: wordmark, section links, account and demo buttons.
  Gains a paper background once the page scrolls. Below lg the links fold
  into a menu. signedIn swaps "Log in" for "Open builder".
*/
export function LandingNav({ signedIn }: { signedIn: boolean }) {
  const account = accountLink(signedIn);
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-colors duration-300",
        open ? "bg-cream" : scrolled ? "bg-cream/85 backdrop-blur-md" : "bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-[80rem] items-center gap-6 px-5 md:h-[4.5rem] md:px-8">
        <a
          href="#top"
          className="rounded-md font-serif text-[1.7rem] leading-none tracking-[-0.04em] text-cocoa focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cocoa"
        >
          {PRODUCT.name}
        </a>

        <nav aria-label="Main" className="mx-auto hidden lg:block">
          <ul className="flex items-center gap-1">
            {LANDING_NAV.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="rounded-lg px-3 py-2 font-text text-[0.95rem] text-cocoa/75 transition-colors hover:bg-sand hover:text-cocoa focus-visible:outline-2 focus-visible:outline-cocoa"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <Link
            href={account.href}
            className="hidden h-10 items-center rounded-xl bg-sand px-4 font-text text-[0.92rem] text-cocoa transition-colors hover:bg-[#ece6e1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cocoa sm:inline-flex"
          >
            {account.label}
          </Link>
          <a
            href="#demo"
            className="hidden h-10 items-center rounded-xl bg-cocoa px-4 font-text text-[0.92rem] text-cream transition-colors hover:bg-[#2c322c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cocoa sm:inline-flex"
          >
            Book a demo
          </a>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((value) => !value)}
            className="grid size-10 place-items-center rounded-xl text-cocoa hover:bg-sand focus-visible:outline-2 focus-visible:outline-cocoa lg:hidden"
          >
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
            <span aria-hidden="true" className="relative block h-3 w-5">
              <span
                className={cn(
                  "absolute left-0 h-[1.5px] w-full bg-current transition-transform duration-300",
                  open ? "top-1.5 rotate-45" : "top-0",
                )}
              />
              <span
                className={cn(
                  "absolute left-0 h-[1.5px] w-full bg-current transition-transform duration-300",
                  open ? "top-1.5 -rotate-45" : "top-3",
                )}
              />
            </span>
          </button>
        </div>
      </div>

      <div id={menuId} hidden={!open} className="border-t border-cocoa/10 px-5 pb-6 pt-2 lg:hidden">
        <ul className="flex flex-col">
          {LANDING_NAV.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                onClick={() => setOpen(false)}
                className="block border-b border-cocoa/10 py-3.5 font-serif text-[1.8rem] leading-none tracking-[-0.03em] text-cocoa"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Link
            href={account.href}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-sand font-text text-cocoa"
          >
            {account.label}
          </Link>
          <a
            href="#demo"
            onClick={() => setOpen(false)}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-cocoa font-text text-cream"
          >
            Book a demo
          </a>
        </div>
      </div>
    </header>
  );
}
