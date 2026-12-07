"use client";

import Link from "next/link";
import type { DayOfWeek, ScheduleEntry } from "@/lib/types";
import { matchScheduleToClass } from "@/lib/schedule-match";
import { formatTime12h } from "@/lib/time-format";
import { useNow } from "@/app/_components/use-now";
import { nextOccurrence, relativeLabel } from "@/app/_components/next-session-widget";

export type PhoneClass = {
  id: string;
  slug: string;
  name: string;
  subject: string | null;
  course_code: string | null;
  studentCount: number;
  // The class's Zoom link, when it has one (migration 0050).
  zoomJoinUrl: string | null;
};

const DAYS: (DayOfWeek | null)[] = [null, "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", null];
const SCAN_ICON =
  "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16";

function at(time: string, now: Date): Date {
  const [h, m] = time.split(":").map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  return d;
}

function ScanIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d={SCAN_ICON} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// The Dashboard on a phone (hidden from md up, where the regular Dashboard
// shows): today's classes from the Schedule, the next one with big Scan
// attendance and Start self check-in buttons, the rest as compact rows with
// a scan button, and a one-line "Needs you". Client-side because "today"
// and "next" are the teacher's local time (the server runs in UTC).
export default function PhoneToday({
  entries,
  classes,
  faTotal,
  excuseTotal,
  unreleasedTotal,
}: {
  entries: ScheduleEntry[];
  classes: PhoneClass[];
  faTotal: number;
  excuseTotal: number;
  unreleasedTotal: number;
}) {
  const now = useNow();
  const todays = now
    ? entries
        .filter((e) => e.day_of_week === DAYS[now.getDay()])
        .sort((a, b) => a.start_time.localeCompare(b.start_time))
        .map((e) => ({ entry: e, cls: matchScheduleToClass(e, classes), start: at(e.start_time, now), end: at(e.end_time, now) }))
    : [];
  const nextIndex = now ? todays.findIndex((t) => t.end > now) : -1;
  const upcoming =
    now && todays.length === 0 && entries.length
      ? [...entries].sort((a, b) => nextOccurrence(a, now).getTime() - nextOccurrence(b, now).getTime())[0]
      : null;

  const heading = !now
    ? " "
    : todays.length === 0
      ? "No classes today"
      : nextIndex === -1
        ? "Done for today"
        : `${todays.length} class${todays.length === 1 ? "" : "es"} today`;

  const needs = [
    faTotal ? `${faTotal} at FA` : null,
    excuseTotal ? `${excuseTotal} excuse letter${excuseTotal === 1 ? "" : "s"}` : null,
    unreleasedTotal ? `${unreleasedTotal} grade${unreleasedTotal === 1 ? "" : "s"} unreleased` : null,
  ].filter(Boolean);

  return (
    <div className="-mx-4 -mt-6 mb-8 md:hidden">
      <header className="bg-navy px-5 pb-6 pt-5 text-card">
        <p className="text-sm text-card/75" suppressHydrationWarning>
          {now ? now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : " "}
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold" suppressHydrationWarning>
          {heading}
        </h1>
        {upcoming && now && (
          <p className="mt-1 text-sm text-card/75">
            Next: {upcoming.subject_code}
            {upcoming.section ? ` · ${upcoming.section}` : ""}, {relativeLabel(nextOccurrence(upcoming, now), now)}
          </p>
        )}
      </header>

      <div className="flex flex-col gap-3 px-4 pt-4">
        {todays.map((t, i) => {
          const title = t.cls?.name ?? `${t.entry.subject_code}${t.entry.section ? ` ${t.entry.section}` : ""}`;
          const where = `${formatTime12h(t.start)}${t.entry.room ? ` · ${t.entry.room}` : ""}`;
          if (i === nextIndex && now) {
            const live = t.start <= now;
            const mins = Math.round((t.start.getTime() - now.getTime()) / 60000);
            return (
              <article key={t.entry.id} className="flex flex-col gap-3 rounded-2xl border-2 border-gold bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-xs font-bold text-warning-text">
                    {live ? "In class now" : mins < 60 ? `Next · in ${mins} min` : "Next"}
                  </span>
                  <span className="truncate text-xs text-muted">{where}</span>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold text-ink">{title}</p>
                  {t.cls && (
                    <p className="truncate text-sm text-muted">
                      {t.cls.subject ?? t.entry.subject_code} · {t.cls.studentCount} student
                      {t.cls.studentCount === 1 ? "" : "s"}
                    </p>
                  )}
                </div>
                {t.cls ? (
                  <>
                    <Link
                      href={`/scan/${t.cls.slug}`}
                      className="flex h-13 items-center justify-center gap-2 rounded-xl bg-navy text-base font-bold text-card"
                    >
                      <ScanIcon />
                      Scan attendance
                    </Link>
                    <Link
                      href={`/checkin/${t.cls.slug}`}
                      className="flex h-11 items-center justify-center rounded-xl border border-line text-sm font-semibold text-navy"
                    >
                      Start self check-in
                    </Link>
                    {t.cls.zoomJoinUrl && (
                      <a
                        href={t.cls.zoomJoinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-11 items-center justify-center rounded-xl border border-line text-sm font-semibold text-navy"
                      >
                        Join Zoom
                      </a>
                    )}
                  </>
                ) : (
                  <Link href="/schedule" className="text-sm font-medium text-navy underline underline-offset-2">
                    Check the subject code in Schedule
                  </Link>
                )}
              </article>
            );
          }
          return (
            <article
              key={t.entry.id}
              className={`flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 ${
                now && t.end <= now ? "opacity-60" : ""
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-muted">{where}</p>
                <p className="truncate text-base font-semibold text-ink">{title}</p>
              </div>
              {t.cls && (
                <Link
                  href={`/scan/${t.cls.slug}`}
                  aria-label={`Scan ${t.cls.name}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-light text-navy"
                >
                  <ScanIcon />
                </Link>
              )}
            </article>
          );
        })}

        {now && entries.length === 0 && (
          <p className="rounded-2xl border border-line bg-card px-4 py-3.5 text-sm text-muted">
            Add your class times in{" "}
            <Link href="/schedule" className="font-medium text-navy underline underline-offset-2">
              Schedule
            </Link>{" "}
            and today&apos;s classes show up here.
          </p>
        )}

        <div className="rounded-2xl border border-line bg-card px-4 py-3.5">
          <p className="text-sm font-semibold text-ink">Needs You</p>
          <p className="mt-1.5 text-sm text-ink">{needs.length ? needs.join(" · ") : "Nothing right now"}</p>
        </div>
      </div>
    </div>
  );
}
