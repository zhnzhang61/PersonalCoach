"use client";

import Link from "next/link";
import {
  ChevronRight,
  Dumbbell,
  Footprints,
  Sparkles,
  Waves,
} from "lucide-react";
import { Surface } from "@/components/ui/section";
import { fmtDate } from "@/lib/format";
import type { ManualActivity } from "@/lib/types";

const TYPE_META: Record<string, { label: string; Icon: typeof Footprints }> = {
  run: { label: "Run", Icon: Footprints },
  swim: { label: "Swim", Icon: Waves },
  gym: { label: "Gym", Icon: Dumbbell },
  // Sparkles instead of MoreHorizontal — three dots on the left of the card
  // looked like an overflow-menu affordance and confused the user into
  // clicking it for an edit menu (there wasn't one). Sparkles is generic
  // "miscellaneous" and unmistakably decorative.
  other: { label: "Other", Icon: Sparkles },
};

export function ManualActivityCard({ activity }: { activity: ManualActivity }) {
  const meta = TYPE_META[activity.type] ?? {
    label: activity.type,
    Icon: Sparkles,
  };
  const Icon = meta.Icon;

  const facts = [
    fmtDate(activity.date, "EEE MMM d"),
    activity.distance_mi != null ? `${activity.distance_mi.toFixed(2)} mi` : null,
    activity.duration_min != null ? `${activity.duration_min} min` : null,
  ].filter(Boolean);
  return (
    <Link
      href={`/activity/manual/${encodeURIComponent(activity.id)}`}
      className="block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Surface className="transition-colors hover:bg-muted/30">
        <div className="flex items-start gap-3 p-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
            <Icon className="size-5 text-muted-foreground" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-body font-semibold">{meta.label}</p>
            <p className="text-callout tabular-nums text-muted-foreground">
              {facts.join(" · ")}
            </p>
            {activity.desc && (
              <p className="mt-1 text-callout">{activity.desc}</p>
            )}
          </div>
          <ChevronRight
            className="mt-0.5 size-5 shrink-0 text-muted-foreground"
            aria-hidden
          />
        </div>
      </Surface>
    </Link>
  );
}
