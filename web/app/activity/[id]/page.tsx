"use client";

import { use, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ExternalLink } from "lucide-react";
import { apiGet } from "@/lib/api";
import { DetailHeader } from "@/components/detail-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormSheet } from "@/components/ui/form-rows";
import { Surface, SurfaceMessage } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDate } from "@/lib/format";
import type {
  RunActivity,
  RunDetailResponse,
  RunVerdict,
  StravaStatus,
  VerdictAnchor,
  WeatherSnapshot,
} from "@/lib/types";
import { AskAiButton } from "@/components/activity/ask-ai-button";
import { EditRunForm } from "@/components/activity/edit-run-form";
import { RunFullStats } from "@/components/activity/run-full-stats";
import { TelemetryCharts } from "@/components/activity/telemetry-charts";
import {
  RunVerdicts,
  useRunVerdicts,
} from "@/components/activity/run-verdicts";
import {
  RunSummaryBlock,
  isTreadmillRun,
} from "@/components/activity/run-summary-block";

const RunMap = dynamic(
  () => import("@/components/activity/run-map").then((m) => m.RunMap),
  {
    ssr: false,
    loading: () => <Skeleton className="h-72 w-full" />,
  },
);

export default function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const activityId = Number(id);

  // Key shape mirrors the other run sub-resources (weather/route/laps/
  // telemetry) so EditRunForm's `invalidateQueries({ queryKey: ["runs"] })`
  // refetches this after a save without needing its own explicit entry.
  const detailQuery = useQuery({
    queryKey: ["runs", activityId, "detail"],
    queryFn: () => apiGet<RunDetailResponse>(`/api/runs/${activityId}`),
    enabled: Number.isFinite(activityId),
  });

  const run: RunActivity | undefined = detailQuery.data?.run;

  const weatherQuery = useQuery({
    queryKey: ["runs", activityId, "weather"],
    queryFn: () => apiGet<WeatherSnapshot>(`/api/runs/${activityId}/weather`),
    staleTime: Infinity,
    retry: false,
    enabled: Number.isFinite(activityId),
  });

  // Strava link shows only once the account is connected (Setup).
  const stravaQuery = useQuery({
    queryKey: ["strava", "status"],
    queryFn: () => apiGet<StravaStatus>("/api/strava/status"),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const [editing, setEditing] = useState(false);

  if (detailQuery.isLoading) {
    return (
      <div className="type-v2 mx-auto w-full max-w-4xl px-5 pb-12 pt-3 sm:px-8 sm:pt-6 lg:max-w-6xl">
        <Skeleton className="mb-6 h-6 w-32" />
        <Skeleton className="mb-3 h-10 w-2/3" />
        <Skeleton className="mb-2 h-4 w-1/2" />
        <Skeleton className="mb-6 h-4 w-1/3" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (detailQuery.isError || !run) {
    return (
      <div className="type-v2 mx-auto w-full max-w-4xl px-5 pb-12 pt-3 sm:px-8 sm:pt-6 lg:max-w-6xl">
        <DetailHeader backHref="/activity" backLabel="Activity" />
        <div className="mt-4">
          <Surface>
            <SurfaceMessage tone="error">
              Could not load this activity.
            </SurfaceMessage>
          </Surface>
        </div>
      </div>
    );
  }

  const meta = run.manual_meta ?? {};
  const name = meta.name || run.activityName || "Run";
  const dateStr = run.startTimeLocal?.slice(0, 10);
  const w = weatherQuery.data;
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

  return (
    <div className="type-v2 mx-auto w-full max-w-4xl px-5 pb-12 pt-3 sm:px-8 sm:pt-6 lg:max-w-6xl">
      <DetailHeader
        backHref="/activity"
        backLabel="Activity"
        title={name}
        meta={[datePart, ...weatherSegments].join(" · ")}
        actions={
          <>
            {stravaQuery.data?.connected && (
              <a
                href={`/api/runs/${activityId}/strava/open`}
                target="_blank"
                rel="noreferrer"
                data-slot="button"
                className={buttonVariants({ variant: "outline" })}
              >
                <ExternalLink className="size-4" />
                Strava
              </a>
            )}
            <Button variant="outline" onClick={() => setEditing(true)}>
              Edit
            </Button>
          </>
        }
      />

      {editing && (
        <FormSheet label="Edit run" onClose={() => setEditing(false)}>
          <EditRunForm run={run} onClose={() => setEditing(false)} />
        </FormSheet>
      )}

      {meta.notes ? (
        <div className="mt-4">
          <Surface>
            <p className="whitespace-pre-wrap p-4 text-body">{meta.notes}</p>
          </Surface>
        </div>
      ) : null}

      <div className="mt-4">
        <AskAiButton
          activityId={activityId}
          runDate={dateStr ?? null}
          runName={name}
        />
      </div>

      <div className="mt-6 space-y-6">
        {/* Block 1: map for outdoor runs; treadmill runs have no GPS, so
            no block at all. Block 2 (RunSummaryBlock) is the one shared
            module: headline stats + effort chips + per-lap effort bars —
            GPS-fed outdoors, model-fed on the treadmill. Block 3: the
            verdict rows (always visible — they're the headline
            judgments) with the telemetry charts folded beneath as
            their receipts. */}
        {/* Desktop: map and summary share a row (the map grows to the
            summary's height); charts and tables below use the full
            width. Phone: everything stacks in this order. */}
        {isTreadmillRun(run) ? (
          <RunSummaryBlock run={run} activityId={activityId} />
        ) : (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <RunMap activityId={activityId} fill />
            <RunSummaryBlock run={run} activityId={activityId} />
          </div>
        )}
        <TelemetrySection run={run} activityId={activityId} />
        {/* Block 4: the full record — lap table with every column, all
            summary numbers, time in zones, best efforts. What used to
            need a trip to Garmin Connect. */}
        <RunFullStats activityId={activityId} />
      </div>
    </div>
  );
}

// Verdict rows + the telemetry drawer. Tapping an anchored verdict
// opens the drawer and highlights that window on the chart — the
// sentence up top, its receipt below.
function TelemetrySection({
  run,
  activityId,
}: {
  run: RunActivity;
  activityId: number;
}) {
  // Open by default. The drawer holds the charts that answer "what
  // actually happened on this run" — folding it shut cost a tap on
  // every visit for content the user opens every time anyway.
  const [open, setOpen] = useState(true);
  const [highlight, setHighlight] = useState<VerdictAnchor | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const verdictsQuery = useRunVerdicts(activityId);

  // Same key as the page's detail query — React Query dedupes, so this
  // is a cache read, not a second fetch. Lap durations are wall-clock
  // and honest on both run types (only lap *distances* are wrist
  // guesses indoors).
  const detail = useQuery({
    queryKey: ["runs", activityId, "detail"],
    queryFn: () => apiGet<RunDetailResponse>(`/api/runs/${activityId}`),
    enabled: Number.isFinite(activityId),
  });
  const laps = (detail.data?.laps ?? []) as { duration: number }[];
  const categories = run.manual_meta?.lap_categories ?? [];
  const receipts = (verdictsQuery.data?.verdicts ?? [])
    .filter((v) => v.status === "attention" && v.anchor != null)
    .map((v) => v.anchor as VerdictAnchor);
  const lrVerdict = verdictsQuery.data?.verdicts.find(
    (v) => v.key === "lr_asymmetry",
  );
  const lrThirdsDetail = (lrVerdict?.data.detail as string | undefined) ?? null;

  const onAnchorClick = (v: RunVerdict) => {
    setHighlight(v.anchor);
    setOpen(true);
    // Defer the scroll until the drawer content has rendered.
    requestAnimationFrame(() => {
      drawerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <>
      <RunVerdicts activityId={activityId} onAnchorClick={onAnchorClick} />
      <div
        className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10"
        ref={drawerRef}
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left"
          aria-expanded={open}
        >
          <span className="text-body font-semibold">Telemetry</span>
          <ChevronDown
            className={
              "size-5 shrink-0 text-muted-foreground transition-transform" +
              (open ? " rotate-180" : "")
            }
            aria-hidden
          />
        </button>
        {open && (
          <div className="border-t border-border p-3">
            <TelemetryCharts
              activityId={activityId}
              laps={laps}
              categories={categories}
              receipts={receipts}
              highlight={highlight}
              lrThirdsDetail={lrThirdsDetail}
              treadmill={isTreadmillRun(run)}
            />
          </div>
        )}
      </div>
    </>
  );
}
