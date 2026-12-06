import type { SupabaseClient } from "@supabase/supabase-js";
import type { Student } from "./types";
import { likelySameStudentName, sameStudentName } from "./name-match";

// One student, one QR code across every subject and teacher: a student's
// school-issued student number (students.student_number, migration 0046) is
// the same on every class row they're enrolled in, so it resolves to all of
// those rows at once. The per-class random `code` keeps working too (it's
// still globally unique), so QR cards printed before student numbers existed
// stay valid.
//
// Spaces, dashes and other punctuation are dropped, so "2021-01234",
// "2021 01234" and "202101234" (a class list vs. a barcode on the school ID)
// are the same number.
export function normalizeStudentNumber(raw: unknown): string {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any, any, any>;

// Rows sharing a student number that actually name the same person. A
// number typed wrong in one class would otherwise join two different
// students -- one would see the other's subjects and grades, and be checked
// in to their classes. Rows are grouped by name (lib/name-match.ts); the
// biggest group wins, and on a tie the group holding the number first. The
// rows left out stay reachable by their own code, and the weekly data audit
// reports the clash so the wrong number gets fixed.
export function consistentEnrollments<T extends { name: string; created_at?: string | null }>(rows: T[]): T[] {
  if (rows.length <= 1) return rows;
  const oldestFirst = [...rows].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
  const groups: T[][] = [];
  for (const row of oldestFirst) {
    const group = groups.find((g) => sameStudentName(g[0].name, row.name));
    if (group) group.push(row);
    else groups.push([row]);
  }
  // Stable sort keeps the oldest group first among equals.
  const keep = new Set([...groups].sort((a, b) => b.length - a.length)[0]);
  return rows.filter((r) => keep.has(r));
}

// Every class row a typed/scanned value stands for: the one row whose code it
// is, else every row with that student number (one per subject, possibly
// across several teachers) that names the same person. Empty when it matches
// nothing.
export async function findEnrollments(supabase: Client, raw: string): Promise<Student[]> {
  const code = raw.trim().toUpperCase();
  if (!code) return [];
  const { data: byCode } = await supabase.from("students").select("*").eq("code", code);
  if (byCode?.length) return byCode as Student[];
  const number = normalizeStudentNumber(raw);
  if (!number) return [];
  const { data: byNumber } = await supabase
    .from("students")
    .select("*")
    .eq("student_number", number)
    .order("created_at", { ascending: false });
  return consistentEnrollments((byNumber as Student[] | null) ?? []);
}

// What a student-side request is about, which decides which of the student's
// class rows it acts as.
export type EnrollmentScope =
  | { classId: string }
  | { examId: string }
  | { assignmentId: string }
  | { attemptId: string };

// The one class row a code / student number acts as for this request, or
// null when it matches no student enrolled in that class (or the attempt
// isn't theirs). Always checked against the request's class, even when the
// value matches a single row, so a student can never act on -- or be
// recorded in -- another subject's exam or assignment.
export async function findStudent(supabase: Client, raw: string, scope: EnrollmentScope): Promise<Student | null> {
  const rows = await findEnrollments(supabase, raw);
  if (!rows.length) return null;

  if ("attemptId" in scope) {
    const { data } = await supabase.from("exam_attempts").select("student_id").eq("id", scope.attemptId).maybeSingle();
    return rows.find((r) => r.id === (data as { student_id: string } | null)?.student_id) ?? null;
  }
  let classId: string | undefined;
  if ("classId" in scope) classId = scope.classId;
  else {
    const table = "examId" in scope ? "exams" : "assignments";
    const id = "examId" in scope ? scope.examId : scope.assignmentId;
    const { data } = await supabase.from(table).select("class_id").eq("id", id).maybeSingle();
    classId = (data as { class_id: string } | null)?.class_id;
  }
  return rows.find((r) => r.class_id === classId) ?? null;
}

// Student numbers that other classes already use for a different person:
// saving one would join this student to someone else's subjects. `others`
// are rows with those numbers outside the class being edited; a number is
// fine when it's new, or when the name agrees with the person the number
// already resolves to (see consistentEnrollments).
export function numberConflicts(
  entries: { studentNumber: string; name: string }[],
  others: { student_number: string | null; name: string; created_at?: string | null }[],
): string[] {
  const byNumber = new Map<string, typeof others>();
  for (const o of others) {
    if (!o.student_number) continue;
    byNumber.set(o.student_number, [...(byNumber.get(o.student_number) ?? []), o]);
  }
  const conflicts = new Set<string>();
  for (const e of entries) {
    const rows = byNumber.get(e.studentNumber);
    if (!rows?.length) continue;
    const owner = consistentEnrollments(rows);
    if (!owner.some((r) => sameStudentName(r.name, e.name))) conflicts.add(e.studentNumber);
  }
  return [...conflicts];
}

// For a clashing number whose owner is probably the same student under a
// different spelling (likelySameStudentName), the owner's name -- so the
// teacher can confirm and save the student under that name instead.
export function numberConflictSuggestions(
  entries: { studentNumber: string; name: string }[],
  others: { student_number: string | null; name: string; created_at?: string | null }[],
): { studentNumber: string; name: string; suggestedName: string }[] {
  const conflicts = new Set(numberConflicts(entries, others));
  const out: { studentNumber: string; name: string; suggestedName: string }[] = [];
  for (const e of entries) {
    if (!conflicts.has(e.studentNumber)) continue;
    const owner = consistentEnrollments(others.filter((o) => o.student_number === e.studentNumber));
    const match = owner.find((r) => likelySameStudentName(r.name, e.name));
    if (match) out.push({ studentNumber: e.studentNumber, name: e.name, suggestedName: match.name });
  }
  return out;
}
