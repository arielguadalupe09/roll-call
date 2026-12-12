import { describe, expect, it } from "vitest";
import { formatDateLabel } from "./date";

describe("formatDateLabel", () => {
  it("formats a school date without shifting the day", () => {
    expect(formatDateLabel("2026-12-05")).toBe("Dec 5, 2026");
    expect(formatDateLabel("2026-01-01")).toBe("Jan 1, 2026");
  });
  it("adds the weekday when asked", () => {
    expect(formatDateLabel("2026-12-05", { weekday: true })).toBe("Sat, Dec 5, 2026");
  });
  it("passes through anything that isn't a date", () => {
    expect(formatDateLabel("")).toBe("");
    expect(formatDateLabel("soon")).toBe("soon");
  });
});
