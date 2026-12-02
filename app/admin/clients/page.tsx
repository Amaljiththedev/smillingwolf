import { ClientsTable, type ClientRow } from "@/components/admin/clients-table";
import { NewClient } from "@/components/admin/new-client";
import { PageHeader } from "@/components/admin/ui";
import { invoiceState } from "@/lib/admin/model";
import { listClients, listInvoices, today, adminUsesExampleData } from "@/lib/admin/store";
import { SCREEN } from "@/lib/layout";

export const instant = false;

export default async function AdminClients({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const example = await adminUsesExampleData();
  const [{ new: startNew }, clients, invoices] = await Promise.all([searchParams, listClients(), listInvoices()]);
  const day = await today();
  const rows: ClientRow[] = clients.map((client) => {
    let outstanding = 0;
    let overdue = 0;
    for (const invoice of invoices) {
      if (invoice.clientId !== client.id) continue;
      const state = invoiceState(invoice, day);
      if (state === "sent" || state === "overdue") outstanding += invoice.amount;
      if (state === "overdue") overdue += invoice.amount;
    }
    return { ...client, outstanding, overdue };
  });

  return (
    <main className={SCREEN}>
      <PageHeader
        label="Smiling Wolf admin"
        title="Clients"
        sub="Every council, developer and team using Openplan: their plan, site limit and what they owe."
        example={example}
        actions={<NewClient startOpen={startNew === "1"} />}
      />
      <div className="mt-10">
        <ClientsTable rows={rows} />
      </div>
    </main>
  );
}
