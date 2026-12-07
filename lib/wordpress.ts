import {
  cleanRange,
  type Comment,
  type DashboardData,
  type ExportType,
  type PublicComment,
  type Range,
} from "@/lib/consultation";
import { cookies } from "next/headers";
import type { Client, Invoice } from "@/lib/admin/model";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import marketHill from "@/lib/demo/market-hill.json";

/*
  Server-side client for the WordPress back end.

  The browser never talks to WordPress. This app's server calls the plugin's
  REST API with a WordPress application password kept in the environment, so
  clients log in once (here) and never see a WordPress account.

    WP_API_URL           e.g. http://localhost or https://consultation.smilingwolf.co.uk
    WP_API_USER          the WordPress user the app password belongs to
    WP_API_APP_PASSWORD  Users > Profile > Application passwords

  Only import this from server components, server actions and route handlers.

  Demo mode: when WP_API_URL is not set at all (for example the hosted
  preview on Vercel), results come from a saved copy of the example scheme in
  lib/demo instead, so the dashboard, moderation, report and downloads still
  work. Moderation changes then last only while the server instance is warm,
  and uploads are switched off.
*/

type Snapshot = {
  savedAt: string;
  dashboard: DashboardData;
  comments: Comment[];
  exports: Record<ExportType, { filename: string; rows: (string | number)[][] }>;
};

const SNAPSHOTS: Record<string, Snapshot> = { "market-hill": marketHill as unknown as Snapshot };

export function isDemo(): boolean {
  return !process.env.WP_API_URL;
}

function snapshot(site: string): Snapshot {
  const saved = SNAPSHOTS[sitePath(site)];
  if (!saved) throw new WordPressError("This scheme has no demo results.", 404);
  return saved;
}

/* Moderation changes made in demo mode, kept in memory for this server instance. */
const demoComments = new Map<string, Comment[]>();
function demoCommentList(site: string): Comment[] {
  if (!demoComments.has(site)) demoComments.set(site, structuredClone(snapshot(site).comments));
  return demoComments.get(site)!;
}

export class WordPressError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** The plugin's error code (swc_*), when WordPress sent one. */
    readonly code?: string,
  ) {
    super(message);
  }
}

function config() {
  const url = process.env.WP_API_URL;
  const user = process.env.WP_API_USER;
  const password = process.env.WP_API_APP_PASSWORD;
  if (!url || !user || !password) {
    throw new WordPressError(
      "The WordPress connection is not set up. Add WP_API_URL, WP_API_USER and WP_API_APP_PASSWORD to .env.local.",
      500,
    );
  }
  return { url: url.replace(/\/+$/, ""), auth: "Basic " + btoa(`${user}:${password}`) };
}

/**
 * Who is acting, for the plugin's audit log. Every call uses the app's own
 * WordPress account, so without this the log would name that account for
 * everything. Only changes are logged, so reads skip it. The session's
 * signature is checked here; whether the person may do the change is checked
 * by the action itself before it calls WordPress.
 */
async function actorHeader(method: string | undefined): Promise<Record<string, string>> {
  if (!method || method.toUpperCase() === "GET") return {};
  try {
    const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
    return session && session.uid > 0 ? { "X-SWC-Actor": String(session.uid) } : {};
  } catch {
    /* Outside a request (scripts, build): nobody to name. */
    return {};
  }
}

/** Scheme sites are multisite paths ("market-hill"). Anything else is refused. */
function sitePath(site: string): string {
  if (!/^[a-z0-9-]+$/.test(site)) throw new WordPressError("Unknown scheme.", 400);
  return site;
}

async function call<T>(site: string, path: string, init: RequestInit = {}, query?: Range): Promise<T> {
  const { url, auth } = config();
  const q = new URLSearchParams();
  const range = cleanRange(query ?? {});
  if (range.from) q.set("from", range.from);
  if (range.to) q.set("to", range.to);
  const qs = q.toString();

  let response: Response;
  try {
    /* Every consultation is reached through the main site (plugin 1.0+): one WordPress site per client holds several. */
    response = await fetch(`${url}/wp-json/swc/v1/consultations/${sitePath(site)}${path}${qs ? `${path.includes("?") ? "&" : "?"}${qs}` : ""}`, {
      ...init,
      cache: "no-store",
      headers: { Authorization: auth, Accept: "application/json", ...(await actorHeader(init.method)), ...(init.headers ?? {}) },
    });
  } catch {
    throw new WordPressError("Could not reach WordPress. Check that it is running and WP_API_URL is right.", 502);
  }

  if (!response.ok) {
    /* The plugin's own messages (trial cannot publish, page too big) are written for people, so pass them on. */
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    const ours = typeof body?.code === "string" && body.code.startsWith("swc_") && body.code !== "swc_not_signed_in" && body.code !== "swc_forbidden";
    const message = ours && body?.message
      ? body.message
      : response.status === 401 || response.status === 403
        ? "WordPress refused the app password. Check WP_API_USER and WP_API_APP_PASSWORD."
        : `WordPress answered ${response.status}.`;
    throw new WordPressError(message, response.status, ours ? body?.code : undefined);
  }
  return (await response.json()) as T;
}

export async function getDashboard(site: string, range: Range = {}): Promise<DashboardData> {
  if (isDemo()) {
    const data = structuredClone(snapshot(site).dashboard);
    const { from, to } = cleanRange(range);
    data.timeline = data.timeline.filter((p) => (!from || p.date >= from) && (!to || p.date <= to));
    return data;
  }
  return call<DashboardData>(site, "/dashboard", {}, range);
}

export async function getComments(site: string, status: Comment["status"] | "all"): Promise<Comment[]> {
  if (isDemo()) return demoCommentList(site).filter((c) => status === "all" || c.status === status);
  return call<Comment[]>(site, `/comments?status=${status}`);
}

export function moderateComment(
  site: string,
  id: number,
  change: { status?: Comment["status"]; theme?: string },
): Promise<{ ok: true }> {
  if (isDemo()) {
    const comment = demoCommentList(site).find((c) => c.id === Math.trunc(id));
    if (!comment) throw new WordPressError("That comment no longer exists.", 404);
    if (change.status) comment.status = change.status;
    if (change.theme !== undefined) {
      comment.theme = change.theme;
      comment.themeLabel = snapshot(site).dashboard.themeLabels[change.theme] ?? "";
    }
    return Promise.resolve({ ok: true as const });
  }
  return call<{ ok: true }>(site, `/comments/${Math.trunc(id)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(change),
  });
}

export function getExport(
  site: string,
  type: ExportType,
  range: Range = {},
): Promise<{ filename: string; rows: (string | number)[][] }> {
  if (isDemo()) return Promise.resolve(structuredClone(snapshot(site).exports[type]));
  return call(site, `/export/${type}`, {}, range);
}

/* ---------- Scheme sites and their pages (website builder) ---------- */

export type SchemeSummary = {
  slug: string;
  name: string;
  hasDraft: boolean;
  published: boolean;
  savedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
};

/** The builder's page as WordPress stores it. */
export type StoredPage = { blocks: unknown[]; accent: string | null; theme: string | null };

export type SchemePage = {
  name: string;
  draft: StoredPage | null;
  published: StoredPage | null;
  savedAt: string | null;
  publishedAt: string | null;
};

/** Calls a network route on the main site (not a scheme site). */
async function callNetwork<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { url, auth } = config();
  let response: Response;
  try {
    response = await fetch(`${url}/wp-json/swc/v1${path}`, {
      ...init,
      cache: "no-store",
      headers: { Authorization: auth, Accept: "application/json", ...(await actorHeader(init.method)), ...(init.headers ?? {}) },
    });
  } catch {
    throw new WordPressError("Could not reach WordPress. Check that it is running and WP_API_URL is right.", 502);
  }
  if (!response.ok) {
    /* The plugin's own messages (address taken, reserved) are written for people, so pass them on. */
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    const ours = typeof body?.code === "string" && body.code.startsWith("swc_");
    const message =
      ours && body?.message
        ? body.message
        : response.status === 401 || response.status === 403
          ? "WordPress refused the app password. The app's account needs to be a network (super) admin."
          : body?.message ?? `WordPress answered ${response.status}.`;
    throw new WordPressError(message, response.status, ours ? body?.code : undefined);
  }
  return (await response.json()) as T;
}

/*
  Whether the plugin offers the admin routes (docs/admin-api.md). Until it
  does, the admin area keeps using example data even when the rest of the app
  is connected. Checked at most once a minute (every five once found), so a
  plugin update is picked up without a restart.
*/
let adminRoutes: { value: boolean; until: number } | null = null;

export async function wpHasAdminRoutes(): Promise<boolean> {
  if (isDemo()) return false;
  const now = Date.now();
  if (adminRoutes && now < adminRoutes.until) return adminRoutes.value;
  let value = false;
  try {
    const { url, auth } = config();
    const response = await fetch(`${url}/wp-json/swc/v1`, {
      cache: "no-store",
      headers: { Authorization: auth, Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) {
      const body = (await response.json()) as { routes?: Record<string, unknown> };
      value = Object.keys(body.routes ?? {}).includes("/swc/v1/admin/clients");
    }
  } catch {
    value = false;
  }
  adminRoutes = { value, until: now + (value ? 300_000 : 60_000) };
  return value;
}

/* ---------- Accounts (sign-in is checked by WordPress) ---------- */

/** A WordPress account as the app sees it. */
export type AppUser = {
  id: number;
  email: string;
  name: string;
  /** Network admin: can open and create every scheme. */
  admin: boolean;
  /** Scheme sites (multisite paths) this user may open; empty for admins, who may open all. */
  sites: string[];
  sessionVersion: number;
};

/** Checks a password with WordPress. Throws WordPressError (401 wrong, 429 locked). */
export function checkPassword(login: string, password: string, ip: string): Promise<AppUser> {
  return callNetwork<AppUser>("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login, password, ip }),
  });
}

/** The account now, or null when it no longer exists. */
export async function getUser(id: number): Promise<AppUser | null> {
  try {
    return await callNetwork<AppUser>(`/auth/user/${Math.trunc(id)}`);
  } catch (error) {
    if (error instanceof WordPressError && error.code === "swc_no_user") return null;
    throw error;
  }
}

/** Ends every session of this account, on every device. */
export function endAllSessions(id: number): Promise<{ sessionVersion: number }> {
  return callNetwork(`/auth/user/${Math.trunc(id)}/logout`, { method: "POST" });
}

/**
 * Asks WordPress to email a password reset link that opens `appUrl`/reset-password.
 * Always succeeds the same way, whether or not the account exists.
 */
export function requestPasswordReset(login: string, ip: string, appUrl: string): Promise<{ ok: true }> {
  return callNetwork("/auth/reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login, ip, appUrl }),
  });
}

/** Sets a new password from an emailed link. Ends every session of that account. */
export function resetPassword(login: string, key: string, password: string): Promise<{ ok: true; email: string }> {
  return callNetwork("/auth/reset/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login, key, password }),
  });
}

/* ---------- People on a scheme site ---------- */

export type Person = {
  id: number;
  email: string;
  name: string;
  /** Invited, has not chosen a password yet. */
  pending: boolean;
};

/** Who can open this scheme site (network admins are left out: they can open every site). */
export function listPeople(site: string): Promise<Person[]> {
  if (isDemo()) return Promise.resolve([]);
  return callNetwork<Person[]>(`/network/sites/${sitePath(site)}/people`);
}

/** Gives someone access, making their account and emailing them a link when they have none. */
export function invitePerson(
  site: string,
  input: { email: string; name: string; appUrl: string; inviter: number },
): Promise<{ person: Person; emailed: boolean }> {
  if (isDemo()) throw new WordPressError("Inviting people needs the WordPress back end. This is the demo copy.", 503);
  return callNetwork(`/network/sites/${sitePath(site)}/people`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function removePerson(site: string, id: number): Promise<{ ok: true }> {
  if (isDemo()) throw new WordPressError("Changing who has access needs the WordPress back end. This is the demo copy.", 503);
  return callNetwork(`/network/sites/${sitePath(site)}/people/${Math.trunc(id)}`, { method: "DELETE" });
}

/** Every scheme site in the WordPress network. Empty in demo mode. */
export function listSchemes(): Promise<SchemeSummary[]> {
  if (isDemo()) return Promise.resolve([]);
  return callNetwork<SchemeSummary[]>("/network/sites");
}

/**
 * Makes a consultation. With `client` it goes into that client's WordPress site
 * and counts towards their site limit (the plugin refuses it at the limit).
 */
export function createScheme(name: string, slug: string, owner: number, client?: string): Promise<SchemeSummary> {
  if (isDemo()) throw new WordPressError("Creating sites needs the WordPress back end. This is the demo copy.", 503);
  return callNetwork<SchemeSummary>("/network/sites", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, slug, owner, ...(client ? { client } : {}) }),
  });
}

export function getSchemePage(site: string): Promise<SchemePage> {
  return call<SchemePage>(site, "/page");
}

export function saveSchemePage(site: string, page: StoredPage): Promise<{ ok: true; savedAt: string }> {
  return call(site, "/page", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ page }),
  });
}

export function publishSchemePage(site: string): Promise<SchemePage> {
  return call<SchemePage>(site, "/page/publish", { method: "POST" });
}

export function unpublishSchemePage(site: string): Promise<SchemePage> {
  return call<SchemePage>(site, "/page/unpublish", { method: "POST" });
}

/* ---------- Media library ---------- */

export type UploadedMedia = { id: number; url: string; size: number; type: string };

/**
 * Puts a file in the WordPress media library of the scheme's site (or the
 * network's main site when the scheme has no WordPress site yet).
 * Checks on type and size happen in the route before this is called.
 */
export async function uploadMedia(site: string | undefined, file: { name: string; type: string; bytes: ArrayBuffer }): Promise<UploadedMedia> {
  if (isDemo()) {
    throw new WordPressError("Uploads are off in this demo copy. Use a link to the image or file instead.", 503);
  }
  if (!site) throw new WordPressError("Save this site to WordPress before uploading files. Use a link for now.", 409);
  const { url, auth } = config();

  let response: Response;
  try {
    /* The plugin puts it in the media library of the consultation's WordPress site (its client's). */
    response = await fetch(`${url}/wp-json/swc/v1/consultations/${sitePath(site)}/media?filename=${encodeURIComponent(file.name)}`, {
      method: "POST",
      cache: "no-store",
      headers: { Authorization: auth, Accept: "application/json", "Content-Type": file.type, ...(await actorHeader("POST")) },
      body: file.bytes,
      /* WordPress builds thumbnails before it answers, so give it time, but not forever. */
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new WordPressError("WordPress did not answer. Try a smaller file, or check that WordPress is running.", 504);
  }

  const body = (await response.json().catch(() => null)) as { id?: number; url?: string; size?: number; type?: string; code?: string; message?: string } | null;
  if (!response.ok) {
    const ours = typeof body?.code === "string" && body.code.startsWith("swc_") && body.code !== "swc_not_signed_in" && body.code !== "swc_forbidden";
    throw new WordPressError(ours && body?.message ? body.message : `WordPress answered ${response.status}.`, response.status);
  }
  if (typeof body?.id !== "number" || typeof body.url !== "string") {
    throw new WordPressError("WordPress did not return the uploaded file.", 502);
  }
  return { id: body.id, url: body.url, size: body.size ?? file.bytes.byteLength, type: body.type ?? file.type };
}

/* ---------- Smiling Wolf admin: clients and invoices (network admins only) ----------
   Routes the plugin provides for /admin; the contract is in docs/admin-api.md.
   Demo mode never reaches these: lib/admin/store.ts serves example data instead. */

export type ClientInput = Omit<Client, "id" | "createdAt">;
export type InvoiceInput = Pick<Invoice, "description" | "amount" | "issuedAt" | "dueAt" | "status"> &
  Partial<Pick<Invoice, "paidAt" | "reference">>;

export function wpListClients(): Promise<Client[]> {
  return callNetwork<Client[]>("/admin/clients");
}

export function wpCreateClient(input: ClientInput): Promise<Client> {
  return callNetwork<Client>("/admin/clients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
}

export function wpUpdateClient(id: string, patch: Partial<ClientInput>): Promise<Client> {
  return callNetwork<Client>(`/admin/clients/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export function wpListInvoices(): Promise<Invoice[]> {
  return callNetwork<Invoice[]>("/admin/invoices");
}

/** The plugin gives the invoice its number, so two people adding at once never share one. */
export function wpCreateInvoice(clientId: string, input: InvoiceInput): Promise<Invoice> {
  return callNetwork<Invoice>(`/admin/clients/${encodeURIComponent(clientId)}/invoices`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function wpUpdateInvoice(id: string, patch: Pick<Invoice, "status"> & { paidAt?: string | null }): Promise<Invoice> {
  return callNetwork<Invoice>(`/admin/invoices/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

/* ---------- Clients' own domains (docs/admin-api.md) ---------- */

export type SiteDomain = { site: string; domain: string; connected: boolean; checkedAt: string | null };

export function wpListDomains(): Promise<SiteDomain[]> {
  return callNetwork<SiteDomain[]>("/network/domains");
}

/** Sets (or, with null, removes) a scheme's own domain. The plugin refuses a domain another site uses. */
export function wpSetDomain(site: string, change: { domain: string | null; connected?: boolean; checkedAt?: string | null }): Promise<SiteDomain | null> {
  return callNetwork<SiteDomain | null>(`/network/sites/${sitePath(site)}/domain`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(change),
  });
}

/* ---------- What visitors see on a published page ---------- */

/** Keeps only well-formed rows, so a bad row from WordPress can never break the public page. */
function cleanPublicComments(rows: unknown): PublicComment[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row): PublicComment[] => {
    if (!row || typeof row !== "object") return [];
    const c = row as Record<string, unknown>;
    if (typeof c.id !== "number" || typeof c.body !== "string" || !c.body.trim()) return [];
    if (typeof c.lat !== "number" || typeof c.lng !== "number" || !Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return [];
    return [{
      id: c.id,
      lat: c.lat,
      lng: c.lng,
      place: c.place === "plan" ? "plan" : "map",
      topic: typeof c.topic === "string" ? c.topic : "",
      body: c.body,
      date: typeof c.date === "string" ? c.date : "",
    }];
  });
}

/**
 * Comments a moderator approved, newest first (the plugin returns at most 500).
 * Empty in the demo, and when the consultation is closed or WordPress cannot be
 * reached: the page still shows, just without other people's comments.
 */
export async function getPublicComments(site: string): Promise<PublicComment[]> {
  if (isDemo()) return [];
  try {
    return cleanPublicComments(await call<unknown>(site, "/public/comments"));
  } catch {
    return [];
  }
}

/* ---------- What visitors send from a published page ---------- */

export type VisitKind = "response" | "comment" | "reaction";

/**
 * Passes a visitor's survey answer, map comment or reaction to WordPress,
 * which checks it against the published page. `visitor` is an anonymous id
 * (a keyed hash of their address), never the address itself.
 */
export function submitVisit(site: string, kind: VisitKind, body: Record<string, unknown>, visitor: string): Promise<{ ok: true }> {
  if (isDemo()) throw new WordPressError("This is the demo copy, so answers are not saved.", 503);
  return call(site, `/submit/${kind}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, visitor }),
  });
}
