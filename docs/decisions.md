# Decisions from the Smiling Wolf team

The seven business decisions from the platform blueprint, answered by Ste in December 2026.
Each answer is followed by what it means for the build and where it lives.

## 1. The free trial

**Answer:** one site, for up to 30 days. Drafts only: trial sites can be built and previewed
but not published until the client pays.

- `TRIAL_DAYS = 30` and the trial plan's site limit of 1 are in `lib/admin/model.ts`.
- The plugin must refuse publishing while the client is on a trial (`swc_trial_no_publish`,
  see `docs/admin-api.md`).

## 2. How long a one-off site stays live

**Answer:** up to one year, with the option to extend by paying for more hosting. Most
consultations finish within a month or so.

- `SINGLE_LIVE_DAYS = 365` in `lib/admin/model.ts`.
- To build: each one-off site gets a "live until" date, and an "Extend hosting" payment.

## 3. Card payments or invoices

**Answer:** both. Start with Stripe in sandbox (test) mode.

- Card payments: Stripe Checkout for the £1,200 one-off, and a Stripe subscription for
  £199 per site a month. Programme clients keep paying by invoice.
- Stripe tells the app when a payment succeeds or fails (a webhook); the app then marks the
  invoice paid and sets the client's status.
- Needs a Stripe account. Its test keys go in `.env.local` only, never in the code.
- Built (test mode): payment links on a client's admin page, the webhook that records card
  payments, and thank-you pages. Set-up steps are in the README. Still to decide: VAT on card
  payments, and the price of extending a one-off site's hosting.

## 4. Web addresses

**Answer:** new sites get their own subdomain of `consultation.smilingwolf.co.uk` for now, for
example `millbrook.consultation.smilingwolf.co.uk`. That domain will change later, and clients
should be able to add their own domains.

- The base domain must be a setting, not written into the code, so it can change.
- Built: the `SITES_DOMAIN` setting. With it set, `name.<SITES_DOMAIN>` shows that site, the old
  `/name` address redirects there (a temporary redirect, since the domain will change), and the
  builder shows the subdomain everywhere. Not switched on until the DNS record and certificate exist.
- Server work: a wildcard DNS record (`*.consultation.smilingwolf.co.uk`) and a wildcard
  certificate, or hosting that issues certificates per domain.
- Own domains: the client points their domain at us; the app looks up which site a domain
  belongs to. WordPress stores the domain against the site.
- Built: "Your own domain" in the editor's page settings. It checks the domain, refuses bare
  domains and our own, shows the CNAME record to add, and checks DNS. With
  `CUSTOM_DOMAIN_TARGET` set, visits to a client's domain show their site. Still needed: the
  plugin's domain routes (`docs/admin-api.md`), and hosting that issues a certificate for each
  client domain.

## 5. When a client stops paying

**Answer:** a 30-day grace period in which the site stays live. After that the public pages
show a page warning that all data will be removed unless the client gets in touch.

- `GRACE_DAYS = 30` in `lib/admin/model.ts`.
- Built: payment stops when a client is marked overdue or paused (by the team or by Stripe), or
  when a one-off site passes its "hosting paid until" date. The admin shows the grace period and
  days left; after it, visitors see the warning page (`components/site/site-warning.tsx`) and the
  team can still open the site. Moving "hosting paid until" on extends a one-off site.
- Still to agree: how long after the warning the data is actually deleted, and who confirms it.

## 6. One WordPress site per consultation, or per client

**Answer:** one WordPress site per client. All of a client's consultations live inside it.

- This is the biggest change. Today the plugin stores one page and one set of results per
  WordPress site, so a site is a consultation. The plugin needs to hold several consultations
  per site, each with its own page, address, results and comments.
- The app's routes change from "site" to "client site, then consultation".
- Plan this with whoever maintains the plugin before building; it affects every route in
  `lib/wordpress.ts`.

## 7. Who can create sites for now

**Answer:** only the Smiling Wolf team.

- Done: `canCreateSites` in `lib/authz.ts` allows network admins only, and the "New site"
  button is hidden for everyone else. The plugin should refuse the same.
- Built: "Create a site" on each client's admin page. It respects the client's site limit, links
  the new site to the client, and can invite the client's contact (which makes their login and
  emails them a password link), using the plugin routes that exist today.
