import { notFound } from "next/navigation";
import { TopBar } from "@/components/builder/top-bar";
import { People } from "@/components/dashboard/people";
import { SiteNav } from "@/components/dashboard/site-nav";
import { WordPressNotice } from "@/components/dashboard/wordpress-notice";
import { requireSite } from "@/lib/site-access";
import { WordPressError, isDemo, listPeople, type Person } from "@/lib/wordpress";

export const instant = false;

export default async function PeoplePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, site } = await requireSite(id, `/builder/${id}/people`);

  if (!site.wordpress) notFound();

  let people: Person[] | null = null;
  let error: string | null = null;
  try {
    people = await listPeople(site.wordpress);
  } catch (e) {
    error = e instanceof WordPressError ? e.message : "Could not load who has access.";
  }

  return (
    <>
      <TopBar session={session}>
        <SiteNav site={site} />
      </TopBar>
      <main className="min-h-[calc(100svh-3.5rem)] bg-paper">
        {people ? (
          <People siteId={site.id} siteName={site.name} me={session.uid} initial={people} demo={isDemo()} />
        ) : (
          <WordPressNotice message={error ?? ""} />
        )}
      </main>
    </>
  );
}
