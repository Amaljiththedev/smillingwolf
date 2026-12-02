/*
  Clients, plans and invoices for the Smiling Wolf admin area (/admin).

  Pure: no Next.js or WordPress imports, so tests load it directly
  (tests/admin-revenue.test.ts). Money is always whole pence, so sums never
  drift; formatPence() turns it into pounds for display.

  Prices and plan rules are the ones set by the Smiling Wolf team (Dec 2026,
  see docs/decisions.md). The monthly plan's default site limit is still a
  suggestion. They all live here, in one place.
*/

export type PlanKey = "trial" | "single" | "monthly" | "programme";
export type ClientStatus = "trial" | "active" | "past_due" | "paused" | "closed";
export type InvoiceStatus = "draft" | "sent" | "paid" | "void";
export type ClientKind = "council" | "developer" | "housing" | "consultancy" | "other";

export type Client = {
  id: string;
  name: string;
  kind: ClientKind;
  contactName: string;
  contactEmail: string;
  plan: PlanKey;
  status: ClientStatus;
  /** How many consultation sites the client may have. */
  siteQuota: number;
  /** The client's consultation sites (WordPress site paths, e.g. "market-hill"). */
  sites: string[];
  /** Programme clients: the agreed monthly value in pence, for recurring revenue. */
  monthlyValue: number | null;
  /** YYYY-MM-DD */
  createdAt: string;
  /** YYYY-MM-DD, trial clients only. */
  trialEndsAt: string | null;
  notes: string;
  /** Single plan: the last day its site is paid for (a year after payment, later when extended). */
  paidUntil?: string | null;
  /** The day payment stopped (overdue, paused, or a one-off ran out). The grace period counts from here. */
  graceFrom?: string | null;
  /** Set when the client pays by card (Stripe); absent for invoice-only clients. */
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
};

export type Invoice = {
  id: string;
  clientId: string;
  /** SW-2026-0001 */
  number: string;
  description: string;
  /** Pence, before VAT. */
  amount: number;
  status: InvoiceStatus;
  /** YYYY-MM-DD */
  issuedAt: string;
  dueAt: string;
  paidAt: string | null;
  /** The Stripe payment or invoice this records, so a repeated message never records it twice. */
  reference?: string | null;
};

export const PRICES = {
  /** £1,200 one-off for a single consultation site. */
  singleOneOff: 120_000,
  /** £199 per site, per month. */
  monthlyPerSite: 19_900,
} as const;

export const PLANS: Record<PlanKey, { label: string; price: string; defaultQuota: number; canPublish: boolean }> = {
  trial: { label: "Free trial", price: "Free", defaultQuota: 1, canPublish: false },
  single: { label: "Single consultation", price: "£1,200 one-off", defaultQuota: 1, canPublish: true },
  monthly: { label: "Ongoing", price: "£199 per site a month", defaultQuota: 3, canPublish: true },
  programme: { label: "Programme", price: "Price on application", defaultQuota: 5, canPublish: true },
};

/** Decision 1: a free trial is one site, drafts only, for up to 30 days. */
export const TRIAL_DAYS = 30;
/** Decision 2: a one-off site stays live for up to a year, and can be extended by paying for more hosting. */
export const SINGLE_LIVE_DAYS = 365;
/** Decision 5: when payment stops, sites stay live this long, then show a warning page. */
export const GRACE_DAYS = 30;
export const PAYMENT_TERMS_DAYS = 30;

export const STATUS_LABELS: Record<ClientStatus, string> = {
  trial: "Trial",
  active: "Active",
  past_due: "Payment overdue",
  paused: "Paused",
  closed: "Closed",
};

export const KIND_LABELS: Record<ClientKind, string> = {
  council: "Council",
  developer: "Developer",
  housing: "Housing association",
  consultancy: "Consultancy",
  other: "Other",
};

/* ---------- Dates (UTC calendar days, so results do not shift with the server's time zone) ---------- */

export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return isoDay(date);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/* ---------- Money ---------- */

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const gbpExact = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

/** £1,200 (whole pounds), or £1,200.50 when there are pence. */
export function formatPence(pence: number): string {
  return pence % 100 === 0 ? gbp.format(pence / 100) : gbpExact.format(pence / 100);
}

/** "1,200.50" or "£1,200.50" typed by a person, to pence. Null when it is not a sensible amount. */
export function parsePounds(text: string): number | null {
  const trimmed = text.replace(/\s/g, "").replace(/^£/, "");
  /* Plain digits, or thousands grouped properly ("1,200" but not "1,2,00"); up to two decimals. */
  if (!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const cleaned = trimmed.replace(/,/g, "");
  const pence = Math.round(Number(cleaned) * 100);
  return pence > 0 && pence <= 100_000_000 ? pence : null;
}

/* ---------- Invoices ---------- */

export type InvoiceState = "draft" | "sent" | "overdue" | "paid" | "void";

/** What an invoice means today: a sent invoice past its due date is overdue. */
export function invoiceState(invoice: Invoice, today: string): InvoiceState {
  if (invoice.status === "sent" && invoice.dueAt < today) return "overdue";
  return invoice.status;
}

/** SW-2026-0007: the next number in the year of `today`. */
export function nextInvoiceNumber(invoices: Invoice[], today: string): string {
  const year = today.slice(0, 4);
  const prefix = `SW-${year}-`;
  const highest = invoices
    .filter((invoice) => invoice.number.startsWith(prefix))
    .reduce((max, invoice) => Math.max(max, Number(invoice.number.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(highest + 1).padStart(4, "0")}`;
}

/* ---------- Revenue ---------- */

/** Clients who are paying (or should be) this month. */
function billing(client: Client): boolean {
  return client.status === "active" || client.status === "past_due";
}

/**
 * Monthly recurring revenue in pence: £199 per live site for monthly clients,
 * plus each programme's agreed monthly value. One-off and trial plans add nothing.
 */
export function monthlyRecurring(clients: Client[]): number {
  return clients.filter(billing).reduce((sum, client) => {
    if (client.plan === "monthly") return sum + PRICES.monthlyPerSite * client.sites.length;
    if (client.plan === "programme") return sum + (client.monthlyValue ?? 0);
    return sum;
  }, 0);
}

export type MonthTotal = { month: string; label: string; total: number };

/** Money received per calendar month (by date paid), for the `count` months up to and including today's. */
export function collectedByMonth(invoices: Invoice[], today: string, count = 12): MonthTotal[] {
  const [year, month] = today.split("-").map(Number);
  const months: MonthTotal[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(Date.UTC(year, month - 1 - i, 1));
    const key = date.toISOString().slice(0, 7);
    const label = date.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
    months.push({ month: key, label, total: 0 });
  }
  const index = new Map(months.map((m, i) => [m.month, i]));
  for (const invoice of invoices) {
    if (invoice.status !== "paid" || !invoice.paidAt) continue;
    const i = index.get(invoice.paidAt.slice(0, 7));
    if (i !== undefined) months[i].total += invoice.amount;
  }
  return months;
}

export type RevenueTotals = {
  /** Paid since 1 January of today's year. */
  collectedThisYear: number;
  /** Sent and not yet paid, overdue included. */
  outstanding: number;
  overdue: number;
  overdueCount: number;
};

export function revenueTotals(invoices: Invoice[], today: string): RevenueTotals {
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const totals: RevenueTotals = { collectedThisYear: 0, outstanding: 0, overdue: 0, overdueCount: 0 };
  for (const invoice of invoices) {
    const state = invoiceState(invoice, today);
    if (state === "paid" && invoice.paidAt && invoice.paidAt >= yearStart && invoice.paidAt <= today) {
      totals.collectedThisYear += invoice.amount;
    }
    if (state === "sent" || state === "overdue") totals.outstanding += invoice.amount;
    if (state === "overdue") {
      totals.overdue += invoice.amount;
      totals.overdueCount += 1;
    }
  }
  return totals;
}

/** Money received this year, per plan (by each client's current plan). */
export function collectedByPlan(clients: Client[], invoices: Invoice[], today: string): Record<PlanKey, number> {
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const plan = new Map(clients.map((client) => [client.id, client.plan]));
  const out: Record<PlanKey, number> = { trial: 0, single: 0, monthly: 0, programme: 0 };
  for (const invoice of invoices) {
    if (invoice.status !== "paid" || !invoice.paidAt || invoice.paidAt < yearStart || invoice.paidAt > today) continue;
    const key = plan.get(invoice.clientId);
    if (key) out[key] += invoice.amount;
  }
  return out;
}

/* ---------- What needs the team's attention ---------- */

export type Attention = { clientId: string; tone: "critical" | "warning"; reason: string };

function formatDayShort(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/* ---------- Where a client stands (decisions 2 and 5) ---------- */

export type Standing =
  | { state: "trial"; endsAt: string | null }
  | { state: "live"; until: string | null }
  | { state: "grace"; since: string; endsAt: string; daysLeft: number }
  | { state: "suspended"; since: string; endedAt: string }
  | { state: "closed" };

/**
 * Whether a client's sites are paid for, in their grace period, or past it.
 * Payment stops when the client is marked overdue or paused, or when a
 * one-off site reaches its paid-until date. Sites stay live for GRACE_DAYS
 * after that, then visitors see a warning page instead.
 */
export function standing(client: Pick<Client, "status" | "plan" | "paidUntil" | "graceFrom" | "trialEndsAt">, today: string): Standing {
  if (client.status === "closed") return { state: "closed" };
  if (client.status === "trial") return { state: "trial", endsAt: client.trialEndsAt };
  const unpaid = client.status === "past_due" || client.status === "paused";
  const expired = client.plan === "single" && client.paidUntil ? addDays(client.paidUntil, 1) : null;
  let since: string | null = null;
  if (unpaid) since = client.graceFrom ?? today;
  if (expired && expired <= today) since = since && since < expired ? since : expired;
  if (!since) return { state: "live", until: client.plan === "single" ? (client.paidUntil ?? null) : null };
  const endsAt = addDays(since, GRACE_DAYS);
  if (today <= endsAt) return { state: "grace", since, endsAt, daysLeft: daysBetween(today, endsAt) };
  return { state: "suspended", since, endedAt: endsAt };
}

/** What visitors see on a client's published sites. Trials never publish, so they are not covered. */
export function publicView(state: Standing["state"]): "page" | "warning" {
  return state === "suspended" || state === "closed" ? "warning" : "page";
}

/** The grace start to store when a client's status changes. */
export function nextGraceFrom(previous: Pick<Client, "status" | "graceFrom">, status: ClientStatus, today: string): string | null {
  if (status === "past_due" || status === "paused") return previous.graceFrom ?? today;
  return null;
}

export function needsAttention(clients: Client[], invoices: Invoice[], today: string): Attention[] {
  const out: Attention[] = [];
  for (const client of clients) {
    if (client.status === "closed") continue;
    const where = standing(client, today);
    if (where.state === "suspended") {
      out.push({ clientId: client.id, tone: "critical", reason: `Grace period ended ${formatDayShort(where.endedAt)}: visitors see the warning page` });
    } else if (where.state === "grace") {
      out.push({
        clientId: client.id,
        tone: where.daysLeft <= 7 ? "critical" : "warning",
        reason: where.daysLeft === 0 ? "Grace period ends today" : `In grace period: ${where.daysLeft} ${where.daysLeft === 1 ? "day" : "days"} until the warning page`,
      });
    } else if (where.state === "live" && where.until) {
      const left = daysBetween(today, where.until);
      if (left <= 30) out.push({ clientId: client.id, tone: "warning", reason: `Hosting paid until ${formatDayShort(where.until)} (${left} ${left === 1 ? "day" : "days"})` });
    }
    const overdue = invoices.filter((invoice) => invoice.clientId === client.id && invoiceState(invoice, today) === "overdue");
    if (overdue.length) {
      const total = overdue.reduce((sum, invoice) => sum + invoice.amount, 0);
      out.push({
        clientId: client.id,
        tone: "critical",
        reason: `${overdue.length} overdue ${overdue.length === 1 ? "invoice" : "invoices"} (${formatPence(total)})`,
      });
    }
    if (client.status === "trial" && client.trialEndsAt) {
      const left = daysBetween(today, client.trialEndsAt);
      if (left < 0) out.push({ clientId: client.id, tone: "critical", reason: "Trial has ended" });
      else if (left <= 3) {
        out.push({ clientId: client.id, tone: "warning", reason: left === 0 ? "Trial ends today" : `Trial ends in ${left} ${left === 1 ? "day" : "days"}` });
      }
    }
    if (client.status === "active" && client.sites.length >= client.siteQuota && client.plan !== "single") {
      out.push({ clientId: client.id, tone: "warning", reason: `At its site limit (${client.sites.length} of ${client.siteQuota})` });
    }
  }
  return out.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === "critical" ? -1 : 1));
}

/** Why the team cannot add another site for this client right now, or null when it can. */
export function siteLimitProblem(client: Pick<Client, "status" | "sites" | "siteQuota">): string | null {
  if (client.status === "closed") return "This client is closed. Reopen them before adding a site.";
  if (client.sites.length >= client.siteQuota) {
    return `This client has reached its limit of ${client.siteQuota} ${client.siteQuota === 1 ? "site" : "sites"}. Raise the site limit first.`;
  }
  return null;
}
