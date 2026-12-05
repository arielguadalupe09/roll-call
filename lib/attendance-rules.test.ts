import { describe, expect, it } from "vitest";
import { DHVSU_ATTENDANCE_RULES, isDhvsuAttendance, resolveAttendanceRules } from "./attendance-rules";

describe("resolveAttendanceRules", () => {
  it("null is the DHVSU rules", () => {
    expect(resolveAttendanceRules(null)).toEqual(DHVSU_ATTENDANCE_RULES);
    expect(isDhvsuAttendance(null)).toBe(true);
  });

  it("fills gaps and clamps points to the Present value", () => {
    const r = resolveAttendanceRules({ points: { present: 4, late: 9 }, method: "percent", emptyTerm: "weird" });
    expect(r.points).toEqual({ present: 4, late: 4, excused: 2, absent: 0 });
    expect(r.method).toBe("percent");
    expect(r.emptyTerm).toBe("floor");
    expect(r.faThreshold).toBe(20);
  });

  it("keeps FA off when stored as null", () => {
    expect(resolveAttendanceRules({ faThreshold: null }).faThreshold).toBeNull();
  });

  it("a stored copy of the DHVSU rules still counts as DHVSU", () => {
    expect(isDhvsuAttendance({ ...DHVSU_ATTENDANCE_RULES })).toBe(true);
    expect(isDhvsuAttendance({ ...DHVSU_ATTENDANCE_RULES, method: "percent" })).toBe(false);
  });
});
