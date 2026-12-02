import type { ClientStatus, InvoiceState, PlanKey } from "@/lib/admin/model";
import { PLANS, STATUS_LABELS } from "@/lib/admin/model";
import { cn } from "@/lib/utils";

/* Small pieces shared by the admin screens. Server components: no state. */

export function formatDay(day: string | null | undefined): string {
  if (!day) return "";
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function PageHeader({
  label,
  title,
  sub,
  actions,
  example,
}: {
  label: string;
  title: string;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  /** Demo copy: a quiet note that the clients and amounts are examples. */
  example?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-8 items-center rounded-lg bg-paper px-3 text-[0.8rem] text-ink">{label}</span>
          {example && <span className="inline-flex h-8 items-center rounded-lg border border-ink/10 px-3 text-[0.8rem] text-ink/55">Example data</span>}
        </div>
        <h1 className="mt-4 text-balance text-[clamp(2.6rem,5vw,4.2rem)] leading-[1] text-ink">{title}</h1>
        {sub && <p className="mt-4 max-w-[42rem] text-[1rem] leading-[1.6] text-ink/60">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, strong = false }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className={cn("flex min-h-[8.5rem] flex-col justify-between gap-4 rounded-[1.5rem] p-5 md:p-6", strong ? "bg-ink text-white" : "bg-paper text-ink")}>
      <p className={cn("text-[0.88rem]", strong ? "text-white/70" : "text-ink/60")}>{label}</p>
      <div>
        <p className="font-serif text-[clamp(2.2rem,3.6vw,3rem)] leading-none tracking-[-0.035em] tabular-nums">{value}</p>
        {sub && <p className={cn("mt-2 text-[0.82rem]", strong ? "text-white/60" : "text-ink/50")}>{sub}</p>}
      </div>
    </div>
  );
}

export function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-[1.5rem] bg-paper p-5 md:p-6", className)}>
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-serif text-[1.65rem] font-normal leading-none tracking-[-0.03em] text-ink">{title}</h2>
        {action}
      </header>
      <div className="mt-5 min-w-0 flex-1">{children}</div>
    </section>
  );
}

const STATUS_TONE: Record<ClientStatus, string> = {
  trial: "bg-[#bfe9ff] text-ink",
  active: "bg-[#edffc0] text-ink",
  past_due: "bg-[#ff8c88] text-ink",
  paused: "bg-[#e5ca65] text-ink",
  closed: "bg-ink/10 text-ink/60",
};

export function StatusChip({ status }: { status: ClientStatus }) {
  return <span className={cn("inline-flex h-6 items-center rounded-lg px-2 text-[0.75rem] whitespace-nowrap", STATUS_TONE[status])}>{STATUS_LABELS[status]}</span>;
}

export function PlanLabel({ plan }: { plan: PlanKey }) {
  return <span className="whitespace-nowrap">{PLANS[plan].label}</span>;
}

const INVOICE_LABEL: Record<InvoiceState, string> = { draft: "Draft", sent: "Sent", overdue: "Overdue", paid: "Paid", void: "Cancelled" };
const INVOICE_TONE: Record<InvoiceState, string> = {
  draft: "border border-ink/15 text-ink/60",
  sent: "bg-[#bfe9ff] text-ink",
  overdue: "bg-[#ff8c88] text-ink",
  paid: "bg-[#edffc0] text-ink",
  void: "bg-ink/10 text-ink/50 line-through",
};

export function InvoiceChip({ state }: { state: InvoiceState }) {
  return <span className={cn("inline-flex h-6 items-center rounded-lg px-2 text-[0.75rem] whitespace-nowrap", INVOICE_TONE[state])}>{INVOICE_LABEL[state]}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-white/70 px-5 py-8 text-center text-[0.92rem] text-ink/50">{children}</p>;
}
