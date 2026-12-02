import { PRICES } from "@/lib/admin/model";
import { QUOTA_MAX as QUOTA_LIMIT } from "@/lib/validation";

/*
  What a card payment charges, and what Stripe's messages mean for a client.
  Pure, so it is tested without Stripe (tests/billing.test.ts); the Stripe
  calls themselves are in lib/stripe.ts.

  Amounts are whole pence before VAT, like every other amount in the admin.
  Whether Stripe should add VAT is still to be decided by the team.
*/

export type ChargeKind = "single" | "monthly";

export type Charge = {
  kind: ChargeKind;
  /** Stripe Checkout mode: a one-off payment, or a monthly subscription. */
  mode: "payment" | "subscription";
  /** Pence per unit, before VAT. */
  unitAmount: number;
  quantity: number;
  /** Shown to the client on Stripe's checkout page and receipt. */
  name: string;
  /** Total for one payment (one month, for subscriptions). */
  total: number;
};

/** The charge for a plan. `sites` only matters for the monthly plan (1 to the site limit cap). */
export function chargeFor(kind: unknown, sites: unknown): { ok: true; charge: Charge } | { ok: false; error: string } {
  if (kind === "single") {
    return {
      ok: true,
      charge: {
        kind,
        mode: "payment",
        unitAmount: PRICES.singleOneOff,
        quantity: 1,
        name: "Openplan single consultation (one site, live for up to a year)",
        total: PRICES.singleOneOff,
      },
    };
  }
  if (kind === "monthly") {
    const n = typeof sites === "number" ? sites : Number(String(sites ?? "").trim());
    if (!Number.isInteger(n) || n < 1 || n > QUOTA_LIMIT) {
      return { ok: false, error: `The number of sites must be a whole number from 1 to ${QUOTA_LIMIT}.` };
    }
    return {
      ok: true,
      charge: {
        kind,
        mode: "subscription",
        unitAmount: PRICES.monthlyPerSite,
        quantity: n,
        name: `Openplan ongoing plan, ${n} ${n === 1 ? "site" : "sites"}`,
        total: PRICES.monthlyPerSite * n,
      },
    };
  }
  return { ok: false, error: "Choose what the client is paying for." };
}

/** Only test keys are accepted while Openplan runs in Stripe's sandbox. */
export function stripeKeyProblem(key: string | undefined): string | null {
  if (!key) return "Stripe is not set up. Add STRIPE_SECRET_KEY (a test key, sk_test_...) to .env.local.";
  if (/^(sk|rk)_live_/.test(key)) return "STRIPE_SECRET_KEY is a live key. Openplan only uses Stripe's test mode for now.";
  if (!/^(sk|rk)_test_[A-Za-z0-9]+$/.test(key)) return "STRIPE_SECRET_KEY does not look like a Stripe test key (sk_test_...).";
  return null;
}

export function webhookSecretProblem(secret: string | undefined): string | null {
  if (!secret) return "STRIPE_WEBHOOK_SECRET is not set, so payments cannot be recorded.";
  if (!/^whsec_[A-Za-z0-9]+$/.test(secret)) return "STRIPE_WEBHOOK_SECRET does not look like a webhook signing secret (whsec_...).";
  return null;
}

/* ---------- What a Stripe event means ---------- */

/** The few fields the app reads from Stripe's events, so the rules can be tested with plain objects. */
export type StripeFacts =
  | {
      type: "checkout.session.completed";
      id: string;
      mode: "payment" | "subscription" | "setup";
      paid: boolean;
      clientId: string | null;
      kind: string | null;
      sites: number | null;
      amount: number;
      customerId: string | null;
      subscriptionId: string | null;
      description: string;
    }
  | {
      type: "invoice.paid";
      id: string;
      clientId: string | null;
      customerId: string | null;
      subscriptionId: string | null;
      /** Pence before tax. */
      amount: number;
      description: string;
    }
  | { type: "invoice.payment_failed"; id: string; clientId: string | null; customerId: string | null }
  | { type: "customer.subscription.deleted"; id: string; clientId: string | null; customerId: string | null };

/** The change to make in the admin data. Never more than one paid invoice per Stripe object (`reference`). */
export type BillingChange = {
  clientId: string | null;
  customerId: string | null;
  /** Record a paid invoice, unless one with this reference already exists. */
  invoice?: { reference: string; description: string; amount: number };
  client?: {
    plan?: "single" | "monthly";
    status?: "active" | "past_due";
    siteQuota?: number;
    stripeCustomerId?: string;
    stripeSubscriptionId?: string | null;
  };
};

export function billingChange(facts: StripeFacts): BillingChange | null {
  switch (facts.type) {
    case "checkout.session.completed": {
      if (facts.mode === "setup" || !facts.paid) return null;
      const client: BillingChange["client"] = { status: "active" };
      if (facts.customerId) client.stripeCustomerId = facts.customerId;
      if (facts.mode === "subscription") {
        client.plan = "monthly";
        client.stripeSubscriptionId = facts.subscriptionId;
        if (facts.sites && facts.sites > 0) client.siteQuota = facts.sites;
        /* The first month's payment arrives as invoice.paid, so it is recorded there. */
        return { clientId: facts.clientId, customerId: facts.customerId, client };
      }
      if (facts.kind === "single") {
        client.plan = "single";
        client.siteQuota = 1;
      }
      return {
        clientId: facts.clientId,
        customerId: facts.customerId,
        client,
        invoice: { reference: facts.id, description: facts.description, amount: facts.amount },
      };
    }
    case "invoice.paid":
      if (facts.amount <= 0) return { clientId: facts.clientId, customerId: facts.customerId, client: { status: "active" } };
      return {
        clientId: facts.clientId,
        customerId: facts.customerId,
        client: { status: "active" },
        invoice: { reference: facts.id, description: facts.description, amount: facts.amount },
      };
    case "invoice.payment_failed":
      /* Decision 5: the site stays live through the grace period; the admin shows the client as overdue. */
      return { clientId: facts.clientId, customerId: facts.customerId, client: { status: "past_due" } };
    case "customer.subscription.deleted":
      return { clientId: facts.clientId, customerId: facts.customerId, client: { status: "past_due", stripeSubscriptionId: null } };
  }
}
