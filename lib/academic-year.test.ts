import { describe, expect, it } from "vitest";
import {
  academicYearLabel,
  academicYearOptions,
  groupByAcademicYear,
  currentAcademicYear,
  normalizeAcademicYear,
  shortSemester,
} from "./academic-year";

describe("academic year", () => {
  it("rolls over in August", () => {
    expect(currentAcademicYear(new Date(2026, 11, 6))).toBe("2026-2027");
    expect(currentAcademicYear(new Date(2026, 7, 1))).toBe("2026-2027");
    expect(currentAcademicYear(new Date(2027, 6, 31))).toBe("2026-2027");
    expect(currentAcademicYear(new Date(2027, 0, 10))).toBe("2026-2027");
  });

  it("normalizes how teachers type it", () => {
    expect(normalizeAcademicYear("2026-2027")).toBe("2026-2027");
    expect(normalizeAcademicYear("AY 2026 - 27")).toBe("2026-2027");
    expect(normalizeAcademicYear("2026–2027")).toBe("2026-2027");
    expect(normalizeAcademicYear("2099/00")).toBe("2099-2100");
    expect(normalizeAcademicYear("  ")).toBeNull();
    expect(normalizeAcademicYear("next year")).toBe("next year");
  });

  it("offers nearby years and keeps an unusual saved one", () => {
    const d = new Date(2026, 11, 6);
    expect(academicYearOptions(d)).toEqual(["2027-2028", "2026-2027", "2025-2026", "2024-2025", "2023-2024"]);
    expect(academicYearOptions(d, "2019-2020")[0]).toBe("2019-2020");
  });

  it("shortens semesters and builds the label", () => {
    expect(shortSemester("First Semester")).toBe("1st Sem");
    expect(shortSemester("2nd semester")).toBe("2nd Sem");
    expect(shortSemester("Summer")).toBe("Midyear");
    expect(academicYearLabel("2026-2027", "First Semester")).toBe("A.Y. 2026-2027 · 1st Sem");
    expect(academicYearLabel("2026-2027", null)).toBe("A.Y. 2026-2027");
    expect(academicYearLabel(null, "2nd Semester")).toBe("2nd Sem");
    expect(academicYearLabel(null, null)).toBeNull();
  });
});

describe("groupByAcademicYear", () => {
  it("groups newest year first, by semester, with unset years last", () => {
    const c = (name: string, academic_year: string | null, semester: string | null) => ({ name, academic_year, semester });
    const groups = groupByAcademicYear([
      c("B", "2025-2026", "2nd Semester"),
      c("A", "2025-2026", "First Semester"),
      c("Z", null, null),
      c("C", "2026 - 27", "1st Semester"),
      c("D", "2025-2026", "Summer"),
    ]);
    expect(groups.map((g) => [g.year, g.classes.map((x) => x.name)])).toEqual([
      ["2026-2027", ["C"]],
      ["2025-2026", ["A", "B", "D"]],
      [null, ["Z"]],
    ]);
  });
});
