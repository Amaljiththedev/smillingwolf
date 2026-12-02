"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { InvoiceChip, StatusChip } from "./ui";
import { KIND_LABELS, PLANS, PRICES, STATUS_LABELS, formatPence, type Client, type ClientStatus } from "@/lib/admin/model";
import { cn } from "@/lib/utils";
import { cleanSearch } from "@/lib/validation";

export type ClientRow = Client & { outstanding: number; overdue: number };

const FILTERS: ("all" | ClientStatus)[] = ["all", "active", "trial", "past_due", "paused", "closed"];

function monthly(client: Client): number {
  if (client.status !== "active" && client.status !== "past_due") return 0;
  if (client.plan === "monthly") return PRICES.monthlyPerSite * client.sites.length;
  if (client.plan === "programme") return client.monthlyValue ?? 0;
  return 0;
}

/* Every client, with a status filter and a search box. Rows open the client. */
export function ClientsTable({ rows }: { rows: ClientRow[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [query, setQuery] = useState("");
  const counts = useMemo(() => {
    const out: Record<string, number> = { all: rows.length };
    for (const row of rows) out[row.status] = (out[row.status] ?? 0) + 1;
    return out;
  }, [rows]);
  const needle = cleanSearch(query).toLowerCase();
  const shown = rows.filter(
    (row) =>
      (filter === "all" || row.status === filter) &&
      (!needle || row.name.toLowerCase().includes(needle) || row.contactEmail.includes(needle) || row.contactName.toLowerCase().includes(needle)),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-0.5 rounded-xl bg-paper p-1">
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-[0.85rem] transition-colors",
                filter === key ? "bg-ink text-white" : "text-ink/60 hover:text-ink",
              )}
            >
              {key === "all" ? "All" : STATUS_LABELS[key]}
              <span className={cn("ml-1.5 tabular-nums", filter === key ? "text-white/60" : "text-ink/40")}>{counts[key] ?? 0}</span>
            </button>
          ))}
        </div>
        <label className="relative min-w-[14rem] flex-1">
          <span className="sr-only">Search clients</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink/40" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name or contact"
            maxLength={100}
            className="h-11 w-full rounded-xl bg-paper pl-10 pr-3 text-[0.9rem] text-ink placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-ink/15"
          />
        </label>
      </div>

      <div className="overflow-x-auto rounded-[1.5rem] bg-paper">
        <table className="w-full min-w-[56rem] border-collapse text-[0.9rem]">
          <thead>
            <tr className="text-left text-[0.8rem] text-ink/55">
              <th className="px-5 py-4 font-normal">Client</th>
              <th className="px-3 py-4 font-normal">Plan</th>
              <th className="px-3 py-4 font-normal">Status</th>
              <th className="px-3 py-4 text-right font-normal">Sites</th>
              <th className="px-3 py-4 text-right font-normal">Per month</th>
              <th className="px-5 py-4 text-right font-normal">Unpaid</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id} className="border-t border-ink/[0.07] transition-colors hover:bg-white/70">
                <td className="px-5 py-3.5">
                  <Link href={`/admin/clients/${row.id}`} className="block font-medium text-ink hover:underline">
                    {row.name}
                  </Link>
                  <span className="text-[0.8rem] text-ink/50">
                    {KIND_LABELS[row.kind]} · {row.contactEmail}
                  </span>
                </td>
                <td className="px-3 py-3.5 text-ink/80">{PLANS[row.plan].label}</td>
                <td className="px-3 py-3.5"><StatusChip status={row.status} /></td>
                <td className="px-3 py-3.5 text-right tabular-nums text-ink/80">
                  {row.sites.length} of {row.siteQuota}
                </td>
                <td className="px-3 py-3.5 text-right tabular-nums text-ink/80">{monthly(row) ? formatPence(monthly(row)) : "–"}</td>
                <td className="px-5 py-3.5 text-right">
                  {row.outstanding ? (
                    <span className="inline-flex items-center justify-end gap-2 tabular-nums">
                      {row.overdue > 0 && <InvoiceChip state="overdue" />}
                      {formatPence(row.outstanding)}
                    </span>
                  ) : (
                    <span className="text-ink/40">–</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="border-t border-ink/[0.07] px-5 py-10 text-center text-ink/50">No clients match.</p>}
      </div>
    </div>
  );
}
