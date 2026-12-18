"use client";

import Link from "next/link";
import type { ScheduleEntry } from "@/lib/types";
import { matchScheduleToClass } from "@/lib/schedule-match";
import { formatTime12h } from "@/lib/time-format";
import { todayFocus } from "@/lib/today-focus";
import { useNow } from "@/app/_components/use-now";
import { relativeLabel } from "@/app/_components/next-session-widget";
import Button from "@/app/_components/button";
import type { PhoneClass } from "./phone-today";

const SCAN_ICON =
  "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16";

// A slim banner at the top of the desktop Dashboard: the class in session
// now, or the next one, with its attendance actions one click away -- the
// desktop version of the phone Today view (phone-today.tsx), which shows
// below md instead. Client-side because "now" is the teacher's local time
// (the server runs in UTC).
export default function TodayCard({
  entries,
  classes,
  classInfo,
}: {
  entries: ScheduleEntry[];
  classes: PhoneClass[];
  // Per class id: average attendance so far, and how many students in it
  // need attention.
  classInfo: Record<string, { rate: number | null; attention: number }>;
}) {
  const now = useNow();
  const shell = "relative hidden overflow-hidden rounded-[14px] border border-line/70 bg-card px-5 py-4 shadow-card md:block";
  const accent = <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-gold" />;

  // Same box before mount, so nothing below shifts when the time arrives.
  if (!now) return <section className={`${shell} h-[5.5rem]`}>{accent}</section>;

  const focus = todayFocus(entries, now);

  if (!focus) {
    return (
      <section className={shell}>
        {accent}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            <span className="font-semibold text-ink">Set up your week.</span> Add your class times in Schedule, and your
            next class shows up here with attendance one click away.
          </p>
          <Button href="/schedule" variant="secondary" size="sm">
            Open Schedule
          </Button>
        </div>
      </section>
    );
  }

  const { entry, start, end, state, laterToday } = focus;
  const cls = matchScheduleToClass(entry, classes);
  const code = `${entry.subject_code}${entry.section ? ` · ${entry.section}` : ""}`;
  const mins = Math.round((start.getTime() - now.getTime()) / 60000);
  const chip =
    state === "live"
      ? `In class now · until ${formatTime12h(end)}`
      : state === "today"
        ? mins < 60
          ? `Next · in ${mins} min`
          : `Next · today, ${formatTime12h(start)}`
        : `Next class · ${relativeLabel(start, now)}`;
  const info = cls ? classInfo[cls.id] : undefined;
  const details = [
    `${formatTime12h(start)} – ${formatTime12h(end)}`,
    entry.room,
    cls ? `${cls.studentCount} student${cls.studentCount === 1 ? "" : "s"}` : null,
    info?.rate != null ? `${Math.round(info.rate * 100)}% attendance` : null,
  ].filter(Boolean);
  const attention = info?.attention ?? 0;

  return (
    <section className={shell} aria-label="Today">
      {accent}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                state === "live" ? "bg-success/10 text-success-text" : "bg-gold-soft text-warning-text"
              }`}
            >
              {state === "live" && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-success align-middle" />}
              {chip}
            </span>
            <h2 className="truncate font-display text-xl font-semibold text-ink">{cls?.name ?? code}</h2>
            {cls && <span className="hidden min-w-0 truncate text-sm text-muted lg:inline">{cls.subject ?? code}</span>}
          </div>
          <p className="mt-1.5 truncate text-sm text-muted">
            {details.join(" · ")}
            {attention > 0 && (
              <>
                {" · "}
                <span className="font-medium text-danger">{attention} need attention</span>
              </>
            )}
            {laterToday.length > 0 && (
              <>
                <span className="mx-2 text-line">|</span>
                Also today:{" "}
                {laterToday
                  .map(({ entry: e, start: s }) => `${e.subject_code}${e.section ? ` · ${e.section}` : ""}, ${formatTime12h(s)}`)
                  .join("; ")}
              </>
            )}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {cls && state !== "later" && (
            <>
              <Button href={`/scan/${cls.slug}`} size="sm" className="gap-1.5">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d={SCAN_ICON} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Scan attendance
              </Button>
              <Button href={`/checkin/${cls.slug}`} variant="secondary" size="sm">
                Self check-in
              </Button>
              {cls.zoomJoinUrl && (
                <Button href={cls.zoomJoinUrl} external target="_blank" variant="secondary" size="sm">
                  Join Zoom
                </Button>
              )}
            </>
          )}
          {cls ? (
            <Button href={`/dashboard/classes/${cls.slug}`} variant="secondary" size="sm">
              Open class
            </Button>
          ) : (
            <Link href="/schedule" className="text-sm text-muted">
              Not matched to a class yet.{" "}
              <span className="font-medium text-navy underline underline-offset-2">Check the subject code in Schedule</span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
