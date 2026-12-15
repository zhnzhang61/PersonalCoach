import { PageHeader } from "@/components/page-header";
import { TodayEyebrow } from "@/components/today-eyebrow";
import { CoachThread } from "@/components/coach/coach-thread";

// The title lives here, at page level, like on every other page: the
// large title scrolls away and PageHeader's slim bar takes over. (It
// used to be rendered inside CoachThread so title, subtitle and actions
// could be pinned as one block — about 190px of a phone screen. The
// slim bar can only stay pinned while its parent is on screen, so it
// must be a child of the page root, not of a wrapper inside the thread.)
export default function CoachPage() {
  return (
    <div className="type-v2 mx-auto w-full max-w-4xl">
      <PageHeader eyebrow={<TodayEyebrow />} title="Coach" />
      <div className="px-5 pb-8 sm:px-8">
        <CoachThread />
      </div>
    </div>
  );
}
