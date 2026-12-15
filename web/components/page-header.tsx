"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Page title, iOS large-title style.
//
// The big title is ordinary page content and scrolls away. Once it has
// left the screen a slim bar with the same title fades in at the top.
// The earlier version pinned the whole large header, which kept ~100px
// of a phone screen permanently occupied by a word the reader already
// knows.
//
// `sticky` (default true) enables the slim bar. Pass `sticky={false}`
// when an ancestor provides its own pinned block (CoachThread pins the
// title together with its action pills).
//
// `eyebrow` is `ReactNode` (not just `string`) so callers can pass a
// client component like <TodayEyebrow /> — that's how Server Component
// pages get a dynamic date without baking the build-time date into the
// SSG HTML (see PR #99 review).
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  sticky = true,
}: {
  eyebrow?: ReactNode;
  title: string;
  subtitle?: string;
  sticky?: boolean;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!sticky) return;
    const el = titleRef.current;
    if (!el) return;
    // "Left the screen" = scrolled under where the slim bar will sit
    // (44px), so the two never show at once.
    const io = new IntersectionObserver(
      ([entry]) => setCollapsed(!entry.isIntersecting),
      { rootMargin: "-44px 0px 0px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [sticky]);

  const headerEl = (
    <header className="px-5 pt-6 pb-4 sm:px-8 sm:pt-10">
      {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
      <h1
        ref={titleRef}
        className="font-heading text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl"
      >
        {title}
      </h1>
      {subtitle && (
        <p className="mt-2 max-w-prose text-callout text-muted-foreground">
          {subtitle}
        </p>
      )}
    </header>
  );
  if (!sticky) return headerEl;
  return (
    <>
      {/* Zero-height in the layout (negative margin equal to its own
          height) so it overlays the content instead of pushing it. The
          top padding keeps the title clear of the status bar when the
          app runs full-screen from the home screen. */}
      <div
        aria-hidden={!collapsed}
        className={cn(
          "sticky top-0 z-30 flex items-end justify-center border-b bg-background/90 backdrop-blur-md transition-opacity duration-150",
          collapsed
            ? "border-border opacity-100"
            : "pointer-events-none border-transparent opacity-0",
        )}
        style={{
          height: "calc(2.75rem + env(safe-area-inset-top))",
          marginBottom: "calc(-2.75rem - env(safe-area-inset-top))",
        }}
      >
        <span className="flex h-11 items-center text-body font-semibold">
          {title}
        </span>
      </div>
      {headerEl}
    </>
  );
}
