"use client";

import { useEffect, useRef } from "react";
import { formatDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

function ArrowButton({ label, direction, disabled, onClick }: { label: string; direction: "prev" | "next"; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-40 disabled:hover:text-[var(--color-text-muted)]"
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={direction === "prev" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
      </svg>
    </button>
  );
}

/** "Your test history": every completed report date as a chip. Selecting one
 * shows the panel as of that day; ‹ › step between reports and "Back to
 * latest" returns to the newest. */
export function HistoryChips({
  dates,
  viewingDate,
  onSelect,
}: {
  dates: string[];
  viewingDate: string | null;
  onSelect: (date: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const selectedIndex = Math.max(0, dates.indexOf(viewingDate ?? ""));
  const latestIndex = dates.length - 1;
  const isLatest = selectedIndex === latestIndex;

  // Keep the chosen chip in view inside the row only — never scroll the page.
  useEffect(() => {
    const list = listRef.current;
    const chip = activeRef.current;
    if (!list || !chip) return;
    const target = chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2;
    list.scrollTo({ left: Math.max(target, 0), behavior: "smooth" });
  }, [selectedIndex, dates.length]);

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2">
      <div>
        <h2 className="text-[12px] font-semibold text-[var(--color-text)]">Test history</h2>
        <p className="text-[10.5px] text-[var(--color-text-faint)]">
          Report {selectedIndex + 1} of {dates.length}
        </p>
      </div>

      <div className="flex min-w-[220px] flex-1 items-center gap-1.5">
        <ArrowButton label="Previous report" direction="prev" disabled={selectedIndex === 0} onClick={() => onSelect(dates[selectedIndex - 1]!)} />
        <div ref={listRef} className="relative flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {dates.map((date, index) => {
            const selected = index === selectedIndex;
            const parsed = new Date(date);
            const dayMonth = parsed.toLocaleDateString(undefined, { day: "2-digit", month: "short" });
            const year = parsed.toLocaleDateString(undefined, { year: "numeric" });
            return (
              <button
                key={date}
                ref={selected ? activeRef : undefined}
                type="button"
                onClick={() => onSelect(date)}
                aria-label={`View as of ${formatDate(date)}`}
                aria-pressed={selected}
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]",
                  selected
                    ? "border-[var(--color-brand)] bg-[var(--color-brand)] text-[var(--color-brand-foreground)]"
                    : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]",
                )}
              >
                {dayMonth}
                <span className="ml-1 text-[9.5px] opacity-70">{year}</span>
              </button>
            );
          })}
        </div>
        <ArrowButton label="Next report" direction="next" disabled={isLatest} onClick={() => onSelect(dates[selectedIndex + 1]!)} />
        {isLatest ? (
          <span className="ml-1 hidden shrink-0 text-[11px] font-bold text-[var(--color-accent)] sm:inline">● Latest</span>
        ) : (
          <button
            type="button"
            onClick={() => onSelect(dates[latestIndex]!)}
            className="ml-1 shrink-0 rounded-full border border-[var(--color-accent)] bg-[var(--color-accent-tint)] px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            Back to latest
          </button>
        )}
      </div>
    </div>
  );
}
