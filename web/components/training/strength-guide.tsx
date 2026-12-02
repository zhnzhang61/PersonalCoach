"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dumbbell } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet } from "@/lib/api";
import type {
  StrengthExercise,
  StrengthSessionsResponse,
} from "@/lib/types";
import { cn } from "@/lib/utils";

// Strength-session guide — what each movement in a gym session looks
// like. Planned gym workouts only carry text notes; this card is the
// picture reference to open next to them.
//
// Read-only. Content lives in `data/manual_inputs/strength_sessions.json`
// and `data/exercise-images/`, both edited by the coach (Claude Code
// session), so adding or swapping a movement needs no code change.
// One session is shown at a time (tabs) to keep the card short on a
// phone; each movement shows its start and end position side by side.

export function StrengthGuide() {
  const query = useQuery({
    queryKey: ["strength-sessions"],
    queryFn: () => apiGet<StrengthSessionsResponse>("/api/strength-sessions"),
    staleTime: 5 * 60_000,
  });

  // null = no explicit choice yet → first session.
  const [picked, setPicked] = useState<string | null>(null);
  const sessions = query.data?.sessions ?? [];
  const active = sessions.find((s) => s.key === picked) ?? sessions[0] ?? null;

  return (
    <Card>
      <CardHeader className="space-y-0">
        <div className="flex items-center gap-2">
          <Dumbbell className="size-4 text-warm-accent" />
          <CardTitle className="text-base">Strength sessions</CardTitle>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Movement guide for the gym workouts in your plan.
        </p>
      </CardHeader>
      <CardContent>
        {query.isLoading && !query.data ? (
          <Skeleton className="h-40 w-full" />
        ) : query.isError ? (
          // Fetch failure must not look like "no sessions yet".
          <p className="py-4 text-center text-sm text-rose-600 dark:text-rose-400">
            Couldn&rsquo;t load the strength guide —{" "}
            {(query.error as Error | null)?.message ?? "please retry."}
          </p>
        ) : !active ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            No strength sessions yet — the coach adds them when a cycle
            includes gym work.
          </p>
        ) : (
          <div className="space-y-4">
            {sessions.length > 1 && (
              <div
                role="tablist"
                aria-label="Strength session"
                className="flex flex-wrap gap-1.5"
              >
                {sessions.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    role="tab"
                    aria-selected={s.key === active.key}
                    onClick={() => setPicked(s.key)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs transition-colors",
                      s.key === active.key
                        ? "border-warm-accent bg-warm-accent/15 font-medium text-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-muted/40",
                    )}
                  >
                    {s.title}
                    {s.focus ? ` · ${s.focus}` : ""}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-medium">
                  {active.title}
                  {active.focus ? ` · ${active.focus}` : ""}
                </span>
                <span className="text-xs text-muted-foreground">
                  {[
                    active.duration_display,
                    `${active.exercise_count} movements`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              {active.summary && (
                <p className="text-xs text-muted-foreground">{active.summary}</p>
              )}
            </div>

            <ol className="space-y-4">
              {active.exercises.map((ex, i) => (
                <li key={ex.key}>
                  <ExerciseRow exercise={ex} index={i + 1} />
                </li>
              ))}
            </ol>

            {query.data?.note && (
              <p className="border-t border-border pt-3 text-xs text-muted-foreground">
                {query.data.note}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ExerciseRow({
  exercise,
  index,
}: {
  exercise: StrengthExercise;
  index: number;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-sm font-medium">
          <span className="mr-1.5 text-muted-foreground">{index}.</span>
          {exercise.name}
        </span>
        {exercise.dose && (
          <span className="shrink-0 text-xs font-medium tabular-nums text-warm-accent">
            {exercise.dose}
          </span>
        )}
      </div>

      {exercise.images.length > 0 && (
        <div
          className={cn(
            "grid gap-1.5",
            exercise.images.length > 1 ? "grid-cols-2" : "grid-cols-1",
          )}
        >
          {exercise.images.map((img, i) => (
            // Plain <img>: the files come from the local API (proxied,
            // same origin), not from a host next/image is configured for.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={img.file}
              src={img.url}
              alt={`${exercise.name} — ${i === 0 ? "start" : "end"} position`}
              loading="lazy"
              className="aspect-[3/2] w-full rounded-md border border-border bg-muted/30 object-contain"
            />
          ))}
        </div>
      )}

      {exercise.image_note && (
        <p className="text-[11px] italic text-muted-foreground">
          {exercise.image_note}
        </p>
      )}

      {exercise.cues.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
          {exercise.cues.map((cue) => (
            <li key={cue}>{cue}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
