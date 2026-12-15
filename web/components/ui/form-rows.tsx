"use client";

import { format, parseISO } from "date-fns";
import { ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

// Rows for a grouped form (type system v2): name on the left, value
// right-aligned in the same 17px, one field per row. Wrap a set of rows
// in <FormGroup>.
//
// The row draws the focus ring itself: the control inside either has no
// outline (text fields) or is invisible (the date / select overlays), so
// without this a keyboard user could not see which field is active.
export const FORM_ROW =
  "relative flex min-h-12 items-center justify-between gap-4 overflow-hidden px-4 first:rounded-t-xl last:rounded-b-xl has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring";
export const FORM_FIELD =
  "min-w-0 flex-1 bg-transparent text-right text-body outline-none placeholder:text-muted-foreground/60";
// Native date and select controls are drawn differently by every
// browser (iOS gives a date input a minimum width and its own
// alignment — two of them side by side overlapped). So a row shows our
// own text, and the real control lies invisible on top of it: a tap
// anywhere on the row still opens the system picker, and the row looks
// the same everywhere.
export const NATIVE_OVERLAY =
  "absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0";

export function FormGroup({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("divide-y divide-border rounded-xl bg-muted/60", className)}
    >
      {children}
    </div>
  );
}

export function TextRow({
  label,
  value,
  onChange,
  placeholder,
  suffix,
  inputMode,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  // Unit shown after the value ("mi", "min").
  suffix?: string;
  inputMode?: "text" | "decimal" | "numeric";
  invalid?: boolean;
}) {
  return (
    <label className={cn(FORM_ROW, invalid && "ring-2 ring-inset ring-rose-500")}>
      <span className="shrink-0 text-body">{label}</span>
      <input
        className={FORM_FIELD}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        aria-invalid={invalid}
      />
      {suffix && (
        <span className="-ml-2 shrink-0 text-body text-muted-foreground">
          {suffix}
        </span>
      )}
    </label>
  );
}

export function DateRow({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  min?: string;
  max?: string;
}) {
  const d = value ? parseISO(value) : null;
  const shown =
    d && !Number.isNaN(d.getTime()) ? format(d, "EEE, MMM d, yyyy") : "Not set";
  return (
    <label className={FORM_ROW}>
      <span className="shrink-0 text-body">{label}</span>
      <span
        className={
          value ? "text-body tabular-nums" : "text-body text-muted-foreground"
        }
      >
        {shown}
      </span>
      <input
        type="date"
        aria-label={label}
        className={NATIVE_OVERLAY}
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          // Desktop browsers only open the calendar from the (now
          // invisible) icon; ask for it. Not available everywhere, and
          // it throws without a user gesture.
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* the control still works by keyboard */
          }
        }}
      />
    </label>
  );
}

export function ChoiceRow<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: readonly T[];
}) {
  return (
    <label className={FORM_ROW}>
      <span className="shrink-0 text-body">{label}</span>
      <span className="flex items-center gap-1.5 text-body capitalize">
        {value}
        <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
      </span>
      <select
        aria-label={label}
        className={NATIVE_OVERLAY}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

// The title bar of a form or sheet: a plain action either side of the
// title, so the two never compete in size.
export function SheetBar({
  title,
  left,
  right,
}: {
  title: string;
  left: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <div className="justify-self-start">{left}</div>
      <h4 className="truncate text-body font-semibold">{title}</h4>
      <div className="justify-self-end">{right}</div>
    </div>
  );
}

export const BAR_ACTION =
  "min-h-11 text-body text-muted-foreground disabled:opacity-50";
export const BAR_ACTION_PRIMARY =
  "min-h-11 text-body font-semibold text-foreground disabled:text-muted-foreground/50";

// A destructive action as its own group, with a two-button confirm.
export function DeleteGroup({
  label,
  confirming,
  onAsk,
  onCancel,
  onConfirm,
  pending,
  disabled,
  error,
}: {
  label: string;
  confirming: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  pending: boolean;
  disabled?: boolean;
  error?: string;
}) {
  return (
    <>
      {confirming ? (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="min-h-12 rounded-xl bg-muted/60 text-body disabled:opacity-50"
          >
            Keep
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending || disabled}
            className="min-h-12 rounded-xl bg-rose-600 text-body font-semibold text-white disabled:opacity-50"
          >
            {pending ? "Deleting…" : "Delete"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onAsk}
          disabled={disabled}
          className="min-h-12 w-full rounded-xl bg-muted/60 text-body text-rose-700 disabled:opacity-50 dark:text-rose-400"
        >
          {label}
        </button>
      )}
      {error && (
        <p className="px-1 text-callout text-rose-700 dark:text-rose-400">
          {error}
        </p>
      )}
    </>
  );
}
