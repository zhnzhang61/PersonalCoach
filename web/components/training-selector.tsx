"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type {
  BlocksResponse,
  TrainingWeek,
  WeeksResponse,
} from "@/lib/types";
import { SelectRow } from "@/components/ui/select-row";
import { Surface, SurfaceMessage } from "@/components/ui/section";
import { useTrainingSelection } from "@/lib/hooks/use-training-selection";

function pickDefaultWeek(weeks: TrainingWeek[], today: string): TrainingWeek | null {
  if (weeks.length === 0) return null;
  for (const w of weeks) {
    if (w.start <= today && today <= w.end) return w;
  }
  // Today past the block: last week. Today before the block: first week.
  if (today > weeks[weeks.length - 1].end) return weeks[weeks.length - 1];
  return weeks[0];
}

export function TrainingSelector() {
  const { blockId, weekLabel, hydrated, setBlockId, setWeekLabel } =
    useTrainingSelection();

  const blocksQuery = useQuery({
    queryKey: ["training", "blocks"],
    queryFn: () => apiGet<BlocksResponse>("/api/training/blocks"),
  });

  const weeksQuery = useQuery({
    queryKey: ["training", "weeks", blockId],
    queryFn: () =>
      apiGet<WeeksResponse>(
        `/api/training/weeks?block_id=${encodeURIComponent(blockId!)}`,
      ),
    enabled: hydrated && !!blockId,
  });

  // Default block: prefer the server's "today's block" if nothing stored.
  useEffect(() => {
    if (!hydrated) return;
    const blocks = blocksQuery.data?.blocks ?? [];
    if (blocks.length === 0) return;
    if (blockId && blocks.some((b) => b.id === blockId)) return;
    const next = blocksQuery.data?.active_block_id ?? blocks[0].id;
    setBlockId(next);
  }, [hydrated, blocksQuery.data, blockId, setBlockId]);

  // Default week: today's week within the current block.
  useEffect(() => {
    if (!hydrated) return;
    const weeks = weeksQuery.data?.weeks ?? [];
    if (weeks.length === 0) return;
    if (weekLabel && weeks.some((w) => w.label === weekLabel)) return;
    const today = new Date().toISOString().slice(0, 10);
    const pick = pickDefaultWeek(weeks, today);
    if (pick) setWeekLabel(pick.label);
  }, [hydrated, weeksQuery.data, weekLabel, setWeekLabel]);

  const blocks = blocksQuery.data?.blocks ?? [];
  const weeks = weeksQuery.data?.weeks ?? [];

  if (blocksQuery.isLoading) {
    return <div className="h-24 w-full animate-pulse rounded-2xl bg-muted/50" />;
  }

  // TanStack Query keeps the last good data when a background refetch
  // fails, and sets isError too. The error view is only for "nothing to
  // show"; with data in hand we keep showing it.
  if (blocksQuery.isError && !blocksQuery.data) {
    return (
      <Surface>
        <SurfaceMessage tone="error">
          Could not load training blocks:{" "}
          {(blocksQuery.error as Error).message}
        </SurfaceMessage>
      </Surface>
    );
  }

  if (blocks.length === 0) {
    return (
      <Surface>
        <SurfaceMessage>
          No training blocks yet. Create one in Setup to get started.
        </SurfaceMessage>
      </Surface>
    );
  }

  const block = blocks.find((b) => b.id === blockId);
  return (
    <Surface className="divide-y divide-border">
      <SelectRow
        label="Cycle"
        value={blockId ?? ""}
        display={block?.name ?? "Choose"}
        onChange={setBlockId}
        options={blocks.map((b) => ({ value: b.id, label: b.name }))}
      />
      <SelectRow
        label="Week"
        value={weekLabel ?? ""}
        display={weekLabel ?? "—"}
        onChange={setWeekLabel}
        options={weeks.map((w) => ({ value: w.label, label: w.label }))}
        disabled={weeks.length === 0}
      />
    </Surface>
  );
}
