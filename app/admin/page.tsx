import Link from "next/link";
import { ArrowRight, CircleAlert, TriangleAlert } from "lucide-react";
import { Empty, InvoiceChip, PageHeader, Panel, Stat, formatDay } from "@/components/admin/ui";
import { formatPence, invoiceState, monthlyRecurring, needsAttention, revenueTotals } from "@/lib/admin/model";
import { listClients, listInvoices, today, adminUsesExampleData } from "@/lib/admin/store";
import { SCREEN } from "@/lib/layout";
import { cn } from "@/lib/utils";

export const instant = false;

/* The admin's front page: the money, the clients, and what needs doing today. */
export default async function AdminOverview() {
  const example = await adminUsesExampleData();
  const [clients, invoices] = await Promise.all([listClients(), listInvoices()]);
  const day = await today();
  const totals = revenueTotals(invoices, day);
  const mrr = monthlyRecurring(clients);
  const open = clients.filter((c) => c.status !== "closed");
  const active = clients.filter((c) => c.status === "active" || c.status === "past_due");
  const trials = clients.filter((c) => c.status === "trial");
  const liveSites = active.reduce((sum, c) => sum + c.sites.length, 0);
  const attention = needsAttention(clients, invoices, day);
  const byId = new Map(clients.map((c) => [c.id, c]));
  const recent = [...invoices].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)).slice(0, 6);

  return (
    <main className={SCREEN}>
      <PageHeader
        label="Smiling Wolf admin"
        title="Overview"
        sub={`Today is ${formatDay(day)}. Clients, money and anything that needs the team's attention.`}
        example={example}
        actions={
          <Link href="/admin/clients?new=1" className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-[0.92rem] text-white transition-colors hover:bg-[#2c322c]">
            Add a client
          </Link>
        }
      />

      <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat strong label="Recurring each month" value={formatPence(mrr)} sub="Ongoing plans and programmes" />
        <Stat label="Collected this year" value={formatPence(totals.collectedThisYear)} sub={`Since 1 January ${day.slice(0, 4)}`} />
        <Stat
          label="Unpaid"
          value={formatPence(totals.outstanding)}
          sub={totals.overdueCount ? `${formatPence(totals.overdue)} overdue on ${totals.overdueCount} ${totals.overdueCount === 1 ? "invoice" : "invoices"}` : "Nothing overdue"}
        />
        <Stat label="Clients" value={String(active.length)} sub={`${trials.length} on trial · ${liveSites} live ${liveSites === 1 ? "site" : "sites"} · ${open.length} open`} />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Panel title="Needs attention" action={<span className="text-[0.85rem] text-ink/50">{attention.length ? `${attention.length} to look at` : "All clear"}</span>}>
          {attention.length === 0 ? (
            <Empty>Nothing needs attention today.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {attention.map((item, i) => {
                const client = byId.get(item.clientId);
                if (!client) return null;
                const Icon = item.tone === "critical" ? CircleAlert : TriangleAlert;
                return (
                  <li key={`${item.clientId}-${i}`}>
                    <Link
                      href={`/admin/clients/${client.id}`}
                      className="group flex items-center gap-3 rounded-xl bg-white px-4 py-3 transition-shadow hover:shadow-[0_14px_28px_-18px_rgba(19,23,19,0.45)]"
                    >
                      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", item.tone === "critical" ? "bg-[#ff8c88]" : "bg-[#e5ca65]")}>
                        <Icon className="size-4" aria-hidden="true" />
                        <span className="sr-only">{item.tone === "critical" ? "Urgent:" : "Soon:"}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.95rem] text-ink">{client.name}</span>
                        <span className="block text-[0.84rem] text-ink/60">{item.reason}</span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-ink/30 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Latest invoices" action={<Link href="/admin/revenue" className="text-[0.85rem] text-ink/60 underline-offset-4 hover:text-ink hover:underline">All revenue</Link>}>
          {recent.length === 0 ? (
            <Empty>No invoices yet.</Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-ink/[0.07] rounded-xl bg-white px-4">
              {recent.map((invoice) => (
                <li key={invoice.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <Link href={`/admin/clients/${invoice.clientId}`} className="block truncate text-[0.92rem] text-ink hover:underline">
                      {byId.get(invoice.clientId)?.name ?? "Unknown client"}
                    </Link>
                    <span className="block truncate text-[0.8rem] text-ink/50">
                      {invoice.number} · {formatDay(invoice.issuedAt)}
                    </span>
                  </span>
                  <InvoiceChip state={invoiceState(invoice, day)} />
                  <span className="w-20 text-right text-[0.92rem] tabular-nums text-ink">{formatPence(invoice.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </main>
  );
}
