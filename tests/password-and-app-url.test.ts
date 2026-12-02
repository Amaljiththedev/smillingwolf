import assert from "node:assert/strict";
import { test } from "node:test";
import { appOrigin } from "../lib/app-url.ts";
import { passwordProblem } from "../lib/password.ts";

test("a new password needs 12 to 200 characters", () => {
  assert.match(passwordProblem("short") ?? "", /at least 12/);
  assert.equal(passwordProblem("correct horse battery"), null);
  assert.match(passwordProblem("x".repeat(201)) ?? "", /200 characters or fewer/);
});

test("the email address cannot be the password", () => {
  assert.match(passwordProblem("Jo.Bloggs@Council.gov.uk", "jo.bloggs@council.gov.uk") ?? "", /email address/);
});

test("APP_URL wins and is cut down to its origin", () => {
  assert.equal(appOrigin({ APP_URL: "https://app.example.com/" , NODE_ENV: "production" }, "evil.test", "https"), "https://app.example.com");
  assert.equal(appOrigin({ APP_URL: "https://app.example.com/some/path" }, null, null), "https://app.example.com");
  assert.equal(appOrigin({ APP_URL: "not a url" }, "localhost:3000", "http"), null);
});

test("production never trusts the Host header for email links", () => {
  assert.equal(appOrigin({ NODE_ENV: "production" }, "evil.test", "https"), null);
});

test("development falls back to the request's host", () => {
  assert.equal(appOrigin({ NODE_ENV: "development" }, "localhost:3000", null), "http://localhost:3000");
  assert.equal(appOrigin({ NODE_ENV: "development" }, "localhost:3000", "https"), "https://localhost:3000");
  assert.equal(appOrigin({ NODE_ENV: "development" }, "bad host/path", null), null);
});
