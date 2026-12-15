import { PageHeader } from "@/components/page-header";
import { TodayEyebrow } from "@/components/today-eyebrow";
import { ExternalEvents } from "@/components/health/external-events";
import { ReadinessCard } from "@/components/health/readiness-card";
import { RecoveryChart } from "@/components/health/recovery-chart";
import { SleepChart } from "@/components/health/sleep-chart";
import { SnapshotCards } from "@/components/health/snapshot-cards";
import { TodaysCheckin } from "@/components/health/todays-checkin";
import { Section } from "@/components/ui/section";

// Order on a phone: what the body says today (the two numbers and the
// one-sentence read), then what you say (the check-in), then the
// context that explains odd numbers, then the 30-day charts.
export default function HealthPage() {
  return (
    <div className="type-v2 mx-auto w-full max-w-4xl lg:max-w-6xl">
      <PageHeader eyebrow={<TodayEyebrow />} title="Health" />
      <div className="grid gap-x-6 gap-y-8 px-5 pb-10 sm:px-8 lg:grid-cols-2 lg:items-start">
        <Section title="Today">
          <SnapshotCards />
          <ReadinessCard />
        </Section>
        <TodaysCheckin />
        <ExternalEvents />
        <RecoveryChart days={30} />
        <SleepChart days={30} />
      </div>
    </div>
  );
}
