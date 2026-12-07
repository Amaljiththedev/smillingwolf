import { notFound } from "next/navigation";
import { Dashboard } from "@/components/dashboard/dashboard";
import { WordPressNotice } from "@/components/dashboard/wordpress-notice";
import { requireSite } from "@/lib/site-access";
import { WordPressError, getDashboard, isDemo } from "@/lib/wordpress";

export const instant = false;

export default async function DashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { site } = await requireSite(id, `/builder/${id}/dashboard`);

  if (!site.wordpress) notFound();

  let data;
  let error: string | null = null;
  try {
    data = await getDashboard(site.wordpress);
  } catch (e) {
    error = e instanceof WordPressError ? e.message : "Could not load the results.";
  }

  return (
    <>
      <main className="min-h-[calc(100svh-3.5rem)] bg-white">
        {data ? <Dashboard siteId={site.id} initial={data} example={isDemo()} /> : <WordPressNotice message={error ?? ""} />}
      </main>
    </>
  );
}
