// Reformats a freely-typed name into "Lastname, Firstname M.I." for the
// class roster -- the format every other part of this app (record cards,
// QR sheets, the manual-add placeholder) assumes. Recognizes common
// Filipino/Spanish compound surname prefixes (e.g. "Dela Cruz", "De Guzman",
// "San Juan") so they aren't split apart from their surname, and abbreviates
// a trailing middle name down to its initial (a lone given name is left
// alone -- "Cruz, Juan" stays "Cruz, Juan", not "Cruz, J."). Runs even when
// the input already contains a comma, since teachers routinely type
// "Lastname, Firstname Middlename" by hand without abbreviating it
// themselves.
const TWO_WORD_PREFIXES = new Set(["de la", "de los", "de las"]);
const ONE_WORD_PREFIXES = new Set([
  "dela",
  "delos",
  "delas",
  "de",
  "del",
  "san",
  "santa",
  "santo",
  "mc",
  "mac",
  "van",
  "von",
  "st",
  "st.",
]);

function looksLikeInitial(word: string): boolean {
  return /^[A-Za-z]{1,3}\.?$/.test(word);
}

// "Raymond Catacutan" -> "Raymond C."; "Lei Ann Rivera" -> "Lei Ann R.";
// a single word, or a trailing word that already looks like an initial
// ("Natalie M."), is left as-is.
function abbreviateMiddleName(words: string[]): string {
  if (words.length < 2) return words.join(" ");
  const last = words[words.length - 1];
  const abbreviated = looksLikeInitial(last)
    ? `${last.replace(/\.$/, "")}.`
    : `${last[0].toUpperCase()}.`;
  return [...words.slice(0, -1), abbreviated].join(" ");
}

// Proper case for a person's name, so a class list typed or exported in
// ALL CAPS ("DELA CRUZ, JUAN M.") or all lowercase reads the same as
// everyone else's ("Dela Cruz, Juan M."). Word by word: a word that's
// already mixed case ("McArthur", "DeLeon") is the person's own spelling
// and is kept. Handles hyphens ("Santos-Reyes"), O' names ("O'Neil"),
// suffixes ("Jr.", "Sr.") and roman numerals ("III"); every word is
// capitalized, Filipino particles included ("Dela Cruz", "De Guzman").
const ROMAN_SUFFIX = /^(ii|iii|iv|v|vi)\.?$/i;

function capitalizeSegment(seg: string): string {
  const lower = seg.toLocaleLowerCase();
  // O'Neil, D'Angelo: capitalize after the apostrophe too.
  const m = lower.match(/^(\p{L})(['’])(\p{L}.*)$/u);
  if (m) return `${m[1].toLocaleUpperCase()}${m[2]}${m[3][0].toLocaleUpperCase()}${m[3].slice(1)}`;
  // First letter, plus a letter right after a period ("Sta.Maria").
  return lower.replace(/(^|\.)([^\p{L}]*)(\p{L})/gu, (_, dot, gap, c) => `${dot}${gap}${c.toLocaleUpperCase()}`);
}

// Initials used as a given name ("KC", "LJ", "JB"): two or three letters,
// no vowels. Only after the comma, so a surname like "NG" still becomes "Ng".
const GIVEN_INITIALS = /^[B-DF-HJ-NP-TV-XZ]{2,3}\.?$/;

function properCaseWord(word: string): string {
  const letters = word.replace(/[^\p{L}]/gu, "");
  if (!letters) return word;
  const mixed = letters !== letters.toLocaleUpperCase() && letters !== letters.toLocaleLowerCase();
  if (mixed) return word;
  if (ROMAN_SUFFIX.test(word)) return word.toUpperCase();
  return word.split("-").map(capitalizeSegment).join("-");
}

export function properCaseName(name: string): string {
  let afterComma = false;
  return name
    .split(/(\s+|,)/)
    .map((part) => {
      if (part === ",") afterComma = true;
      if (/^(\s+|,)$/.test(part) || !part) return part;
      if (afterComma && GIVEN_INITIALS.test(part) && !/^(jr|sr)\.?$/i.test(part)) return part;
      return properCaseWord(part);
    })
    .join("");
}

export function toLastNameFirst(rawName: string): string {
  const trimmed = properCaseName(rawName.trim().replace(/\s+/g, " "));
  if (!trimmed) return trimmed;

  if (trimmed.includes(",")) {
    const commaIndex = trimmed.indexOf(",");
    const lastName = trimmed.slice(0, commaIndex).trim();
    const rest = trimmed.slice(commaIndex + 1).trim();
    if (!rest) return lastName;
    return `${lastName}, ${abbreviateMiddleName(rest.split(" "))}`;
  }

  const words = trimmed.split(" ");
  if (words.length < 2) return trimmed;

  let surnameStartIndex = words.length - 1;

  if (words.length >= 3) {
    const lastTwoLower = words.slice(-3, -1).join(" ").toLowerCase();
    if (TWO_WORD_PREFIXES.has(lastTwoLower)) {
      surnameStartIndex = words.length - 3;
    }
  }

  if (surnameStartIndex === words.length - 1) {
    const precedingWord = words[words.length - 2]
      .toLowerCase()
      .replace(/\.$/, "");
    if (ONE_WORD_PREFIXES.has(precedingWord)) {
      surnameStartIndex = words.length - 2;
    }
  }

  const surname = words.slice(surnameStartIndex).join(" ");
  const givenWords = words.slice(0, surnameStartIndex);
  return givenWords.length > 0
    ? `${surname}, ${abbreviateMiddleName(givenWords)}`
    : surname;
}

export const normalizeHeader = (k: string) => k.trim().toLowerCase().replace(/[^a-z]/g, "");

export const LAST_NAME_HEADERS = new Set(["lastname", "surname", "familyname"]);
export const FIRST_NAME_HEADERS = new Set(["firstname", "givenname"]);
export const MIDDLE_NAME_HEADERS = new Set([
  "middlename",
  "middleinitial",
  "mi",
  "middle",
]);
export const FULL_NAME_HEADERS = new Set(["name", "fullname", "studentname"]);
// Headers (letters only, per normalizeHeader) of a class list's student
// number column -- "Student No.", "ID Number", "Stud. No", "SR Code", ...
export const STUDENT_NUMBER_HEADERS = new Set([
  "studentno",
  "studentnumber",
  "studentnum",
  "studno",
  "studnumber",
  "studentid",
  "studid",
  "studentidno",
  "studentidnumber",
  "idno",
  "idnumber",
  "id",
  "srcode",
]);

// One imported row: the roster name, plus the student number when the
// class list has a student number column.
export type ImportedStudent = { name: string; studentNumber: string | null };

// A cell that reads as a student number: at least 4 digits, nothing but
// digits, letters, dashes, spaces or dots ("2021-01234", "2021 01234").
function looksLikeStudentNumber(cell: unknown): boolean {
  const text = String(cell ?? "").trim();
  return /^[A-Za-z0-9][A-Za-z0-9 .-]*$/.test(text) && (text.match(/\d/g)?.length ?? 0) >= 4;
}

function cleanStudentNumber(cell: unknown): string | null {
  const text = String(cell ?? "").trim();
  return text ? text : null;
}

// Builds "Lastname, Firstname M.I." roster names from an imported
// spreadsheet's rows. Many school class-list templates (including this
// app's own DHVSU export) use separate Last Name / First Name / M.I.
// columns rather than one combined "Name" column -- picking up only the
// first column in that case silently drops every student's first and
// middle name, so this checks for the split-column shape first and only
// falls back to a single free-text name column when it isn't present.
export function namesFromImportRows(rows: Record<string, unknown>[]): string[] {
  return studentsFromImportRows(rows).map((s) => s.name);
}

export function studentsFromImportRows(rows: Record<string, unknown>[]): ImportedStudent[] {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  const numberKey = keys.find((k) => STUDENT_NUMBER_HEADERS.has(normalizeHeader(k)));
  const withNumber = (r: Record<string, unknown>, name: string): ImportedStudent => ({
    name,
    studentNumber: numberKey ? cleanStudentNumber(r[numberKey]) : null,
  });

  const lastNameKey = keys.find((k) => LAST_NAME_HEADERS.has(normalizeHeader(k)));
  const firstNameKey = keys.find((k) => FIRST_NAME_HEADERS.has(normalizeHeader(k)));

  if (lastNameKey && firstNameKey) {
    const middleNameKey = keys.find((k) => MIDDLE_NAME_HEADERS.has(normalizeHeader(k)));
    return rows
      .map((r) => {
        const last = String(r[lastNameKey] ?? "").trim();
        const first = String(r[firstNameKey] ?? "").trim();
        const middleRaw = middleNameKey ? String(r[middleNameKey] ?? "").trim() : "";
        const isPlaceholder = normalizeHeader(middleRaw) === "na";
        if (!last && !first) return withNumber(r, "");

        // A separate Middle Name column is authoritative -- trust the split
        // and don't second-guess First Name's own words. Without one, some
        // class-list exports still cram a trailing initial into First Name
        // itself (e.g. "Christian D"), so run it through the same
        // trailing-word abbreviation the single-column fallback uses,
        // rather than passing it through unpunctuated.
        const given =
          middleRaw && !isPlaceholder
            ? `${first} ${middleRaw[0].toUpperCase()}.`.trim()
            : abbreviateMiddleName(first.split(" ").filter(Boolean));
        return withNumber(r, properCaseName([last, given].filter(Boolean).join(", ")));
      })
      .filter((s) => s.name.length > 0);
  }

  const nameKey =
    keys.find((k) => FULL_NAME_HEADERS.has(normalizeHeader(k))) ?? keys.find((k) => k !== numberKey) ?? keys[0];
  return rows
    .map((r) => withNumber(r, String(r[nameKey] ?? "").trim()))
    .filter((s) => s.name.length > 0)
    .map((s) => ({ ...s, name: toLastNameFirst(s.name) }));
}

const HEADER_SEARCH_ROWS = 20;

function looksLikeHeaderRow(row: unknown[]): boolean {
  return row.some((cell) => {
    const key = normalizeHeader(String(cell ?? ""));
    return LAST_NAME_HEADERS.has(key) || FIRST_NAME_HEADERS.has(key) || FULL_NAME_HEADERS.has(key);
  });
}

// Official school class-list exports are rarely a clean header-in-row-1
// table -- there's often a letterhead/title block (school name, course,
// section) above the real column headers. Reading row 1 as the header row
// in that case picks up junk keys and every name column gets missed, which
// is exactly what happened importing a DHVSU-style class list. This scans
// the first few rows for the one that actually looks like a name header
// row instead of assuming it's row 1, then hands off to namesFromImportRows.
export function namesFromImportMatrix(matrix: unknown[][]): string[] {
  return studentsFromImportMatrix(matrix).map((s) => s.name);
}

export function studentsFromImportMatrix(matrix: unknown[][]): ImportedStudent[] {
  if (matrix.length === 0) return [];

  const searchLimit = Math.min(matrix.length, HEADER_SEARCH_ROWS);
  let headerRowIndex = -1;
  for (let i = 0; i < searchLimit; i++) {
    if (looksLikeHeaderRow(matrix[i])) {
      headerRowIndex = i;
      break;
    }
  }

  if (headerRowIndex === -1) {
    const columnCount = Math.max(0, ...matrix.map((row) => row.length));

    // A first column of student numbers (most non-empty rows look like
    // one) shifts the name columns one to the right.
    const filled = matrix.filter((row) => String(row[0] ?? "").trim());
    const numberFirst =
      columnCount >= 2 && filled.length > 0 && filled.filter((row) => looksLikeStudentNumber(row[0])).length >= filled.length * 0.8;
    const offset = numberFirst ? 1 : 0;

    if (columnCount - offset >= 2) {
      // No header row, but multiple bare columns -- the common shape for
      // this app's class lists (and the one that broke on a real import):
      // Last Name, First Name, [Middle Name], with no header labeling them
      // at all. Assumes that fixed column order rather than guessing.
      const rows: Record<string, unknown>[] = matrix.map((row) => ({
        ...(numberFirst ? { "Student No.": row[0] ?? "" } : {}),
        "Last Name": row[offset] ?? "",
        "First Name": row[offset + 1] ?? "",
        "Middle Name": row[offset + 2] ?? "",
      }));
      return studentsFromImportRows(rows);
    }
    if (numberFirst) {
      // Student number, then one full name per row.
      return studentsFromImportRows(
        matrix.map((row) => ({ "Student No.": row[0] ?? "", Name: row[1] ?? "" })),
      );
    }

    // A single bare column, no header -- e.g. one full name per row.
    // Treat every row (including the first) as a name instead of
    // discarding row 1 as a bogus header, which would drop its student.
    return matrix
      .map((row) => row.map((cell) => String(cell ?? "").trim()).filter(Boolean).join(" "))
      .filter((n) => n.length > 0)
      .map((n) => ({ name: toLastNameFirst(n), studentNumber: null }));
  }

  const headerRow = matrix[headerRowIndex].map((cell) => String(cell ?? "").trim());
  const rows: Record<string, unknown>[] = matrix
    .slice(headerRowIndex + 1)
    .filter((row) => row.some((cell) => String(cell ?? "").trim() !== ""))
    .map((row) => {
      const record: Record<string, unknown> = {};
      headerRow.forEach((key, i) => {
        if (key) record[key] = row[i] ?? "";
      });
      return record;
    });

  return studentsFromImportRows(rows);
}

// Splits a "Lastname, Firstname M.I." roster name back into parts for
// printable forms (e.g. the Student Individual Record Card's separate
// FIRST NAME / LAST NAME / M.I cells). The trailing token is treated as a
// middle initial only if it looks like one ("L." or similar).
export function parseStudentName(name: string): {
  lastName: string;
  firstName: string;
  mi: string;
} {
  const commaIndex = name.indexOf(",");
  if (commaIndex === -1) return { lastName: name.trim(), firstName: "", mi: "" };

  const lastName = name.slice(0, commaIndex).trim();
  const rest = name.slice(commaIndex + 1).trim();
  const parts = rest.split(/\s+/).filter(Boolean);

  if (parts.length === 0) return { lastName, firstName: "", mi: "" };

  const last = parts[parts.length - 1];

  if (parts.length > 1 && looksLikeInitial(last)) {
    return { lastName, firstName: parts.slice(0, -1).join(" "), mi: last };
  }
  return { lastName, firstName: rest, mi: "" };
}

// Case/spacing/punctuation-insensitive identity for a student name, used to
// spot the same person being added to a class twice (only `code` is unique
// in the schema, so nothing else prevents it).
export function nameKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Splits `names` into ones safe to add and ones that duplicate either an
// existing name or an earlier entry in the same list.
export function splitDuplicateNames(
  names: string[],
  existing: string[],
): { fresh: string[]; duplicates: string[] } {
  const seen = new Set(existing.map(nameKey));
  const fresh: string[] = [];
  const duplicates: string[] = [];
  for (const name of names) {
    const key = nameKey(name);
    if (seen.has(key)) {
      duplicates.push(name);
    } else {
      seen.add(key);
      fresh.push(name);
    }
  }
  return { fresh, duplicates };
}
