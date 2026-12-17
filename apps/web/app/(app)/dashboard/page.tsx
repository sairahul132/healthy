"use client";

import { useSession } from "@/lib/auth/session-context";
import { useReports } from "@/lib/reports/hooks";
import { ErrorState, LoadingState } from "@/components/ui/States";
import { Button } from "@/components/ui/Button";
import { HomeOverview } from "@/components/dashboard/HomeOverview";
import { NewUserHome } from "@/components/dashboard/NewUserHome";

export default function DashboardPage() {
  const { user } = useSession();
  const { data: reports, isLoading, refetch } = useReports();
  const healthyId = user?.healthyId ?? "—";

  // Wait for the reports so a new user never sees the returning-user layout flash by.
  if (isLoading) return <LoadingState label="Loading reports…" />;

  if (!reports) {
    return (
      <ErrorState
        title="Your reports couldn't be loaded"
        description="Check your connection, then try again."
        action={
          <Button size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        }
      />
    );
  }

  if (reports.length === 0) return <NewUserHome healthyId={healthyId} />;

  return <HomeOverview healthyId={healthyId} name={user?.name ?? null} reports={reports} />;
}
