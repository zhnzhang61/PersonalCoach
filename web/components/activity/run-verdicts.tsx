"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Surface, SurfaceMessage } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { apiGet } from "@/lib/api";
import type { RunVerdict, VerdictsResponse } from "@/lib/types";

// Post-run verdict rows (PR #114). Attention rows are always visible;
// ok rows fold behind one "其余 N 项正常" line (user call — four rows
// were too much screen). Rows with an anchor are tappable: the page
// opens the telemetry drawer and highlights that window on the chart —
// the verdict is the sentence, the chart is its receipt.

export function useRunVerdicts(activityId: number) {
  return useQuery({
    queryKey: ["runs", activityId, "verdicts"],
    queryFn: () =>
      apiGet<VerdictsResponse>(`/api/runs/${activityId}/verdicts`),
    staleTime: 5 * 60_000,
    retry: false,
    enabled: Number.isFinite(activityId),
  });
}

function VerdictRow({
  v,
  onAnchorClick,
}: {
  v: RunVerdict;
  onAnchorClick?: (v: RunVerdict) => void;
}) {
  const clickable = v.anchor != null && onAnchorClick != null;
  const chip =
    v.status === "attention" ? (
      <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-callout text-amber-700 dark:text-amber-300">
        看一眼
      </span>
    ) : (
      <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-callout text-emerald-700 dark:text-emerald-300">
        正常
      </span>
    );
  // Title and status on one line, the sentence under it. (They used to
  // share a single 12px line, which cut the sentence off on a phone.)
  const body = (
    <>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-body font-semibold">{v.title}</span>
          {chip}
        </div>
        <p className="text-callout text-muted-foreground">{v.summary}</p>
      </div>
      {clickable && (
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
      )}
    </>
  );
  if (!clickable) {
    return <div className="flex items-center gap-3 p-4">{body}</div>;
  }
  return (
    <button
      type="button"
      onClick={() => onAnchorClick(v)}
      className="flex w-full items-center gap-3 p-4 text-left hover:bg-muted/30"
    >
      {body}
    </button>
  );
}

export function RunVerdicts({
  activityId,
  onAnchorClick,
}: {
  activityId: number;
  onAnchorClick?: (v: RunVerdict) => void;
}) {
  const { data, isLoading, isError } = useRunVerdicts(activityId);
  const [showFolded, setShowFolded] = useState(false);

  if (isLoading) {
    return <Skeleton className="h-12 w-full rounded-2xl" />;
  }
  // Per-card invariant: error state distinct from "nothing fired".
  if (isError) {
    return (
      <Surface>
        <SurfaceMessage tone="error">判断句暂不可用（服务端错误）。</SurfaceMessage>
      </Surface>
    );
  }
  if (!data) return null;

  const attention = data.verdicts.filter((v) => v.status === "attention");
  const normal = data.verdicts.filter((v) => v.status === "ok");
  const foldedCount = normal.length + data.not_fired.length;

  if (data.verdicts.length === 0 && data.not_fired.length === 0) return null;

  return (
    <Surface className="divide-y divide-border">
      {attention.map((v) => (
        <VerdictRow key={v.key} v={v} onAnchorClick={onAnchorClick} />
      ))}
      {foldedCount > 0 && (
        <button
          type="button"
          onClick={() => setShowFolded((s) => !s)}
          aria-expanded={showFolded}
          className="flex min-h-12 w-full items-center justify-between gap-2 px-4 text-left text-callout text-muted-foreground hover:text-foreground"
        >
          <span>
            {normal.length > 0
              ? `其余 ${normal.length} 项正常`
              : "本次无点亮的判断"}
            {data.not_fired.length > 0 &&
              ` · ${data.not_fired.length} 项未触发`}
          </span>
          <ChevronDown
            className={cn(
              "size-5 shrink-0 transition-transform",
              showFolded && "rotate-180",
            )}
            aria-hidden
          />
        </button>
      )}
      {showFolded && (
        <>
          {normal.map((v) => (
            <VerdictRow key={v.key} v={v} onAnchorClick={onAnchorClick} />
          ))}
          {data.not_fired.map((n) => (
            <div
              key={n.key}
              className="p-4 text-callout text-muted-foreground"
            >
              <span className="font-semibold">{n.title}</span>
              <span className="block">{n.reason}</span>
            </div>
          ))}
        </>
      )}
    </Surface>
  );
}
