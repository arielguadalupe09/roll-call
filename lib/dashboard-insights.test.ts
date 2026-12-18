import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeAttentionItems,
  computeClassStats,
  computeInsights,
  computeStatusMix,
  computeStudentActivityCounts,
  computeWeeklySeries,
  weekStartOf,
  type ClassStats,
} from "./dashboard-insights";
import type { Attendance, ClassRow, GradingConfig, Student } from "./types";

function classRow(overrides: Partial<ClassRow> = {}): ClassRow {
  return {
    id: "class-1",
    teacher_id: "teacher-1",
    name: "BS Info Tech 1A",
    slug: "bs-info-tech-1a",
    subject: "Intro to Programming",
    archived: false,
    program_type: null,
    academic_year: null,
    semester: null,
    course_code: null,
    total_units: null,
    course_type: null,
    year_level: null,
    campus: null,
    college: null,
    department: null,
    program: null,
    session_schedule: null,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function student(id: string): Student {
  return {
    id,
    class_id: "class-1",
    name: id,
    code: id,
    device_id: null,
    created_at: "2026-01-01T00:00:00Z",
  };
}

function attendanceRow(overrides: Partial<Attendance> & { id: string; student_id: string; date: string; status: Attendance["status"] }): Attendance {
  return {
    class_id: "class-1",
    method: "manual",
    recorded_at: `${overrides.date}T08:00:00Z`,
    ...overrides,
  };
}

function config(overrides: Partial<GradingConfig> = {}): GradingConfig {
  return {
    class_id: "class-1",
    weight_attendance: 0,
    weight_assignment: 0,
    weight_recitation: 0,
    weight_quiz: 0,
    weight_written: 0,
    weight_laboratory: 0,
    weight_major_exam: 0,
    weight_other: 0,
    criteria_labels: {},
    use_prelims: false,
    prelim_weight: 0,
    midterm_weight: 50,
    finals_weight: 50,
    prelim_end_date: null,
    midterm_end_date: null,
    show_assignment: true,
    show_recitation: true,
    show_quiz: true,
    show_written: true,
    show_laboratory: true,
    show_other: true,
    show_major_exam: true,
    show_attendance: true,
    record_card_layout: {},
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("computeClassStats", () => {
  it("returns a null attendance rate when there are no sessions yet", () => {
    const stats = computeClassStats(classRow(), [student("s1")], [], null);
    expect(stats.attendanceRate).toBeNull();
    expect(stats.studentCount).toBe(1);
  });

  it("computes attendance rate as attended / (students * sessions)", () => {
    const students = [student("s1"), student("s2")];
    const attendance = [
      attendanceRow({ id: "1", student_id: "s1", date: "2026-08-01", status: "present" }),
      attendanceRow({ id: "2", student_id: "s2", date: "2026-08-01", status: "absent" }),
    ];
    const stats = computeClassStats(classRow(), students, attendance, null);
    expect(stats.attendanceRate).toBe(0.5);
  });

  it("treats late as attended, same as present", () => {
    const attendance = [attendanceRow({ id: "1", student_id: "s1", date: "2026-08-01", status: "late" })];
    const stats = computeClassStats(classRow(), [student("s1")], attendance, null);
    expect(stats.attendanceRate).toBe(1);
  });

  it("flags gradingConfigured only when weights sum to exactly 100", () => {
    expect(computeClassStats(classRow(), [], [], null).gradingConfigured).toBe(false);
    expect(
      computeClassStats(classRow(), [], [], config({ weight_attendance: 100 })).gradingConfigured,
    ).toBe(true);
    expect(
      computeClassStats(classRow(), [], [], config({ weight_attendance: 50 })).gradingConfigured,
    ).toBe(false);
    // Assignments no longer count toward grades.
    expect(
      computeClassStats(classRow(), [], [], config({ weight_assignment: 100 })).gradingConfigured,
    ).toBe(false);
  });

  it("counts students below the low-attendance threshold", () => {
    const students = [student("s1"), student("s2")];
    const attendance = [
      attendanceRow({ id: "1", student_id: "s1", date: "2026-08-01", status: "present" }),
      attendanceRow({ id: "2", student_id: "s1", date: "2026-08-02", status: "present" }),
      attendanceRow({ id: "3", student_id: "s2", date: "2026-08-01", status: "absent" }),
    ];
    const stats = computeClassStats(classRow(), students, attendance, null);
    // s1 attended 2/2 sessions (100%), s2 attended 0/2 (0%, below 75%).
    expect(stats.lowAttendanceStudentCount).toBe(1);
  });

  describe("week-over-week trend", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-08-08T00:00:00Z"));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("detects a drop between the previous and current 7-day windows", () => {
      const attendance = [
        attendanceRow({ id: "1", student_id: "s1", date: "2026-07-27", status: "present" }),
        attendanceRow({ id: "2", student_id: "s1", date: "2026-07-28", status: "present" }),
        attendanceRow({ id: "3", student_id: "s1", date: "2026-08-05", status: "absent" }),
      ];
      const stats = computeClassStats(classRow(), [student("s1")], attendance, null);
      expect(stats.weekTrend).not.toBeNull();
      expect(stats.weekTrend!.previous).toBeGreaterThan(stats.weekTrend!.current);
    });
  });
});

describe("computeStudentActivityCounts", () => {
  it("buckets students by their own attendance rate at the 90%/75% bands", () => {
    const students = [student("s1"), student("s2"), student("s3")];
    const attendance = [
      // s1: 2/2 sessions attended (100%, active).
      attendanceRow({ id: "1", student_id: "s1", date: "2026-08-01", status: "present" }),
      attendanceRow({ id: "2", student_id: "s1", date: "2026-08-02", status: "present" }),
      // s2: 1/2 sessions attended (50%, inactive).
      attendanceRow({ id: "3", student_id: "s2", date: "2026-08-01", status: "present" }),
      // s3: 0/2 sessions attended (0%, inactive).
    ];
    const counts = computeStudentActivityCounts([{ id: "class-1", students, attendance }]);
    expect(counts).toEqual({ active: 1, atRisk: 0, inactive: 2 });
  });

  it("skips a class with no sessions yet instead of miscounting its students", () => {
    const counts = computeStudentActivityCounts([
      { id: "class-1", students: [student("s1")], attendance: [] },
    ]);
    expect(counts).toEqual({ active: 0, atRisk: 0, inactive: 0 });
  });

  it("sums across multiple classes", () => {
    const attendanceA = [attendanceRow({ id: "1", student_id: "s1", date: "2026-08-01", status: "present" })];
    const attendanceB = [attendanceRow({ id: "2", student_id: "s2", date: "2026-08-01", status: "absent" })];
    const counts = computeStudentActivityCounts([
      { id: "class-1", students: [student("s1")], attendance: attendanceA },
      { id: "class-2", students: [student("s2")], attendance: attendanceB },
    ]);
    expect(counts).toEqual({ active: 1, atRisk: 0, inactive: 1 });
  });
});

describe("computeInsights", () => {
  function stat(overrides: Partial<ClassStats>): ClassStats {
    return {
      classRow: classRow(),
      studentCount: 0,
      attendanceRate: null,
      gradingConfigured: true,
      lowAttendanceStudentCount: 0,
      weekTrend: null,
      ...overrides,
    };
  }

  it("flags classes with low-attendance students", () => {
    const insights = computeInsights([
      stat({ classRow: classRow({ name: "BSIT 1A" }), lowAttendanceStudentCount: 1 }),
    ]);
    expect(
      insights.some((i) => i.severity === "warning" && i.text.includes("BSIT 1A")),
    ).toBe(true);
  });

  it("flags classes with no subject set", () => {
    const insights = computeInsights([
      stat({ classRow: classRow({ name: "BSIT 1A", subject: null }) }),
    ]);
    expect(
      insights.some((i) => i.severity === "info" && i.text.includes("no subject set")),
    ).toBe(true);
  });

  it("flags classes with unconfigured grading weights", () => {
    const insights = computeInsights([stat({ gradingConfigured: false })]);
    expect(insights.some((i) => i.text.includes("Grading not set up"))).toBe(true);
  });

  it("returns no insights for a fully healthy, fully configured class", () => {
    const insights = computeInsights([stat({ studentCount: 10, attendanceRate: 0.95 })]);
    expect(insights).toEqual([]);
  });
});

// --- weekly trend + status mix ---

const bareStudent = (id: string): Student => ({ id }) as Student;
const weekAtt = (student_id: string, date: string, status: Attendance["status"] = "present"): Attendance =>
  ({ id: `${student_id}-${date}`, class_id: "c", student_id, date, status }) as Attendance;

describe("weekStartOf", () => {
  it("returns the Monday of the week", () => {
    expect(weekStartOf("2026-11-30")).toBe("2026-11-30"); // Monday
    expect(weekStartOf("2026-11-29")).toBe("2026-11-23"); // Sunday
    expect(weekStartOf("2026-11-25")).toBe("2026-11-23");
    expect(weekStartOf("2026-03-01")).toBe("2026-02-23"); // across a month boundary
  });
});

describe("computeWeeklySeries", () => {
  it("pools classes, weighting by students x sessions", () => {
    const a = {
      students: [bareStudent("a1"), bareStudent("a2")],
      attendance: [weekAtt("a1", "2026-11-23"), weekAtt("a2", "2026-11-23", "late"), weekAtt("a1", "2026-11-25")],
    };
    const b = {
      students: [bareStudent("b1"), bareStudent("b2"), bareStudent("b3"), bareStudent("b4")],
      attendance: [weekAtt("b1", "2026-11-24"), weekAtt("b2", "2026-11-24", "absent"), weekAtt("b1", "2026-11-30")],
    };
    const series = computeWeeklySeries([a, b]);
    // Week of 11-23: a has 2 sessions x 2 students = 4, b has 1 x 4 = 4; attended 3 + 1 = 4.
    expect(series).toEqual([
      { date: "2026-11-23", rate: 0.5, sessions: 3 },
      { date: "2026-11-30", rate: 0.25, sessions: 1 },
    ]);
  });

  it("keeps only the latest weeks and skips empty classes", () => {
    const c = {
      students: [bareStudent("s")],
      attendance: ["2026-11-02", "2026-11-09", "2026-11-16"].map((d) => weekAtt("s", d)),
    };
    const empty = { students: [], attendance: [weekAtt("x", "2026-10-01")] };
    expect(computeWeeklySeries([c, empty], 2).map((p) => p.date)).toEqual(["2026-11-09", "2026-11-16"]);
  });
});

describe("computeStatusMix", () => {
  it("counts missing rows as absent", () => {
    const c = {
      students: [bareStudent("a"), bareStudent("b"), bareStudent("c")],
      attendance: [
        weekAtt("a", "2026-11-23"),
        weekAtt("b", "2026-11-23", "late"),
        weekAtt("a", "2026-11-24", "excused"),
        weekAtt("b", "2026-11-24", "absent"),
      ],
    };
    expect(computeStatusMix([c])).toEqual({ present: 1, late: 1, excused: 1, absent: 3 });
  });
});

describe("computeAttentionItems", () => {
  // Ten class dates. a: 2 absences (FA at 20%); b: 1 absence + 1 late (the
  // next absence reaches FA); c: 3 excused (70% attendance, no FA risk); d: all present.
  const dates = Array.from({ length: 10 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
  const status = (id: string, i: number): Attendance["status"] => {
    if (id === "a" && i < 2) return "absent";
    if (id === "b" && i === 0) return "absent";
    if (id === "b" && i === 1) return "late";
    if (id === "c" && i < 3) return "excused";
    return "present";
  };
  const students = ["a", "b", "c", "d"].map(student);
  const attendance = students.flatMap((s) =>
    dates.map((date, i) => attendanceRow({ id: `${s.id}-${date}`, student_id: s.id, date, status: status(s.id, i) })),
  );

  it("lists FA, then one-more-absence, then excuse letters, then low attendance", () => {
    const items = computeAttentionItems([
      { classRow: classRow(), students, attendance, rules: null, pendingExcuses: 2 },
    ]);
    expect(items.map((i) => (i.kind === "excuse" ? `excuse:${i.count}` : `${i.kind}:${i.name}`))).toEqual([
      "fa:a",
      "next:b",
      "excuse:2",
      "low:c",
    ]);
  });

  it("is empty when nobody needs anything", () => {
    const fine = students.filter((s) => s.id === "d");
    expect(computeAttentionItems([{ classRow: classRow(), students: fine, attendance, rules: null, pendingExcuses: 0 }])).toEqual([]);
  });
});
