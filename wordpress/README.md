# SW Consultation (WordPress back end)

`sw-consultation/` is the WordPress plugin behind Openplan, version 1.0.1. It stores accounts,
clients, consultations, pages, what visitors send, invoices and domains, and gives the app a REST
API (`/wp-json/swc/v1`). It replaces the earlier SW Consultation plugin (0.9 to 0.12), whose code
was not available.

## How it is organised

| File | What it does |
| --- | --- |
| `sw-consultation.php` | Loads everything; network-only plugin. |
| `includes/class-schema.php` | Network tables (created and upgraded with `dbDelta`). |
| `includes/class-rules.php` | Plans, trials (30 days, drafts only), grace period (30 days), site limits, password rules. Same rules as the app's `lib/admin/model.ts`. |
| `includes/class-auth.php` | Sign-in with lockout (5 wrong passwords, 15 minutes), session versions, password reset and invite links. |
| `includes/class-clients.php` | Clients (each with its own WordPress site) and invoices (numbered `SW-YYYY-NNNN`, card payments recorded once). |
| `includes/class-consultations.php` | Consultations: create (within the client's site limit), page draft and publish, own domains, uploads. |
| `includes/class-people.php` | Who can open a client's consultations (members of the client's site); invites. |
| `includes/class-results.php` | Dashboard figures, comments and moderation, CSV exports. |
| `includes/class-public.php` | Visitors' survey answers, map comments and reactions, passed on by the app. |

Every route is for network admins only: the app calls them server to server as its own account.
Browsers never call WordPress. Decision 6 (one WordPress site per client) is built in: a
client's consultations, team members and uploads share the client's site.

## Installing on the live server

1. **Back up** the database and `wp-content/plugins/sw-consultation` (the old plugin).
2. Zip the `sw-consultation` folder. In **Network Admin > Plugins**, deactivate the old SW
   Consultation, then upload the new zip (or replace the folder over SFTP) and **Network
   Activate** it. The tables are created on activation.
3. Make the app's account: a network (super) admin used only by the app, with an application
   password (**Users > Profile > Application passwords**).
4. In the app's `.env.local` (or the hosting settings): `WP_API_URL`, `WP_API_USER`,
   `WP_API_APP_PASSWORD`. Then run `npm run check:wordpress`; every line should say OK.
5. The site's browser password must not cover `/wp-json/` (it uses the same header as the app).

Test sites made with the old plugin are not carried over; recreate them in the app.

## Local development (this Mac, never the live server)

```bash
wordpress/dev/start.sh
```

Starts WordPress Playground (a WordPress multisite running in Node) on `http://127.0.0.1:9400`
with the plugin mounted live, and makes the app account. Its application password is written to
`wordpress/dev/secrets/app-password.txt` (git-ignored, never printed). Data is kept in memory
until the server stops. `wordpress/dev/tools/` holds local-only helpers (they refuse to run
unless WordPress is in `local` mode) and is not part of the plugin.

```bash
node wordpress/dev/api-test.mjs
```

Runs the end-to-end test of every route against the local WordPress (27 checks).
