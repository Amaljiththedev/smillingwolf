// End-to-end test of the SW Consultation plugin against the LOCAL WordPress
// (wordpress/dev/start.sh). Never point this at the live server: it creates
// clients, sites, people and invoices.
//
//   node wordpress/dev/api-test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const BASE = "http://127.0.0.1:9400";
if (!/^http:\/\/127\.0\.0\.1:/.test(BASE)) throw new Error("Local WordPress only.");
const password = readFileSync(new URL("./secrets/app-password.txt", import.meta.url), "utf8").trim();
const auth = "Basic " + Buffer.from(`openplan-app:${password}`).toString("base64");
const run = Date.now().toString(36);

let passed = 0;
async function api(method, path, body, { raw, type } = {}) {
  const response = await fetch(`${BASE}/wp-json/swc/v1${path}`, {
    method,
    headers: { Authorization: auth, Accept: "application/json", ...(body !== undefined ? { "Content-Type": type ?? "application/json" } : {}) },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text.slice(0, 300);
  }
  return { status: response.status, body: json };
}
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok    ${name}`);
  } catch (error) {
    console.log(`  FAIL  ${name}\n        ${error.message.split("\n").slice(0, 6).join("\n        ")}`);
    process.exitCode = 1;
  }
}
const tool = async (path) => (await fetch(`${BASE}/devtools/${path}`)).json();

console.log("\nSW Consultation plugin, end to end\n");

let client, site, invitee;
const slug = `test-${run}`;
const email = `person-${run}@example.test`;

await check("nobody gets in without the app account", async () => {
  const r = await fetch(`${BASE}/wp-json/swc/v1/admin/clients`);
  assert.equal(r.status, 401);
});

await check("creates a client on a trial, with its own WordPress site", async () => {
  const r = await api("POST", "/admin/clients", { name: "Test Borough Council", kind: "council", contactName: "Sam Test", contactEmail: `sam-${run}@example.test`, plan: "trial", status: "trial", siteQuota: 1, sites: [], monthlyValue: null, notes: "" });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  client = r.body;
  assert.match(client.id, /^client-\d+$/);
  assert.equal(client.status, "trial");
  assert.ok(client.trialEndsAt, "trial end set");
});

await check("refuses bad client input", async () => {
  const r = await api("POST", "/admin/clients", { name: "X", kind: "pirate", contactEmail: "nope", plan: "free" });
  assert.equal(r.status, 400);
  assert.match(r.body.code, /^swc_/);
});

await check("creates a consultation for the client", async () => {
  const r = await api("POST", "/network/sites", { name: "Test Quarter", slug, owner: 1, client: client.id });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  site = r.body;
  assert.equal(site.slug, slug);
  assert.equal(site.client, client.id);
});

await check("site limit: a second site for a 1-site client is refused", async () => {
  const r = await api("POST", "/network/sites", { name: "Second", slug: `${slug}-b`, owner: 1, client: client.id });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "swc_site_limit");
});

await check("reserved and taken addresses are refused", async () => {
  assert.equal((await api("POST", "/network/sites", { name: "Admin", slug: "admin", owner: 1 })).body.code, "swc_bad_slug");
  assert.equal((await api("POST", "/network/sites", { name: "Again", slug, owner: 1 })).body.code, "swc_slug_taken");
});

const page = {
  blocks: [
    { id: "b-hero", kind: "hero", props: { title: "Have your say" } },
    { id: "b-survey", kind: "survey", props: { question: "How would you travel?", answers: ["Walk", "Cycle", "Bus"] } },
    { id: "b-props", kind: "proposals", props: { cards: [{ title: "New park" }, { title: "Market square" }] } },
  ],
  accent: "#ff8c88",
  theme: "classic",
};

await check("saves a draft page", async () => {
  const r = await api("PUT", `/consultations/${slug}/page`, { page });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.savedAt);
  const got = await api("GET", `/consultations/${slug}/page`);
  assert.equal(got.body.draft.blocks.length, 3);
  assert.equal(got.body.published, null);
});

await check("rejects a malformed page", async () => {
  const r = await api("PUT", `/consultations/${slug}/page`, { page: { blocks: [{ kind: "<script>" }] } });
  assert.equal(r.status, 400);
});

await check("trials cannot publish", async () => {
  const r = await api("POST", `/consultations/${slug}/page/publish`);
  assert.equal(r.status, 403);
  assert.equal(r.body.code, "swc_trial_no_publish");
});

await check("once the client is active, the page publishes", async () => {
  const u = await api("PATCH", `/admin/clients/${client.id}`, { plan: "single", status: "active", paidUntil: "2027-12-01" });
  assert.equal(u.status, 200, JSON.stringify(u.body));
  assert.deepEqual(u.body.sites, [slug]);
  const r = await api("POST", `/consultations/${slug}/page/publish`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.published.blocks.length, 3);
});

await check("visitors: answers, comments and reactions are stored, checked against the page", async () => {
  const visitor = "a".repeat(32);
  assert.equal((await api("POST", `/consultations/${slug}/submit/response`, { visitor, answers: { "b-survey": "Cycle" }, postcode: "sk3 9ab", ageBand: "35_44", connection: "live" })).status, 201);
  assert.equal((await api("POST", `/consultations/${slug}/submit/response`, { visitor: "b".repeat(32), answers: { "b-survey": "Walk" } })).status, 201);
  assert.equal((await api("POST", `/consultations/${slug}/submit/response`, { visitor, answers: { "b-survey": "Teleport" } })).status, 400);
  assert.equal((await api("POST", `/consultations/${slug}/submit/comment`, { visitor, body: "Please add a crossing <b>here</b>", lat: 53.4, lng: -2.15, place: "map", topic: "movement", sentiment: "neg" })).status, 201);
  assert.equal((await api("POST", `/consultations/${slug}/submit/reaction`, { visitor, item: "b-props:0", value: "like" })).status, 200);
  assert.equal((await api("POST", `/consultations/${slug}/submit/reaction`, { visitor, item: "b-props:0", value: "dislike" })).status, 200);
  assert.equal((await api("POST", `/consultations/${slug}/submit/reaction`, { visitor, item: "nope", value: "like" })).status, 400);
});

let commentId;
await check("dashboard counts what visitors sent", async () => {
  const r = await api("GET", `/consultations/${slug}/dashboard`);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  const d = r.body;
  assert.equal(d.summary.responses, 2);
  assert.equal(d.summary.pending_comments, 1);
  const q = d.questionnaire[0];
  assert.equal(q.text, "How would you travel?");
  assert.deepEqual(q.choices.map((c) => [c.label, c.count]), [["Walk", 1], ["Cycle", 1], ["Bus", 0]]);
  const park = d.reactions.find((x) => x.key === "b-props:0");
  assert.deepEqual([park.label, park.like, park.dislike], ["New park", 0, 1], "a changed mind replaces the reaction");
  assert.equal(d.respondents.postcode[0].label, "SK3", "only the postcode district is kept");
  assert.equal(d.comments[0].body, "Please add a crossing here", "tags removed");
  commentId = d.comments[0].id;
});

await check("moderation: approve and theme a comment", async () => {
  const r = await api("POST", `/consultations/${slug}/comments/${commentId}`, { status: "approved", theme: "safety" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const list = await api("GET", `/consultations/${slug}/comments?status=approved`);
  assert.equal(list.body[0].themeLabel, "Safety and lighting");
  assert.equal((await api("POST", `/consultations/${slug}/comments/${commentId}`, { theme: "made-up" })).status, 400);
});

await check("CSV exports", async () => {
  const r = await api("GET", `/consultations/${slug}/export/responses`);
  assert.equal(r.status, 200);
  assert.equal(r.body.rows.length, 3);
  assert.equal(r.body.rows[0][6], "How would you travel?");
  const c = await api("GET", `/consultations/${slug}/export/comments`);
  assert.equal(c.body.rows[1][2], "Approved");
});

await check("invites a person: account made, pending, can open the client's sites", async () => {
  const r = await api("POST", `/network/sites/${slug}/people`, { email, name: "Pat Test", appUrl: "http://localhost:3000", inviter: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  invitee = r.body.person;
  assert.equal(invitee.pending, true);
  const people = await api("GET", `/network/sites/${slug}/people`);
  assert.ok(people.body.some((p) => p.email === email));
});

await check("a pending invite cannot sign in until a password is chosen", async () => {
  const r = await api("POST", "/auth/login", { login: email, password: "anything-at-all-123", ip: "127.0.0.9" });
  assert.equal(r.status, 401);
});

const newPassword = `correct horse ${run} staple`;
await check("choosing a password: weak refused, bad key refused, good one works once", async () => {
  const { login, key } = await tool(`reset-key.php?email=${encodeURIComponent(email)}`);
  assert.equal((await api("POST", "/auth/reset/confirm", { login, key, password: "short" })).body.code, "swc_weak_password");
  assert.equal((await api("POST", "/auth/reset/confirm", { login, key: "wrongkey123", password: newPassword })).body.code, "swc_bad_key");
  const ok = await api("POST", "/auth/reset/confirm", { login, key, password: newPassword });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal((await api("POST", "/auth/reset/confirm", { login, key, password: newPassword })).body.code, "swc_bad_key", "single use");
});

await check("signs in, and sees only their client's sites", async () => {
  const r = await api("POST", "/auth/login", { login: email, password: newPassword, ip: "127.0.0.9" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.admin, false);
  assert.deepEqual(r.body.sites, [slug]);
  const u = await api("GET", `/auth/user/${r.body.id}`);
  assert.equal(u.body.sessionVersion, r.body.sessionVersion);
});

await check("log out everywhere bumps the session version", async () => {
  const before = (await api("GET", `/auth/user/${invitee.id}`)).body.sessionVersion;
  const r = await api("POST", `/auth/user/${invitee.id}/logout`);
  assert.equal(r.body.sessionVersion, before + 1);
});

await check("5 wrong passwords lock the account", async () => {
  for (let i = 0; i < 5; i++) await api("POST", "/auth/login", { login: email, password: "wrong-password-xx", ip: "127.0.0.9" });
  const r = await api("POST", "/auth/login", { login: email, password: newPassword, ip: "127.0.0.9" });
  assert.equal(r.status, 429);
});

await check("password reset request answers the same for unknown accounts", async () => {
  const a = await api("POST", "/auth/reset", { login: "nobody@example.test", ip: "127.0.0.8", appUrl: "http://localhost:3000" });
  assert.deepEqual([a.status, a.body], [200, { ok: true }]);
});

await check("removing a person takes away access", async () => {
  assert.equal((await api("DELETE", `/network/sites/${slug}/people/${invitee.id}`)).status, 200);
  const u = await api("GET", `/auth/user/${invitee.id}`);
  assert.deepEqual(u.body.sites, []);
});

let invoice;
await check("invoices: numbered per year, card payments recorded once", async () => {
  const a = await api("POST", `/admin/clients/${client.id}/invoices`, { description: "Single consultation", amount: 120000, status: "sent", issuedAt: "2026-12-02", dueAt: "2027-01-01" });
  assert.equal(a.status, 201, JSON.stringify(a.body));
  assert.match(a.body.number, /^SW-2026-\d{4}$/);
  const b = await api("POST", `/admin/clients/${client.id}/invoices`, { description: "Card payment", amount: 39800, status: "paid", issuedAt: "2026-12-02", dueAt: "2026-12-02", paidAt: "2026-12-02", reference: `cs_test_${run}` });
  const again = await api("POST", `/admin/clients/${client.id}/invoices`, { description: "Card payment", amount: 39800, status: "paid", issuedAt: "2026-12-02", dueAt: "2026-12-02", paidAt: "2026-12-02", reference: `cs_test_${run}` });
  assert.equal(again.body.id, b.body.id, "same reference, same invoice");
  assert.notEqual(a.body.number, b.body.number);
  invoice = a.body;
  const paid = await api("PATCH", `/admin/invoices/${invoice.id}`, { status: "paid", paidAt: "2026-12-03" });
  assert.deepEqual([paid.body.status, paid.body.paidAt], ["paid", "2026-12-03"]);
  assert.equal((await api("POST", `/admin/clients/${client.id}/invoices`, { description: "Bad", amount: -5 })).status, 400);
});

await check("own domains: saved, unique, removable", async () => {
  const domain = `consult-${run}.example.org`;
  const r = await api("PUT", `/network/sites/${slug}/domain`, { domain, connected: false, checkedAt: null });
  assert.equal(r.body.domain, domain);
  const list = await api("GET", "/network/domains");
  assert.ok(list.body.some((d) => d.domain === domain && d.site === slug));
  const other = await api("POST", "/network/sites", { name: "Other", slug: `${slug}-o`, owner: 1 });
  assert.equal(other.status, 201, JSON.stringify(other.body));
  assert.equal((await api("PUT", `/network/sites/${slug}-o/domain`, { domain })).body.code, "swc_domain_taken");
  assert.equal((await api("PUT", `/network/sites/${slug}/domain`, { domain: null })).status, 200);
});

await check("uploads go into the client's media library; wrong types refused", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const r = await api("POST", `/consultations/${slug}/media?filename=dot.png`, png, { raw: true, type: "image/png" });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.match(r.body.url, /\.png$/);
  const fake = await api("POST", `/consultations/${slug}/media?filename=x.png`, Buffer.from("<?php echo 1;"), { raw: true, type: "image/png" });
  assert.equal(fake.status, 415);
});

await check("grace period: after 30 days unpaid, visitors are turned away", async () => {
  await tool(`grace.php?id=${client.id.replace("client-", "")}`);
  const r = await api("POST", `/consultations/${slug}/submit/comment`, { visitor: "c".repeat(32), body: "Still open?", lat: 53.4, lng: -2.15 });
  assert.equal(r.status, 403);
  assert.equal((await api("POST", `/consultations/${slug}/page/publish`)).body.code, "swc_account_suspended");
});

await check("lists every client and site for the admin", async () => {
  const clients = await api("GET", "/admin/clients");
  const me = clients.body.find((c) => c.id === client.id);
  assert.deepEqual(me.sites, [slug]);
  const sites = await api("GET", "/network/sites");
  assert.ok(sites.body.some((s) => s.slug === slug && s.published));
});

console.log(`\n${passed} passed${process.exitCode ? ", some FAILED" : ""}\n`);
