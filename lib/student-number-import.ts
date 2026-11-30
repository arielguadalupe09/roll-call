import { cellText } from "./email-import";
import { normalizeStudentNumber } from "./student-lookup";
import { NAME_SUFFIXES as SUFFIXES, nameParts, nameTokens as tokens, type NameParts } from "./name-match";

// Bulk "add student numbers" import: rows from an Excel sheet or a Word file,
// each with a student number plus the student's name or code in any layout.
// Names on a registrar's list rarely match the roster word for word -- the
// roster may carry a second given name ("Lim, Marites Joy D." vs "LIM,
// MARITES D."), a suffix ("Garcia, Miguel Jr. T."), or no middle initial --
// so rows are scored against every student instead of requiring every word,
// and each row comes back with how sure the match is. The teacher reviews
// the whole list (and can change any row) before anything is saved.

export type NumberImportStudent = { id: string; name: string; code: string; email?: string | null };

// exact: code, email or every name word agrees. likely: same surname and
// first name, but some words differ -- worth a look. none: no safe match.
export type MatchConfidence = "exact" | "likely" | "none";

export type NumberImportRow = {
  // The row as read, for the review table.
  line: string;
  studentNumber: string;
  studentId: string | null;
  confidence: MatchConfidence;
  // Why a row has no student, or what to check on a likely one.
  note: string | null;
};

// A student number in a cell: digits with optional dashes, dots or single
// spaces between them and a short letter prefix or suffix, with at least 4
// digits ("2021-01234", "2021 01234", "SR-21-0042"). Short row numbers
// ("12.") don't qualify. Cells are searched one at a time, so a row-number
// cell next to the number is never read as part of it.
const NUMBER_IN_TEXT = /(?<![A-Za-z0-9@])(?:[A-Za-z]{1,3}[-.]?)?\d(?:[\d.-]| (?=\d))*\d[A-Za-z]?(?![A-Za-z0-9@])/g;

function findNumber(cells: string[], codes: Set<string>): string | null {
  for (const cell of cells) {
    for (const m of cell.matchAll(NUMBER_IN_TEXT)) {
      const raw = m[0];
      if ((raw.match(/\d/g)?.length ?? 0) < 4) continue;
      if (codes.has(normalizeStudentNumber(raw))) continue; // a student code, not a number
      return raw;
    }
  }
  return null;
}

// How well a row's text names a student: 0 = not them. The surname must be
// there in full and so must the first given name (or its initial); every
// other given name or middle initial that disagrees costs points.
// rowSurname: the row's own "Surname," part when it has one, which must then
// be the student's whole surname ("DELA CRUZ, ..." is never "Cruz, ...").
function nameScore(
  student: NameParts,
  rowWords: Set<string>,
  rowInitials: Set<string>,
  rowSurname: string | null,
): { score: number; exact: boolean } {
  if (!student.surname.length || !student.surname.every((w) => rowWords.has(w))) return { score: 0, exact: false };
  if (rowSurname !== null && rowSurname !== student.surname.join("")) return { score: 0, exact: false };
  const [first, ...others] = student.given;
  if (first && !rowWords.has(first)) return { score: 0, exact: false };
  // A longer surname that fits is the more specific match.
  let score = 10 + 2 * student.surname.length;
  let exact = true;
  for (const w of others) {
    if (rowWords.has(w)) score += 2;
    // A second given name may appear only as its initial.
    else if (rowInitials.has(w[0])) score += 1;
    else {
      score -= 1;
      exact = false;
    }
  }
  for (const i of student.initials) {
    if (rowInitials.has(i) || [...rowWords].some((w) => w[0] === i && !student.surname.includes(w))) score += 1;
    else if (rowInitials.size > 0) {
      // The row has a middle initial, and it's a different one.
      score -= 4;
      exact = false;
    } else exact = false;
  }
  return { score, exact };
}

export function matchStudentNumberRows(rows: unknown[][], students: NumberImportStudent[]): NumberImportRow[] {
  const codes = new Map(students.map((s) => [s.code.toUpperCase(), s]));
  const parts = students.map((s) => ({ student: s, parts: nameParts(s.name) }));
  // A school email often is the student number ("2099100675@school.edu").
  const byEmailNumber = new Map<string, NumberImportStudent>();
  for (const s of students) {
    const local = normalizeStudentNumber(s.email?.split("@")[0]);
    if (/\d{4}/.test(local)) byEmailNumber.set(local, s);
  }

  type Candidate = { row: number; studentId: string; score: number; exact: boolean };
  const result: NumberImportRow[] = [];
  const candidates: Candidate[] = [];

  for (const row of rows) {
    const cells = row.map(cellText).filter(Boolean);
    const raw = findNumber(cells, new Set(codes.keys()));
    if (!raw) continue; // header rows, letterheads, students without a number
    const line = cells.join(" ");
    const studentNumber = normalizeStudentNumber(raw);
    const index = result.length;
    result.push({ line, studentNumber, studentId: null, confidence: "none", note: null });

    const rest = line.replace(raw, " ");
    const byCode = rest
      .split(/[^A-Za-z0-9]+/)
      .map((t) => codes.get(t.toUpperCase()))
      .find(Boolean);
    const byEmail = byEmailNumber.get(studentNumber);
    if (byCode || byEmail) {
      candidates.push({ row: index, studentId: (byCode ?? byEmail)!.id, score: 1000, exact: true });
      continue;
    }

    const all = tokens(rest);
    const rowWords = new Set(all.filter((w) => w.length > 1 && !SUFFIXES.has(w)));
    const rowInitials = new Set(all.filter((w) => w.length === 1));
    // The cell holding "Surname, Given ..." (if any) gives the row's surname.
    const commaCell = cells.map((c) => c.replace(raw, " ")).find((c) => /[A-Za-z]\s*,\s*[A-Za-z]/.test(c));
    const rowSurname = commaCell
      ? tokens(commaCell.slice(0, commaCell.indexOf(",")))
          .filter((w) => !SUFFIXES.has(w))
          .join("")
      : null;
    const scored = parts
      .map((p) => ({ id: p.student.id, ...nameScore(p.parts, rowWords, rowInitials, rowSurname) }))
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score);
    // Two students scoring the same can't be told apart by this row.
    if (scored.length > 1 && scored[0].score === scored[1].score) {
      result[index].note = "Matches more than one student";
      continue;
    }
    for (const c of scored) candidates.push({ row: index, studentId: c.id, score: c.score, exact: c.exact });
  }

  // Best pairs first, each row and each student used once -- so "Cruz, Juan"
  // can't take the row that fits "Dela Cruz, Juan" better.
  candidates.sort((a, b) => b.score - a.score);
  const usedStudents = new Set<string>();
  for (const c of candidates) {
    const r = result[c.row];
    if (r.studentId || usedStudents.has(c.studentId)) continue;
    r.studentId = c.studentId;
    r.confidence = c.exact ? "exact" : "likely";
    r.note = c.exact ? null : "Name differs a little -- check it";
    usedStudents.add(c.studentId);
  }

  // The same number twice in the file: keep neither, the teacher decides.
  const seen = new Map<string, number>();
  result.forEach((r) => seen.set(r.studentNumber, (seen.get(r.studentNumber) ?? 0) + 1));
  for (const r of result) {
    if ((seen.get(r.studentNumber) ?? 0) > 1) {
      r.studentId = null;
      r.confidence = "none";
      r.note = "This number is in the file more than once";
    } else if (!r.studentId && !r.note) {
      r.note = "No student in this class matches";
    }
  }
  return result;
}
