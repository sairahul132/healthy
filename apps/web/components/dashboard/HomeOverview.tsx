"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { LabReport } from "@/lib/api/types";
import { useAttentionSummary, useHealthTrends } from "@/lib/health/hooks";
import { useMedicines } from "@/lib/medicines/hooks";
import { useAccessRequests, useSharingSessions } from "@/lib/sharing/hooks";
import { getCategory } from "@/lib/health/categories";
import { formatDate } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { Icon } from "@/components/layout/icons";
import { Logomark } from "@/components/layout/Logo";
import { AttentionResults } from "@/components/dashboard/AttentionResults";

const ENDING_SOON_MS = 7 * 24 * 60 * 60 * 1000;

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function Panel({
  title,
  href,
  linkLabel,
  className,
  children,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "@container overflow-hidden rounded-2xl border bg-[var(--color-surface)]",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5 sm:px-6">
        <h2 className="font-display text-[17px] font-medium text-[var(--color-text)]">{title}</h2>
        {href ? (
          <Link href={href} className="text-xs font-semibold text-[var(--color-accent)] hover:underline">
            {linkLabel}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="px-5 py-5 text-[13px] text-[var(--color-text-muted)] sm:px-6">{children}</p>;
}

function reportSummary(report: LabReport) {
  if (report.status === "FAILED") return "Processing failed";
  if (report.status !== "COMPLETED") return "Processing…";
  if (report.resultCount === 0) return "No tests extracted";
  if (report.abnormalCount === 0) return "All within range";
  return `${report.abnormalCount} outside range`;
}

/** Home for someone with at least one report. */
export function HomeOverview({
  healthyId,
  name,
  reports,
}: {
  healthyId: string;
  name: string | null;
  reports: LabReport[];
}) {
  const attention = useAttentionSummary();
  const { data: trends } = useHealthTrends();
  const { data: medicines } = useMedicines();
  const { data: sessions } = useSharingSessions();
  const { data: requests } = useAccessRequests(true);
  const [now] = useState(() => Date.now());

  const completed = reports.filter((r) => r.status === "COMPLETED");
  const areaCount = new Set(completed.flatMap((r) => r.categories)).size;
  const results = attention.data?.results ?? [];
  const outsideCount = attention.data?.abnormalCount ?? 0;
  const activeShares = sessions?.filter((s) => s.status === "active");
  const endingSoon = (activeShares ?? []).filter(
    (s) => new Date(s.expiresAt).getTime() - now < ENDING_SOON_MS,
  );
  const requestCount = requests?.length ?? 0;
  const firstName = name?.trim().split(/\s+/)[0];

  const summary = [
    outsideCount > 0 ? `${plural(outsideCount, "result")} outside range` : null,
    requestCount > 0 ? `${plural(requestCount, "access request")} to review` : null,
  ].filter(Boolean);

  const counts = [
    { label: "Reports", value: reports.length, href: "/reports" },
    { label: "Health areas", value: areaCount, href: "/health" },
    { label: "Medicines", value: medicines?.filter((m) => m.active).length, href: "/medicines" },
    { label: "Active shares", value: activeShares?.length, href: "/share" },
  ];

  const actions = [
    ...(requests ?? []).map((r) => ({
      id: r.id,
      title: "Access request",
      detail: `${r.recipientIdentifierMasked} asked to view ${getCategory(r.category).label}`,
      button: "Review",
    })),
    ...endingSoon.map((s) => ({
      id: s.id,
      title: "Share ending soon",
      detail: `${s.recipientIdentifierMasked} · ends ${formatDate(s.expiresAt)}`,
      button: "Manage",
    })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight font-medium tracking-tight text-[var(--color-text)]">
            {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-text-muted)]">
            {summary.length > 0 ? `${summary.join(" and ")}.` : "Here is your health at a glance."}
          </p>
        </div>
        <Link
          href="/reports/upload"
          className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--color-brand)] px-5 py-2.5 text-[13px] font-semibold text-[var(--color-brand-foreground)] transition-colors hover:bg-[var(--color-brand-hover)]"
        >
          <Icon name="reports" width={16} height={16} />
          Upload report
        </Link>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          {results.length > 0 ? (
            <AttentionResults results={results} total={outsideCount} trends={trends} />
          ) : (
            <Panel title="Results outside range" href="/health" linkLabel="View health">
              <Note>
                {attention.isLoading
                  ? "Checking your results…"
                  : attention.isError
                    ? "Your results couldn\u2019t be loaded. Refresh to try again."
                    : completed.some((r) => r.resultCount > 0)
                      ? "Nothing flagged. Your latest results are all within range."
                      : "Results appear here once a report has been processed."}
              </Note>
            </Panel>
          )}

          <Panel title="Recent reports" href="/reports" linkLabel="View all" className="flex-1">
            {reports.slice(0, 3).map((report) => (
              <Link
                key={report.id}
                href={`/reports/${report.id}`}
                className="flex items-center gap-3.5 border-b px-5 py-3 last:border-b-0 hover:bg-[var(--color-surface-muted)]/50 sm:px-6"
              >
                <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-[9px] bg-[var(--color-surface-muted)] text-[var(--color-brand)]">
                  <Icon name="reports" width={17} height={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-[var(--color-text)]">{report.fileName}</p>
                  <p className="truncate text-[11.5px] text-[var(--color-text-faint)]">
                    {report.categories.map((c) => getCategory(c).label).join(", ") || "—"}
                  </p>
                </div>
                <span className="hidden w-32 text-[11.5px] text-[var(--color-text-faint)] @md:block">
                  {reportSummary(report)}
                </span>
                <span className="shrink-0 text-[11.5px] text-[var(--color-text-faint)]">
                  {formatDate(report.collectionDate ?? report.uploadedAt)}
                </span>
              </Link>
            ))}
          </Panel>
        </div>

        <div className="flex flex-col gap-4">
          <div className="overflow-hidden rounded-2xl border bg-[var(--color-surface)]">
            <div className="bg-[var(--color-brand)] px-5.5 py-5">
              <div className="flex items-center justify-between">
                <p className="text-[10.5px] font-bold tracking-[0.16em] text-[var(--color-accent-bright)] uppercase">
                  Healthy ID
                </p>
                <Logomark inverted className="h-7 w-7" />
              </div>
              <p className="mt-4 font-display text-[1.45rem] font-medium tracking-[0.07em] text-[var(--color-brand-foreground)]">
                {healthyId}
              </p>
              <div aria-hidden="true" className="mt-3 h-px bg-[var(--color-brand-foreground)]/15" />
              <p className="pt-3 text-xs text-[var(--color-brand-foreground)]/65">
                Private by default. Nothing is shared unless you choose.
              </p>
            </div>
            <div className="grid grid-cols-2">
              {counts.map((count) => (
                <Link
                  key={count.label}
                  href={count.href}
                  className="border-b px-5.5 py-3 odd:border-r hover:bg-[var(--color-surface-muted)]/50 [&:nth-child(n+3)]:border-b-0"
                >
                  <span className="block font-display text-2xl font-medium text-[var(--color-text)]">
                    {count.value ?? "—"}
                  </span>
                  <span className="text-xs text-[var(--color-text-faint)]">{count.label}</span>
                </Link>
              ))}
            </div>
          </div>

          <Panel title="Needs your action" className="flex-1">
            {actions.length === 0 ? (
              <Note>{requests && sessions ? "Nothing needs your attention." : "—"}</Note>
            ) : (
              actions.map((action) => (
                <div key={action.id} className="flex items-center justify-between gap-3 border-b px-5 py-3 last:border-b-0">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[var(--color-text)]">{action.title}</p>
                    <p className="text-[11.5px] break-words text-[var(--color-text-faint)]">{action.detail}</p>
                  </div>
                  <Link
                    href="/share"
                    className="shrink-0 rounded-lg border px-3 py-1 text-xs font-semibold text-[var(--color-brand)] hover:bg-[var(--color-surface-muted)]"
                  >
                    {action.button}
                  </Link>
                </div>
              ))
            )}
          </Panel>
        </div>
      </div>

      <p className="text-[11px] text-[var(--color-text-faint)]">
        Healthy reflects only what you have uploaded.
      </p>
    </div>
  );
}
