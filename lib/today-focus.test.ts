import { describe, expect, it } from "vitest";
import { nextOccurrence, todayFocus } from "./today-focus";
import type { DayOfWeek, ScheduleEntry } from "./types";

const entry = (id: string, day: DayOfWeek, start: string, end: string): ScheduleEntry => ({
  id,
  teacher_id: "t",
  school_year: "2026-2027",
  semester: "1st",
  day_of_week: day,
  start_time: start,
  end_time: end,
  subject_code: id,
  section: null,
  room: null,
  created_at: "",
});

// 2026-12-16 is a Wednesday.
const wed = (h: number, m = 0) => new Date(2026, 11, 16, h, m);

describe("todayFocus", () => {
  const schedule = [
    entry("early", "Wednesday", "07:30", "09:00"),
    entry("mid", "Wednesday", "10:30", "12:00"),
    entry("late", "Wednesday", "13:30", "15:00"),
    entry("mon", "Monday", "07:30", "09:00"),
  ];

  it("picks the class in session, with the rest of today after it", () => {
    const f = todayFocus(schedule, wed(11))!;
    expect(f.state).toBe("live");
    expect(f.entry.id).toBe("mid");
    expect(f.laterToday.map((t) => t.entry.id)).toEqual(["late"]);
  });

  it("picks the next class today between classes", () => {
    const f = todayFocus(schedule, wed(9, 30))!;
    expect(f.state).toBe("today");
    expect(f.entry.id).toBe("mid");
    expect(f.start.getHours()).toBe(10);
  });

  it("falls back to the next class on another day once today is done", () => {
    const f = todayFocus(schedule, wed(16))!;
    expect(f.state).toBe("later");
    expect(f.entry.id).toBe("mon");
    expect(f.start.getDay()).toBe(1);
    expect(f.end.getHours()).toBe(9);
    expect(f.laterToday).toEqual([]);
  });

  it("is null with no schedule", () => {
    expect(todayFocus([], wed(9))).toBeNull();
  });
});

describe("nextOccurrence", () => {
  it("goes to next week once today's start has passed", () => {
    const next = nextOccurrence(entry("x", "Wednesday", "07:30", "09:00"), wed(8));
    expect(next.getDate()).toBe(23);
  });
});
