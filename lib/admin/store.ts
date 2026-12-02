import { connection } from "next/server";
import { isDemo, wpCreateClient, wpCreateInvoice, wpListClients, wpListInvoices, wpUpdateClient, wpUpdateInvoice, type ClientInput, type InvoiceInput } from "@/lib/wordpress";
import { demoData } from "./demo";
import { isoDay, nextInvoiceNumber, type Client, type Invoice, type InvoiceStatus } from "./model";

/*
  The admin area's data. WordPress is the one place it lives (lib/wordpress.ts,
  routes in docs/admin-api.md). In the demo copy, example data is kept in memory
  instead: changes last until the server restarts, and every server process has
  its own copy.
*/

/** Today's date. Reading the clock makes the page per-request, which Next requires us to declare first. */
export async function today(): Promise<string> {
  await connection();
  return isoDay(new Date());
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
  if (isDemo()) return structuredClone(memory().clients);
  return wpListClients();
}

export async function getClient(id: string): Promise<Client | undefined> {
  return (await listClients()).find((client) => client.id === id);
}

export async function listInvoices(): Promise<Invoice[]> {
  await connection();
  if (isDemo()) return structuredClone(memory().invoices);
  return wpListInvoices();
}

export async function createClient(input: ClientInput): Promise<Client> {
  if (!isDemo()) return wpCreateClient(input);
  const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "client";
  const taken = new Set(memory().clients.map((client) => client.id));
  let id = `client-${slug}`;
  for (let n = 2; taken.has(id); n++) id = `client-${slug}-${n}`;
  const client: Client = { ...input, id, createdAt: now() };
  memory().clients.unshift(client);
  return structuredClone(client);
}

export async function updateClient(id: string, patch: Partial<ClientInput>): Promise<Client> {
  if (!isDemo()) return wpUpdateClient(id, patch);
  const client = memory().clients.find((c) => c.id === id);
  if (!client) throw new Error("That client no longer exists.");
  Object.assign(client, patch);
  return structuredClone(client);
}

export async function createInvoice(clientId: string, input: InvoiceInput): Promise<Invoice> {
  if (!isDemo()) return wpCreateInvoice(clientId, input);
  const data = memory();
  const invoice: Invoice = {
    ...input,
    id: `inv-${Date.now().toString(36)}`,
    clientId,
    number: nextInvoiceNumber(data.invoices, now()),
    paidAt: input.status === "paid" ? now() : null,
  };
  data.invoices.unshift(invoice);
  return structuredClone(invoice);
}

export async function setInvoiceStatus(id: string, status: InvoiceStatus): Promise<Invoice> {
  const paidAt = status === "paid" ? now() : null;
  if (!isDemo()) return wpUpdateInvoice(id, { status, paidAt });
  const invoice = memory().invoices.find((i) => i.id === id);
  if (!invoice) throw new Error("That invoice no longer exists.");
  invoice.status = status;
  invoice.paidAt = paidAt;
  return structuredClone(invoice);
}
