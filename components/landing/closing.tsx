import Link from "next/link";
import { PRODUCT } from "@/lib/brand";
import { CONTACT, LANDING_NAV } from "@/lib/landing";
import { accountLink } from "@/lib/navigation";
import { Aura } from "./aura";
import { ButtonLink, Reveal } from "./ui";

/* Closing call to action. Also the #demo anchor every "Book a demo" points at. */
export function LandingCta({ signedIn }: { signedIn: boolean }) {
  const account = accountLink(signedIn);
  return (
    <section id="demo" aria-labelledby="demo-title" className="scroll-mt-20 px-4 py-10 md:px-8 md:py-16">
      <Reveal className="mx-auto max-w-[80rem]">
        <Aura tone="dusk" className="flex min-h-[30rem] flex-col items-center justify-center rounded-[1.75rem] px-6 py-20 text-center md:rounded-[2.25rem]">
          <h2
            id="demo-title"
            className="max-w-[14ch] text-balance font-serif text-[clamp(2.6rem,6vw,4.6rem)] font-normal leading-[1.02] tracking-[-0.035em] text-white"
          >
            Ready to hear from your community?
          </h2>
          <p className="mt-5 max-w-[30rem] text-pretty font-text text-[1.05rem] leading-[1.6] text-white/85">
            See a consultation site built live, and how the results come back to your team.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <ButtonLink href={CONTACT.href} variant="white" external>
              {CONTACT.label}
            </ButtonLink>
            <ButtonLink href={account.href} variant="glass">
              {account.label}
            </ButtonLink>
          </div>
        </Aura>
      </Reveal>
    </section>
  );
}

export function LandingFooter({ signedIn }: { signedIn: boolean }) {
  const account = accountLink(signedIn);
  const columns = [
    { title: "Product", links: LANDING_NAV.map((link) => ({ label: link.label, href: link.href })) },
    {
      title: "Account",
      links: [
        { label: account.label, href: account.href },
        ...(signedIn ? [] : [{ label: "Forgot password", href: "/forgot-password" }]),
      ],
    },
    { title: "Company", links: [{ label: PRODUCT.maker, href: CONTACT.href }] },
  ];

  return (
    <footer className="px-4 pb-10 pt-16 md:px-8 md:pt-24">
      <div className="mx-auto max-w-[80rem]">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <p className="font-serif text-[2.6rem] leading-none tracking-[-0.04em] text-cocoa">{PRODUCT.name}</p>
            <p className="mt-3 max-w-[18rem] font-text text-[0.95rem] leading-[1.55] text-cocoa/55">
              Public consultation sites, made by {PRODUCT.maker}.
            </p>
          </div>
          {columns.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <p className="font-text text-[0.95rem] font-medium text-cocoa">{column.title}</p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    {link.href.startsWith("/") ? (
                      <Link href={link.href} className="font-text text-[0.93rem] text-cocoa/55 hover:text-cocoa">
                        {link.label}
                      </Link>
                    ) : (
                      <a
                        href={link.href}
                        {...(link.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                        className="font-text text-[0.93rem] text-cocoa/55 hover:text-cocoa"
                      >
                        {link.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mt-14 border-t border-cocoa/10 pt-6 font-text text-[0.85rem] text-cocoa/50">
          © {PRODUCT.maker}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
