import { describe, expect, it } from "vitest";
import { cleanDisplayName, matchZoomAttendance } from "./zoom-attendance";

const students = [
  { id: "1", name: "Dela Cruz, Juan M.", email: "jdelacruz@school.edu.ph", student_number: "2021012345" },
  { id: "2", name: "Santos, Maria Clara R.", email: null, student_number: "2021099999" },
  { id: "3", name: "Reyes, Paolo A.", email: null, student_number: null },
  { id: "4", name: "Garcia, Ana L.", email: null, student_number: null },
];
const START = "2026-12-07T01:00:00Z"; // 9:00 AM in the Philippines

describe("cleanDisplayName", () => {
  it("keeps only the name part", () => {
    expect(cleanDisplayName("Juan Dela Cruz - BSIT 1A")).toBe("Juan Dela Cruz");
    expect(cleanDisplayName("Paolo Reyes (2021012345)")).toBe("Paolo Reyes");
    expect(cleanDisplayName("Ana Garcia | iPhone")).toBe("Ana Garcia");
  });
});

describe("matchZoomAttendance", () => {
  it("matches by email, student number and name, with late and absent", () => {
    const { matches, unmatched } = matchZoomAttendance(
      students,
      [
        { name: "JUAN", email: "JDelaCruz@school.edu.ph", joinTime: "2026-12-07T00:58:00Z", leaveTime: "2026-12-07T02:30:00Z" },
        { name: "2021099999 Maria", email: null, joinTime: "2026-12-07T01:10:00Z", leaveTime: "2026-12-07T02:30:00Z" },
        { name: "Paolo Reyes - IT 1A", email: null, joinTime: "2026-12-07T01:25:00Z", leaveTime: "2026-12-07T02:30:00Z" },
        { name: "Ms. Teacher", email: "teacher@school.edu.ph", joinTime: "2026-12-07T00:50:00Z" },
      ],
      START,
      15,
    );
    const by = Object.fromEntries(matches.map((m) => [m.studentId, m]));
    expect(by["1"]).toMatchObject({ status: "present", matchedBy: "email" });
    expect(by["2"]).toMatchObject({ status: "present", matchedBy: "number" });
    expect(by["3"]).toMatchObject({ status: "late", matchedBy: "name" });
    expect(by["4"]).toMatchObject({ status: "absent", matchedBy: null, joinTime: null });
    expect(unmatched.map((u) => u.name)).toEqual(["Ms. Teacher"]);
  });

  it("merges rejoins: earliest join, minutes added up", () => {
    const { matches } = matchZoomAttendance(
      students,
      [
        { name: "Ana Garcia", joinTime: "2026-12-07T01:20:00Z", leaveTime: "2026-12-07T01:50:00Z" },
        { name: "Ana Garcia", joinTime: "2026-12-07T01:05:00Z", leaveTime: "2026-12-07T01:15:00Z" },
      ],
      START,
    );
    expect(matches.find((m) => m.studentId === "4")).toMatchObject({
      status: "present",
      joinTime: "2026-12-07T01:05:00Z",
      minutes: 40,
    });
  });

  it("leaves an ambiguous name for the teacher", () => {
    const twins = [
      { id: "a", name: "Lim, Mark A." },
      { id: "b", name: "Lim, Mark B." },
    ];
    const { matches, unmatched } = matchZoomAttendance(twins, [{ name: "Mark Lim", joinTime: START }], START);
    expect(matches.every((m) => m.status === "absent")).toBe(true);
    expect(unmatched).toEqual([{ name: "Mark Lim", email: null, joinTime: START, reason: "ambiguous" }]);
  });
});

describe("left early", () => {
  it("flags students connected for under half the class", () => {
    const { matches } = matchZoomAttendance(
      students,
      [
        { name: "Juan Dela Cruz", joinTime: "2026-12-07T01:00:00Z", leaveTime: "2026-12-07T02:30:00Z" },
        { name: "Paolo Reyes", joinTime: "2026-12-07T01:02:00Z", leaveTime: "2026-12-07T01:20:00Z" },
      ],
      START,
    );
    const by = Object.fromEntries(matches.map((m) => [m.studentId, m]));
    expect(by["1"].leftEarly).toBe(false);
    expect(by["3"]).toMatchObject({ status: "present", leftEarly: true, minutes: 18 });
    expect(by["4"].leftEarly).toBe(false);
  });
});
