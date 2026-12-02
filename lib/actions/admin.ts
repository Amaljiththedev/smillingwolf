"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { TRIAL_DAYS, addDays, type InvoiceStatus } from "@/lib/admin/model";
import { createClient, createInvoice, setInvoiceStatus, today, updateClient } from "@/lib/admin/store";
import { checkClient, checkInvoice, firstError, type CheckedClient } from "@/lib/validation";
import { WordPressError } from "@/lib/wordpress";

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
};

const CHANGEABLE = ["plan", "status", "siteQuota", "monthlyValue", "contactName", "contactEmail", "notes"] as const;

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

  const patch: Parameters<typeof updateClient>[1] = { ...checked.value };
  if (checked.value.plan !== undefined) {
    patch.trialEndsAt = checked.value.plan === "trial" ? addDays(await today(), TRIAL_DAYS) : null;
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
