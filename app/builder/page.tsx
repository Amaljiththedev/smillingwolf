import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { NewSite } from "@/components/builder/new-site";
import { SiteThumbnail } from "@/components/builder/site-thumbnail";
import { TopBar } from "@/components/builder/top-bar";
import { getSession } from "@/lib/auth";
import { listSites, publicBase, sitesDomain } from "@/lib/site-directory";
import type { Site } from "@/lib/sites";
import { isDemo } from "@/lib/wordpress";
import { SCREEN } from "@/lib/layout";
import { cn } from "@/lib/utils";

export const instant = false;

/* One card per consultation site: a live preview of its page, then its name and status. */
function SiteCard({ site }: { site: Site }) {
  const live = site.status === "live";
  return (
    <Link
      href={`/builder/${site.id}`}
      className={cn(
        "group flex h-full flex-col rounded-[1.75rem] bg-paper p-2.5 text-left",
        "transition-[box-shadow,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "hover:-translate-y-1 hover:shadow-[0_30px_60px_-36px_rgba(19,23,19,0.55)]",
        "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink",
      )}
    >
      <SiteThumbnail site={site} />
      <div className="flex min-w-0 flex-1 flex-col gap-2 px-3 pb-3 pt-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 truncate font-serif text-[1.65rem] leading-[1.05] tracking-[-0.035em] text-ink">
            {site.name}
          </h2>
          <span
            className={cn(
              "mt-1 inline-flex h-6 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[0.75rem]",
              live ? "bg-ink text-white" : "bg-white text-ink/65",
            )}
          >
            <span aria-hidden="true" className={cn("size-1.5 rounded-full", live ? "bg-[#c2c698]" : "bg-ink/30")} />
            {live ? "Live" : "Draft"}
          </span>
        </div>
        <p className="truncate text-[0.85rem] text-ink/55">{site.domain}</p>
        <p className="mt-auto flex items-center justify-between gap-3 pt-2 text-[0.82rem] text-ink/50">
          <span>
            {site.stored
              ? "Saved in WordPress"
              : `${site.blocks.length} ${site.blocks.length === 1 ? "block" : "blocks"} · example`}
            {" · "}edited {site.updatedAt}
          </span>
          <ArrowUpRight
            className="size-4 shrink-0 text-ink/30 transition-[color,transform] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
            aria-hidden="true"
          />
        </p>
      </div>
    </Link>
  );
}

export default async function BuilderHome() {
  const session = await getSession();
  if (!session) redirect("/login?next=/builder");
  const [{ sites, error }, base] = await Promise.all([listSites(session), publicBase()]);

  return (
    <>
      <TopBar session={session} />

      <main className={SCREEN}>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <span className="inline-flex h-8 items-center rounded-lg bg-paper px-3 text-[0.8rem] text-ink">
              Your consultations
            </span>
            <h1 className="mt-4 text-[clamp(2.6rem,5vw,4.2rem)] leading-[1] text-ink">Sites</h1>
            <p className="mt-4 text-[1rem] text-ink/60">
              {sites.length === 1 ? "1 consultation site" : `${sites.length} consultation sites`}. Open one to edit its page and read
              its results.
            </p>
          </div>
          {/* Only the Smiling Wolf team creates sites for now; clients do not see the button. */}
          {session.admin && (
            <NewSite
              base={base}
              sitesDomain={sitesDomain()}
              disabledReason={isDemo() ? "Creating sites needs the WordPress back end (WP_API_URL)." : error}
            />
          )}
        </div>

        {error && (
          <p role="alert" className="mt-6 rounded-xl bg-coral/25 px-4 py-3 text-[0.9rem] text-ink">
            {error} Showing the example sites only.
          </p>
        )}

        <ul className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sites.map((site) => (
            <li key={site.id}>
              <SiteCard site={site} />
            </li>
          ))}
        </ul>

        <p className="mt-10 text-[0.85rem] text-ink/45">
          {isDemo() ? "Example sites. Connect WordPress to create your own." : "New sites are saved in WordPress. Example sites stay in this browser."}
        </p>
      </main>
    </>
  );
}
