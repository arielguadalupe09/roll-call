import { describe, expect, it } from "vitest";
import { matchStudentNumberRows } from "./student-number-import";

// Roster names as typed in GAINS vs. the registrar's list (made-up names).
const roster = [
  { id: "lim", name: "Lim, Marites Joy D.", code: "MSUFFQV" },
  { id: "tan", name: "Tan, Joshua Rei C.", code: "5A232KY" },
  { id: "manalo", name: "Manalo, Patrick", code: "KCBWZX6" },
  {
    id: "garcia",
    name: "Garcia, Miguel Jr. T.",
    code: "9NAYL8W",
    email: "2099100675@school.example.edu",
  },
  { id: "delacruz", name: "Dela Cruz, Paolo Andres L.", code: "2YLHBXC" },
  { id: "cruz", name: "Cruz, Paolo L.", code: "ZZZZZZZ" },
  { id: "villanueva", name: "Villanueva, Gian C.", code: "TE3J9N5" },
];

const file = [
  ["", ""],
  ["StudentNo", "Student Name"],
  ["2099100602", "LIM, MARITES D."],
  ["2099100679", "TAN, JOSHUA REI C."],
  ["2099108923", "MANALO, PATRICK C."],
  ["2099100675", "GARCIA, MIGUEL T."],
  ["2099100641", "DELA CRUZ, PAOLO L."],
  ["2099100677", "VILLANUEVA, VINCE R."],
];

describe("matchStudentNumberRows", () => {
  const result = matchStudentNumberRows(file, roster);
  const byNumber = new Map(result.map((r) => [r.studentNumber, r]));

  it("reads every numbered row and skips the header", () => {
    expect(result).toHaveLength(6);
  });

  it("matches exact names exactly", () => {
    expect(byNumber.get("2099100679")).toMatchObject({ studentId: "tan", confidence: "exact" });
  });

  it("matches a roster name with an extra given name, flagged for a check", () => {
    expect(byNumber.get("2099100602")).toMatchObject({ studentId: "lim", confidence: "likely" });
  });

  it("matches a missing middle initial on the roster", () => {
    expect(byNumber.get("2099108923")?.studentId).toBe("manalo");
  });

  it("matches through a student email that is the student number", () => {
    expect(byNumber.get("2099100675")).toMatchObject({ studentId: "garcia", confidence: "exact" });
  });

  it("gives a compound surname to the right student, not a shorter one", () => {
    expect(byNumber.get("2099100641")?.studentId).toBe("delacruz");
  });

  it("never matches a different first name with the same surname", () => {
    expect(byNumber.get("2099100677")).toMatchObject({ studentId: null, confidence: "none" });
  });

  it("matches Garcia by name too, ignoring the Jr. suffix", () => {
    const [row] = matchStudentNumberRows([["2099100675", "GARCIA, MIGUEL T."]], [
      { id: "garcia", name: "Garcia, Miguel Jr. T.", code: "9NAYL8W" },
    ]);
    expect(row).toMatchObject({ studentId: "garcia", confidence: "exact" });
  });

  it("rejects a different middle initial", () => {
    const [row] = matchStudentNumberRows([["2021-0001", "CRUZ, JUAN A."]], [
      { id: "x", name: "Cruz, Juan B.", code: "AAAAAAA" },
    ]);
    expect(row.confidence).not.toBe("exact");
  });

  it("matches by code and reads numbers with spaces from Word lines", () => {
    const rows = [["9YHCYL5", "SR-21-0042"], ["Juan P. Cruz - 2021 01234"]];
    const r = matchStudentNumberRows(rows, [
      { id: "a", name: "Cruz, Juan P.", code: "YC3LYHV" },
      { id: "c", name: "Santos, Ana", code: "9YHCYL5" },
    ]);
    expect(r.map((m) => [m.studentId, m.studentNumber])).toEqual([
      ["c", "SR210042"],
      ["a", "202101234"],
    ]);
  });

  it("leaves a number listed twice for the teacher to decide", () => {
    const r = matchStudentNumberRows(
      [
        ["2021-01234", "Cruz, Juan P."],
        ["2021-01234", "Santos, Ana"],
      ],
      [
        { id: "a", name: "Cruz, Juan P.", code: "YC3LYHV" },
        { id: "c", name: "Santos, Ana", code: "9YHCYL5" },
      ],
    );
    expect(r.every((m) => m.studentId === null)).toBe(true);
  });

  it("reads the surname when the number shares the name's cell", () => {
    const [row] = matchStudentNumberRows([["2099100641 DELA CRUZ, PAOLO L."]], roster);
    expect(row.studentId).toBe("delacruz");
  });
});
