import { redirect } from "next/navigation";
import { createClient, getUser, getTeacherRow } from "@/lib/supabase/server";
import type { Attendance, ClassRow, GradingConfig, ScheduleEntry, Student } from "@/lib/types";
import {
  computeClassStats,
  computeInsights,
  computeStatusMix,
  computeStudentActivityCounts,
  computeWeeklySeries,
  LOW_ATTENDANCE_THRESHOLD,
  TREND_DROP_THRESHOLD,
  type ClassStats,
} from "@/lib/dashboard-insights";
import CollapsibleSection from "@/app/_components/collapsible-section";
import CreateClassForm from "./create-class-form";
import ArchivedClasses from "./archived-classes";
import ClassList from "./class-list";
import { AttendanceByClassChart, AttendanceTrendCard, AttentionBreakdown, DeltaChip } from "./dashboard-charts";
import { StatCard } from "@/app/_components/stat-card";
import { TileIcon } from "@/app/_components/tile-icon";
import { InsightsPanel } from "./insights-panel";
import { CalendarWidget } from "@/app/_components/calendar-widget";
import { NextSessionWidget } from "@/app/_components/next-session-widget";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { absenceRisks } from "@/lib/absence-risk";
import PhoneToday, { type PhoneClass } from "./phone-today";

const ICON_CLASSES = "M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1 1.3H12.5A1.5 1.5 0 0 1 14 5.8v5.7A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5v-7z";
const ICON_STUDENTS = "M5.5 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM10.5 7a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4zM2 13c0-2 1.6-3.5 3.5-3.5S9 11 9 13M9.3 9.7c1.6.1 2.7 1.6 2.7 3.3";
const ICON_ALERT = "M8 2.5 14 13H2L8 2.5zM8 6.5v3M8 11.2v.1";
const ICON_ATTENDANCE = "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM5.5 8.2l1.8 1.8 3.2-3.6";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getUser();

  if (!user) redirect("/login");

  const [{ data: classes }, teacherRow] = await Promise.all([
    supabase.from("classes").select("*").order("created_at", { ascending: false }),
    getTeacherRow(user.id),
  ]);

  const allClasses = (classes as ClassRow[] | null) ?? [];
  const classList = allClasses.filter((c) => !c.archived);
  const archivedClasses = allClasses.filter((c) => c.archived);
  const classIds = classList.map((c) => c.id);

  // The calendar widget picks the teacher's month client-side; this server
  // runs in UTC, which lags UTC+8, so their month is either this UTC month or
  // the next one -- fetch both.
  const now = new Date();
  const ymd = (d: Date) =>
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  const monthStart = ymd(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
  const monthEnd = ymd(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 0)));

  const [
    { data: students },
    { data: attendance },
    { data: gradingConfigs },
    { data: monthSessions },
    { data: scheduleEntries },
    { data: pendingExcuseRows },
    { data: midtermExamRows },
    { data: midtermReleaseRows },
  ] = await Promise.all([
    classIds.length
      ? fetchAllRows((f, t) => supabase.from("students").select("*").in("class_id", classIds).order("id").range(f, t))
      : Promise.resolve({ data: [] as Student[] }),
    classIds.length
      ? fetchAllRows((f, t) => supabase.from("attendance").select("*").in("class_id", classIds).order("id").range(f, t))
      : Promise.resolve({ data: [] as Attendance[] }),
    classIds.length
      ? supabase.from("grading_configs").select("*").in("class_id", classIds)
      : Promise.resolve({ data: [] as GradingConfig[] }),
    classIds.length
      ? supabase
          .from("sessions")
          .select("date")
          .in("class_id", classIds)
          .gte("date", monthStart)
          .lte("date", monthEnd)
      : Promise.resolve({ data: [] as { date: string }[] }),
    supabase.from("schedule_entries").select("*").eq("teacher_id", user.id),
    // For the phone Today view's "Needs you" line.
    classIds.length
      ? supabase.from("absence_excuses").select("class_id").in("class_id", classIds).eq("status", "pending")
      : Promise.resolve({ data: [] as { class_id: string }[] }),
    classIds.length
      ? supabase.from("major_exams").select("class_id").in("class_id", classIds).eq("period", "midterm")
      : Promise.resolve({ data: [] as { class_id: string }[] }),
    classIds.length
      ? supabase
          .from("grade_releases")
          .select("class_id")
          .in("class_id", classIds)
          .eq("period", "midterm")
          .is("student_id", null)
      : Promise.resolve({ data: [] as { class_id: string }[] }),
  ]);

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

  const stats: ClassStats[] = classList.map((c) =>
    computeClassStats(
      c,
      studentsByClass.get(c.id) ?? [],
      attendanceByClass.get(c.id) ?? [],
      configByClass.get(c.id) ?? null,
    ),
  );
  const insights = computeInsights(stats);

  // Phone Today view: each class with its student count, plus the totals
  // for "Needs you" (students at FA, excuse letters waiting, classes with a
  // midterm exam whose midterm grades aren't released yet).
  const phoneClasses: PhoneClass[] = classList.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    subject: c.subject,
    course_code: c.course_code,
    studentCount: (studentsByClass.get(c.id) ?? []).length,
    zoomJoinUrl: c.zoom_join_url ?? null,
  }));
  const faTotal = classList.reduce(
    (n, c) =>
      n +
      absenceRisks(
        studentsByClass.get(c.id) ?? [],
        attendanceByClass.get(c.id) ?? [],
        configByClass.get(c.id)?.attendance_rules ?? null,
      ).filter((r) => r.level === "fa").length,
    0,
  );
  const excuseTotal = ((pendingExcuseRows as { class_id: string }[] | null) ?? []).length;
  const midtermReleased = new Set(((midtermReleaseRows as { class_id: string }[] | null) ?? []).map((r) => r.class_id));
  const unreleasedTotal = new Set(
    ((midtermExamRows as { class_id: string }[] | null) ?? [])
      .map((e) => e.class_id)
      .filter((id) => !midtermReleased.has(id)),
  ).size;
  // Low attendance gets its own ranked list in the Insights panel; the rest
  // come from computeInsights with that count zeroed so they aren't repeated.
  const lowAttendanceRows = stats
    .filter((s) => s.lowAttendanceStudentCount > 0)
    .map((s) => ({
      id: s.classRow.id,
      name: s.classRow.name,
      slug: s.classRow.slug,
      low: s.lowAttendanceStudentCount,
      total: s.studentCount,
    }));
  const otherInsights = computeInsights(stats.map((s) => ({ ...s, lowAttendanceStudentCount: 0 })));

  const classAttendance = classList.map((c) => ({
    id: c.id,
    students: studentsByClass.get(c.id) ?? [],
    attendance: attendanceByClass.get(c.id) ?? [],
  }));
  const studentActivity = computeStudentActivityCounts(classAttendance);
  const weeklySeries = computeWeeklySeries(classAttendance);
  const statusMix = computeStatusMix(classAttendance);
  const latestWeek = weeklySeries.at(-1);
  const priorWeek = weeklySeries.at(-2);
  const ratesWithData = stats.map((s) => s.attendanceRate).filter((r): r is number => r != null);
  const overallAttendanceRate =
    ratesWithData.length > 0 ? ratesWithData.reduce((a, b) => a + b, 0) / ratesWithData.length : null;
  const classesNeedingAttention = new Set(
    insights.filter((i) => i.severity === "warning").map((i) => i.text),
  ).size;

  const lowAttendanceClassCount = stats.filter((s) => s.lowAttendanceStudentCount > 0).length;
  const droppedTrendClassCount = stats.filter(
    (s) => s.weekTrend && s.weekTrend.previous - s.weekTrend.current > TREND_DROP_THRESHOLD,
  ).length;
  const ungradedClassCount = stats.filter((s) => !s.gradingConfigured).length;

  const sessionDates = ((monthSessions as { date: string }[] | null) ?? []).map((s) => s.date);

  return (
    <div className="px-4 pt-6 pb-10 sm:px-10 sm:pt-8 sm:pb-16">
      <PhoneToday
        entries={(scheduleEntries as ScheduleEntry[] | null) ?? []}
        classes={phoneClasses}
        faTotal={faTotal}
        excuseTotal={excuseTotal}
        unreleasedTotal={unreleasedTotal}
      />
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="text-sm font-medium text-warning-text">Dashboard</p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-ink">
              Your Classes
            </h1>
            <p className="mt-1 text-muted">
              Create a class, then manage students, QR sheets, and attendance.
            </p>
          </div>
          {/* The naming hint appears only while hovering or typing in the
              box, floating over the page so nothing shifts. */}
          <div className="group relative w-full sm:w-[26rem]">
            <div className="rounded-[14px] border border-line/70 bg-card p-2 shadow-card">
              <CreateClassForm
                teacherId={user.id}
                defaultUsePrelims={teacherRow?.default_use_prelims ?? false}
                copyFrom={allClasses.map((c) => ({ id: c.id, name: c.name, subject: c.subject }))}
              />
            </div>
            <p
              role="tooltip"
              className="pointer-events-none invisible absolute inset-x-0 top-full z-20 mt-2 rounded-lg bg-navy px-3 py-2 text-xs text-card/80 opacity-0 shadow-lg transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
            >
              Name it Program + Year + Section, e.g. <span className="font-semibold text-card">BS Info Tech 1A</span> or{" "}
              <span className="font-semibold text-card">CWTS BSHM 1B</span>. You can set the subject on the class page after,
              or copy a past class&apos;s subject and grading setup for a new semester.
            </p>
          </div>
        </div>

        {/* Layout: four KPI tiles; then the trend (two thirds) beside the
            calendar (one third), same height; then full-width sections. */}
        <div className="mt-10 grid grid-cols-2 gap-6 lg:grid-cols-4">
          <StatCard
            href="#class-list"
            label="Classes"
            icon={<TileIcon path={ICON_CLASSES} tone="gold" />}
            figure={{
              kind: "breakdown",
              segments: [
                { tone: "success", count: classList.length, label: "Active" },
                { tone: "neutral", count: archivedClasses.length, label: "Archived" },
              ],
            }}
          />
          <StatCard
            href="/students"
            label="Students"
            icon={<TileIcon path={ICON_STUDENTS} tone="success" />}
            figure={{
              kind: "breakdown",
              segments: [
                { tone: "success", count: studentActivity.active, label: "90%+ attendance" },
                { tone: "warning", count: studentActivity.atRisk, label: "75–89%" },
                { tone: "danger", count: studentActivity.inactive, label: "Below 75%" },
              ],
            }}
          />
          <StatCard
            href="/attendance"
            label="Attendance"
            icon={<TileIcon path={ICON_ATTENDANCE} tone="navy" />}
            figure={{
              kind: "ring",
              rate: overallAttendanceRate,
              caption: `Average across ${ratesWithData.length > 0 ? classList.length : 0} class${
                classList.length === 1 ? "" : "es"
              }`,
            }}
            footnote={
              latestWeek && priorWeek ? (
                <div className="mt-3">
                  <DeltaChip previous={priorWeek.rate} current={latestWeek.rate} suffix=" this week" />
                </div>
              ) : undefined
            }
          />
          <StatCard
            href="#insights"
            label="Needs attention"
            icon={<TileIcon path={ICON_ALERT} tone="danger" />}
            figure={{ kind: "number", value: classesNeedingAttention, danger: classesNeedingAttention > 0 }}
            footnote={
              <AttentionBreakdown
                items={[
                  { label: "Low attendance", count: lowAttendanceClassCount },
                  { label: "Attendance dropped", count: droppedTrendClassCount },
                  { label: "Grading not set up", count: ungradedClassCount },
                ]}
              />
            }
          />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <AttendanceTrendCard weekly={weeklySeries} mix={statusMix} />
          </div>
          {/* Upcoming classes on top, filling the space the calendar (at its
              own size, below) leaves, so the column ends level with the
              trend card. */}
          <div className="flex flex-col gap-6">
            <div className="flex-1">
              <NextSessionWidget scheduleEntries={(scheduleEntries as ScheduleEntry[] | null) ?? []} />
            </div>
            <CalendarWidget sessionDates={sessionDates} />
          </div>
        </div>

        {/* Detail sections, collapsed until opened. */}
        <div className="mt-10 flex flex-col gap-4">
          <AttendanceByClassChart stats={stats} />

          <CollapsibleSection
            id="insights"
            variant="primary"
            title="Insights"
            subtitle={
              lowAttendanceRows.length > 0
                ? `${lowAttendanceRows.length} of ${classList.length} classes have students below ${Math.round(
                    LOW_ATTENDANCE_THRESHOLD * 100,
                  )}% attendance`
                : undefined
            }
          >
            <InsightsPanel
              lowAttendance={lowAttendanceRows}
              thresholdPct={Math.round(LOW_ATTENDANCE_THRESHOLD * 100)}
              others={otherInsights}
            />
          </CollapsibleSection>

          <CollapsibleSection
            id="class-list"
            variant="primary"
            title="Classes"
            subtitle={`${classList.length} class${classList.length === 1 ? "" : "es"}`}
          >
            <ClassList stats={stats} />
            {classList.length === 0 && (
              <p className="mt-3 text-muted">
                No classes yet. Add your first one above.
              </p>
            )}
          </CollapsibleSection>
        </div>

        <ArchivedClasses classes={archivedClasses} />
      </div>
    </div>
  );
}
