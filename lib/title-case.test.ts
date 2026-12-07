import { describe, expect, it } from "vitest";
import { titleCase } from "./title-case";

describe("titleCase", () => {
  it("capitalizes every word but the small ones", () => {
    expect(titleCase("Class analytics")).toBe("Class Analytics");
    expect(titleCase("Attendance by class")).toBe("Attendance by Class");
    expect(titleCase("Needs your attention")).toBe("Needs Your Attention");
    expect(titleCase("What you need on Finals")).toBe("What You Need on Finals");
    expect(titleCase("Add a major exam (paper)")).toBe("Add a Major Exam (Paper)");
  });

  it("capitalizes small words at the start or end", () => {
    expect(titleCase("of mice and men")).toBe("Of Mice and Men");
    expect(titleCase("Things to look at")).toBe("Things to Look At");
  });

  it("capitalizes each part of a hyphenated word", () => {
    expect(titleCase("Self check-in")).toBe("Self Check-In");
    expect(titleCase("Not yet checked in")).toBe("Not Yet Checked In");
  });

  it("keeps acronyms, names, codes and punctuation", () => {
    expect(titleCase("Print QR codes")).toBe("Print QR Codes");
    expect(titleCase("BS Info Tech 1A")).toBe("BS Info Tech 1A");
    expect(titleCase("Delete conversation?")).toBe("Delete Conversation?");
    expect(titleCase("Instructor's signature")).toBe("Instructor's Signature");
    expect(titleCase("Below 75% attendance")).toBe("Below 75% Attendance");
    expect(titleCase("Email me at a@b.com")).toBe("Email Me at a@b.com");
  });
});
