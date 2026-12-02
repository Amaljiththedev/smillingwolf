import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SchemeView, schemeMetadata } from "@/components/site/scheme";
import { siteAddress, siteFromHost } from "@/lib/site-address";
import { loadPublished, sitesDomain } from "@/lib/site-directory";

/*
  A scheme's public page: {app address}/{site name}, or its subdomain (the
  proxy sends {site}.<SITES_DOMAIN>/ here). The app's own routes (/builder,
  /login, ...) are matched before this one, and those names are reserved so
  no scheme can take them.
*/

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ site: string }> }): Promise<Metadata> {
  return schemeMetadata((await params).site);
}

export default async function SchemePage({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  /* With subdomains on, the old address (app/{site}) sends visitors to {site}.<SITES_DOMAIN>. Not permanent: the domain will change. */
  const domain = sitesDomain();
  if (domain && siteFromHost((await headers()).get("host"), domain) !== site && (await loadPublished(site))) {
    redirect(siteAddress(site, { sitesDomain: domain, base: "" }).url);
  }
  return <SchemeView slug={site} />;
}
