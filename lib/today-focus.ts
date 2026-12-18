import type { DayOfWeek, ScheduleEntry } from "./types";

// Which scheduled class the Dashboard's Today card is about, from the
// teacher's weekly Schedule and their local "now" (always computed in the
// browser: the server runs in UTC, the school in UTC+8).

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

function atTime(day: Date, time: string): Date {
  const minutes = toMinutes(time);
  const d = new Date(day);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d;
}

// Nearest upcoming start of a weekly-recurring entry from `now`, ignoring
// school_year/semester (a teacher only has one or two active terms' worth of
// entries at a time in practice, so the rare overlap isn't worth extra
// plumbing for a glance widget).
export function nextOccurrence(entry: Pick<ScheduleEntry, "day_of_week" | "start_time">, now: Date): Date {
  const targetDay = DAY_INDEX[entry.day_of_week];
  const startMinutes = toMinutes(entry.start_time);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  let dayDelta = (targetDay - now.getDay() + 7) % 7;
  if (dayDelta === 0 && startMinutes <= nowMinutes) dayDelta = 7;

  const result = new Date(now);
  result.setDate(now.getDate() + dayDelta);
  result.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
  return result;
}

export type TodayFocus<E extends ScheduleEntry = ScheduleEntry> = {
  entry: E;
  start: Date;
  end: Date;
  // live: in session right now; today: starts later today; later: the
  // next class on another day (nothing left today).
  state: "live" | "today" | "later";
  // Today's other classes after this one, earliest first.
  laterToday: { entry: E; start: Date }[];
};

const DAYS: (DayOfWeek | null)[] = [null, "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", null];

export function todayFocus<E extends ScheduleEntry>(entries: E[], now: Date): TodayFocus<E> | null {
  if (entries.length === 0) return null;
  const today = DAYS[now.getDay()];
  const todays = entries
    .filter((e) => e.day_of_week === today)
    .map((entry) => ({ entry, start: atTime(now, entry.start_time), end: atTime(now, entry.end_time) }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  // A class in session wins over one starting later today; with two
  // overlapping (a schedule typo), the one that started last.
  const live = todays.filter((t) => t.start <= now && now < t.end).at(-1);
  const pick = live ?? todays.find((t) => t.start > now);
  if (pick) {
    return {
      ...pick,
      state: live ? "live" : "today",
      laterToday: todays.filter((t) => t.start > pick.start && t.entry.id !== pick.entry.id).map(({ entry, start }) => ({ entry, start })),
    };
  }

  const [soonest] = entries
    .map((entry) => ({ entry, start: nextOccurrence(entry, now) }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  return { entry: soonest.entry, start: soonest.start, end: atTime(soonest.start, soonest.entry.end_time), state: "later", laterToday: [] };
}
