"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BAR_ACTION,
  BAR_ACTION_PRIMARY,
  ChoiceRow,
  DateRow,
  DeleteGroup,
  FormGroup,
  SHEET_BACKDROP,
  SHEET_BAR_STRIP,
  SHEET_BODY,
  SHEET_PANEL,
  SheetBar,
} from "@/components/ui/form-rows";
import { Section, Surface, SurfaceMessage } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import {
  apiDelete,
  apiGet,
  apiPost,
} from "@/lib/api";
import type {
  ExternalEvent,
  ExternalEventType,
  ExternalEventsResponse,
} from "@/lib/types";
import { cn } from "@/lib/utils";

// Window for what shows in the card AND the modal's date-picker
// bounds. Context events span longer windows than planned workouts
// (a 30-day-old illness still shapes today's read; a trip 2 months
// out is worth logging now) — wider than the 14-day planned-workout
// window. Symmetric ±60 keeps the modal bounds the same as the list
// window so a saved event never silently disappears from view.
const WINDOW_DAYS_BACK = 60;
const WINDOW_DAYS_FORWARD = 60;

// External-context events card (PR P5 — external context §4).
//
// Lives on the Health tab. Lists user-logged travel / illness /
// life_stress events overlapping a 4-week window (2 weeks back +
// 2 weeks forward — illness from last week is still relevant
// context for *this* week's runs).
//
// Quick-add UX:
//   • "+ Log event" → modal with type + start_date + end_date +
//     description. Save → POST /api/memory/external-events.
//   • Each existing event has a small trash icon → DELETE.
//
// We don't surface edit-in-place for these (unlike planned workouts)
// — they're descriptive context, not parameter sets. If a user got
// the dates wrong, deleting + re-logging is fine.

const TYPE_LABEL: Record<ExternalEventType, string> = {
  travel: "Travel",
  illness: "Illness",
  life_stress: "Life stress",
};

const EVENT_TYPES = ["travel", "illness", "life_stress"] as const;

const TYPE_DOT: Record<ExternalEventType, string> = {
  travel: "bg-sky-500",
  illness: "bg-rose-500",
  life_stress: "bg-amber-500",
};

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function plusDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function ExternalEvents() {
  const today = todayLocal();
  const start = plusDays(today, -WINDOW_DAYS_BACK);
  const end = plusDays(today, WINDOW_DAYS_FORWARD);

  const query = useQuery({
    queryKey: ["external-events", start, end],
    queryFn: () =>
      apiGet<ExternalEventsResponse>(
        `/api/memory/external-events?start=${start}&end=${end}`,
      ),
    staleTime: 30_000,
  });

  const [adding, setAdding] = useState(false);

  const events = useMemo(() => query.data?.events ?? [], [query.data]);

  return (
    <>
      <Section
        title="Context"
        action={
          <Button variant="outline" onClick={() => setAdding(true)}>
            <Plus className="size-4" />
            Log
          </Button>
        }
        footnote="Travel, illness and life stress: things that change what your heart rate and HRV mean. The coach reads these."
      >
        <Surface>
          {query.isLoading && !query.data ? (
            <Skeleton className="m-4 h-16" />
          ) : query.isError ? (
            <SurfaceMessage tone="error">
              Couldn&rsquo;t load events:{" "}
              {(query.error as Error | null)?.message ?? "please retry."}
            </SurfaceMessage>
          ) : events.length === 0 ? (
            <SurfaceMessage>
              Nothing logged in the last {WINDOW_DAYS_BACK} days.
            </SurfaceMessage>
          ) : (
            <ul className="divide-y divide-border">
              {events.map((ev) => (
                <EventRow key={ev.episode_id} event={ev} />
              ))}
            </ul>
          )}
        </Surface>
      </Section>
      {adding && (
        <AddEventModal
          today={today}
          minDate={start}
          maxDate={end}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}

// One event. The row states what and when in 17px, the description in
// 15px. Tapping it opens the row to reveal Delete, which asks once —
// the delete used to be a small trash icon that acted immediately.
function EventRow({ event }: { event: ExternalEvent }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const description =
    (event.context.description as string | undefined) ??
    event.lesson_learned ??
    "";
  const sameDay = event.start_date === event.end_date;
  const del = useMutation({
    mutationFn: () =>
      apiDelete(`/api/memory/external-events/${event.episode_id}`),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["external-events"] }),
  });

  return (
    <li>
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          setConfirmDel(false);
        }}
        aria-expanded={open}
        className="flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-muted/30"
      >
        <span
          className={cn(
            "mt-2 size-2.5 shrink-0 rounded-full",
            TYPE_DOT[event.event_type],
          )}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold">
            {TYPE_LABEL[event.event_type]}
            <span className="font-normal text-muted-foreground">
              {" · "}
              {sameDay
                ? formatDateRange(event.start_date, event.start_date, true)
                : formatDateRange(event.start_date, event.end_date, false)}
            </span>
          </p>
          {description && (
            <p className="text-callout text-muted-foreground">{description}</p>
          )}
        </div>
        <ChevronDown
          className={cn(
            "mt-0.5 size-5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>
      {open && (
        <div className="space-y-3 px-4 pb-4">
          <DeleteGroup
            label="Delete event"
            confirming={confirmDel}
            onAsk={() => setConfirmDel(true)}
            onCancel={() => setConfirmDel(false)}
            onConfirm={() => del.mutate()}
            pending={del.isPending}
            error={
              del.isError
                ? `Delete failed: ${(del.error as Error | null)?.message ?? "please retry."}`
                : undefined
            }
          />
        </div>
      )}
    </li>
  );
}

function formatDateRange(
  start: string,
  end: string,
  sameDay: boolean,
): string {
  const fmt = (iso: string) =>
    new Date(iso + "T00:00:00").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  if (sameDay) return fmt(start);
  return `${fmt(start)} → ${fmt(end)}`;
}

interface AddEventModalProps {
  today: string;
  minDate: string;
  maxDate: string;
  onClose: () => void;
}

function AddEventModal({
  today,
  minDate,
  maxDate,
  onClose,
}: AddEventModalProps) {
  const qc = useQueryClient();
  const [eventType, setEventType] = useState<ExternalEventType>("travel");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [description, setDescription] = useState("");

  // Cancel-then-reopen race: if the user clicks Cancel (or backdrop)
  // while a save is in flight, the v1 modal unmounts but the
  // mutation's onSuccess callback still fires from v1's closure when
  // the HTTP request resolves. That captured `onClose` would close
  // v2 — losing whatever the user typed there. Guard onSuccess /
  // invalidate with a mount check so unmounted modals are inert.
  const isMounted = useRef(true);
  useEffect(() => {
    return () => {
      isMounted.current = false;
    };
  }, []);

  const create = useMutation({
    mutationFn: () =>
      apiPost("/api/memory/external-events", {
        event_type: eventType,
        start_date: startDate,
        end_date: endDate,
        description: description.trim(),
      }),
    onSuccess: () => {
      // Even if this v1 instance unmounted before the request
      // resolved, the query invalidation is harmless to fire — it
      // just refetches. But onClose would close whatever v2 modal
      // is currently mounted, so gate that.
      qc.invalidateQueries({ queryKey: ["external-events"] });
      if (isMounted.current) onClose();
    },
  });

  // Block save on obvious bad input — backend also enforces, but
  // client-side gating keeps the disabled state honest.
  const descMissing = description.trim() === "";
  const dateRangeBad = endDate < startDate;
  const blocked = descMissing || dateRangeBad;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={SHEET_BACKDROP}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={SHEET_PANEL}>
        <div className={SHEET_BAR_STRIP}>
          <SheetBar
            title="Log event"
            left={
              <button
                type="button"
                onClick={onClose}
                disabled={create.isPending}
                className={BAR_ACTION}
              >
                Cancel
              </button>
            }
            right={
              <button
                type="button"
                onClick={() => create.mutate()}
                disabled={create.isPending || blocked}
                className={BAR_ACTION_PRIMARY}
              >
                {create.isPending ? "Saving…" : "Save"}
              </button>
            }
          />
        </div>
        <div className={`${SHEET_BODY} space-y-4`}>
          <FormGroup>
            <ChoiceRow
              label="Type"
              value={eventType}
              onChange={setEventType}
              options={EVENT_TYPES}
              labels={TYPE_LABEL}
            />
            <DateRow
              label="Start"
              value={startDate}
              min={minDate}
              max={maxDate}
              onChange={setStartDate}
            />
            <DateRow
              label="End"
              value={endDate}
              min={startDate > minDate ? startDate : minDate}
              max={maxDate}
              onChange={setEndDate}
            />
          </FormGroup>
          {dateRangeBad && (
            <p className="px-1 text-callout text-rose-700 dark:text-rose-400">
              End must be on or after start.
            </p>
          )}

          <label className="block space-y-2">
            <span className="px-1 text-callout text-muted-foreground">
              Description
            </span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                eventType === "travel"
                  ? "Flew to Tokyo, 13h ahead"
                  : eventType === "illness"
                    ? "Stomach bug, low energy"
                    : "Demo prep crunch week"
              }
              rows={3}
              className="w-full resize-none rounded-xl bg-muted/60 px-4 py-3 text-body outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>

          {create.isError && (
            <p className="px-1 text-callout text-rose-700 dark:text-rose-400">
              {(create.error as Error | null)?.message ?? "Save failed."}
            </p>
          )}

          <p className="px-1 text-caption text-muted-foreground">
            The coach sees this when reading your numbers.
          </p>
        </div>
      </div>
    </div>
  );
}
