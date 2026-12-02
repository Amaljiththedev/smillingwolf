import assert from "node:assert/strict";
import { test } from "node:test";
import { originAllowed } from "../lib/app-url.ts";
import { IMAGE_CSP, isImagePath, newNonce, pageCsp } from "../lib/csp.ts";
import config from "../next.config.ts";

test("every path gets the security headers, and X-Powered-By is off", async () => {
  assert.equal(config.poweredByHeader, false);
  const rules = await config.headers!();
  const all = rules.find((rule) => rule.source === "/:path*");
  assert.ok(all, "no rule for every path");
  const keys = new Set(all.headers.map((h) => h.key.toLowerCase()));
  for (const key of [
    "x-frame-options",
    "x-content-type-options",
    "referrer-policy",
    "permissions-policy",
    "cross-origin-opener-policy",
  ]) {
    assert.ok(keys.has(key), `missing ${key}`);
  }
  /* The policy comes from proxy.ts; a second, static one here would be combined with it. */
  assert.ok(!keys.has("content-security-policy"), "CSP must only be set by proxy.ts");
});

test("page policy: scripts need this request's nonce, no inline or eval in production", () => {
  const nonce = newNonce();
  const csp = pageCsp(nonce, false);
  const scriptSrc = csp.split("; ").find((d) => d.startsWith("script-src "))!;
  assert.equal(scriptSrc, `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`);
  assert.doesNotMatch(scriptSrc, /unsafe-inline|unsafe-eval/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /base-uri 'self'/);
  assert.match(csp, /upgrade-insecure-requests/);
  /* MapLibre and Framer Motion set inline styles. */
  assert.match(csp, /style-src 'self' 'unsafe-inline'/);
  /* The map loads SVG plans it has drawn to PNG as data: URLs. */
  assert.match(csp, /connect-src [^;]*data:/);
  /* Development adds eval (React debugging) but still no inline scripts. */
  const dev = pageCsp(nonce, true);
  assert.match(dev, /script-src [^;]*'unsafe-eval'/);
  assert.doesNotMatch(dev, /script-src [^;]*'unsafe-inline'/);
});

test("nonces are fresh, base64 and 128 bits", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const nonce = newNonce();
    assert.match(nonce, /^[A-Za-z0-9+/]{22}==$/);
    seen.add(nonce);
  }
  assert.equal(seen.size, 100);
});

test("images served from this app are sandboxed with no scripts", () => {
  for (const path of ["/plan-image", "/builder/12/plan/0", "/builder/abc/plan/base/"]) {
    assert.ok(isImagePath(path), path);
  }
  for (const path of ["/builder/12", "/builder/12/plan", "/builder/12/plan/0/x", "/plan-image/x", "/login"]) {
    assert.ok(!isImagePath(path), path);
  }
  assert.match(IMAGE_CSP, /sandbox/);
  assert.match(IMAGE_CSP, /default-src 'none'/);
  assert.doesNotMatch(IMAGE_CSP, /script-src/);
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

test("the Vercel address and ALLOWED_ORIGINS also count as the app, exactly", () => {
  const env = { APP_URL: "https://app.example.com", ALLOWED_ORIGINS: "https://preview.example.com, not a url" };
  assert.equal(originAllowed("https://smillingwolf.vercel.app", env, "smillingwolf.vercel.app"), true);
  assert.equal(originAllowed("https://preview.example.com", env, "x"), true);
  assert.equal(originAllowed("https://smillingwolf.vercel.app.evil.test", env, "x"), false);
  assert.equal(originAllowed("http://smillingwolf.vercel.app", env, "x"), false);
  assert.equal(originAllowed("https://other.vercel.app", env, "other.vercel.app"), false);
});
