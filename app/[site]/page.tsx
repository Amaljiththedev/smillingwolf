import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicPage } from "@/components/site/public-page";
import { loadPublished } from "@/lib/site-directory";

/*
  A scheme's public page: {app address}/{site name}.
  Only the published copy is shown; drafts stay in the builder. The app's own
  routes (/builder, /login, ...) are matched before this one, and those names
  are reserved so no scheme can take them.
*/

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ site: string }> }): Promise<Metadata> {
  const { site } = await params;
  const page = await loadPublished(site);
  return page ? { title: page.name } : {};
}

export default async function SchemePage({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  const page = await loadPublished(site);
  if (!page) notFound();
  return <PublicPage blocks={page.blocks} accent={page.accent} theme={page.theme} />;
}
