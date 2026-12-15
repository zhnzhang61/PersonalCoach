"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ChevronRight, Plus } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  BAR_ACTION,
  BAR_ACTION_PRIMARY,
  ChoiceRow,
  DateRow,
  DeleteGroup,
  FormGroup,
  SheetBar,
  TextRow,
} from "@/components/ui/form-rows";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BLOCK_PRIMARY_EVENTS,
  type BlockCreateBody,
  type BlockPrimaryEvent,
  type BlocksResponse,
  type BlockUpdateBody,
  type TrainingBlock,
} from "@/lib/types";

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
  title: string;
  initial?: Partial<TrainingBlock>;
  onSubmit: (b: BlockCreateBody) => void;
  onCancel: () => void;
  saving: boolean;
  error?: string;
  submitLabel: string;
  // Rendered under the fields (the edit form puts Delete here).
  children?: React.ReactNode;
}

// Layout follows the iOS edit sheet: Cancel and the confirming action
// are plain text buttons either side of the title (so neither is a
// big bar and they never compete in size), the fields are one grouped
// list, and anything destructive is its own group below.
function BlockForm({
  title,
  initial,
  onSubmit,
  onCancel,
  saving,
  error,
  submitLabel,
  children,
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
  const canSubmit = !saving && !!name.trim() && !!start && !!end;

  return (
    <div className="space-y-4">
      <SheetBar
        title={title}
        left={
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className={BAR_ACTION}
          >
            Cancel
          </button>
        }
        right={
          <button
            type="button"
            onClick={submit}
            disabled={!canSubmit}
            className={BAR_ACTION_PRIMARY}
          >
            {saving ? "Saving…" : submitLabel}
          </button>
        }
      />

      <FormGroup>
        <TextRow
          label="Name"
          value={name}
          onChange={setName}
          placeholder="Fall 2026 Build"
        />
        <DateRow label="Start" value={start} onChange={setStart} />
        <DateRow label="End" value={end} onChange={setEnd} />
        <ChoiceRow
          label="Event"
          value={event}
          onChange={setEvent}
          options={BLOCK_PRIMARY_EVENTS}
        />
      </FormGroup>

      {error && (
        <p className="px-1 text-callout text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      {children}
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
    const close = () => {
      setEditing(false);
      setConfirmDel(false);
    };
    return (
      <div className="p-4">
        <BlockForm
          title="Edit block"
          initial={block}
          saving={updateMut.isPending}
          error={
            updateMut.isError ? (updateMut.error as Error).message : undefined
          }
          submitLabel="Save"
          onSubmit={(body) => updateMut.mutate(body)}
          onCancel={close}
        >
          <DeleteGroup
            label="Delete block"
            confirming={confirmDel}
            onAsk={() => setConfirmDel(true)}
            onCancel={() => setConfirmDel(false)}
            onConfirm={() => deleteMut.mutate()}
            pending={deleteMut.isPending}
            disabled={updateMut.isPending}
            error={
              deleteMut.isError
                ? `Delete failed: ${(deleteMut.error as Error).message}`
                : undefined
            }
          />
        </BlockForm>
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
          <CardContent className="p-4">
            <BlockForm
              title="New block"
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
