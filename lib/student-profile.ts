import type { WhatIfTarget } from "./grade-what-if";
import type { AttendanceStatus, ExamKind, Period, SubmissionStatus } from "./types";

// Shared with the login page's Student tab, so both places that resolve a
// student by code agree on the response shape and where it's remembered.
export const STUDENT_CODE_KEY = "gains_student_code";

// sessionStorage (cleared when the browser/tab actually closes, unlike
// localStorage) marking a code as freshly confirmed by whoever is holding
// the device *right now* -- lets /student skip the "Welcome back, is this
// you?" prompt when the code was just entered a moment ago (e.g. redirected
// here straight from the login page's Student tab) while still requiring
// it for a code merely left over in localStorage from a previous, closed
// session on a shared device.
export const STUDENT_CODE_CONFIRMED_KEY = "gains_student_code_confirmed";

export type AttendanceEntry = { date: string; period: Period; status: AttendanceStatus };
export type FinalGrade = {
  prelim: number | null;
  midterm: number | null;
  finals: number | null;
  final: number | null;
  // DHVSU equivalent (1.0-5.0) of the final rating; optional so a cached
  // profile from before this field existed still renders.
  equivalent?: number | "FA" | null;
  termEquivalents?: Partial<Record<Period, number | "FA">>;
  // Terms the teacher has released; unreleased term grades come back null.
  released?: Period[];
};
// "Your Midterm grade is out" -- one per released term; isNew until the
// student has loaded the portal once after the release.
export type GradeNotice = {
  period: Period;
  grade: number;
  equivalent: number | "FA" | null;
  descriptive: string | null;
  releasedAt: string;
  isNew: boolean;
};

export type VideoLecture = {
  id: string;
  title: string;
  description: string | null;
  videoUrl: string | null;
  signedUrl: string | null;
};
export type AssignmentEntry = {
  assignmentId: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  maxScore: number;
  period: Period;
  status: SubmissionStatus;
  score: number | null;
  feedback: string | null;
  fileName: string | null;
  fileSignedUrl: string | null;
};
export type AssessmentEntry = {
  title: string;
  date: string | null;
  period: Period;
  score: number | null;
  maxScore: number;
};
export type ExamStatus = "not_started" | "in_progress" | "submitted";
export type ExamSummary = {
  id: string;
  title: string;
  kind: ExamKind;
  period: Period;
  durationMinutes: number | null;
  availableFrom: string | null;
  availableUntil: string | null;
  status: ExamStatus;
  score: number | null;
  totalPoints: number | null;
  isNew: boolean;
};
export type AnnouncementSummary = { id: string; title: string; body: string; created_at: string };

// One of the student's subjects, when their student number covers several
// (possibly from different teachers).
export type StudentSubject = {
  classId: string;
  className: string;
  subject: string | null;
  teacherName: string | null;
  archived: boolean;
};

export type StudentProfile = {
  studentName: string;
  className: string;
  // The subject this profile shows, and every subject the code covers --
  // optional so a cached profile from before student numbers still renders.
  classId?: string;
  // The class's Zoom link (migration 0050), for the Join Class button.
  zoomJoinUrl?: string | null;
  subjects?: StudentSubject[];
  // Every class this load just checked the student in to.
  checkedInClassNames?: string[];
  // Open sessions that ask for the room code on the teacher's screen and
  // haven't had a valid one yet (sessions.require_room_code).
  roomCodeNeeded?: { classId: string; className: string }[];
  // A room code was sent but wasn't the current one.
  roomCodeRejected?: boolean;
  // Where "your grade is posted" emails go (null = none set).
  email: string | null;
  // True when this profile load also just marked the student present --
  // the teacher had a self-checkin session open for their class right now.
  justCheckedIn: boolean;
  announcements: AnnouncementSummary[];
  usePrelims: boolean;
  attendancePercent: number | null;
  attendanceEntries: AttendanceEntry[];
  finalGrade: FinalGrade;
  // Finals grade needed per equivalent, once the earlier terms are released
  // and until Finals is (lib/grade-what-if.ts).
  whatIf?: WhatIfTarget[] | null;
  // Excuses the student sent for absences in this class (migration 0049).
  excuses?: { date: string; status: "pending" | "approved" | "rejected" }[];
  gradeNotices?: GradeNotice[];
  videoLectures: VideoLecture[];
  assignments: AssignmentEntry[];
  quizzes: AssessmentEntry[];
  written: AssessmentEntry[];
  laboratory: AssessmentEntry[];
  recitation: AssessmentEntry[];
  // Optional so a cached profile from before these existed still renders.
  other?: AssessmentEntry[];
  // Class Standing criterion names chosen in the teacher's Setup.
  criteriaLabels?: Record<"quiz" | "recitation" | "written" | "laboratory" | "other", string>;
  exams: ExamSummary[];
};
