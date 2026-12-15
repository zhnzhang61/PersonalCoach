"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dumbbell, Footprints, Sparkles, Waves } from "lucide-react";
import { apiDelete, apiGet, apiPut } from "@/lib/api";
import { DetailHeader } from "@/components/detail-header";
import { Button } from "@/components/ui/button";
import { FormSheet } from "@/components/ui/form-rows";
import { Surface, SurfaceMessage } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDate } from "@/lib/format";
import type { ManualActivity, ManualActivityType } from "@/lib/types";
import {
  ManualActivityForm,
  type ManualActivityFormValues,
} from "@/components/activity/manual-activity-form";

const TYPE_META: Record<string, { label: string; Icon: typeof Footprints }> = {
  run: { label: "Run", Icon: Footprints },
  swim: { label: "Swim", Icon: Waves },
  gym: { label: "Gym", Icon: Dumbbell },
  other: { label: "Other", Icon: Sparkles },
};

const KNOWN_TYPES: ManualActivityType[] = ["run", "swim", "gym", "other"];

export default function ManualActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const qc = useQueryClient();
  const router = useRouter();
  const [editing, setEditing] = useState(false);

  // Same key shape as the run-detail page so the existing
  // `invalidateQueries({ queryKey: ["manual-activities"] })` calls in the
  // mutations below auto-refetch this on save without explicit listing.
  const detailQuery = useQuery({
    queryKey: ["manual-activities", id, "detail"],
    queryFn: () =>
      apiGet<ManualActivity>(
        `/api/manual-activities/${encodeURIComponent(id)}`,
      ),
  });

  const updateMut = useMutation({
    mutationFn: (payload: ManualActivityFormValues) =>
      apiPut<{ ok: boolean; activity: ManualActivity }>(
        `/api/manual-activities/${encodeURIComponent(id)}`,
        payload as unknown as Record<string, unknown>,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["manual-activities"] });
      setEditing(false);
    },
  });

  const deleteMut = useMutation({
    mutationFn: () =>
      apiDelete<{ ok: boolean }>(
        `/api/manual-activities/${encodeURIComponent(id)}`,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["manual-activities"] });
      router.push("/activity");
    },
  });

  if (detailQuery.isLoading) {
    return (
      <div className="type-v2 mx-auto w-full max-w-4xl px-5 pb-12 pt-3 sm:px-8 sm:pt-6">
        <Skeleton className="mb-6 h-6 w-32" />
        <Skeleton className="mb-3 h-10 w-2/3" />
        <Skeleton className="mb-2 h-4 w-1/2" />
      </div>
    );
  }

  const activity = detailQuery.data;
  if (detailQuery.isError || !activity) {
    return (
      <div className="type-v2 mx-auto w-full max-w-4xl px-5 pb-12 pt-3 sm:px-8 sm:pt-6">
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

  const meta = TYPE_META[activity.type] ?? {
    label: activity.type,
    Icon: Sparkles,
  };
  const Icon = meta.Icon;
  const safeType: ManualActivityType = (KNOWN_TYPES as string[]).includes(
    activity.type,
  )
    ? (activity.type as ManualActivityType)
    : "other";

  const facts = [
    fmtDate(activity.date, "EEE MMM d"),
    activity.distance_mi != null ? `${activity.distance_mi.toFixed(2)} mi` : null,
    activity.duration_min != null ? `${activity.duration_min} min` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="type-v2 mx-auto w-full max-w-4xl px-5 pb-12 pt-3 sm:px-8 sm:pt-6">
      <DetailHeader
        backHref="/activity"
        backLabel="Activity"
        title={meta.label}
        meta={facts}
        actions={
          <Button variant="outline" onClick={() => setEditing(true)}>
            Edit
          </Button>
        }
      />

      <div className="mt-4">
        <Surface>
          <div className="flex items-start gap-3 p-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
              <Icon className="size-5 text-muted-foreground" aria-hidden />
            </div>
            <p className="min-w-0 flex-1 whitespace-pre-wrap text-body">
              {activity.desc || (
                <span className="text-muted-foreground">No description.</span>
              )}
            </p>
          </div>
        </Surface>
      </div>

      {editing && (
        <FormSheet label="Edit activity" onClose={() => setEditing(false)}>
          <ManualActivityForm
    title="Edit activity"
    saveLabel="Save"
    initial={{
      date: activity.date,
      type: safeType,
      description: activity.desc ?? "",
      duration_min: activity.duration_min,
      distance_mi: activity.distance_mi,
      start_time: activity.start_time ?? null,
    }}
    pending={updateMut.isPending}
    deletePending={deleteMut.isPending}
    error={
      (updateMut.isError && (updateMut.error as Error).message) ||
      (deleteMut.isError && (deleteMut.error as Error).message) ||
      undefined
    }
    onSubmit={(v) => updateMut.mutate(v)}
    onDelete={() => deleteMut.mutate()}
    onCancel={() => setEditing(false)}
  />
        </FormSheet>
      )}
    </div>
  );
}
