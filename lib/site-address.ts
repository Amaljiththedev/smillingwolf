/*
  A scheme's web address is the app's own address plus a short name:
  www.example.com/millbrook-yards. The same rules are checked by the
  WordPress plugin (class-pages.php), which has the final say.
*/

/** Paths the app or WordPress already use. Keep in step with SWC_Pages::RESERVED. */
export const RESERVED_SLUGS = new Set([
  "api", "app", "builder", "login", "logout", "signup", "account", "dashboard", "settings",
  "plan-image", "fonts", "static", "public", "assets", "images", "favicon-ico", "robots-txt", "sitemap",
  "wp-admin", "wp-json", "wp-content", "wp-includes", "wp-login", "feed", "embed",
  "www", "web", "root", "admin", "main", "invite", "administrator", "files", "blog",
  "forgot-password", "reset-password", "people", "payment", "domain",
]);

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "Millbrook Yards, Phase 2" becomes "millbrook-yards-phase-2". */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

/** Why an address cannot be used, or null when it can. */
export function slugProblem(slug: string): string | null {
  if (!SLUG_RE.test(slug)) return "Use lower-case letters, numbers and single hyphens.";
  if (slug.length < 3 || slug.length > 40) return "Use between 3 and 40 characters.";
  if (RESERVED_SLUGS.has(slug)) return "That address is reserved. Try another.";
  return null;
}

/** True when a path segment could be a scheme's address (used before asking WordPress). */
export function isSlug(value: string): boolean {
  return slugProblem(value) === null;
}

/* ---------- Subdomains (decision 4) ---------- */

/*
  With SITES_DOMAIN set (for now consultation.smilingwolf.co.uk), each site
  lives at its own subdomain: millbrook-yards.consultation.smilingwolf.co.uk.
  The domain is only ever read from that setting, so moving to another domain
  later is a settings change. "localhost:3000" works for trying it locally
  (millbrook-yards.localhost:3000 opens in Chrome and Firefox).
*/

const HOSTNAME_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

/** "Consultation.SmilingWolf.co.uk" or "https://x.y/" to "consultation.smilingwolf.co.uk"; null when it is not a host name. */
export function normaliseSitesDomain(value: string | undefined | null): string | null {
  if (!value) return null;
  const host = value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const [name, port, ...rest] = host.split(":");
  if (rest.length || !HOSTNAME_RE.test(name) || (port !== undefined && !/^\d{1,5}$/.test(port))) return null;
  return host;
}

function withoutPort(host: string): string {
  return host.replace(/:\d+$/, "");
}

/** The site a request's host names, or null when it is not one of the sites' subdomains. */
export function siteFromHost(host: string | null, sitesDomain: string | null): string | null {
  if (!host || !sitesDomain) return null;
  const name = withoutPort(host.trim().toLowerCase().replace(/\.$/, ""));
  const domain = withoutPort(sitesDomain);
  if (!name.endsWith(`.${domain}`)) return null;
  const label = name.slice(0, -(domain.length + 1));
  if (!label || label.includes(".")) return null;
  return isSlug(label) ? label : null;
}

/** Where visitors find a site: its subdomain when SITES_DOMAIN is set, otherwise base/slug. */
export function siteAddress(slug: string, { sitesDomain, base }: { sitesDomain: string | null; base: string }): { url: string; display: string } {
  if (sitesDomain) {
    const name = withoutPort(sitesDomain);
    const secure = !(name === "localhost" || name === "127.0.0.1" || name.endsWith(".localhost"));
    return { url: `${secure ? "https" : "http"}://${slug}.${sitesDomain}`, display: `${slug}.${sitesDomain}` };
  }
  const root = base.replace(/\/+$/, "");
  return { url: `${root}/${slug}`, display: `${root.replace(/^https?:\/\//, "")}/${slug}` };
}
