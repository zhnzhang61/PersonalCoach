"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiDelete, apiPost, apiPut } from "@/lib/api";
import type { PlannedWorkout, PlannedWorkoutType } from "@/lib/types";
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

// Edit/create modal for planned workouts (PR P4b).
//
// Two modes (single component, just controlled by `mode` prop):
//   • "create" — POST /api/planned-workouts. `initial` is null;
//     defaults: `date` = today, `type` = "easy", everything else
//     empty.
//   • "edit"  — PUT  /api/planned-workouts/{id}. `initial` pre-fills.
//
// The form is the same in both modes. Save uses upsert semantics on
// the backend: only the fields the user actually changed get sent
// (PUT), or the whole shape on POST. The backend dual-writes Google
// Cal on both paths.
//
// Layout: on a phone the editor takes the whole screen (header and
// action bar stay put, the fields scroll between them) because the
// notes carry the full session description and a half-height sheet
// showed only three lines of it. From `sm` up it is a centred dialog.
// The notes box grows with its text, so the whole description is
// readable without scrolling inside a small box.
//
// Delete is only shown in edit mode (you can't delete what hasn't
// been created) and asks once before it acts.

// Full screen on a phone, a centred dialog from `sm` up. Shared with the
// read view (workout-sheet.tsx) so opening Edit from it does not jump.
export const SHEET_BACKDROP =
  "fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-6";
export const SHEET_PANEL =
  "flex h-dvh w-full flex-col bg-card shadow-xl sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-xl";

const TYPES: PlannedWorkoutType[] = [
  "easy",
  "tempo",
  "interval",
  "long",
  "run",
  "swim",
  "gym",
  "other",
];

interface EditWorkoutModalProps {
  mode: "create" | "edit";
  initial: PlannedWorkout | null;
  defaultDate: string;
  // Bounds for the date picker — matches the parent card's 14-day
  // window. Without these, saving for a date outside the window
  // makes the row silently disappear from the list (it's still
  // stored, but the UpcomingWorkouts query won't pull it).
  minDate: string;
  maxDate: string;
  onClose: () => void;
  onSaved: () => void;
}

interface FormState {
  date: string;
  type: PlannedWorkoutType;
  target_pace_min_mi: string;
  target_hr: string;
  distance_mi: string;
  duration_min: string;
  notes: string;
}

function toForm(w: PlannedWorkout | null, defaultDate: string): FormState {
  return {
    date: w?.date ?? defaultDate,
    type: (w?.type as PlannedWorkoutType) ?? "easy",
    target_pace_min_mi:
      w?.target_pace_min_mi != null ? String(w.target_pace_min_mi) : "",
    target_hr: w?.target_hr != null ? String(w.target_hr) : "",
    distance_mi: w?.distance_mi != null ? String(w.distance_mi) : "",
    duration_min: w?.duration_min != null ? String(w.duration_min) : "",
    notes: w?.notes ?? "",
  };
}

export function EditWorkoutModal({
  mode,
  initial,
  defaultDate,
  minDate,
  maxDate,
  onClose,
  onSaved,
}: EditWorkoutModalProps) {
  const [form, setForm] = useState<FormState>(() => toForm(initial, defaultDate));
  const [confirmDel, setConfirmDel] = useState(false);

  // Close on Escape — small but expected, and the alternative
  // (clicking outside the panel) doesn't work well on mobile.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Grow the notes box to fit its text. Height is reset first so the
  // box can also shrink when text is removed.
  const notesRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = notesRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [form.notes]);

  // Parse a target-pace input that may be either decimal min/mi
  // ("7.5") or mm:ss ("7:30"). Runners naturally read pace as mm:ss
  // so the UI accepts both. Returns null on unparseable input — the
  // caller treats null the same as empty for "drop this field" /
  // "clear this field" semantics.
  function parsePace(raw: string): number | null {
    const s = raw.trim();
    if (s === "") return null;
    const colon = s.indexOf(":");
    if (colon !== -1) {
      const m = Number(s.slice(0, colon));
      const sec = Number(s.slice(colon + 1));
      if (
        !Number.isFinite(m) || !Number.isFinite(sec) ||
        m < 0 || sec < 0 || sec >= 60
      ) {
        return null;
      }
      return m + sec / 60;
    }
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function buildBody(): Record<string, unknown> {
    // Numeric optional fields: empty string → null (clear-on-save
    // semantics on the backend's optional fields). Required fields
    // (date + type) always present.
    const out: Record<string, unknown> = {
      date: form.date,
      type: form.type,
    };
    // target_pace_min_mi handled separately — it accepts mm:ss
    // syntax alongside decimal. Other numerics are plain non-
    // negative numbers.
    const plainNumeric = ["target_hr", "distance_mi", "duration_min"] as const;
    for (const k of plainNumeric) {
      const raw = form[k].trim();
      if (raw === "") {
        // On edit, send null to explicitly clear. On create, just
        // omit so we don't ship null over the validation (matches
        // P4a's create endpoint which uses exclude_none=True).
        if (mode === "edit") out[k] = null;
      } else {
        const n = Number(raw);
        // Reject negatives — backend now enforces this too but
        // client-side gate gives instant feedback via the
        // disabled-Save state below.
        if (Number.isFinite(n) && n >= 0) out[k] = n;
      }
    }
    // Pace: try mm:ss first, fall back to decimal. parsePace
    // collapses "7:30" → 7.5 client-side so the backend only ever
    // sees the canonical decimal form.
    const paceRaw = form.target_pace_min_mi.trim();
    if (paceRaw === "") {
      if (mode === "edit") out.target_pace_min_mi = null;
    } else {
      const parsed = parsePace(paceRaw);
      if (parsed !== null) out.target_pace_min_mi = parsed;
    }
    // Notes ALWAYS sent (even empty) so users can clear a saved
    // note — same pattern as TodaysCheckin (codex P2 lesson from #80).
    out.notes = form.notes.trim();
    return out;
  }

  // Block save when pace input is non-empty but unparseable — the
  // silent-clear case. Without this, typing "7:30:foo" in pace and
  // hitting Save would clear a previously-pinned target.
  const paceParseError =
    form.target_pace_min_mi.trim() !== "" &&
    parsePace(form.target_pace_min_mi) === null;

  // Distance, duration and HR are typed into plain text rows (so a
  // unit can sit beside the value), which means nothing stops "abc".
  // buildBody drops what it cannot parse, so without this check Save
  // would succeed while quietly keeping the old value. Flag the row and
  // block Save instead.
  const badNumber = (raw: string) => {
    const t = raw.trim();
    if (t === "") return false;
    const n = Number(t);
    return !Number.isFinite(n) || n < 0;
  };
  const numberErrors = {
    distance_mi: badNumber(form.distance_mi),
    duration_min: badNumber(form.duration_min),
    target_hr: badNumber(form.target_hr),
  };
  const anyNumberError =
    numberErrors.distance_mi ||
    numberErrors.duration_min ||
    numberErrors.target_hr;

  const save = useMutation({
    mutationFn: () => {
      const body = buildBody();
      if (mode === "create") {
        return apiPost("/api/planned-workouts", body);
      } else {
        return apiPut(`/api/planned-workouts/${initial!.id}`, body);
      }
    },
    onSuccess: () => onSaved(),
  });

  const del = useMutation({
    mutationFn: () => apiDelete(`/api/planned-workouts/${initial!.id}`),
    onSuccess: () => onSaved(),
  });

  const busy = save.isPending || del.isPending;
  const mutationError = [
    (save.error as Error | null)?.message,
    (del.error as Error | null)?.message,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={SHEET_BACKDROP}
      onClick={(e) => {
        // Click on backdrop (not the panel) closes the modal.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`type-v2 ${SHEET_PANEL}`}>
        <div className="shrink-0 border-b border-border px-5 pb-1 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 sm:pt-2">
          <SheetBar
            title={mode === "create" ? "New workout" : "Edit workout"}
            left={
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className={BAR_ACTION}
              >
                Cancel
              </button>
            }
            right={
              <button
                type="button"
                onClick={() => save.mutate()}
                // Block Save when EITHER mutation is in flight (Save then
                // Delete, or the reverse, would race: PUT on a deleted
                // row, or DELETE orphaning the calendar event), and when
                // pace is unparseable (it would silently clear a stored
                // target).
                disabled={busy || paceParseError || anyNumberError}
                className={BAR_ACTION_PRIMARY}
              >
                {save.isPending ? "Saving…" : mode === "create" ? "Add" : "Save"}
              </button>
            }
          />
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
          <FormGroup>
            <DateRow
              label="Date"
              value={form.date}
              min={minDate}
              max={maxDate}
              onChange={(v) => setForm((f) => ({ ...f, date: v }))}
            />
            <ChoiceRow
              label="Type"
              value={form.type}
              options={TYPES}
              onChange={(v) => setForm((f) => ({ ...f, type: v }))}
            />
          </FormGroup>

          <FormGroup>
            <TextRow
              label="Distance"
              value={form.distance_mi}
              onChange={(v) => setForm((f) => ({ ...f, distance_mi: v }))}
              placeholder="None"
              suffix="mi"
              inputMode="decimal"
              invalid={numberErrors.distance_mi}
            />
            <TextRow
              label="Duration"
              value={form.duration_min}
              onChange={(v) => setForm((f) => ({ ...f, duration_min: v }))}
              placeholder="None"
              suffix="min"
              inputMode="numeric"
              invalid={numberErrors.duration_min}
            />
            {/* Pace accepts mm:ss or decimal min/mi; a plain text field so
                the colon survives (a number field strips it or goes
                empty, which buildBody would read as "clear this"). */}
            <TextRow
              label="Target pace"
              value={form.target_pace_min_mi}
              onChange={(v) =>
                setForm((f) => ({ ...f, target_pace_min_mi: v }))
              }
              placeholder="7:30"
              suffix="/mi"
              inputMode="text"
              invalid={paceParseError}
            />
            <TextRow
              label="Target HR"
              value={form.target_hr}
              onChange={(v) => setForm((f) => ({ ...f, target_hr: v }))}
              placeholder="None"
              suffix="bpm"
              inputMode="numeric"
              invalid={numberErrors.target_hr}
            />
          </FormGroup>
          {anyNumberError && (
            <p className="px-1 text-callout text-rose-700 dark:text-rose-400">
              Distance, duration and heart rate must be numbers.
            </p>
          )}
          {paceParseError && (
            <p className="px-1 text-callout text-rose-700 dark:text-rose-400">
              Write pace as mm:ss (7:30) or decimal minutes (7.5).
            </p>
          )}

          <label className="block space-y-2">
            <span className="px-1 text-callout text-muted-foreground">
              Description
            </span>
            <textarea
              value={form.notes}
              onChange={(e) =>
                setForm((f) => ({ ...f, notes: e.target.value }))
              }
              ref={notesRef}
              placeholder="What the session is, step by step."
              rows={6}
              className="w-full resize-none overflow-hidden rounded-xl bg-muted/60 px-4 py-3 text-body outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>

          {mutationError && (
            <p className="px-1 text-callout text-rose-700 dark:text-rose-400">
              {mutationError}
            </p>
          )}

          {mode === "edit" && (
            <DeleteGroup
              label="Delete workout"
              confirming={confirmDel}
              onAsk={() => setConfirmDel(true)}
              onCancel={() => setConfirmDel(false)}
              onConfirm={() => del.mutate()}
              pending={del.isPending}
              disabled={save.isPending}
            />
          )}

          <p className="px-1 text-caption text-muted-foreground">
            {mode === "create"
              ? "Lands on your Google Calendar without a notification."
              : "Changes sync to Google Calendar automatically."}
          </p>
        </div>
      </div>
    </div>
  );
}
