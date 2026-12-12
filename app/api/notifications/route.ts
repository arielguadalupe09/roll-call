import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Attendance, ClassRow, GradingConfig, Student } from "@/lib/types";
import { computeClassStats, computeInsights } from "@/lib/dashboard-insights";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { formatDateLabel } from "@/lib/date";

// Backs the top bar's notification bell with the same insight computation
// the Dashboard already uses, kept behind a fetch-on-open route (rather
// than run in app/(app)/layout.tsx) so this multi-table query doesn't run
// on every single page navigation in the authenticated shell.
export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { data: classes } = await supabase
    .from("classes")
    .select("*")
    .eq("archived", false);

  const classList = (classes as ClassRow[] | null) ?? [];
  const classIds = classList.map((c) => c.id);

  const [{ data: students }, { data: attendance }, { data: gradingConfigs }] = classIds.length
    ? await Promise.all([
        fetchAllRows((f, t) => supabase.from("students").select("*").in("class_id", classIds).order("id").range(f, t)),
        fetchAllRows((f, t) => supabase.from("attendance").select("*").in("class_id", classIds).order("id").range(f, t)),
        supabase.from("grading_configs").select("*").in("class_id", classIds),
      ])
    : [{ data: [] as Student[] }, { data: [] as Attendance[] }, { data: [] as GradingConfig[] }];

  const studentsByClass = new Map<string, Student[]>();
  for (const s of (students as Student[] | null) ?? []) {
    const list = studentsByClass.get(s.class_id) ?? [];
    list.push(s);
    studentsByClass.set(s.class_id, list);
  }

  const attendanceByClass = new Map<string, Attendance[]>();
  for (const a of (attendance as Attendance[] | null) ?? []) {
    const list = attendanceByClass.get(a.class_id) ?? [];
    list.push(a);
    attendanceByClass.set(a.class_id, list);
  }

  const configByClass = new Map<string, GradingConfig>(
    ((gradingConfigs as GradingConfig[] | null) ?? []).map((c) => [c.class_id, c]),
  );

  const stats = classList.map((c) =>
    computeClassStats(
      c,
      studentsByClass.get(c.id) ?? [],
      attendanceByClass.get(c.id) ?? [],
      configByClass.get(c.id) ?? null,
    ),
  );

  // Zoom classes that ended and are waiting for review (meeting ended
  // webhook, migration 0052), each leading to its Attendance page.
  const { data: drafts } = classIds.length
    ? await supabase
        .from("zoom_attendance_drafts")
        .select("class_id, date")
        .in("class_id", classIds)
        .eq("status", "pending")
        .order("date", { ascending: false })
        .limit(10)
    : { data: [] as { class_id: string; date: string }[] };
  const classById = new Map(classList.map((c) => [c.id, c]));
  const zoomInsights = ((drafts as { class_id: string; date: string }[] | null) ?? []).flatMap((d) => {
    const c = classById.get(d.class_id);
    return c
      ? [
          {
            severity: "warning" as const,
            text: `Zoom attendance for ${c.name} (${formatDateLabel(d.date)}) is ready to review`,
            href: `/attendance/${c.slug}?zoomDate=${d.date}#zoom-attendance`,
          },
        ]
      : [];
  });

  return NextResponse.json({ insights: [...zoomInsights, ...computeInsights(stats)] });
}
