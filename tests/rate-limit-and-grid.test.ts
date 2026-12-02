import assert from "node:assert/strict";
import { test } from "node:test";
import { gridToLatLng, parseGridRef } from "../lib/osgrid.ts";
import { hit } from "../lib/rate-limit.ts";

test("the rate limit allows up to the limit, then refuses until the window ends", () => {
  const now = 1_000_000;
  for (let i = 0; i < 3; i++) assert.equal(hit("k", 3, 1000, now), true);
  assert.equal(hit("k", 3, 1000, now + 10), false);
  assert.equal(hit("k", 3, 1000, now + 1001), true);
  assert.equal(hit("other", 3, 1000, now + 10), true);
});

test("an OS grid reference converts to the right place", () => {
  const ref = parseGridRef("SJ 90700 90850");
  assert.deepEqual(ref, { easting: 390700, northing: 390850 });
  const [lat, lng] = gridToLatLng(ref!);
  assert.ok(Math.abs(lat - 53.4144) < 0.001, `lat ${lat}`);
  assert.ok(Math.abs(lng - -2.1414) < 0.001, `lng ${lng}`);
});

test("nonsense is not a grid reference", () => {
  assert.equal(parseGridRef("nonsense"), null);
});
