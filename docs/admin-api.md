# Admin API: what the SW Consultation plugin provides

Built in `wordpress/sw-consultation` (plugin 1.0.0); see `wordpress/README.md`.

The Smiling Wolf admin area (`/admin` in this app) manages clients, plans, site limits and
invoices. WordPress stays the one place this data lives. Until the plugin provides the routes
below, the app runs the admin on example data (demo copy, no `WP_API_URL`).

The app calls these routes server to server, from `lib/wordpress.ts`, with the app account's
application password. Browsers never call them.

## Rules for every route

- Namespace `swc/v1`, on the **main site** of the network (not a scheme site).
- **Network (super) admins only.** Anyone else gets `403`. The app checks this too, but the
  plugin must not rely on that.
- JSON in and out. Money is **whole pence** (integer, before VAT). Dates are `YYYY-MM-DD`.
- Errors: `{ "code": "swc_...", "message": "Written for people" }` with a 4xx status. The app
  shows `message` to the team as it is.

## Data

```ts
Client = {
  id: string;                 // stable, e.g. "client-42"
  name: string;               // 2-120 characters
  kind: "council" | "developer" | "housing" | "consultancy" | "other";
  contactName: string;
  contactEmail: string;
  plan: "trial" | "single" | "monthly" | "programme";
  status: "trial" | "active" | "past_due" | "paused" | "closed";
  siteQuota: number;          // 0-200
  sites: string[];            // the client's scheme site paths, e.g. ["market-hill"]
  monthlyValue: number | null; // pence, programmes only
  createdAt: string;
  trialEndsAt: string | null; // trials only
  notes: string;              // team only, up to 2000 characters
  paidUntil: string | null;   // one-off plans: last day the hosting is paid for (a year, extendable)
  graceFrom: string | null;   // the day payment stopped; the 30-day grace period counts from here
  stripeCustomerId: string | null;     // set by the app when the client pays by card
  stripeSubscriptionId: string | null; // their monthly card subscription, if any
}

Invoice = {
  id: string;
  clientId: string;
  number: string;             // "SW-2026-0001", given by the plugin
  description: string;
  amount: number;             // pence, before VAT
  status: "draft" | "sent" | "paid" | "void";
  issuedAt: string;
  dueAt: string;
  paidAt: string | null;
  reference: string | null;   // the Stripe payment or invoice it records, for card payments
}
```

"Overdue" is not stored: the app works it out (status `sent` and `dueAt` before today).

## Routes

| Method and path | Body | Returns |
| --- | --- | --- |
| `GET /admin/clients` | | `Client[]` |
| `POST /admin/clients` | `Client` without `id` and `createdAt` | the new `Client` |
| `PATCH /admin/clients/{id}` | any of: `plan`, `status`, `siteQuota`, `monthlyValue`, `contactName`, `contactEmail`, `notes`, `trialEndsAt`, `paidUntil`, `graceFrom`, `stripeCustomerId`, `stripeSubscriptionId` | the updated `Client` |
| `GET /admin/invoices` | | `Invoice[]` (all clients) |
| `POST /admin/clients/{id}/invoices` | `description`, `amount`, `status` (`draft`, `sent`, or `paid` for card payments), `issuedAt`, `dueAt`, and for card payments `paidAt` and `reference` | the new `Invoice`, with its `number` |
| `PATCH /admin/invoices/{id}` | `status`, and `paidAt` (a date when `paid`, otherwise `null`) | the updated `Invoice` |

## Clients' own domains

| Method and path | Body | Returns |
| --- | --- | --- |
| `GET /network/domains` | | `{ site, domain, connected, checkedAt }[]` for every site with its own domain |
| `PUT /network/sites/{slug}/domain` | `{ domain: string or null, connected, checkedAt }` | the saved entry, or `null` when removed |

Unlike the admin routes, anyone who can open the site may set its domain (the app checks this
first). The plugin must refuse a domain another site already uses (`swc_domain_taken`). Domains
are lower case host names; the app has already checked the format.

## What the plugin must also do

1. **Number invoices itself**, inside a transaction or lock, so two people adding at once never
   get the same number. Numbers count up per year: `SW-2026-0001`, `SW-2026-0002`, ...
2. **Enforce the site limit when a scheme site is created** (`POST /network/sites`): if the
   owner belongs to a client at its `siteQuota`, refuse with
   `{ "code": "swc_site_limit", "message": "This client has reached its limit of N sites." }`.
   The admin screen only shows the limit; this is what makes it real.
3. **Link sites to clients**: when a scheme site is created for a client, add its path to that
   client's `sites`.
4. **Trials cannot publish**: refuse `POST .../page/publish` while the client's status is
   `trial` (`swc_trial_no_publish`).
5. **Refuse a second invoice with the same `reference`** (return the existing one), so a Stripe
   message delivered twice never records a payment twice, even if two arrive at once.
6. **Reserve the path `payment`** for scheme sites (the app's thank-you pages live there), like
   the other entries in `SWC_Pages::RESERVED`.
7. **After the grace period, stop serving the consultation** (decision 5). The app already shows
   visitors a warning page instead, worked out from `status`, `paidUntil` and `graceFrom`
   (`standing()` in `lib/admin/model.ts`). The plugin should refuse new responses and comments
   for those sites too, so the rule holds even if someone calls WordPress directly.
8. **Keep a record of changes** (who changed what, when) for plans, statuses and invoices. This
   fits the audit log planned in `next-step.txt`.

## Suggested storage

Two network-wide tables, created with `dbDelta` and a schema version option, like the existing
`SWC_Schema`: `{base_prefix}swc_clients` and `{base_prefix}swc_invoices`, with `sites` as a
separate link table (`client_id`, `site_path`) so a site can be looked up quickly.

## Still to decide (see the blueprint)

The team's answers are in `docs/decisions.md`. The trial length, how long a one-off site stays
live, the grace period and the monthly plan's default site limit (3, still a suggestion) are set in
one place, `lib/admin/model.ts`.
