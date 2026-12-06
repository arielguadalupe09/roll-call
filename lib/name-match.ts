// Loose name comparison for telling whether two spellings of a student's
// name are the same person. Teachers type the same student differently
// ("Lim, Marites Joy D." vs "LIM, MARITES D.", "Garcia, Miguel Jr. T."
// vs "Garcia, Miguel T."), so exact comparison is too strict -- but a
// student number shared by two rows must never join two different people,
// so the surname and first given name always have to agree.

export const NAME_SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v"]);

export function nameTokens(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export type NameParts = { surname: string[]; given: string[]; initials: string[] };

// "Dela Cruz, Paolo Andres L." -> surname [dela, cruz], given [paolo,
// andres], initials [l]. Suffixes are dropped; a name without a comma is
// read as "Firstname ... Lastname".
export function nameParts(name: string): NameParts {
  const comma = name.indexOf(",");
  const surname = nameTokens(comma >= 0 ? name.slice(0, comma) : name.split(/\s+/).slice(-1).join(" ")).filter(
    (w) => !NAME_SUFFIXES.has(w),
  );
  const rest = nameTokens(comma >= 0 ? name.slice(comma + 1) : name.split(/\s+/).slice(0, -1).join(" ")).filter(
    (w) => !NAME_SUFFIXES.has(w),
  );
  return {
    surname,
    given: rest.filter((w) => w.length > 1),
    initials: rest.filter((w) => w.length === 1),
  };
}

// Same person, as far as the names can tell: the whole surname matches
// (spaces ignored, so "Dela Cruz" = "DelaCruz" but never "Cruz"), the first
// given name matches, and the middle initials don't contradict each other
// (either side may leave it out). An extra second given name or a "Jr." on
// one side is fine.
// A surname and first name typed the wrong way round ("Test Student" read
// as "Student, Test" vs "Test, Student") also count as the same person.
export function sameStudentName(a: string, b: string): boolean {
  const pa = nameParts(a);
  const pb = nameParts(b);
  if (!pa.surname.length || !pb.surname.length) return false;
  const sameOrder = pa.surname.join("") === pb.surname.join("") && (pa.given[0] ?? "") === (pb.given[0] ?? "");
  const swapped = pa.surname.join("") === pb.given[0] && pb.surname.join("") === pa.given[0];
  if (!sameOrder && !swapped) return false;
  if (pa.initials.length && pb.initials.length) {
    const lastA = pa.initials[pa.initials.length - 1];
    const lastB = pb.initials[pb.initials.length - 1];
    if (lastA !== lastB) return false;
  }
  return true;
}

// Probably the same person, typed with a different given name: the whole
// surname matches and the two share at least one given name ("Salvador,
// Andrei B." vs "Salvador, John Andrei B."), with middle initials not
// contradicting. Too loose to join records on its own -- only used to ask
// the teacher "is this the same student?" before a student number clash.
export function likelySameStudentName(a: string, b: string): boolean {
  if (sameStudentName(a, b)) return true;
  const pa = nameParts(a);
  const pb = nameParts(b);
  if (!pa.surname.length || pa.surname.join("") !== pb.surname.join("")) return false;
  if (!pa.given.some((w) => pb.given.includes(w))) return false;
  if (pa.initials.length && pb.initials.length) {
    if (pa.initials[pa.initials.length - 1] !== pb.initials[pb.initials.length - 1]) return false;
  }
  return true;
}
