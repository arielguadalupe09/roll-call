import type { AttendanceStatus } from "./types";

// Attendance scans the teacher's phone couldn't upload (weak campus Wi-Fi),
// kept in localStorage per class and uploaded when the connection is back
// (app/(app)/scan/[classSlug]/scan-client.tsx). One entry per student and
// date: scanning the same student again replaces the earlier status, same
// as the attendance upsert would.

export type QueuedScan = {
  studentId: string;
  date: string;
  status: AttendanceStatus;
  scannedAt: string;
};

export function queueKey(classId: string): string {
  return `gains-scan-queue-${classId}`;
}

export function rosterKey(classId: string): string {
  return `gains-scan-roster-${classId}`;
}

export function enqueueScan(queue: QueuedScan[], scan: QueuedScan): QueuedScan[] {
  return [...queue.filter((q) => !(q.studentId === scan.studentId && q.date === scan.date)), scan];
}

export function parseQueue(raw: string | null): QueuedScan[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (q): q is QueuedScan =>
        q && typeof q.studentId === "string" && typeof q.date === "string" && typeof q.status === "string",
    );
  } catch {
    return [];
  }
}

// Supabase reports a dropped connection as an error whose message comes
// from fetch ("Failed to fetch", "Load failed" on Safari, "NetworkError ...").
// Those are worth retrying; anything else (a policy error, a bad value)
// isn't, and is shown to the teacher instead.
export function isNetworkError(message: string | null | undefined, online = true): boolean {
  if (!online) return true;
  if (!message) return false;
  return /failed to fetch|load failed|networkerror|network request failed|fetch failed|timed? ?out/i.test(message);
}

export type RosterEntry = { id: string; name: string; code: string; student_number: string | null };

// Same matching as the online lookup: the class code or the student number,
// both already normalized to uppercase letters and digits.
export function findInRoster(roster: RosterEntry[], value: string): RosterEntry | null {
  return roster.find((s) => s.code === value || s.student_number === value) ?? null;
}
