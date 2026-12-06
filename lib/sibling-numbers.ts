import { sameStudentName } from "./name-match";

// Student numbers the teacher already entered in another of their classes,
// for students in this class who don't have one yet -- so a student in
// both CSS 113 and CWTS gets the same "all subjects" QR code without the
// teacher importing the numbers twice. Only unambiguous matches: a student
// whose name matches rows with different numbers, a number two students
// here would both get, or a number already used in this class is skipped.

export type SiblingStudent = { id: string; name: string; student_number?: string | null };
export type SiblingRow = { name: string; student_number: string; className: string };
export type SiblingMatch = { studentId: string; studentNumber: string; className: string };

export function numbersFromOtherClasses(students: SiblingStudent[], others: SiblingRow[]): SiblingMatch[] {
  const usedHere = new Set(students.map((s) => s.student_number).filter(Boolean));
  const candidates: SiblingMatch[] = [];
  for (const s of students) {
    if (s.student_number) continue;
    const hits = others.filter((o) => sameStudentName(s.name, o.name));
    const numbers = new Set(hits.map((h) => h.student_number));
    if (numbers.size !== 1) continue;
    const [number] = numbers;
    if (usedHere.has(number)) continue;
    candidates.push({ studentId: s.id, studentNumber: number, className: hits[0].className });
  }
  const count = new Map<string, number>();
  for (const c of candidates) count.set(c.studentNumber, (count.get(c.studentNumber) ?? 0) + 1);
  return candidates.filter((c) => count.get(c.studentNumber) === 1);
}
