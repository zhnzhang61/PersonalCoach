"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { apiGet } from "@/lib/api";
import { ChevronRight } from "lucide-react";
import { Surface } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDate } from "@/lib/format";
import type { RunActivity, WeatherSnapshot } from "@/lib/types";

// react-leaflet imports leaflet at module load, and leaflet touches `window`
// during init — so we hold it back from SSR. Skeleton during hydration.
const RunMap = dynamic(
  () => import("@/components/activity/run-map").then((m) => m.RunMap),
  {
    ssr: false,
    loading: () => <Skeleton className="h-64 w-full" />,
  },
);

function metersToMi(m?: number): number {
  return (m ?? 0) / 1609.34;
}

export function RunCard({ run }: { run: RunActivity }) {
  const meta = run.manual_meta ?? {};
  const name = meta.name || run.activityName || "Run";
  const dateStr = run.startTimeLocal?.slice(0, 10);
  const distMi = metersToMi(run.distance);
  const elevFt = Math.round((run.elevationGain ?? 0) * 3.281);
  const breakdown = meta.category_stats ?? [];

  const weatherQuery = useQuery({
    queryKey: ["runs", run.activityId, "weather"],
    queryFn: () => apiGet<WeatherSnapshot>(`/api/runs/${run.activityId}/weather`),
    staleTime: Infinity,
    retry: false,
  });
  const w = weatherQuery.data;

  // Drop "feels like" if it's within ~2°F of the dry temp — same threshold
  // as the old WeatherStrip used.
  const showFeels =
    w?.apparent_temperature_f != null &&
    w.temperature_f != null &&
    Math.abs(w.apparent_temperature_f - w.temperature_f) >= 2;

  const datePart = dateStr ? fmtDate(dateStr, "EEE MMM d") : "—";
  const weatherSegments: string[] = [];
  if (w?.temperature_f != null) {
    weatherSegments.push(
      showFeels
        ? `${Math.round(w.temperature_f)}°F (feels ${Math.round(w.apparent_temperature_f!)}°F)`
        : `${Math.round(w.temperature_f)}°F`,
    );
  }
  if (w?.humidity_pct != null) weatherSegments.push(`${w.humidity_pct}% humidity`);

  // Two sizes: the run's name in 17px semibold, every supporting line
  // (when and weather, distance and climb, the effort split) in 15px.
  return (
    <Link
      href={`/activity/${run.activityId}`}
      className="block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Surface className="transition-colors hover:bg-muted/30">
        <div className="space-y-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="min-w-0 truncate text-body font-semibold">{name}</h3>
            <ChevronRight
              className="mt-0.5 size-5 shrink-0 text-muted-foreground"
              aria-hidden
            />
          </div>
          <div className="text-callout text-muted-foreground">
            <p>{[datePart, ...weatherSegments].join(" · ")}</p>
            <p className="tabular-nums">
              {distMi.toFixed(2)} mi
              {elevFt > 0 ? ` · ${elevFt.toLocaleString()} ft gain` : ""}
            </p>
          </div>
          {breakdown.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {breakdown.map((c) => (
                <li
                  key={c.category}
                  className="rounded-full bg-muted px-2.5 py-1 text-callout tabular-nums"
                >
                  {c.category} · {c.distance_mi.toFixed(1)} mi · {c.pace}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="border-t border-border p-2">
          <RunMap activityId={run.activityId} interactive={false} />
        </div>
      </Surface>
    </Link>
  );
}
