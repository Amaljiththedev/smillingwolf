"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { canCreateSites } from "@/lib/authz";
import { isEditorState } from "@/lib/editor";
import { slugProblem } from "@/lib/site-address";
import { openSite } from "@/lib/site-access";
import {
  WordPressError,
  createScheme,
  publishSchemePage,
  saveSchemePage,
  unpublishSchemePage,
  type StoredPage,
} from "@/lib/wordpress";

/*
  Builder actions that write to WordPress. Each checks the session, and the
  page actions only touch sites that are stored in WordPress, looked up by
  their builder id, so the browser can never aim a write at another site.
*/

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function attempt<T>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    return { ok: false, error: error instanceof WordPressError ? error.message : "Something went wrong. Try again." };
  }
}

/** The WordPress path of a stored site this user may open; throws otherwise. */
async function storedSlug(siteId: string): Promise<string> {
  const access = await openSite(siteId);
  if (!access.ok) {
    throw access.reason === "login"
      ? new WordPressError("Your session has ended. Log in again.", 401)
      : new WordPressError("This site is not saved in WordPress.", 404);
  }
  if (!access.site.stored || !access.site.wordpress) throw new WordPressError("This site is not saved in WordPress.", 404);
  return access.site.wordpress;
}

function cleanPage(page: unknown): StoredPage {
  if (!isEditorState(page)) throw new WordPressError("That page could not be read.", 400);
  return {
    blocks: page.blocks.map(({ id, kind, props }) => ({ id, kind, props })),
    accent: page.accent,
    theme: typeof page.theme === "string" ? page.theme : null,
  };
}

export async function createSite(input: { name: string; slug: string }): Promise<Result<{ id: string }>> {
  return attempt(async () => {
    const session = await getSession();
    if (!session) throw new WordPressError("Your session has ended. Log in again.", 401);
    if (!canCreateSites(session)) throw new WordPressError("Your account cannot create sites.", 403);
    const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 80) throw new WordPressError("Give the site a name of 2 to 80 characters.", 400);
    const slug = String(input.slug ?? "");
    const problem = slugProblem(slug);
    if (problem) throw new WordPressError(problem, 400);
    const created = await createScheme(name, slug, session.uid);
    revalidatePath("/builder");
    return { id: created.slug };
  });
}

export async function savePage(siteId: string, page: unknown): Promise<Result<{ savedAt: string }>> {
  return attempt(async () => {
    const saved = await saveSchemePage(await storedSlug(siteId), cleanPage(page));
    return { savedAt: saved.savedAt };
  });
}

/** Saves the page as it is now, then publishes it, so what is live is what is on screen. */
export async function publishPage(siteId: string, page: unknown): Promise<Result<{ publishedAt: string | null }>> {
  return attempt(async () => {
    const slug = await storedSlug(siteId);
    await saveSchemePage(slug, cleanPage(page));
    const result = await publishSchemePage(slug);
    revalidatePath(`/${slug}`);
    revalidatePath("/builder");
    return { publishedAt: result.publishedAt };
  });
}

export async function unpublishPage(siteId: string): Promise<Result<true>> {
  return attempt(async () => {
    const slug = await storedSlug(siteId);
    await unpublishSchemePage(slug);
    revalidatePath(`/${slug}`);
    revalidatePath("/builder");
    return true as const;
  });
}
