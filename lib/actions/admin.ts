"use server";

import { revalidatePath } from "next/cache";
import { appAddress, getSession } from "@/lib/auth";
import { chargeFor } from "@/lib/billing";
import { createCheckout } from "@/lib/stripe";
import { SINGLE_LIVE_DAYS, TRIAL_DAYS, addDays, formatPence, nextGraceFrom, siteLimitProblem, type InvoiceStatus } from "@/lib/admin/model";
import { createClient, createInvoice, getClient, setInvoiceStatus, today, updateClient } from "@/lib/admin/store";
import { checkClient, checkInvoice, checkNewSite, firstError, type CheckedClient } from "@/lib/validation";
import { WordPressError, createScheme, invitePerson, isDemo } from "@/lib/wordpress";

/*
  Changes made in the Smiling Wolf admin area. Every action checks again that
  the person is a network admin: the pages hide the area from everyone else,
  but actions can be called directly, so the check has to live here too.
*/

export type AdminResult = { ok: true; id?: string } | { ok: false; error: string; fields?: Record<string, string> };

const INVOICE_STATUSES: InvoiceStatus[] = ["draft", "sent", "paid", "void"];
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

async function guard(): Promise<AdminResult | null> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Your session has ended. Log in again." };
  if (!session.admin) return { ok: false, error: "Only the Smiling Wolf team can do this." };
  return null;
}

function failure(error: unknown): AdminResult {
  if (error instanceof WordPressError) return { ok: false, error: error.message };
  console.error("[admin] change failed:", error instanceof Error ? error.message : error);
  return { ok: false, error: error instanceof Error && error.message.startsWith("That ") ? error.message : "Could not save the change." };
}

/* Field problems go back by name, so the form can show each next to its field. */
function invalid(fields: Record<string, string | undefined>): AdminResult {
  const clean = Object.fromEntries(Object.entries(fields).filter((entry): entry is [string, string] => Boolean(entry[1])));
  return { ok: false, error: firstError(clean), fields: clean };
}

/* Every field is checked with the same rules the forms use (lib/validation.ts). */

export type NewClient = {
  name: string;
  kind: string;
  contactName: string;
  contactEmail: string;
  plan: string;
  siteQuota: string | number;
  monthlyValue: string;
  notes: string;
};

export async function createClientAction(input: NewClient): Promise<AdminResult> {
  const denied = await guard();
  if (denied) return denied;

  const checked = checkClient(
    { ...input, status: input?.plan === "trial" ? "trial" : "active" },
    ["name", "kind", "plan", "status", "contactName", "contactEmail", "siteQuota", "monthlyValue", "notes"],
  );
  if (!checked.ok) return invalid(checked.errors);
  const value = checked.value as Required<CheckedClient>;

  const day = await today();
  try {
    const client = await createClient({
      ...value,
      sites: [],
      trialEndsAt: value.plan === "trial" ? addDays(day, TRIAL_DAYS) : null,
      /* Decision 2: a one-off site is paid for a year; the team can change the date on the client's page. */
      paidUntil: value.plan === "single" ? addDays(day, SINGLE_LIVE_DAYS - 1) : null,
      graceFrom: null,
    });
    revalidatePath("/admin", "layout");
    return { ok: true, id: client.id };
  } catch (error) {
    return failure(error);
  }
}

export type ClientChanges = {
  plan?: string;
  status?: string;
  siteQuota?: string | number;
  monthlyValue?: string;
  contactName?: string;
  contactEmail?: string;
  notes?: string;
  paidUntil?: string;
};

const CHANGEABLE = ["plan", "status", "siteQuota", "monthlyValue", "contactName", "contactEmail", "notes", "paidUntil"] as const;

export async function updateClientAction(id: string, changes: ClientChanges): Promise<AdminResult> {
  const denied = await guard();
  if (denied) return denied;
  if (typeof id !== "string" || !ID_RE.test(id)) return { ok: false, error: "No such client." };

  const sent = CHANGEABLE.filter((field) => changes?.[field] !== undefined);
  if (sent.length === 0) return { ok: false, error: "Nothing to change." };
  /* The monthly value only means something next to a plan, so they are checked together. */
  if (sent.includes("monthlyValue") && !sent.includes("plan")) return { ok: false, error: "Send the plan with the monthly value." };
  const checked = checkClient(changes, sent);
  if (!checked.ok) return invalid(checked.errors);

  const current = await getClient(id);
  if (!current) return { ok: false, error: "That client no longer exists." };
  const day = await today();
  const patch: Parameters<typeof updateClient>[1] = { ...checked.value };
  /* Dates only move when the plan or status really changes, so saving other fields never restarts a trial or grace period. */
  if (checked.value.plan !== undefined && checked.value.plan !== current.plan) {
    patch.trialEndsAt = checked.value.plan === "trial" ? addDays(day, TRIAL_DAYS) : null;
    if (checked.value.plan === "single" && !checked.value.paidUntil) patch.paidUntil = addDays(day, SINGLE_LIVE_DAYS - 1);
  } else if (checked.value.plan !== undefined) {
    delete patch.plan;
  }
  if (checked.value.status !== undefined && checked.value.status !== current.status) {
    patch.graceFrom = nextGraceFrom(current, checked.value.status, day);
  }

  try {
    await updateClient(id, patch);
    revalidatePath("/admin", "layout");
    return { ok: true, id };
  } catch (error) {
    return failure(error);
  }
}

export type NewInvoice = { description: string; amount: string; dueInDays: string | number; send: boolean };

export async function createInvoiceAction(clientId: string, input: NewInvoice): Promise<AdminResult> {
  const denied = await guard();
  if (denied) return denied;
  if (typeof clientId !== "string" || !ID_RE.test(clientId)) return { ok: false, error: "No such client." };

  const checked = checkInvoice({ description: input?.description, amount: input?.amount, dueInDays: input?.dueInDays });
  if (!checked.ok) return invalid(checked.errors);
  const { description, amount, dueInDays } = checked.value;

  const day = await today();
  try {
    const invoice = await createInvoice(clientId, {
      description,
      amount,
      status: input.send === true ? "sent" : "draft",
      issuedAt: day,
      dueAt: addDays(day, dueInDays),
    });
    revalidatePath("/admin", "layout");
    return { ok: true, id: invoice.id };
  } catch (error) {
    return failure(error);
  }
}

export async function setInvoiceStatusAction(id: string, status: string): Promise<AdminResult> {
  const denied = await guard();
  if (denied) return denied;
  if (typeof id !== "string" || !ID_RE.test(id)) return { ok: false, error: "No such invoice." };
  if (!INVOICE_STATUSES.includes(status as InvoiceStatus)) return { ok: false, error: "Unknown invoice status." };
  try {
    await setInvoiceStatus(id, status as InvoiceStatus);
    revalidatePath("/admin", "layout");
    return { ok: true, id };
  } catch (error) {
    return failure(error);
  }
}

export type PaymentLinkResult = { ok: true; url: string; total: string; recurring: boolean } | { ok: false; error: string };

/**
 * A Stripe card payment page for a client: the £1,200 one-off, or the monthly
 * plan for a number of sites. The team sends the link to the client; Stripe
 * tells the app when it is paid (app/api/stripe/webhook).
 */
export async function createPaymentLinkAction(clientId: string, input: { kind: string; sites?: string | number }): Promise<PaymentLinkResult> {
  const denied = await guard();
  if (denied && !denied.ok) return denied;
  if (typeof clientId !== "string" || !ID_RE.test(clientId)) return { ok: false, error: "No such client." };
  const priced = chargeFor(input?.kind, input?.sites);
  if (!priced.ok) return priced;
  const client = await getClient(clientId);
  if (!client) return { ok: false, error: "No such client." };
  if (client.status === "closed") return { ok: false, error: "This client is closed. Reopen them before taking a payment." };
  const app = await appAddress();
  if (!app) return { ok: false, error: "APP_URL is not set, so Stripe would have nowhere to send the client back to." };
  try {
    const url = await createCheckout(client, priced.charge, app);
    return { ok: true, url, total: formatPence(priced.charge.total), recurring: priced.charge.mode === "subscription" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[stripe] could not create a payment page:", message);
    return { ok: false, error: message.startsWith("Stripe is not set up") || message.startsWith("STRIPE_") ? message : "Stripe could not create the payment page. Try again." };
  }
}

export type ClientSiteResult =
  | { ok: true; site: string; invited: boolean; note: string | null }
  | { ok: false; error: string; fields?: Record<string, string> };

/**
 * Creates a consultation site for a client, within their site limit, links it
 * to them, and (when asked) invites their contact, which makes their login
 * and emails them a link to choose a password.
 */
export async function createClientSiteAction(clientId: string, input: { name: string; slug: string; invite: boolean }): Promise<ClientSiteResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Your session has ended. Log in again." };
  if (!session.admin) return { ok: false, error: "Only the Smiling Wolf team can do this." };
  if (typeof clientId !== "string" || !ID_RE.test(clientId)) return { ok: false, error: "No such client." };
  const client = await getClient(clientId);
  if (!client) return { ok: false, error: "No such client." };
  const limit = siteLimitProblem(client);
  if (limit) return { ok: false, error: limit };
  const checked = checkNewSite({ name: input?.name, slug: input?.slug });
  if (!checked.ok) {
    const fields = Object.fromEntries(Object.entries(checked.errors).filter((entry): entry is [string, string] => Boolean(entry[1])));
    return { ok: false, error: firstError(checked.errors), fields };
  }
  const { name, slug } = checked.value;
  if (isDemo()) return { ok: false, error: "Creating sites needs the WordPress back end. This is the demo copy." };

  try {
    await createScheme(name, slug, session.uid, client.id);
  } catch (error) {
    return { ok: false, error: error instanceof WordPressError ? error.message : "Could not create the site. Try again." };
  }

  /* The site exists from here on, so later problems are reported, not treated as failure. */
  const notes: string[] = [];
  try {
    await updateClient(client.id, { sites: [...client.sites, slug] });
  } catch (error) {
    console.error("[admin] site created but not linked to its client:", error instanceof Error ? error.message : error);
    notes.push(`The site was created but could not be linked to ${client.name}.`);
  }
  let invited = false;
  if (input?.invite) {
    const app = await appAddress();
    try {
      if (!app) throw new WordPressError("APP_URL is not set, so the invite email would have no link.", 503);
      const result = await invitePerson(slug, { email: client.contactEmail, name: client.contactName, appUrl: app, inviter: session.uid });
      invited = true;
      if (!result.emailed) notes.push(`${client.contactEmail} was added, but the email did not send. Ask them to use "Forgot password?".`);
    } catch (error) {
      notes.push(`The site was created, but inviting ${client.contactEmail} failed: ${error instanceof WordPressError ? error.message : "try again from the site's People page."}`);
    }
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/builder");
  return { ok: true, site: slug, invited, note: notes.length ? notes.join(" ") : null };
}
