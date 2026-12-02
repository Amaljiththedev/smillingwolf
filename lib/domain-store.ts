import { resolve4, resolveCname } from "node:dns/promises";
import { connection } from "next/server";
import { dnsPointsAtUs, type DnsResult } from "@/lib/custom-domains";
import { WordPressError, isDemo, wpListDomains, wpSetDomain, type SiteDomain } from "@/lib/wordpress";

/*
  Where each site's own domain is kept, and which site a domain belongs to.
  WordPress stores them (routes in docs/admin-api.md); the demo copy keeps
  them in memory until the server restarts.

  CUSTOM_DOMAIN_TARGET is the host name clients point their domain at with a
  CNAME record (for example sites.consultation.smilingwolf.co.uk). Until it is
  set, domains can be saved but are not served.
*/

export function domainTarget(): string | null {
  const target = process.env.CUSTOM_DOMAIN_TARGET?.trim().toLowerCase().replace(/\.$/, "");
  return target && /^[a-z0-9.-]+\.[a-z]{2,63}$/.test(target) ? target : null;
}

const KEY = Symbol.for("openplan.domains.demo");
function memory(): Map<string, SiteDomain> {
  const holder = globalThis as unknown as Record<symbol, Map<string, SiteDomain> | undefined>;
  holder[KEY] ??= new Map();
  return holder[KEY];
}

/* Looked up on every visit to a custom domain, so the list is kept for a minute. */
let cached: { at: number; list: SiteDomain[] } | null = null;

async function all(): Promise<SiteDomain[]> {
  if (isDemo()) return [...memory().values()];
  const now = Date.now();
  if (cached && now - cached.at < 60_000) return cached.list;
  try {
    const list = await wpListDomains();
    cached = { at: now, list };
    return list;
  } catch (error) {
    if (error instanceof WordPressError && error.status === 404) {
      throw new WordPressError("Own domains need a plugin update (the domain routes in docs/admin-api.md).", 501);
    }
    throw error;
  }
}

export async function getSiteDomain(site: string): Promise<SiteDomain | null> {
  await connection();
  try {
    return (await all()).find((entry) => entry.site === site) ?? null;
  } catch {
    return null;
  }
}

/** The site served at a domain, if any. */
export async function siteForDomain(domain: string): Promise<string | null> {
  await connection();
  try {
    return (await all()).find((entry) => entry.domain === domain)?.site ?? null;
  } catch (error) {
    console.error("[domains] lookup failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

/** Another site already using this domain, if any. */
export async function domainTakenBy(domain: string, site: string): Promise<string | null> {
  return (await all()).find((entry) => entry.domain === domain && entry.site !== site)?.site ?? null;
}

export async function setSiteDomain(site: string, domain: string | null, check?: { connected: boolean; checkedAt: string }): Promise<SiteDomain | null> {
  cached = null;
  if (isDemo()) {
    if (!domain) {
      memory().delete(site);
      return null;
    }
    const entry: SiteDomain = { site, domain, connected: check?.connected ?? false, checkedAt: check?.checkedAt ?? null };
    memory().set(site, entry);
    return entry;
  }
  return wpSetDomain(site, { domain, connected: check?.connected ?? false, checkedAt: check?.checkedAt ?? null });
}

/** Asks DNS whether the domain points at us yet. */
export async function checkDomainDns(domain: string): Promise<DnsResult> {
  const target = domainTarget();
  if (!target) return { connected: false, reason: "Own domains are not switched on yet (CUSTOM_DOMAIN_TARGET is not set)." };
  const quiet = <T,>(lookup: Promise<T[]>) => lookup.catch(() => [] as T[]);
  const [cname, addresses, targetAddresses] = await Promise.all([quiet(resolveCname(domain)), quiet(resolve4(domain)), quiet(resolve4(target))]);
  return dnsPointsAtUs(target, { cname, addresses }, targetAddresses);
}
