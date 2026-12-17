import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { LabResult, TestTrend } from "@/lib/api/types";
import { getCategory } from "@/lib/health/categories";
import { attentionRank, toneFor, type Tone } from "@/lib/health/status-engine";
import { cn } from "@/lib/utils/cn";

const LIMIT = 5;

const TONE_COLOR: Record<Tone, string> = {
  success: "var(--status-green)",
  warning: "var(--status-yellow)",
  critical: "var(--status-red)",
  neutral: "var(--status-neutral)",
};

function tint(percent: number) {
  return `color-mix(in srgb, var(--tone) ${percent}%, var(--color-surface))`;
}

/** The value before this one, from the live trend so it stays right after a
 * report is deleted. Skipped when the trend is plotted in a different unit. */
function previousValue(result: LabResult, trends: TestTrend[] | undefined) {
  const points = trends?.find((t) => t.canonicalTestName === result.canonicalTestName)?.points;
  if (!points || points.length < 2) return null;
  const latest = points[points.length - 1];
  return latest.value === result.value ? points[points.length - 2].value : null;
}

/** Low, normal and high zones, with the value marked and its zone shaded. */
function Gauge({ result }: { result: LabResult }) {
  const { referenceLow: low, referenceHigh: high, value } = result;
  if (low === null || high === null || low >= high) {
    return (
      <p className="text-[11.5px] text-[var(--color-text-faint)]">
        {result.referenceText || "No reference range"}
      </p>
    );
  }
  const position = Math.min(97, Math.max(3, 30 + ((value - low) / (high - low)) * 40));
  const plain = "var(--color-surface-muted)";
  return (
    <div className="relative h-6">
      <div className="grid h-1 grid-cols-[30fr_40fr_30fr] gap-[3px]">
        <span className="rounded-full" style={{ background: value < low ? tint(30) : plain }} />
        <span className="rounded-full bg-[var(--status-green)]/40" />
        <span className="rounded-full" style={{ background: value > high ? tint(30) : plain }} />
      </div>
      <span
        className="absolute -top-[3px] -ml-[5px] h-2.5 w-2.5 rounded-full border-2 bg-[var(--tone)]"
        style={{
          left: `${position}%`,
          borderColor: "var(--color-surface)",
          boxShadow: "0 0 0 1px var(--tone)",
        }}
      />
      {[
        { at: "30%", limit: low },
        { at: "70%", limit: high },
      ].map(({ at, limit }) => (
        <span
          key={at}
          className="absolute top-2 -translate-x-1/2 text-[10px] text-[var(--color-text-faint)]"
          style={{ left: at }}
        >
          {limit}
        </span>
      ))}
    </div>
  );
}

function distance(result: LabResult, critical: boolean): ReactNode {
  const { referenceLow: low, referenceHigh: high, value, unit } = result;
  const above = high !== null && value > high;
  const limit = above ? high : low !== null && value < low ? low : null;
  if (limit === null) return null;
  if (critical) return `${above ? "Above" : "Below"} the limit of ${limit}`;
  return (
    <>
      <b className="font-semibold text-[var(--tone)]">
        {Number(Math.abs(value - limit).toPrecision(3))} {unit}
      </b>{" "}
      {above ? "above" : "below"} the limit
    </>
  );
}

function Tile({
  result,
  previous,
  wide,
}: {
  result: LabResult;
  previous: number | null;
  wide: boolean;
}) {
  const tone = toneFor(result.status.direction);
  const critical = tone === "critical";

  const heading = (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold text-[var(--color-text)]">{result.canonicalTestName}</p>
        <p className="truncate text-[11px] text-[var(--color-text-faint)]">
          {getCategory(result.category).label}
          {previous !== null && previous !== result.value
            ? ` · ${result.value > previous ? "↑" : "↓"} from ${previous}`
            : ""}
        </p>
      </div>
      <span
        className="rounded-full px-2 py-px text-[10px] font-semibold whitespace-nowrap"
        style={
          critical
            ? { background: "var(--tone)", color: "var(--color-surface)" }
            : { background: tint(12), color: "var(--tone)" }
        }
      >
        {result.status.label}
      </span>
    </div>
  );
  const value = (
    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
      <p
        className={cn(
          "font-display text-[1.375rem] leading-none",
          critical ? "text-[var(--tone)]" : "text-[var(--color-text)]",
        )}
      >
        {result.value}
        <span className="ml-1 font-sans text-[10.5px] text-[var(--color-text-faint)]">{result.unit}</span>
      </p>
      <p className="text-[11px] text-[var(--color-text-muted)]">{distance(result, critical)}</p>
    </div>
  );

  return (
    <Link
      href={`/health/${result.category}?filter=attention`}
      className={cn(
        "rounded-xl border px-4 py-3 transition-shadow hover:shadow-sm",
        wide
          ? "grid gap-2.5 @md:col-span-2 @md:grid-cols-2 @md:items-center @md:gap-7"
          : "flex flex-col gap-2.5",
      )}
      // Inline, because the global `* { border-color }` rule beats utility classes.
      style={
        {
          "--tone": TONE_COLOR[tone],
          background: critical ? tint(6) : "var(--color-surface)",
          borderColor: critical ? tint(28) : undefined,
        } as CSSProperties
      }
    >
      {wide ? (
        <>
          <div className="flex flex-col gap-2">
            {heading}
            {value}
          </div>
          <Gauge result={result} />
        </>
      ) : (
        <>
          {heading}
          {value}
          <Gauge result={result} />
        </>
      )}
    </Link>
  );
}

/** The five most urgent out-of-range results, critical ones first. */
export function AttentionResults({
  results,
  total,
  trends,
}: {
  results: LabResult[];
  total: number;
  trends: TestTrend[] | undefined;
}) {
  const shown = [...results]
    .sort((a, b) => attentionRank(a.status.direction) - attentionRank(b.status.direction))
    .slice(0, LIMIT);
  const regular = shown.filter((r) => toneFor(r.status.direction) !== "critical");
  // An odd tile out takes the full row instead of leaving a gap.
  const lastOdd = regular.length % 2 === 1 ? regular[regular.length - 1] : null;

  return (
    <section className="@container">
      <div className="mb-2.5 flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[17px] leading-tight font-medium text-[var(--color-text)]">
            {total === 1 ? "1 result needs your attention" : `${total} results need your attention`}
          </h2>
          <p className="mt-0.5 text-[11.5px] text-[var(--color-text-faint)]">
            Latest result for each test, most urgent first
          </p>
        </div>
        <Link href="/health" className="shrink-0 text-xs font-semibold text-[var(--color-accent)] hover:underline">
          View health
        </Link>
      </div>

      <div className="grid gap-2 @md:grid-cols-2">
        {shown.map((result) => (
          <Tile
            key={result.id}
            result={result}
            previous={previousValue(result, trends)}
            wide={toneFor(result.status.direction) === "critical" || result === lastOdd}
          />
        ))}
      </div>

      {total > shown.length ? (
        <Link
          href="/health?filter=attention"
          className="mt-2 block rounded-xl border py-2 text-center text-[12px] font-semibold text-[var(--color-brand)] hover:bg-[var(--color-surface)]"
        >
          Show {total - shown.length} more {total - shown.length === 1 ? "result" : "results"}
        </Link>
      ) : null}
    </section>
  );
}
