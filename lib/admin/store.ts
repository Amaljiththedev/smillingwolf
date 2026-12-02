import { connection } from "next/server";
import { isDemo, wpCreateClient, wpHasAdminRoutes, wpCreateInvoice, wpListClients, wpListInvoices, wpUpdateClient, wpUpdateInvoice, type ClientInput, type InvoiceInput } from "@/lib/wordpress";
import { demoData } from "./demo";
import { isoDay, nextInvoiceNumber, publicView, standing, type Client, type Invoice, type InvoiceStatus } from "./model";

/*
  The admin area's data. WordPress is the one place it lives (lib/wordpress.ts,
  routes in docs/admin-api.md). In the demo copy, and while the connected
  plugin does not have the admin routes yet, example data is kept in memory
  instead: changes last until the server restarts, and every server process
  has its own copy. Pages label it "Example data".
*/

/** Today's date. Reading the clock makes the page per-request, which Next requires us to declare first. */
export async function today(): Promise<string> {
  await connection();
  return isoDay(new Date());
}

/** True while the admin area shows example data rather than WordPress's. */
export async function adminUsesExampleData(): Promise<boolean> {
  await connection();
  return !(await wpHasAdminRoutes());
}

function now(): string {
  return isoDay(new Date());
}

type Memory = { clients: Client[]; invoices: Invoice[] };
const KEY = Symbol.for("openplan.admin.demo");

function memory(): Memory {
  const holder = globalThis as unknown as Record<symbol, Memory | undefined>;
  holder[KEY] ??= demoData(now());
  return holder[KEY];
}

export async function listClients(): Promise<Client[]> {
  await connection();
  if (await adminUsesExampleData()) return structuredClone(memory().clients);
  return wpListClients();
}

export async function getClient(id: string): Promise<Client | undefined> {
  return (await listClients()).find((client) => client.id === id);
}

export async function listInvoices(): Promise<Invoice[]> {
  await connection();
  if (await adminUsesExampleData()) return structuredClone(memory().invoices);
  return wpListInvoices();
}

export async function createClient(input: ClientInput): Promise<Client> {
  if (!(await adminUsesExampleData())) return wpCreateClient(input);
  const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "client";
  const taken = new Set(memory().clients.map((client) => client.id));
  let id = `client-${slug}`;
  for (let n = 2; taken.has(id); n++) id = `client-${slug}-${n}`;
  const client: Client = { ...input, id, createdAt: now() };
  memory().clients.unshift(client);
  return structuredClone(client);
}

export async function updateClient(id: string, patch: Partial<ClientInput>): Promise<Client> {
  if (!(await adminUsesExampleData())) return wpUpdateClient(id, patch);
  const client = memory().clients.find((c) => c.id === id);
  if (!client) throw new Error("That client no longer exists.");
  Object.assign(client, patch);
  return structuredClone(client);
}

export async function createInvoice(clientId: string, input: InvoiceInput): Promise<Invoice> {
  if (!(await adminUsesExampleData())) return wpCreateInvoice(clientId, input);
  const data = memory();
  const invoice: Invoice = {
    ...input,
    id: `inv-${Date.now().toString(36)}`,
    clientId,
    number: nextInvoiceNumber(data.invoices, now()),
    paidAt: input.status === "paid" ? (input.paidAt ?? now()) : null,
    reference: input.reference ?? null,
  };
  data.invoices.unshift(invoice);
  return structuredClone(invoice);
}

export async function setInvoiceStatus(id: string, status: InvoiceStatus): Promise<Invoice> {
  const paidAt = status === "paid" ? now() : null;
  if (!(await adminUsesExampleData())) return wpUpdateInvoice(id, { status, paidAt });
  const invoice = memory().invoices.find((i) => i.id === id);
  if (!invoice) throw new Error("That invoice no longer exists.");
  invoice.status = status;
  invoice.paidAt = paidAt;
  return structuredClone(invoice);
}

/** The client a card payment belongs to: by id when Stripe sends one, else by Stripe customer. */
export async function findBillingClient(clientId: string | null, customerId: string | null): Promise<Client | undefined> {
  const clients = await listClients();
  return (
    (clientId ? clients.find((c) => c.id === clientId) : undefined) ??
    (customerId ? clients.find((c) => c.stripeCustomerId === customerId) : undefined)
  );
}

/** True when a payment with this Stripe reference is already recorded. */
export async function hasInvoiceReference(reference: string): Promise<boolean> {
  return (await listInvoices()).some((invoice) => invoice.reference === reference);
}

/**
 * What visitors should see on a published site: the page, or the warning that
 * replaces it once its client's grace period is over (decision 5). Sites that
 * belong to no client are shown as they are.
 */
export async function publicSiteView(slug: string): Promise<"page" | "warning"> {
  await connection();
  /* Example clients must never take down a real site: only the demo copy uses them here. */
  if (!isDemo() && (await adminUsesExampleData())) return "page";
  try {
    const clients = await listClients();
    const owner = clients.find((client) => client.sites.includes(slug));
    if (!owner) return "page";
    return publicView(standing(owner, await today()).state);
  } catch (error) {
    /* If the check fails, keep the consultation up rather than hiding it by mistake. */
    console.error("[sites] could not check the site's account:", error instanceof Error ? error.message : error);
    return "page";
  }
}
