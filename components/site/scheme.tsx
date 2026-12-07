import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicPage } from "@/components/site/public-page";
import { SiteWarning } from "@/components/site/site-warning";
import { publicSiteView } from "@/lib/admin/store";
import { loadPublished } from "@/lib/site-directory";
import { getPublicComments } from "@/lib/wordpress";

/*
  A scheme's published page, shared by every address it is served at: the
  app's /{site}, its subdomain, and the client's own domain. Only the
  published copy is shown; drafts stay in the builder.
*/

export async function schemeMetadata(slug: string): Promise<Metadata> {
  const [page, view] = await Promise.all([loadPublished(slug), publicSiteView(slug)]);
  if (page && view === "warning") return { title: "Consultation unavailable", robots: { index: false, follow: false } };
  return page ? { title: page.name } : {};
}

export async function SchemeView({ slug }: { slug: string }) {
  const [page, view, comments] = await Promise.all([loadPublished(slug), publicSiteView(slug), getPublicComments(slug)]);
  if (!page) notFound();
  /* After a client's grace period, visitors get the data-removal warning instead (decision 5). */
  if (view === "warning") return <SiteWarning />;
  return <PublicPage blocks={page.blocks} accent={page.accent} theme={page.theme} site={slug} comments={comments} />;
}
