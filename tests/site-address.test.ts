import assert from "node:assert/strict";
import { test } from "node:test";
import { slugProblem, slugify } from "../lib/site-address.ts";

test("names become clean web addresses", () => {
  assert.equal(slugify("Millbrook Yards"), "millbrook-yards");
  assert.equal(slugify("  Café & Market, Phase 2!  "), "cafe-and-market-phase-2");
  assert.equal(slugify("---"), "");
  assert.ok(slugify("a".repeat(100)).length <= 40);
});

test("good addresses pass", () => {
  assert.equal(slugProblem("millbrook-yards"), null);
  assert.equal(slugProblem("site-2"), null);
});

test("bad shapes are refused", () => {
  for (const bad of ["Millbrook", "two--dashes", "-start", "end-", "has space", "../etc", "ab", "a".repeat(41)]) {
    assert.notEqual(slugProblem(bad), null, bad);
  }
});

test("app and WordPress paths are reserved", () => {
  for (const reserved of ["builder", "login", "wp-admin", "wp-json", "admin", "api"]) {
    assert.notEqual(slugProblem(reserved), null, reserved);
  }
});
