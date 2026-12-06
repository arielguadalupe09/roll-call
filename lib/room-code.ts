// The rotating room code for self check-in (sessions.require_room_code).
//
// The code is an HMAC of the session's private token (never sent to
// students) and the current 30-second window, so the teacher's screen and
// the server compute it independently and nothing extra is stored. Six
// digits, so guessing one blindly is a one-in-a-million shot per try.
// Runs in the browser and on the server (Web Crypto in both).

export const ROOM_CODE_WINDOW_MS = 30_000;
export const ROOM_CODE_DIGITS = 6;

export function roomCodeWindow(nowMs: number): number {
  return Math.floor(nowMs / ROOM_CODE_WINDOW_MS);
}

export async function roomCodeFor(token: string, window: number): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(token), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`room:${window}`)));
  // Dynamic truncation, as in TOTP (RFC 4226 5.3).
  const offset = sig[sig.length - 1] & 0x0f;
  const bin =
    ((sig[offset] & 0x7f) << 24) | (sig[offset + 1] << 16) | (sig[offset + 2] << 8) | sig[offset + 3];
  return String(bin % 10 ** ROOM_CODE_DIGITS).padStart(ROOM_CODE_DIGITS, "0");
}

export function normalizeRoomCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const digits = input.replace(/\D/g, "");
  return digits.length === ROOM_CODE_DIGITS ? digits : null;
}

// The current code or the one just before it: a student who read the code
// a moment before it changed, or whose phone is slow, still gets in. That
// makes a code good for 30-60 seconds.
export async function isValidRoomCode(token: string, input: unknown, nowMs = Date.now()): Promise<boolean> {
  const code = normalizeRoomCode(input);
  if (!code) return false;
  const w = roomCodeWindow(nowMs);
  for (const candidate of [w, w - 1]) {
    if ((await roomCodeFor(token, candidate)) === code) return true;
  }
  return false;
}

// "123 456", easier to read off a projector.
export function formatRoomCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}
