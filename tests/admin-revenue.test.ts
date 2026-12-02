import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays,
  collectedByMonth,
  collectedByPlan,
  formatPence,
  invoiceState,
  monthlyRecurring,
  needsAttention,
  nextInvoiceNumber,
  parsePounds,
  revenueTotals,
  type Client,
  type Invoice,
} from "../lib/admin/model.ts";

const today = "2026-12-02";

function client(over: Partial<Client>): Client {
  return {
    id: "c1",
    name: "Client",
    kind: "council",
    contactName: "",
    contactEmail: "a@b.test",
    plan: "monthly",
    status: "active",
    siteQuota: 3,
    sites: [],
    monthlyValue: null,
    createdAt: "2026-01-01",
    trialEndsAt: null,
    notes: "",
    ...over,
  };
}

function invoice(over: Partial<Invoice>): Invoice {
  return {
    id: "i1",
    clientId: "c1",
    number: "SW-2026-0001",
    description: "",
    amount: 19_900,
    status: "sent",
    issuedAt: "2026-11-01",
    dueAt: "2026-12-01",
    paidAt: null,
    ...over,
  };
}

test("money: whole pounds without pence, exact amounts with them", () => {
  assert.equal(formatPence(120_000), "£1,200");
  assert.equal(formatPence(120_050), "£1,200.50");
  assert.equal(parsePounds("£1,200"), 120_000);
  assert.equal(parsePounds("199.99"), 19_999);
  assert.equal(parsePounds("0"), null);
  assert.equal(parsePounds("12.345"), null);
  assert.equal(parsePounds("abc"), null);
});

test("an invoice sent and past its due date is overdue; paid and draft stay as they are", () => {
  assert.equal(invoiceState(invoice({ dueAt: "2026-12-01" }), today), "overdue");
  assert.equal(invoiceState(invoice({ dueAt: "2026-12-02" }), today), "sent");
  assert.equal(invoiceState(invoice({ status: "paid", paidAt: "2026-11-20" }), today), "paid");
  assert.equal(invoiceState(invoice({ status: "draft", dueAt: "2026-01-01" }), today), "draft");
});

test("recurring revenue: £199 per live site on monthly plans, plus programme values; others add nothing", () => {
  const clients = [
    client({ id: "a", plan: "monthly", sites: ["x", "y"] }),
    client({ id: "b", plan: "programme", monthlyValue: 85_000 }),
    client({ id: "c", plan: "single", sites: ["z"] }),
    client({ id: "d", plan: "monthly", status: "paused", sites: ["w"] }),
    client({ id: "e", plan: "monthly", status: "past_due", sites: ["v"] }),
  ];
  assert.equal(monthlyRecurring(clients), 2 * 19_900 + 85_000 + 19_900);
});

test("money received is grouped by the month it was paid, over the last 12 months", () => {
  const months = collectedByMonth(
    [
      invoice({ status: "paid", paidAt: "2026-12-01", amount: 100 }),
      invoice({ status: "paid", paidAt: "2026-11-30", amount: 200 }),
      invoice({ status: "paid", paidAt: "2025-12-15", amount: 300 }),
      invoice({ status: "paid", paidAt: "2025-11-30", amount: 999 }),
      invoice({ status: "sent", amount: 5000 }),
    ],
    today,
  );
  assert.equal(months.length, 12);
  assert.equal(months[0].month, "2026-01");
  assert.equal(months.at(-1)?.month, "2026-12");
  assert.equal(months.at(-1)?.total, 100);
  assert.equal(months.at(-2)?.total, 200);
  assert.equal(months.reduce((sum, m) => sum + m.total, 0), 300, "only this year's 12 months, only paid invoices");
});

test("totals: collected this year, outstanding (overdue included) and overdue", () => {
  const totals = revenueTotals(
    [
      invoice({ status: "paid", paidAt: "2026-03-01", amount: 1000 }),
      invoice({ status: "paid", paidAt: "2025-12-31", amount: 7777 }),
      invoice({ status: "sent", dueAt: "2026-12-20", amount: 200 }),
      invoice({ status: "sent", dueAt: "2026-11-20", amount: 300 }),
      invoice({ status: "draft", amount: 9999 }),
    ],
    today,
  );
  assert.deepEqual(totals, { collectedThisYear: 1000, outstanding: 500, overdue: 300, overdueCount: 1 });
});

test("money received this year is split by each client's plan", () => {
  const out = collectedByPlan(
    [client({ id: "a", plan: "monthly" }), client({ id: "b", plan: "single" })],
    [
      invoice({ clientId: "a", status: "paid", paidAt: "2026-02-01", amount: 19_900 }),
      invoice({ clientId: "b", status: "paid", paidAt: "2026-05-01", amount: 120_000 }),
      invoice({ clientId: "b", status: "sent", amount: 50 }),
    ],
    today,
  );
  assert.deepEqual(out, { trial: 0, single: 120_000, monthly: 19_900, programme: 0 });
});

test("invoice numbers count up within the year and restart in a new one", () => {
  assert.equal(nextInvoiceNumber([], today), "SW-2026-0001");
  assert.equal(
    nextInvoiceNumber([invoice({ number: "SW-2026-0009" }), invoice({ number: "SW-2025-0040" })], today),
    "SW-2026-0010",
  );
});

test("attention: overdue invoices, trials ending, and clients at their limit; closed clients are ignored", () => {
  const clients = [
    client({ id: "late" }),
    client({ id: "trial", plan: "trial", status: "trial", trialEndsAt: addDays(today, 2) }),
    client({ id: "full", sites: ["a", "b", "c"], siteQuota: 3 }),
    client({ id: "gone", status: "closed" }),
  ];
  const items = needsAttention(clients, [invoice({ clientId: "late" }), invoice({ clientId: "gone" })], today);
  assert.deepEqual(
    items.map((item) => [item.clientId, item.tone]),
    [
      ["late", "critical"],
      ["trial", "warning"],
      ["full", "warning"],
    ],
  );
  assert.match(items[1].reason, /2 days/);
});
