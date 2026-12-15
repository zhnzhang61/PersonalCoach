"use client";

import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type {
  ManualActivitiesResponse,
  RunActivity,
  RunsResponse,
} from "@/lib/types";
import { Surface, SurfaceMessage } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { RunCard } from "@/components/activity/run-card";
import { ManualActivityCard } from "@/components/activity/manual-activity-card";
import { useCurrentWeek } from "@/lib/hooks/use-current-week";

type RunItem = { kind: "run"; date: string; payload: RunActivity };
type ManualItem = {
  kind: "manual";
  date: string;
  payload: import("@/lib/types").ManualActivity;
};
type FeedItem = RunItem | ManualItem;

export function RunList() {
  const { week, isLoading: weekLoading } = useCurrentWeek();
  const range = week ? `start=${week.start}&end=${week.end}` : null;

  const runsQuery = useQuery({
    queryKey: ["runs", week?.start, week?.end],
    queryFn: () => apiGet<RunsResponse>(`/api/runs?${range}`),
    enabled: !!range,
  });

  const manualQuery = useQuery({
    queryKey: ["manual-activities", week?.start, week?.end],
    queryFn: () =>
      apiGet<ManualActivitiesResponse>(`/api/manual-activities?${range}`),
    enabled: !!range,
  });

  if (weekLoading || runsQuery.isLoading || manualQuery.isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  // Both sources failed: nothing to show but the error.
  if (runsQuery.isError && manualQuery.isError) {
    return (
      <Surface>
        <SurfaceMessage tone="error">
          Could not load activities:{" "}
          {(runsQuery.error as Error | null)?.message ?? "please retry."}
        </SurfaceMessage>
      </Surface>
    );
  }
  // One failed: keep what did load on screen and say which half is
  // missing, rather than hiding good data behind the error.
  const partialError = runsQuery.isError
    ? `Watch runs could not be loaded: ${(runsQuery.error as Error | null)?.message ?? "please retry."}`
    : manualQuery.isError
      ? `Logged activities could not be loaded: ${(manualQuery.error as Error | null)?.message ?? "please retry."}`
      : null;
  const partialNotice = partialError ? (
    <Surface>
      <SurfaceMessage tone="error">{partialError}</SurfaceMessage>
    </Surface>
  ) : null;

  const runs = runsQuery.data?.runs ?? [];
  const manuals = manualQuery.data?.activities ?? [];

  const items: FeedItem[] = [
    ...runs.map<RunItem>((r) => ({
      kind: "run",
      date: r.startTimeLocal?.slice(0, 10) ?? "",
      payload: r,
    })),
    ...manuals.map<ManualItem>((a) => ({
      kind: "manual",
      date: a.date,
      payload: a,
    })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  if (items.length === 0) {
    return (
      <div className="space-y-3">
        {partialNotice}
        <Surface>
          <SurfaceMessage>
            {partialError
              ? "Nothing else to show for this week."
              : "No activities logged this week yet."}
          </SurfaceMessage>
        </Surface>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {partialNotice}
      {/* Two cards per row on a wide screen; `items-start` so a card
          with a map preview doesn't stretch its shorter neighbour. */}
      <div className="grid gap-3 xl:grid-cols-2 xl:items-start">
        {items.map((item) =>
          item.kind === "run" ? (
            <RunCard key={item.payload.activityId} run={item.payload} />
          ) : (
            <ManualActivityCard key={item.payload.id} activity={item.payload} />
          ),
        )}
      </div>
    </div>
  );
}
