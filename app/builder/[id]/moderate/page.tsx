import { notFound } from "next/navigation";
import { TopBar } from "@/components/builder/top-bar";
import { Moderation } from "@/components/dashboard/moderation";
import { SiteNav } from "@/components/dashboard/site-nav";
import { WordPressNotice } from "@/components/dashboard/wordpress-notice";
import { requireSite } from "@/lib/site-access";
import { WordPressError, demoNote, getComments, getDashboard } from "@/lib/wordpress";

export const instant = false;

export default async function ModeratePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, site } = await requireSite(id, `/builder/${id}/moderate`);

  if (!site.wordpress) notFound();

  let loaded;
  let error: string | null = null;
  try {
    const [comments, dashboard] = await Promise.all([getComments(site.wordpress, "all"), getDashboard(site.wordpress)]);
    loaded = { comments, themeLabels: dashboard.themeLabels, name: dashboard.site.name };
  } catch (e) {
    error = e instanceof WordPressError ? e.message : "Could not load the comments.";
  }

  return (
    <>
      <TopBar session={session}>
        <SiteNav site={site} />
      </TopBar>
      <main className="min-h-[calc(100svh-3.5rem)] bg-paper">
        {loaded ? (
          <Moderation siteId={site.id} name={loaded.name} initial={loaded.comments} themeLabels={loaded.themeLabels} note={demoNote()} />
        ) : (
          <WordPressNotice message={error ?? ""} />
        )}
      </main>
    </>
  );
}
