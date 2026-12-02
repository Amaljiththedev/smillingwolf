import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { ClientSettings } from "@/components/admin/client-settings";
import { Invoices } from "@/components/admin/invoices";
import { Empty, Panel, Stat, StatusChip, formatDay } from "@/components/admin/ui";
import { getSession } from "@/lib/auth";
import { KIND_LABELS, PLANS, PRICES, daysBetween, formatPence, invoiceState } from "@/lib/admin/model";
import { getClient, listInvoices, today } from "@/lib/admin/store";
import { SCREEN } from "@/lib/layout";
import { listSites } from "@/lib/site-directory";
import { isDemo } from "@/lib/wordpress";

export const instant = false;

export default async function AdminClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session?.admin) notFound();
  const [client, invoices, { sites }] = await Promise.all([getClient(id), listInvoices(), listSites(session)]);
  if (!client) notFound();

  const day = await today();
  const own = invoices.filter((invoice) => invoice.clientId === client.id);
  const paid = own.filter((invoice) => invoice.status === "paid").reduce((sum, invoice) => sum + invoice.amount, 0);
  const unpaid = own.filter((invoice) => ["sent", "overdue"].includes(invoiceState(invoice, day))).reduce((sum, invoice) => sum + invoice.amount, 0);
  const siteById = new Map(sites.map((site) => [site.id, site]));
  const trialLeft = client.trialEndsAt ? daysBetween(day, client.trialEndsAt) : null;

  /* A sensible next invoice for the plan, editable before it is added. */
  const billedSites = Math.max(client.sites.length, 1);
  const suggestion =
    client.plan === "monthly"
      ? { description: `Ongoing plan, ${billedSites} ${billedSites === 1 ? "site" : "sites"}`, amount: String((PRICES.monthlyPerSite * billedSites) / 100) }
      : client.plan === "single"
        ? { description: "Single consultation", amount: String(PRICES.singleOneOff / 100) }
        : client.plan === "programme"
          ? { description: "Programme", amount: client.monthlyValue ? String(client.monthlyValue / 100) : "" }
          : { description: "", amount: "" };

  return (
    <main className={SCREEN}>
      <Link href="/admin/clients" className="inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[0.88rem] text-ink/60 hover:bg-paper hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden="true" />
        All clients
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip status={client.status} />
            <span className="text-[0.88rem] text-ink/55">
              {KIND_LABELS[client.kind]} · client since {formatDay(client.createdAt)}
            </span>
            {isDemo() && <span className="inline-flex h-6 items-center rounded-lg border border-ink/10 px-2 text-[0.75rem] text-ink/55">Example data</span>}
          </div>
          <h1 className="mt-3 text-balance text-[clamp(2.4rem,4.5vw,3.8rem)] leading-[1] text-ink">{client.name}</h1>
          <p className="mt-3 text-[0.95rem] text-ink/60">
            {client.contactName ? `${client.contactName} · ` : ""}
            {client.contactEmail}
          </p>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat strong label="Plan" value={PLANS[client.plan].label} sub={client.plan === "programme" && client.monthlyValue ? `${formatPence(client.monthlyValue)} a month agreed` : PLANS[client.plan].price} />
        <Stat label="Sites" value={`${client.sites.length} of ${client.siteQuota}`} sub={client.sites.length >= client.siteQuota ? "At the limit" : `${client.siteQuota - client.sites.length} more allowed`} />
        <Stat label="Paid so far" value={formatPence(paid)} sub={`${own.filter((i) => i.status === "paid").length} paid ${own.filter((i) => i.status === "paid").length === 1 ? "invoice" : "invoices"}`} />
        <Stat
          label={client.status === "trial" ? "Trial" : "Unpaid"}
          value={client.status === "trial" && trialLeft !== null ? (trialLeft < 0 ? "Ended" : `${trialLeft} ${trialLeft === 1 ? "day" : "days"}`) : formatPence(unpaid)}
          sub={client.status === "trial" ? `Ends ${formatDay(client.trialEndsAt)}` : unpaid ? "Sent and not yet paid" : "Nothing owed"}
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Plan and contact">
          <ClientSettings client={client} />
        </Panel>

        <Panel title="Sites" action={<span className="text-[0.85rem] text-ink/50">{client.sites.length} of {client.siteQuota}</span>}>
          {client.sites.length === 0 ? (
            <Empty>No consultation sites yet. New sites created for this client will appear here.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {client.sites.map((slug) => {
                const site = siteById.get(slug);
                return (
                  <li key={slug} className="flex items-center gap-3 rounded-xl bg-white px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.95rem] text-ink">{site?.name ?? slug}</span>
                      <span className="block truncate text-[0.8rem] text-ink/50">{site?.domain ?? "Not found in WordPress"}</span>
                    </span>
                    {site && (
                      <span className={site.status === "live" ? "rounded-lg bg-ink px-2 py-0.5 text-[0.75rem] text-white" : "rounded-lg bg-paper px-2 py-0.5 text-[0.75rem] text-ink/60"}>
                        {site.status === "live" ? "Live" : "Draft"}
                      </span>
                    )}
                    {site && (
                      <Link href={`/builder/${site.id}`} className="inline-flex h-9 items-center gap-1 rounded-xl bg-paper px-3 text-[0.82rem] text-ink hover:bg-[#ece6e1]">
                        Open
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Invoices" className="mt-3" action={<span className="text-[0.85rem] text-ink/50">Amounts before VAT</span>}>
        <Invoices clientId={client.id} invoices={own} today={day} suggestion={suggestion} />
      </Panel>
    </main>
  );
}
