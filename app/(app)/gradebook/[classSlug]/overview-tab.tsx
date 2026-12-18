import { useCallback, useEffect, useMemo, useState } from "react";
import EmptyState from "@/app/_components/empty-state";
import type {
  Assessment,
  AssessmentScore,
  Assignment,
  Attendance,
  GradeAdjustment,
  GradeRelease,
  GradingConfig,
  MajorExam,
  MajorExamScore,
  ParticipationLog,
  Period,
  Student,
  Submission,
} from "@/lib/types";
import type { ClassGradingData } from "@/lib/record-card-data";
import {
  computeDhvsuGrades,
  gradeDescriptive,
  normalizeProgramType,
  transmute,
  type DhvsuEquivalent,
} from "@/lib/dhvsu-grade";
import { CLASS_STANDING_SLOTS, criterionLabel } from "@/lib/grading-criteria";
import CollapsibleSection from "@/app/_components/collapsible-section";
import { useToast } from "@/app/_components/toast";
import { useConfirm } from "@/app/_components/confirm-provider";
import { createClient } from "@/lib/supabase/client";
import MenuSelect from "@/app/_components/menu-select";
import Button from "@/app/_components/button";
import { Table, TableHead, TableBody, TableRow, TableHeaderCell, TableCell } from "@/app/_components/table";
import { StatCard } from "@/app/_components/stat-card";
import { TileIcon } from "@/app/_components/tile-icon";
import { tierFor, TIER_TEXT, type Tier } from "@/lib/chart-tiers";
import EmptyCriteriaNotice from "./empty-criteria-notice";
import ReleaseSeenDialog from "./release-seen-dialog";
import AttendanceGapNotice, { type AttendanceGap } from "./attendance-gap-notice";
import { isDhvsuAttendance, resolveAttendanceRules } from "@/lib/attendance-rules";
import { periodForDate } from "@/lib/record-card-data";
import { useGradebookTab } from "@/app/_components/gradebook-tab-context";

const TABLE_OPEN_KEY = "gains.gradebook.overviewTableOpen";

const PERIOD_LABEL: Record<Period, string> = {
  prelim: "Prelim",
  midterm: "Midterm",
  finals: "Finals",
};

const ICON_STUDENTS = "M5.5 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM10.5 7a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4zM2 13c0-2 1.6-3.5 3.5-3.5S9 11 9 13M9.3 9.7c1.6.1 2.7 1.6 2.7 3.3";
const ICON_TREND = "M2 11l3.5-4 2.5 2.5L13 4.5M13 4.5H9.5M13 4.5V8";
const ICON_BARS = "M4 13V7M8 13V3M12 13V9";
const ICON_ALERT = "M8 2.5 14 13H2L8 2.5zM8 6.5v3M8 11.2v.1";

// Long item titles wrap inside a narrow column instead of stretching the
// table past the card, so the grade columns stay in view.
// The `!` beats TableHeaderCell's own whitespace-nowrap, which otherwise
// wins and lets long titles spill over the neighbouring columns.
const ITEM_HEADER = "w-28 min-w-[5.5rem] max-w-[8rem] whitespace-normal! break-words align-bottom leading-tight";

function formatEquivalent(eq: DhvsuEquivalent): string {
  return typeof eq === "number" ? eq.toFixed(2) : eq;
}

// Remarks colour: Failed / FA red, Low Pass amber, Pass / High Pass green.
function remarksTier(eq: DhvsuEquivalent): Tier {
  if (eq === "FA" || eq === 5) return "critical";
  if (eq === 3) return "warning";
  return "good";
}

function Cell({ children }: { children: React.ReactNode }) {
  return (
    <TableCell align="center" tabular className="whitespace-nowrap px-2">
      {children ?? <span className="text-ink/20">—</span>}
    </TableCell>
  );
}

function DownloadIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 2.5v8M8 10.5 5 7.5M8 10.5l3-3M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function OverviewTab({
  classId,
  classSlug,
  students,
  config,
  assignments,
  submissions,
  assessments,
  assessmentScores,
  majorExams,
  majorExamScores,
  recitationLogs,
  attendance,
  adjustments: initialAdjustments,
  releases: initialReleases,
  programType,
}: {
  // Used to build the DHVSU export link
  // (/api/export/dhvsu-class-record/[classSlug]).
  classSlug: string;
  students: Student[];
  config: GradingConfig;
  assignments: Assignment[];
  submissions: Submission[];
  assessments: Assessment[];
  assessmentScores: AssessmentScore[];
  majorExams: MajorExam[];
  majorExamScores: MajorExamScore[];
  recitationLogs: ParticipationLog[];
  attendance: Attendance[];
  adjustments: GradeAdjustment[];
  releases: (GradeRelease & {
    seenCount: number;
    emailedCount: number;
    seen: { student_id: string; seen_at: string }[];
  })[];
  programType: string | null;
  classId: string;
}) {
  const { showToast } = useToast();
  const confirm = useConfirm();
  // Term grades stay hidden in the student portal until released here;
  // releasing gives each student a one-time "your grade is out" notice.
  const [releases, setReleases] = useState(initialReleases);
  const [releasing, setReleasing] = useState<Period | null>(null);
  // The released term whose "who has seen it" list is open.
  const [seenListFor, setSeenListFor] = useState<Period | null>(null);
  const closeSeenList = useCallback(() => setSeenListFor(null), []);

  async function releaseTerm(period: Period) {
    const gap = attendanceGapsAll.find((g) => g.period === period);
    const ok = await confirm(
      `${gap ? `Heads up: ${PERIOD_LABEL[period]} has no attendance dates. ${gap.reason} ${gapEffect}\n\n` : ""}Each of the ${students.length} students will see their ${PERIOD_LABEL[period]} grade, equivalent and remarks${
        period === periods[periods.length - 1] ? ", plus their final grade," : ""
      } in the student portal, with a "New" notice the next time they open it.${
        withEmail > 0
          ? ` The ${withEmail} student${withEmail === 1 ? "" : "s"} with an email on file will also get an email saying the grade is posted.`
          : ""
      }`,
      { title: `Release ${PERIOD_LABEL[period]} grades?`, confirmLabel: "Release" },
    );
    if (!ok) return;
    setReleasing(period);
    const { data, error } = await createClient()
      .from("grade_releases")
      .insert({ class_id: classId, period })
      .select()
      .single();
    setReleasing(null);
    if (error) {
      showToast(error.message);
      return;
    }
    setReleases((prev) => [...prev, { ...(data as GradeRelease), seenCount: 0, emailedCount: 0, seen: [] }]);
    if (withEmail > 0) {
      await emailRelease(data as GradeRelease, `${PERIOD_LABEL[period]} grades released.`);
    } else {
      showToast(`${PERIOD_LABEL[period]} grades released. Students will see them in the student portal.`);
    }
  }

  // "Your grade is posted" emails (lib/notify.ts) to every student with an
  // email on file who hasn't had one for this release yet.
  const withEmail = students.filter((s) => s.email).length;
  const [emailing, setEmailing] = useState<string | null>(null);

  async function emailRelease(release: GradeRelease, prefix = "") {
    setEmailing(release.id);
    try {
      const res = await fetch(`/api/grade-releases/${release.id}/notify`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(`${prefix} Couldn't email students: ${data.error ?? res.statusText}`.trim());
        return;
      }
      const { sent, logged, failed, alreadyEmailed, smtpConfigured } = data as {
        sent: number;
        logged: number;
        failed: number;
        alreadyEmailed: number;
        smtpConfigured: boolean;
      };
      setReleases((prev) =>
        prev.map((r) => (r.id === release.id ? { ...r, emailedCount: alreadyEmailed + sent } : r)),
      );
      const parts = [prefix];
      if (!smtpConfigured) parts.push(`Email isn't set up yet, so ${logged} notice${logged === 1 ? " was" : "s were"} only logged.`);
      else if (sent || !failed) parts.push(`Emailed ${sent} student${sent === 1 ? "" : "s"}.`);
      if (failed) parts.push(`${failed} email${failed === 1 ? "" : "s"} failed; try again with "Email".`);
      showToast(parts.join(" ").trim());
    } finally {
      setEmailing(null);
    }
  }

  // Releases to the whole class vs. to one student (grade_releases.student_id).
  const classRelease = (p: Period) => releases.find((r) => r.period === p && !r.student_id);
  const studentRelease = (studentId: string, p: Period) =>
    releases.find((r) => r.period === p && r.student_id === studentId);
  const [releasingStudent, setReleasingStudent] = useState<string | null>(null);

  async function releaseToStudent(student: Student, period: Period) {
    const ok = await confirm(
      `${student.name} will see their ${PERIOD_LABEL[period]} grade, equivalent and remarks in the student portal, with a "New" notice the next time they open it.${
        student.email ? ` They'll also get an email at ${student.email}.` : ""
      } The rest of the class won't see theirs until you release it to them.`,
      { title: `Release ${PERIOD_LABEL[period]} grade to this student?`, confirmLabel: "Release" },
    );
    if (!ok) return;
    setReleasingStudent(student.id);
    const { data, error } = await createClient()
      .from("grade_releases")
      .insert({ class_id: classId, period, student_id: student.id })
      .select()
      .single();
    setReleasingStudent(null);
    if (error) {
      showToast(error.message);
      return;
    }
    setReleases((prev) => [...prev, { ...(data as GradeRelease), seenCount: 0, emailedCount: 0, seen: [] }]);
    const prefix = `${PERIOD_LABEL[period]} grade released to ${student.name}.`;
    if (student.email) await emailRelease(data as GradeRelease, prefix);
    else showToast(prefix);
  }

  async function unreleaseStudent(release: GradeRelease, student: Student) {
    const ok = await confirm(
      `${student.name} will no longer see their ${PERIOD_LABEL[release.period]} grade in the student portal.`,
      { title: `Hide ${PERIOD_LABEL[release.period]} grade?`, confirmLabel: "Hide grade", danger: true },
    );
    if (!ok) return;
    const { error } = await createClient().from("grade_releases").delete().eq("id", release.id);
    if (error) {
      showToast(error.message);
      return;
    }
    setReleases((prev) => prev.filter((r) => r.id !== release.id));
  }

  async function unreleaseTerm(release: GradeRelease) {
    const individually = releases.filter((r) => r.period === release.period && r.student_id).length;
    const ok = await confirm(
      `Students will no longer see their ${PERIOD_LABEL[release.period]} grade in the student portal. Releasing again later shows them a new notice.${
        individually ? ` The ${individually} student${individually === 1 ? "" : "s"} you released individually will still see theirs.` : ""
      }`,
      { title: `Hide ${PERIOD_LABEL[release.period]} grades?`, confirmLabel: "Hide grades", danger: true },
    );
    if (!ok) return;
    const { error } = await createClient().from("grade_releases").delete().eq("id", release.id);
    if (error) {
      showToast(error.message);
      return;
    }
    setReleases((prev) => prev.filter((r) => r.id !== release.id));
  }
  // The DHVSU "+" Adjustments column: points added onto a term grade.
  // Edited inline; the typed text is kept per student+term so a half-typed
  // "-" or "1." isn't lost, and the grade recomputes from the parsed value.
  const [adjText, setAdjText] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialAdjustments.map((a) => [`${a.student_id}_${a.period}`, String(a.points)])),
  );
  const adjustments = useMemo<GradeAdjustment[]>(
    () =>
      Object.entries(adjText).flatMap(([key, text]) => {
        const points = Number(text);
        if (!text.trim() || !Number.isFinite(points) || points === 0) return [];
        const [student_id, period] = key.split("_") as [string, Period];
        return [{ id: key, class_id: classId, student_id, period, points, updated_at: "" }];
      }),
    [adjText, classId],
  );

  async function saveAdjustment(studentId: string, period: Period) {
    const text = (adjText[`${studentId}_${period}`] ?? "").trim();
    const points = Number(text);
    if (text && !Number.isFinite(points)) {
      showToast("Adjustment must be a number, e.g. 2 or -1.5.");
      return;
    }
    const supabase = createClient();
    const { error } =
      !text || points === 0
        ? await supabase
            .from("grade_adjustments")
            .delete()
            .eq("class_id", classId)
            .eq("student_id", studentId)
            .eq("period", period)
        : await supabase.from("grade_adjustments").upsert(
            { class_id: classId, student_id: studentId, period, points, updated_at: new Date().toISOString() },
            { onConflict: "class_id,student_id,period" },
          );
    if (error) showToast(error.message);
  }

  const periods: Period[] = config.use_prelims
    ? ["prelim", "midterm", "finals"]
    : ["midterm", "finals"];
  // Display-only term filter: one term's items, attendance and grade, or
  // every term plus the final rating. Grades are always computed over all
  // terms; this only picks which columns show (the export is unaffected).
  const [view, setView] = useState<Period | "all">("all");
  const [tableFilter, setTableFilter] = useState<"good" | "warning" | "critical" | "ungraded" | null>(null);
  const [sortByGrade, setSortByGrade] = useState(false);
  // The grade table is what teachers open the Gradebook for, so it starts
  // open; collapsing it is remembered on this device.
  const [tableOpen, setTableOpen] = useState(true);
  useEffect(() => {
    // Reading localStorage (an external system) once on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(TABLE_OPEN_KEY) === "0") setTableOpen(false);
  }, []);
  const toggleTable = () =>
    setTableOpen((o) => {
      localStorage.setItem(TABLE_OPEN_KEY, o ? "0" : "1");
      return !o;
    });
  const shownPeriods = view === "all" ? periods : [view];
  const inView = useCallback((a: Assessment) => view === "all" || a.period === view, [view]);
  const byCategory = useCallback(
    (category: Assessment["category"]) => assessments.filter((a) => a.category === category && inView(a)),
    [assessments, inView],
  );
  const quizzes = useMemo(() => byCategory("quiz"), [byCategory]);
  const written = useMemo(() => byCategory("written"), [byCategory]);
  const labs = useMemo(() => byCategory("laboratory"), [byCategory]);
  const recitations = useMemo(() => byCategory("recitation"), [byCategory]);
  const others = useMemo(() => byCategory("other"), [byCategory]);

  const assessmentScoreByKey = useMemo(
    () => new Map(assessmentScores.map((s) => [`${s.assessment_id}_${s.student_id}`, s])),
    [assessmentScores],
  );
  const majorExamScoreByKey = useMemo(
    () => new Map(majorExamScores.map((s) => [`${s.major_exam_id}_${s.student_id}`, s])),
    [majorExamScores],
  );

  const finalGradeByStudent = useMemo(() => {
    const classData: ClassGradingData = {
      config,
      assignments,
      submissions,
      assessments,
      assessmentScores,
      majorExams,
      majorExamScores,
      recitationLogs,
      attendance,
      adjustments,
    };
    // Same DHVSU computation the class record export's formulas perform.
    return computeDhvsuGrades(classData, students, programType);
  }, [
    students,
    config,
    assignments,
    submissions,
    assessments,
    assessmentScores,
    majorExams,
    majorExamScores,
    recitationLogs,
    attendance,
    adjustments,
    programType,
  ]);

  // Assignments don't count toward grades (Attendance replaced them), so
  // they get no columns here.
  const hasAnyColumns =
    quizzes.length > 0 ||
    written.length > 0 ||
    labs.length > 0 ||
    recitations.length > 0 ||
    others.length > 0 ||
    majorExams.length > 0;
  // Each term can have a written and a laboratory exam; one column each.
  const shownExams = majorExams
    .filter((e) => shownPeriods.includes(e.period))
    .sort(
      (a, b) =>
        shownPeriods.indexOf(a.period) - shownPeriods.indexOf(b.period) ||
        (a.kind === "laboratory" ? 1 : 0) - (b.kind === "laboratory" ? 1 : 0),
    );
  // Attendance is a weighted category of each term grade (Setup), shown as
  // the transmuted attendance grade with the raw P5/L3/E2 points under it.
  const attendanceWeight = Number(config.weight_attendance) || 0;
  const attendancePeriods = attendanceWeight > 0 ? shownPeriods : [];

  // Terms with attendance weight but no class dates (a misplaced/missing
  // term cutoff, or attendance not taken that term) -- what that does to
  // grades depends on the class's attendance rules.
  const attendanceRules = resolveAttendanceRules(config.attendance_rules);
  const { setTab: setGradebookTab } = useGradebookTab();
  const datesByPeriod = useMemo(() => {
    const map = new Map<Period, Set<string>>();
    for (const a of attendance) {
      const p = periodForDate(a.date, config);
      if (!map.has(p)) map.set(p, new Set());
      map.get(p)!.add(a.date);
    }
    return map;
  }, [attendance, config]);
  const fmtDate = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  function gapReason(p: Period): string {
    if (attendance.length === 0) return "No attendance has been taken in this class yet.";
    if (p === "finals" && !config.midterm_end_date) {
      return "“Midterm ends on” isn't set in Setup, so every class date counts toward Midterm.";
    }
    if (p === "finals" && config.midterm_end_date) {
      return `No attendance was taken after ${fmtDate(config.midterm_end_date)}, the Midterm cutoff in Setup.`;
    }
    return "None of the class dates fall in this term with the cutoff dates in Setup.";
  }
  const attendanceGapsAll: AttendanceGap[] =
    attendanceWeight > 0 && students.length > 0
      ? periods
          .filter((p) => !datesByPeriod.get(p)?.size)
          .map((p) => ({ period: p, label: PERIOD_LABEL[p], reason: gapReason(p) }))
      : [];
  const attendanceGaps = attendanceGapsAll.filter((g) => shownPeriods.includes(g.period));
  // Points a no-dates term costs each student under the "floor" rule.
  const floorValue =
    attendanceRules.method === "transmuted" ? transmute(0, normalizeProgramType(programType)) : 0;
  const floorCost = Math.round(((attendanceWeight * (100 - floorValue)) / 100) * 100) / 100;
  const gapEffect =
    attendanceRules.emptyTerm === "floor"
      ? `Under ${isDhvsuAttendance(config.attendance_rules) ? "the DHVSU rules" : "this class's rules"}, every student gets the lowest attendance grade (${floorValue}) for it, which lowers their term grade by up to ${floorCost} pts.`
      : attendanceRules.emptyTerm === "full"
        ? "This class's rules give every student full attendance credit for it."
        : `This class's rules leave attendance out of it; the other criteria fill its ${attendanceWeight}% weight.`;

  // A criterion (or Major Exam) with weight but no items in a term counts
  // as 0 under the DHVSU rule -- call it out so lower grades aren't a
  // mystery.
  const emptyCriteria = shownPeriods.flatMap((p) => {
    const missing: { period: Period; label: string; weight: number }[] = [];
    for (const slot of CLASS_STANDING_SLOTS) {
      const weight = Number(config[slot.weightField]) || 0;
      if (weight > 0 && !assessments.some((a) => a.category === slot.key && a.period === p)) {
        missing.push({ period: p, label: criterionLabel(config, slot.key), weight });
      }
    }
    const majorWeight = Number(config.weight_major_exam) || 0;
    if (majorWeight > 0 && !majorExams.some((e) => e.period === p)) {
      missing.push({ period: p, label: "Major Exam", weight: majorWeight });
    }
    return missing;
  });

  // Stat cards follow the dropdown: the term grade, or the final rating.
  const gradedFinals = students
    .map((s) => {
      const g = finalGradeByStudent.get(s.id);
      return view === "all" ? g?.final : g?.[view];
    })
    .filter((v): v is number => v != null);
  const averageFinal =
    gradedFinals.length > 0 ? gradedFinals.reduce((a, b) => a + b, 0) / gradedFinals.length : null;
  const tierCounts = { good: 0, warning: 0, critical: 0 };
  for (const final of gradedFinals) tierCounts[tierFor(final / 100)] += 1;
  const ungradedCount = students.length - gradedFinals.length;
  const shownGrade = (id: string) => {
    const g = finalGradeByStudent.get(id);
    return (view === "all" ? g?.final : g?.[view]) ?? null;
  };
  // The KPI cards drive the table: a distribution band or "Ungraded"
  // filters it, "Class average" sorts it best-first, "Students" resets.
  const visibleStudents = (() => {
    let list = students;
    if (tableFilter === "ungraded") list = list.filter((s) => shownGrade(s.id) == null);
    else if (tableFilter) {
      list = list.filter((s) => {
        const g = shownGrade(s.id);
        return g != null && tierFor(g / 100) === tableFilter;
      });
    }
    if (sortByGrade) {
      list = [...list].sort((a, b) => (shownGrade(b.id) ?? -1) - (shownGrade(a.id) ?? -1));
    }
    return list;
  })();
  function showInTable(filter: typeof tableFilter, sort = false) {
    setTableFilter(filter);
    setSortByGrade(sort);
    setTableOpen(true);
    requestAnimationFrame(() =>
      document.getElementById("overview-table")?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }
  const TIER_LABEL = { good: "≥ 90%", warning: "75–89%", critical: "< 75%" } as const;
  // Per-student "Release" column: only in a single-term view, and only
  // until that term is released to the whole class.
  const showReleaseCol = view !== "all" && !classRelease(view);
  const totalCols =
    1 + // student
    quizzes.length +
    written.length +
    labs.length +
    recitations.length +
    others.length +
    shownExams.length +
    attendancePeriods.length +
    shownPeriods.length + // adjustments
    shownPeriods.length + // per-period grade
    (view === "all" ? 1 : 0) + // final rating
    2 + // equivalent + remarks
    (showReleaseCol ? 1 : 0);

  const seenListRelease = seenListFor ? classRelease(seenListFor) : undefined;

  return (
    <div className="mt-6">
      {seenListFor && seenListRelease && (
        <ReleaseSeenDialog
          title={`Who has seen their ${PERIOD_LABEL[seenListFor]}${
            seenListFor === periods[periods.length - 1] ? " and final" : ""
          } grade`}
          students={students}
          seen={seenListRelease.seen}
          onClose={closeSeenList}
        />
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Students"
          icon={<TileIcon path={ICON_STUDENTS} tone="gold" />}
          figure={{ kind: "number", value: students.length }}
          onClick={() => showInTable(null)}
          active={tableFilter === null && !sortByGrade}
        />
        <StatCard
          label="Class average"
          icon={<TileIcon path={ICON_TREND} tone="success" />}
          figure={{
            kind: "ring",
            rate: averageFinal == null ? null : averageFinal / 100,
            caption: "Click to rank students by grade",
          }}
          onClick={() => showInTable(null, !sortByGrade || tableFilter !== null)}
          active={sortByGrade && tableFilter === null}
        />
        <StatCard
          label="Grade distribution"
          icon={<TileIcon path={ICON_BARS} tone="warning" />}
          figure={{
            kind: "breakdown",
            segments: (
              [
                ["success", "good"],
                ["warning", "warning"],
                ["danger", "critical"],
              ] as const
            ).map(([tone, tier]) => ({
              tone,
              count: tierCounts[tier],
              label: TIER_LABEL[tier],
              active: tableFilter === tier,
              onSelect: () => showInTable(tableFilter === tier ? null : tier, true),
            })),
          }}
        />
        <StatCard
          label="Ungraded"
          icon={<TileIcon path={ICON_ALERT} tone="danger" />}
          figure={{ kind: "number", value: ungradedCount, danger: ungradedCount > 0 }}
          onClick={() => showInTable(tableFilter === "ungraded" ? null : "ungraded")}
          active={tableFilter === "ungraded"}
        />
      </div>

      <div className="mb-4 mt-6 flex flex-wrap items-center justify-between gap-3">
        <MenuSelect
          label="Show"
          value={view}
          onChange={setView}
          options={[
            ...periods.map((p) => ({ value: p as Period | "all", label: PERIOD_LABEL[p] })),
            { value: "all", label: `${config.use_prelims ? "All terms" : "Both terms"} + final rating` },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          {periods.map((p) => {
            const release = classRelease(p);
            const individually = releases.filter((r) => r.period === p && r.student_id).length;
            return release ? (
              <span
                key={p}
                className="flex h-8 items-center gap-2 rounded-lg bg-navy px-3 text-sm font-medium text-card"
                title={`Released ${new Date(release.released_at).toLocaleString()}`}
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-card text-slate" aria-hidden="true">
                  <svg width="9" height="9" viewBox="0 0 16 16" fill="none">
                    <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                {PERIOD_LABEL[p]}{p === periods[periods.length - 1] ? " + final grade" : ""} released
                <span className="text-xs font-normal text-card/70">
                  ·{" "}
                  <button
                    type="button"
                    onClick={() => setSeenListFor(p)}
                    title="See which students have opened their grade"
                    className="underline decoration-card/40 underline-offset-2 hover:text-card"
                  >
                    {release.seenCount}/{students.length} seen
                  </button>
                  {withEmail > 0 && ` · ${release.emailedCount}/${withEmail} emailed`}
                </span>
                {release.emailedCount < withEmail && (
                  <button
                    type="button"
                    disabled={emailing !== null}
                    onClick={() => emailRelease(release)}
                    title="Email students with an email on file who haven't been told yet"
                    className="text-xs text-card/80 underline underline-offset-2 hover:text-card disabled:opacity-50"
                  >
                    {emailing === release.id ? "Emailing..." : "Email"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => unreleaseTerm(release)}
                  className="text-xs text-card/80 underline underline-offset-2 hover:text-card"
                >
                  Undo
                </button>
              </span>
            ) : (
              <Button
                key={p}
                size="sm"
                className="h-8"
                disabled={releasing !== null}
                onClick={() => releaseTerm(p)}
              >
                {releasing === p
                  ? "Releasing..."
                  : `Release ${PERIOD_LABEL[p]}${p === periods[periods.length - 1] ? " + final" : ""} grades`}
                {individually > 0 && (
                  <span className="font-normal text-card/70">
                    {" "}
                    · {individually} released individually
                  </span>
                )}
              </Button>
            );
          })}
        {config.use_prelims || !isDhvsuAttendance(config.attendance_rules) ? (
          <span
            title={
              config.use_prelims
                ? "DHVSU export only supports Midterm/Finals classes. Turn off Prelims in Setup to export."
                : "DHVSU export needs the DHVSU attendance rules. This class uses custom rules (Setup → Attendance rules)."
            }
            className="flex h-8 cursor-not-allowed items-center gap-1 rounded-lg border border-line px-3 text-xs font-medium text-ink/40"
          >
            Export Class Record (.xlsx)
          </span>
        ) : (
          <Button
            href={`/api/export/dhvsu-class-record/${classSlug}`}
            external
            size="sm"
            className="h-8"
          >
            <DownloadIcon />
            Export Class Record (.xlsx)
          </Button>
        )}
        </div>
      </div>
      {attendanceGaps.length > 0 && (
        <AttendanceGapNotice
          gaps={attendanceGaps}
          effect={gapEffect}
          attendanceHref={`/attendance/${classSlug}`}
          onOpenSetup={() => setGradebookTab("setup")}
        />
      )}
      {emptyCriteria.length > 0 && (
        <EmptyCriteriaNotice
          terms={shownPeriods
            .filter((p) => emptyCriteria.some((e) => e.period === p))
            .map((p) => ({
              period: p,
              label: PERIOD_LABEL[p],
              items: emptyCriteria.filter((e) => e.period === p),
            }))}
        />
      )}
      <CollapsibleSection
        id="overview-table"
        title="Overview"
        subtitle={
          tableFilter || sortByGrade
            ? `${visibleStudents.length} of ${students.length} students${
                tableFilter === "ungraded" ? " · ungraded" : tableFilter ? ` · ${TIER_LABEL[tableFilter]}` : ""
              }${sortByGrade ? " · highest grade first" : ""}`
            : `${students.length} students`
        }
        open={tableOpen}
        onToggle={toggleTable}
        actions={
          tableFilter || sortByGrade ? (
            <button
              type="button"
              onClick={() => showInTable(null)}
              className="text-sm text-muted underline underline-offset-2 hover:text-ink"
            >
              Show all
            </button>
          ) : undefined
        }
      >
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell className="sticky left-0 z-[1] bg-[color-mix(in_srgb,var(--color-slate-light)_70%,var(--color-card))] align-bottom">Student</TableHeaderCell>
              {quizzes.map((a) => (
                <TableHeaderCell key={a.id} align="center" className={ITEM_HEADER}>
                  {a.title}
                  <span className="block font-sans text-[11px] font-normal text-muted">
                    {criterionLabel(config, "quiz")} / {a.max_score}
                  </span>
                </TableHeaderCell>
              ))}
              {written.map((a) => (
                <TableHeaderCell key={a.id} align="center" className={ITEM_HEADER}>
                  {a.title}
                  <span className="block font-sans text-[11px] font-normal text-muted">
                    {criterionLabel(config, "written")} / {a.max_score}
                  </span>
                </TableHeaderCell>
              ))}
              {labs.map((a) => (
                <TableHeaderCell key={a.id} align="center" className={ITEM_HEADER}>
                  {a.title}
                  <span className="block font-sans text-[11px] font-normal text-muted">
                    {criterionLabel(config, "laboratory")} / {a.max_score}
                  </span>
                </TableHeaderCell>
              ))}
              {recitations.map((a) => (
                <TableHeaderCell key={a.id} align="center" className={ITEM_HEADER}>
                  {a.title}
                  <span className="block font-sans text-[11px] font-normal text-muted">
                    {criterionLabel(config, "recitation")} / {a.max_score}
                  </span>
                </TableHeaderCell>
              ))}
              {others.map((a) => (
                <TableHeaderCell key={a.id} align="center" className={ITEM_HEADER}>
                  {a.title}
                  <span className="block font-sans text-[11px] font-normal text-muted">
                    {criterionLabel(config, "other")} / {a.max_score}
                  </span>
                </TableHeaderCell>
              ))}
              {shownExams.map((exam) => (
                <TableHeaderCell key={exam.id} align="center" className={ITEM_HEADER}>
                  {exam.kind === "laboratory" ? "Lab exam" : "Major exam"}
                  <span className="block font-sans text-[11px] font-normal text-muted">
                    {PERIOD_LABEL[exam.period]} / {exam.max_score}
                  </span>
                </TableHeaderCell>
              ))}
              {attendancePeriods.map((p) => (
                <TableHeaderCell key={`att-${p}`} align="center" className={ITEM_HEADER}>
                  Attendance
                  <span className="block font-sans text-[11px] font-normal text-muted">
                    {PERIOD_LABEL[p]} · {attendanceWeight}%
                  </span>
                </TableHeaderCell>
              ))}
              {shownPeriods.map((p) => (
                <TableHeaderCell key={`adj-${p}`} align="center" className={ITEM_HEADER}>
                  Adjustments
                  <span className="block font-sans text-[11px] font-normal text-muted">
                    {PERIOD_LABEL[p]} · +
                  </span>
                </TableHeaderCell>
              ))}
              {shownPeriods.map((p) => (
                <TableHeaderCell key={p} align="center" className={ITEM_HEADER}>
                  {PERIOD_LABEL[p]}
                  <span className="block font-sans text-[11px] font-normal text-muted">grade / 100</span>
                </TableHeaderCell>
              ))}
              {view === "all" && (
                <TableHeaderCell align="center" className={`${ITEM_HEADER} font-semibold`}>
                  Final rating
                  <span className="block font-sans text-[11px] font-normal text-muted">
                    {periods.map((p) => `${PERIOD_LABEL[p]} ${Number(config[`${p}_weight`]) || 0}%`).join(" + ")}
                  </span>
                </TableHeaderCell>
              )}
              <TableHeaderCell align="center" className={ITEM_HEADER}>
                Equivalent
              </TableHeaderCell>
              <TableHeaderCell align="center" className={ITEM_HEADER}>
                Remarks
              </TableHeaderCell>
              {showReleaseCol && (
                <TableHeaderCell align="center" className={ITEM_HEADER}>
                  Release
                </TableHeaderCell>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {visibleStudents.map((s) => {
              const grade = finalGradeByStudent.get(s.id);
              // The selected term's own equivalent, or the final one.
              const shownEquivalent = view === "all" ? grade?.equivalent : grade?.termEquivalents[view];
              return (
                <TableRow key={s.id} striped>
                  <TableCell className="sticky left-0 z-[1] whitespace-nowrap border-r border-line bg-card">{s.name}</TableCell>
                  {quizzes.map((a) => {
                    const score = assessmentScoreByKey.get(`${a.id}_${s.id}`)?.score;
                    return (
                      <Cell key={a.id}>{score != null ? `${score}/${a.max_score}` : null}</Cell>
                    );
                  })}
                  {written.map((a) => {
                    const score = assessmentScoreByKey.get(`${a.id}_${s.id}`)?.score;
                    return (
                      <Cell key={a.id}>{score != null ? `${score}/${a.max_score}` : null}</Cell>
                    );
                  })}
                  {labs.map((a) => {
                    const score = assessmentScoreByKey.get(`${a.id}_${s.id}`)?.score;
                    return (
                      <Cell key={a.id}>{score != null ? `${score}/${a.max_score}` : null}</Cell>
                    );
                  })}
                  {recitations.map((a) => {
                    const score = assessmentScoreByKey.get(`${a.id}_${s.id}`)?.score;
                    return (
                      <Cell key={a.id}>{score != null ? `${score}/${a.max_score}` : null}</Cell>
                    );
                  })}
                  {others.map((a) => {
                    const score = assessmentScoreByKey.get(`${a.id}_${s.id}`)?.score;
                    return (
                      <Cell key={a.id}>{score != null ? `${score}/${a.max_score}` : null}</Cell>
                    );
                  })}
                  {shownExams.map((exam) => {
                    const score = majorExamScoreByKey.get(`${exam.id}_${s.id}`)?.score;
                    return (
                      <Cell key={exam.id}>{score != null ? `${score}/${exam.max_score}` : null}</Cell>
                    );
                  })}
                  {attendancePeriods.map((p) => {
                    const term = grade?.terms[p];
                    return (
                      <Cell key={`att-${p}`}>
                        {term ? (
                          <>
                            {term.attendanceExcluded ? "—" : term.attendance.toFixed(2)}
                            <span className="block text-[11px] text-muted">
                              {term.attendanceMax > 0
                                ? `${term.attendancePoints}/${term.attendanceMax} pts`
                                : term.attendanceExcluded
                                  ? "no class dates · not counted"
                                  : "no class dates"}
                            </span>
                          </>
                        ) : null}
                      </Cell>
                    );
                  })}
                  {shownPeriods.map((p) => {
                    const key = `${s.id}_${p}`;
                    return (
                      <TableCell key={`adj-${p}`} align="center" className="px-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={adjText[key] ?? ""}
                          onChange={(e) => setAdjText((prev) => ({ ...prev, [key]: e.target.value }))}
                          onBlur={() => saveAdjustment(s.id, p)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                          }}
                          placeholder="+"
                          aria-label={`${PERIOD_LABEL[p]} adjustment for ${s.name}`}
                          className="h-8 w-16 rounded-lg border border-line bg-card px-2 text-center font-mono text-sm text-ink placeholder:text-ink/25 focus:border-navy focus:outline-none"
                        />
                      </TableCell>
                    );
                  })}
                  {shownPeriods.map((p) => {
                    const termGrade = grade?.[p];
                    const termEq = grade?.termEquivalents[p];
                    return (
                      <TableCell
                        key={p}
                        align="center"
                        tabular
                        className={`whitespace-nowrap px-2 ${view === "all" ? "" : "font-semibold"}`}
                      >
                        {termGrade != null ? termGrade.toFixed(2) : <span className="text-ink/20">—</span>}
                        {/* In the all-terms view each term's own equivalent sits under its grade. */}
                        {view === "all" && termEq != null && (
                          <span className="block text-[11px] text-muted">{formatEquivalent(termEq)}</span>
                        )}
                      </TableCell>
                    );
                  })}
                  {view === "all" && (
                    <TableCell align="center" tabular className="whitespace-nowrap px-2 font-semibold text-ink">
                      {grade?.final ?? <span className="font-normal text-ink/20">—</span>}
                    </TableCell>
                  )}
                  <TableCell align="center" tabular className="whitespace-nowrap px-2 font-semibold text-ink">
                    {shownEquivalent != null ? formatEquivalent(shownEquivalent) : <span className="font-normal text-ink/20">—</span>}
                  </TableCell>
                  <TableCell
                    align="center"
                    className={`whitespace-nowrap px-2 text-sm font-medium ${shownEquivalent != null ? TIER_TEXT[remarksTier(shownEquivalent)] : ""}`}
                  >
                    {shownEquivalent != null ? gradeDescriptive(shownEquivalent) : <span className="text-ink/20">—</span>}
                  </TableCell>
                  {showReleaseCol && (
                    <TableCell align="center" className="whitespace-nowrap px-2">
                      {(() => {
                        const own = studentRelease(s.id, view);
                        if (own) {
                          return (
                            <span
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink"
                              title={`Released ${new Date(own.released_at).toLocaleString()}${own.seenCount ? " · seen" : ""}${own.emailedCount ? " · emailed" : ""}`}
                            >
                              <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-navy text-card" aria-hidden="true">
                                <svg width="8" height="8" viewBox="0 0 16 16" fill="none">
                                  <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              </span>
                              Released{own.seenCount ? " · seen" : ""}
                              <button
                                type="button"
                                onClick={() => unreleaseStudent(own, s)}
                                className="text-muted underline underline-offset-2 hover:text-ink"
                              >
                                Undo
                              </button>
                            </span>
                          );
                        }
                        return (
                          <Button
                            size="sm"
                            disabled={releasingStudent !== null || grade?.[view] == null}
                            onClick={() => releaseToStudent(s, view)}
                          >
                            {releasingStudent === s.id ? "Releasing..." : "Release"}
                          </Button>
                        );
                      })()}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
            {students.length > 0 && visibleStudents.length === 0 && (
              <TableRow>
                <TableCell colSpan={totalCols} className="py-4 text-muted">
                  No students in this group.
                </TableCell>
              </TableRow>
            )}
            {students.length === 0 && (
              <TableRow>
                <TableCell colSpan={totalCols} className="py-4">
                  No students in this class yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {!hasAnyColumns && (
          <EmptyState
            compact
            message="No quizzes, activities, recitations, or major exams recorded yet."
          />
        )}
      </CollapsibleSection>
    </div>
  );
}
