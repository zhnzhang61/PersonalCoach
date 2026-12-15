"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import { CloudOff, Plug } from "lucide-react";
import { Section, Surface, SurfaceMessage } from "@/components/ui/section";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet } from "@/lib/api";
import type {
  CalendarEvent,
  CalendarEventsResponse,
  CalendarEventSource,
} from "@/lib/types";

type ViewMode = "month" | "day";

// FullCalendar's view names — keep our ViewMode minimal but map to its
// vocabulary at the boundary.
const FC_VIEW: Record<ViewMode, string> = {
  month: "dayGridMonth",
  day: "timeGridDay",
};

// Source-specific colors. The "source" discriminator on each event drives
// styling so the user can tell at a glance which calendar an item came
// from. Same colors used in tooltips, future legend, etc.
const SOURCE_STYLE: Record<CalendarEventSource, { bg: string; border: string; text: string }> = {
  google: { bg: "#475569", border: "#475569", text: "#ffffff" },         // slate = life event
  google_error: { bg: "#fee2e2", border: "#dc2626", text: "#991b1b" },   // red
  manual: { bg: "#fc4c02", border: "#fc4c02", text: "#ffffff" },         // strava-orange (manual activities)
  garmin_run: { bg: "#16a34a", border: "#16a34a", text: "#ffffff" },     // green = completed run
  // AI-authored planned workout (PR P4b). Distinct hue from the
  // green of completed runs so a glance answers "done vs upcoming".
  // Amber reads as "pending" in the rest of the palette.
  planned_workout: { bg: "#d97706", border: "#d97706", text: "#ffffff" },
};

export function PlanCalendar() {
  const [view, setView] = useState<ViewMode>("month");
  // FullCalendar reports the visible date window via datesSet. We feed
  // those dates back into the events query so the API only fetches what's
  // currently on screen — no point loading a year of Google events when
  // showing today.
  const [range, setRange] = useState<{ start: string; end: string } | null>(
    null,
  );
  const calRef = useRef<FullCalendar | null>(null);
  // The day whose events are listed under the grid; starts on today.
  const [todayIso] = useState(() => isoDay(new Date()));
  const [selectedDay, setSelectedDay] = useState(todayIso);

  const eventsQuery = useQuery({
    queryKey: ["calendar", "events", range?.start, range?.end],
    queryFn: () =>
      apiGet<CalendarEventsResponse>(
        `/api/calendar/events?start=${encodeURIComponent(range!.start)}` +
          `&end=${encodeURIComponent(range!.end)}`,
      ),
    enabled: !!range,
    staleTime: 30_000,
  });

  const fcEvents = useMemo(() => {
    const items = eventsQuery.data?.events ?? [];
    return items
      .filter((e) => e.source !== "google_error")
      .map((e: CalendarEvent) => {
        const style = SOURCE_STYLE[e.source];
        return {
          id: e.id,
          title: e.title,
          start: e.start,
          end: e.end,
          allDay: e.all_day,
          backgroundColor: style.bg,
          borderColor: style.border,
          textColor: style.text,
          extendedProps: {
            source: e.source,
            description: e.description ?? null,
            location: e.location ?? null,
            activity_id: e.activity_id ?? null,
          },
        };
      });
  }, [eventsQuery.data]);

  // "expired" (refresh token died) vs "disconnected" (never linked) drive
  // different copy below — see the banner. Fall back to deriving from the
  // boolean for any old/cached response that predates google_state.
  const googleState =
    eventsQuery.data?.google_state ??
    (eventsQuery.data
      ? eventsQuery.data.google_connected
        ? "connected"
        : "disconnected"
      : null);
  const googleError = eventsQuery.data?.events.find(
    (e) => e.source === "google_error",
  );

  const onChangeView = (next: ViewMode) => {
    setView(next);
    calRef.current?.getApi().changeView(FC_VIEW[next]);
  };

  // Events of the picked day, for the list under the grid. An all-day
  // event's `end` is exclusive (the day after its last day).
  const dayEvents = useMemo(() => {
    const items = eventsQuery.data?.events ?? [];
    return items
      .filter((e) => e.source !== "google_error")
      .filter((e) => {
        if (e.all_day) {
          // Date-only strings: no time zone involved.
          const s = e.start.slice(0, 10);
          const en = e.end ? e.end.slice(0, 10) : s;
          return s <= selectedDay && selectedDay < (en > s ? en : nextDay(s));
        }
        // A timed event carries its own UTC offset (a flight booked in
        // another zone). The grid places it on the browser-local day,
        // so the list must use that same day, not the date written in
        // the string.
        // Overlap test against the day's bounds, end exclusive: an
        // event ending exactly at midnight has no time on the next day.
        // The end is the NEXT local midnight, found by stepping the
        // calendar date: on a daylight-saving day the gap is 23 or 25
        // hours, not 24.
        const dayStart = new Date(selectedDay + "T00:00:00").getTime();
        const dayEnd = new Date(nextDay(selectedDay) + "T00:00:00").getTime();
        const start = new Date(e.start).getTime();
        if (Number.isNaN(start)) return e.start.slice(0, 10) === selectedDay;
        const endRaw = e.end ? new Date(e.end).getTime() : NaN;
        // No end, or a zero-length event: treat it as an instant.
        const end = Number.isNaN(endRaw) || endRaw <= start ? start + 1 : endRaw;
        return start < dayEnd && end > dayStart;
      })
      .sort((a, b) => {
        if (a.all_day !== b.all_day) return a.all_day ? -1 : 1;
        if (a.all_day) return a.start.localeCompare(b.start);
        // Timed: by instant. The strings carry different UTC offsets
        // (or none), so their text order is not their time order.
        const ta = new Date(a.start).getTime();
        const tb = new Date(b.start).getTime();
        if (Number.isNaN(ta) || Number.isNaN(tb)) {
          return a.start.localeCompare(b.start);
        }
        return ta - tb;
      });
  }, [eventsQuery.data, selectedDay]);

  return (
    <Section
      title="Calendar"
      action={
        <Segmented
          label="Calendar view"
          options={VIEW_OPTIONS}
          value={view}
          onChange={onChangeView}
        />
      }
    >
      {googleState === "expired" && (
        <CalendarNotice
          href="/oauth/google/start"
          icon={<Plug className="size-5 shrink-0 text-warm-fg" />}
          text="Google Calendar session expired. Reconnect to keep seeing life events next to your training."
          action="Reconnect"
        />
      )}
      {googleState === "disconnected" && (
        <CalendarNotice
          href="/oauth/google/start"
          icon={<Plug className="size-5 shrink-0 text-muted-foreground" />}
          text="Connect Google Calendar to see life events next to your training."
          action="Connect"
        />
      )}
      {googleState === "error" && (
        <CalendarNotice
          icon={<CloudOff className="size-5 shrink-0 text-muted-foreground" />}
          text="Couldn’t reach Google Calendar just now. Life events will reappear once the connection is back."
        />
      )}
      {googleError && (
        <Surface>
          <SurfaceMessage tone="error">{googleError.title}</SurfaceMessage>
        </Surface>
      )}
      {eventsQuery.isError && (
        <Surface>
          <SurfaceMessage tone="error">
            Could not load the calendar: {(eventsQuery.error as Error).message}
          </SurfaceMessage>
        </Surface>
      )}

      <Surface>
        {/* On a phone a month cell is ~50px wide, so event titles in it
            were cut to "9:00 Gy". There the grid shows each event as a
            coloured bar only (see .plan-calendar in globals.css) and the
            day's events are listed in full underneath. */}
        <div className="plan-calendar p-2 sm:p-3">
          <FullCalendar
            ref={calRef}
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
            initialView={FC_VIEW[view]}
            headerToolbar={{
              left: "title",
              center: "",
              right: "today prev,next",
            }}
            height="auto"
            events={fcEvents}
            firstDay={1}
            fixedWeekCount={false}
            nowIndicator
            datesSet={(arg) => {
              // Depend on the visible range (the query below refetches on
              // it).
              setRange({ start: arg.startStr, end: arg.endStr });
              // Keep the listed day inside what is on screen: after
              // prev / next / Today the old pick may belong to another
              // month, and the query only holds the visible range, so
              // the list would read "Nothing on this day" for it.
              const from = arg.startStr.slice(0, 10);
              const to = arg.endStr.slice(0, 10); // exclusive
              setSelectedDay((prev) => {
                if (prev >= from && prev < to) return prev;
                if (todayIso >= from && todayIso < to) return todayIso;
                return isoDay(arg.view.currentStart);
              });
            }}
            dateClick={(arg) => setSelectedDay(arg.dateStr.slice(0, 10))}
            eventClick={(arg) => {
              if (arg.event.start) setSelectedDay(isoDay(arg.event.start));
            }}
            dayCellClassNames={(arg) =>
              isoDay(arg.date) === selectedDay ? ["is-picked"] : []
            }
            dayMaxEvents={3}
            // "+3", not "+3 more": the long form is cut off in a phone cell.
            moreLinkContent={(arg) => `+${arg.num}`}
            eventDisplay="block"
            displayEventEnd
            eventTimeFormat={{
              hour: "numeric",
              minute: "2-digit",
              meridiem: "short",
            }}
          />
        </div>
        <div className="border-t border-border">
          <p className="px-4 pt-3 text-callout font-semibold">
            {formatPickedDay(selectedDay, todayIso)}
          </p>
          {eventsQuery.isLoading && !eventsQuery.data ? (
            <Skeleton className="m-4 h-12" />
          ) : dayEvents.length === 0 ? (
            <p className="px-4 pb-4 pt-1 text-callout text-muted-foreground">
              Nothing on this day.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {dayEvents.map((e) => (
                <li key={e.id} className="flex items-start gap-3 px-4 py-3">
                  <span
                    className="mt-1.5 size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: SOURCE_STYLE[e.source].bg }}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-callout">{e.title}</p>
                    <p className="text-caption text-muted-foreground">
                      {[SOURCE_LABEL[e.source], eventTime(e)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Surface>
    </Section>
  );
}

function CalendarNotice({
  href,
  icon,
  text,
  action,
}: {
  href?: string;
  icon: React.ReactNode;
  text: string;
  action?: string;
}) {
  const inner = (
    <div className="flex items-center gap-3 p-4">
      {icon}
      <span className="flex-1 text-callout">{text}</span>
      {action && <span className="text-callout font-semibold">{action}</span>}
    </div>
  );
  return (
    <Surface>
      {href ? (
        <a href={href} className="block hover:bg-muted/30">
          {inner}
        </a>
      ) : (
        inner
      )}
    </Surface>
  );
}

const VIEW_OPTIONS = [
  { value: "month", label: "Month" },
  { value: "day", label: "Day" },
] as const;

const SOURCE_LABEL: Record<CalendarEventSource, string> = {
  google: "Calendar",
  google_error: "",
  manual: "Logged activity",
  garmin_run: "Run",
  planned_workout: "Planned",
};

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function nextDay(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + 1);
  return isoDay(d);
}

function formatPickedDay(iso: string, todayIso: string): string {
  const d = new Date(iso + "T00:00:00");
  const label = d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  return iso === todayIso ? `Today · ${label}` : label;
}

// "9:00 – 10:00 AM" for a timed event, "All day" otherwise.
function eventTime(e: CalendarEvent): string {
  if (e.all_day) return "All day";
  const fmt = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  const start = new Date(e.start);
  if (Number.isNaN(start.getTime())) return "";
  if (!e.end || Number.isNaN(new Date(e.end).getTime())) return fmt(e.start);
  return `${fmt(e.start)} – ${fmt(e.end)}`;
}
