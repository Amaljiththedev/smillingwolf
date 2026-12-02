"use server";

import { appAddress } from "@/lib/auth";
import { hit } from "@/lib/rate-limit";
import { openSite } from "@/lib/site-access";
import { WordPressError, invitePerson, removePerson, type Person } from "@/lib/wordpress";

/*
  Who can open a site. Anyone who can open the site may invite or remove
  others (not themselves); WordPress does the account work and the email.
  The site is always found from its builder id through openSite, so the
  browser can never aim these at a site it cannot open.
*/

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function siteFor(siteId: string) {
  const access = await openSite(siteId);
  if (!access.ok) {
    throw access.reason === "login"
      ? new WordPressError("Your session has ended. Log in again.", 401)
      : new WordPressError("No such site.", 404);
  }
  if (!access.site.wordpress) throw new WordPressError("This site has no WordPress site behind it.", 404);
  return { session: access.session, slug: access.site.wordpress };
}

async function attempt<T>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    return { ok: false, error: error instanceof WordPressError ? error.message : "Something went wrong. Try again." };
  }
}

export async function inviteToSite(
  siteId: string,
  input: { email: string; name: string },
): Promise<Result<{ person: Person; emailed: boolean }>> {
  return attempt(async () => {
    const { session, slug } = await siteFor(siteId);
    const email = String(input.email ?? "").trim().toLowerCase().slice(0, 200);
    const name = String(input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
    if (!EMAIL_RE.test(email)) throw new WordPressError("Enter an email address like name@council.gov.uk.", 400);
    if (!hit(`invite:${session.uid}`, 20, 60 * 60_000)) {
      throw new WordPressError("That is a lot of invites in an hour. Wait a while and try again.", 429);
    }
    const appUrl = await appAddress();
    if (!appUrl) throw new WordPressError("Invites are not set up on this copy yet (APP_URL is missing).", 503);
    return invitePerson(slug, { email, name, appUrl, inviter: session.uid });
  });
}

export async function removeFromSite(siteId: string, personId: number): Promise<Result<{ ok: true }>> {
  return attempt(async () => {
    const { session, slug } = await siteFor(siteId);
    if (!Number.isInteger(personId) || personId <= 0) throw new WordPressError("No such person.", 400);
    if (personId === session.uid) throw new WordPressError("You cannot remove yourself.", 400);
    return removePerson(slug, personId);
  });
}
