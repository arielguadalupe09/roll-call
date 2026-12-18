"use client";

import type { ScheduleEntry } from "@/lib/types";
import { nextOccurrence, todayFocus } from "@/lib/today-focus";
import { formatTime12h } from "@/lib/time-format";
import { useNow } from "./use-now";

// Moved to lib/today-focus.ts (shared with the Dashboard's Today card);
// re-exported for existing imports.
export { nextOccurrence };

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
  skipFocus = false,
}: {
  scheduleEntries: ScheduleEntry[];
  limit?: number;
  // Leave out the class the Dashboard's Today card already shows.
  skipFocus?: boolean;
}) {
  // Null until mounted: which class is "next" depends on the teacher's
  // local time, which the server (UTC) doesn't know.
  const now = useNow();
  const focusId = now && skipFocus ? todayFocus(scheduleEntries, now)?.entry.id : undefined;
  const upcoming = now
    ? scheduleEntries
        .filter((entry) => entry.id !== focusId)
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
