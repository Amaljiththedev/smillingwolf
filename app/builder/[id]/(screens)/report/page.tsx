import { Download, FileSpreadsheet } from "lucide-react";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/dashboard/print-button";
import { WordPressNotice } from "@/components/dashboard/wordpress-notice";
import { DOWNLOADS, cleanRange, hasAnswers, secondTile, type DashboardData, type Range } from "@/lib/consultation";
import { requireSite } from "@/lib/site-access";
import { SCREEN } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { WordPressError, getDashboard, isDemo } from "@/lib/wordpress";

export const instant = false;

/*
  A plain, printable summary of the results, for sharing with a council or a
  project team. Print or save as PDF from the browser.
*/

const fmt = new Intl.NumberFormat("en-GB");

function day(d?: string) {
  return d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
}

export default async function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { id } = await params;
  const { site } = await requireSite(id, `/builder/${id}/report`);

  if (!site.wordpress) notFound();

  const range = cleanRange(await searchParams);
  let data: DashboardData | undefined;
  let error: string | null = null;
  try {
    data = await getDashboard(site.wordpress, range);
  } catch (e) {
    error = e instanceof WordPressError ? e.message : "Could not load the results.";
  }

  return (
    <>
      <main className="min-h-[calc(100svh-3.5rem)] bg-white print:bg-white">
        {data ? <Report data={data} range={range} siteId={site.id} example={isDemo()} /> : <WordPressNotice message={error ?? ""} />}
      </main>
    </>
  );
}

/* Cards on screen; plain white blocks with a hairline when printed. */
const CARD = "rounded-[1.5rem] bg-paper p-6 md:p-7 print:rounded-none print:border-t print:border-ink/20 print:bg-white print:px-0";

function Report({ data, range, siteId, example }: { data: DashboardData; range: Range; siteId: string; example: boolean }) {
  const s = data.summary;
  const period =
    range.from || range.to
      ? `${range.from ? day(range.from) : "The start"} to ${range.to ? day(range.to) : "today"}`
      : "All responses so far";
  const second = secondTile(data);
  const tiles: [string, number | string][] = [
    ["Responses", s.responses],
    [second.label, second.suffix ? `${second.value}${second.suffix}` : second.value],
    ["Comments", s.comments],
    ["Quick reactions", s.reactions],
  ];
  if (s.signups !== null) tiles.push(["Signed up for updates", s.signups]);

  return (
    <article className={cn(SCREEN, "text-ink print:max-w-none print:p-0")}>
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <span className="inline-flex h-8 items-center rounded-lg bg-paper px-3 text-[0.8rem] text-ink print:bg-white print:px-0">
            Consultation report
          </span>
          <h1 className="mt-4 text-[clamp(2.6rem,5vw,4.2rem)] leading-[1] text-ink">{data.site.name}</h1>
          <p className="mt-4 text-[1rem] text-ink/60">
            {period}. Prepared {day(new Date().toISOString().slice(0, 10))}.
          </p>
        </div>
        <PrintButton />
      </header>

      {/* Headline numbers */}
      <section
        aria-label="Headline numbers"
        className="mt-10 grid grid-cols-2 gap-3 md:auto-cols-fr md:grid-flow-col md:grid-cols-none print:auto-cols-fr print:grid-flow-col print:grid-cols-none"
      >
        {tiles.map(([label, value], i) => (
          <div
            key={label}
            className={cn(
              "flex min-h-[8.5rem] flex-col justify-between rounded-[1.5rem] p-5 md:p-6 print:min-h-0 print:rounded-none print:border print:border-ink/20 print:bg-white print:text-ink",
              i === 0 ? "bg-ink text-white" : "bg-paper text-ink",
            )}
          >
            <p className={cn("text-[0.88rem]", i === 0 ? "text-white/70 print:text-ink/60" : "text-ink/60")}>{label}</p>
            <p className="mt-3 font-serif text-[clamp(2.4rem,4vw,3.4rem)] leading-none tracking-[-0.035em] tabular-nums">
              {typeof value === "number" ? fmt.format(value) : value}
            </p>
          </div>
        ))}
      </section>

      <Downloads siteId={siteId} range={range} />

      <Section title="The questionnaire">
        <div className="grid gap-3 lg:grid-cols-2 print:block">
          {data.questionnaire.map((q) => (
            <div key={q.key} className={cn(CARD, "break-inside-avoid")}>
              <p className="text-[0.8rem] text-ink/50">{q.code}</p>
              <h3 className="mt-2 font-serif text-[1.45rem] leading-[1.15] tracking-[-0.03em]">{q.text}</h3>
              {q.type === "text" ? (
                <>
                  <p className="mt-3 text-[0.88rem] text-ink/60">{fmt.format(q.notes)} written answers. Recent examples:</p>
                  <Quotes items={q.latest.map((l) => l.text)} />
                </>
              ) : (
                <table className="mt-4 w-full text-[0.88rem]">
                  <tbody>
                    {q.choices.map((c) => (
                      <tr key={c.key} className="border-t border-ink/[0.07]">
                        <td className="py-2 pr-3">{c.label}</td>
                        <td className="w-[38%] py-2 pr-3">
                          <span className="block h-2 rounded-full bg-ink/[0.08]">
                            <span className="block h-full rounded-full bg-ink" style={{ width: `${c.pct}%` }} />
                          </span>
                        </td>
                        <td className="w-24 py-2 text-right tabular-nums">
                          {c.pct}% <span className="text-ink/50">({fmt.format(c.count)})</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      </Section>

      {data.quotes.length > 0 && (
        <Section title="Themes and what people said">
          <div className="grid gap-3 lg:grid-cols-2 print:block">
            {data.quotes
              .filter((t) => t.count > 0)
              .map((t) => (
                <div key={t.key} className={cn(CARD, "break-inside-avoid")}>
                  <h3 className="flex items-baseline justify-between gap-3">
                    <span className="font-serif text-[1.45rem] leading-[1.15] tracking-[-0.03em]">{t.label}</span>
                    <span className="shrink-0 text-[0.85rem] tabular-nums text-ink/50">{fmt.format(t.count)} mentions</span>
                  </h3>
                  <Quotes items={t.quotes.map((q) => (q.count > 1 ? `${q.text} (${q.count} people)` : q.text))} />
                </div>
              ))}
          </div>
        </Section>
      )}

      {data.reactions.length > 0 && (
        <Section title="Quick reactions">
          <div className={CARD}>
            <table className="w-full text-[0.9rem]">
              <thead>
                <tr className="text-[0.82rem] text-ink/55">
                  <th className="pb-3 text-left font-normal">Idea</th>
                  <th className="pb-3 text-right font-normal">Like</th>
                  <th className="pb-3 text-right font-normal">Unsure</th>
                  <th className="pb-3 text-right font-normal">Dislike</th>
                </tr>
              </thead>
              <tbody>
                {data.reactions.map((r) => (
                  <tr key={r.key} className="border-t border-ink/[0.08]">
                    <td className="py-2.5">{r.label}</td>
                    <td className="py-2.5 text-right tabular-nums">{fmt.format(r.like)}</td>
                    <td className="py-2.5 text-right tabular-nums">{fmt.format(r.unsure)}</td>
                    <td className="py-2.5 text-right tabular-nums">{fmt.format(r.dislike)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Section title="Who responded">
        <div className="grid gap-3 md:grid-cols-3 print:grid-cols-3">
          {(
            [
              ["Age", data.respondents.age_band],
              ["Connection to the area", data.respondents.connection],
              ["Postcode", data.respondents.postcode],
            ] as const
          ).map(([label, groups]) => (
            <div key={label} className={cn(CARD, "break-inside-avoid")}>
              <h3 className="font-serif text-[1.45rem] leading-none tracking-[-0.03em]">{label}</h3>
              {hasAnswers(groups) ? (
                <ul className="mt-4 text-[0.88rem]">
                  {groups
                    .filter((g) => g.count > 0)
                    .map((g) => (
                      <li key={g.key ?? g.label} className="flex justify-between border-t border-ink/[0.07] py-2">
                        <span>{g.label}</span>
                        <span className="tabular-nums">{fmt.format(g.count)}</span>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="mt-4 text-[0.88rem] text-ink/55">No answers yet.</p>
              )}
            </div>
          ))}
        </div>
      </Section>

      {example && <p className="mt-12 text-[0.82rem] text-ink/45">Example data</p>}
    </article>
  );
}

/** Everything in the report, and more, as spreadsheets. Not printed. */
function Downloads({ siteId, range }: { siteId: string; range: Range }) {
  const q = new URLSearchParams();
  if (range.from) q.set("from", range.from);
  if (range.to) q.set("to", range.to);
  const suffix = q.toString() ? `?${q}` : "";
  return (
    <section aria-labelledby="downloads" className="mt-3 rounded-[1.5rem] bg-paper p-6 md:p-7 print:hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="downloads" className="font-serif text-[1.65rem] leading-none tracking-[-0.03em]">
          Download the data
        </h2>
        <p className="text-[0.85rem] text-ink/55">CSV files, open in Excel or Google Sheets. Same dates as this report.</p>
      </div>
      <ul className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {DOWNLOADS.map((item) => (
          <li key={item.type}>
            <a
              href={`/builder/${siteId}/export/${item.type}${suffix}`}
              download
              className="group flex h-full items-center gap-3 rounded-xl bg-white px-4 py-3.5 transition-[box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-18px_rgba(19,23,19,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-paper transition-colors group-hover:bg-ink group-hover:text-white">
                <FileSpreadsheet className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[0.9rem] leading-tight">{item.label}</span>
                <span className="mt-0.5 block truncate text-[0.78rem] text-ink/55">{item.note}</span>
              </span>
              <Download className="size-4 shrink-0 text-ink/35 transition-colors group-hover:text-ink" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-16 print:mt-10">
      <h2 className="mb-5 flex items-end gap-4 font-serif text-[clamp(2rem,3.4vw,2.8rem)] font-normal leading-none tracking-[-0.035em]">
        {title}
        <span aria-hidden="true" className="mb-2 h-px flex-1 bg-ink/10" />
      </h2>
      {children}
    </section>
  );
}

function Quotes({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="mt-4 space-y-2">
      {items.map((text, i) => (
        <li key={i} className="rounded-xl bg-white px-4 py-3 text-[0.9rem] leading-snug print:rounded-none print:border-l-2 print:border-ink/30 print:py-1">
          &ldquo;{text}&rdquo;
        </li>
      ))}
    </ul>
  );
}
