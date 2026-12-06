import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { deliver } from "@/lib/notify";
import { buildWeeklyDigest, type DigestClass } from "@/lib/weekly-digest";
import type { AttendanceRules } from "@/lib/attendance-rules";
import type { AttendanceStatus } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const { data, error } = await fetchAllRows(build);
  if (error) throw new Error(error.message);
  return data ?? [];
}

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

// Monday 00:00 UTC = 8 AM in the Philippines (vercel.json): one summary
// email per teacher with weekly_digest on (migration 0049), built by
// lib/weekly-digest.ts. Same CRON_SECRET guard as the data audit. Without
// SMTP_HOST the emails are only printed to the log (lib/notify.ts).
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    // The teacher's date: this runs in UTC, the school is UTC+8. Fine for a
    // report (check-in gating never does this; see CLAUDE.md).
    const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
    const since = new Date(Date.now() - 120 * 86400_000).toISOString().slice(0, 10);

    const teachers = await fetchAll<{ id: string; email: string; full_name: string | null }>((f, t) =>
      admin.from("teachers").select("id, email, full_name").eq("weekly_digest", true).range(f, t),
    );
    const classes = await fetchAll<{ id: string; teacher_id: string; name: string; subject: string | null }>((f, t) =>
      admin.from("classes").select("id, teacher_id, name, subject").eq("archived", false).range(f, t),
    );
    const classIds = classes.map((c) => c.id);

    const students: { id: string; class_id: string }[] = [];
    const attendance: { class_id: string; student_id: string; date: string; status: AttendanceStatus }[] = [];
    const configs: { class_id: string; attendance_rules: AttendanceRules | null }[] = [];
    const excuses: { class_id: string }[] = [];
    const sessions: { class_id: string }[] = [];
    for (const ids of chunks(classIds, 100)) {
      const [s, a, g, e, o] = await Promise.all([
        fetchAll<{ id: string; class_id: string }>((f, t) =>
          admin.from("students").select("id, class_id").in("class_id", ids).order("id").range(f, t),
        ),
        // The semester so far is enough for FA counting and the two weeks.
        fetchAll<(typeof attendance)[number]>((f, t) =>
          admin
            .from("attendance")
            .select("class_id, student_id, date, status")
            .in("class_id", ids)
            .gte("date", since)
            .order("id")
            .range(f, t),
        ),
        fetchAll<(typeof configs)[number]>((f, t) =>
          admin.from("grading_configs").select("class_id, attendance_rules").in("class_id", ids).range(f, t),
        ),
        fetchAll<{ class_id: string }>((f, t) =>
          admin.from("absence_excuses").select("class_id").in("class_id", ids).eq("status", "pending").range(f, t),
        ),
        fetchAll<{ class_id: string }>((f, t) =>
          admin.from("sessions").select("class_id").in("class_id", ids).is("closed_at", null).range(f, t),
        ),
      ]);
      students.push(...s);
      attendance.push(...a);
      configs.push(...g);
      excuses.push(...e);
      sessions.push(...o);
    }

    const group = <T extends { class_id: string }>(rows: T[]) => {
      const m = new Map<string, T[]>();
      for (const r of rows) m.set(r.class_id, [...(m.get(r.class_id) ?? []), r]);
      return m;
    };
    const studentsBy = group(students);
    const attendanceBy = group(attendance);
    const excusesBy = group(excuses);
    const sessionsBy = group(sessions);
    const rulesBy = new Map(configs.map((c) => [c.class_id, c.attendance_rules]));
    const appUrl = process.env.APP_URL || request.nextUrl.origin;

    let sent = 0;
    let skipped = 0;
    let failed = 0;
    for (const teacher of teachers) {
      const own: DigestClass[] = classes
        .filter((c) => c.teacher_id === teacher.id)
        .map((c) => {
          const ids = (studentsBy.get(c.id) ?? []).map((s) => s.id);
          return {
            name: c.name,
            subject: c.subject,
            studentIds: ids,
            attendance: attendanceBy.get(c.id) ?? [],
            rules: rulesBy.get(c.id) ?? null,
            pendingExcuses: excusesBy.get(c.id)?.length ?? 0,
            openSessions: sessionsBy.get(c.id)?.length ?? 0,
          };
        });
      const digest = buildWeeklyDigest({ teacherName: teacher.full_name, classes: own, today, appUrl });
      if (!digest || !teacher.email) {
        skipped++;
        continue;
      }
      const result = await deliver(teacher.email, digest.subject, digest.body);
      if (result.status === "failed") failed++;
      else sent++;
    }
    console.log(`[weekly-digest] sent ${sent}, skipped ${skipped}, failed ${failed}`);
    return NextResponse.json({ ok: true, sent, skipped, failed });
  } catch (err) {
    console.error("[weekly-digest] failed", err);
    return NextResponse.json({ error: "Digest failed" }, { status: 500 });
  }
}
