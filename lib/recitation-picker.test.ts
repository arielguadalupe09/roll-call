import { describe, expect, it } from "vitest";
import { pickFairly, recitationCounts } from "./recitation-picker";

describe("recitationCounts", () => {
  it("counts recorded recitation scores per student", () => {
    const scores = [
      { assessment_id: "r1", student_id: "a", score: 5 },
      { assessment_id: "r2", student_id: "a", score: 3 },
      { assessment_id: "r1", student_id: "b", score: null },
      { assessment_id: "q1", student_id: "b", score: 9 },
    ];
    const c = recitationCounts(["a", "b", "c"], scores, new Set(["r1", "r2"]));
    expect(Object.fromEntries(c)).toEqual({ a: 2, b: 0, c: 0 });
  });
});

describe("pickFairly", () => {
  const counts = new Map([
    ["a", 2],
    ["b", 0],
    ["c", 0],
    ["d", 1],
  ]);

  it("only picks among the fewest turns", () => {
    expect(pickFairly(counts, new Set(), () => 0)).toEqual({ id: "b", pool: ["b", "c"] });
    expect(pickFairly(counts, new Set(), () => 0.99)!.id).toBe("c");
  });

  it("skips absent students and moves to the next tier", () => {
    expect(pickFairly(counts, new Set(["b", "c"]), () => 0)).toEqual({ id: "d", pool: ["d"] });
  });

  it("returns null when everyone is skipped", () => {
    expect(pickFairly(counts, new Set(["a", "b", "c", "d"]))).toBeNull();
    expect(pickFairly(new Map())).toBeNull();
  });
});
