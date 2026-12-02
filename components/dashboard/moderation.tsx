"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, MapPin, Search, Undo2, X } from "lucide-react";
import { useMemo, useRef, useState, useTransition } from "react";
import { updateComment } from "@/lib/actions/dashboard";
import type { Comment } from "@/lib/consultation";
import { SCREEN } from "@/lib/layout";
import { EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { Reveal, fmt } from "./charts";
import { cleanSearch } from "@/lib/validation";

/*
  Comments left on the plan wait here until someone approves them. Approving
  publishes the comment on the scheme site; rejecting hides it. The theme can
  be corrected at the same time. Every change is saved straight to WordPress.

  The list is filtered (status, search, theme), sorted and split into pages,
  all in the browser: a scheme has hundreds of comments, not millions.
*/

const TABS: { key: Comment["status"]; label: string; hint: string }[] = [
  { key: "pending", label: "Waiting", hint: "Not on the site yet" },
  { key: "approved", label: "Approved", hint: "Showing on the site" },
  { key: "rejected", label: "Rejected", hint: "Hidden from the site" },
];

const PAGE_SIZES = [10, 20, 50] as const;

const SENTIMENT = {
  neg: { label: "Concern", dot: "bg-[#ff8c88]", chip: "bg-[#ff8c88]/35" },
  pos: { label: "Positive", dot: "bg-[#8f9455]", chip: "bg-[#c2c698]/40" },
  "": { label: "Comment", dot: "bg-ink/40", chip: "bg-white" },
} as const;

/** Page numbers to show, with gaps: 1 … 4 5 6 … 12 */
function pageList(current: number, count: number): (number | "gap")[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const pages = new Set([1, count, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= count).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

export function Moderation({
  siteId,
  name,
  initial,
  themeLabels,
}: {
  siteId: string;
  name: string;
  initial: Comment[];
  themeLabels: Record<string, string>;
}) {
  const [comments, setComments] = useState(initial);
  const [tab, setTab] = useState<Comment["status"]>("pending");
  const [search, setSearch] = useState("");
  const [themeFilter, setThemeFilter] = useState("all");
  const [newestFirst, setNewestFirst] = useState(true);
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [, startTransition] = useTransition();
  const listTop = useRef<HTMLDivElement>(null);

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, rejected: 0 };
    comments.forEach((comment) => c[comment.status]++);
    return c;
  }, [comments]);

  const filtered = useMemo(() => {
    const needle = cleanSearch(search).toLowerCase();
    const list = comments.filter(
      (c) =>
        c.status === tab &&
        (themeFilter === "all" || c.theme === themeFilter) &&
        (!needle || c.body.toLowerCase().includes(needle) || c.topic.toLowerCase().includes(needle)),
    );
    /* Dates come as Y-m-d (or Y-m-d H:i), so text order is date order. Ties keep WordPress's order. */
    return list.sort((a, b) => (newestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) || a.id - b.id);
  }, [comments, tab, search, themeFilter, newestFirst]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  /* Approving the last comment on the last page shrinks the list; stay on a page that exists. */
  const current = Math.min(page, pageCount);
  const start = (current - 1) * pageSize;
  const shown = filtered.slice(start, start + pageSize);
  const filtering = search.trim() !== "" || themeFilter !== "all";

  function goTo(next: number) {
    setPage(Math.max(1, Math.min(next, pageCount)));
    listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function resetPage<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setPage(1);
    };
  }

  function change(comment: Comment, patch: { status?: Comment["status"]; theme?: string }) {
    const before = comments;
    setBusy(comment.id);
    setError(null);
    /* Optimistic: move the row now, put it back if WordPress says no. */
    setComments((list) =>
      list.map((c) =>
        c.id === comment.id
          ? {
              ...c,
              ...patch,
              themeLabel: patch.theme !== undefined ? (themeLabels[patch.theme] ?? "") : c.themeLabel,
            }
          : c,
      ),
    );
    startTransition(async () => {
      const result = await updateComment(siteId, comment.id, patch);
      setBusy(null);
      if (!result.ok) {
        setComments(before);
        setError(result.error);
      }
    });
  }

  return (
    <div className={SCREEN}>
      <Reveal>
        <span className="inline-flex h-8 items-center rounded-lg bg-paper px-3 text-[0.8rem] text-ink">{name}</span>
        <h1 className="mt-4 text-[clamp(2.6rem,5vw,4.2rem)] leading-[1] text-ink">Moderation</h1>
        <p className="mt-4 max-w-[38rem] text-[1rem] leading-[1.6] text-ink/60">
          Comments on the plan appear on the scheme site once approved. Check each one, fix its theme if needed, then
          approve or reject it.
        </p>
      </Reveal>

      {/* Status: three cards that double as tabs */}
      <Reveal delay={0.06}>
        <div role="tablist" aria-label="Comment status" className="mt-10 grid grid-cols-3 gap-2 md:gap-3">
          {TABS.map((t) => {
            const active = tab === t.key;
            const alert = t.key === "pending" && counts.pending > 0;
            return (
              <button
                key={t.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => resetPage(setTab)(t.key)}
                className={cn(
                  "relative flex min-h-[9rem] flex-col items-start justify-between gap-3 rounded-[1.5rem] p-4 text-left transition-[background-color,color,transform] duration-300 md:p-6",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                  active ? "bg-ink text-white" : "bg-paper text-ink hover:-translate-y-0.5",
                )}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className={cn("text-[0.88rem]", active ? "text-white/75" : "text-ink/60")}>{t.label}</span>
                  {alert && <span aria-hidden="true" className="size-2 rounded-full bg-coral" />}
                </span>
                <span>
                  <span className="block font-serif text-[clamp(2.4rem,4.5vw,3.6rem)] leading-none tracking-[-0.035em] tabular-nums">
                    {fmt.format(counts[t.key])}
                  </span>
                  <span className={cn("mt-2 hidden text-[0.8rem] sm:block", active ? "text-white/60" : "text-ink/50")}>{t.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Reveal>

      {/* Search, theme, sort */}
      <div ref={listTop} className="mt-8 flex scroll-mt-20 flex-wrap items-center gap-2">
        <label className="relative min-w-[12rem] flex-1">
          <span className="sr-only">Search comments</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink/45" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => resetPage(setSearch)(event.target.value)}
            placeholder="Search comments"
            maxLength={100}
            className="h-11 w-full rounded-xl bg-paper pl-10 pr-3 text-[0.9rem] text-ink placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-ink/15"
          />
        </label>
        <label className="flex items-center">
          <span className="sr-only">Filter by theme</span>
          <select
            value={themeFilter}
            onChange={(event) => resetPage(setThemeFilter)(event.target.value)}
            className="h-11 rounded-xl bg-paper px-3 text-[0.88rem] text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
          >
            <option value="all">All themes</option>
            {Object.entries(themeLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
            <option value="">No theme</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => resetPage(setNewestFirst)(!newestFirst)}
          className="h-11 rounded-xl bg-paper px-4 text-[0.88rem] text-ink transition-colors hover:bg-[#ece6e1] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
        >
          {newestFirst ? "Newest first" : "Oldest first"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-coral/25 px-4 py-3 text-[0.88rem] text-ink">
          {error}
        </p>
      )}

      <p aria-live="polite" className="mt-5 flex items-center justify-between gap-3 text-[0.85rem] text-ink/55">
        <span>
          {filtered.length === 0
            ? "No comments"
            : `Showing ${fmt.format(start + 1)} to ${fmt.format(start + shown.length)} of ${fmt.format(filtered.length)}`}
          {filtering && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setThemeFilter("all");
                setPage(1);
              }}
              className="ml-2 underline decoration-ink/30 underline-offset-2 hover:text-ink hover:decoration-ink"
            >
              Clear filters
            </button>
          )}
        </span>
        <label className="flex items-center gap-1.5">
          Per page
          <select
            value={pageSize}
            onChange={(event) => resetPage(setPageSize)(Number(event.target.value))}
            className="h-8 rounded-lg bg-paper px-2 text-[0.82rem] text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </p>

      <ul className="mt-3 space-y-3">
        <AnimatePresence initial={false} mode="popLayout">
          {shown.length === 0 && (
            <motion.li
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-[1.5rem] bg-paper py-20 text-center font-serif text-[1.6rem] tracking-[-0.03em] text-ink/40"
            >
              {filtering
                ? "No comments match. Try another search or theme."
                : tab === "pending"
                  ? "Nothing waiting. Every comment has been checked."
                  : "No comments here yet."}
            </motion.li>
          )}
          {shown.map((c, i) => {
            const mood = SENTIMENT[c.sentiment] ?? SENTIMENT[""];
            return (
              <motion.li
                key={c.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE_OUT, delay: Math.min(i, 10) * 0.025 } }}
                exit={{ opacity: 0, x: c.status === "approved" ? 40 : -40, transition: { duration: 0.22 } }}
                className={cn(
                  "rounded-[1.5rem] bg-paper p-5 transition-shadow duration-300 hover:shadow-[0_24px_50px_-34px_rgba(19,23,19,0.45)] md:p-7",
                  busy === c.id && "opacity-70",
                )}
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[0.78rem] text-ink", mood.chip)}>
                    <span aria-hidden="true" className={cn("size-1.5 rounded-full", mood.dot)} />
                    {mood.label}
                  </span>
                  {c.topic && <span className="text-[0.85rem] text-ink">{c.topic}</span>}
                  <span className="inline-flex items-center gap-1 text-[0.8rem] text-ink/50">
                    <MapPin className="size-3" aria-hidden="true" />
                    {c.place === "plan" ? "On the plan" : "On the map"}
                  </span>
                  <span className="ml-auto text-[0.8rem] tabular-nums text-ink/45">{c.date}</span>
                </div>

                <p className="mt-4 max-w-[56rem] font-serif text-[clamp(1.3rem,2vw,1.6rem)] leading-[1.3] tracking-[-0.02em] text-ink">&ldquo;{c.body}&rdquo;</p>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink/[0.08] pt-4">
                  <label className="flex items-center gap-2 text-[0.85rem] text-ink/55">
                    Theme
                    <select
                      value={c.theme}
                      onChange={(event) => change(c, { theme: event.target.value })}
                      className="h-10 max-w-[13rem] rounded-xl bg-white px-3 text-[0.85rem] text-ink focus:outline-none focus:ring-2 focus:ring-ink/15"
                    >
                      <option value="">No theme</option>
                      {Object.entries(themeLabels).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex gap-2">
                    {c.status !== "pending" && (
                      <ActionButton tone="plain" onClick={() => change(c, { status: "pending" })} disabled={busy === c.id}>
                        <Undo2 className="size-3.5" aria-hidden="true" /> Back to waiting
                      </ActionButton>
                    )}
                    {c.status !== "rejected" && (
                      <ActionButton tone="reject" onClick={() => change(c, { status: "rejected" })} disabled={busy === c.id}>
                        <X className="size-3.5" aria-hidden="true" /> Reject
                      </ActionButton>
                    )}
                    {c.status !== "approved" && (
                      <ActionButton tone="approve" onClick={() => change(c, { status: "approved" })} disabled={busy === c.id}>
                        <Check className="size-3.5" aria-hidden="true" /> Approve
                      </ActionButton>
                    )}
                  </div>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>

      {pageCount > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-2">
          <PageButton onClick={() => goTo(current - 1)} disabled={current === 1} label="Previous page">
            <ChevronLeft className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Previous</span>
          </PageButton>

          <ol className="hidden items-center gap-1 sm:flex">
            {pageList(current, pageCount).map((p, i) =>
              p === "gap" ? (
                <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-[0.8rem] text-ink/40">
                  …
                </li>
              ) : (
                <li key={p}>
                  <button
                    type="button"
                    onClick={() => goTo(p)}
                    aria-current={p === current ? "page" : undefined}
                    aria-label={`Page ${p}`}
                    className={cn(
                      "grid size-10 place-items-center rounded-xl text-[0.88rem] tabular-nums transition-colors duration-150",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                      p === current ? "bg-ink text-white" : "text-ink/70 hover:bg-paper hover:text-ink",
                    )}
                  >
                    {p}
                  </button>
                </li>
              ),
            )}
          </ol>
          <span className="text-[0.82rem] tabular-nums text-ink/60 sm:hidden">
            Page {current} of {pageCount}
          </span>

          <PageButton onClick={() => goTo(current + 1)} disabled={current === pageCount} label="Next page">
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="size-4" aria-hidden="true" />
          </PageButton>
        </nav>
      )}
    </div>
  );
}

function PageButton({
  label,
  children,
  ...props
}: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      {...props}
      className="inline-flex h-10 items-center gap-1 rounded-xl bg-paper px-4 text-[0.88rem] text-ink transition-colors duration-150 hover:bg-[#ece6e1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function ActionButton({
  tone,
  children,
  ...props
}: { tone: "approve" | "reject" | "plain" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-[0.88rem] transition-[background-color,color,opacity] duration-200 disabled:opacity-50",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
        tone === "approve" && "bg-ink text-white hover:bg-[#2c322c]",
        tone === "reject" && "bg-white text-ink hover:bg-[#ff8c88]/40",
        tone === "plain" && "bg-white text-ink/70 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
