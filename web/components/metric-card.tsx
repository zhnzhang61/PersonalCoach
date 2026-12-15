import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Surface } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface MetricCardProps {
  label: string;
  value: string;
  unit?: string;
  hint?: string;
  badge?: { text: string; tone?: "neutral" | "good" | "warn" | "bad" };
  loading?: boolean;
  href?: string;
  className?: string;
  footer?: React.ReactNode;
}

const toneStyles: Record<string, string> = {
  neutral: "bg-muted text-muted-foreground",
  good: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  warn: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  bad: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
};

export function MetricCard({
  label,
  value,
  unit,
  hint,
  badge,
  loading,
  href,
  className,
  footer,
}: MetricCardProps) {
  // Hero-number tile (type system v2): a 34px rounded numeral, and
  // everything around it — name, delta, baseline — in 13px.
  const inner = (
    <Surface
      className={cn(
        "h-full transition-colors",
        href && "hover:bg-muted/30",
        className,
      )}
    >
      <div className="flex h-full flex-col gap-1 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-caption text-muted-foreground">{label}</span>
          {badge && !loading && (
            <span
              className={cn(
                "shrink-0 rounded-full px-2 py-0.5 text-caption font-medium tabular-nums",
                toneStyles[badge.tone ?? "neutral"],
              )}
            >
              {badge.text}
            </span>
          )}
          {href && !badge && (
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
          )}
        </div>
        {loading ? (
          <Skeleton className="h-10 w-24" />
        ) : (
          <div className="flex items-baseline gap-1.5">
            <span className="font-rounded text-title-lg tabular-nums">
              {value}
            </span>
            {unit && (
              <span className="text-caption text-muted-foreground">{unit}</span>
            )}
          </div>
        )}
        {hint &&
          (loading ? (
            <Skeleton className="h-3 w-32" />
          ) : (
            <span className="text-caption text-muted-foreground">{hint}</span>
          ))}
        {footer && !loading && <div className="mt-auto pt-2">{footer}</div>}
      </div>
    </Surface>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={cn("block focus-visible:outline-none", className)}
      >
        {inner}
      </Link>
    );
  }
  return inner;
}
