import { describe, expect, it } from "vitest";
import { formatRoomCode, isValidRoomCode, normalizeRoomCode, roomCodeFor, roomCodeWindow, ROOM_CODE_WINDOW_MS } from "./room-code";

const TOKEN = "0f3c2a9e8b7d4c6a1e2f3a4b5c6d7e8f";

describe("room code", () => {
  it("is six digits and stable within a window", async () => {
    const code = await roomCodeFor(TOKEN, 1000);
    expect(code).toMatch(/^\d{6}$/);
    expect(await roomCodeFor(TOKEN, 1000)).toBe(code);
  });

  it("differs across windows and tokens", async () => {
    const a = await roomCodeFor(TOKEN, 1000);
    const b = await roomCodeFor(TOKEN, 1001);
    const c = await roomCodeFor("another-token", 1000);
    expect(new Set([a, b, c]).size).toBe(3);
  });

  it("accepts the current and the previous code only", async () => {
    const now = 1_800_000_000_000;
    const w = roomCodeWindow(now);
    expect(await isValidRoomCode(TOKEN, await roomCodeFor(TOKEN, w), now)).toBe(true);
    expect(await isValidRoomCode(TOKEN, await roomCodeFor(TOKEN, w - 1), now)).toBe(true);
    expect(await isValidRoomCode(TOKEN, await roomCodeFor(TOKEN, w - 2), now)).toBe(false);
    expect(await isValidRoomCode(TOKEN, await roomCodeFor(TOKEN, w + 1), now)).toBe(false);
    // Expires after one more window.
    expect(await isValidRoomCode(TOKEN, await roomCodeFor(TOKEN, w), now + 2 * ROOM_CODE_WINDOW_MS)).toBe(false);
  });

  it("tolerates spaces and rejects junk", async () => {
    const now = 1_800_000_000_000;
    const code = await roomCodeFor(TOKEN, roomCodeWindow(now));
    expect(await isValidRoomCode(TOKEN, formatRoomCode(code), now)).toBe(true);
    expect(normalizeRoomCode("12345")).toBeNull();
    expect(normalizeRoomCode(42)).toBeNull();
    expect(await isValidRoomCode(TOKEN, "", now)).toBe(false);
  });
});
