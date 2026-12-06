import { describe, expect, it } from "vitest";
import { enqueueScan, findInRoster, isNetworkError, parseQueue } from "./offline-scan-queue";

describe("offline scan queue", () => {
  it("keeps one entry per student and date, latest wins", () => {
    let q = enqueueScan([], { studentId: "a", date: "2026-12-07", status: "present", scannedAt: "1" });
    q = enqueueScan(q, { studentId: "b", date: "2026-12-07", status: "present", scannedAt: "2" });
    q = enqueueScan(q, { studentId: "a", date: "2026-12-07", status: "late", scannedAt: "3" });
    expect(q).toEqual([
      { studentId: "b", date: "2026-12-07", status: "present", scannedAt: "2" },
      { studentId: "a", date: "2026-12-07", status: "late", scannedAt: "3" },
    ]);
  });

  it("parses stored queues defensively", () => {
    expect(parseQueue(null)).toEqual([]);
    expect(parseQueue("not json")).toEqual([]);
    expect(parseQueue('{"a":1}')).toEqual([]);
    expect(parseQueue('[{"studentId":"a","date":"d","status":"present","scannedAt":"x"},{"bad":1}]')).toHaveLength(1);
  });

  it("tells connection problems from real errors", () => {
    expect(isNetworkError("TypeError: Failed to fetch")).toBe(true);
    expect(isNetworkError("Load failed")).toBe(true);
    expect(isNetworkError("new row violates row-level security policy")).toBe(false);
    expect(isNetworkError("anything", false)).toBe(true);
    expect(isNetworkError(null)).toBe(false);
  });

  it("finds a student by code or number", () => {
    const roster = [
      { id: "1", name: "A", code: "ABC2345", student_number: "2021012345" },
      { id: "2", name: "B", code: "XYZ6789", student_number: null },
    ];
    expect(findInRoster(roster, "ABC2345")?.id).toBe("1");
    expect(findInRoster(roster, "2021012345")?.id).toBe("1");
    expect(findInRoster(roster, "XYZ6789")?.id).toBe("2");
    expect(findInRoster(roster, "NOPE")).toBeNull();
  });
});
