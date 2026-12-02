"use client";

import { useState } from "react";
import { Card, DataTable } from "@/components/dashboard/charts";
import { formatPence, type MonthTotal } from "@/lib/admin/model";

/*
  Money received per month: one series, so one colour and no legend (the title
  names it). Thin bars with rounded tops on a shared baseline, a quiet grid, a
  tooltip on hover or focus, and a table view of the same numbers.
*/

const W = 720;
const H = 260;
const PAD = { t: 16, r: 8, b: 34, l: 56 };

function niceMax(value: number): number {
  if (value <= 0) return 100_00;
  const pounds = value / 100;
  const step = 10 ** Math.floor(Math.log10(pounds));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * step).find((n) => n >= pounds) ?? 10 * step;
  return nice * 100;
}

export function RevenueChart({ months }: { months: MonthTotal[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...months.map((m) => m.total)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const slot = plotW / months.length;
  const barW = Math.min(36, slot - 6);
  const y = (v: number) => PAD.t + plotH - (v / max) * plotH;
  const total = months.reduce((sum, m) => sum + m.total, 0);
  const shown = active !== null ? months[active] : null;

  return (
    <Card
      title="Money received each month"
      sub={`By the date invoices were paid. ${formatPence(total)} over the last 12 months.`}
      table={<DataTable head={["Month", "Received"]} rows={months.map((m) => [m.label, formatPence(m.total)])} />}
    >
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Bar chart of money received each month over the last 12 months, ${formatPence(total)} in total.`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="rgba(19,23,19,0.08)" />
              <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="rgba(19,23,19,0.55)">
                {formatPence(t)}
              </text>
            </g>
          ))}
          {months.map((m, i) => {
            const x = PAD.l + slot * i + (slot - barW) / 2;
            const top = y(m.total);
            const h = Math.max(PAD.t + plotH - top, m.total > 0 ? 2 : 0);
            const r = Math.min(4, h / 2);
            return (
              <g key={m.month}>
                {h > 0 && (
                  <path
                    d={`M${x},${PAD.t + plotH} V${PAD.t + plotH - h + r} Q${x},${PAD.t + plotH - h} ${x + r},${PAD.t + plotH - h} H${x + barW - r} Q${x + barW},${PAD.t + plotH - h} ${x + barW},${PAD.t + plotH - h + r} V${PAD.t + plotH} Z`}
                    fill={active === null || active === i ? "#131713" : "rgba(19,23,19,0.35)"}
                  />
                )}
                <text x={x + barW / 2} y={H - 12} textAnchor="middle" fontSize="11" fill="rgba(19,23,19,0.55)">
                  {m.label.split(" ")[0]}
                </text>
                {/* Hit area wider and taller than the bar, so small months are easy to point at. */}
                <rect
                  x={PAD.l + slot * i}
                  y={PAD.t}
                  width={slot}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${m.label}: ${formatPence(m.total)}`}
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="cursor-default outline-none"
                />
              </g>
            );
          })}
          <line x1={PAD.l} x2={W - PAD.r} y1={PAD.t + plotH} y2={PAD.t + plotH} stroke="rgba(19,23,19,0.25)" />
        </svg>
        {shown && active !== null && (
          <div
            className="pointer-events-none absolute top-0 rounded-xl bg-ink px-3 py-2 text-[0.8rem] text-white shadow-lg"
            style={{ left: `${((PAD.l + slot * active + slot / 2) / W) * 100}%`, transform: "translateX(-50%)" }}
          >
            <span className="block text-white/60">{shown.label}</span>
            <span className="block tabular-nums">{formatPence(shown.total)}</span>
          </div>
        )}
      </div>
    </Card>
  );
}
