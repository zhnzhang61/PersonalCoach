// One number with its name. This is the "hero number" exception to the
// two-sizes rule: a 22px rounded numeral over a 13px label, unit in 13.
export function StatTile({
  label,
  value,
  unit,
  hint,
  className,
}: {
  label: string;
  value: string | number;
  unit?: string;
  // A 13px line under the number ("+2.1 mi vs cycle average").
  hint?: string;
  className?: string;
}) {
  return (
    <div className={className ? `p-4 ${className}` : "p-4"}>
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="font-rounded mt-0.5 text-title tabular-nums">
        {value}
        {unit && (
          <span className="ml-1 text-caption font-normal tracking-normal text-muted-foreground">
            {unit}
          </span>
        )}
      </p>
      {hint && <p className="text-caption text-muted-foreground">{hint}</p>}
    </div>
  );
}
