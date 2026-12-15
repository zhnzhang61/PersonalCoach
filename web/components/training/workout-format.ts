import type { PlannedWorkout } from "@/lib/types";

// Display formatting for planned workouts, shared by the list row and
// the read view.

export function formatPace(minPerMi: number): string {
  const m = Math.floor(minPerMi);
  const s = Math.round((minPerMi - m) * 60);
  return `${m}:${String(s).padStart(2, "0")}/mi`;
}

// The set facts of a session, in reading order. Only what was actually
// set on the plan.
export function workoutFacts(w: PlannedWorkout): string[] {
  const out: string[] = [];
  if (w.distance_mi != null) out.push(`${w.distance_mi} mi`);
  if (w.duration_min != null) out.push(`${w.duration_min} min`);
  if (w.target_pace_min_mi != null) out.push(formatPace(w.target_pace_min_mi));
  if (w.target_hr != null) out.push(`HR ${w.target_hr}`);
  return out;
}
