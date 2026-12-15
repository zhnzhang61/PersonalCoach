import { PageHeader } from "@/components/page-header";
import { TodayEyebrow } from "@/components/today-eyebrow";
import { TrainingSelector } from "@/components/training-selector";
import { CoachingTips } from "@/components/training/coaching-tips";
import { CycleOverview } from "@/components/training/cycle-overview";
import { MonthlyChart } from "@/components/training/monthly-chart";
import { PlanCalendar } from "@/components/training/plan-calendar";
import { StrengthGuide } from "@/components/training/strength-guide";
import { UpcomingWorkouts } from "@/components/training/upcoming-workouts";
import { Section } from "@/components/ui/section";

// Order follows how often each part is needed, most frequent first:
// what to do next (the coming sessions, then the movement guide for the
// gym ones), then where it sits in the month, then how the cycle and
// the long history are going, then the notes. The cycle totals used to
// come first, which put today's session about four screens down on a
// phone.
//
// Desktop pairs: sessions with the strength guide, calendar with
// history; the cycle block and the tips span the width.
export default function TrainingPage() {
  return (
    <div className="type-v2 mx-auto w-full max-w-4xl lg:max-w-6xl">
      <PageHeader eyebrow={<TodayEyebrow />} title="Training" />
      <div className="grid gap-x-6 gap-y-8 px-5 pb-10 sm:px-8 lg:grid-cols-2 lg:items-start">
        <UpcomingWorkouts />
        <StrengthGuide />
        <PlanCalendar />
        <MonthlyChart />
        <div className="min-w-0 lg:col-span-2">
          <Section title="Cycle">
            <TrainingSelector />
            <CycleOverview />
          </Section>
        </div>
        <div className="min-w-0 lg:col-span-2">
          <CoachingTips />
        </div>
      </div>
    </div>
  );
}
