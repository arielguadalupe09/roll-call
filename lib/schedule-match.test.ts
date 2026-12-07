import { describe, expect, it } from "vitest";
import { matchScheduleToClass } from "./schedule-match";

const classes = [
  { id: "1", name: "BS Info Tech 1A", subject: "CSS 113", course_code: null },
  { id: "2", name: "BS Info Tech 1B", subject: "CSS 113", course_code: null },
  { id: "3", name: "CC113(B)-1A", subject: "Introduction to Programming", course_code: "CC 113" },
  { id: "4", name: "CWTS INFOTECH 1A", subject: "CWTS", course_code: null },
  { id: "5", name: "BSIT 2A", subject: "IT 213 – Data Structures", course_code: null },
];

describe("matchScheduleToClass", () => {
  it("matches by subject code and section", () => {
    expect(matchScheduleToClass({ subject_code: "CSS 113", section: "1A" }, classes)?.id).toBe("1");
    expect(matchScheduleToClass({ subject_code: "css113", section: "INFO 1B" }, classes)?.id).toBe("2");
    expect(matchScheduleToClass({ subject_code: "CC 113", section: "1A" }, classes)?.id).toBe("3");
    expect(matchScheduleToClass({ subject_code: "IT 213", section: "2A" }, classes)?.id).toBe("5");
  });

  it("matches a code with one class even without a section", () => {
    expect(matchScheduleToClass({ subject_code: "CWTS", section: null }, classes)?.id).toBe("4");
  });

  it("gives up when it's ambiguous or unknown", () => {
    expect(matchScheduleToClass({ subject_code: "CSS 113", section: null }, classes)).toBeNull();
    expect(matchScheduleToClass({ subject_code: "MATH 101", section: "1A" }, classes)).toBeNull();
    expect(matchScheduleToClass({ subject_code: "", section: "1A" }, classes)).toBeNull();
  });
});
