import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Assessment,
  AssessmentScore,
  Assignment,
  Attendance,
  AttendanceStatus,
  GradeAdjustment,
  GradingConfig,
  MajorExam,
  MajorExamScore,
  ParticipationLog,
  Period,
  Student,
  Submission,
} from "@/lib/types";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

export type GridEntry = {
  date: string;
  period: Period;
  score: number | null;
  maxScore: number;
};

export type MajorExamData = {
  prelimScore: number | null;
  prelimMax: number | null;
  midtermScore: number | null;
  midtermMax: number | null;
  finalsScore: number | null;
  finalsMax: number | null;
  average: number | null;
  // The term's laboratory exam, when it has one (the fields above are the
  // written exam).
  lab: Partial<Record<Period, { score: number | null; max: number }>>;
};

export type AttendanceEntry = {
  date: string;
  period: Period;
  status: AttendanceStatus;
};

export type RecordCardStudentData = {
  student: Student;
  assignmentEntries: GridEntry[];
  recitationEntries: GridEntry[];
  quizEntries: GridEntry[];
  writtenEntries: GridEntry[];
  labEntries: GridEntry[];
  otherEntries: GridEntry[];
  majorExam: MajorExamData;
  attendanceEntries: AttendanceEntry[];
};

export type PeriodCutoffs = Pick<GradingConfig, "use_prelims" | "prelim_end_date" | "midterm_end_date">;

export function periodForDate(date: string, cutoffs: PeriodCutoffs): Period {
  if (cutoffs.use_prelims && cutoffs.prelim_end_date && date <= cutoffs.prelim_end_date) {
    return "prelim";
  }
  if (!cutoffs.midterm_end_date) return cutoffs.use_prelims ? "prelim" : "midterm";
  return date <= cutoffs.midterm_end_date ? "midterm" : "finals";
}

// Fetches everything needed to build a Record Card for every student in a
// class, in one round of class-scoped queries (no per-student re-querying —
// important for classes with 50+ students).
export async function fetchClassGradingData(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>,
  classId: string,
) {
  const [
    { data: config },
    { data: assignmentLinks },
    { data: assessments },
    { data: majorExams },
    { data: recitationLogs },
    { data: attendance },
    { data: adjustments },
  ] = await Promise.all([
    supabase.from("grading_configs").select("*").eq("class_id", classId).single(),
    supabase.from("assignment_classes").select("assignment_id").eq("class_id", classId),
    supabase
      .from("assessments")
      .select("*")
      .eq("class_id", classId)
      .order("date", { ascending: true }),
    supabase.from("major_exams").select("*").eq("class_id", classId),
    fetchAllRows((f, t) =>
      supabase
        .from("participation_logs")
        .select("*")
        .eq("class_id", classId)
        .eq("type", "recitation")
        .order("date", { ascending: true })
        .order("id")
        .range(f, t),
    ),
    fetchAllRows((f, t) => supabase.from("attendance").select("*").eq("class_id", classId).order("id").range(f, t)),
    supabase.from("grade_adjustments").select("*").eq("class_id", classId),
  ]);

  // Assignments can now be shared across multiple classes (assignment_classes
  // is the join), so the class's assignment list is resolved in two steps
  // instead of a direct .eq("class_id", classId).
  const linkedAssignmentIds = (assignmentLinks as { assignment_id: string }[] | null)?.map(
    (l) => l.assignment_id,
  ) ?? [];
  const { data: assignments } = linkedAssignmentIds.length
    ? await supabase
        .from("assignments")
        .select("*")
        .in("id", linkedAssignmentIds)
        .order("due_date", { ascending: true })
    : { data: [] as Assignment[] };

  const assignmentList = (assignments as Assignment[] | null) ?? [];
  const assignmentIds = assignmentList.map((a) => a.id);
  const { data: submissions } = assignmentIds.length
    ? await fetchAllRows((f, t) => supabase.from("submissions").select("*").in("assignment_id", assignmentIds).order("id").range(f, t))
    : { data: [] as Submission[] };

  const assessmentList = (assessments as Assessment[] | null) ?? [];
  const assessmentIds = assessmentList.map((a) => a.id);
  const { data: assessmentScores } = assessmentIds.length
    ? await fetchAllRows((f, t) => supabase.from("assessment_scores").select("*").in("assessment_id", assessmentIds).order("id").range(f, t))
    : { data: [] as AssessmentScore[] };

  const majorExamList = (majorExams as MajorExam[] | null) ?? [];
  const majorExamIds = majorExamList.map((e) => e.id);
  const { data: majorExamScores } = majorExamIds.length
    ? await fetchAllRows((f, t) => supabase.from("major_exam_scores").select("*").in("major_exam_id", majorExamIds).order("id").range(f, t))
    : { data: [] as MajorExamScore[] };

  return {
    config: config as GradingConfig | null,
    assignments: assignmentList,
    submissions: (submissions as Submission[] | null) ?? [],
    assessments: assessmentList,
    assessmentScores: (assessmentScores as AssessmentScore[] | null) ?? [],
    majorExams: majorExamList,
    majorExamScores: (majorExamScores as MajorExamScore[] | null) ?? [],
    recitationLogs: (recitationLogs as ParticipationLog[] | null) ?? [],
    attendance: (attendance as Attendance[] | null) ?? [],
    adjustments: (adjustments as GradeAdjustment[] | null) ?? [],
  };
}

export type ClassGradingData = Awaited<ReturnType<typeof fetchClassGradingData>>;

// Pure — builds one student's Record Card data from already-fetched,
// class-wide grading data. No DB access, so it's cheap to call in a loop
// for every student in a class.
export function buildRecordCardData(
  student: Student,
  classData: ClassGradingData,
): RecordCardStudentData {
  const cutoffs: PeriodCutoffs = classData.config ?? {
    use_prelims: false,
    prelim_end_date: null,
    midterm_end_date: null,
  };

  const submissionByAssignment = new Map(
    classData.submissions
      .filter((s) => s.student_id === student.id)
      .map((s) => [s.assignment_id, s]),
  );
  const assignmentEntries: GridEntry[] = classData.assignments.map((a) => ({
    date: a.due_date ?? a.created_at.slice(0, 10),
    period: a.period,
    score: submissionByAssignment.get(a.id)?.score ?? null,
    maxScore: a.max_score,
  }));

  const scoreByAssessment = new Map(
    classData.assessmentScores
      .filter((s) => s.student_id === student.id)
      .map((s) => [s.assessment_id, s]),
  );
  function entriesForCategory(category: Assessment["category"]): GridEntry[] {
    return classData.assessments
      .filter((a) => a.category === category)
      .map((a) => ({
        date: a.date ?? a.created_at.slice(0, 10),
        period: a.period,
        score: scoreByAssessment.get(a.id)?.score ?? null,
        maxScore: a.max_score,
      }));
  }

  const scoreByMajorExam = new Map(
    classData.majorExamScores
      .filter((s) => s.student_id === student.id)
      .map((s) => [s.major_exam_id, s]),
  );
  const writtenExams = classData.majorExams.filter((e) => (e.kind ?? "written") === "written");
  const prelimExam = writtenExams.find((e) => e.period === "prelim") ?? null;
  const midtermExam = writtenExams.find((e) => e.period === "midterm") ?? null;
  const finalsExam = writtenExams.find((e) => e.period === "finals") ?? null;
  const lab: MajorExamData["lab"] = {};
  for (const e of classData.majorExams) {
    if (e.kind !== "laboratory") continue;
    lab[e.period] = { score: scoreByMajorExam.get(e.id)?.score ?? null, max: e.max_score };
  }
  const prelimExamScore = prelimExam
    ? (scoreByMajorExam.get(prelimExam.id)?.score ?? null)
    : null;
  const midtermExamScore = midtermExam
    ? (scoreByMajorExam.get(midtermExam.id)?.score ?? null)
    : null;
  const finalsExamScore = finalsExam
    ? (scoreByMajorExam.get(finalsExam.id)?.score ?? null)
    : null;
  // Requires every period *in the class's active set* to be graded before
  // showing an average -- not just whichever major_exams rows happen to
  // exist yet, so a class that's only ever created (and graded) its Midterm
  // exam still shows a blank Average rather than a misleading solo score.
  const requiredExamScores = (
    cutoffs.use_prelims ? [prelimExamScore, midtermExamScore, finalsExamScore] : [midtermExamScore, finalsExamScore]
  );
  const majorExamAverage = requiredExamScores.every((score) => score != null)
    ? (requiredExamScores as number[]).reduce((sum, score) => sum + score, 0) /
      requiredExamScores.length
    : null;

  const statusByDateForStudent = new Map(
    classData.attendance
      .filter((a) => a.student_id === student.id)
      .map((a) => [a.date, a.status]),
  );
  const classSessionDates = Array.from(new Set(classData.attendance.map((a) => a.date))).sort();
  const attendanceEntries: AttendanceEntry[] = classSessionDates.map((date) => ({
    date,
    period: periodForDate(date, cutoffs),
    status: statusByDateForStudent.get(date) ?? "absent",
  }));

  // Gradebook recitation items only -- scanner taps aren't graded
  // (lib/dhvsu-grade.ts).
  const recitationEntries: GridEntry[] = entriesForCategory("recitation");

  return {
    student,
    assignmentEntries,
    recitationEntries,
    quizEntries: entriesForCategory("quiz"),
    writtenEntries: entriesForCategory("written"),
    labEntries: entriesForCategory("laboratory"),
    otherEntries: entriesForCategory("other"),
    majorExam: {
      prelimScore: prelimExamScore,
      prelimMax: prelimExam?.max_score ?? null,
      midtermScore: midtermExamScore,
      midtermMax: midtermExam?.max_score ?? null,
      finalsScore: finalsExamScore,
      finalsMax: finalsExam?.max_score ?? null,
      average: majorExamAverage,
      lab,
    },
    attendanceEntries,
  };
}
