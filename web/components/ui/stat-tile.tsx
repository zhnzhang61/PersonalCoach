// One number with its name. This is the "hero number" exception to the
// two-sizes rule: a 22px rounded numeral over a 13px label, unit in 13.
export function StatTile({
  label,
  value,
  unit,
}: {
  label: string;
  value: string | number;
  unit?: string;
}) {
  return (
    <div className="p-4">
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="font-rounded mt-0.5 text-title tabular-nums">
        {value}
        {unit && (
          <span className="ml-1 text-caption font-normal tracking-normal text-muted-foreground">
            {unit}
          </span>
        )}
      </p>
    </div>
  );
}
