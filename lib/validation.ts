import { parsePounds } from "@/lib/admin/model";
import { slugProblem } from "@/lib/site-address";

/*
  Input rules shared by the browser and the server. Forms run these as people
  type and before sending, so mistakes show next to the field without a round
  trip; the server actions run the very same functions again, because a
  request can always be sent without the form. WordPress checks again last.

  Every check returns the problem in plain words, or null when the value is fine.
*/

export type Problem = string | null;
export type FieldErrors<K extends string> = Partial<Record<K, string>>;
export type Checked<T, K extends string> = { ok: true; value: T } | { ok: false; errors: FieldErrors<K> };

/* ---------- Text ---------- */

/** Control characters other than tab and newline never belong in typed text. */
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\u2028\u2029\uFEFF]/;
/** Markup in a plain text field is almost always a paste accident or an attack. */
const MARKUP_RE = /<\s*\/?\s*[a-z!?][^>]*>/i;

/** Trims, and folds runs of spaces (and, for one-line fields, line breaks) into one space. */
export function tidy(value: unknown, multiline = false): string {
  const text = typeof value === "string" ? value : value == null ? "" : String(value);
  if (multiline) {
    return text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  return text.replace(/\s+/g, " ").trim();
}

type TextRules = { label: string; min?: number; max: number; required?: boolean; multiline?: boolean; markup?: boolean };

/** Length, stray control characters and pasted HTML. `value` should already be tidied. */
export function textProblem(value: string, { label, min = 1, max, required = true, multiline = false, markup = false }: TextRules): Problem {
  if (!value) return required ? `Enter ${label}.` : null;
  if (CONTROL_RE.test(value)) return `${capital(label)} contains hidden characters. Retype it rather than pasting.`;
  if (!multiline && value.includes("\n")) return `${capital(label)} must be on one line.`;
  if (!markup && MARKUP_RE.test(value)) return `${capital(label)} cannot contain HTML tags.`;
  if ([...value].length < min) return `${capital(label)} needs at least ${min} characters.`;
  if ([...value].length > max) return `${capital(label)} must be ${max} characters or fewer (it is ${[...value].length}).`;
  return null;
}

function capital(text: string): string {
  const plain = text.replace(/^(the|a|an|your) /i, "");
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

/* ---------- People ---------- */

export const EMAIL_MAX = 254;

/*
  A practical address check (the HTML spec's own pattern, plus a real
  top-level domain): letters, digits and the usual symbols before the @,
  dot-separated labels after it, no label starting or ending with a hyphen.
*/
const EMAIL_RE =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,63}$/;

/** Lower-cased, trimmed address. */
export function normaliseEmail(value: unknown): string {
  return tidy(value).replace(/\s/g, "").toLowerCase();
}

export function isEmail(value: string): boolean {
  if (value.length > EMAIL_MAX || !EMAIL_RE.test(value)) return false;
  const local = value.slice(0, value.lastIndexOf("@"));
  return local.length <= 64 && !local.startsWith(".") && !local.endsWith(".") && !local.includes("..");
}

export function emailProblem(value: string, { required = true, label = "an email address" } = {}): Problem {
  if (!value) return required ? `Enter ${label}.` : null;
  if (value.includes(" ")) return "An email address cannot contain spaces.";
  if (!value.includes("@")) return "An email address needs an @, like name@council.gov.uk.";
  if (/@.*@/.test(value)) return "An email address has only one @.";
  if (value.length > EMAIL_MAX) return `An email address must be ${EMAIL_MAX} characters or fewer.`;
  if (/\.(con|cmo|coom|co\.k|og|ogr)$/i.test(value)) return "Check the end of the address; it looks mistyped.";
  if (!isEmail(value)) return "Enter an email address like name@council.gov.uk.";
  return null;
}

/** Letters from any alphabet, with spaces, hyphens, apostrophes and full stops between them. */
const PERSON_RE = /^[\p{L}\p{M}](?:[\p{L}\p{M}'’. -]*[\p{L}\p{M}.])?$/u;

export function personNameProblem(value: string, { required = false, label = "a name", max = 80 } = {}): Problem {
  const basic = textProblem(value, { label, max, required });
  if (basic || !value) return basic;
  if (/\d/.test(value)) return `${capital(label)} should not contain numbers.`;
  if (!PERSON_RE.test(value)) return `${capital(label)} can use letters, spaces, hyphens and apostrophes.`;
  return null;
}

/** Names of organisations and sites: must contain a letter or digit, no markup. */
export function titleProblem(value: string, { label, min = 2, max }: { label: string; min?: number; max: number }): Problem {
  const basic = textProblem(value, { label, min, max });
  if (basic) return basic;
  if (!/[\p{L}\p{N}]/u.test(value)) return `${capital(label)} needs at least one letter or number.`;
  return null;
}

/* ---------- Numbers and money ---------- */

/** A whole number typed by a person, within a range. */
export function wholeNumber(value: unknown, { label, min, max }: { label: string; min: number; max: number }): { value: number | null; problem: Problem } {
  const text = tidy(value);
  if (!text) return { value: null, problem: `Enter ${label}.` };
  if (!/^-?\d+$/.test(text)) return { value: null, problem: `${capital(label)} must be a whole number.` };
  const n = Number(text);
  if (n < min || n > max) return { value: null, problem: `${capital(label)} must be from ${min} to ${max}.` };
  return { value: n, problem: null };
}

/** Pounds as typed ("1,200", "£850.50") to pence, with a reason when it cannot be read. */
export function pounds(value: unknown, { label, required = true }: { label: string; required?: boolean }): { value: number | null; problem: Problem } {
  const text = tidy(value);
  if (!text) return { value: null, problem: required ? `Enter ${label}.` : null };
  if (/-/.test(text)) return { value: null, problem: `${capital(label)} cannot be negative.` };
  if (/\.\d{3,}$/.test(text.replace(/[£,\s]/g, ""))) return { value: null, problem: "Use at most two decimal places (pence)." };
  const pence = parsePounds(text);
  if (pence === null) return { value: null, problem: `Enter ${label} in pounds, for example 1,200 or 850.50.` };
  return { value: pence, problem: null };
}

/* ---------- Dates ---------- */

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar day in YYYY-MM-DD form (so 2026-02-30 is not one). */
export function isDay(value: string): boolean {
  const match = DAY_RE.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  if (year < 2000 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** A from-to filter: each end optional, both real days, from not after to, to not after today. */
export function rangeProblems(from: string, to: string, today?: string): FieldErrors<"from" | "to"> {
  const errors: FieldErrors<"from" | "to"> = {};
  if (from && !isDay(from)) errors.from = "Enter a real date.";
  if (to && !isDay(to)) errors.to = "Enter a real date.";
  if (!errors.from && !errors.to && from && to && from > to) errors.to = "The end date must be on or after the start date.";
  if (today && !errors.from && from && from > today) errors.from = "The start date cannot be in the future.";
  return errors;
}

/* ---------- Links ---------- */

/** Http(s) links with a real host, or paths on this site. `javascript:` and friends never pass. */
export function linkProblem(value: string, { required = false, label = "a link" } = {}): Problem {
  if (!value) return required ? `Enter ${label}.` : null;
  if (/\s/.test(value)) return "A link cannot contain spaces.";
  if (value.startsWith("/") && !value.startsWith("//")) return null;
  if (!/^https?:\/\//i.test(value)) {
    return /^[a-z][a-z0-9+.-]*:/i.test(value) ? "Only web links starting with https:// can be used." : "Start the link with https://";
  }
  try {
    const url = new URL(value);
    const host = url.hostname;
    if (!host || (!host.includes(".") && host !== "localhost")) return "That link is missing its website address.";
    if (url.username || url.password) return "Links cannot contain a username or password.";
    if (value.length > 2000) return "That link is too long.";
  } catch {
    return "That is not a complete web link.";
  }
  return null;
}

const VIDEO_HOSTS = /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com)$/i;

/** Video links: YouTube, Vimeo, or a direct .mp4 / .webm file. */
export function videoLinkProblem(value: string): Problem {
  const basic = linkProblem(value);
  if (basic || !value) return basic;
  if (value.startsWith("/")) return /\.(mp4|webm)(\?|#|$)/i.test(value) ? null : "Use a YouTube or Vimeo link, or a link to an .mp4 file.";
  const url = new URL(value);
  if (VIDEO_HOSTS.test(url.hostname) || /\.(mp4|webm)$/i.test(url.pathname)) return null;
  return "Use a YouTube or Vimeo link, or a link to an .mp4 file.";
}

/** Search boxes: tidy, capped, no control characters. Never an error, just cleaned. */
export function cleanSearch(value: string, max = 100): string {
  return tidy(value).replace(CONTROL_RE, "").slice(0, max);
}

/* ---------- Whole forms (one rule set, used by the form and its server action) ---------- */

function result<T, K extends string>(errors: FieldErrors<K>, value: T): Checked<T, K> {
  return Object.values(errors).some(Boolean) ? { ok: false, errors } : { ok: true, value };
}

/** First message, for places that show one line (server action replies). */
export function firstError<K extends string>(errors: FieldErrors<K>): string {
  return Object.values<string | undefined>(errors).find(Boolean) ?? "Check the form and try again.";
}

export function checkLogin(input: { email: unknown; password: unknown }): Checked<{ email: string; password: string }, "email" | "password"> {
  const email = normaliseEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  return result(
    {
      email: emailProblem(email) ?? undefined,
      password: !password ? "Enter your password." : password.length > 4096 ? "That password is too long." : undefined,
    },
    { email, password },
  );
}

export function checkInvite(input: { email: unknown; name: unknown }): Checked<{ email: string; name: string }, "email" | "name"> {
  const email = normaliseEmail(input.email);
  const name = tidy(input.name);
  return result({ email: emailProblem(email) ?? undefined, name: personNameProblem(name) ?? undefined }, { email, name });
}

export function checkNewSite(input: { name: unknown; slug: unknown }): Checked<{ name: string; slug: string }, "name" | "slug"> {
  const name = tidy(input.name);
  const slug = tidy(input.slug).toLowerCase();
  return result(
    {
      name: titleProblem(name, { label: "the site name", max: 80 }) ?? undefined,
      slug: !slug ? "Enter a web address." : (slugProblem(slug) ?? undefined),
    },
    { name, slug },
  );
}

export const CLIENT_KINDS = ["council", "developer", "housing", "consultancy", "other"] as const;
export const CLIENT_STATUSES = ["trial", "active", "past_due", "paused", "closed"] as const;
export const PLAN_KEYS = ["trial", "single", "monthly", "programme"] as const;
export const QUOTA_MAX = 200;
export const NOTES_MAX = 2000;

type ClientField = "name" | "kind" | "plan" | "status" | "contactName" | "contactEmail" | "siteQuota" | "monthlyValue" | "notes" | "paidUntil";

export type ClientInputValues = {
  name?: unknown;
  kind?: unknown;
  plan?: unknown;
  status?: unknown;
  contactName?: unknown;
  contactEmail?: unknown;
  siteQuota?: unknown;
  monthlyValue?: unknown;
  notes?: unknown;
  paidUntil?: unknown;
};

export type CheckedClient = {
  name: string;
  kind: (typeof CLIENT_KINDS)[number];
  plan: (typeof PLAN_KEYS)[number];
  status: (typeof CLIENT_STATUSES)[number];
  contactName: string;
  contactEmail: string;
  siteQuota: number;
  monthlyValue: number | null;
  notes: string;
  paidUntil: string | null;
};

const oneOf = <T extends string>(list: readonly T[], value: unknown): value is T => typeof value === "string" && (list as readonly string[]).includes(value);

/**
 * A client's details. `only` limits the check to the fields being changed
 * (the settings form sends all of them; an API caller may send a few).
 */
export function checkClient(input: ClientInputValues, only?: readonly ClientField[]): Checked<Partial<CheckedClient>, ClientField> {
  const wants = (field: ClientField) => !only || only.includes(field);
  const errors: FieldErrors<ClientField> = {};
  const value: Partial<CheckedClient> = {};

  if (wants("name")) {
    value.name = tidy(input.name);
    errors.name = titleProblem(value.name, { label: "the client's name", max: 120 }) ?? undefined;
  }
  if (wants("kind")) {
    if (oneOf(CLIENT_KINDS, input.kind)) value.kind = input.kind;
    else errors.kind = "Choose the type of client.";
  }
  if (wants("plan")) {
    if (oneOf(PLAN_KEYS, input.plan)) value.plan = input.plan;
    else errors.plan = "Choose a plan.";
  }
  if (wants("status")) {
    if (oneOf(CLIENT_STATUSES, input.status)) value.status = input.status;
    else errors.status = "Choose a status.";
  }
  if (wants("contactName")) {
    value.contactName = tidy(input.contactName);
    errors.contactName = personNameProblem(value.contactName, { label: "the contact's name", max: 120 }) ?? undefined;
  }
  if (wants("contactEmail")) {
    value.contactEmail = normaliseEmail(input.contactEmail);
    errors.contactEmail = emailProblem(value.contactEmail, { label: "the contact's email address" }) ?? undefined;
  }
  if (wants("siteQuota")) {
    const n = wholeNumber(input.siteQuota, { label: "the site limit", min: 0, max: QUOTA_MAX });
    if (n.problem) errors.siteQuota = n.problem;
    else value.siteQuota = n.value ?? 0;
  }
  if (wants("monthlyValue")) {
    /* Only programmes carry an agreed monthly value; for other plans it is cleared. */
    const plan = value.plan ?? input.plan;
    if (plan === "programme") {
      const money = pounds(input.monthlyValue, { label: "the monthly value", required: false });
      if (money.problem) errors.monthlyValue = money.problem;
      else value.monthlyValue = money.value;
    } else {
      value.monthlyValue = null;
    }
  }
  if (wants("paidUntil")) {
    /* One-off sites only: the last day the hosting is paid for. */
    const plan = value.plan ?? input.plan;
    const day = tidy(input.paidUntil);
    if (plan !== "single") value.paidUntil = null;
    else if (!day) value.paidUntil = null;
    else if (!isDay(day)) errors.paidUntil = "Enter a real date.";
    else value.paidUntil = day;
  }
  if (wants("notes")) {
    value.notes = tidy(input.notes, true);
    errors.notes = textProblem(value.notes, { label: "the notes", max: NOTES_MAX, required: false, multiline: true }) ?? undefined;
  }
  return result(errors, value);
}

export const DESCRIPTION_MAX = 200;
export const TERMS_MAX_DAYS = 120;

export function checkInvoice(input: { description: unknown; amount: unknown; dueInDays: unknown }): Checked<
  { description: string; amount: number; dueInDays: number },
  "description" | "amount" | "dueInDays"
> {
  const description = tidy(input.description);
  const amount = pounds(input.amount, { label: "the amount" });
  const days = wholeNumber(input.dueInDays, { label: "the payment terms in days", min: 0, max: TERMS_MAX_DAYS });
  return result(
    {
      description: titleProblem(description, { label: "what the invoice is for", max: DESCRIPTION_MAX }) ?? undefined,
      amount: amount.problem ?? undefined,
      dueInDays: days.problem ?? undefined,
    },
    { description, amount: amount.value ?? 0, dueInDays: days.value ?? 0 },
  );
}
