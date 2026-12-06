import { resolveAttendanceRules, type AttendanceRules } from "./attendance-rules";
import type { Attendance, Student } from "./types";

// Early warning for "Failure due to Absences": who has already reached the
// FA line, and who would reach it with one more absence. Same counting as
// failedDueToAbsences in lib/dhvsu-grade.ts (absent = 1, late = 1/3,
// excused = 0, no record on a class date = absent), over the class dates
// held so far. More class dates later lower the percentage again, so
// "one more absence" is a warning for today, not a forecast.
export type AbsenceRisk = {
  id: string;
  name: string;
  // Absences, with each late as 1/3.
  missed: number;
  classDates: number;
  // missed / classDates, 0-100.
  percent: number;
  // fa: at or past the line now; next: the next absence reaches it.
  level: "fa" | "next";
};

export function absenceRisks(
  students: Pick<Student, "id" | "name">[],
  attendance: Pick<Attendance, "student_id" | "date" | "status">[],
  rawRules: AttendanceRules | null | undefined,
): AbsenceRisk[] {
  const rules = resolveAttendanceRules(rawRules ?? null);
  if (rules.faThreshold == null) return [];
  const dates = new Set(attendance.map((a) => a.date));
  const n = dates.size;
  if (n === 0) return [];
  const line = rules.faThreshold / 100;

  const missedBy = new Map<string, number>();
  const recordedBy = new Map<string, Set<string>>();
  for (const a of attendance) {
    const seen = recordedBy.get(a.student_id) ?? new Set<string>();
    if (seen.has(a.date)) continue;
    seen.add(a.date);
    recordedBy.set(a.student_id, seen);
    const add = a.status === "absent" ? 1 : a.status === "late" ? 1 / 3 : 0;
    missedBy.set(a.student_id, (missedBy.get(a.student_id) ?? 0) + add);
  }

  const out: AbsenceRisk[] = [];
  for (const s of students) {
    const unrecorded = n - (recordedBy.get(s.id)?.size ?? 0);
    const missed = (missedBy.get(s.id) ?? 0) + unrecorded;
    // Small epsilon: three lates are exactly one absence.
    const eps = 1e-9;
    let level: AbsenceRisk["level"] | null = null;
    if (missed + eps >= line * n) level = "fa";
    else if (missed + 1 + eps >= line * (n + 1)) level = "next";
    if (level) out.push({ id: s.id, name: s.name, missed, classDates: n, percent: (missed / n) * 100, level });
  }
  return out.sort((a, b) => (a.level === b.level ? b.percent - a.percent : a.level === "fa" ? -1 : 1));
}

// "2⅓ absences": lates make thirds.
export function formatMissed(missed: number): string {
  const whole = Math.floor(missed + 1e-9);
  const thirds = Math.round((missed - whole) * 3);
  const frac = thirds === 1 ? "⅓" : thirds === 2 ? "⅔" : "";
  if (whole === 0 && frac) return frac;
  return `${whole}${frac}`;
}
