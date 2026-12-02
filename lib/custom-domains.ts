/*
  Clients' own domains (decision 4): a site can also be served at an address
  the client owns, like consult.riverside.gov.uk. The client adds a DNS
  record pointing that name at us; once it does, visitors to it see the site.

  Pure, so it is tested without DNS (tests/custom-domains.test.ts). Looking
  domains up and saving them is in lib/domain-store.ts.
*/

const LABEL = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const DOMAIN_RE = new RegExp(`^(?=.{4,253}$)(?:${LABEL}\\.)+[a-z]{2,63}$`);
const IP_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

/** "HTTPS://Consult.Riverside.gov.uk/" to "consult.riverside.gov.uk". Empty stays empty. */
export function normaliseDomain(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
}

/**
 * Why a domain cannot be used for a site, or null when it can. `ours` are the
 * hosts this service already uses (the app, the sites domain), which no
 * client may claim.
 */
export function customDomainProblem(domain: string, ours: readonly (string | null | undefined)[] = []): string | null {
  if (!domain) return "Enter a domain, like consult.yourcouncil.gov.uk.";
  if (domain.includes(":")) return "Leave out the port number.";
  if (IP_RE.test(domain)) return "Use a domain name, not an IP address.";
  if (!DOMAIN_RE.test(domain)) return "That is not a domain name. It should look like consult.yourcouncil.gov.uk.";
  for (const host of ours) {
    const own = host?.replace(/:\d+$/, "").toLowerCase();
    if (own && (domain === own || domain.endsWith(`.${own}`))) return "That address belongs to Openplan already. Use a domain your organisation owns.";
  }
  if (domain.split(".").length < 3) {
    return "Use a subdomain, like consult.yourcouncil.gov.uk, so your main website is not affected.";
  }
  return null;
}

export type DnsResult = { connected: true } | { connected: false; reason: string };

/**
 * Whether a domain's DNS points at us: a CNAME to the target, or the same
 * addresses as the target. Inputs are what a DNS lookup returned.
 */
export function dnsPointsAtUs(
  target: string,
  found: { cname: string[]; addresses: string[] },
  targetAddresses: string[],
): DnsResult {
  const want = target.toLowerCase().replace(/\.$/, "");
  if (found.cname.some((name) => name.toLowerCase().replace(/\.$/, "") === want)) return { connected: true };
  if (found.addresses.length && targetAddresses.length && found.addresses.every((address) => targetAddresses.includes(address))) {
    return { connected: true };
  }
  if (!found.cname.length && !found.addresses.length) return { connected: false, reason: "No DNS record found for this domain yet. New records can take up to a day to appear." };
  return { connected: false, reason: "The domain points somewhere else. Check the CNAME record matches exactly." };
}
