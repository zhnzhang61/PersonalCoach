"use client";

import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { CycleStatsResponse } from "@/lib/types";
import { Surface, SurfaceMessage } from "@/components/ui/section";
import { StatTile } from "@/components/ui/stat-tile";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentWeek } from "@/lib/hooks/use-current-week";

// This week's totals, under the cycle/week picker on the Activity page.
export function WeekBanner() {
  const { blockId, week, isLoading } = useCurrentWeek();
  const statsQuery = useQuery({
    queryKey: ["training", "cycle-stats", blockId, week?.start, week?.end],
    queryFn: () =>
      apiGet<CycleStatsResponse>(
        `/api/training/cycle-stats?block_id=${encodeURIComponent(blockId!)}` +
          `&week_start=${week!.start}&week_end=${week!.end}`,
      ),
    enabled: !!blockId && !!week,
  });

  if (isLoading || statsQuery.isLoading) {
    return <Skeleton className="h-40 w-full rounded-2xl" />;
  }
  // TanStack Query keeps the last good data when a background refetch
  // fails, and sets isError too. The error view is only for "nothing to
  // show"; with data in hand we keep showing it.
  if (statsQuery.isError && !statsQuery.data) {
    return (
      <Surface>
        <SurfaceMessage tone="error">
          Could not load this week: {(statsQuery.error as Error).message}
        </SurfaceMessage>
      </Surface>
    );
  }

  const wk = statsQuery.data?.week;
  if (!wk) {
    return (
      <Surface>
        <SurfaceMessage>No data for this week yet.</SurfaceMessage>
      </Surface>
    );
  }

  const vsLabel =
    wk.vs_avg === 0
      ? "Same as the cycle average"
      : `${wk.vs_avg > 0 ? "+" : ""}${wk.vs_avg.toFixed(1)} mi vs cycle average`;

  // The API sends "N/A" for a week without runs.
  const hasPace = !!wk.avg_pace && wk.avg_pace !== "N/A";

  return (
    // Miles spans the row on a phone: it is the number that carries the
    // comparison line, and it leaves four tiles to fill two rows evenly.
    <Surface className="grid grid-cols-2 gap-px bg-border sm:grid-cols-5 [&>*]:bg-card">
      <StatTile
        label="Miles"
        value={wk.miles.toFixed(1)}
        unit="mi"
        hint={vsLabel}
        className="col-span-2 sm:col-span-1"
      />
      <StatTile label="Runs" value={`${wk.runs}`} />
      <StatTile
        label="Avg pace"
        value={hasPace ? wk.avg_pace : "—"}
        unit={hasPace ? "/mi" : undefined}
      />
      <StatTile
        label="Avg HR"
        value={wk.avg_hr > 0 ? `${wk.avg_hr}` : "—"}
        unit={wk.avg_hr > 0 ? "bpm" : undefined}
      />
      <StatTile
        label="Elevation"
        value={wk.elevation_ft > 0 ? `${wk.elevation_ft.toLocaleString()}` : "—"}
        unit={wk.elevation_ft > 0 ? "ft" : undefined}
      />
    </Surface>
  );
}
