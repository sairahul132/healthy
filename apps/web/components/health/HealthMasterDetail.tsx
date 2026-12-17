"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { HealthCategoryId } from "@/lib/api/types";
import { useHealthCategories, useHealthTrends } from "@/lib/health/hooks";
import { useReports } from "@/lib/reports/hooks";
import { latestPointAsOf } from "@/lib/health/as-of";
import type { HealthStatusFilter } from "@/lib/health/status-filter";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { HistoryChips } from "@/components/health/HistoryChips";
import { SummaryTiles } from "@/components/health/SummaryTiles";
import { TestCardGrid } from "@/components/health/TestCardGrid";
import { TestDetailModal } from "@/components/health/TestDetailModal";
import { TestDetailPane } from "@/components/health/TestDetailPane";
import { formatDate } from "@/lib/utils/format";

/** The Health page: every test as a card grouped by body system; selecting
 * a card opens that test's full picture (value, range, trend, explainer,
 * recent results) in a dialog. A "your test history" scrubber lets you see
 * what each test showed as of any past report. Uses the app's one
 * site-wide theme.
 *
 * `initialCategoryId` scrolls to that category's section on load (the
 * `/health/[id]` deep link, e.g. a report's category chip).
 * `initialStatusFilter` seeds the stat-tile filter, e.g. so the dashboard's
 * "Outside range" list can land directly on the "Need attention" card. */
export function HealthMasterDetail({
  initialCategoryId,
  initialStatusFilter = "all",
}: {
  initialCategoryId?: HealthCategoryId;
  initialStatusFilter?: HealthStatusFilter;
}) {
  const { data: categories, isLoading: categoriesLoading, isError, refetch } = useHealthCategories();
  const { data: trends, isLoading: trendsLoading } = useHealthTrends();
  const { data: reports } = useReports();
  const queryClient = useQueryClient();

  // Health data only changes once a report finishes processing, which happens
  // after the upload call returns. useReports polls while anything is in
  // flight, so when the set of completed reports changes (a new one lands, or
  // one is removed) refetch the categories and trends — every card and graph
  // then redraws from the new readings without a manual refresh.
  const completedReportKey = useMemo(
    () =>
      reports
        ? reports
            .filter((r) => r.status === "COMPLETED")
            .map((r) => r.id)
            .sort()
            .join(",")
        : null,
    [reports],
  );
  const previousReportKey = useRef<string | null>(null);
  useEffect(() => {
    // Skip the initial load — the health queries were just fetched alongside it.
    if (previousReportKey.current !== null && completedReportKey !== null && completedReportKey !== previousReportKey.current) {
      queryClient.invalidateQueries({ queryKey: ["health"] });
    }
    if (completedReportKey !== null) previousReportKey.current = completedReportKey;
  }, [completedReportKey, queryClient]);

  const sortedTrends = useMemo(
    () => [...(trends ?? [])].sort((a, b) => a.canonicalTestName.localeCompare(b.canonicalTestName)),
    [trends],
  );

  const reportDates = useMemo(() => {
    const dates = new Set<string>();
    for (const report of reports ?? []) {
      if (report.status === "COMPLETED" && report.collectionDate) dates.add(report.collectionDate);
    }
    return Array.from(dates).sort();
  }, [reports]);

  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [viewingDate, setViewingDate] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<HealthStatusFilter>(initialStatusFilter);

  const effectiveViewingDate = viewingDate ?? reportDates.at(-1) ?? null;

  const selectedTrend = selectedCode ? sortedTrends.find((t) => t.canonicalCode === selectedCode) : undefined;
  const selectedCategory = categories?.find((c) => c.id === selectedTrend?.category);
  const closeDetail = useCallback(() => setSelectedCode(null), []);

  const hasData = sortedTrends.length > 0;
  useEffect(() => {
    if (!initialCategoryId || !hasData) return;
    document.getElementById(`health-category-${initialCategoryId}`)?.scrollIntoView({ block: "start" });
  }, [initialCategoryId, hasData]);

  const lastReport = useMemo(() => {
    const completed = (reports ?? []).filter((r) => r.status === "COMPLETED");
    return [...completed].sort((a, b) => (b.collectionDate ?? "").localeCompare(a.collectionDate ?? ""))[0];
  }, [reports]);

  if (categoriesLoading || trendsLoading) return <LoadingState label="Loading your health categories…" />;
  if (isError) {
    return (
      <ErrorState
        description="We couldn't load your health categories."
        action={
          <Button size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        }
      />
    );
  }
  if (!categories || categories.length === 0) {
    return (
      <EmptyState
        title="Nothing here yet"
        description="Upload a report to see your results organized by body system."
      />
    );
  }

  const totalTests = sortedTrends.length;
  const latestDirections = sortedTrends.map(
    (t) => latestPointAsOf(t.points, effectiveViewingDate)?.status.direction,
  );
  const inRangeCount = latestDirections.filter((d) => d === "NORMAL").length;
  const attentionCount = latestDirections.filter(
    (d) => d === "HIGH" || d === "LOW" || d === "CRITICAL_HIGH" || d === "CRITICAL_LOW",
  ).length;

  return (
    <div>
      <span className="text-[11px] font-bold tracking-[0.16em] text-[var(--color-accent)] uppercase">
        Your results, organized
      </span>
      <h1 className="mt-1.5 font-display text-[28px] font-medium text-[var(--color-text)]">Health</h1>
      <p className="mt-1 text-[13.5px] text-[var(--color-text-muted)]">
        Every test at a glance — select a card to see its full picture.
      </p>

      <SummaryTiles
        total={totalTests}
        inRange={inRangeCount}
        attention={attentionCount}
        categoryCount={categories.length}
        lastUpdated={lastReport ? formatDate(lastReport.collectionDate) : "—"}
        lastFileName={lastReport?.fileName ?? "No reports yet"}
        statusFilter={statusFilter}
        onFilter={setStatusFilter}
      />

      {reportDates.length > 1 ? (
        <HistoryChips dates={reportDates} viewingDate={effectiveViewingDate} onSelect={setViewingDate} />
      ) : null}

      <div className="mt-4">
        <TestCardGrid
          categories={categories}
          trends={sortedTrends}
          onSelect={setSelectedCode}
          viewingDate={effectiveViewingDate}
          statusFilter={statusFilter}
        />
      </div>

      {selectedTrend && selectedCategory ? (
        <TestDetailModal label={`${selectedTrend.canonicalTestName} details`} onClose={closeDetail}>
          <TestDetailPane trend={selectedTrend} category={selectedCategory} viewingDate={effectiveViewingDate} />
        </TestDetailModal>
      ) : null}
    </div>
  );
}
