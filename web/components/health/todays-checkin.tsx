"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Section, Surface, SurfaceMessage } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet, apiPost } from "@/lib/api";
import type { CheckinsResponse, DailyCheckin } from "@/lib/types";
import { cn } from "@/lib/utils";

// Today's check-in card (PR P3 — perceived layer §2).
//
// Mounted at the top of the Health tab. Two modes:
//
//   Empty (no row for today's date) — show 4 ordinal scales the user
//   taps (1-5 buttons each) + a free-text notes field. Save button
//   POSTs to /api/checkins and switches to filled mode.
//
//   Filled — show compact summary chips for whatever the user filled
//   in (skipped fields just don't render their chip). Edit pencil
//   flips back to the empty/editing mode so same-day re-submission
//   overrides the row (upsert semantics on the backend).
//
// "Today" is computed locally (user's timezone). The server stores
// YYYY-MM-DD strings so date math stays simple.

const SCALE_FIELDS: Array<{
  key: keyof Pick<DailyCheckin, "sleep_quality" | "soreness" | "mood" | "motivation">;
  label: string;
  hint: string; // "1 = worst, 5 = best" or "1 = none, 5 = max"
}> = [
  { key: "sleep_quality", label: "Sleep quality", hint: "1 bad · 5 great" },
  { key: "soreness", label: "Soreness", hint: "0 none · 5 very sore" },
  { key: "mood", label: "Mood", hint: "1 flat · 5 great" },
  { key: "motivation", label: "Motivation", hint: "1 drained · 5 fired up" },
];

function todayLocal(): string {
  // Local-tz YYYY-MM-DD. Server stores this raw, so calendar boundaries
  // match the user's experience (a check-in at 11 PM stays "today",
  // not "tomorrow" if the machine is UTC).
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function TodaysCheckin() {
  const today = todayLocal();

  // Last 7 days of check-ins so we can spot today's row + later we can
  // surface trend hints ("you've slept 4+ for 3 nights running").
  const query = useQuery({
    queryKey: ["checkins", 7],
    queryFn: () => apiGet<CheckinsResponse>("/api/checkins?days=7"),
  });

  if (query.isLoading) {
    return (
      <Section title="Check-in">
        <Skeleton className="h-28 w-full rounded-2xl" />
      </Section>
    );
  }
  // TanStack Query keeps the last good data when a background refetch
  // fails, and sets isError too. The error view is only for "nothing to
  // show"; with data in hand we keep showing it.
  // (Replacing the card here would also unmount a half-typed edit.)
  if (query.isError && !query.data) {
    return (
      <Section title="Check-in">
        <Surface>
          <SurfaceMessage tone="error">
            Could not load check-ins: {(query.error as Error).message}
          </SurfaceMessage>
        </Surface>
      </Section>
    );
  }

  const todaysRow = query.data?.checkins.find((c) => c.date === today) ?? null;

  // Splitting the editor into its own component lets us key it on
  // `todaysRow?.updated_at` so saving a row remounts the editor with
  // fresh draft state from the new row — no setState-in-effect needed.
  // This is the React-recommended "reset state when prop changes"
  // pattern (https://react.dev/learn/you-might-not-need-an-effect).
  return (
    <CheckinCard
      key={todaysRow?.updated_at ?? "empty"}
      today={today}
      todaysRow={todaysRow}
    />
  );
}

interface CheckinCardProps {
  today: string;
  todaysRow: DailyCheckin | null;
}

function CheckinCard({ today, todaysRow }: CheckinCardProps) {
  const qc = useQueryClient();

  // `editing` = "show the sliders". Empty state shows them by default;
  // filled state shows the summary and only opens sliders when user
  // clicks Edit. Defaults derived from `todaysRow` at mount (key prop
  // on parent ensures re-mount when the row changes).
  const [editing, setEditing] = useState(!todaysRow);

  const [draft, setDraft] = useState(() => ({
    sleep_quality: todaysRow?.sleep_quality ?? null,
    soreness: todaysRow?.soreness ?? null,
    mood: todaysRow?.mood ?? null,
    motivation: todaysRow?.motivation ?? null,
    notes: todaysRow?.notes ?? "",
  }));

  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { date: today };
      // Scale fields: only send if the user has selected a value
      // (null = "didn't capture"). Existing rows keep their old
      // values for sliders the user didn't touch this turn, via
      // upsert_checkin's field-level merge.
      for (const f of SCALE_FIELDS) {
        if (draft[f.key] !== null) body[f.key] = draft[f.key];
      }
      // Notes: ALWAYS send (even empty). Codex P2 catch on PR #80 —
      // omitting empty notes meant "user cleared their saved note"
      // got silently merged back to the previous value on disk,
      // making cleared notes reappear after the query refetched.
      // Empty string is the canonical "clear" signal; backend's
      // _validate_checkin_fields stores `""` and the FilledSummary
      // treats falsy notes as "nothing to render", so the round-trip
      // is clean.
      body.notes = draft.notes.trim();
      return apiPost<{ ok: boolean; checkin: DailyCheckin }>(
        "/api/checkins",
        body,
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["checkins"] });
      setEditing(false);
    },
  });

  const showEditor = !todaysRow || editing;

  // Filled in: a short list, name left and score right, with Edit above
  // it. Being filled in or edited: one scale per row, then the note,
  // then Save. Everything is 17 or 15px.
  return (
    <Section
      title="Check-in"
      action={
        todaysRow && !editing ? (
          <Button
            variant="outline"
            onClick={() => setEditing(true)}
            aria-label="Edit today's check-in"
          >
            Edit
          </Button>
        ) : undefined
      }
    >
      <Surface>
        {showEditor ? (
          <div className="space-y-4 p-4">
            {SCALE_FIELDS.map((f) => (
              <ScaleRow
                key={f.key}
                label={f.label}
                hint={f.hint}
                min={f.key === "soreness" ? 0 : 1}
                max={5}
                value={draft[f.key]}
                onChange={(v) =>
                  setDraft((prev) => ({ ...prev, [f.key]: v }))
                }
              />
            ))}
            <label className="block space-y-1.5">
              <span className="text-callout text-muted-foreground">
                Note (optional)
              </span>
              <textarea
                value={draft.notes}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Anything else worth noting"
                rows={2}
                className="w-full resize-none rounded-xl bg-muted/60 px-4 py-3 text-body outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            {save.isError && (
              <p className="text-callout text-rose-700 dark:text-rose-400">
                Save failed: {(save.error as Error).message}
              </p>
            )}
            <div className="flex gap-3">
              {todaysRow && editing && (
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setEditing(false)}
                  disabled={save.isPending}
                >
                  Cancel
                </Button>
              )}
              <Button
                className="flex-1"
                onClick={() => save.mutate()}
                disabled={save.isPending}
              >
                {save.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </div>
        ) : (
          <FilledSummary row={todaysRow!} />
        )}
      </Surface>
    </Section>
  );
}

interface ScaleRowProps {
  label: string;
  hint: string;
  min: number;
  max: number;
  value: number | null;
  onChange: (v: number) => void;
}

function ScaleRow({ label, hint, min, max, value, onChange }: ScaleRowProps) {
  const buttons: number[] = [];
  for (let n = min; n <= max; n++) buttons.push(n);
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-body">{label}</span>
        <span className="text-callout text-muted-foreground">{hint}</span>
      </div>
      <div className="flex gap-0.5 rounded-xl bg-muted p-0.5">
        {buttons.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className={cn(
              "min-h-10 flex-1 rounded-[0.625rem] text-body tabular-nums transition-colors",
              value === n
                ? "bg-card font-semibold text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
            aria-pressed={value === n}
            aria-label={`${label} ${n}`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function FilledSummary({ row }: { row: DailyCheckin }) {
  const rows = SCALE_FIELDS.filter((f) => row[f.key] != null);
  if (rows.length === 0 && !row.notes) {
    return (
      <SurfaceMessage>Empty check-in. Tap Edit to fill it in.</SurfaceMessage>
    );
  }
  return (
    <div className="divide-y divide-border">
      {rows.map((f) => (
        <div
          key={f.key}
          className="flex min-h-12 items-center justify-between gap-4 px-4"
        >
          <span className="text-body">{f.label}</span>
          <span className="text-body tabular-nums text-muted-foreground">
            <span className="font-rounded font-semibold text-foreground">
              {row[f.key]}
            </span>{" "}
            / 5
          </span>
        </div>
      ))}
      {row.notes && <p className="p-4 text-callout">{row.notes}</p>}
    </div>
  );
}
