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

// A sheet: full screen on a phone, a centred dialog from `sm` up. Put
// `type-v2` on the panel (it renders outside the page's root).
export const SHEET_BACKDROP =
  "fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-6";
export const SHEET_PANEL =
  "type-v2 flex h-dvh w-full flex-col bg-card shadow-xl sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-xl";
// Padding for a sheet's title-bar strip and its scrolling body; they
// keep the content clear of the status bar and the home indicator.
export const SHEET_BAR_STRIP =
  "shrink-0 border-b border-border px-5 pb-1 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 sm:pt-2";
export const SHEET_BODY =
  "min-h-0 flex-1 overflow-y-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 sm:px-6";

// A sheet whose content brings its own SheetBar as the first child
// (ManualActivityForm, EditRunForm).
//
// A form sheet closes only through its Cancel button, never by a click
// on the backdrop: a stray click would throw away a draft, and closing
// while a save is in flight lets that save's completion close whatever
// sheet is open next. (Read-only sheets may still close on the
// backdrop; nothing is lost there.)
export function FormSheet({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className={SHEET_BACKDROP}
    >
      <div className={SHEET_PANEL}>
        <div
          className={`${SHEET_BODY} pt-[max(0.5rem,env(safe-area-inset-top))] sm:pt-2`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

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

// Optional time of day ("7:30 PM"); empty means not set.
export function TimeRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  let shown = "Not set";
  if (/^\d{2}:\d{2}/.test(value)) {
    const [h, m] = value.split(":").map(Number);
    const d = new Date(2000, 0, 1, h, m);
    shown = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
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
        type="time"
        aria-label={label}
        className={NATIVE_OVERLAY}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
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
  labels,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: readonly T[];
  // Display names, when the stored values are not presentable
  // ("life_stress"). Missing entries fall back to the value itself.
  labels?: Partial<Record<T, string>>;
}) {
  return (
    <label className={FORM_ROW}>
      <span className="shrink-0 text-body">{label}</span>
      <span className="flex items-center gap-1.5 text-body capitalize">
        {labels?.[value] ?? value}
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
            {labels?.[o] ?? o}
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
