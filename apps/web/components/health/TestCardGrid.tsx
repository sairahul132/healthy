"use client";

import { useMemo, useState } from "react";
import type { HealthCategory, TestTrend } from "@/lib/api/types";
import { toneFor } from "@/lib/health/status-engine";
import { latestPointAsOf } from "@/lib/health/as-of";
import type { HealthStatusFilter } from "@/lib/health/status-filter";
import { CategoryIcon } from "@/components/health/CategoryIcon";
import { TONE_PILL, VisualRange } from "@/components/health/StatusVisuals";
import { cn } from "@/lib/utils/cn";

type SparkPoint = TestTrend["points"][number];

function dotColor(direction: string): string {
  if (direction === "NORMAL") return "var(--status-green)";
  if (direction === "HIGH" || direction === "CRITICAL_HIGH") return "var(--status-red)";
  if (direction === "LOW" || direction === "CRITICAL_LOW") return "var(--status-low)";
  return "var(--status-neutral)";
}

/** Mini graph drawn from the card's own readings: the reference band behind
 * the line, coloured by status. Every reading is fitted into the same fixed
 * box; once they sit too close for separate dots, only the latest keeps one.
 * Rescales whenever the readings, the reference range or the history date
 * change. */
function Sparkline({
  points,
  referenceLow,
  referenceHigh,
}: {
  points: SparkPoint[];
  referenceLow: number | null;
  referenceHigh: number | null;
}) {
  const w = 88;
  const h = 30;
  const shown = points;
  if (shown.length === 0) return <span className="h-[30px] w-[88px]" aria-hidden="true" />;
  const showAllDots = shown.length <= 16;
  const values = shown.map((p) => p.value);
  const bounds = [...values, ...(referenceLow !== null ? [referenceLow] : []), ...(referenceHigh !== null ? [referenceHigh] : [])];
  let min = Math.min(...bounds);
  let max = Math.max(...bounds);
  if (max === min) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.12;
  min -= pad;
  max += pad;
  const y = (v: number) => h - 3 - ((v - min) / (max - min)) * (h - 6);
  const x = (i: number) => (shown.length === 1 ? w / 2 : 4 + (i * (w - 8)) / (shown.length - 1));
  const coords = shown.map((p, i) => [x(i), y(p.value)] as const);
  const bandTop = referenceHigh !== null ? y(referenceHigh) : 0;
  const bandBottom = referenceLow !== null ? y(referenceLow) : h;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      {referenceLow !== null || referenceHigh !== null ? (
        <rect x="0" y={bandTop} width={w} height={Math.max(bandBottom - bandTop, 1)} rx="2" fill="var(--status-green)" opacity="0.14" />
      ) : null}
      {coords.slice(1).map(([x2, y2], i) => (
        <line
          key={i}
          x1={coords[i]![0]}
          y1={coords[i]![1]}
          x2={x2}
          y2={y2}
          stroke={dotColor(shown[i + 1]!.status.direction)}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      ))}
      {coords.map(([cx, cy], i) => (
        showAllDots || i === coords.length - 1 ? (
          <circle key={i} cx={cx} cy={cy} r={i === coords.length - 1 ? 2.8 : 2} fill={dotColor(shown[i]!.status.direction)} />
        ) : null
      ))}
    </svg>
  );
}

/** The Health page's card grid — every test as a card, grouped by body
 * system. A card shows the value as of `viewingDate` (the test-history
 * scrubber), its status, a mini trend and where it sits in its reference
 * range; selecting one opens the full detail. */
export function TestCardGrid({
  categories,
  trends,
  onSelect,
  viewingDate,
  statusFilter = "all",
}: {
  categories: HealthCategory[];
  trends: TestTrend[];
  onSelect: (code: string) => void;
  viewingDate: string | null;
  statusFilter?: HealthStatusFilter;
}) {
  const [search, setSearch] = useState("");

  const grouped = useMemo(() => {
    const query = search.trim().toLowerCase();
    let matching = query ? trends.filter((t) => t.canonicalTestName.toLowerCase().includes(query)) : trends;
    if (statusFilter !== "all") {
      matching = matching.filter((t) => {
        const direction = latestPointAsOf(t.points, viewingDate)?.status.direction;
        const isOk = direction === "NORMAL";
        return statusFilter === "ok" ? isOk : direction !== undefined && !isOk;
      });
    }
    const byCategory = new Map<string, TestTrend[]>();
    for (const trend of matching) {
      const list = byCategory.get(trend.category) ?? [];
      list.push(trend);
      byCategory.set(trend.category, list);
    }
    for (const list of byCategory.values()) {
      list.sort((a, b) => a.canonicalTestName.localeCompare(b.canonicalTestName));
    }
    return categories
      .filter((c) => byCategory.has(c.id))
      .map((c) => ({ category: c, tests: byCategory.get(c.id)! }));
  }, [categories, trends, search, statusFilter, viewingDate]);

  return (
    <div>
      <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 sm:ml-auto sm:max-w-[260px]">
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="shrink-0 text-[var(--color-text-faint)]"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </svg>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Filter tests…"
          aria-label="Filter tests"
          className="w-full bg-transparent text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-faint)] focus:outline-none"
        />
      </div>

      {grouped.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-[var(--color-text-faint)]">
          {search ? (
            <>No tests match &ldquo;{search}&rdquo;.</>
          ) : statusFilter === "ok" ? (
            "No tests are within range yet."
          ) : statusFilter === "attn" ? (
            "Nothing needs attention right now."
          ) : (
            "No tests to show."
          )}
        </p>
      ) : (
        grouped.map(({ category, tests }) => (
          <section key={category.id} id={`health-category-${category.id}`} className="mt-6 scroll-mt-4">
            <h2 className="flex items-center gap-2 text-[12px] font-bold tracking-wide text-[var(--color-text)] uppercase">
              <CategoryIcon id={category.id} className="h-3.5 w-3.5 text-[var(--color-accent)]" />
              {category.label}
              <span className="font-mono text-[11px] font-medium text-[var(--color-text-faint)] normal-case tracking-normal">
                {tests.length} {tests.length === 1 ? "test" : "tests"}
              </span>
              <span aria-hidden="true" className="h-px flex-1 bg-[var(--color-border)]" />
            </h2>
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {tests.map((trend) => {
                const point = latestPointAsOf(trend.points, viewingDate);
                const tone = point ? toneFor(point.status.direction) : "neutral";
                const history = trend.points.filter((p) => !viewingDate || !p.collectionDate || p.collectionDate <= viewingDate);
                return (
                  <button
                    key={trend.canonicalCode}
                    type="button"
                    onClick={() => onSelect(trend.canonicalCode)}
                    className="flex min-w-0 flex-col rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-3 text-left transition-shadow hover:shadow-[var(--shadow-md)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  >
                    <span className="flex h-5 items-center justify-between gap-2">
                      <span title={trend.canonicalTestName} className="min-w-0 truncate text-[13px] font-semibold text-[var(--color-text)]">{trend.canonicalTestName}</span>
                      {point ? (
                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap",
                            TONE_PILL[tone],
                          )}
                        >
                          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                          {point.status.label}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1.5 flex h-8 items-center justify-between gap-3">
                      <span className="flex min-w-0 items-baseline gap-1.5">
                        <span className="font-mono text-[22px] leading-none font-semibold text-[var(--color-text)]">
                          {point ? point.value : "—"}
                        </span>
                        <span className="min-w-0 truncate text-[11px] font-medium text-[var(--color-text-faint)]">
                          {point?.unit}
                        </span>
                      </span>
                      <Sparkline points={history} referenceLow={trend.referenceLow} referenceHigh={trend.referenceHigh} />
                    </span>
                    {point ? (
                      <span className="mt-1 block break-words">
                        <VisualRange
                          result={{
                            value: point.value,
                            referenceLow: trend.referenceLow,
                            referenceHigh: trend.referenceHigh,
                            referenceText: trend.referenceText,
                            status: point.status,
                          }}
                        />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
