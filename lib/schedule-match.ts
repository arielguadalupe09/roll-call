import type { ClassRow, ScheduleEntry } from "./types";

// Which class a schedule entry is for. Schedule entries (the Schedule page)
// only hold a subject code and a section ("CSS 113", "1A"), not a class id,
// so the Today home matches them to classes by those: the code against the
// class's course code, subject or name, then the section against its name.
// Ambiguous or no match: null (the card still shows, linking to Schedule).

type MatchClass = Pick<ClassRow, "id" | "name" | "subject" | "course_code">;

const norm = (s: string | null | undefined) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

export function matchScheduleToClass<T extends MatchClass>(
  entry: Pick<ScheduleEntry, "subject_code" | "section">,
  classes: T[],
): T | null {
  const code = norm(entry.subject_code);
  if (!code) return null;
  const section = norm(entry.section);
  const byCode = classes.filter(
    (c) => norm(c.course_code) === code || norm(c.subject) === code || norm(c.name).includes(code) || norm(c.subject).startsWith(code),
  );
  if (!section) return byCode.length === 1 ? byCode[0] : null;
  const bySection = byCode.filter((c) => norm(c.name).includes(section) || norm(c.name).endsWith(section.slice(-2)));
  const exact = bySection.filter((c) => norm(c.name).includes(section));
  if (exact.length === 1) return exact[0];
  if (bySection.length === 1) return bySection[0];
  return null;
}
