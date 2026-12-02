import { TopBar } from "@/components/builder/top-bar";
import { SiteNav } from "@/components/dashboard/site-nav";
import { requireSite } from "@/lib/site-access";

/* Behind the session cookie, so always rendered per request. */
export const instant = false;

/*
  The top bar for every screen of one site (editor, dashboard, moderation,
  report, people). It lives here, not in each page, so it stays on screen while
  you switch tabs: nothing flashes, and the highlight slides to the new tab.
  The site and session lookups are cached per request, so the pages' own
  checks cost nothing extra.
*/
export default async function SiteScreensLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { session, site } = await requireSite(id, `/builder/${encodeURIComponent(id)}`);

  return (
    <>
      <TopBar session={session}>
        <SiteNav site={site} />
      </TopBar>
      {children}
    </>
  );
}
