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
  "forgot-password", "reset-password", "people",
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
