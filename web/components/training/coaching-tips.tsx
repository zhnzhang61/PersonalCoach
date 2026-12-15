"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { Section, Surface, SurfaceMessage } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet } from "@/lib/api";
import type { CoachingTip, CoachingTipsResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

// Coaching tips card — distilled takeaways from coaching
// conversations. Read-only by design: rows are appended by the coach
// (agent chat / Claude Code session) via POST /api/coaching-tips
// after a discussion converges, so this card is the durable summary
// of "what we agreed" without scrolling back through chat history.
//
// Newest first (API sorts). Rows show title, date and topic; tapping
// one opens its body. All rows start closed: at reading size one tip
// fills more than a phone screen, so an open one hid the list.

export function CoachingTips() {
  const query = useQuery({
    queryKey: ["coaching-tips"],
    queryFn: () => apiGet<CoachingTipsResponse>("/api/coaching-tips"),
    staleTime: 30_000,
  });

  // The one open row, or null. A Set would allow several open at
  // once; one keeps the list compact on the phone where it is mostly
  // read.
  const [expanded, setExpanded] = useState<string | null>(null);

  const tips = query.data?.tips ?? [];
  const effectiveExpanded = expanded;

  return (
    <Section
      title="Coaching tips"
      footnote="Takeaways distilled from coaching conversations."
    >
      <Surface>
        {query.isLoading && !query.data ? (
          <Skeleton className="m-4 h-20" />
        ) : query.isError ? (
          <SurfaceMessage tone="error">
            Couldn&rsquo;t load tips:{" "}
            {(query.error as Error | null)?.message ?? "please retry."}
          </SurfaceMessage>
        ) : tips.length === 0 ? (
          <SurfaceMessage>
            Nothing here yet. Tips land as coaching discussions conclude.
          </SurfaceMessage>
        ) : (
          <ul className="divide-y divide-border">
            {tips.map((tip) => (
              <li key={tip.id}>
                <TipRow
                  tip={tip}
                  expanded={effectiveExpanded === tip.id}
                  onToggle={() =>
                    setExpanded(
                      effectiveExpanded === tip.id ? null : tip.id,
                    )
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </Section>
  );
}

interface TipRowProps {
  tip: CoachingTip;
  expanded: boolean;
  onToggle: () => void;
}

function TipRow({ tip, expanded, onToggle }: TipRowProps) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex min-h-12 w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/30"
      >
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold">{tip.title}</p>
          <p className="text-callout text-muted-foreground">
            {[tip.date, tip.topic].filter(Boolean).join(" · ")}
          </p>
        </div>
        <ChevronDown
          className={cn(
            "size-5 shrink-0 text-muted-foreground transition-transform",
            expanded && "rotate-180",
          )}
          aria-hidden
        />
      </button>
      {expanded && (
        <p className="whitespace-pre-line px-4 pb-4 text-body">{tip.body}</p>
      )}
    </div>
  );
}
