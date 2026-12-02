import { headers } from "next/headers";
import { canOpenSite, type Viewer } from "@/lib/authz";
import { cache } from "react";
import { isBlockKind, newBlock } from "@/lib/blocks";
import { isEditorState } from "@/lib/editor";
import { isSlug, normaliseSitesDomain, siteAddress } from "@/lib/site-address";
import { DEMO_SITES, getSite, type Block, type Site } from "@/lib/sites";
import { themeById } from "@/lib/themes";
import { WordPressError, getSchemePage, isDemo, listSchemes, type SchemeSummary, type StoredPage } from "@/lib/wordpress";

/*
  Where the app finds its sites (server only).

  - The example sites in lib/sites.ts, which keep their drafts in the browser.
  - Every scheme site in the WordPress network. Their pages are saved in
    WordPress and published at {app address}/{slug}.

  In demo mode (no WP_API_URL) only the example sites exist.
*/

const DEFAULT_ACCENT = "#ff8c88";

/**
 * The address visitors use, without a trailing slash: PUBLIC_SITE_URL when
 * set (e.g. https://www.smilingwolf.co.uk), otherwise this request's host.
 */
export async function publicBase(): Promise<string> {
  const set = process.env.PUBLIC_SITE_URL?.replace(/\/+$/, "");
  if (set) return set;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** SITES_DOMAIN, cleaned: the domain sites get subdomains of, or null to use base/slug addresses. */
export function sitesDomain(): string | null {
  return normaliseSitesDomain(process.env.SITES_DOMAIN);
}

/** The address without the protocol, for showing to people. */
export function displayAddress(base: string, slug: string): string {
  return siteAddress(slug, { sitesDomain: sitesDomain(), base }).display;
}

/** A first page for a new scheme, so the editor never opens empty. */
export function starterBlocks(name: string): Block[] {
  const header = newBlock("header");
  header.props = { ...header.props, title: name };
  const hero = newBlock("hero");
  hero.props = { ...hero.props, title: `Have your say on ${name}` };
  return [header, hero, newBlock("map"), newBlock("survey"), newBlock("footer")];
}

/** A stored page checked against the editor's shape; unknown block kinds are dropped. */
export function readStoredPage(page: StoredPage | null): { blocks: Block[]; accent: string; theme: string } | null {
  if (!page) return null;
  const candidate: unknown = { ...page, accent: page.accent ?? DEFAULT_ACCENT };
  if (!isEditorState(candidate)) return null;
  return {
    blocks: (candidate.blocks as Block[]).filter((block) => isBlockKind(block.kind)),
    accent: candidate.accent,
    theme: themeById(typeof page.theme === "string" ? page.theme : undefined).id,
  };
}

const schemes = cache(async (): Promise<SchemeSummary[]> => listSchemes());

function summaryToSite(summary: SchemeSummary, base: string): Site {
  return {
    id: summary.slug,
    name: summary.name,
    domain: displayAddress(base, summary.slug),
    url: siteAddress(summary.slug, { sitesDomain: sitesDomain(), base }).url,
    status: summary.published ? "live" : "draft",
    wordpress: summary.slug,
    brand: { accent: DEFAULT_ACCENT, logoText: summary.name },
    blocks: [],
    updatedAt: (summary.savedAt ?? summary.createdAt).slice(0, 10),
    stored: true,
    publishedAt: summary.publishedAt,
  };
}

/** The sites this viewer may open: their WordPress schemes first, then the examples. */
export async function listSites(viewer: Viewer): Promise<{ sites: Site[]; error: string | null }> {
  const examples = DEMO_SITES.filter((site) => canOpenSite(viewer, site.wordpress));
  if (isDemo()) return { sites: examples, error: null };
  try {
    const base = await publicBase();
    const demoIds = new Set(DEMO_SITES.map((site) => site.id));
    const stored = (await schemes())
      .filter((s) => !demoIds.has(s.slug) && canOpenSite(viewer, s.slug))
      .map((s) => summaryToSite(s, base));
    return { sites: [...stored, ...examples], error: null };
  } catch (error) {
    if (!(error instanceof WordPressError)) console.error("[sites] listing failed:", error);
    return {
      sites: examples,
      error:
        error instanceof WordPressError
          ? error.message
          : process.env.NODE_ENV === "development" && error instanceof Error
            ? `Could not load the sites from WordPress (${error.message}).`
            : "Could not load the sites from WordPress.",
    };
  }
}

/** One site with its draft page, for the editor and the results screens. */
export const loadSite = cache(async (id: string): Promise<Site | undefined> => {
  const demo = getSite(id);
  if (demo) return demo;
  if (isDemo() || !isSlug(id)) return undefined;

  const summary = (await schemes()).find((s) => s.slug === id);
  if (!summary) return undefined;
  const site = summaryToSite(summary, await publicBase());
  const page = await getSchemePage(id);
  const draft = readStoredPage(page.draft);
  return {
    ...site,
    name: page.name || site.name,
    blocks: draft?.blocks ?? starterBlocks(page.name || site.name),
    brand: { accent: draft?.accent ?? DEFAULT_ACCENT, logoText: page.name || site.name },
    theme: draft?.theme,
    publishedAt: page.publishedAt,
  };
});

/** The published page for visitors, or null when there is none. */
export async function loadPublished(slug: string): Promise<{ name: string; blocks: Block[]; accent: string; theme: string } | null> {
  if (isDemo() || !isSlug(slug)) return null;
  try {
    if (!(await schemes()).some((s) => s.slug === slug && s.published)) return null;
    const page = await getSchemePage(slug);
    const published = readStoredPage(page.published);
    return published ? { name: page.name, ...published } : null;
  } catch {
    return null;
  }
}
