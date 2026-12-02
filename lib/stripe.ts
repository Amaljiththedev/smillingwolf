import Stripe from "stripe";
import { SINGLE_LIVE_DAYS, addDays, nextGraceFrom, type Client } from "@/lib/admin/model";
import { createInvoice, findBillingClient, hasInvoiceReference, today, updateClient } from "@/lib/admin/store";
import { billingChange, stripeKeyProblem, webhookSecretProblem, type Charge, type StripeFacts } from "@/lib/billing";

/*
  Card payments through Stripe, in test (sandbox) mode only for now.

  Settings, in .env.local and never in the code:
    STRIPE_SECRET_KEY      sk_test_... from the Stripe dashboard (Developers > API keys)
    STRIPE_WEBHOOK_SECRET  whsec_... for the endpoint /api/stripe/webhook

  The team creates a payment link on a client's admin page and sends it to
  the client. Stripe hosts the card form, so card details never touch this
  app. When the payment goes through, Stripe calls /api/stripe/webhook and
  the app records the invoice and updates the client (lib/billing.ts says how).
*/

let instance: Stripe | null = null;

/** The configured Stripe client, or the reason there is none. */
export function stripe(): { ok: true; stripe: Stripe } | { ok: false; error: string } {
  const key = process.env.STRIPE_SECRET_KEY;
  const problem = stripeKeyProblem(key);
  if (problem) return { ok: false, error: problem };
  instance ??= new Stripe(key!, { appInfo: { name: "Openplan" }, maxNetworkRetries: 2, timeout: 20_000 });
  return { ok: true, stripe: instance };
}

export function stripeStatus(): { ready: boolean; problem: string | null; webhookProblem: string | null } {
  const problem = stripeKeyProblem(process.env.STRIPE_SECRET_KEY);
  return { ready: !problem, problem, webhookProblem: webhookSecretProblem(process.env.STRIPE_WEBHOOK_SECRET) };
}

/** A Stripe Checkout page for this client and charge. Returns the address to send them. */
export async function createCheckout(client: Client, charge: Charge, appUrl: string): Promise<string> {
  const ready = stripe();
  if (!ready.ok) throw new Error(ready.error);
  const metadata = { clientId: client.id, kind: charge.kind, sites: String(charge.quantity) };
  const session = await ready.stripe.checkout.sessions.create({
    mode: charge.mode,
    client_reference_id: client.id,
    customer_email: client.stripeCustomerId ? undefined : client.contactEmail,
    customer: client.stripeCustomerId ?? undefined,
    line_items: [
      {
        quantity: charge.quantity,
        price_data: {
          currency: "gbp",
          unit_amount: charge.unitAmount,
          product_data: { name: charge.name },
          ...(charge.mode === "subscription" ? { recurring: { interval: "month" as const } } : {}),
        },
      },
    ],
    metadata,
    ...(charge.mode === "subscription"
      ? { subscription_data: { metadata } }
      : { payment_intent_data: { metadata }, customer_creation: client.stripeCustomerId ? undefined : ("always" as const) }),
    success_url: `${appUrl}/payment/thanks`,
    cancel_url: `${appUrl}/payment/cancelled`,
  });
  if (!session.url) throw new Error("Stripe did not return a payment page.");
  return session.url;
}

/* ---------- Webhook ---------- */

const id = (value: string | { id: string } | null | undefined) => (typeof value === "string" ? value : (value?.id ?? null));

/** Checks Stripe's signature and reads the facts the app needs. Throws when the signature is wrong. */
export function readEvent(body: string, signature: string | null): StripeFacts | null {
  /* Checking a signature needs only the webhook secret, not an API key. */
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const problem = webhookSecretProblem(secret);
  if (problem) throw new Error(problem);
  if (!signature) throw new Error("Missing Stripe-Signature header.");
  const event = Stripe.webhooks.constructEvent(body, signature, secret!);
  return factsFrom(event);
}

function factsFrom(event: Stripe.Event): StripeFacts | null {
  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object;
      const sites = Number(s.metadata?.sites);
      return {
        type: event.type,
        id: s.id,
        mode: s.mode === "subscription" ? "subscription" : s.mode === "payment" ? "payment" : "setup",
        paid: s.payment_status === "paid" || s.payment_status === "no_payment_required",
        clientId: s.client_reference_id ?? s.metadata?.clientId ?? null,
        kind: s.metadata?.kind ?? null,
        sites: Number.isInteger(sites) ? sites : null,
        amount: s.amount_subtotal ?? s.amount_total ?? 0,
        customerId: id(s.customer),
        subscriptionId: id(s.subscription),
        description: s.metadata?.kind === "single" ? "Single consultation, paid by card" : "Card payment",
      };
    }
    case "invoice.paid": {
      const invoice = event.data.object;
      const details = invoice.parent?.subscription_details ?? null;
      const sites = Number(details?.metadata?.sites);
      return {
        type: event.type,
        id: invoice.id ?? `invoice-${event.id}`,
        clientId: details?.metadata?.clientId ?? null,
        customerId: id(invoice.customer),
        subscriptionId: details ? id(details.subscription) : null,
        amount: invoice.total_excluding_tax ?? invoice.subtotal ?? 0,
        description: Number.isInteger(sites) && sites > 0 ? `Ongoing plan, ${sites} ${sites === 1 ? "site" : "sites"}, paid by card` : "Ongoing plan, paid by card",
      };
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object;
      return {
        type: event.type,
        id: invoice.id ?? event.id,
        clientId: invoice.parent?.subscription_details?.metadata?.clientId ?? null,
        customerId: id(invoice.customer),
      };
    }
    case "customer.subscription.deleted": {
      const subscription = event.data.object;
      return { type: event.type, id: subscription.id, clientId: subscription.metadata?.clientId ?? null, customerId: id(subscription.customer) };
    }
    default:
      return null;
  }
}

/** Applies a Stripe event to the admin data. Safe to run twice for the same event. */
export async function applyEvent(facts: StripeFacts): Promise<"applied" | "ignored" | "duplicate" | "unknown client"> {
  const change = billingChange(facts);
  if (!change) return "ignored";
  const client = await findBillingClient(change.clientId, change.customerId);
  if (!client) return "unknown client";

  if (change.invoice) {
    if (await hasInvoiceReference(change.invoice.reference)) return "duplicate";
    const day = await today();
    await createInvoice(client.id, {
      description: change.invoice.description,
      amount: change.invoice.amount,
      status: "paid",
      issuedAt: day,
      dueAt: day,
      paidAt: day,
      reference: change.invoice.reference,
    });
  }
  if (change.client && Object.keys(change.client).length) {
    const day = await today();
    const patch: Parameters<typeof updateClient>[1] = { ...change.client };
    if (change.client.plan) patch.trialEndsAt = null;
    /* Decision 2: a one-off payment buys a year of hosting from today. */
    if (change.client.plan === "single") patch.paidUntil = addDays(day, SINGLE_LIVE_DAYS - 1);
    /* Decision 5: the grace period starts the first day payment stops, and ends when they pay. */
    if (change.client.status) patch.graceFrom = nextGraceFrom(client, change.client.status, day);
    await updateClient(client.id, patch);
  }
  return "applied";
}
