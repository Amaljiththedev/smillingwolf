import Link from "next/link";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { Empty, InvoiceChip, PageHeader, Panel, Stat, formatDay } from "@/components/admin/ui";
import { BarRow } from "@/components/dashboard/charts";
import {
  PLANS,
  collectedByMonth,
  collectedByPlan,
  formatPence,
  invoiceState,
  monthlyRecurring,
  revenueTotals,
  type PlanKey,
} from "@/lib/admin/model";
import { listClients, listInvoices, today, adminUsesExampleData } from "@/lib/admin/store";
import { SCREEN } from "@/lib/layout";

export const instant = false;

/* Money in, money owed, and where it comes from. Amounts are before VAT. */
export default async function AdminRevenue() {
  const example = await adminUsesExampleData();
  const [clients, invoices] = await Promise.all([listClients(), listInvoices()]);
  const day = await today();
  const totals = revenueTotals(invoices, day);
  const mrr = monthlyRecurring(clients);
  const months = collectedByMonth(invoices, day);
  const byPlan = collectedByPlan(clients, invoices, day);
  const planMax = Math.max(1, ...Object.values(byPlan));
  const names = new Map(clients.map((c) => [c.id, c.name]));
  const all = [...invoices].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

  return (
    <main className={SCREEN}>
      <PageHeader
        label="Smiling Wolf admin"
        title="Revenue"
        sub="From the invoices the team records. There are no card payments yet, so money counts as received when an invoice is marked paid. Amounts are before VAT."
        example={example}
      />

      <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat strong label="Recurring each month" value={formatPence(mrr)} sub={`${formatPence(mrr * 12)} a year at this rate`} />
        <Stat label="Collected this year" value={formatPence(totals.collectedThisYear)} sub={`Since 1 January ${day.slice(0, 4)}`} />
        <Stat label="Unpaid" value={formatPence(totals.outstanding)} sub="Sent, not yet paid" />
        <Stat label="Overdue" value={formatPence(totals.overdue)} sub={totals.overdueCount ? `${totals.overdueCount} ${totals.overdueCount === 1 ? "invoice" : "invoices"} past due` : "None"} />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <RevenueChart months={months} />
        <Panel title="This year by plan">
          <ul>
            {(Object.keys(PLANS) as PlanKey[])
              .filter((plan) => plan !== "trial")
              .map((plan, i) => (
                <BarRow key={plan} index={i} label={PLANS[plan].label} value={byPlan[plan]} max={planMax} note={formatPence(byPlan[plan])} />
              ))}
          </ul>
          <p className="mt-4 text-[0.82rem] text-ink/50">Grouped by each client&apos;s current plan.</p>
        </Panel>
      </div>

      <Panel title="All invoices" className="mt-3" action={<span className="text-[0.85rem] text-ink/50">{all.length} in total</span>}>
        {all.length === 0 ? (
          <Empty>No invoices yet. Add one from a client&apos;s page.</Empty>
        ) : (
          <div className="overflow-x-auto rounded-xl bg-white">
            <table className="w-full min-w-[46rem] border-collapse text-[0.9rem]">
              <thead>
                <tr className="text-left text-[0.8rem] text-ink/55">
                  <th className="px-4 py-3 font-normal">Invoice</th>
                  <th className="px-3 py-3 font-normal">Client</th>
                  <th className="px-3 py-3 font-normal">Issued</th>
                  <th className="px-3 py-3 font-normal">Due or paid</th>
                  <th className="px-3 py-3 font-normal">Status</th>
                  <th className="px-4 py-3 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody>
                {all.map((invoice) => {
                  const state = invoiceState(invoice, day);
                  return (
                    <tr key={invoice.id} className="border-t border-ink/[0.07]">
                      <td className="px-4 py-3">
                        <span className="block text-ink">{invoice.number}</span>
                        <span className="block text-[0.8rem] text-ink/50">{invoice.description}</span>
                      </td>
                      <td className="px-3 py-3">
                        <Link href={`/admin/clients/${invoice.clientId}`} className="text-ink hover:underline">
                          {names.get(invoice.clientId) ?? "Unknown client"}
                        </Link>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-ink/70">{formatDay(invoice.issuedAt)}</td>
                      <td className="px-3 py-3 tabular-nums text-ink/70">{state === "paid" ? formatDay(invoice.paidAt) : state === "void" ? "–" : formatDay(invoice.dueAt)}</td>
                      <td className="px-3 py-3"><InvoiceChip state={state} /></td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink">{formatPence(invoice.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </main>
  );
}
