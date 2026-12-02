import assert from "node:assert/strict";
import { test } from "node:test";
import { originAllowed } from "../lib/app-url.ts";
import config, { IMAGE_CSP } from "../next.config.ts";

test("every path gets the security headers, and X-Powered-By is off", async () => {
  assert.equal(config.poweredByHeader, false);
  const rules = await config.headers!();
  const all = rules.find((rule) => rule.source === "/:path*");
  assert.ok(all, "no rule for every path");
  const keys = new Set(all.headers.map((h) => h.key.toLowerCase()));
  for (const key of [
    "content-security-policy",
    "x-frame-options",
    "x-content-type-options",
    "referrer-policy",
    "permissions-policy",
    "cross-origin-opener-policy",
  ]) {
    assert.ok(keys.has(key), `missing ${key}`);
  }
  const csp = all.headers.find((h) => h.key === "Content-Security-Policy")!.value;
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /default-src 'self'/);
  /* The map loads SVG plans it has drawn to PNG as data: URLs. */
  assert.match(csp, /connect-src [^;]*data:/);
});

test("images served from this app are sandboxed with no scripts", async () => {
  const rules = await config.headers!();
  for (const source of ["/builder/:id/plan/:layer", "/plan-image"]) {
    const rule = rules.find((r) => r.source === source);
    assert.ok(rule, `no rule for ${source}`);
    assert.equal(rule.headers.find((h) => h.key === "Content-Security-Policy")?.value, IMAGE_CSP);
    /* It must come after the page rule, or the page policy would win. */
    assert.ok(rules.indexOf(rule) > rules.findIndex((r) => r.source === "/:path*"));
  }
  assert.match(IMAGE_CSP, /sandbox/);
  assert.match(IMAGE_CSP, /default-src 'none'/);
});

test("uploads are accepted only from this app's own pages", () => {
  const env = {};
  assert.equal(originAllowed("http://localhost:3000", env, "localhost:3000"), true);
  assert.equal(originAllowed("http://evil.test", env, "localhost:3000"), false);
  assert.equal(originAllowed(null, env, "localhost:3000"), false);
  assert.equal(originAllowed("null", env, "localhost:3000"), false);
  assert.equal(originAllowed("not a url", env, "localhost:3000"), false);
});

test("with APP_URL set, only that origin counts, whatever the Host header says", () => {
  const env = { APP_URL: "https://app.example.com" };
  assert.equal(originAllowed("https://app.example.com", env, "anything"), true);
  assert.equal(originAllowed("https://evil.test", env, "evil.test"), false);
  assert.equal(originAllowed("http://app.example.com", env, "app.example.com"), false);
});
