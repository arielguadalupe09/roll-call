// Academic year ("2026-2027") and semester of a class (classes.academic_year,
// classes.semester -- the same fields the class record export uses).

// Philippine school years start around August: from August on it's
// "this year-next year", before that "last year-this year". Takes the
// teacher's local date (call it client-side; the server runs in UTC).
export function currentAcademicYear(date: Date): string {
  const y = date.getFullYear();
  return date.getMonth() >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

// "2026 - 27", "AY 2026-2027", "2026–2027" -> "2026-2027"; anything else is
// kept as typed.
export function normalizeAcademicYear(raw: string | null | undefined): string | null {
  const t = raw?.trim();
  if (!t) return null;
  const m = t.match(/(\d{4})\s*[-–—/]\s*(\d{2,4})/);
  if (!m) return t;
  const start = Number(m[1]);
  let end = m[2].length === 2 ? Math.floor(start / 100) * 100 + Number(m[2]) : Number(m[2]);
  if (end < start) end += 100;
  return `${start}-${end}`;
}

// A few years around the current one, newest first, for pickers.
export function academicYearOptions(date: Date, keep?: string | null): string[] {
  const start = Number(currentAcademicYear(date).slice(0, 4));
  const years = [start + 1, start, start - 1, start - 2, start - 3].map((y) => `${y}-${y + 1}`);
  const kept = normalizeAcademicYear(keep);
  return kept && !years.includes(kept) ? [kept, ...years] : years;
}

export const SEMESTER_OPTIONS = ["1st Semester", "2nd Semester", "Midyear"] as const;

// "First Semester" / "1st sem" / "2nd Semester" / "Summer" -> short label.
export function shortSemester(raw: string | null | undefined): string | null {
  const t = raw?.trim();
  if (!t) return null;
  const l = t.toLowerCase();
  if (/\b(1st|first)\b/.test(l)) return "1st Sem";
  if (/\b(2nd|second)\b/.test(l)) return "2nd Sem";
  if (/\b(3rd|third)\b/.test(l)) return "3rd Sem";
  if (/summer|mid-?year/.test(l)) return "Midyear";
  return t;
}

// "A.Y. 2026-2027 · 1st Sem", or null when neither is set.
export function academicYearLabel(academicYear: string | null | undefined, semester?: string | null): string | null {
  const ay = normalizeAcademicYear(academicYear);
  const sem = shortSemester(semester);
  if (!ay && !sem) return null;
  return [ay ? `A.Y. ${ay}` : null, sem].filter(Boolean).join(" · ");
}

// Semester order within a year: 1st, 2nd, then Midyear; unknown last.
function semesterRank(semester: string | null | undefined): number {
  const s = shortSemester(semester);
  return s === "1st Sem" ? 0 : s === "2nd Sem" ? 1 : s === "3rd Sem" ? 2 : s === "Midyear" ? 3 : 4;
}

// Classes grouped by academic year, newest year first, then by semester
// and name; classes with no year come last under `year: null`.
export function groupByAcademicYear<T extends { name: string; academic_year: string | null; semester: string | null }>(
  classes: T[],
): { year: string | null; classes: T[] }[] {
  const groups = new Map<string | null, T[]>();
  for (const c of classes) {
    const y = normalizeAcademicYear(c.academic_year);
    groups.set(y, [...(groups.get(y) ?? []), c]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a == null ? 1 : b == null ? -1 : b.localeCompare(a)))
    .map(([year, list]) => ({
      year,
      classes: list.sort(
        (a, b) => semesterRank(a.semester) - semesterRank(b.semester) || a.name.localeCompare(b.name),
      ),
    }));
}
