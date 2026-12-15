"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Section, Surface, SurfaceMessage } from "@/components/ui/section";
import { Segmented } from "@/components/ui/segmented";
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
    <Section title="Strength sessions" footnote={query.data?.note || undefined}>
      <Surface>
        {query.isLoading && !query.data ? (
          <Skeleton className="m-4 h-40" />
        ) : query.isError ? (
          <SurfaceMessage tone="error">
            Couldn&rsquo;t load the strength guide:{" "}
            {(query.error as Error | null)?.message ?? "please retry."}
          </SurfaceMessage>
        ) : !active ? (
          <SurfaceMessage>
            No strength sessions yet. The coach adds them when a cycle
            includes gym work.
          </SurfaceMessage>
        ) : (
          <>
            <div className="space-y-3 p-4">
              {sessions.length > 1 && (
                <Segmented
                  label="Strength session"
                  options={sessions.map((s) => ({
                    value: s.key,
                    label: s.title,
                  }))}
                  value={active.key}
                  onChange={setPicked}
                />
              )}
              <div>
                <p className="text-body font-semibold">
                  {active.title}
                  {active.focus ? ` · ${active.focus}` : ""}
                </p>
                <p className="text-callout text-muted-foreground">
                  {[
                    active.duration_display,
                    `${active.exercise_count} movements`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {active.summary && (
                  <p className="mt-1 text-callout text-muted-foreground">
                    {active.summary}
                  </p>
                )}
              </div>
            </div>
            <ol className="divide-y divide-border border-t border-border">
              {active.exercises.map((ex, i) => (
                <li key={ex.key} className="p-4">
                  <ExerciseRow exercise={ex} index={i + 1} />
                </li>
              ))}
            </ol>
          </>
        )}
      </Surface>
    </Section>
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
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-x-3">
        <span className="text-body font-semibold">
          <span className="mr-1.5 font-normal text-muted-foreground">
            {index}
          </span>
          {exercise.name}
        </span>
        {exercise.dose && (
          <span className="shrink-0 text-callout font-medium tabular-nums text-warm-accent">
            {exercise.dose}
          </span>
        )}
      </div>
      {exercise.images.length > 0 && (
        <div
          className={cn(
            "grid gap-2",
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
              className="aspect-[3/2] w-full rounded-lg border border-border bg-muted/30 object-contain"
            />
          ))}
        </div>
      )}
      {exercise.cues.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-callout">
          {exercise.cues.map((cue) => (
            <li key={cue}>{cue}</li>
          ))}
        </ul>
      )}
      {exercise.image_note && (
        <p className="text-callout italic text-muted-foreground">
          {exercise.image_note}
        </p>
      )}
    </div>
  );
}
