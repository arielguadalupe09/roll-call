"use client";

import type { DayOfWeek, ScheduleEntry } from "@/lib/types";
import { formatTime12h } from "@/lib/time-format";
import { useNow } from "./use-now";

const DAY_INDEX: Record<DayOfWeek, number> = {
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
};

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

// Nearest upcoming occurrence of a weekly-recurring entry from `now`,
// ignoring school_year/semester (a teacher only has one or two active
// terms' worth of entries at a time in practice, so the rare overlap isn't
// worth extra plumbing for a glance widget).
export function nextOccurrence(entry: ScheduleEntry, now: Date): Date {
  const targetDay = DAY_INDEX[entry.day_of_week];
  const startMinutes = toMinutes(entry.start_time);
  const nowDay = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  let dayDelta = (targetDay - nowDay + 7) % 7;
  if (dayDelta === 0 && startMinutes <= nowMinutes) dayDelta = 7;

  const result = new Date(now);
  result.setDate(now.getDate() + dayDelta);
  result.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
  return result;
}

export function relativeLabel(target: Date, now: Date): string {
  const diffMs = target.getTime() - now.getTime();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 60) return `in ${diffMin} min`;
  const sameDay = target.toDateString() === now.toDateString();
  const time = formatTime12h(target);
  if (sameDay) return `today, ${time}`;
  const isTomorrow = target.toDateString() === new Date(now.getTime() + 86400000).toDateString();
  if (isTomorrow) return `tomorrow, ${time}`;
  return `${target.toLocaleDateString(undefined, { weekday: "short" })}, ${time}`;
}

// The next few scheduled classes, soonest first -- under the calendar on the
// dashboard, filling the rest of that column.
export function NextSessionWidget({
  scheduleEntries,
  limit = 4,
}: {
  scheduleEntries: ScheduleEntry[];
  limit?: number;
}) {
  // Null until mounted: which class is "next" depends on the teacher's
  // local time, which the server (UTC) doesn't know.
  const now = useNow();
  const upcoming = now
    ? scheduleEntries
        .map((entry) => ({ entry, at: nextOccurrence(entry, now) }))
        .sort((a, b) => a.at.getTime() - b.at.getTime())
        .slice(0, limit)
    : [];

  return (
    // Solid navy with a bell, so it stands out from the white cards around it.
    <div className="flex h-full flex-col rounded-[14px] bg-navy p-5 text-card">
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-lg font-semibold">Upcoming Classes</p>
        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card/10 text-gold">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {upcoming.length > 0 && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-gold ring-2 ring-navy" />}
        </span>
      </div>
      {now && upcoming.length === 0 && <p className="mt-3 text-sm text-card/70">No classes in your schedule yet.</p>}
      <ul className="mt-3 divide-y divide-card/15">
        {upcoming.map(({ entry, at }, i) => (
          <li key={entry.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${i === 0 ? "bg-gold" : "bg-card/30"}`} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {entry.subject_code}
                {entry.section ? ` · ${entry.section}` : ""}
              </p>
              <p className="truncate text-xs text-card/70">
                {relativeLabel(at, now!)}
                {entry.room ? ` · ${entry.room}` : ""}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
