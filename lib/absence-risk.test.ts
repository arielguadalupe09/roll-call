import { describe, expect, it } from "vitest";
import { absenceRisks, formatMissed } from "./absence-risk";
import type { AttendanceStatus } from "./types";

const dates = Array.from({ length: 10 }, (_, i) => `2026-08-${String(i + 1).padStart(2, "0")}`);
function rows(id: string, statuses: AttendanceStatus[]) {
  return statuses.map((status, i) => ({ student_id: id, date: dates[i], status }));
}
const P: AttendanceStatus = "present";
const A: AttendanceStatus = "absent";
const L: AttendanceStatus = "late";

describe("absenceRisks", () => {
  const students = [
    { id: "ok", name: "Ok" },
    { id: "fa", name: "Fa" },
    { id: "next", name: "Next" },
    { id: "lates", name: "Lates" },
  ];
  const attendance = [
    ...rows("ok", [P, P, P, P, P, P, P, P, P, P]),
    // 2 of 10 = 20%: FA.
    ...rows("fa", [A, A, P, P, P, P, P, P, P, P]),
    // 1⅔ of 10 = 17%; one more = 2⅔ of 11 = 24%: next.
    ...rows("next", [A, L, L, P, P, P, P, P, P, P]),
    // Three lates = 1, plus the last date unrecorded = absent: 2 of 10, FA.
    ...rows("lates", [L, L, L, P, P, P, P, P, P]),
  ];

  it("flags FA now and one-absence-away, worst first", () => {
    const r = absenceRisks(students, attendance, null);
    expect(r.map((x) => [x.id, x.level])).toEqual([
      ["fa", "fa"],
      ["lates", "fa"],
      ["next", "next"],
    ]);
    expect(r.find((x) => x.id === "next")!.missed).toBeCloseTo(5 / 3);
  });

  it("is off when the class has no FA rule", () => {
    const rules = { points: { present: 5, late: 3, excused: 2, absent: 0 }, method: "transmuted" as const, emptyTerm: "floor" as const, faThreshold: null };
    expect(absenceRisks(students, attendance, rules)).toEqual([]);
  });

  it("ignores classes with no class dates", () => {
    expect(absenceRisks(students, [], null)).toEqual([]);
  });
});

describe("formatMissed", () => {
  it("writes lates as thirds", () => {
    expect(formatMissed(2)).toBe("2");
    expect(formatMissed(5 / 3)).toBe("1⅔");
    expect(formatMissed(1 / 3)).toBe("⅓");
  });
});
