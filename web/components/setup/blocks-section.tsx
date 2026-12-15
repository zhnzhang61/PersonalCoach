"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ChevronRight, Plus, X } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BLOCK_PRIMARY_EVENTS,
  type BlockCreateBody,
  type BlockPrimaryEvent,
  type BlocksResponse,
  type BlockUpdateBody,
  type TrainingBlock,
} from "@/lib/types";

const SELECT_CLASS =
  "w-full appearance-none rounded-md border border-border bg-background px-3 py-2 text-body focus:outline-none focus:ring-2 focus:ring-warm-accent/40";

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function plusWeeksIso(weeks: number): string {
  const d = new Date();
  d.setDate(d.getDate() + weeks * 7);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

interface BlockFormProps {
  initial?: Partial<TrainingBlock>;
  onSubmit: (b: BlockCreateBody) => void;
  onCancel: () => void;
  saving: boolean;
  error?: string;
  submitLabel: string;
}

function BlockForm({
  initial,
  onSubmit,
  onCancel,
  saving,
  error,
  submitLabel,
}: BlockFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [start, setStart] = useState(initial?.start_date ?? todayIso());
  const [end, setEnd] = useState(initial?.end_date ?? plusWeeksIso(16));
  const [event, setEvent] = useState<BlockPrimaryEvent>(
    (initial?.primary_event as BlockPrimaryEvent) ?? "running",
  );

  const submit = () => {
    onSubmit({
      name: name.trim(),
      start_date: start,
      end_date: end,
      primary_event: event,
    });
  };

  return (
    <div className="space-y-3">
      <label className="flex flex-col gap-1">
        <span className="text-callout text-muted-foreground">Name</span>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Fall 2026 Marathon Build"
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-callout text-muted-foreground">Start</span>
          <Input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-callout text-muted-foreground">End</span>
          <Input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-callout text-muted-foreground">Primary event</span>
        <select
          className={SELECT_CLASS}
          value={event}
          onChange={(e) => setEvent(e.target.value as BlockPrimaryEvent)}
        >
          {BLOCK_PRIMARY_EVENTS.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
      </label>

      {error && (
        <p className="text-callout text-rose-700 dark:text-rose-300">{error}</p>
      )}

      <div className="flex gap-2">
        <Button
          className="flex-1"
          onClick={submit}
          disabled={saving || !name.trim() || !start || !end}
        >
          {saving ? "Saving…" : submitLabel}
        </Button>
        <Button variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function BlockRow({ block }: { block: TrainingBlock }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  const updateMut = useMutation({
    mutationFn: (body: BlockUpdateBody) =>
      apiPut<{ ok: boolean }>(
        `/api/training/blocks/${encodeURIComponent(block.id)}`,
        body as unknown as Record<string, unknown>,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["training", "blocks"] });
      qc.invalidateQueries({ queryKey: ["training", "weeks"] });
      qc.invalidateQueries({ queryKey: ["training", "cycle-stats"] });
      setEditing(false);
    },
  });

  const deleteMut = useMutation({
    mutationFn: () =>
      apiDelete<{ ok: boolean }>(
        `/api/training/blocks/${encodeURIComponent(block.id)}`,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["training", "blocks"] });
      qc.invalidateQueries({ queryKey: ["training", "weeks"] });
      qc.invalidateQueries({ queryKey: ["training", "cycle-stats"] });
      setConfirmDel(false);
    },
  });

  // One list row. Tapping it opens the form in place; Delete lives in
  // the form. The row used to carry an edit and a delete button, which
  // left the dates half the width and put a destructive control one
  // slip of the thumb from the edit one.
  if (editing) {
    return (
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h4 className="text-body font-semibold">Edit block</h4>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setConfirmDel(false);
            }}
            className="-m-2 grid size-11 place-items-center text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>
        <BlockForm
          initial={block}
          saving={updateMut.isPending}
          error={
            updateMut.isError ? (updateMut.error as Error).message : undefined
          }
          submitLabel="Save"
          onSubmit={(body) => updateMut.mutate(body)}
          onCancel={() => {
            setEditing(false);
            setConfirmDel(false);
          }}
        />
        <div className="border-t border-border pt-3">
          {confirmDel ? (
            <div className="flex items-center gap-2">
              <Button
                variant="destructive"
                className="flex-1"
                onClick={() => deleteMut.mutate()}
                disabled={deleteMut.isPending || updateMut.isPending}
              >
                {deleteMut.isPending ? "Deleting…" : "Delete this block"}
              </Button>
              <Button
                variant="outline"
                onClick={() => setConfirmDel(false)}
                disabled={deleteMut.isPending}
              >
                Keep
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDel(true)}
              disabled={updateMut.isPending}
              className="min-h-11 text-callout text-rose-700 disabled:opacity-50 dark:text-rose-400"
            >
              Delete block…
            </button>
          )}
          {deleteMut.isError && (
            <p className="mt-2 text-callout text-rose-700 dark:text-rose-400">
              Delete failed: {(deleteMut.error as Error).message}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-muted/30"
      aria-label={`Edit block ${block.name}`}
    >
      <div className="min-w-0">
        <p className="truncate text-body font-semibold">{block.name}</p>
        <p className="flex flex-wrap gap-x-1.5 text-callout tabular-nums text-muted-foreground">
          <span>{formatRange(block.start_date, block.end_date)}</span>
          {block.primary_event && (
            <span className="capitalize">· {block.primary_event}</span>
          )}
        </p>
      </div>
      <ChevronRight
        className="size-5 shrink-0 text-muted-foreground"
        aria-hidden
      />
    </button>
  );
}

// "Jun 1 – Nov 1, 2026"; a block that crosses New Year shows both years
// in short form ("Dec 25 '25 – Apr 19 '26") so the line still fits a
// phone row with the event type after it.
// Display formatting only; the stored dates stay ISO.
function formatRange(startIso: string, endIso: string): string {
  const a = parseISO(startIso);
  const b = parseISO(endIso);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
    return `${startIso} → ${endIso}`;
  }
  if (a.getFullYear() === b.getFullYear()) {
    return `${format(a, "MMM d")} – ${format(b, "MMM d, yyyy")}`;
  }
  return `${format(a, "MMM d ''yy")} – ${format(b, "MMM d ''yy")}`;
}

export function BlocksSection() {
  const qc = useQueryClient();
  const blocksQuery = useQuery({
    queryKey: ["training", "blocks"],
    queryFn: () => apiGet<BlocksResponse>("/api/training/blocks"),
  });
  const [creating, setCreating] = useState(false);

  const createMut = useMutation({
    mutationFn: (body: BlockCreateBody) =>
      apiPost<{ ok: boolean; id: string }>(
        "/api/training/blocks",
        body as unknown as Record<string, unknown>,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["training", "blocks"] });
      qc.invalidateQueries({ queryKey: ["training", "weeks"] });
      setCreating(false);
    },
  });

  const blocks = blocksQuery.data?.blocks ?? [];

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-heading">Training blocks</h2>
        {!creating && (
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={() => setCreating(true)}
          >
            <Plus className="size-4" />
            New
          </Button>
        )}
      </div>

      {creating && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-body font-semibold">New block</h4>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="-m-2 grid size-11 place-items-center text-muted-foreground hover:text-foreground"
                aria-label="Close"
              >
                <X className="size-5" />
              </button>
            </div>
            <BlockForm
              saving={createMut.isPending}
              error={
                createMut.isError
                  ? (createMut.error as Error).message
                  : undefined
              }
              submitLabel="Create"
              onSubmit={(body) => createMut.mutate(body)}
              onCancel={() => setCreating(false)}
            />
          </CardContent>
        </Card>
      )}

      {blocksQuery.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : blocksQuery.isError ? (
        <p className="text-callout text-rose-700 dark:text-rose-400">
          Could not load blocks: {(blocksQuery.error as Error).message}
        </p>
      ) : blocks.length === 0 ? (
        <p className="text-callout text-muted-foreground">No blocks yet.</p>
      ) : (
        // One card, one row per block, hairlines between — a list reads
        // as a list; five separate cards read as five unrelated things.
        <Card className="overflow-hidden py-0">
          <ul className="divide-y divide-border">
            {blocks.map((b) => (
              <li key={b.id}>
                <BlockRow block={b} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="px-1 text-caption text-muted-foreground">
        A training block is one cycle (e.g. a marathon build). Runs
        auto-attach to whichever block covers their date.
      </p>
    </section>
  );
}
