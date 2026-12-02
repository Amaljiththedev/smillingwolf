import assert from "node:assert/strict";
import { test } from "node:test";
import { canCreateSites, canOpenSite, type Viewer } from "../lib/authz.ts";

const admin: Viewer = { uid: 1, admin: true, sites: [] };
const client: Viewer = { uid: 2, admin: false, sites: ["market-hill"] };
const demo: Viewer = { uid: 0, admin: true, sites: [] };

test("admins open every scheme", () => {
  assert.equal(canOpenSite(admin, "market-hill"), true);
  assert.equal(canOpenSite(admin, "riverside-quarter"), true);
});

test("clients open only their own schemes", () => {
  assert.equal(canOpenSite(client, "market-hill"), true);
  assert.equal(canOpenSite(client, "riverside-quarter"), false);
  assert.equal(canOpenSite(client, "market-hill-2"), false);
});

test("browser-only examples are open to everyone signed in", () => {
  assert.equal(canOpenSite(client, undefined), true);
});

test("only the Smiling Wolf team may create sites, and not in the demo copy", () => {
  assert.equal(canCreateSites(admin), true);
  assert.equal(canCreateSites(client), false);
  assert.equal(canCreateSites(demo), false);
  assert.equal(canCreateSites({ ...demo, admin: false }), false);
});
