import { ChevronsUpDown } from "lucide-react";

// A grouped-list row that chooses from a list: name on the left, current
// value on the right. The real <select> lies invisible over the row, so
// a tap opens the system picker but the row looks the same in every
// browser (native selects are drawn differently by each one).
export function SelectRow({
  label,
  value,
  display,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  display: string;
  onChange: (v: string) => void;
  options: readonly { value: string; label: string }[];
  disabled?: boolean;
}) {
  return (
    <label className="relative flex min-h-12 items-center justify-between gap-4 overflow-hidden px-4 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring">
      <span className="shrink-0 text-body">{label}</span>
      <span className="flex min-w-0 items-center gap-1.5 text-body text-muted-foreground">
        <span className="truncate">{display}</span>
        <ChevronsUpDown className="size-4 shrink-0" aria-hidden />
      </span>
      <select
        aria-label={label}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
