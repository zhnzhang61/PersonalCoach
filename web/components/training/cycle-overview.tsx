"use client";

import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Surface, SurfaceMessage } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { apiGet } from "@/lib/api";
import type { CycleStatsResponse } from "@/lib/types";
import { useCurrentWeek } from "@/lib/hooks/use-current-week";

const chartConfig = {
  miles: { label: "Miles", color: "var(--chart-1)" },
} satisfies ChartConfig;

// Content of the "Cycle" section on the Training page (the page supplies
// the heading and the cycle/week picker above it). Three surfaces: the
// totals, the effort table, the weekly bars. Inside each, a 15px
// semibold line names the block and everything else is 15 or 13.
export function CycleOverview() {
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
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }
  // TanStack Query keeps the last good data when a background refetch
  // fails, and sets isError too. The error view is only for "nothing to
  // show"; with data in hand we keep showing it.
  if (statsQuery.isError && !statsQuery.data) {
    return (
      <Surface>
        <SurfaceMessage tone="error">
          Could not load cycle stats: {(statsQuery.error as Error).message}
        </SurfaceMessage>
      </Surface>
    );
  }
  const data = statsQuery.data;
  if (!data) {
    return (
      <Surface>
        <SurfaceMessage>No cycle data yet.</SurfaceMessage>
      </Surface>
    );
  }

  const cy = data.cycle;
  const currentLabel = `W${data.week.week_num}`;

  return (
    <>
      {/* gap-px over a border-coloured background draws the hairlines
          between tiles without each tile knowing its position. */}
      <Surface className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4 [&>*]:bg-card">
        <StatTile label="Total miles" value={cy.total_miles} />
        <StatTile label="Runs" value={cy.total_runs} />
        <StatTile label="Hours" value={cy.total_hours} />
        <StatTile label="Avg per week" value={cy.avg_weekly_miles} unit="mi" />
        <StatTile label="Avg pace" value={cy.avg_pace} unit="/mi" />
        <StatTile label="Avg HR" value={cy.avg_hr || "—"} unit="bpm" />
        <StatTile
          label="Elevation"
          value={cy.elevation_ft.toLocaleString()}
          unit="ft"
        />
        <StatTile label="Longest run" value={cy.longest_run} unit="mi" />
      </Surface>

      {cy.category_breakdown.length > 0 && (
        <Surface className="p-4">
          <p className="text-callout font-semibold">Effort distribution</p>
          {/* Phone shows the four columns that fit at 15px; share of
              total and elevation join from sm up. */}
          <table className="mt-2 w-full text-left text-callout">
            <thead className="text-caption text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-2 pr-2 font-normal">Effort</th>
                <th className="py-2 pr-2 text-right font-normal">Miles</th>
                <th className="hidden py-2 pr-2 text-right font-normal sm:table-cell">
                  Share
                </th>
                <th className="py-2 pr-2 text-right font-normal">Pace</th>
                <th className="py-2 text-right font-normal sm:pr-2">HR</th>
                <th className="hidden py-2 text-right font-normal sm:table-cell">
                  Elev (ft)
                </th>
              </tr>
            </thead>
            <tbody>
              {cy.category_breakdown.map((row) => (
                <tr
                  key={row.effort}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="py-2 pr-2">{row.effort}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    {row.miles.toFixed(1)}
                  </td>
                  <td className="hidden py-2 pr-2 text-right tabular-nums sm:table-cell">
                    {row.pct_of_total.toFixed(0)}%
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    {row.avg_pace}
                  </td>
                  <td className="py-2 text-right tabular-nums sm:pr-2">
                    {row.avg_hr ?? "—"}
                  </td>
                  <td className="hidden py-2 text-right tabular-nums sm:table-cell">
                    {row.elevation_ft != null
                      ? `${row.elevation_ft.toLocaleString()}`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      )}

      {data.weekly_miles.length > 0 && (
        <Surface className="p-4">
          <p className="text-callout font-semibold">Weekly miles</p>
          <ChartContainer config={chartConfig} className="mt-2 h-44 w-full">
            <BarChart data={data.weekly_miles}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={6}
                fontSize={11}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={6}
                fontSize={11}
                width={32}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="miles" radius={[3, 3, 0, 0]}>
                {data.weekly_miles.map((w) => (
                  <Cell
                    key={w.label}
                    fill={
                      w.label === currentLabel
                        ? "var(--chart-2)"
                        : "var(--chart-1)"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        </Surface>
      )}
    </>
  );
}
