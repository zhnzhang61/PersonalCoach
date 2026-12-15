import { cn } from "@/lib/utils";

// Type system v2 building block: the frame every group of content on a
// page sits in. The name goes ABOVE the card as a heading, the optional
// action beside it, housekeeping text BELOW the card as a footnote —
// which leaves the card itself free to hold two text sizes only.
export function Section({
  title,
  action,
  footnote,
  children,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  footnote?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    // min-w-0: as a grid or flex child a section would otherwise grow
    // to its widest content (a scrolling control, the calendar) and
    // push the page sideways.
    <section className={cn("min-w-0 space-y-3", className)}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="font-heading text-heading">{title}</h2>
        {action}
      </div>
      {children}
      {footnote && (
        <p className="px-1 text-caption text-muted-foreground">{footnote}</p>
      )}
    </section>
  );
}

// A plain surface for Section content. (`ui/card` brings its own text
// size, gaps and padding, which v2 pages would have to undo each time.)
export function Surface({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10",
        className,
      )}
    >
      {children}
    </div>
  );
}

// Loading / error / empty line inside a Surface.
export function SurfaceMessage({
  children,
  tone = "muted",
}: {
  children: React.ReactNode;
  tone?: "muted" | "error";
}) {
  return (
    <p
      className={cn(
        "p-4 text-callout",
        tone === "error"
          ? "text-rose-700 dark:text-rose-400"
          : "text-muted-foreground",
      )}
    >
      {children}
    </p>
  );
}
