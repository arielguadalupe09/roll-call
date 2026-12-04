import { describe, expect, it } from "vitest";
import { sessionLiveCutoff, SESSION_LIVE_HOURS } from "./session-window";

describe("sessionLiveCutoff", () => {
  it("is SESSION_LIVE_HOURS before now, as an ISO timestamp", () => {
    const now = new Date("2026-12-04T02:30:00Z");
    expect(SESSION_LIVE_HOURS).toBe(8);
    expect(sessionLiveCutoff(now)).toBe("2026-12-03T18:30:00.000Z");
  });
  it("leaves out a session forgotten since an earlier class day", () => {
    const now = new Date("2026-12-04T02:30:00Z");
    expect(new Date("2026-11-04T00:05:58.689Z") < new Date(sessionLiveCutoff(now))).toBe(true);
    expect(new Date("2026-12-04T00:30:00Z") < new Date(sessionLiveCutoff(now))).toBe(false);
  });
});
