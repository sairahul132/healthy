"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ClinicalDirection, TrendPoint } from "@/lib/api/types";
import { formatDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

type RangeKey = "1W" | "3M" | "6M" | "1Y" | "ALL";
const RANGE_LABELS: { key: RangeKey; label: string }[] = [
  { key: "1W", label: "1W" },
  { key: "3M", label: "3M" },
  { key: "6M", label: "6M" },
  { key: "1Y", label: "1Y" },
  { key: "ALL", label: "All" },
];
const RANGE_DAYS: Partial<Record<RangeKey, number>> = { "1W": 7, "3M": 90, "6M": 182, "1Y": 365 };

type Kind = "ok" | "high" | "low" | "unknown";

function kindOf(direction: ClinicalDirection): Kind {
  switch (direction) {
    case "NORMAL":
      return "ok";
    case "HIGH":
    case "CRITICAL_HIGH":
      return "high";
    case "LOW":
    case "CRITICAL_LOW":
      return "low";
    default:
      return "unknown";
  }
}

/** In range reads green, high red, low plum — on the dots, on the line
 * segment leading to each result, and on the summary cards. */
const KIND_COLOR: Record<Kind, string> = {
  ok: "var(--status-green)",
  high: "var(--status-red)",
  low: "var(--status-low)",
  unknown: "var(--status-neutral)",
};

const KIND_LABEL: Record<Kind, string> = {
  ok: "In range",
  high: "High",
  low: "Low",
  unknown: "Unknown",
};

const CHART_HEIGHT = 230;
const CHART_TOP = 58;
const CHART_BASE = 190;
const CHART_LABEL_Y = 215;

/** Isolated so the impure `Date.now()` read lives in a plain utility
 * function rather than directly in a component/hook body — same pattern
 * as lib/utils/format.ts's relative-time helper. */
function cutoffMillisAgo(days: number): number {
  return Date.now() - days * 24 * 60 * 60 * 1000;
}

function evenlySpacedIndices(count: number, max: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const n = Math.min(max, count);
  const indices = new Set<number>();
  for (let i = 0; i < n; i++) {
    indices.add(Math.round((i * (count - 1)) / (n - 1)));
  }
  return Array.from(indices).sort((a, b) => a - b);
}

/** "14 Feb" — used on narrow charts where the full date would collide. */
function shortDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

interface AxisTick {
  value: number;
  label: string;
  isLimit: boolean;
}

/** Whole-ish, evenly spaced y-axis numbers for the visible scale, with the
 * reference low/high always present (flagged `isLimit`) and any ordinary
 * tick that would crowd one of them dropped. */
function buildAxisTicks(
  min: number,
  max: number,
  plotHeight: number,
  limits: number[],
): AxisTick[] {
  const span = max - min;
  const maxTicks = Math.max(2, Math.floor(plotHeight / 24));
  const steps = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
  const step = steps.find((candidate) => span / candidate <= maxTicks) ?? steps.at(-1)!;
  const decimals = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));
  const fmt = (value: number) => String(Number(value.toFixed(Math.min(decimals + 1, 4))));
  const minGap = (24 / plotHeight) * span * 0.6;
  const ticks: AxisTick[] = limits.map((value) => ({ value, label: fmt(value), isLimit: true }));
  for (let value = Math.ceil(min / step) * step; value <= max + 1e-9; value += step) {
    const rounded = Number(value.toFixed(6));
    if (limits.some((limit) => Math.abs(limit - rounded) < minGap)) continue;
    ticks.push({ value: rounded, label: fmt(rounded), isLimit: false });
  }
  return ticks.filter((t) => t.value >= min - 1e-9 && t.value <= max + 1e-9);
}

type Band = { low: number; high: number };

/** The range a result was judged by: the one printed on its own report when
 * the API supplies it, else the test's current range. A one-sided or missing
 * range has no band to draw. */
function bandOf(point: TrendPoint, fallbackLow?: number | null, fallbackHigh?: number | null): Band | null {
  const low = point.referenceLow !== undefined ? point.referenceLow : fallbackLow;
  const high = point.referenceHigh !== undefined ? point.referenceHigh : fallbackHigh;
  return low != null && high != null && low < high ? { low, high } : null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** A test's history as a chart, with a time-range filter, a summary strip
 * for the selected range, and a hover tooltip. A single result renders as
 * one centered dot rather than an empty chart — history fills in as more
 * reports come in, it isn't an error state. */
export function TrendPanel({
  testName,
  points,
  unit,
  referenceLow,
  referenceHigh,
}: {
  testName: string;
  points: TrendPoint[];
  unit: string;
  referenceLow?: number | null;
  referenceHigh?: number | null;
}) {
  const [range, setRange] = useState<RangeKey>("ALL");
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const days = RANGE_DAYS[range];
    if (!days) return points;
    const cutoff = cutoffMillisAgo(days);
    return points.filter((p) => p.collectionDate && new Date(p.collectionDate).getTime() >= cutoff);
  }, [points, range]);

  const rangeChange = useMemo(() => {
    let found: { date: string | null; from: Band; to: Band } | null = null;
    let previous: Band | null = null;
    for (const point of filtered) {
      const band = bandOf(point, referenceLow, referenceHigh);
      if (band && previous && (band.low !== previous.low || band.high !== previous.high)) {
        found = { date: point.collectionDate, from: previous, to: band };
      }
      if (band) previous = band;
    }
    return found;
  }, [filtered, referenceLow, referenceHigh]);

  const rangeText =
    referenceLow !== null && referenceLow !== undefined && referenceHigh !== null && referenceHigh !== undefined
      ? ` · reference ${referenceLow}–${referenceHigh} ${unit}`
      : "";

  return (
    <div className="@container rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-5 sm:rounded-[14px] sm:px-[22px] sm:py-[22px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-display text-sm text-[var(--color-text)]">
          {testName} over time
          <span className="font-sans text-[var(--color-text-muted)]">{rangeText}</span>
        </p>
        <div className="flex gap-0.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
          {RANGE_LABELS.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => {
                setRange(r.key);
                setHoverIndex(null);
              }}
              className={cn(
                "rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors",
                range === r.key
                  ? "bg-[var(--color-brand)] text-[var(--color-brand-foreground)]"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]",
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length > 0 ? <SummaryStrip points={filtered} unit={unit} /> : null}

      <div className="mt-1">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--color-text-faint)]">No results in this range.</p>
        ) : (
          <Chart
            points={filtered}
            hoverIndex={hoverIndex}
            onHover={setHoverIndex}
            referenceLow={referenceLow}
            referenceHigh={referenceHigh}
            unit={unit}
          />
        )}
      </div>

      {filtered.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11.5px] text-[var(--color-text-muted)]">
          {(["ok", "high", "low"] as const).map((kind) => (
            <span key={kind} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-[3px] w-[18px] rounded-full" style={{ background: KIND_COLOR[kind] }} />
              {KIND_LABEL[kind]}
            </span>
          ))}
          <span className="text-[var(--color-text-faint)] sm:ml-auto">Line takes the colour of the result it leads to</span>
        </div>
      ) : null}

      {rangeChange ? (
        <p className="mt-3 text-xs text-[var(--color-text-muted)]">
          <span className="font-semibold text-[var(--color-text)]">Reference range changed</span> on{" "}
          {formatDate(rangeChange.date)}: {rangeChange.from.low}–{rangeChange.from.high} → {rangeChange.to.low}–
          {rangeChange.to.high} {unit}. Labs set their own ranges, so each result is judged by the range on its own
          report; the shaded band follows it.
        </p>
      ) : null}

      {points.length === 1 ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-[var(--color-text-faint)]">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
          Only one result so far — the trend fills in as you upload more reports with this test.
        </div>
      ) : null}
    </div>
  );
}

/** Latest / change / lowest / highest / in-range count for whatever range
 * is currently selected. Fixed-height label and value rows keep every
 * number on the same line across the five cards. */
function SummaryStrip({ points, unit }: { points: TrendPoint[]; unit: string }) {
  const first = points[0]!;
  const latest = points.at(-1)!;
  const lowest = points.reduce((m, p) => (p.value < m.value ? p : m), first);
  const highest = points.reduce((m, p) => (p.value > m.value ? p : m), first);
  const inRange = points.filter((p) => p.status.direction === "NORMAL").length;
  const change = points.length > 1 ? round2(latest.value - first.value) : null;

  const cards: { label: string; value: string; unit: string; color?: string; arrow?: "up" | "down" }[] = [
    { label: "Latest", value: String(latest.value), unit, color: KIND_COLOR[kindOf(latest.status.direction)] },
    {
      label: "Change",
      value: change === null ? "—" : String(Math.abs(change)),
      unit: change === null ? "" : unit,
      color: change === null ? undefined : KIND_COLOR[kindOf(latest.status.direction)],
      arrow: change === null || change === 0 ? undefined : change > 0 ? "up" : "down",
    },
    { label: "Lowest", value: String(lowest.value), unit, color: KIND_COLOR[kindOf(lowest.status.direction)] },
    { label: "Highest", value: String(highest.value), unit, color: KIND_COLOR[kindOf(highest.status.direction)] },
    { label: "In range", value: `${inRange}/${points.length}`, unit: points.length === 1 ? "result" : "results" },
  ];

  return (
    <div className="mt-4 grid grid-cols-2 gap-2.5 @[22rem]:grid-cols-3 @[34rem]:grid-cols-5">
      {cards.map((card) => (
        <div
          key={card.label}
          className="grid min-w-0 grid-rows-[14px_26px] gap-y-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 pt-3 pb-3"
        >
          <span className="text-[10px] leading-[14px] font-bold tracking-wide whitespace-nowrap text-[var(--color-text-faint)] uppercase">
            {card.label}
          </span>
          <span
            className="flex items-baseline gap-1 font-mono text-[18px] leading-[26px] font-semibold whitespace-nowrap tabular-nums"
            style={{ color: card.color ?? "var(--color-text)" }}
          >
            {card.arrow ? (
              // An SVG triangle rather than a ▲/▼ character: those glyphs fall back to
              // an emoji or oversized symbol font in some browsers.
              <svg width="9" height="9" viewBox="0 0 10 10" aria-label={card.arrow === "up" ? "Up" : "Down"} className="mr-0.5 shrink-0 self-center">
                <path d={card.arrow === "up" ? "M5 1.5 9 8.5H1Z" : "M5 8.5 1 1.5h8Z"} fill="currentColor" />
              </svg>
            ) : null}
            {card.value}
            {card.unit ? (
              <span className="truncate font-sans text-[10.5px] font-medium text-[var(--color-text-faint)]">{card.unit}</span>
            ) : null}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Width of an element, tracked with a ResizeObserver so the chart can be
 * drawn at its real pixel size — text, dots and strokes then stay the same
 * size on every screen instead of shrinking with a scaled viewBox. */
function useElementWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.round(el.getBoundingClientRect().width));
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      setWidth((prev) => (prev === next ? prev : next));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** A line whose segments and dots take the status colour of each result,
 * over zone-tinted bands (high / normal / low) when the test has a numeric
 * reference range. Drawn at the container's pixel width. The hover tooltip
 * (also tap on touch screens) is the one interactive addition. */
function Chart({
  points,
  hoverIndex,
  onHover,
  referenceLow,
  referenceHigh,
  unit,
}: {
  points: TrendPoint[];
  hoverIndex: number | null;
  onHover: (index: number | null) => void;
  referenceLow?: number | null;
  referenceHigh?: number | null;
  unit: string;
}) {
  const [wrapRef, measured] = useElementWidth<HTMLDivElement>();
  const width = Math.max(measured, 240);
  const padX = width < 420 ? 22 : 30;
  // Left gutter for the vertical index (y-axis numbers).
  const gutter = width < 420 ? 32 : 36;
  const plotW = width - gutter;

  const pointBands = points.map((p) => bandOf(p, referenceLow, referenceHigh));
  const latestBand = pointBands.at(-1) ?? null;
  const hasBand = pointBands.some((b) => b !== null);
  const values = points.map((p) => p.value);
  // The y-scale always stretches to include the reference band too, not
  // just the plotted values — otherwise a band that the data never
  // touches would render off the top/bottom edge instead of in view.
  const allValues = hasBand
    ? [...values, ...pointBands.flatMap((b) => (b ? [b.low, b.high] : []))]
    : values;
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  // Breathing room so the extreme results (and the zone labels) don't sit on the edges.
  const pad = (rawMax - rawMin || 1) * 0.12;
  const min = rawMin - pad;
  const max = rawMax + pad;
  const range = max - min;
  const singlePoint = points.length === 1;
  const yFor = (value: number) => CHART_BASE - ((value - min) / range) * (CHART_BASE - CHART_TOP);
  const bandTopY = latestBand ? yFor(latestBand.high) : 0;
  const bandBottomY = latestBand ? yFor(latestBand.low) : 0;

  const coords = points.map((point, index) => ({
    x: singlePoint ? gutter + plotW / 2 : gutter + padX + (index / (points.length - 1)) * (plotW - padX * 2),
    y: singlePoint ? CHART_TOP + (CHART_BASE - CHART_TOP) / 2 : yFor(point.value),
    point,
    kind: kindOf(point.status.direction),
  }));

  const compactDates = width < 560;
  const labelIndices = evenlySpacedIndices(points.length, Math.max(2, Math.floor(plotW / (compactDates ? 76 : 136))));
  const hovered = hoverIndex !== null ? coords[hoverIndex] : null;
  const zoneTop = CHART_TOP - 14;
  const zoneLabelX = width - 8;
  const limits = latestBand ? [latestBand.low, latestBand.high] : [];
  const ticks = buildAxisTicks(min, max, CHART_BASE - CHART_TOP, limits).filter((t) => yFor(t.value) >= zoneTop - 2);
  const showZoneLabels = width >= 340;

  const tipW = 124;
  const tipX = hovered ? Math.min(Math.max(hovered.x, gutter + tipW / 2 + 2), width - tipW / 2 - 2) : 0;
  const tipFlip = hovered ? hovered.y - 10 - 52 < 0 : false;

  return (
    <div ref={wrapRef} className="w-full min-w-0">
      <svg
        width={width}
        height={CHART_HEIGHT}
        viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
        role="img"
        aria-label={`Trend of ${points.length} result${points.length === 1 ? "" : "s"}, from ${points[0]!.value} to ${points.at(-1)!.value}`}
        className="block max-w-full touch-manipulation select-none"
        style={{ overflow: "visible" }}
        onMouseLeave={() => onHover(null)}
      >
        {hasBand ? (
          <g>
            {coords.map((c, i) => {
              const band = pointBands[i];
              if (!band) return null;
              const x0 = i === 0 ? gutter : (coords[i - 1]!.x + c.x) / 2;
              const x1 = i === coords.length - 1 ? width : (c.x + coords[i + 1]!.x) / 2;
              const top = yFor(band.high);
              const bottom = yFor(band.low);
              return (
                <g key={c.point.id}>
                  {top - zoneTop > 1 ? (
                    <rect x={x0} y={zoneTop} width={x1 - x0} height={top - zoneTop} fill="var(--status-red-tint)" opacity="0.7" />
                  ) : null}
                  {CHART_BASE - bottom > 1 ? (
                    <rect x={x0} y={bottom} width={x1 - x0} height={CHART_BASE - bottom} fill="var(--status-low-tint)" opacity="0.8" />
                  ) : null}
                  <rect x={x0} y={top} width={x1 - x0} height={Math.max(bottom - top, 0)} fill="var(--status-green-tint)" opacity="0.8" />
                </g>
              );
            })}
            {latestBand && showZoneLabels && bandTopY - zoneTop > 16 ? (
              <text x={zoneLabelX} y={zoneTop + 13} textAnchor="end" fontSize="9.5" fontWeight="700" letterSpacing="1" fill="var(--status-red)">
                HIGH &gt; {latestBand.high}
              </text>
            ) : null}
            {latestBand && showZoneLabels && bandBottomY - bandTopY > 18 ? (
              <text x={zoneLabelX} y={bandTopY + 14} textAnchor="end" fontSize="9.5" fontWeight="700" letterSpacing="1" fill="var(--status-green)">
                NORMAL
              </text>
            ) : null}
            {latestBand && showZoneLabels && CHART_BASE - bandBottomY > 16 ? (
              <text x={zoneLabelX} y={CHART_BASE - 7} textAnchor="end" fontSize="9.5" fontWeight="700" letterSpacing="1" fill="var(--status-low)">
                LOW &lt; {latestBand.low}
              </text>
            ) : null}
          </g>
        ) : null}
        {ticks.map((tick) => {
          const y = yFor(tick.value);
          return (
            <g key={tick.value}>
              <line
                x1={gutter}
                x2={width}
                y1={y}
                y2={y}
                stroke={tick.isLimit ? "var(--status-green)" : "var(--color-border-strong)"}
                strokeWidth="1"
                strokeDasharray={tick.isLimit ? "4 4" : "1 4"}
                opacity={tick.isLimit ? 0.7 : 0.55}
              />
              <text
                x={gutter - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10.5"
                fontWeight={tick.isLimit ? 700 : 400}
                fill={tick.isLimit ? "var(--status-green)" : "var(--color-text-faint)"}
                className="font-mono"
              >
                {tick.label}
              </text>
            </g>
          );
        })}
        <text x={gutter - 8} y={zoneTop - 6} textAnchor="end" fontSize="9.5" fill="var(--color-text-faint)">
          {unit}
        </text>
        <line x1={gutter} y1={zoneTop} x2={gutter} y2={CHART_BASE} stroke="var(--color-border)" strokeWidth="1" />
        <line x1={gutter} y1={CHART_BASE} x2={width} y2={CHART_BASE} stroke="var(--color-border)" strokeWidth="1" />

        {!singlePoint
          ? coords.slice(1).map((c, i) => (
              <line
                key={i}
                x1={coords[i]!.x}
                y1={coords[i]!.y}
                x2={c.x}
                y2={c.y}
                stroke={KIND_COLOR[c.kind]}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            ))
          : null}

        {coords.map(({ x, y, kind }, index) => (
          <g key={index}>
            {kind === "high" || kind === "low" ? (
              <circle cx={x} cy={y} r="12" fill={KIND_COLOR[kind]} opacity="0.16" style={{ pointerEvents: "none" }} />
            ) : null}
            <circle
              cx={x}
              cy={y}
              r="14"
              fill="transparent"
              onMouseEnter={() => onHover(index)}
              onClick={() => onHover(hoverIndex === index ? null : index)}
              style={{ cursor: "pointer" }}
            />
            <circle
              cx={x}
              cy={y}
              r={hoverIndex === index ? 8 : 6.5}
              fill={KIND_COLOR[kind]}
              stroke="var(--color-surface-muted)"
              strokeWidth="2.5"
              style={{ pointerEvents: "none" }}
            />
          </g>
        ))}

        {labelIndices.map((index) => {
          const x = coords[index]!.x;
          const anchor = x < gutter + 36 ? "start" : x > width - 36 ? "end" : "middle";
          return (
            <text
              key={index}
              x={anchor === "start" ? Math.max(x - 8, gutter) : anchor === "end" ? Math.min(x + 8, width) : x}
              y={CHART_LABEL_Y}
              fontSize="10.5"
              fill="var(--color-text-faint)"
              textAnchor={anchor}
              className="font-mono"
            >
              {compactDates ? shortDate(coords[index]!.point.collectionDate) : formatDate(coords[index]!.point.collectionDate)}
            </text>
          );
        })}

        {hovered ? (
          <g transform={`translate(${tipX},${tipFlip ? hovered.y + 10 : hovered.y - 10})`} style={{ pointerEvents: "none" }}>
            <rect x={-tipW / 2} y={tipFlip ? 8 : -48} width={tipW} height={42} rx="8" fill="var(--color-brand)" />
            <polygon
              points={tipFlip ? `${hovered.x - tipX - 6},8 ${hovered.x - tipX + 6},8 ${hovered.x - tipX},0` : `${hovered.x - tipX - 6},-6 ${hovered.x - tipX + 6},-6 ${hovered.x - tipX},2`}
              fill="var(--color-brand)"
            />
            <text
              x="0"
              y={tipFlip ? 27 : -29}
              textAnchor="middle"
              fontSize="13"
              fontWeight="700"
              fill="var(--color-brand-foreground)"
              className="font-mono"
            >
              {hovered.point.value} {hovered.point.unit}
            </text>
            <text x="0" y={tipFlip ? 42 : -14} textAnchor="middle" fontSize="10" fill="var(--color-brand-foreground)" opacity="0.8">
              {formatDate(hovered.point.collectionDate)} · {hovered.point.status.label || KIND_LABEL[hovered.kind]}
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}
