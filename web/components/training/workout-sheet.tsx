"use client";

import { useEffect } from "react";
import { format, parseISO } from "date-fns";
import {
  BAR_ACTION,
  BAR_ACTION_PRIMARY,
  SHEET_BACKDROP,
  SHEET_BAR_STRIP,
  SHEET_BODY,
  SHEET_PANEL,
  SheetBar,
} from "@/components/ui/form-rows";
import type { PlannedWorkout } from "@/lib/types";
import { workoutFacts } from "./workout-format";

// Read view of one planned session: full screen on a phone, the whole
// description in 17px, nothing editable. Edit is one tap away in the
// title bar. This is what opens from the list, because the session is
// read far more often (at the gym, at the track) than it is changed.
export function WorkoutSheet({
  workout,
  isToday,
  onClose,
  onEdit,
}: {
  workout: PlannedWorkout;
  isToday: boolean;
  onClose: () => void;
  onEdit: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const d = parseISO(workout.date);
  const dateLabel = Number.isNaN(d.getTime())
    ? workout.date
    : format(d, "EEE, MMM d");
  const facts = workoutFacts(workout);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${workout.type} on ${dateLabel}`}
      className={SHEET_BACKDROP}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={SHEET_PANEL}>
        <div className={SHEET_BAR_STRIP}>
          <SheetBar
            title={isToday ? `Today · ${dateLabel}` : dateLabel}
            left={
              <button type="button" onClick={onClose} className={BAR_ACTION}>
                Close
              </button>
            }
            right={
              <button
                type="button"
                onClick={onEdit}
                className={BAR_ACTION_PRIMARY}
              >
                Edit
              </button>
            }
          />
        </div>

        <div className={SHEET_BODY}>
          <h3 className="font-heading text-heading capitalize">
            {workout.type}
          </h3>
          {facts.length > 0 && (
            <p className="mt-0.5 text-callout text-muted-foreground">
              {facts.join(" · ")}
            </p>
          )}
          {workout.notes ? (
            <Notes text={workout.notes} />
          ) : (
            <p className="mt-4 text-callout text-muted-foreground">
              No description for this session.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// The description as written, line for line. Two light touches make a
// long session scannable without inventing a markup language: the first
// line (the session's own title) and numbered step lines ("3. …") are
// semibold; a blank line is a paragraph gap.
function Notes({ text }: { text: string }) {
  const lines = text.split("\n");
  const firstIdx = lines.findIndex((l) => l.trim() !== "");
  return (
    <div className="mt-4 text-body">
      {lines.map((line, i) => {
        if (line.trim() === "") return <div key={i} className="h-3" />;
        const strong = i === firstIdx || /^\s*\d+[.、]\s?/.test(line);
        return (
          <p key={i} className={strong ? "font-semibold" : undefined}>
            {line}
          </p>
        );
      })}
    </div>
  );
}
