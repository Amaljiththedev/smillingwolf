import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePounds } from "../lib/admin/model.ts";
import { cleanRange } from "../lib/consultation.ts";
import {
  checkClient,
  checkInvite,
  checkInvoice,
  checkLogin,
  checkNewSite,
  emailProblem,
  isDay,
  linkProblem,
  normaliseEmail,
  personNameProblem,
  pounds,
  rangeProblems,
  textProblem,
  tidy,
  videoLinkProblem,
  wholeNumber,
} from "../lib/validation.ts";

test("email addresses", () => {
  for (const good of ["name@council.gov.uk", "first.last+tag@example.co.uk", "a@b.io", "o'neil@example.com"]) {
    assert.equal(emailProblem(good), null, good);
  }
  for (const bad of ["", "name", "name@", "@example.com", "name@example", "a b@example.com", "a@@example.com", "a@-example.com", "a@example-.com", ".a@example.com", "a..b@example.com", "a.@example.com", "a@example.c", "name@example.con", "<script>@x.com", `${"a".repeat(65)}@example.com`]) {
    assert.notEqual(emailProblem(bad), null, bad);
  }
  assert.equal(normaliseEmail("  Name@Council.GOV.uk "), "name@council.gov.uk");
  assert.equal(emailProblem("", { required: false }), null);
});

test("people's names", () => {
  for (const good of ["Ann", "Mary-Jane O'Neil", "Zoë Brontë", "J. R. Smith", "Siobhán Ní Bhriain", ""]) {
    assert.equal(personNameProblem(good), null, good);
  }
  for (const bad of ["Ann2", "<b>Ann</b>", "-Ann", "Ann\u0000", "x".repeat(81), "@@"]) {
    assert.notEqual(personNameProblem(bad), null, bad);
  }
  assert.notEqual(personNameProblem("", { required: true }), null);
});

test("text rules: length, control characters, markup and lines", () => {
  assert.equal(textProblem("Fine", { label: "x", max: 10 }), null);
  assert.match(textProblem("x".repeat(11), { label: "the title", max: 10 }) ?? "", /10 characters or fewer/);
  assert.notEqual(textProblem("a\u200Bb", { label: "x", max: 10 }), null);
  assert.notEqual(textProblem('<img src=x onerror="1">', { label: "x", max: 100 }), null);
  assert.equal(textProblem("3 < 4 and 5 > 2", { label: "x", max: 100 }), null);
  assert.notEqual(textProblem("a\nb", { label: "x", max: 10 }), null);
  assert.equal(textProblem("a\nb", { label: "x", max: 10, multiline: true }), null);
  /* Emoji count as one character each, not two. */
  assert.equal(textProblem("\u{1F600}".repeat(5), { label: "x", max: 5 }), null);
  assert.equal(tidy("  a   b \n c "), "a b c");
  assert.equal(tidy("a  \r\n\r\n\r\n\r\nb", true), "a\n\nb");
});

test("whole numbers and money", () => {
  assert.deepEqual(wholeNumber("3", { label: "n", min: 0, max: 200 }), { value: 3, problem: null });
  for (const bad of ["", "2.5", "1e3", "abc", "201", "-1", "0x10"]) {
    assert.notEqual(wholeNumber(bad, { label: "n", min: 0, max: 200 }).problem, null, bad);
  }
  assert.equal(parsePounds("1,200"), 120000);
  assert.equal(parsePounds("£1,200.50"), 120050);
  assert.equal(parsePounds("12000"), 1200000);
  assert.equal(parsePounds("0.5"), 50);
  for (const bad of ["1,2,00", "12,00", "1.234", "01", "-5", "£", "1e3", "0", "abc", "1,200,"]) {
    assert.equal(parsePounds(bad), null, bad);
  }
  assert.match(pounds("-5", { label: "the amount" }).problem ?? "", /negative/);
  assert.match(pounds("1.234", { label: "the amount" }).problem ?? "", /two decimal/);
  assert.equal(pounds("", { label: "x", required: false }).problem, null);
});

test("dates and ranges", () => {
  assert.ok(isDay("2026-02-28"));
  assert.ok(isDay("2028-02-29"));
  for (const bad of ["2026-02-29", "2026-02-30", "2026-13-01", "2026-1-1", "26-01-01", "1999-12-31", "2026-01-01T00:00", ""]) {
    assert.equal(isDay(bad), false, bad);
  }
  assert.deepEqual(rangeProblems("", ""), {});
  assert.deepEqual(rangeProblems("2026-01-10", "2026-01-01").to !== undefined, true);
  assert.ok(rangeProblems("2026-12-10", "", "2026-12-02").from);
  assert.deepEqual(cleanRange({ from: "2026-03-01", to: "2026-01-01" }), { from: "2026-01-01", to: "2026-03-01" });
  assert.deepEqual(cleanRange({ from: "2026-02-30", to: "x' OR 1=1" }), { from: undefined, to: undefined });
});

test("links", () => {
  for (const good of ["https://example.com", "http://example.com/a?b=c", "/millbrook", ""]) {
    assert.equal(linkProblem(good), null, good);
  }
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.com", "example.com", "https://", "https://localhostx", "https://user:pw@example.com", "https://exa mple.com"]) {
    assert.notEqual(linkProblem(bad), null, bad);
  }
  for (const good of ["https://www.youtube.com/watch?v=abc", "https://youtu.be/abc", "https://vimeo.com/123", "https://cdn.example.com/a.mp4"]) {
    assert.equal(videoLinkProblem(good), null, good);
  }
  assert.notEqual(videoLinkProblem("https://example.com/page"), null);
  assert.notEqual(videoLinkProblem("https://notyoutube.com.evil.io/x"), null);
});

test("whole forms", () => {
  const login = checkLogin({ email: " Me@Example.com ", password: "secret" });
  assert.ok(login.ok && login.value.email === "me@example.com");
  const empty = checkLogin({ email: "", password: "" });
  assert.ok(!empty.ok && empty.errors.email && empty.errors.password);

  assert.ok(checkInvite({ email: "a@b.co", name: "" }).ok);
  const badInvite = checkInvite({ email: "nope", name: "R2D2" });
  assert.ok(!badInvite.ok && badInvite.errors.email && badInvite.errors.name);

  assert.ok(checkNewSite({ name: "Millbrook Yards", slug: "millbrook-yards" }).ok);
  const badSite = checkNewSite({ name: "!!", slug: "admin" });
  assert.ok(!badSite.ok && badSite.errors.name && badSite.errors.slug);

  const client = checkClient({
    name: "Riverside Borough Council",
    kind: "council",
    plan: "programme",
    status: "active",
    contactName: "Sam Lee",
    contactEmail: "sam@riverside.gov.uk",
    siteQuota: "6",
    monthlyValue: "850",
    notes: "Line one\nLine two",
  });
  assert.ok(client.ok && client.value.monthlyValue === 85000 && client.value.siteQuota === 6);
  const notProgramme = checkClient({ plan: "monthly", monthlyValue: "garbage" }, ["plan", "monthlyValue"]);
  assert.ok(notProgramme.ok && notProgramme.value.monthlyValue === null);
  const badClient = checkClient({ name: "", kind: "pirate", plan: "free", status: "x", contactEmail: "x", siteQuota: "999" });
  assert.ok(!badClient.ok);
  assert.deepEqual(Object.keys(badClient.errors).filter((k) => badClient.errors[k as keyof typeof badClient.errors]).sort(), ["contactEmail", "kind", "name", "plan", "siteQuota", "status"]);

  assert.ok(checkInvoice({ description: "Ongoing plan, 2 sites", amount: "398", dueInDays: "30" }).ok);
  const badInvoice = checkInvoice({ description: "", amount: "0", dueInDays: "365" });
  assert.ok(!badInvoice.ok && badInvoice.errors.description && badInvoice.errors.amount && badInvoice.errors.dueInDays);
});
