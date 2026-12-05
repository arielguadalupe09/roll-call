import type { AttendanceStatus } from "./types";

// How a class's attendance turns into the Attendance criterion of each term
// grade. Stored per class in grading_configs.attendance_rules (migration
// 0047); null means the DHVSU class record template's own rules, which is
// what every class used before this setting existed -- so existing classes
// grade exactly as before, and only DHVSU-rule classes can use the official
// .xlsx export (its formulas hardcode those rules).
export type AttendanceRules = {
  // Points earned per class date for each status. A class date is worth
  // `present` points, the highest of the four.
  points: Record<AttendanceStatus, number>;
  // transmuted: the earned % goes through the DHVSU transmutation table.
  // percent: the earned % is the attendance grade as-is.
  method: "transmuted" | "percent";
  // A term with no class dates at all (cutoff misplaced, or attendance not
  // taken that term):
  // floor: grades as 0% earned (DHVSU: the transmutation floor);
  // full: grades as 100%;
  // exclude: attendance is left out of that term and the other criteria
  //   are scaled up to fill its weight.
  emptyTerm: "floor" | "full" | "exclude";
  // "Failure due to Absences": absences (each late = 1/3) reaching this %
  // of all class dates. null turns it off.
  faThreshold: number | null;
};

export const DHVSU_ATTENDANCE_RULES: AttendanceRules = {
  points: { present: 5, late: 3, excused: 2, absent: 0 },
  method: "transmuted",
  emptyTerm: "floor",
  faThreshold: 20,
};

export const ATTENDANCE_STATUSES: AttendanceStatus[] = ["present", "late", "excused", "absent"];

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// The stored JSON (or null) as a complete, sane rule set. Anything missing
// or out of range falls back to the DHVSU value.
export function resolveAttendanceRules(raw: unknown): AttendanceRules {
  if (raw == null || typeof raw !== "object") return DHVSU_ATTENDANCE_RULES;
  const r = raw as Partial<Record<keyof AttendanceRules, unknown>>;
  const rawPoints = (r.points ?? {}) as Partial<Record<AttendanceStatus, unknown>>;
  const present = num(rawPoints.present, DHVSU_ATTENDANCE_RULES.points.present, 0.01, 100);
  const points = { present } as Record<AttendanceStatus, number>;
  for (const s of ATTENDANCE_STATUSES) {
    if (s !== "present") points[s] = num(rawPoints[s], Math.min(DHVSU_ATTENDANCE_RULES.points[s], present), 0, present);
  }
  return {
    points,
    method: r.method === "percent" ? "percent" : "transmuted",
    emptyTerm: r.emptyTerm === "full" || r.emptyTerm === "exclude" ? r.emptyTerm : "floor",
    faThreshold: r.faThreshold === null ? null : num(r.faThreshold, DHVSU_ATTENDANCE_RULES.faThreshold!, 1, 100),
  };
}

// Whether a stored value grades the DHVSU way (the official template, and
// so the official export, agree with it).
export function isDhvsuAttendance(raw: unknown): boolean {
  if (raw == null) return true;
  const r = resolveAttendanceRules(raw);
  const d = DHVSU_ATTENDANCE_RULES;
  return (
    ATTENDANCE_STATUSES.every((s) => r.points[s] === d.points[s]) &&
    r.method === d.method &&
    r.emptyTerm === d.emptyTerm &&
    r.faThreshold === d.faThreshold
  );
}

// Plain-language summary, for Setup and the Overview notice.
export function describeAttendanceRules(rules: AttendanceRules): string {
  const p = rules.points;
  const parts = [
    `P${p.present} / L${p.late} / E${p.excused} / A${p.absent} per class date`,
    rules.method === "transmuted" ? "transmuted" : "plain percentage",
  ];
  return parts.join(", ");
}
