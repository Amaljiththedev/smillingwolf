import assert from "node:assert/strict";
import { test } from "node:test";
import { billingChange, chargeFor, stripeKeyProblem, webhookSecretProblem } from "../lib/billing.ts";

test("charges: one-off and monthly per site", () => {
  const single = chargeFor("single", undefined);
  assert.ok(single.ok && single.charge.mode === "payment" && single.charge.total === 120000 && single.charge.quantity === 1);
  const monthly = chargeFor("monthly", "3");
  assert.ok(monthly.ok && monthly.charge.mode === "subscription" && monthly.charge.total === 59700 && monthly.charge.quantity === 3);
  for (const bad of ["0", "-1", "2.5", "201", "", "abc"]) assert.equal(chargeFor("monthly", bad).ok, false, bad);
  assert.equal(chargeFor("programme", 1).ok, false);
  assert.equal(chargeFor(undefined, 1).ok, false);
});

test("only Stripe test keys are accepted", () => {
  assert.equal(stripeKeyProblem("sk_test_51AbCdEf"), null);
  assert.equal(stripeKeyProblem("rk_test_51AbCdEf"), null);
  assert.match(stripeKeyProblem("sk_live_51AbCdEf") ?? "", /live key/);
  assert.notEqual(stripeKeyProblem(undefined), null);
  assert.notEqual(stripeKeyProblem("pk_test_51AbCdEf"), null);
  assert.notEqual(stripeKeyProblem("sk_test_ bad"), null);
  assert.equal(webhookSecretProblem("whsec_abc123"), null);
  assert.notEqual(webhookSecretProblem("abc"), null);
  assert.notEqual(webhookSecretProblem(undefined), null);
});

test("a paid one-off checkout records a paid invoice and makes the client active", () => {
  const change = billingChange({
    type: "checkout.session.completed",
    id: "cs_test_1",
    mode: "payment",
    paid: true,
    clientId: "client-a",
    kind: "single",
    sites: 1,
    amount: 120000,
    customerId: "cus_1",
    subscriptionId: null,
    description: "Single consultation, paid by card",
  });
  assert.deepEqual(change?.invoice, { reference: "cs_test_1", description: "Single consultation, paid by card", amount: 120000 });
  assert.deepEqual(change?.client, { status: "active", stripeCustomerId: "cus_1", plan: "single", siteQuota: 1 });
});

test("an unpaid checkout changes nothing", () => {
  const change = billingChange({
    type: "checkout.session.completed",
    id: "cs_test_2",
    mode: "payment",
    paid: false,
    clientId: "client-a",
    kind: "single",
    sites: 1,
    amount: 120000,
    customerId: null,
    subscriptionId: null,
    description: "",
  });
  assert.equal(change, null);
});

test("a subscription sets the plan and limit; its invoices record the money", () => {
  const start = billingChange({
    type: "checkout.session.completed",
    id: "cs_test_3",
    mode: "subscription",
    paid: true,
    clientId: "client-b",
    kind: "monthly",
    sites: 3,
    amount: 59700,
    customerId: "cus_2",
    subscriptionId: "sub_1",
    description: "",
  });
  assert.equal(start?.invoice, undefined);
  assert.deepEqual(start?.client, { status: "active", stripeCustomerId: "cus_2", plan: "monthly", stripeSubscriptionId: "sub_1", siteQuota: 3 });

  const month = billingChange({ type: "invoice.paid", id: "in_1", clientId: "client-b", customerId: "cus_2", subscriptionId: "sub_1", amount: 59700, description: "Ongoing plan" });
  assert.deepEqual(month?.invoice, { reference: "in_1", description: "Ongoing plan", amount: 59700 });
  assert.equal(month?.client?.status, "active");
});

test("failed and cancelled subscriptions mark the client overdue (grace period)", () => {
  assert.equal(billingChange({ type: "invoice.payment_failed", id: "in_2", clientId: null, customerId: "cus_2" })?.client?.status, "past_due");
  const ended = billingChange({ type: "customer.subscription.deleted", id: "sub_1", clientId: "client-b", customerId: "cus_2" });
  assert.deepEqual(ended?.client, { status: "past_due", stripeSubscriptionId: null });
});
