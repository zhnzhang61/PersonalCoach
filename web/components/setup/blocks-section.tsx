"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ChevronRight, ChevronsUpDown, Plus } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { Button } from "@/components/ui/button";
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

// A form row: label on the left, the value right-aligned in the same
// 17px. One field per row, so nothing depends on two controls sharing
// a line.
// The row draws the focus ring itself: the control inside either has no
// outline (the name field) or is invisible (the date/select overlay),
// so without this a keyboard user could not see which field is active.
const ROW =
  "relative flex min-h-12 items-center justify-between gap-4 overflow-hidden px-4 first:rounded-t-xl last:rounded-b-xl has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring";
const FIELD =
  "min-w-0 flex-1 bg-transparent text-right text-body outline-none placeholder:text-muted-foreground/60";
// Native date and select controls are drawn differently by every
// browser (iOS gives a date input a minimum width and its own
// alignment — two of them side by side overlapped). So the row shows
// our own text, and the real control lies invisible on top of it: a tap
// anywhere on the row still opens the system picker, and the row looks
// the same everywhere.
const NATIVE_OVERLAY =
  "absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0";

function DateRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const d = value ? parseISO(value) : null;
  const shown = d && !Number.isNaN(d.getTime()) ? format(d, "MMM d, yyyy") : "Not set";
  return (
    <label className={ROW}>
      <span className="shrink-0 text-body">{label}</span>
      <span
        className={
          value ? "text-body tabular-nums" : "text-body text-muted-foreground"
        }
      >
        {shown}
      </span>
      <input
        type="date"
        aria-label={label}
        className={NATIVE_OVERLAY}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          // Desktop browsers only open the calendar from the (now
          // invisible) icon; ask for it. Not available everywhere, and
          // it throws without a user gesture.
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* the control still works by keyboard */
          }
        }}
      />
    </label>
  );
}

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
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-11 justify-self-start text-body text-muted-foreground disabled:opacity-50"
        >
          Cancel
        </button>
        <h4 className="text-body font-semibold">{title}</h4>
        <button
          type="button"
          onClick={submit}
          disabled={!canSubmit}
          className="min-h-11 justify-self-end text-body font-semibold text-foreground disabled:text-muted-foreground/50"
        >
          {saving ? "Saving…" : submitLabel}
        </button>
      </div>

      <div className="divide-y divide-border rounded-xl bg-muted/60">
        <label className={ROW}>
          <span className="shrink-0 text-body">Name</span>
          <input
            className={FIELD}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Fall 2026 Build"
          />
        </label>
        <DateRow label="Start" value={start} onChange={setStart} />
        <DateRow label="End" value={end} onChange={setEnd} />
        <label className={ROW}>
          <span className="shrink-0 text-body">Event</span>
          <span className="flex items-center gap-1.5 text-body capitalize">
            {event}
            <ChevronsUpDown
              className="size-4 text-muted-foreground"
              aria-hidden
            />
          </span>
          <select
            aria-label="Event"
            className={NATIVE_OVERLAY}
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
      </div>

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
          {/* Delete is its own group, like the fields above, so it reads
              as a separate action and not as a third form button. The
              confirm step swaps it for two equal buttons. */}
          {confirmDel ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmDel(false)}
                disabled={deleteMut.isPending}
                className="min-h-12 rounded-xl bg-muted/60 text-body disabled:opacity-50"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={() => deleteMut.mutate()}
                disabled={deleteMut.isPending || updateMut.isPending}
                className="min-h-12 rounded-xl bg-rose-600 text-body font-semibold text-white disabled:opacity-50"
              >
                {deleteMut.isPending ? "Deleting…" : "Delete"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDel(true)}
              disabled={updateMut.isPending}
              className="min-h-12 w-full rounded-xl bg-muted/60 text-body text-rose-700 disabled:opacity-50 dark:text-rose-400"
            >
              Delete block
            </button>
          )}
          {deleteMut.isError && (
            <p className="px-1 text-callout text-rose-700 dark:text-rose-400">
              Delete failed: {(deleteMut.error as Error).message}
            </p>
          )}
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
