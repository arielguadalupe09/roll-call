import { describe, expect, it } from "vitest";
import { finalsNeeded } from "./grade-what-if";

const weights = { prelim: 0, midterm: 50, finals: 50 };

describe("finalsNeeded", () => {
  it("works out the Finals grade for each equivalent from the released midterm", () => {
    const r = finalsNeeded({ usePrelims: false, weights, released: { midterm: 80 } })!;
    const by = Object.fromEntries(r.map((t) => [t.equivalent, t.needed]));
    // 75 = 40 + 0.5 x 70.
    expect(by[3]).toBe(70);
    expect(by[2]).toBe(94); // 87
    expect(by[1]).toBeNull(); // 99 needs 118
    expect(r[0].equivalent).toBe(1);
    expect(r[r.length - 1]).toMatchObject({ equivalent: 3, rating: 75, descriptive: "Low Passed" });
  });

  it("rounds up to two decimals", () => {
    const r = finalsNeeded({ usePrelims: false, weights: { prelim: 0, midterm: 40, finals: 60 }, released: { midterm: 76.5 } })!;
    // (75 - 30.6) / 0.6 = 74.0
    expect(r.find((t) => t.equivalent === 3)!.needed).toBe(74);
    // (78 - 30.6) / 0.6 = 79.0
    expect(r.find((t) => t.equivalent === 2.75)!.needed).toBe(79);
    // (75 - 30.8) / 0.6 = 73.666... -> 73.67
    const r2 = finalsNeeded({ usePrelims: false, weights: { prelim: 0, midterm: 40, finals: 60 }, released: { midterm: 77 } })!;
    expect(r2.find((t) => t.equivalent === 3)!.needed).toBe(73.67);
  });

  it("uses prelim too when the class has one", () => {
    const r = finalsNeeded({
      usePrelims: true,
      weights: { prelim: 30, midterm: 30, finals: 40 },
      released: { prelim: 90, midterm: 90 },
    })!;
    // 75 - 54 = 21 / 0.4 = 52.5
    expect(r.find((t) => t.equivalent === 3)!.needed).toBe(52.5);
  });

  it("says already secured when the earlier terms carry it", () => {
    const r = finalsNeeded({ usePrelims: true, weights: { prelim: 40, midterm: 50, finals: 10 }, released: { prelim: 90, midterm: 90 } })!;
    expect(r.find((t) => t.equivalent === 3)!.needed).toBe(0);
  });

  it("doesn't apply before the earlier terms are released or after Finals is", () => {
    expect(finalsNeeded({ usePrelims: false, weights, released: {} })).toBeNull();
    expect(finalsNeeded({ usePrelims: true, weights, released: { midterm: 80 } })).toBeNull();
    expect(finalsNeeded({ usePrelims: false, weights, released: { midterm: 80, finals: 70 } })).toBeNull();
    expect(finalsNeeded({ usePrelims: false, weights: { prelim: 0, midterm: 100, finals: 0 }, released: { midterm: 80 } })).toBeNull();
  });
});
