import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SchemeView, schemeMetadata } from "@/components/site/scheme";
import { normaliseDomain } from "@/lib/custom-domains";
import { siteForDomain } from "@/lib/domain-store";

/*
  A client's own domain (decision 4). The proxy sends the home page of any
  host that is not ours here (when CUSTOM_DOMAIN_TARGET is set), and this
  finds which site that domain belongs to.
*/

export const instant = false;

async function slugFor(params: Promise<{ host: string }>): Promise<string | null> {
  const domain = normaliseDomain(decodeURIComponent((await params).host));
  return domain ? siteForDomain(domain) : null;
}

export async function generateMetadata({ params }: { params: Promise<{ host: string }> }): Promise<Metadata> {
  const slug = await slugFor(params);
  return slug ? schemeMetadata(slug) : {};
}

export default async function CustomDomainPage({ params }: { params: Promise<{ host: string }> }) {
  const slug = await slugFor(params);
  if (!slug) notFound();
  return <SchemeView slug={slug} />;
}
