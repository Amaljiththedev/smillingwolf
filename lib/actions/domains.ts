"use server";

import { revalidatePath } from "next/cache";
import { allowedHosts } from "@/lib/app-url";
import { customDomainProblem, normaliseDomain } from "@/lib/custom-domains";
import { checkDomainDns, domainTakenBy, domainTarget, setSiteDomain } from "@/lib/domain-store";
import { hit } from "@/lib/rate-limit";
import { openSite } from "@/lib/site-access";
import { sitesDomain } from "@/lib/site-directory";
import { WordPressError } from "@/lib/wordpress";

/*
  A site's own domain (decision 4). Anyone who can open the site may set it;
  the site is always found from its builder id through openSite, so nobody
  can change another site's domain.
*/

export type DomainState = { domain: string | null; connected: boolean; checkedAt: string | null; target: string | null; note?: string };
type Result = { ok: true; data: DomainState } | { ok: false; error: string };

function hostOf(url: string | undefined): string | null {
  try {
    return url ? new URL(url).host : null;
  } catch {
    return null;
  }
}

async function siteKey(siteId: string): Promise<{ key: string; uid: number }> {
  const access = await openSite(siteId);
  if (!access.ok) throw new WordPressError(access.reason === "login" ? "Your session has ended. Log in again." : "No such site.", access.reason === "login" ? 401 : 404);
  return { key: access.site.wordpress ?? access.site.id, uid: access.session.uid };
}

function failed(error: unknown): Result {
  if (error instanceof WordPressError) return { ok: false, error: error.message };
  console.error("[domains] change failed:", error instanceof Error ? error.message : error);
  return { ok: false, error: "Could not save the domain. Try again." };
}

/** Saves the domain (or removes it when empty), then checks its DNS straight away. */
export async function saveDomainAction(siteId: string, value: string): Promise<Result> {
  try {
    const { key } = await siteKey(siteId);
    const domain = normaliseDomain(value);
    if (!domain) {
      await setSiteDomain(key, null);
      revalidatePath(`/builder/${siteId}`);
      return { ok: true, data: { domain: null, connected: false, checkedAt: null, target: domainTarget() } };
    }
    const problem = customDomainProblem(domain, [
      ...allowedHosts(process.env),
      sitesDomain(),
      hostOf(process.env.APP_URL),
      hostOf(process.env.PUBLIC_SITE_URL),
      hostOf(process.env.WP_API_URL),
      domainTarget(),
    ]);
    if (problem) return { ok: false, error: problem };
    if (await domainTakenBy(domain, key)) return { ok: false, error: "Another consultation already uses that domain." };
    const dns = await checkDomainDns(domain);
    const checkedAt = new Date().toISOString();
    const saved = await setSiteDomain(key, domain, { connected: dns.connected, checkedAt });
    revalidatePath(`/builder/${siteId}`);
    return { ok: true, data: { domain, connected: saved?.connected ?? dns.connected, checkedAt, target: domainTarget(), note: dns.connected ? undefined : dns.reason } };
  } catch (error) {
    return failed(error);
  }
}

/** Checks again whether the domain's DNS points at us. */
export async function checkDomainAction(siteId: string, value: string): Promise<Result> {
  try {
    const { key, uid } = await siteKey(siteId);
    if (!hit(`domain-check:${uid}`, 30, 60 * 60_000)) return { ok: false, error: "That is a lot of checks in an hour. Wait a while and try again." };
    const domain = normaliseDomain(value);
    if (!domain) return { ok: false, error: "Save a domain first." };
    if (await domainTakenBy(domain, key)) return { ok: false, error: "Another consultation already uses that domain." };
    const dns = await checkDomainDns(domain);
    const checkedAt = new Date().toISOString();
    await setSiteDomain(key, domain, { connected: dns.connected, checkedAt });
    return { ok: true, data: { domain, connected: dns.connected, checkedAt, target: domainTarget(), note: dns.connected ? undefined : dns.reason } };
  } catch (error) {
    return failed(error);
  }
}
