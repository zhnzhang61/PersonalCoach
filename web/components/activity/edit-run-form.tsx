"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPut } from "@/lib/api";
import {
  BAR_ACTION,
  BAR_ACTION_PRIMARY,
  SheetBar,
} from "@/components/ui/form-rows";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  LapsResponse,
  LapsUpdateBody,
  RunActivity,
  StravaRenameResult,
  SuggestTitleResponse,
} from "@/lib/types";
import { EffortPaintEditor } from "@/components/activity/effort-paint-editor";

interface Props {
  run: RunActivity;
  onClose: () => void;
}

// A message when the Strava rename was attempted (or should have been
// possible) and did not happen; null when there is nothing to report.
function stravaProblem(result: StravaRenameResult | undefined): string | null {
  switch (result) {
    case "not_found":
      return "no Strava activity starts at this run's start time yet (Garmin → Strava sync may be lagging). Save again later.";
    case "read_only":
      return "Strava was connected without permission to edit activities. Reconnect in Setup.";
    case "error":
      return "Strava did not accept the request. Try saving again.";
    default:
      return null; // renamed · not_connected · skipped · older server
  }
}

export function EditRunForm({ run, onClose }: Props) {
  const qc = useQueryClient();
  const lapsQuery = useQuery({
    queryKey: ["runs", run.activityId, "laps"],
    queryFn: () =>
      apiGet<LapsResponse>(`/api/runs/${run.activityId}/laps`),
  });

  // Title prefill: an unnamed run gets a suggested "NYC W15D3"-style name
  // computed from its position in the training week. The suggestion loads
  // async, so edits live in nameEdit and the displayed value falls back
  // through suggestion -> Garmin name (no setState-in-effect hydration).
  const hasSavedName = Boolean(run.manual_meta?.name);
  const suggestQuery = useQuery({
    queryKey: ["runs", run.activityId, "suggest-title"],
    queryFn: () =>
      apiGet<SuggestTitleResponse>(
        `/api/runs/${run.activityId}/suggest-title`,
      ),
    enabled: !hasSavedName,
    // The suggestion is derived from every run in the activity's week, so
    // a later Garmin sync (new same-day recording, earlier run-day) can
    // change W/D/suffix. staleTime 0 refetches on every editor open
    // instead of trusting a session-long cache.
    staleTime: 0,
  });
  const [nameEdit, setNameEdit] = useState<string | null>(
    run.manual_meta?.name || null,
  );
  const name =
    nameEdit ??
    suggestQuery.data?.suggested_title ??
    run.activityName ??
    "Run";
  // Laps are often already cached when the editor opens, so Save would be
  // enabled while the suggestion is still in flight — and a quick save
  // would permanently record the Garmin default name and week 0. Gate on
  // isFetching, not isLoading: with staleTime 0 a reopened editor serves
  // cached data while a background refetch runs (isLoading false), and
  // the gate must also hold while the user is already typing a custom
  // name, because week_num is still unresolved until the fetch settles.
  // Errors settle too: the fallback chain then applies knowingly.
  const suggestionPending = !hasSavedName && suggestQuery.isFetching;
  const [notes, setNotes] = useState(run.manual_meta?.notes ?? "");
  // The server's categories are the baseline; per-lap overrides layer on top
  // until save. This avoids setState-in-effect — no hydration step needed.
  const [overrides, setOverrides] = useState<Record<number, string>>({});

  const mutation = useMutation({
    mutationFn: (body: LapsUpdateBody) =>
      apiPut<{ ok: boolean; activity_id: number; strava?: StravaRenameResult }>(
        `/api/runs/${run.activityId}/laps`,
        body as unknown as Record<string, unknown>,
      ),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["runs"] });
      qc.invalidateQueries({
        queryKey: ["runs", run.activityId, "laps"],
      });
      qc.invalidateQueries({ queryKey: ["training", "cycle-stats"] });
      // The save itself worked. Stay open only when the Strava title
      // could not be updated, so that is never a silent miss.
      if (!stravaProblem(data.strava)) onClose();
    },
  });

  const laps = lapsQuery.data?.laps ?? [];
  const categoryAt = (i: number): string =>
    overrides[i] ?? laps[i]?.category ?? "Hold Back Easy";

  const paintLaps = (indices: number[], category: string) => {
    setOverrides((prev) => {
      const next = { ...prev };
      indices.forEach((i) => {
        next[i] = category;
      });
      return next;
    });
  };

  const setAllCategories = (categories: string[]) => {
    setOverrides(Object.fromEntries(categories.map((c, i) => [i, c])));
  };

  const onSave = () => {
    if (laps.length === 0 || suggestionPending) return;
    const finalCategories = laps.map((_, i) => categoryAt(i));
    mutation.mutate({
      week_num:
        run.manual_meta?.week_num ||
        suggestQuery.data?.week_num ||
        0,
      run_name: name,
      categories: finalCategories,
      notes,
    });
  };

  // Embedded inside RunCard now (no outer Card wrapper). Caller is
  // responsible for visual chrome / Separator above this block.
  const saveBlocked =
    mutation.isPending ||
    lapsQuery.isLoading ||
    laps.length === 0 ||
    suggestionPending;

  return (
    <div className="space-y-4">
      <SheetBar
        title="Edit run"
        left={
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            className={BAR_ACTION}
          >
            Cancel
          </button>
        }
        right={
          <button
            type="button"
            onClick={onSave}
            disabled={saveBlocked}
            className={BAR_ACTION_PRIMARY}
          >
            {mutation.isPending ? "Saving…" : "Save"}
          </button>
        }
      />

      <label className="block space-y-2">
        <span className="px-1 text-callout text-muted-foreground">Name</span>
        <input
          className="min-h-12 w-full rounded-xl bg-muted/60 px-4 text-body outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={name}
          onChange={(e) => setNameEdit(e.target.value)}
        />
      </label>

      <label className="block space-y-2">
        <span className="px-1 text-callout text-muted-foreground">Notes</span>
        <textarea
          className="min-h-24 w-full resize-none rounded-xl bg-muted/60 px-4 py-3 text-body outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="How it felt, aches, pacing thoughts."
        />
      </label>

      <div className="space-y-2">
        <p className="px-1 text-callout text-muted-foreground">Effort by lap</p>
        {lapsQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : laps.length === 0 ? (
          <p className="rounded-xl bg-amber-500/10 p-4 text-callout text-amber-700 dark:text-amber-300">
            No lap data found for this run. Try syncing in Setup.
          </p>
        ) : (
          <div className="rounded-xl bg-muted/60 p-3">
            <EffortPaintEditor
              run={run}
              laps={laps}
              categories={laps.map((_, i) => categoryAt(i))}
              onPaint={paintLaps}
              onSetAll={setAllCategories}
            />
          </div>
        )}
      </div>

      {mutation.isError && (
        <p className="px-1 text-callout text-rose-700 dark:text-rose-300">
          Save failed: {(mutation.error as Error).message}
        </p>
      )}
      {mutation.isSuccess && stravaProblem(mutation.data.strava) && (
        <p className="rounded-xl bg-amber-500/10 p-4 text-callout text-amber-700 dark:text-amber-300">
          Saved here. Strava title not updated:{" "}
          {stravaProblem(mutation.data.strava)}
        </p>
      )}
    </div>
  );
}
