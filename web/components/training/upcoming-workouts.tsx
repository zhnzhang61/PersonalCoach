"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Section, Surface, SurfaceMessage } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet } from "@/lib/api";
import type {
  PlannedWorkout,
  PlannedWorkoutsResponse,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { EditWorkoutModal } from "./edit-workout-modal";
import { workoutFacts } from "./workout-format";
import { WorkoutSheet } from "./workout-sheet";

// Upcoming planned workouts card (PR P4b — replaces the v0
// `PlaceholderCard "AI training plans"`).
//
// Lists the next 14 days of `planned_workouts.json` rows. Two entry
// points to the modal:
//   • Tapping a row → edit mode (modal pre-filled with that row).
//   • "+ Add" button in the header → create mode (modal with today's
//     date prefilled, blank everything else).
//
// Edits and deletes flow through PUT / DELETE `/api/planned-workouts/...`
// which sync to Google Cal automatically when the row has a
// `cal_event_id`. We don't manage that here — backend owns the Cal
// side and reports back via `cal_synced` (we just refetch on success).
//
// AI-authored workouts and manually-added ones look identical; the
// only difference is whether `cal_event_id` is set (we don't surface
// that to the user — it's plumbing).

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function plusDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function UpcomingWorkouts() {
  const today = todayLocal();
  const end = plusDays(today, 14);

  const query = useQuery({
    queryKey: ["planned-workouts", today, end],
    queryFn: () =>
      apiGet<PlannedWorkoutsResponse>(
        `/api/planned-workouts?start=${today}&end=${end}`,
      ),
    staleTime: 30_000,
  });

  // `editing` = the row being edited, or "new" for create mode, or
  // null when the modal is closed. Single state slot keeps the modal
  // mount/unmount logic simple and means we can't accidentally have
  // both "editing X" and "creating new" open at the same time.
  const [open, setOpen] = useState<
    | { kind: "view"; workout: PlannedWorkout }
    | { kind: "edit"; workout: PlannedWorkout }
    | { kind: "new" }
    | null
  >(null);
  const qc = useQueryClient();

  const sorted = useMemo(() => {
    const items = query.data?.planned_workouts ?? [];
    // API returns ASC date already; we re-sort here so we can rely
    // on the order without trusting the network round-trip.
    return [...items].sort((a, b) => a.date.localeCompare(b.date));
  }, [query.data]);

  // What is open: a session being read, one being edited, a new one,
  // or nothing. Reading comes first — the row is where the session is
  // looked up at the gym or track, and a form (keyboard up, text
  // editable by accident) is the wrong thing to read from.
  return (
    <>
      <Section
        title="Next 14 days"
        action={
          <Button variant="outline" onClick={() => setOpen({ kind: "new" })}>
            <Plus className="size-4" />
            Add
          </Button>
        }
      >
        <Surface>
          {query.isLoading && !query.data ? (
            <Skeleton className="m-4 h-24" />
          ) : query.isError ? (
            <SurfaceMessage tone="error">
              Couldn&rsquo;t load your plan:{" "}
              {(query.error as Error | null)?.message ?? "please retry."}
            </SurfaceMessage>
          ) : sorted.length === 0 ? (
            <SurfaceMessage>
              No planned workouts in the next 2 weeks. Ask the coach to draft
              one, or tap Add to schedule one yourself.
            </SurfaceMessage>
          ) : (
            <ul className="divide-y divide-border">
              {sorted.map((w) => (
                <li key={w.id}>
                  <WorkoutRow
                    workout={w}
                    today={today}
                    onClick={() => setOpen({ kind: "view", workout: w })}
                  />
                </li>
              ))}
            </ul>
          )}
        </Surface>
      </Section>

      {open?.kind === "view" && (
        <WorkoutSheet
          workout={open.workout}
          isToday={open.workout.date === today}
          onClose={() => setOpen(null)}
          onEdit={() => setOpen({ kind: "edit", workout: open.workout })}
        />
      )}
      {(open?.kind === "edit" || open?.kind === "new") && (
        <EditWorkoutModal
          mode={open.kind === "new" ? "create" : "edit"}
          initial={open.kind === "new" ? null : open.workout}
          defaultDate={today}
          minDate={today}
          maxDate={end}
          onClose={() =>
            // Cancelling an edit goes back to the session it came from.
            setOpen(
              open.kind === "edit"
                ? { kind: "view", workout: open.workout }
                : null,
            )
          }
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["planned-workouts"] });
            qc.invalidateQueries({ queryKey: ["calendar", "events"] });
            setOpen(null);
          }}
        />
      )}
    </>
  );
}

interface WorkoutRowProps {
  workout: PlannedWorkout;
  today: string;
  onClick: () => void;
}

function WorkoutRow({ workout, today, onClick }: WorkoutRowProps) {
  const isToday = workout.date === today;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/30",
        isToday && "bg-warm-accent-soft/40 hover:bg-warm-accent-soft/60",
      )}
    >
      <div className="w-11 shrink-0 text-center">
        <div
          className={cn(
            "text-callout",
            isToday ? "font-semibold text-warm-accent" : "text-muted-foreground",
          )}
        >
          {isToday ? "Today" : formatDayLabel(workout.date)}
        </div>
        <div className="font-rounded text-body font-semibold tabular-nums">
          {formatDayNumber(workout.date)}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold">
          <span className="capitalize">{workout.type}</span>
          {workoutFacts(workout).length > 0 && (
            <span className="font-normal text-muted-foreground">
              {" · "}
              {workoutFacts(workout).join(" · ")}
            </span>
          )}
        </p>
        {workout.notes && (
          <p className="line-clamp-2 text-callout text-muted-foreground">
            {firstLine(workout.notes)}
          </p>
        )}
      </div>
      <ChevronRight
        className="size-5 shrink-0 text-muted-foreground"
        aria-hidden
      />
    </button>
  );
}

// Notes are written as a title line followed by the steps; the list
// shows the title line only.
function firstLine(notes: string): string {
  return notes.split("\n").find((l) => l.trim() !== "") ?? "";
}

function formatDayLabel(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { weekday: "short" });
}

function formatDayNumber(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return String(d.getDate());
}
