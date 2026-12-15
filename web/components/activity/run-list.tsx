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

  // Nothing at all to show: both sources failed and neither has data
  // from an earlier load. (After a failed background refetch TanStack
  // Query keeps the last good data and sets isError as well; that case
  // falls through and lists what it has under the notice below.)
  if (
    runsQuery.isError &&
    manualQuery.isError &&
    !runsQuery.data &&
    !manualQuery.data
  ) {
    return (
      <Surface>
        <SurfaceMessage tone="error">
          Could not load activities:{" "}
          {(runsQuery.error as Error | null)?.message ?? "please retry."}
        </SurfaceMessage>
      </Surface>
    );
  }
  // Something failed but there is data to show: keep it on screen and
  // say what is missing or possibly out of date.
  const msg = (e: unknown) => (e as Error | null)?.message ?? "please retry.";
  const partialError =
    runsQuery.isError && manualQuery.isError
      ? `Could not refresh activities, showing the last loaded list: ${msg(runsQuery.error)}`
      : runsQuery.isError
        ? `Watch runs could not be ${runsQuery.data ? "refreshed" : "loaded"}: ${msg(runsQuery.error)}`
        : manualQuery.isError
          ? `Logged activities could not be ${manualQuery.data ? "refreshed" : "loaded"}: ${msg(manualQuery.error)}`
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
