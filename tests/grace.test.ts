import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, needsAttention, nextGraceFrom, publicView, standing, type Client } from "../lib/admin/model.ts";

const today = "2026-12-02";
const base: Client = {
  id: "c",
  name: "Example",
  kind: "council",
  contactName: "",
  contactEmail: "a@b.co",
  plan: "monthly",
  status: "active",
  siteQuota: 1,
  sites: ["site-a"],
  monthlyValue: null,
  createdAt: "2026-01-01",
  trialEndsAt: null,
  notes: "",
  paidUntil: null,
  graceFrom: null,
};

test("paying clients are live", () => {
  assert.deepEqual(standing(base, today), { state: "live", until: null });
  assert.equal(publicView("live"), "page");
});

test("overdue clients get 30 days of grace, then the warning page", () => {
  const overdue = { ...base, status: "past_due" as const, graceFrom: addDays(today, -10) };
  const grace = standing(overdue, today);
  assert.equal(grace.state, "grace");
  assert.ok(grace.state === "grace" && grace.daysLeft === 20 && grace.endsAt === addDays(today, 20));
  assert.equal(publicView(grace.state), "page");

  const lastDay = standing({ ...overdue, graceFrom: addDays(today, -30) }, today);
  assert.ok(lastDay.state === "grace" && lastDay.daysLeft === 0);

  const after = standing({ ...overdue, graceFrom: addDays(today, -31) }, today);
  assert.equal(after.state, "suspended");
  assert.equal(publicView(after.state), "warning");
});

test("a one-off site runs out after its paid-until date, then gets the same grace", () => {
  const single = { ...base, plan: "single" as const, paidUntil: addDays(today, 5) };
  assert.deepEqual(standing(single, today), { state: "live", until: addDays(today, 5) });
  const lapsed = standing({ ...single, paidUntil: addDays(today, -1) }, today);
  assert.ok(lapsed.state === "grace" && lapsed.since === today && lapsed.daysLeft === 30);
  assert.equal(standing({ ...single, paidUntil: addDays(today, -40) }, today).state, "suspended");
});

test("closed clients show the warning; trials are their own state", () => {
  assert.equal(publicView(standing({ ...base, status: "closed" }, today).state), "warning");
  assert.equal(standing({ ...base, status: "trial", trialEndsAt: today }, today).state, "trial");
});

test("grace starts once and stops when they pay", () => {
  assert.equal(nextGraceFrom(base, "past_due", today), today);
  assert.equal(nextGraceFrom({ ...base, graceFrom: "2026-11-20" }, "past_due", today), "2026-11-20");
  assert.equal(nextGraceFrom({ ...base, status: "past_due", graceFrom: "2026-11-20" }, "active", today), null);
});

test("the admin flags grace periods and hosting that is about to run out", () => {
  const clients: Client[] = [
    { ...base, id: "grace", status: "past_due", graceFrom: addDays(today, -25) },
    { ...base, id: "gone", status: "past_due", graceFrom: addDays(today, -45) },
    { ...base, id: "ending", plan: "single", paidUntil: addDays(today, 10) },
    { ...base, id: "fine", plan: "single", paidUntil: addDays(today, 200), siteQuota: 5 },
  ];
  const items = needsAttention(clients, [], today);
  const reason = (id: string) => items.find((item) => item.clientId === id)?.reason ?? "";
  assert.match(reason("grace"), /5 days until the warning page/);
  assert.match(reason("gone"), /visitors see the warning page/);
  assert.match(reason("ending"), /Hosting paid until/);
  assert.equal(reason("fine"), "");
});

test("site limits: closed clients and full quotas cannot get another site", async () => {
  const { siteLimitProblem } = await import("../lib/admin/model.ts");
  assert.equal(siteLimitProblem({ status: "active", sites: [], siteQuota: 1 }), null);
  assert.match(siteLimitProblem({ status: "active", sites: ["a"], siteQuota: 1 }) ?? "", /limit of 1 site\./);
  assert.match(siteLimitProblem({ status: "trial", sites: ["a", "b", "c"], siteQuota: 3 }) ?? "", /limit of 3 sites/);
  assert.match(siteLimitProblem({ status: "closed", sites: [], siteQuota: 5 }) ?? "", /closed/);
});
