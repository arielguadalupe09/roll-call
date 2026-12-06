import { describe, expect, it } from "vitest";
import { likelySameStudentName, sameStudentName } from "./name-match";
import { consistentEnrollments, numberConflictSuggestions, numberConflicts } from "./student-lookup";
import { auditData } from "./data-audit";

describe("sameStudentName", () => {
  it("accepts the same person typed differently", () => {
    expect(sameStudentName("Lim, Marites Joy D.", "LIM, MARITES D.")).toBe(true);
    expect(sameStudentName("Garcia, Miguel Jr. T.", "Garcia, Miguel T.")).toBe(true);
    expect(sameStudentName("Manalo, Patrick", "Manalo, Patrick C.")).toBe(true);
    expect(sameStudentName("Dela Cruz, Paolo L.", "DelaCruz, Paolo L.")).toBe(true);
    expect(sameStudentName("Test, Student", "Student, Test")).toBe(true);
  });

  it("rejects different people", () => {
    expect(sameStudentName("Dela Cruz, Paolo L.", "Cruz, Paolo L.")).toBe(false);
    expect(sameStudentName("Villanueva, Gian C.", "Villanueva, Vince R.")).toBe(false);
    expect(sameStudentName("Cruz, Juan A.", "Cruz, Juan B.")).toBe(false);
    expect(sameStudentName("Santos, Ana", "Reyes, Ana")).toBe(false);
  });
});

const row = (id: string, name: string, created_at: string, class_id = id) => ({ id, name, created_at, class_id });

describe("consistentEnrollments", () => {
  it("keeps every row of the same person", () => {
    const rows = [row("a", "Lim, Marites Joy D.", "2026-01-01"), row("b", "Lim, Marites D.", "2026-02-01")];
    expect(consistentEnrollments(rows)).toHaveLength(2);
  });

  it("drops a row where the number was typed for someone else", () => {
    const rows = [
      row("a", "Cruz, Juan P.", "2026-01-01"),
      row("b", "Santos, Ana", "2026-03-01"),
      row("c", "Cruz, Juan", "2026-02-01"),
    ];
    expect(consistentEnrollments(rows).map((r) => r.id)).toEqual(["a", "c"]);
  });

  it("keeps whoever had the number first on a tie", () => {
    const rows = [row("late", "Santos, Ana", "2026-03-01"), row("early", "Cruz, Juan", "2026-01-01")];
    expect(consistentEnrollments(rows).map((r) => r.id)).toEqual(["early"]);
  });
});

describe("numberConflicts", () => {
  const others = [{ student_number: "2099100675", name: "Garcia, Miguel T.", created_at: "2026-01-01" }];

  it("allows a new number and the same person in another class", () => {
    expect(
      numberConflicts(
        [
          { studentNumber: "2099100675", name: "Garcia, Miguel Jr. T." },
          { studentNumber: "2026999999", name: "Santos, Ana" },
        ],
        others,
      ),
    ).toEqual([]);
  });

  it("refuses a number another class uses for a different student", () => {
    expect(numberConflicts([{ studentNumber: "2099100675", name: "Lim, Marites D." }], others)).toEqual([
      "2099100675",
    ]);
  });
});

describe("auditData student_number_conflict", () => {
  it("reports a number on two different students", () => {
    const findings = auditData({
      classes: [
        { id: "c1", name: "Math", archived: false },
        { id: "c2", name: "Science", archived: false },
      ],
      students: [
        { id: "a", class_id: "c1", name: "Cruz, Juan", code: "AAAAAA1", student_number: "2021", created_at: "2026-01-01" },
        { id: "b", class_id: "c2", name: "Santos, Ana", code: "BBBBBB1", student_number: "2021", created_at: "2026-02-01" },
      ],
      sessions: [],
      attempts: [],
    });
    expect(findings.filter((f) => f.check === "student_number_conflict")).toHaveLength(1);
  });
});

describe("likelySameStudentName / numberConflictSuggestions", () => {
  it("treats a missing or extra given name as probably the same student", () => {
    expect(likelySameStudentName("SALVADOR, ANDREI B.", "Salvador, John Andrei B.")).toBe(true);
    expect(likelySameStudentName("Salvador, Andrei B.", "Salvador, Andrei")).toBe(true);
    expect(likelySameStudentName("Salvador, Andrei B.", "Salvador, Maria C.")).toBe(false);
    expect(likelySameStudentName("Salvador, Andrei B.", "Santos, John Andrei B.")).toBe(false);
    expect(likelySameStudentName("Salvador, Andrei B.", "Salvador, John Andrei C.")).toBe(false);
  });

  it("suggests the other class's spelling only for a likely match", () => {
    const others = [{ student_number: "2026303584", name: "Salvador, John Andrei B.", created_at: "2026-01-01" }];
    expect(
      numberConflictSuggestions(
        [
          { studentNumber: "2026303584", name: "SALVADOR, ANDREI B." },
        ],
        others,
      ),
    ).toEqual([{ studentNumber: "2026303584", name: "SALVADOR, ANDREI B.", suggestedName: "Salvador, John Andrei B." }]);
    expect(numberConflictSuggestions([{ studentNumber: "2026303584", name: "Cruz, Ana" }], others)).toEqual([]);
  });
});
