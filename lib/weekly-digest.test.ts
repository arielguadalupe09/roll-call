import { describe, expect, it } from "vitest";
import { buildWeeklyDigest, type DigestClass } from "./weekly-digest";

const base: DigestClass = {
  name: "BSIT 1A",
  subject: "CSS 113",
  studentIds: ["a", "b"],
  attendance: [],
  rules: null,
  pendingExcuses: 0,
  openSessions: 0,
};

describe("buildWeeklyDigest", () => {
  it("summarizes last week against the week before", () => {
    const attendance = [
      // Week before: everyone present.
      { student_id: "a", date: "2026-11-24", status: "present" as const },
      { student_id: "b", date: "2026-11-24", status: "present" as const },
      // Last week: b absent once.
      { student_id: "a", date: "2026-12-01", status: "present" as const },
      { student_id: "b", date: "2026-12-01", status: "absent" as const },
      { student_id: "a", date: "2026-12-03", status: "late" as const },
      { student_id: "b", date: "2026-12-03", status: "present" as const },
    ];
    const d = buildWeeklyDigest({
      teacherName: "Maria Santos",
      classes: [{ ...base, attendance, pendingExcuses: 1 }],
      today: "2026-12-07",
      appUrl: "https://gains.example/",
    })!;
    expect(d.body).toContain("Good morning, Maria.");
    expect(d.body).toContain("2026-11-30 to 2026-12-06");
    expect(d.body).toContain("- BSIT 1A (CSS 113): 75% attendance over 2 sessions, was 100%");
    expect(d.body).toContain("1 excuse letter to review");
    expect(d.body).toContain("https://gains.example/dashboard");
    // b: 1 of 3 dates missed = 33%: FA.
    expect(d.body).toContain("1 student at FA");
    // a: one late (⅓) of 3; one more absence = 1⅓ of 4 = 33%.
    expect(d.subject).toBe("GAINS weekly summary: 1 at FA, 1 one absence away, 1 excuse waiting");
    // Counts only, never names.
    expect(d.body).not.toMatch(/\bb\b.*absent/);
  });

  it("sends nothing when there's nothing to say", () => {
    expect(buildWeeklyDigest({ teacherName: null, classes: [base], today: "2026-12-07", appUrl: "x" })).toBeNull();
    expect(buildWeeklyDigest({ teacherName: null, classes: [], today: "2026-12-07", appUrl: "x" })).toBeNull();
  });

  it("mentions sessions left open even in a quiet week", () => {
    const d = buildWeeklyDigest({ teacherName: null, classes: [{ ...base, openSessions: 1 }], today: "2026-12-07", appUrl: "x" })!;
    expect(d.body).toContain("no sessions last week; 1 session still open");
    expect(d.body.startsWith("Good morning.")).toBe(true);
  });
});
