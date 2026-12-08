import { sameStudentName } from "./name-match";
import { toLastNameFirst } from "./name-format";
import type { AttendanceStatus } from "./types";

// Turns a Zoom meeting's participant report into attendance for one class
// date. Each student is matched to who joined, in order of trust:
//   1. their email (students.email) equals the Zoom participant's email,
//   2. their student number appears in the Zoom display name,
//   3. their name matches the display name (lib/name-match.ts rules:
//      whole surname + first given name), read as "First Last".
// A display name that fits more than one student matches none (it is
// listed for the teacher instead). Joining by the start time plus the
// grace minutes is Present, later is Late, never joining is Absent. Someone
// connected for under half the class (start to the last person leaving)
// is flagged leftEarly, without changing the status.
// Nothing here is saved: the teacher reviews it first.

export type ZoomParticipant = {
  name: string;
  email?: string | null;
  joinTime: string; // ISO
  leaveTime?: string | null;
};

export type ZoomStudent = {
  id: string;
  name: string;
  email?: string | null;
  student_number?: string | null;
};

export type ZoomMatch = {
  studentId: string;
  name: string;
  status: AttendanceStatus;
  // Earliest join, when they joined at all.
  joinTime: string | null;
  // Total minutes connected, rejoins added up.
  minutes: number;
  // Connected for less than half the class: worth a look, the status is
  // left for the teacher to decide.
  leftEarly: boolean;
  participantName: string | null;
  matchedBy: "email" | "number" | "name" | null;
};

export type ZoomUnmatched = { name: string; email: string | null; joinTime: string; reason: "unknown" | "ambiguous" };

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();
const digits = (s: string | null | undefined) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// "Juan Dela Cruz - BSIT 1A", "Dela Cruz, Juan (2021012345)", "Juan D. Cruz | iPhone"
// -> the name part only.
export function cleanDisplayName(raw: string): string {
  return raw
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .split(/\s[-|–—]\s|\s\|\s/)[0]
    .replace(/\d+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type Person = { key: string; name: string; email: string | null; joinTime: string; minutes: number };

// One entry per person: Zoom lists every join separately (a dropped
// connection, a second device), so rejoins are merged.
function mergePeople(participants: ZoomParticipant[]): Person[] {
  const byKey = new Map<string, Person>();
  for (const p of participants) {
    const key = norm(p.email) || norm(p.name);
    if (!key) continue;
    const start = Date.parse(p.joinTime);
    const end = p.leaveTime ? Date.parse(p.leaveTime) : start;
    const minutes = Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, (end - start) / 60000) : 0;
    const cur = byKey.get(key);
    if (!cur) byKey.set(key, { key, name: p.name, email: p.email ? norm(p.email) : null, joinTime: p.joinTime, minutes });
    else {
      cur.minutes += minutes;
      if (Date.parse(p.joinTime) < Date.parse(cur.joinTime)) cur.joinTime = p.joinTime;
    }
  }
  return [...byKey.values()];
}

export function matchZoomAttendance(
  students: ZoomStudent[],
  participants: ZoomParticipant[],
  meetingStart: string,
  graceMinutes = 15,
): { matches: ZoomMatch[]; unmatched: ZoomUnmatched[] } {
  const people = mergePeople(participants);
  const lateAfter = Date.parse(meetingStart) + graceMinutes * 60000;
  const taken = new Map<string, { person: Person; by: ZoomMatch["matchedBy"] }>();
  const used = new Set<string>();
  const unmatched: ZoomUnmatched[] = [];

  for (const person of people) {
    let found: ZoomStudent[] = [];
    let by: ZoomMatch["matchedBy"] = null;
    if (person.email) {
      found = students.filter((s) => norm(s.email) === person.email);
      by = "email";
    }
    if (!found.length) {
      const inName = digits(person.name.replace(/[^0-9 ]/g, " ").split(/\s+/).find((t) => t.length >= 6) ?? "");
      if (inName) {
        found = students.filter((s) => s.student_number && digits(s.student_number) === inName);
        by = "number";
      }
    }
    if (!found.length) {
      const cleaned = cleanDisplayName(person.name);
      const asRoster = cleaned.includes(",") ? cleaned : toLastNameFirst(cleaned);
      found = cleaned ? students.filter((s) => sameStudentName(s.name, asRoster)) : [];
      by = "name";
    }
    const free = found.filter((s) => !taken.has(s.id));
    if (free.length === 1) {
      taken.set(free[0].id, { person, by });
      used.add(person.key);
    } else {
      unmatched.push({
        name: person.name,
        email: person.email,
        joinTime: person.joinTime,
        reason: found.length > 1 ? "ambiguous" : "unknown",
      });
    }
  }

  // How long the class ran: from its start to the last person leaving.
  const lastLeave = participants.reduce((m, p) => {
    const t = Date.parse(p.leaveTime ?? p.joinTime);
    return Number.isFinite(t) && t > m ? t : m;
  }, Date.parse(meetingStart));
  const classMinutes = Math.max(0, (lastLeave - Date.parse(meetingStart)) / 60000);

  const matches: ZoomMatch[] = students.map((s) => {
    const hit = taken.get(s.id);
    if (!hit)
      return { studentId: s.id, name: s.name, status: "absent", joinTime: null, minutes: 0, leftEarly: false, participantName: null, matchedBy: null };
    return {
      studentId: s.id,
      name: s.name,
      status: Date.parse(hit.person.joinTime) <= lateAfter ? "present" : "late",
      joinTime: hit.person.joinTime,
      minutes: Math.round(hit.person.minutes),
      leftEarly: classMinutes >= 10 && hit.person.minutes < classMinutes / 2,
      participantName: hit.person.name,
      matchedBy: hit.by,
    };
  });
  return { matches, unmatched: unmatched.sort((a, b) => a.name.localeCompare(b.name)) };
}
