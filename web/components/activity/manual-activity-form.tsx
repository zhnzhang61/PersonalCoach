"use client";

import { useState } from "react";
import {
  BAR_ACTION,
  BAR_ACTION_PRIMARY,
  DateRow,
  DeleteGroup,
  FormGroup,
  SheetBar,
  TextRow,
  TimeRow,
} from "@/components/ui/form-rows";
import { Segmented } from "@/components/ui/segmented";
import type { ManualActivityType } from "@/lib/types";

const TYPES: { value: ManualActivityType; label: string }[] = [
  { value: "run", label: "Run" },
  { value: "swim", label: "Swim" },
  { value: "gym", label: "Gym" },
  { value: "other", label: "Other" },
];

export interface ManualActivityFormValues {
  date: string;
  type: ManualActivityType;
  description: string;
  duration_min: number | null;
  distance_mi: number | null;
  start_time: string | null;
}

export interface ManualActivityFormInitial {
  date?: string;
  type?: ManualActivityType;
  description?: string;
  duration_min?: number | null;
  distance_mi?: number | null;
  start_time?: string | null;
}

interface Props {
  title: string;
  initial?: ManualActivityFormInitial;
  saveLabel?: string;
  pending?: boolean;
  error?: string;
  // Always provided. Called with form values on Save.
  onSubmit: (values: ManualActivityFormValues) => void;
  onCancel: () => void;
  // Optional. When provided, a destructive trash-can button is shown.
  onDelete?: () => void;
  deletePending?: boolean;
}

function localTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function ManualActivityForm({
  title,
  initial,
  saveLabel = "Save",
  pending = false,
  error,
  onSubmit,
  onCancel,
  onDelete,
  deletePending = false,
}: Props) {
  const [type, setType] = useState<ManualActivityType>(initial?.type ?? "gym");
  const [date, setDate] = useState(initial?.date ?? localTodayIso());
  const [desc, setDesc] = useState(initial?.description ?? "");
  const [duration, setDuration] = useState(
    initial?.duration_min != null ? String(initial.duration_min) : "",
  );
  const [distance, setDistance] = useState(
    initial?.distance_mi != null ? String(initial.distance_mi) : "",
  );
  const [startTime, setStartTime] = useState(initial?.start_time ?? "");
  const [confirmDel, setConfirmDel] = useState(false);
  const showDistance = type === "run" || type === "swim";

  // Duration and distance are plain text rows; Number("abc") is NaN,
  // which would be sent as null and silently clear the field. Flag the
  // row and block Save instead.
  const badNumber = (raw: string) => {
    const t = raw.trim();
    if (t === "") return false;
    const n = Number(t);
    return !Number.isFinite(n) || n < 0;
  };
  const durationBad = badNumber(duration);
  const distanceBad = showDistance && badNumber(distance);
  const numberError = durationBad || distanceBad;

  const submit = () => {
    if (numberError) return;
    onSubmit({
      date,
      type,
      description: desc,
      // Trim first: "  " is empty (null), not Number("  ") === 0.
      duration_min: duration.trim() ? Number(duration.trim()) : null,
      distance_mi:
        distance.trim() && showDistance ? Number(distance.trim()) : null,
      // Empty string → null so the activity stays an all-day event
      // instead of getting pinned to 00:00.
      start_time: startTime || null,
    });
  };

  // Grouped form (type system v2): Cancel and Save either side of the
  // title, one field per row, Delete as its own group with a confirm.
  return (
    <div className="space-y-4">
      <SheetBar
        title={title}
        left={
          <button
            type="button"
            onClick={onCancel}
            disabled={pending || deletePending}
            className={BAR_ACTION}
          >
            Cancel
          </button>
        }
        right={
          <button
            type="button"
            onClick={submit}
            disabled={pending || deletePending || numberError}
            className={BAR_ACTION_PRIMARY}
          >
            {pending ? "Saving…" : saveLabel}
          </button>
        }
      />

      <Segmented
        label="Activity type"
        options={TYPES}
        value={type}
        onChange={setType}
      />

      <FormGroup>
        <DateRow label="Date" value={date} onChange={setDate} />
        <TimeRow
          label="Start time"
          value={startTime ?? ""}
          onChange={setStartTime}
        />
        <TextRow
          label="Duration"
          value={duration}
          onChange={setDuration}
          placeholder="None"
          suffix="min"
          inputMode="decimal"
          invalid={durationBad}
        />
        {showDistance && (
          <TextRow
            label="Distance"
            value={distance}
            onChange={setDistance}
            placeholder="None"
            suffix="mi"
            inputMode="decimal"
            invalid={distanceBad}
          />
        )}
      </FormGroup>

      {numberError && (
        <p className="px-1 text-callout text-rose-700 dark:text-rose-300">
          Duration and distance must be numbers.
        </p>
      )}

      <label className="block space-y-2">
        <span className="px-1 text-callout text-muted-foreground">
          Description
        </span>
        <textarea
          className="min-h-24 w-full resize-none rounded-xl bg-muted/60 px-4 py-3 text-body outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring"
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="What did you do?"
        />
      </label>

      {error && (
        <p className="px-1 text-callout text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      {onDelete && (
        <DeleteGroup
          label="Delete activity"
          confirming={confirmDel}
          onAsk={() => setConfirmDel(true)}
          onCancel={() => setConfirmDel(false)}
          onConfirm={onDelete}
          pending={deletePending}
          disabled={pending}
        />
      )}
    </div>
  );
}
