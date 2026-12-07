import { NextRequest, NextResponse } from "next/server";
import { sessionLiveCutoff } from "@/lib/session-window";
import { isValidRoomCode } from "@/lib/room-code";
import { createAdminClient } from "@/lib/supabase/admin";
import { bindDeviceIfUnset, checkDeviceLock, rebindDevice } from "@/lib/student-device-lock";
import { findEnrollments } from "@/lib/student-lookup";
import { buildRecordCardData, fetchClassGradingData } from "@/lib/record-card-data";
import { computeDhvsuGrades, gradeDescriptive } from "@/lib/dhvsu-grade";
import { releasedGrade } from "@/lib/grade-release";
import { finalsNeeded } from "@/lib/grade-what-if";
import { CLASS_STANDING_SLOTS, criterionLabel, type CriterionKey } from "@/lib/grading-criteria";
import type {
  Assessment,
  AssessmentCategory,
  Assignment,
  ClassRow,
  Exam,
  ExamAttempt,
  GradingConfig,
  Student,
  Submission,
  VideoLecture,
  GradeRelease,
  Period,
} from "@/lib/types";

const SUBMISSIONS_BUCKET = "submissions";
const LECTURES_BUCKET = "lecture-videos";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const code = body?.code;
  const deviceId = typeof body?.deviceId === "string" && body.deviceId ? body.deviceId : null;
  const confirmDeviceSwitch = body?.confirmDeviceSwitch === true;
  // The 6-digit code on the teacher's screen, for a session that asks for
  // one (sessions.require_room_code, lib/room-code.ts).
  const roomCode = typeof body?.roomCode === "string" ? body.roomCode : null;

  if (!code || typeof code !== "string") {
    return NextResponse.json({ error: "Missing code." }, { status: 400 });
  }

  const supabase = createAdminClient();

  // A per-class code is one row; a student number is every subject the
  // student is enrolled in, across teachers (lib/student-lookup.ts).
  const enrollments = await findEnrollments(supabase, code);

  if (!enrollments.length) {
    return NextResponse.json(
      { error: "That code doesn't match any student." },
      { status: 404 },
    );
  }

  const { data: classRows } = await supabase
    .from("classes")
    .select("id, name, subject, program_type, archived, teacher_id, zoom_join_url")
    .in("id", enrollments.map((e) => e.class_id));
  const classById = new Map(
    ((classRows as Pick<ClassRow, "id" | "name" | "subject" | "program_type" | "archived" | "teacher_id" | "zoom_join_url">[] | null) ?? []).map(
      (c) => [c.id, c],
    ),
  );
  const enrolled = enrollments.filter((e) => classById.has(e.class_id));
  if (!enrolled.length) {
    return NextResponse.json({ error: "Class not found." }, { status: 404 });
  }

  // Folds the old standalone /checkin flow into this one visit: if the
  // teacher has a session open for this class right now, viewing this
  // profile also marks the student present for it -- no separate check-in
  // page needed. With a student number, that's every one of the student's
  // classes with a session open (normally just the one they're sitting in).
  // "No server-computed date" on purpose -- this route runs in UTC while the
  // school is UTC+8, so matching against a server-computed "today" would
  // misidentify the date for hours around midnight. Gate on session
  // existence instead, and use the session's own teacher-set date.
  const { data: openSessionRows } = await supabase
    .from("sessions")
    .select("id, class_id, date, opened_at, token, require_room_code")
    .in("class_id", enrolled.map((e) => e.class_id))
    .is("closed_at", null)
    // A session nobody ended is not "right now" (lib/session-window.ts).
    .gte("opened_at", sessionLiveCutoff())
    .order("opened_at", { ascending: false });
  type OpenSession = { class_id: string; date: string; token: string; require_room_code: boolean };
  const openSessionByClass = new Map<string, OpenSession>();
  for (const row of (openSessionRows as OpenSession[] | null) ?? []) {
    if (!openSessionByClass.has(row.class_id)) openSessionByClass.set(row.class_id, row);
  }

  // Which subject to show: the one asked for, else one with a session open
  // right now, else a current (not archived) class, newest enrollment first.
  const requestedClassId = typeof body?.classId === "string" ? body.classId : null;
  const student =
    enrolled.find((e) => e.class_id === requestedClassId) ??
    enrolled.find((e) => openSessionByClass.has(e.class_id)) ??
    enrolled.find((e) => !classById.get(e.class_id)!.archived) ??
    enrolled[0];
  const classRow = classById.get(student.class_id)!;

  const lock = await checkDeviceLock(supabase, student, deviceId, confirmDeviceSwitch);
  if (!lock.ok) {
    return NextResponse.json(
      { error: lock.error, needsConfirmation: !!lock.needsConfirmation },
      { status: 403 },
    );
  }
  // Every row is the same student, so the device goes on all of them --
  // otherwise opening another subject would ask "is this you?" again.
  for (const row of enrolled) {
    if (confirmDeviceSwitch) await rebindDevice(supabase, row, deviceId);
    else await bindDeviceIfUnset(supabase, row, deviceId);
  }

  // A duplicate insert (already checked in, or double-submitted) hits the
  // attendance table's unique constraint and is treated as success, not an
  // error.
  let justCheckedIn = false;
  const checkedInClassNames: string[] = [];
  // Sessions that want the room code and didn't get a valid one: the
  // student is told to enter the code from the teacher's screen. Someone
  // already marked (say, scanned by the teacher) isn't asked.
  const roomCodeNeeded: { classId: string; className: string }[] = [];
  let roomCodeRejected = false;
  for (const row of enrolled) {
    const openSession = openSessionByClass.get(row.class_id);
    if (!openSession) continue;
    if (openSession.require_room_code && !(await isValidRoomCode(openSession.token, roomCode))) {
      const { data: existing } = await supabase
        .from("attendance")
        .select("id")
        .eq("class_id", openSession.class_id)
        .eq("student_id", row.id)
        .eq("date", openSession.date)
        .maybeSingle();
      if (existing) {
        checkedInClassNames.push(classById.get(row.class_id)!.name);
        if (row.id === student.id) justCheckedIn = true;
      } else {
        roomCodeNeeded.push({ classId: row.class_id, className: classById.get(row.class_id)!.name });
        if (roomCode) roomCodeRejected = true;
      }
      continue;
    }
    const { error: attendanceError } = await supabase.from("attendance").insert({
      class_id: openSession.class_id,
      student_id: row.id,
      date: openSession.date,
      method: "self",
      status: "present",
    });
    if (!attendanceError || attendanceError.code === "23505") {
      checkedInClassNames.push(classById.get(row.class_id)!.name);
      if (row.id === student.id) justCheckedIn = true;
    }
  }

  // Teacher names for the subject picker, when there's more than one.
  const teacherIds = [...new Set(enrolled.map((e) => classById.get(e.class_id)!.teacher_id))];
  const { data: teacherRows } =
    enrolled.length > 1
      ? await supabase.from("teachers").select("id, full_name").in("id", teacherIds)
      : { data: [] as { id: string; full_name: string | null }[] };
  const teacherName = new Map(
    ((teacherRows as { id: string; full_name: string | null }[] | null) ?? []).map((t) => [t.id, t.full_name]),
  );
  const subjects = enrolled
    .map((e) => {
      const c = classById.get(e.class_id)!;
      return {
        classId: c.id,
        className: c.name,
        subject: c.subject,
        teacherName: teacherName.get(c.teacher_id) ?? null,
        archived: c.archived,
      };
    })
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.className.localeCompare(b.className));

  // Carried over from the old standalone /checkin confirmation screen, now
  // that this route covers both jobs.
  const { data: announcementRows } = await supabase
    .from("announcements")
    .select("id, title, body, created_at")
    .eq("class_id", student.class_id)
    .order("created_at", { ascending: false })
    .limit(5);

  const classData = await fetchClassGradingData(supabase, student.class_id);
  const recordData = buildRecordCardData(student as Student, classData);
  // Same DHVSU computation as the gradebook and the class record export --
  // but a term's grade only reaches the student once the teacher has
  // released it, and the final rating once the last term (Finals) is released.
  const computed = computeDhvsuGrades(classData, [student], classRow.program_type).get(student.id)!;
  // The class-wide releases plus any released to this student alone.
  const { data: releaseRows } = await supabase
    .from("grade_releases")
    .select("*")
    .eq("class_id", student.class_id)
    .or(`student_id.is.null,student_id.eq.${student.id}`);
  const releases = (releaseRows as GradeRelease[] | null) ?? [];
  const released = new Set(releases.map((r) => r.period));
  const termPeriods: Period[] = classData.config?.use_prelims ? ["prelim", "midterm", "finals"] : ["midterm", "finals"];
  const finalGrade = releasedGrade(computed, termPeriods, released);
  // "What do I need on Finals?" -- from released term grades only.
  const config = classData.config as GradingConfig | null;
  const whatIf = config
    ? finalsNeeded({
        usePrelims: !!config.use_prelims,
        weights: {
          prelim: Number(config.prelim_weight) || 0,
          midterm: Number(config.midterm_weight) || 0,
          finals: Number(config.finals_weight) || 0,
        },
        released: { prelim: finalGrade.prelim, midterm: finalGrade.midterm, finals: finalGrade.finals },
      })
    : null;

  // One-time "your grade is out" notice per released term.
  const { data: viewRows } = releases.length
    ? await supabase
        .from("grade_release_views")
        .select("release_id")
        .eq("student_id", student.id)
        .in("release_id", releases.map((r) => r.id))
    : { data: [] as { release_id: string }[] };
  const seenReleaseIds = new Set(((viewRows as { release_id: string }[] | null) ?? []).map((v) => v.release_id));
  // One notice per term, even when the term was released to this student
  // first and to the whole class later: it's new only if neither was seen,
  // and opening it marks both seen.
  const gradeNotices = termPeriods
    .filter((p) => released.has(p) && computed[p] != null)
    .map((p) => {
      const forTerm = releases
        .filter((r) => r.period === p)
        .sort((a, b) => a.released_at.localeCompare(b.released_at));
      const equivalent = computed.termEquivalents[p] ?? null;
      return {
        period: p,
        grade: computed[p] as number,
        equivalent,
        descriptive: equivalent != null ? gradeDescriptive(equivalent) : null,
        releasedAt: forTerm[0].released_at,
        isNew: !forTerm.some((r) => seenReleaseIds.has(r.id)),
        releaseIds: forTerm.map((r) => r.id),
      };
    });

  const attended = recordData.attendanceEntries.filter(
    (e) => e.status === "present" || e.status === "late",
  ).length;
  const attendancePercent =
    recordData.attendanceEntries.length > 0
      ? (attended / recordData.attendanceEntries.length) * 100
      : null;

  const scoreByAssessment = new Map(
    classData.assessmentScores
      .filter((s) => s.student_id === student.id)
      .map((s) => [s.assessment_id, s]),
  );
  function assessmentEntries(category: AssessmentCategory) {
    return classData.assessments
      .filter((a: Assessment) => a.category === category)
      .map((a: Assessment) => ({
        title: a.title,
        date: a.date,
        period: a.period,
        score: scoreByAssessment.get(a.id)?.score ?? null,
        maxScore: a.max_score,
      }))
      .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  }
  const quizzes = assessmentEntries("quiz");
  const written = assessmentEntries("written");
  const laboratory = assessmentEntries("laboratory");
  const recitation = assessmentEntries("recitation");
  const other = assessmentEntries("other");
  const criteriaLabels = Object.fromEntries(
    CLASS_STANDING_SLOTS.map((s) => [s.key, criterionLabel(classData.config, s.key)]),
  ) as Record<CriterionKey, string>;

  const { data: excuseRows } = await supabase
    .from("absence_excuses")
    .select("date, status")
    .eq("student_id", student.id);

  const { data: lectures } = await supabase
    .from("video_lectures")
    .select("*")
    .eq("class_id", student.class_id)
    .eq("published", true)
    .order("created_at", { ascending: false });

  const videoLectures = await Promise.all(
    ((lectures as VideoLecture[] | null) ?? []).map(async (lecture) => {
      let signedUrl: string | null = null;
      if (lecture.storage_path) {
        const { data: signed } = await supabase.storage
          .from(LECTURES_BUCKET)
          .createSignedUrl(lecture.storage_path, 3600);
        signedUrl = signed?.signedUrl ?? null;
      }
      return {
        id: lecture.id,
        title: lecture.title,
        description: lecture.description,
        videoUrl: lecture.video_url,
        signedUrl,
      };
    }),
  );

  const { data: submissions } = await supabase
    .from("submissions")
    .select("*")
    .eq("student_id", student.id);

  const submissionList = (submissions as Submission[] | null) ?? [];
  const assignmentIds = submissionList.map((s) => s.assignment_id);
  const { data: assignmentRows } = assignmentIds.length
    ? await supabase.from("assignments").select("*").in("id", assignmentIds)
    : { data: [] as Assignment[] };
  const assignmentById = new Map(
    ((assignmentRows as Assignment[] | null) ?? []).map((a) => [a.id, a]),
  );

  const assignments = (
    await Promise.all(
      submissionList.map(async (submission) => {
        const assignment = assignmentById.get(submission.assignment_id);
        if (!assignment) return null;

        let fileSignedUrl: string | null = null;
        if (submission.file_path) {
          const { data: signed } = await supabase.storage
            .from(SUBMISSIONS_BUCKET)
            .createSignedUrl(submission.file_path, 3600);
          fileSignedUrl = signed?.signedUrl ?? null;
        }

        return {
          assignmentId: assignment.id,
          title: assignment.title,
          description: assignment.description,
          dueDate: assignment.due_date,
          maxScore: assignment.max_score,
          period: assignment.period,
          status: submission.status,
          score: submission.score,
          feedback: submission.feedback,
          fileName: submission.file_name,
          fileSignedUrl,
        };
      }),
    )
  )
    .filter((a): a is NonNullable<typeof a> => a !== null)
    .sort((a, b) => (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99"));

  const { data: examRows } = await supabase
    .from("exams")
    .select("*")
    .eq("class_id", student.class_id)
    .eq("published", true)
    .order("created_at", { ascending: false });

  const examList = (examRows as Exam[] | null) ?? [];
  const examIds = examList.map((e) => e.id);
  const { data: examAttemptRows } = examIds.length
    ? await supabase
        .from("exam_attempts")
        .select("*")
        .eq("student_id", student.id)
        .in("exam_id", examIds)
    : { data: [] as ExamAttempt[] };

  const attemptByExam = new Map(
    ((examAttemptRows as ExamAttempt[] | null) ?? []).map((a) => [a.exam_id, a]),
  );

  const exams = examList.map((exam) => {
    const attempt = attemptByExam.get(exam.id);
    const status = !attempt ? "not_started" : attempt.submitted_at ? "submitted" : "in_progress";
    const isNew = !!attempt && !attempt.needs_grading && attempt.score !== null && !attempt.score_seen_at;
    return {
      id: exam.id,
      title: exam.title,
      kind: exam.kind,
      period: exam.period,
      durationMinutes: exam.duration_minutes,
      availableFrom: exam.available_from,
      availableUntil: exam.available_until,
      status,
      score: attempt?.score ?? null,
      totalPoints: attempt?.total_points ?? null,
      isNew,
    };
  });

  const newlySeenAttemptIds = exams
    .filter((e) => e.isNew)
    .map((e) => attemptByExam.get(e.id)?.id)
    .filter((id): id is string => !!id);
  if (newlySeenAttemptIds.length) {
    await supabase
      .from("exam_attempts")
      .update({ score_seen_at: new Date().toISOString() })
      .in("id", newlySeenAttemptIds);
  }

  // Every release behind a shown notice, including a class-wide release of a
  // term this student already saw on their own, so Overview's "seen" counts.
  const newlySeenReleases = gradeNotices.flatMap((n) => n.releaseIds).filter((id) => !seenReleaseIds.has(id));
  if (newlySeenReleases.length) {
    await supabase
      .from("grade_release_views")
      .upsert(
        newlySeenReleases.map((release_id) => ({ release_id, student_id: student.id })),
        { onConflict: "release_id,student_id", ignoreDuplicates: true },
      );
  }

  return NextResponse.json({
    studentName: student.name,
    className: classRow.name,
    classId: classRow.id,
    // The class's Zoom link, for the Join Class button.
    zoomJoinUrl: classRow.zoom_join_url ?? null,
    subjects,
    // Every class the student was just checked in to (with a student
    // number, possibly not the one shown).
    checkedInClassNames,
    roomCodeNeeded,
    roomCodeRejected,
    email: (student as Student).email ?? null,
    justCheckedIn,
    announcements: announcementRows ?? [],
    usePrelims: (classData.config as GradingConfig | null)?.use_prelims ?? false,
    attendancePercent,
    attendanceEntries: recordData.attendanceEntries,
    finalGrade,
    whatIf,
    excuses: excuseRows ?? [],
    gradeNotices: gradeNotices.map((n) => ({
      period: n.period,
      grade: n.grade,
      equivalent: n.equivalent,
      descriptive: n.descriptive,
      releasedAt: n.releasedAt,
      isNew: n.isNew,
    })),
    videoLectures,
    assignments,
    quizzes,
    written,
    laboratory,
    recitation,
    other,
    criteriaLabels,
    exams,
  });
}
