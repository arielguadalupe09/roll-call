import { absenceRisks } from "./absence-risk";
import type { AttendanceRules } from "./attendance-rules";
import type { AttendanceStatus } from "./types";

// The Monday email to each teacher (app/api/cron/weekly-digest): last
// week's attendance per class, who has reached or is one absence from FA,
// excuse letters waiting, and sessions left open. Plain text, like the
// student emails (lib/notify.ts). Students are named only by count, so a
// forwarded or misdelivered email exposes no one.

export type DigestClass = {
  name: string;
  subject: string | null;
  studentIds: string[];
  attendance: { student_id: string; date: string; status: AttendanceStatus }[];
  rules: AttendanceRules | null;
  pendingExcuses: number;
  openSessions: number;
};

const ATTENDED = new Set<AttendanceStatus>(["present", "late"]);

function rate(rows: DigestClass["attendance"], studentCount: number): number | null {
  const dates = new Set(rows.map((r) => r.date));
  if (!dates.size || !studentCount) return null;
  return rows.filter((r) => ATTENDED.has(r.status)).length / (dates.size * studentCount);
}

// `today` is the teacher's date (UTC+8) as YYYY-MM-DD; "last week" is the
// seven days before it, and the week before that is the comparison.
export function buildWeeklyDigest({
  teacherName,
  classes,
  today,
  appUrl,
}: {
  teacherName: string | null;
  classes: DigestClass[];
  today: string;
  appUrl: string;
}): { subject: string; body: string } | null {
  if (!classes.length) return null;
  const day = (offset: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const weekStart = day(-7);
  const prevStart = day(-14);

  const lines: string[] = [];
  let anything = false;
  let totalFa = 0;
  let totalNext = 0;
  let totalExcuses = 0;
  for (const c of [...classes].sort((a, b) => a.name.localeCompare(b.name))) {
    const n = c.studentIds.length;
    const thisWeek = c.attendance.filter((a) => a.date >= weekStart && a.date < today);
    const lastWeek = c.attendance.filter((a) => a.date >= prevStart && a.date < weekStart);
    const sessions = new Set(thisWeek.map((a) => a.date)).size;
    const now = rate(thisWeek, n);
    const before = rate(lastWeek, n);
    const risks = absenceRisks(
      c.studentIds.map((id) => ({ id, name: "" })),
      c.attendance,
      c.rules,
    );
    const fa = risks.filter((r) => r.level === "fa").length;
    const next = risks.length - fa;
    totalFa += fa;
    totalNext += next;
    totalExcuses += c.pendingExcuses;

    const head = c.subject ? `${c.name} (${c.subject})` : c.name;
    const parts: string[] = [];
    if (now != null) {
      const trend = before != null ? `, was ${Math.round(before * 100)}%` : "";
      parts.push(`${Math.round(now * 100)}% attendance over ${sessions} session${sessions === 1 ? "" : "s"}${trend}`);
    } else {
      parts.push("no sessions last week");
    }
    if (fa) parts.push(`${fa} student${fa === 1 ? "" : "s"} at FA`);
    if (next) parts.push(`${next} one absence from FA`);
    if (c.pendingExcuses) parts.push(`${c.pendingExcuses} excuse letter${c.pendingExcuses === 1 ? "" : "s"} to review`);
    if (c.openSessions) parts.push(`${c.openSessions} session${c.openSessions === 1 ? "" : "s"} still open`);
    if (now != null || fa || next || c.pendingExcuses || c.openSessions) anything = true;
    lines.push(`- ${head}: ${parts.join("; ")}.`);
  }
  if (!anything) return null;

  const given = teacherName?.trim().split(/\s+/)[0];
  const summary: string[] = [];
  if (totalFa) summary.push(`${totalFa} at FA`);
  if (totalNext) summary.push(`${totalNext} one absence away`);
  if (totalExcuses) summary.push(`${totalExcuses} excuse${totalExcuses === 1 ? "" : "s"} waiting`);
  const subject = `GAINS weekly summary${summary.length ? `: ${summary.join(", ")}` : ""}`;
  const body = [
    `Good morning${given ? `, ${given}` : ""}.`,
    "",
    `Here's last week (${weekStart} to ${day(-1)}) across your classes:`,
    "",
    ...lines,
    "",
    `Open GAINS for names and details: ${appUrl.replace(/\/$/, "")}/dashboard`,
    "",
    "You get this every Monday. To stop it, turn off \"Weekly summary email\" in your Profile.",
  ].join("\n");
  return { subject, body };
}
