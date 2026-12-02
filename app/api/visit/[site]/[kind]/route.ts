import { createHmac } from "node:crypto";
import { hit } from "@/lib/rate-limit";
import { isSlug } from "@/lib/site-address";
import { WordPressError, submitVisit, type VisitKind } from "@/lib/wordpress";

/*
  Where a published page sends what visitors do: a survey answer, a map
  comment, a reaction to a proposal. Browsers never reach WordPress; this
  checks the request, limits how often one visitor can send, and passes it on
  with an anonymous visitor id. WordPress checks the content against the
  published page and keeps comments for moderation.
*/

const KINDS: readonly VisitKind[] = ["response", "comment", "reaction"];
const MAX_BYTES = 8_000;

function json(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** The page must be served from the same host it posts to (the app, a site's subdomain or its own domain). */
function sameHost(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ site: string; kind: string }> }) {
  const { site, kind } = await params;
  if (!isSlug(site) || !KINDS.includes(kind as VisitKind)) return json(404, { error: "Not found." });
  if (!sameHost(request)) return json(403, { error: "Send this from the consultation page." });

  const text = await request.text();
  if (text.length > MAX_BYTES) return json(413, { error: "That is too long." });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, { error: "That could not be read." });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "That could not be read." });

  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = (forwarded || request.headers.get("x-real-ip") || "unknown").slice(0, 64);
  /* A first brake here; WordPress keeps its own per-visitor limits. */
  if (!hit(`visit:${address}`, 60, 10 * 60_000)) return json(429, { error: "Please slow down and try again in a few minutes." });

  const secret = process.env.AUTH_SECRET ?? "";
  if (!secret) return json(503, { error: "Answers cannot be saved on this copy yet." });
  const visitor = createHmac("sha256", secret).update(`${address}|${site}`).digest("hex");

  try {
    await submitVisit(site, kind as VisitKind, body as Record<string, unknown>, visitor);
    return json(200, { ok: true });
  } catch (error) {
    if (error instanceof WordPressError && error.code) return json(error.status, { error: error.message });
    if (error instanceof WordPressError && error.status === 503) return json(503, { error: error.message });
    console.error("[visit] could not save:", error instanceof Error ? error.message : error);
    return json(502, { error: "That could not be saved just now. Try again in a minute." });
  }
}
