import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Attendance, Student } from "@/lib/types";
import ManualAttendanceClient from "./manual-attendance-client";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import ExcuseReview, { type ExcuseRow } from "./excuse-review";
import ZoomAttendanceImport from "./zoom-attendance-import";
import { zoomAccountConfigured, zoomConnectionEmail } from "@/lib/zoom";

export default async function ManualAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ classSlug: string }>;
  // ?date=YYYY-MM-DD opens that date (the class page's chart links here).
  searchParams: Promise<{ date?: string }>;
}) {
  const { classSlug } = await params;
  const { date } = await searchParams;
  const initialDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  const supabase = await createClient();

  const { data: classRow } = await supabase
    .from("classes")
    .select("*")
    .eq("slug", classSlug)
    .single();

  if (!classRow) notFound();
  const classId = classRow.id;

  const [{ data: students }, { data: attendance }, { data: excuseData }] = await Promise.all([
    supabase
      .from("students")
      .select("*")
      .eq("class_id", classId)
      .order("name", { ascending: true }),
    fetchAllRows((f, t) => supabase.from("attendance").select("*").eq("class_id", classId).order("id").range(f, t)),
    supabase
      .from("absence_excuses")
      .select("id, student_id, date, reason, file_path, file_name, status, created_at")
      .eq("class_id", classId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const studentName = new Map(((students as Student[] | null) ?? []).map((s) => [s.id, s.name]));
  type RawExcuse = Omit<ExcuseRow, "studentName" | "fileUrl"> & { file_path: string | null };
  const excuses: ExcuseRow[] = await Promise.all(
    ((excuseData as RawExcuse[] | null) ?? []).map(async ({ file_path, ...e }) => {
      let fileUrl: string | null = null;
      if (file_path && e.status === "pending") {
        const { data } = await supabase.storage.from("excuse-letters").createSignedUrl(file_path, 3600);
        fileUrl = data?.signedUrl ?? null;
      }
      return { ...e, studentName: studentName.get(e.student_id) ?? "Unknown student", fileUrl };
    }),
  );
  // Remounts the attendance grid after an approval changes a day to Excused.
  const reviewedCount = excuses.filter((e) => e.status === "approved").length;
  // Also remounts it after attendance is saved from Zoom.
  const attendanceRows = (attendance as Attendance[] | null) ?? [];
  let hash = 0;
  for (const a of attendanceRows) {
    for (const ch of `${a.id}${a.status}`) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  }
  const gridKey = `${reviewedCount}-${attendanceRows.length}-${hash}`;
  // Only for a meeting GAINS created, and only when GAINS can reach the
  // teacher's Zoom (their Connect Zoom link, or the account app).
  // Zoom classes that ended and are waiting for review (meeting ended webhook).
  const { data: zoomDrafts } = classRow.zoom_meeting_id
    ? await supabase
        .from("zoom_attendance_drafts")
        .select("date")
        .eq("class_id", classId)
        .eq("status", "pending")
        .order("date", { ascending: false })
    : { data: [] as { date: string }[] };
  const pendingZoomDates = [...new Set(((zoomDrafts as { date: string }[] | null) ?? []).map((d) => d.date))];
  const canImportZoom =
    !!classRow.zoom_meeting_id &&
    (zoomAccountConfigured() || (await zoomConnectionEmail(classRow.teacher_id)).connected);

  return (
    <div className="px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-10">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-3xl font-semibold text-ink">
          {classRow.name} · attendance
        </h1>
        <p className="mt-1 text-muted">
          Mark attendance manually for a date. Useful when a student&apos;s QR
          code won&apos;t scan. Tapping a status saves it immediately.
        </p>

        <ExcuseReview classId={classId} excuses={excuses} />

        {canImportZoom && <ZoomAttendanceImport classId={classId} pendingDates={pendingZoomDates} />}

        <ManualAttendanceClient
          key={gridKey}
          classId={classId}
          students={(students as Student[] | null) ?? []}
          initialAttendance={(attendance as Attendance[] | null) ?? []}
          initialDate={initialDate}
        />
      </div>
    </div>
  );
}
