"use client";

import type { ReactNode } from "react";
import type { HealthStatusFilter } from "@/lib/health/status-filter";
import { cn } from "@/lib/utils/cn";

const RING = "ring-2 ring-[var(--color-accent)] ring-offset-2 ring-offset-[var(--color-bg)]";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]";

function Icon({ path }: { path: string }) {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

const ICON_OK = "M5 13l4 4L19 7";
const ICON_ATTN = "M12 8v5M12 17h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z";
const ICON_DATE = "M8 3v4M16 3v4M4 9h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z";

function Tile({
  tone,
  icon,
  n,
  l,
  s,
  active,
  onClick,
}: {
  tone: "ok" | "attn" | "neutral";
  icon: string;
  n: ReactNode;
  l: string;
  s: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  const text = tone === "ok" ? "text-[var(--status-green)]" : tone === "attn" ? "text-[var(--status-yellow)]" : "text-[var(--color-text)]";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-pressed={onClick ? active : undefined}
      className={cn(
        "flex min-w-0 flex-col justify-center rounded-xl px-3.5 py-2.5 text-left transition-shadow",
        tone === "ok" && "bg-[var(--status-green-tint)]",
        tone === "attn" && "bg-[var(--status-yellow-tint)]",
        tone === "neutral" && "bg-[var(--status-neutral-tint)]",
        onClick && cn("cursor-pointer hover:shadow-[var(--shadow-sm)]", FOCUS),
        active && onClick ? RING : "",
      )}
    >
      <span className={cn("flex items-center gap-1.5 text-[11px] font-semibold", text)}>
        <span
          className={cn(
            "grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md text-white",
            tone === "ok" && "bg-[var(--status-green)]",
            tone === "attn" && "bg-[var(--status-yellow)]",
            tone === "neutral" && "bg-[var(--status-neutral)]",
          )}
        >
          <Icon path={icon} />
        </span>
        {l}
      </span>
      <span className={cn("mt-1.5 block truncate font-display leading-6 font-semibold", tone === "neutral" ? "text-base" : "text-[22px]", text)}>{n}</span>
      <span className="block truncate text-[10.5px] text-[var(--color-text-muted)]">{s}</span>
    </Tag>
  );
}

/** The Health page's summary row: a forest-green hero (total tests with the
 * within-range / need-attention split), the two result filters, and the date
 * of the last processed report. Total / Within range / Need attention are
 * toggles for `statusFilter`; Last updated is information only. */
export function SummaryTiles({
  total,
  inRange,
  attention,
  categoryCount,
  lastUpdated,
  lastFileName,
  statusFilter,
  onFilter,
}: {
  total: number;
  inRange: number;
  attention: number;
  categoryCount: number;
  lastUpdated: string;
  lastFileName: string;
  statusFilter: HealthStatusFilter;
  onFilter: (next: HealthStatusFilter | ((current: HealthStatusFilter) => HealthStatusFilter)) => void;
}) {
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const okPct = pct(inRange);
  const attnPct = pct(attention);
  const dimOk = statusFilter === "attn";
  const dimAttn = statusFilter === "ok";

  return (
    <div className="mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-[1.7fr_1fr_1fr_1fr]">
      <button
        type="button"
        aria-pressed={statusFilter === "all"}
        onClick={() => onFilter("all")}
        className={cn(
          "col-span-2 flex flex-col justify-center rounded-xl bg-[var(--color-brand)] px-4 py-2.5 text-left text-[var(--color-brand-foreground)] transition-shadow hover:shadow-[var(--shadow-md)] md:col-span-1",
          FOCUS,
          statusFilter === "all" ? RING : "",
        )}
      >
        <span className="text-[11px] font-semibold opacity-85">Total tests · across {categoryCount} categories</span>
        <span className="mt-1 flex items-baseline gap-2">
          <span className="font-display text-[28px] leading-8 font-semibold">{total}</span>
          <span className="text-[11.5px] opacity-90">
            <b>{inRange}</b> in range · <b>{attention}</b> need attention
          </span>
        </span>
        <span className="mt-1.5 flex h-1.5 gap-[3px] overflow-hidden rounded-full" aria-hidden="true">
          <span
            className={cn("transition-opacity", dimOk && "opacity-30")}
            style={{ flex: Math.max(inRange, 0.0001), background: "#5fae80" }}
          />
          <span
            className={cn("transition-opacity", dimAttn && "opacity-30")}
            style={{ flex: Math.max(attention, 0.0001), background: "#d9ab54" }}
          />
        </span>
      </button>

      <Tile
        tone="ok"
        icon={ICON_OK}
        n={inRange}
        l="Within range"
        s={`${okPct}% of results`}
        active={statusFilter === "ok"}
        onClick={() => onFilter((f) => (f === "ok" ? "all" : "ok"))}
      />
      <Tile
        tone="attn"
        icon={ICON_ATTN}
        n={attention}
        l="Need attention"
        s={`${attnPct}% of results`}
        active={statusFilter === "attn"}
        onClick={() => onFilter((f) => (f === "attn" ? "all" : "attn"))}
      />
      <Tile tone="neutral" icon={ICON_DATE} n={lastUpdated} l="Last updated" s={lastFileName} />
    </div>
  );
}
