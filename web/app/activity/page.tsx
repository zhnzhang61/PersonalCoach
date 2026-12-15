import { PageHeader } from "@/components/page-header";
import { TodayEyebrow } from "@/components/today-eyebrow";
import { TrainingSelector } from "@/components/training-selector";
import { WeekBanner } from "@/components/activity/week-banner";
import { RunList } from "@/components/activity/run-list";
import { AddActivityForm } from "@/components/activity/add-activity-form";
import { Section } from "@/components/ui/section";

// Two sections: which week (the picker and that week's totals), then
// what was done in it. "Add" (a swim, a gym session, a run without a
// watch) sits beside the list heading it adds to.
export default function ActivityPage() {
  return (
    <div className="type-v2 mx-auto w-full max-w-4xl lg:max-w-6xl">
      <PageHeader eyebrow={<TodayEyebrow />} title="Activity" />
      <div className="space-y-8 px-5 pb-10 sm:px-8">
        <Section title="Week">
          <TrainingSelector />
          <WeekBanner />
        </Section>
        <Section title="Activities" action={<AddActivityForm />}>
          <RunList />
        </Section>
      </div>
    </div>
  );
}
