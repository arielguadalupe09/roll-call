import { describe, expect, it } from "vitest";
import { numbersFromOtherClasses } from "./sibling-numbers";

describe("numbersFromOtherClasses", () => {
  const others = [
    { name: "Abdon, Sabrina Krista R.", student_number: "2026303802", className: "BS Info Tech 1A" },
    { name: "Agana, Jun Ritchie A.", student_number: "2026303565", className: "BS Info Tech 1A" },
  ];

  it("copies a number across differently typed names", () => {
    expect(
      numbersFromOtherClasses([{ id: "1", name: "ABDON, SABRINA KRISTA R.", student_number: null }], others),
    ).toEqual([{ studentId: "1", studentNumber: "2026303802", className: "BS Info Tech 1A" }]);
  });

  it("skips students who already have a number, and different people", () => {
    expect(
      numbersFromOtherClasses(
        [
          { id: "1", name: "Abdon, Sabrina Krista R.", student_number: "X1" },
          { id: "2", name: "Agana, Maria A.", student_number: null },
        ],
        others,
      ),
    ).toEqual([]);
  });

  it("skips ambiguous matches", () => {
    const twoNumbers = [...others, { name: "Abdon, Sabrina R.", student_number: "999", className: "Other" }];
    expect(numbersFromOtherClasses([{ id: "1", name: "Abdon, Sabrina R." }], twoNumbers)).toEqual([]);
    expect(
      numbersFromOtherClasses(
        [
          { id: "1", name: "Agana, Jun A." },
          { id: "2", name: "Agana, Jun Ritchie" },
        ],
        others,
      ),
    ).toEqual([]);
    expect(
      numbersFromOtherClasses(
        [
          { id: "1", name: "Agana, Jun A." },
          { id: "2", name: "Someone, Else", student_number: "2026303565" },
        ],
        others,
      ),
    ).toEqual([]);
  });
});
