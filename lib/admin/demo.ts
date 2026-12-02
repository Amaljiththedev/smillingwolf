import { PAYMENT_TERMS_DAYS, PRICES, SINGLE_LIVE_DAYS, TRIAL_DAYS, addDays, type Client, type Invoice } from "./model";

/*
  Example clients and invoices for the demo copy (no WordPress). Every name,
  person and amount is invented; the plans and prices are the real ones. Dates
  are built from today, so trials, due dates and overdue invoices always look
  current. Sites point at the app's three example sites.
*/

let counter = 0;
function invoiceFor(clientId: string, description: string, amount: number, issuedAt: string, paid: boolean): Invoice {
  counter += 1;
  const dueAt = addDays(issuedAt, PAYMENT_TERMS_DAYS);
  return {
    id: `inv-demo-${counter}`,
    clientId,
    number: `SW-${issuedAt.slice(0, 4)}-${String(counter).padStart(4, "0")}`,
    description,
    amount,
    status: paid ? "paid" : "sent",
    issuedAt,
    dueAt,
    paidAt: paid ? addDays(issuedAt, 12) : null,
  };
}

export function demoData(today: string): { clients: Client[]; invoices: Invoice[] } {
  counter = 0;
  const monthsAgo = (n: number) => {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - n, 1);
    return date.toISOString().slice(0, 10);
  };

  const clients: Client[] = [
    {
      id: "client-market-hill",
      name: "Market Hill Partnership",
      kind: "council",
      contactName: "Priya Example",
      contactEmail: "priya@markethill.example",
      plan: "monthly",
      status: "active",
      siteQuota: 3,
      sites: ["market-hill"],
      monthlyValue: null,
      createdAt: monthsAgo(9),
      trialEndsAt: null,
      notes: "Town centre masterplan. Second phase expected in the spring.",
    },
    {
      id: "client-millbrook",
      name: "Millbrook Developments",
      kind: "developer",
      contactName: "Tom Example",
      contactEmail: "tom@millbrook.example",
      plan: "single",
      status: "active",
      paidUntil: addDays(monthsAgo(4), SINGLE_LIVE_DAYS),
      siteQuota: 1,
      sites: ["millbrook-yards"],
      monthlyValue: null,
      createdAt: monthsAgo(4),
      trialEndsAt: null,
      notes: "",
    },
    {
      id: "client-station-quarter",
      name: "Station Quarter LLP",
      kind: "developer",
      contactName: "Ade Example",
      contactEmail: "ade@stationquarter.example",
      plan: "programme",
      status: "active",
      siteQuota: 5,
      sites: ["station-quarter"],
      monthlyValue: 85_000,
      createdAt: monthsAgo(7),
      trialEndsAt: null,
      notes: "Programme price agreed at £850 a month, invoiced quarterly.",
    },
    {
      id: "client-northgate",
      name: "Northgate Homes",
      kind: "housing",
      contactName: "Sam Example",
      contactEmail: "sam@northgate.example",
      plan: "trial",
      status: "trial",
      siteQuota: 1,
      sites: [],
      monthlyValue: null,
      createdAt: addDays(today, -(TRIAL_DAYS - 2)),
      trialEndsAt: addDays(today, 2),
      notes: "",
    },
    {
      id: "client-riverside",
      name: "Riverside Borough Council",
      kind: "council",
      contactName: "Jo Example",
      contactEmail: "jo@riverside.example",
      plan: "monthly",
      status: "past_due",
      graceFrom: addDays(today, -12),
      siteQuota: 2,
      sites: [],
      monthlyValue: null,
      createdAt: monthsAgo(5),
      trialEndsAt: null,
      notes: "Card expired; chased by email.",
    },
    {
      id: "client-old-wharf",
      name: "Old Wharf Estates",
      kind: "developer",
      contactName: "Lee Example",
      contactEmail: "lee@oldwharf.example",
      plan: "single",
      status: "closed",
      siteQuota: 1,
      sites: [],
      monthlyValue: null,
      createdAt: monthsAgo(11),
      trialEndsAt: null,
      notes: "Consultation finished; data exported for the client.",
    },
  ];

  const invoices: Invoice[] = [];
  /* Market Hill: £199 a month for one site, paid for eight months, this month's sent. */
  for (let n = 8; n >= 1; n--) invoices.push(invoiceFor("client-market-hill", "Ongoing plan, 1 site", PRICES.monthlyPerSite, monthsAgo(n), true));
  invoices.push(invoiceFor("client-market-hill", "Ongoing plan, 1 site", PRICES.monthlyPerSite, monthsAgo(0), false));
  /* Millbrook: one-off. */
  invoices.push(invoiceFor("client-millbrook", "Single consultation, Millbrook Yards", PRICES.singleOneOff, monthsAgo(4), true));
  /* Station Quarter: quarterly £2,550; the latest is overdue. */
  invoices.push(invoiceFor("client-station-quarter", "Programme, quarter 1", 255_000, monthsAgo(7), true));
  invoices.push(invoiceFor("client-station-quarter", "Programme, quarter 2", 255_000, monthsAgo(4), true));
  invoices.push(invoiceFor("client-station-quarter", "Programme, quarter 3", 255_000, monthsAgo(2), false));
  /* Riverside: paid twice, then an overdue month. */
  invoices.push(invoiceFor("client-riverside", "Ongoing plan, 2 sites", 2 * PRICES.monthlyPerSite, monthsAgo(4), true));
  invoices.push(invoiceFor("client-riverside", "Ongoing plan, 2 sites", 2 * PRICES.monthlyPerSite, monthsAgo(3), true));
  invoices.push(invoiceFor("client-riverside", "Ongoing plan, 2 sites", 2 * PRICES.monthlyPerSite, monthsAgo(2), false));
  /* Old Wharf: one-off, long paid. */
  invoices.push(invoiceFor("client-old-wharf", "Single consultation", PRICES.singleOneOff, monthsAgo(11), true));

  return { clients, invoices };
}
