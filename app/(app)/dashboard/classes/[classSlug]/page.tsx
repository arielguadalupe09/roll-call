import { notFound } from "next/navigation";
import { createClient, getTeacherRow } from "@/lib/supabase/server";
import type { Attendance, ClassRow, GradingConfig, Student } from "@/lib/types";
import {
  computeClassStats,
  computeInsights,
  computeSessionSeries,
  lowAttendanceStudents,
} from "@/lib/dashboard-insights";
import StudentsManager from "./students-manager";
import SubjectEditor from "./subject-editor";
import ClassRecordInfoForm from "./class-record-info-form";
import ClassAnalytics from "./class-analytics";
import AcademicYearBadge from "./academic-year-badge";
import DeleteClassButton from "../../delete-class-button";
import { absenceRisks } from "@/lib/absence-risk";
import ArchiveButton from "../../archive-button";
import ClassActionsMenu from "./class-actions-menu";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { zoomAccountConfigured, zoomConnectionEmail, zoomOAuthConfigured } from "@/lib/zoom";
import ZoomCard from "./zoom-card";

export default async function ClassDetailPage({
  params,
}: {
  params: Promise<{ classSlug: string }>;
}) {
  const { classSlug } = await params;
  const supabase = await createClient();

  const { data: classRow } = await supabase
    .from("classes")
    .select("*")
    .eq("slug", classSlug)
    .single();

  if (!classRow) notFound();
  const classId = (classRow as ClassRow).id;

  const [{ data: students }, teacher, { data: attendance }, { data: gradingConfig }] =
    await Promise.all([
      supabase
        .from("students")
        .select("*")
        .eq("class_id", classId)
        .order("name", { ascending: true }),
      getTeacherRow((classRow as ClassRow).teacher_id),
      fetchAllRows((f, t) => supabase.from("attendance").select("*").eq("class_id", classId).order("id").range(f, t)),
      supabase.from("grading_configs").select("*").eq("class_id", classId).maybeSingle(),
    ]);

  const studentRows = (students as Student[] | null) ?? [];
  const attendanceRows = (attendance as Attendance[] | null) ?? [];
  const stats = computeClassStats(
    classRow as ClassRow,
    studentRows,
    attendanceRows,
    (gradingConfig as GradingConfig | null) ?? null,
  );
  const insights = computeInsights([stats]);
  const sessionSeries = computeSessionSeries(studentRows, attendanceRows);
  const lowAttendance = lowAttendanceStudents(studentRows, attendanceRows);
  const zoomLinked = (await zoomConnectionEmail((classRow as ClassRow).teacher_id)).connected;
  const { data: reminderRows } = await supabase
    .from("fa_reminders")
    .select("student_id, sent_at")
    .eq("class_id", classId)
    .neq("status", "failed")
    .order("sent_at", { ascending: false });
  const absenceWarnings = absenceRisks(
    studentRows,
    attendanceRows,
    (gradingConfig as GradingConfig | null)?.attendance_rules ?? null,
  );

  return (
    <div className="px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-10">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-semibold text-ink">
              {classRow.name}
            </h1>
            <AcademicYearBadge
              key={`${(classRow as ClassRow).academic_year}|${(classRow as ClassRow).semester}`}
              classId={classId}
              initialAcademicYear={(classRow as ClassRow).academic_year}
              initialSemester={(classRow as ClassRow).semester}
            />
          </div>
          <ClassActionsMenu>
            <ArchiveButton
              classId={classId}
              name={classRow.name}
              archived={(classRow as ClassRow).archived}
              menuItem
            />
            <DeleteClassButton
              classId={classId}
              name={classRow.name}
              studentCount={studentRows.length}
              redirectTo="/dashboard"
              menuItem
            />
          </ClassActionsMenu>
        </div>
        <ClassAnalytics
          stats={stats}
          insights={insights}
          sessionSeries={sessionSeries}
          lowAttendance={lowAttendance}
          absenceWarnings={absenceWarnings}
          reminders={Object.fromEntries(
            absenceWarnings.map((w) => [
              w.id,
              {
                hasEmail: !!studentRows.find((st) => st.id === w.id)?.email,
                lastSent:
                  ((reminderRows as { student_id: string; sent_at: string }[] | null) ?? []).find((r) => r.student_id === w.id)
                    ?.sent_at ?? null,
              },
            ]),
          )}
          classSlug={classSlug}
        />

        <ZoomCard
          classId={classId}
          classSlug={classSlug}
          initialUrl={(classRow as ClassRow).zoom_join_url ?? null}
          initialMeetingId={(classRow as ClassRow).zoom_meeting_id ?? null}
          canCreate={zoomLinked || zoomAccountConfigured()}
          connectHref={zoomOAuthConfigured() ? `/api/zoom/connect?next=/dashboard/classes/${classSlug}` : null}
        />

        <SubjectEditor
          classId={classId}
          initialSubject={(classRow as ClassRow).subject}
        />
        <ClassRecordInfoForm
          key={`${(classRow as ClassRow).academic_year}|${(classRow as ClassRow).semester}`}
          classId={classId}
          initialClass={classRow as ClassRow}
          initialFacultyRank={teacher?.faculty_rank ?? null}
        />

        <StudentsManager
          classId={classId}
          classSlug={classSlug}
          initialStudents={(students as Student[] | null) ?? []}
        />
      </div>
    </div>
  );
}
