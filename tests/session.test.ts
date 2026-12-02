import assert from "node:assert/strict";
import { test } from "node:test";
import { SESSION_MAX_AGE, signSession, signingSecret, verifySession, type Session } from "../lib/session.ts";

const SECRET = "x".repeat(40);
const OTHER = "y".repeat(40);
const user: Session = { uid: 7, email: "jo@example.test", name: "Jo", sv: 3, iat: Date.now() };

test("a signed session verifies with the same secret", async () => {
  const token = await signSession(user, SECRET);
  assert.deepEqual(await verifySession(token, Date.now(), SECRET), user);
});

test("a token signed with another secret is refused", async () => {
  const token = await signSession(user, OTHER);
  assert.equal(await verifySession(token, Date.now(), SECRET), null);
});

test("a tampered payload is refused", async () => {
  const token = await signSession(user, SECRET);
  const [, signature] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...user, uid: 1 })).toString("base64url");
  assert.equal(await verifySession(`${forged}.${signature}`, Date.now(), SECRET), null);
});

test("expired and future-dated tokens are refused", async () => {
  const old = await signSession({ ...user, iat: Date.now() - SESSION_MAX_AGE * 1000 - 1 }, SECRET);
  assert.equal(await verifySession(old, Date.now(), SECRET), null);
  const future = await signSession({ ...user, iat: Date.now() + 10 * 60_000 }, SECRET);
  assert.equal(await verifySession(future, Date.now(), SECRET), null);
});

test("malformed tokens are refused without throwing", async () => {
  for (const bad of [undefined, "", "abc", "a.b.c", "!!!.???", "x".repeat(5000)]) {
    assert.equal(await verifySession(bad, Date.now(), SECRET), null);
  }
});

test("a token missing the session version is refused", async () => {
  const { sv: _drop, ...rest } = user;
  void _drop;
  const token = await signSession(rest as unknown as Session, SECRET);
  assert.equal(await verifySession(token, Date.now(), SECRET), null);
});

test("production refuses to run without a real secret", () => {
  assert.throws(() => signingSecret({ NODE_ENV: "production" }));
  assert.throws(() => signingSecret({ NODE_ENV: "production", AUTH_SECRET: "short" }));
  assert.equal(signingSecret({ NODE_ENV: "production", AUTH_SECRET: SECRET }), SECRET);
  assert.ok(signingSecret({ NODE_ENV: "development" }).length >= 32);
});
