import { notFound } from "next/navigation";
import { Moderation } from "@/components/dashboard/moderation";
import { WordPressNotice } from "@/components/dashboard/wordpress-notice";
import { requireSite } from "@/lib/site-access";
import { WordPressError, getComments, getDashboard } from "@/lib/wordpress";

export const instant = false;

export default async function ModeratePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { site } = await requireSite(id, `/builder/${id}/moderate`);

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
      <main className="min-h-[calc(100svh-3.5rem)] bg-white">
        {loaded ? (
          <Moderation siteId={site.id} name={loaded.name} initial={loaded.comments} themeLabels={loaded.themeLabels} />
        ) : (
          <WordPressNotice message={error ?? ""} />
        )}
      </main>
    </>
  );
}
