import Link from "next/link";
import { ChevronLeft } from "lucide-react";

// Top of a detail page (one run, one logged activity): the way back on
// the left, the page's actions on the right, then the title and one
// line of facts.
export function DetailHeader({
  backHref,
  backLabel,
  actions,
  title,
  meta,
}: {
  backHref: string;
  backLabel: string;
  actions?: React.ReactNode;
  title?: string;
  meta?: string;
}) {
  return (
    <header>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <Link
          href={backHref}
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-body text-muted-foreground transition-colors hover:text-foreground active:bg-muted"
        >
          <ChevronLeft className="size-5" aria-hidden />
          {backLabel}
        </Link>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {title && (
        <h1 className="font-heading mt-2 text-title-lg">{title}</h1>
      )}
      {meta && (
        <p className="mt-1 text-callout text-muted-foreground">{meta}</p>
      )}
    </header>
  );
}
