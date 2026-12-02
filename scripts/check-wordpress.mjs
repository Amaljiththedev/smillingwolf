#!/usr/bin/env node
/*
  npm run check:wordpress

  Checks, step by step, whether this app can talk to its WordPress back end, and
  says in plain words what to fix when it cannot. It only reads: nothing on the
  server is created, changed or deleted. Passwords are never printed.

  Settings come from .env.local (then .env), the same files Next.js reads:
    WP_API_URL           e.g. https://consultation.smilingwolf.co.uk
    WP_API_USER          the app's WordPress account
    WP_API_APP_PASSWORD  an application password for that account
*/

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/* ---------- Settings ---------- */

function readEnvFile(name) {
  const file = resolve(process.cwd(), name);
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    out[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

const env = { ...readEnvFile(".env"), ...readEnvFile(".env.local"), ...process.env };
const url = (env.WP_API_URL || "").replace(/\/+$/, "");
const user = env.WP_API_USER || "";
const password = env.WP_API_APP_PASSWORD || "";

/* Every plugin route the app calls (lib/wordpress.ts). ":p" stands for a value in the path. */
const NETWORK_ROUTES = [
  "/auth/login",
  "/auth/reset",
  "/auth/reset/confirm",
  "/auth/user/:p",
  "/auth/user/:p/logout",
  "/network/sites",
  "/network/sites/:p/people",
  "/network/sites/:p/people/:p",
  "/network/sites/:p/domain",
  "/network/domains",
  "/admin/clients",
  "/admin/clients/:p",
  "/admin/clients/:p/invoices",
  "/admin/invoices",
  "/admin/invoices/:p",
  "/consultations/:p/page",
  "/consultations/:p/page/publish",
  "/consultations/:p/page/unpublish",
  "/consultations/:p/dashboard",
  "/consultations/:p/comments",
  "/consultations/:p/comments/:p",
  "/consultations/:p/export/:p",
  "/consultations/:p/media",
  "/consultations/:p/submit/response",
  "/consultations/:p/submit/comment",
  "/consultations/:p/submit/reaction",
];

/* ---------- Output ---------- */

let problems = 0;
const ok = (text) => console.log(`  OK       ${text}`);
const info = (text) => console.log(`           ${text}`);
function problem(text, fix) {
  problems++;
  console.log(`  PROBLEM  ${text}`);
  if (fix) for (const line of [].concat(fix)) console.log(`           -> ${line}`);
}
function finish() {
  console.log("");
  if (problems === 0) {
    console.log("All checks passed. Restart the dev server (npm run dev) and sign in with a WordPress account.");
  } else {
    console.log(`${problems} problem${problems === 1 ? "" : "s"} to fix. Until then the app cannot use WordPress.`);
  }
  process.exit(problems === 0 ? 0 : 1);
}

async function get(address, withLogin) {
  const headers = { Accept: "application/json" };
  if (withLogin) headers.Authorization = "Basic " + Buffer.from(`${user}:${password}`).toString("base64");
  try {
    const response = await fetch(address, { headers, redirect: "manual", signal: AbortSignal.timeout(15000) });
    let body = null;
    try {
      body = await response.json();
    } catch {
      /* Not JSON (a login page, an error page). */
    }
    return { status: response.status, headers: response.headers, body };
  } catch (error) {
    return { status: 0, error: error?.cause?.code || error?.name || "network error" };
  }
}

/** Route keys as WordPress lists them ("/swc/v1/x/(?P<id>\\d+)") turned into "/x/:p". */
function normaliseRoutes(body) {
  const keys = Object.keys(body?.routes ?? {});
  return new Set(keys.map((key) => key.replace(/^\/swc\/v1/, "").replace(/\(\?P<[^>]+>[^)]*\)/g, ":p") || "/"));
}

function isLocked(result) {
  return result.status === 401 && /basic/i.test(result.headers?.get("www-authenticate") || "") && !result.body?.code;
}

/* ---------- Checks ---------- */

console.log("\nChecking the WordPress connection\n");

console.log("1. Settings in .env.local");
if (!url) {
  problem("WP_API_URL is not set, so the app runs its demo copy.", "In .env.local, remove the # in front of WP_API_URL.");
} else if (!/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) {
  problem(`WP_API_URL must start with https:// (it is ${url}).`);
} else {
  ok(`WP_API_URL is ${url}`);
}
if (!user) problem("WP_API_USER is not set.", "Fill in the app account's WordPress username and remove the # in front of it.");
else ok("WP_API_USER is set");
if (!password) {
  problem("WP_API_APP_PASSWORD is not set.", [
    "In WordPress admin, log in as the app account, open Users > Profile > Application passwords,",
    "add one named \"Openplan frontend\", paste it into .env.local and remove the # in front of it.",
  ]);
} else if (password.replace(/\s/g, "").length !== 24) {
  problem(
    "WP_API_APP_PASSWORD does not look like a WordPress application password (24 letters and digits, often in groups of four).",
    "Use an application password from Users > Profile, not the account's normal login password.",
  );
} else {
  ok("WP_API_APP_PASSWORD is set and looks like an application password");
}
if (!url) finish();

console.log("\n2. Reaching the server");
const index = await get(`${url}/wp-json/`, false);
if (index.status === 0) {
  problem(`Could not reach ${url} (${index.error}).`, "Check the address, and that this computer is online.");
  finish();
}
if (isLocked(index)) {
  problem("The site's browser password (the pop-up) blocks the WordPress API, so the app cannot get in.", [
    "Ask the server manager to exclude /wp-json/ from the browser password,",
    "or to allow the app server's IP address through it.",
  ]);
  finish();
}
if (index.status !== 200 || !Array.isArray(index.body?.namespaces)) {
  problem(`${url}/wp-json/ did not answer like WordPress (HTTP ${index.status}).`, "Check that WP_API_URL is the WordPress address.");
  finish();
}
ok("The server answers and the WordPress API is open");
if (!index.body.namespaces.includes("swc/v1")) {
  problem("The SW Consultation plugin is not active on this WordPress (no swc/v1 API).", "Network-activate the SW Consultation plugin.");
  finish();
}
ok("The SW Consultation plugin is active");

console.log("\n3. The plugin version");
const network = await get(`${url}/wp-json/swc/v1`, false);
const networkRoutes = normaliseRoutes(network.body);
const missingNetwork = NETWORK_ROUTES.filter((route) => !networkRoutes.has(route));
if (missingNetwork.length) {
  problem(`The plugin is too old for this app. Missing: ${missingNetwork.join(", ")}`, "Install SW Consultation 1.0.0 (wordpress/sw-consultation in this repository) and network-activate it.");
} else {
  ok("Every network route the app needs is there");
}

console.log("\n4. The app account");
if (!user || !password) {
  problem("Skipped: fill in WP_API_USER and WP_API_APP_PASSWORD first.");
  finish();
}
const sites = await get(`${url}/wp-json/swc/v1/network/sites`, true);
if (isLocked(sites)) {
  problem("The browser password still blocks the API when the app signs in.", "Exclude /wp-json/ from the browser password.");
  finish();
}
if (sites.status === 401) {
  problem("WordPress refused the username or application password.", [
    "Check WP_API_USER, and create a fresh application password for that account.",
    "Some hosts strip the login header: if the details are right, ask the server manager to pass the Authorization header to PHP.",
  ]);
  finish();
}
if (sites.status === 403) {
  problem("The account signed in but is not allowed to manage the network.", "Make the app account a network (super) admin.");
  finish();
}
if (sites.status !== 200 || !Array.isArray(sites.body)) {
  problem(`Listing schemes failed (HTTP ${sites.status}${sites.body?.message ? `: ${sites.body.message}` : ""}).`);
  finish();
}
ok("The app account signs in and can manage the network");
info(`${sites.body.length} consultation site${sites.body.length === 1 ? "" : "s"} found in WordPress.`);

console.log("\n5. A consultation");
const first = sites.body.find((site) => typeof site?.slug === "string");
if (!first) {
  info("No consultations yet, so reading one was not checked. Create one in the app to finish this check.");
} else {
  const page = await get(`${url}/wp-json/swc/v1/consultations/${first.slug}/page`, true);
  if (page.status !== 200) problem(`Reading the consultation "${first.slug}" failed (HTTP ${page.status}).`);
  else ok(`"${first.slug}" can be read (page, results and the rest use the same route family)`);
}

finish();
