# Openplan

Consultation websites for developers and councils (working name). Clients build a scheme's
consultation page from blocks, publish it at `{address}/{site-name}`, and read the results:
dashboard, comment moderation, report and CSV downloads.

- **Front end:** this Next.js app (Next 16, React 19, Tailwind 4, MapLibre).
- **Back end:** WordPress multisite with the **SW Consultation** plugin (0.12.0+). WordPress
  holds the accounts, the scheme sites, the saved pages and every response. Clients never see
  WordPress; this app's server talks to it with an application password.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill it in, see below
npm run dev                  # http://localhost:3000
```

Without `WP_API_URL` the app runs as a **demo copy**: the example sites and a saved copy of the
example results, no accounts, no publishing. In development any password signs in.

For the full app, run the plugin's local WordPress (Docker, in the plugin repository's `dev/`
folder: `docker compose up -d`, then `bash setup.sh`) and set the WordPress values in
`.env.local`.

| Variable | What it is |
| --- | --- |
| `AUTH_SECRET` | Signs session cookies. **Required in production** (32+ random characters); the app refuses to sign anyone in without it. |
| `WP_API_URL` | WordPress network address, e.g. `http://localhost`. |
| `WP_API_USER`, `WP_API_APP_PASSWORD` | A network (super) admin account used only by this server, and its application password. |
| `APP_URL` | This app's address, for links in reset and invite emails, e.g. `https://app.smilingwolf.co.uk`. **Required in production** for those emails. |
| `ALLOWED_ORIGINS` | Other exact addresses the app is served at, comma-separated, besides `APP_URL`. `https://smillingwolf.vercel.app` is always allowed. They count as the app's own for form safety checks, and can never be taken as a client's domain. |
| `PUBLIC_SITE_URL` | Address of published pages, e.g. `https://www.smilingwolf.co.uk`. Defaults to the request's host. |
| `SITES_DOMAIN` | Gives each site its own subdomain: `consultation.smilingwolf.co.uk` serves `millbrook` at `millbrook.consultation.smilingwolf.co.uk`, and old `/millbrook` links redirect there. Needs a wildcard DNS record (`*.` that domain) and certificate. Changing domain later is only this setting. Locally: `localhost:3000`. |
| `CUSTOM_DOMAIN_TARGET` | Clients' own domains: the host name they point a CNAME record at, e.g. `sites.consultation.smilingwolf.co.uk`. When set, any other host's home page is looked up as a client domain (set in the editor's page settings). The hosting must issue a certificate per client domain. |
| `DEMO_LOGIN_PASSWORD` | Demo copy only: the password that lets people in. |
| `NEXT_PUBLIC_AERIAL_*` | Optional aerial base map tiles for the map block. |

### Smiling Wolf admin (`/admin`)

For the Smiling Wolf team (WordPress network admins) only; anyone else gets "not found".
Overview, clients (plan, status, site limit, contact, invoices), every site, and revenue
(recurring each month, collected, unpaid, overdue, by month and by plan). Revenue comes from
invoices: ones the team records, and ones added automatically when a client pays by card
(below). The team's business decisions are in [`docs/decisions.md`](docs/decisions.md). Prices and plan rules are in
`lib/admin/model.ts` (pure, tested in `tests/admin-revenue.test.ts`). Data lives in WordPress
through the routes in [`docs/admin-api.md`](docs/admin-api.md); until the plugin provides them,
the admin shows example clients, kept in memory until the server restarts.

### Card payments (Stripe, test mode)

On a client's admin page, **Card payments** makes a Stripe payment link: the £1,200 one-off, or
£199 per site a month as a subscription. The team sends the link to the client; Stripe hosts the
card form, so card details never reach this app. When Stripe confirms a payment it calls
`/api/stripe/webhook`, which checks Stripe's signature, records a paid invoice (never twice for
the same payment) and makes the client Active. A failed or cancelled subscription marks the client
"Payment overdue", which starts the grace period. Rules are in `lib/billing.ts` (tested in
`tests/billing.test.ts`), Stripe calls in `lib/stripe.ts`.

Only Stripe **test** keys are accepted for now. To try it on this computer:

1. Create a Stripe account and stay in test mode. Copy the secret key (`sk_test_...`) into
   `STRIPE_SECRET_KEY` in `.env.local`.
2. Install the Stripe CLI and forward payments to the app:

   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

   It prints a signing secret (`whsec_...`): put it in `STRIPE_WEBHOOK_SECRET` and restart
   `npm run dev`.
3. Make a payment link on a client's page and pay with the test card 4242 4242 4242 4242.

When the app is hosted, add the endpoint `https://<app address>/api/stripe/webhook` in the Stripe
dashboard (events: `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`,
`customer.subscription.deleted`) and use its signing secret instead. Still to decide: whether
Stripe adds VAT to card payments.

### Connecting the online WordPress

The app's back end is the WordPress network at `https://consultation.smilingwolf.co.uk`.
Before the app can use it:

1. **Server:** the SW Consultation plugin is 0.11.0 or later (0.12.0 is current), and `/wp-json/`
   is excluded from the site's browser password. The app signs in with an application password
   in the `Authorization` header, which is the same header the browser password uses, so the two
   cannot both apply to the API.
2. **Account:** a network (super) admin used only by the app, with an application password
   (Users > Profile > Application passwords). Never a person's normal login password.
3. **This app:** fill in `WP_API_URL`, `WP_API_USER` and `WP_API_APP_PASSWORD` in `.env.local`
   and restart the dev server.

Then run:

```bash
npm run check:wordpress
```

It checks each step in order (settings, server, browser password, plugin version, app account,
a consultation site) and says what to fix. It only reads, never changes anything on the server,
and never prints a password. Testing against this server is live: published pages and invites
are real, so use a dummy site and your own email address.

## Checks

```bash
npm run lint
npm run typecheck
npm test          # node:test, no extra packages (Node 24 runs the .ts files directly)
npm run build
npm run check:wordpress   # the connection to WordPress, see above
```

CI (`.github/workflows/ci.yml`) runs all of these, plus `npm audit`, on every push and pull request.

## How it fits together

| Path | What |
| --- | --- |
| `app/login` | Sign-in. The password is checked by WordPress (`lib/auth.ts`). |
| `app/builder` | Sites list and **New site** (name and web address). |
| `app/forgot-password`, `app/reset-password` | Ask for a reset link; choose a password from a reset or invite link. |
| `app/builder/[id]` | Editor, preview, dashboard, moderation, report, people, downloads, uploads. |
| `app/[site]` | A scheme's published page, open to the public. |
| `lib/wordpress.ts` | The only code that calls WordPress. |
| `lib/site-directory.ts` | Finds sites: example sites plus every scheme in WordPress. |
| `lib/site-access.ts` | The one gate every site screen, route and action goes through. |
| `lib/authz.ts` | Who may open or create what (pure, tested). |
| `lib/session.ts` | Signed session token (pure, tested; also used by proxy.ts). |
| `app/admin`, `lib/admin` | Smiling Wolf admin: clients, invoices, revenue. |
| `lib/billing.ts`, `lib/stripe.ts`, `app/api/stripe/webhook` | Card payments through Stripe (test mode). |
| `wordpress/sw-consultation` | The WordPress plugin (back end). See [`wordpress/README.md`](wordpress/README.md). |
| `app/api/visit` | Passes visitors' answers, comments and reactions from published pages to WordPress. |
| `proxy.ts`, `lib/csp.ts` | Per-request CSP nonce, and the first sign-in check for /builder. |

## Security model

**Sign-in.** WordPress checks the email and password (`POST /swc/v1/auth/login`, callable only by
this app's server account). Application passwords cannot be used to sign in. After 5 failed
attempts in 15 minutes an account is locked for 15 minutes (and an address after 20); the app
also slows repeated attempts from one address. Every failure gives the same message.

**Password reset and invites.** "Forgot password?" asks WordPress to email a link to
`APP_URL/reset-password`. The answer is the same whether or not the account exists, and WordPress
sends at most 3 links an hour per account and 10 per address. The link uses WordPress's own reset
key: single use, 24 hours. Setting a password ends every session of that account. Links are built
from `APP_URL`, never from the request's Host header, so a forged Host cannot send someone's key
to another server; the plugin also only accepts an origin, and only `SWC_APP_URL` when that
constant is defined in `wp-config.php`. The reset page sends no Referer and is not indexed. New
passwords need 12 to 200 characters and cannot be the email address.

On a site's **People** tab, anyone who can open the site can invite others by email or remove
them (not themselves). An email with no account gets one, with a random password nobody sees,
and an invite link to choose their own. Removing someone takes effect on their next request.

**Sessions.** An HMAC-signed, `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production) holding
the WordPress user id and a session version. It expires after 7 days, or when the browser closes
unless "Keep me signed in" is ticked. On every request the server re-reads the account from
WordPress: a deleted account, a changed password, or **Log out everywhere** (which bumps the
version) ends the session at once. If WordPress cannot be reached, the check fails closed.

**Authorisation.** Network admins can open every scheme. Other accounts can open the scheme sites
they are an administrator of in WordPress, and the site they create is added to that list. Every
page, download, upload, server action and plan image checks access through `lib/site-access.ts`
before loading anything, and a site you cannot open looks the same as one that does not exist.
The proxy (`proxy.ts`) only checks the cookie signature; the real check is in the pages and actions.

**Requests.** Server actions get Next.js's own origin check; the upload route checks `Origin`
itself against `APP_URL` (or the request's `Host`), never against `X-Forwarded-Host`, which a
non-browser client can forge. The session cookie is `SameSite=Lax`, so it is not sent on
cross-site POSTs either. Uploads are checked by type, size and first bytes (no SVG). CSV
downloads defuse spreadsheet formulas. The image proxies only fetch from the configured WordPress.

**Headers.** `frame-ancestors 'none'`, `nosniff`, a strict referrer policy, a locked down
Permissions-Policy, and HSTS in production, on every response, including redirects, 404s,
downloads and static files; `X-Powered-By` is off (`next.config.ts`).

**Content Security Policy.** `proxy.ts` sets it per request (policy in `lib/csp.ts`): scripts
run only with that request's nonce, or when loaded by a script that has it (`'strict-dynamic'`),
so injected inline scripts and event handlers are blocked. Next.js reads the nonce from the
request and adds it to its own scripts. Styles still allow inline (MapLibre and Framer Motion
set inline styles). A prerendered page has no nonce, so the root layout renders every page per
request (`instant = false` plus `connection()`); `loading.tsx` screens show while WordPress
answers. Build output (`/_next/static`) and the favicon skip the proxy and get no CSP; they never
run as a page. Images served from the app's own address (plan drawings, which may be SVG) get a
stricter policy instead: no scripts, sandboxed, so an SVG opened on its own cannot act as the
signed-in user. Tests: `tests/headers-and-origin.test.ts`.

## Known gaps

- Public survey and map-comment submissions from published pages are not wired yet; the
  plugin's public comment route already rate-limits per visitor.
- The in-app rate limit is per server instance; WordPress's lockout is the shared one.
- CSP still allows inline styles.
