import type { AttendanceRules } from "./attendance-rules";
import type { RecordCardLayout } from "./record-card-layout";

export type Teacher = {
  id: string;
  email: string;
  full_name: string | null;
  is_admin: boolean;
  card_school_name: string | null;
  card_campus_line: string | null;
  card_logo_path: string | null;
  card_logo_path_secondary: string | null;
  faculty_rank: string | null;
  default_use_prelims: boolean;
  // Monday summary email (migration 0049).
  weekly_digest?: boolean;
  created_at: string;
};

export type ClassRow = {
  id: string;
  teacher_id: string;
  name: string;
  slug: string;
  subject: string | null;
  archived: boolean;
  program_type: string | null;
  academic_year: string | null;
  semester: string | null;
  course_code: string | null;
  total_units: string | null;
  course_type: string | null;
  year_level: string | null;
  campus: string | null;
  college: string | null;
  department: string | null;
  program: string | null;
  session_schedule: string | null;
  // Zoom meeting for the class (migration 0050): join link, and the meeting
  // id GAINS reads participant reports from.
  zoom_join_url?: string | null;
  zoom_meeting_id?: string | null;
  created_at: string;
};

export type Student = {
  id: string;
  class_id: string;
  name: string;
  code: string;
  // School-issued student number (migration 0046). The same on every class
  // row of one student, across teachers, so one QR code covers every subject.
  student_number?: string | null;
  device_id: string | null;
  // Optional; used only for "your grade is posted" emails (migration 0044).
  email?: string | null;
  created_at: string;
};

export type Session = {
  id: string;
  class_id: string;
  date: string;
  token: string;
  // Self check-in also needs the rotating room code (migration 0049).
  require_room_code?: boolean;
  opened_at: string;
  closed_at: string | null;
};

export type AttendanceMethod = "scan" | "self" | "manual" | "zoom";
export type AttendanceStatus = "present" | "absent" | "excused" | "late";

export type Attendance = {
  id: string;
  class_id: string;
  student_id: string;
  date: string;
  method: AttendanceMethod;
  status: AttendanceStatus;
  recorded_at: string;
};

export type Announcement = {
  id: string;
  class_id: string;
  title: string;
  body: string;
  created_at: string;
};

export type Material = {
  id: string;
  class_id: string;
  title: string;
  description: string | null;
  url: string;
  created_at: string;
};

export type VideoLecture = {
  id: string;
  class_id: string;
  title: string;
  description: string | null;
  video_url: string | null;
  storage_path: string | null;
  published: boolean;
  created_at: string;
};

export type Period = "prelim" | "midterm" | "finals";

export type Assignment = {
  id: string;
  teacher_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  max_score: number;
  period: Period;
  created_at: string;
};

export type AssignmentClass = {
  assignment_id: string;
  class_id: string;
};

export type SubmissionStatus = "missing" | "submitted" | "graded";

export type Submission = {
  id: string;
  assignment_id: string;
  student_id: string;
  status: SubmissionStatus;
  file_path: string | null;
  file_name: string | null;
  score: number | null;
  feedback: string | null;
  updated_at: string;
};

export type ParticipationType = "recitation" | "activity";

export type ParticipationLog = {
  id: string;
  class_id: string;
  student_id: string;
  type: ParticipationType;
  label: string | null;
  score: number | null;
  date: string;
  recorded_at: string;
};

export type GradingConfig = {
  class_id: string;
  weight_attendance: number;
  weight_assignment: number;
  weight_recitation: number;
  weight_quiz: number;
  weight_written: number;
  weight_laboratory: number;
  weight_major_exam: number;
  // 5th Class Standing criterion (see lib/grading-criteria.ts).
  weight_other: number;
  // Per-class display names for the Class Standing criteria.
  criteria_labels: Partial<Record<"quiz" | "recitation" | "written" | "laboratory" | "other", string>> | null;
  use_prelims: boolean;
  prelim_weight: number;
  midterm_weight: number;
  finals_weight: number;
  prelim_end_date: string | null;
  midterm_end_date: string | null;
  // How attendance is graded (lib/attendance-rules.ts, migration 0047);
  // null/absent = the DHVSU template's rules.
  attendance_rules?: AttendanceRules | null;
  show_assignment: boolean;
  show_recitation: boolean;
  show_quiz: boolean;
  show_written: boolean;
  show_laboratory: boolean;
  show_other: boolean;
  show_major_exam: boolean;
  show_attendance: boolean;
  record_card_layout: RecordCardLayout;
  updated_at: string;
};

export type AssessmentCategory = "quiz" | "written" | "laboratory" | "recitation" | "other";

export type Assessment = {
  id: string;
  class_id: string;
  category: AssessmentCategory;
  title: string;
  date: string | null;
  max_score: number;
  period: Period;
  created_at: string;
  // Set on recitation items created from scanner taps (one per class day).
  scan_date?: string | null;
  // Set when the item mirrors an online exam (lib/exam-gradebook-sync.ts).
  source_exam_id?: string | null;
};

export type AssessmentScore = {
  id: string;
  assessment_id: string;
  student_id: string;
  score: number | null;
  updated_at: string;
};

export type MajorExamKind = "written" | "laboratory";

export type MajorExam = {
  id: string;
  class_id: string;
  period: Period;
  // Written (paper) or laboratory exam; a term can have one of each.
  kind: MajorExamKind;
  max_score: number;
  // Number of items, for item analysis (migration 0043); null until set.
  item_count?: number | null;
  // Answer key, one letter A-E per item (migration 0043); null = no key.
  answer_key?: string | null;
  created_at: string;
};

// One student's checked paper for item analysis: the item numbers they got wrong.
export type MajorExamItemResponse = {
  id: string;
  major_exam_id: string;
  student_id: string;
  wrong_items: number[];
  // Letters chosen, one per item ("-" = blank); only when the exam has an answer key.
  answers?: string | null;
  updated_at: string;
};

export type MajorExamScore = {
  id: string;
  major_exam_id: string;
  student_id: string;
  score: number | null;
  updated_at: string;
};

export type DayOfWeek =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday";

export type ScheduleEntry = {
  id: string;
  teacher_id: string;
  school_year: string;
  semester: string;
  day_of_week: DayOfWeek;
  start_time: string;
  end_time: string;
  subject_code: string;
  section: string | null;
  room: string | null;
  created_at: string;
};

export type ScheduleShare = {
  owner_id: string;
  viewer_id: string;
  created_at: string;
};

export type Conversation = {
  id: string;
  name: string | null;
  is_group: boolean;
  created_by: string;
  created_at: string;
};

export type ConversationParticipant = {
  conversation_id: string;
  teacher_id: string;
  last_read_at: string | null;
  // Set by "Delete conversation": this teacher's view hides every message
  // up to this moment (migration 0048).
  cleared_at?: string | null;
  created_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export type MessageReaction = {
  id: string;
  message_id: string;
  teacher_id: string;
  emoji: string;
  created_at: string;
};

export type TeacherOption = {
  id: string;
  full_name: string | null;
  email: string;
};

export type AuditLog = {
  id: string;
  teacher_id: string;
  action: string;
  description: string;
  class_id: string | null;
  created_at: string;
};

export type ExamKind = "quiz" | "major_exam" | "written" | "laboratory";

export const EXAM_KIND_LABEL: Record<ExamKind, string> = {
  quiz: "Quiz",
  major_exam: "Major Exam",
  written: "Written Activity",
  laboratory: "Laboratory Activity",
};

export type Exam = {
  id: string;
  class_id: string;
  title: string;
  description: string | null;
  kind: ExamKind;
  period: Period;
  duration_minutes: number | null;
  published: boolean;
  available_from: string | null;
  available_until: string | null;
  created_at: string;
};

export type QuestionType = "multiple_choice" | "true_false" | "identification" | "essay" | "file_upload";

export type ExamQuestion = {
  id: string;
  exam_id: string;
  prompt: string;
  type: QuestionType;
  points: number;
  order_index: number;
  correct_answer: string | null;
  created_at: string;
};

export type ExamOption = {
  id: string;
  question_id: string;
  label: string;
  is_correct: boolean;
  order_index: number;
};

export type ExamAttempt = {
  id: string;
  exam_id: string;
  student_id: string;
  started_at: string;
  submitted_at: string | null;
  score: number | null;
  total_points: number | null;
  violation_count: number;
  needs_grading: boolean;
  score_seen_at: string | null;
};

export type ExamAnswer = {
  id: string;
  attempt_id: string;
  question_id: string;
  selected_option_id: string | null;
  answer_text: string | null;
  file_path: string | null;
  is_correct: boolean | null;
  points_awarded: number | null;
};

export type ViolationType = "tab_switch" | "window_blur" | "fullscreen_exit" | "copy_paste" | "periodic";

export type ExamViolation = {
  id: string;
  attempt_id: string;
  type: ViolationType;
  occurred_at: string;
  snapshot_path: string | null;
};

// The DHVSU class record's "+" Adjustments column: points added straight
// onto one term grade (migration 0041).
export type GradeAdjustment = {
  id: string;
  class_id: string;
  student_id: string;
  period: Period;
  points: number;
  updated_at: string;
};

// A term's grades made visible in the student portal (migration 0042).
export type GradeRelease = {
  id: string;
  class_id: string;
  period: Period;
  // Set for a release to one student only (migration 0045); null = whole class.
  student_id?: string | null;
  released_at: string;
};
