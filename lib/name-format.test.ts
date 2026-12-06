import { describe, expect, it } from "vitest";
import {
  namesFromImportMatrix,
  namesFromImportRows,
  parseStudentName,
  properCaseName,
  splitDuplicateNames,
  studentsFromImportMatrix,
  studentsFromImportRows,
  toLastNameFirst,
} from "./name-format";
import { normalizeStudentNumber } from "./student-lookup";

describe("toLastNameFirst", () => {
  it("moves a trailing surname to the front and abbreviates the middle name", () => {
    expect(toLastNameFirst("Juan Reyes Cruz")).toBe("Cruz, Juan R.");
  });

  it("keeps a compound surname prefix attached", () => {
    expect(toLastNameFirst("Juan Dela Cruz")).toBe("Dela Cruz, Juan");
    expect(toLastNameFirst("Juan De La Cruz")).toBe("De La Cruz, Juan");
  });

  it("leaves a name with a single given name untouched", () => {
    expect(toLastNameFirst("Cruz, Juan")).toBe("Cruz, Juan");
  });

  it("abbreviates a full middle name even when the input already has a comma", () => {
    // The bug this covers: a teacher typing "Lastname, Firstname Middlename"
    // by hand (matching the app's own placeholder order) skipped
    // reformatting entirely just because a comma was already present.
    expect(toLastNameFirst("Bautista, Raymond Catacutan")).toBe("Bautista, Raymond C.");
    expect(toLastNameFirst("Collado, Lei Ann Rivera")).toBe("Collado, Lei Ann R.");
  });

  it("normalizes an already-abbreviated middle initial instead of re-abbreviating it", () => {
    expect(toLastNameFirst("Badiable, Natalie M.")).toBe("Badiable, Natalie M.");
    expect(toLastNameFirst("Badiable, Natalie M")).toBe("Badiable, Natalie M.");
  });

  it("returns just the surname when nothing follows the comma", () => {
    expect(toLastNameFirst("Cruz,")).toBe("Cruz");
  });
});

describe("namesFromImportRows", () => {
  it("combines separate Last Name / First Name / M.I. columns", () => {
    const rows = [
      { "Last Name": "Andaya", "First Name": "Juan", "M.I.": "R" },
      { "Last Name": "Bautista", "First Name": "Maria", "M.I.": "" },
    ];
    expect(namesFromImportRows(rows)).toEqual(["Andaya, Juan R.", "Bautista, Maria"]);
  });

  it("abbreviates a spelled-out middle name to an initial", () => {
    const rows = [{ "Last Name": "Cruz", "First Name": "Ana", "Middle Name": "Reyes" }];
    expect(namesFromImportRows(rows)).toEqual(["Cruz, Ana R."]);
  });

  it("matches split-name headers regardless of case/spacing/punctuation", () => {
    const rows = [{ SURNAME: "Cruz", "given_name": "Ana" }];
    expect(namesFromImportRows(rows)).toEqual(["Cruz, Ana"]);
  });

  it("punctuates a trailing initial embedded in First Name when there's no separate Middle Name column", () => {
    const rows = [{ "Last Name": "Aguas", "First Name": "Christian D" }];
    expect(namesFromImportRows(rows)).toEqual(["Aguas, Christian D."]);
  });

  it("skips fully blank rows but keeps a last-name-only row", () => {
    const rows = [
      { "Last Name": "Cruz", "First Name": "Ana" },
      { "Last Name": "", "First Name": "" },
      { "Last Name": "Reyes", "First Name": "" },
    ];
    expect(namesFromImportRows(rows)).toEqual(["Cruz, Ana", "Reyes"]);
  });

  it("falls back to a single Name column when there's no split last/first pair", () => {
    const rows = [{ Name: "Juan Dela Cruz" }, { Name: "Cruz, Ana" }];
    expect(namesFromImportRows(rows)).toEqual(["Dela Cruz, Juan", "Cruz, Ana"]);
  });

  it("falls back to the first column when no recognizable name header exists", () => {
    const rows = [{ "Student": "Juan Cruz" }];
    expect(namesFromImportRows(rows)).toEqual(["Cruz, Juan"]);
  });

  it("treats an 'N/A' middle name as no middle name, not a literal initial", () => {
    const rows = [{ "Last Name": "Bondoc", "First Name": "Vincent", "Middle Name": "N/A" }];
    expect(namesFromImportRows(rows)).toEqual(["Bondoc, Vincent"]);
  });

  it("returns an empty list for an empty sheet", () => {
    expect(namesFromImportRows([])).toEqual([]);
  });
});

describe("namesFromImportMatrix", () => {
  it("treats row 1 as the header row when it already looks like one", () => {
    const matrix = [
      ["Last Name", "First Name", "M.I."],
      ["Andaya", "Juan", "R"],
      ["Bautista", "Maria", ""],
    ];
    expect(namesFromImportMatrix(matrix)).toEqual(["Andaya, Juan R.", "Bautista, Maria"]);
  });

  it("skips a letterhead/title block and finds the real header row further down", () => {
    // The shape that broke: an official class-list export with a
    // school-name/course/section block above the actual column headers.
    const matrix = [
      ["Pampanga State University"],
      ["College of Computing Studies"],
      ["CWTS BSHM 1B", "", "", "Official Class List"],
      [],
      ["No.", "Last Name", "First Name", "M.I.", "Student No."],
      [1, "Andaya", "Juan", "R", "2023-00001"],
      [2, "Bautista", "Maria", "", "2023-00002"],
    ];
    expect(namesFromImportMatrix(matrix)).toEqual(["Andaya, Juan R.", "Bautista, Maria"]);
  });

  it("treats every row as a bare name when nothing looks like a header row", () => {
    const matrix = [
      ["Juan Dela Cruz"],
      ["Cruz, Ana"],
    ];
    expect(namesFromImportMatrix(matrix)).toEqual(["Dela Cruz, Juan", "Cruz, Ana"]);
  });

  it("assumes Last/First/Middle column order for a bare no-header multi-column sheet", () => {
    // The actual shape reported broken: no header row at all, just three
    // bare columns (Last Name, First Name, Middle Name), "N/A" standing in
    // for an absent middle name.
    const matrix = [
      ["ALQUIROZ", "SHIELLA MAE", "PINEDA"],
      ["ANDAYA", "SLYTHY CHAYSE", "DIZON"],
      ["BONDOC", "VINCENT", "N/A"],
    ];
    // All-caps class lists come out in proper case, like every other name.
    expect(namesFromImportMatrix(matrix)).toEqual([
      "Alquiroz, Shiella Mae P.",
      "Andaya, Slythy Chayse D.",
      "Bondoc, Vincent",
    ]);
  });

  it("returns an empty list for an empty sheet", () => {
    expect(namesFromImportMatrix([])).toEqual([]);
  });
});

describe("parseStudentName", () => {
  it("splits lastname, firstname, and a trailing middle initial", () => {
    expect(parseStudentName("Cruz, Juan R.")).toEqual({
      lastName: "Cruz",
      firstName: "Juan",
      mi: "R.",
    });
  });

  it("treats the whole remainder as first name when there's no trailing initial", () => {
    expect(parseStudentName("Cruz, Juan Reyes")).toEqual({
      lastName: "Cruz",
      firstName: "Juan Reyes",
      mi: "",
    });
  });
});

describe("splitDuplicateNames", () => {
  it("flags names matching existing ones or earlier entries, ignoring case and punctuation", () => {
    const { fresh, duplicates } = splitDuplicateNames(
      ["Cruz, Juan D.", "cruz juan d", "Reyes, Ana", "Reyes, Ana"],
      ["CRUZ, JUAN D."],
    );
    expect(fresh).toEqual(["Reyes, Ana"]);
    expect(duplicates).toEqual(["Cruz, Juan D.", "cruz juan d", "Reyes, Ana"]);
  });
});

describe("studentsFromImportMatrix", () => {
  it("picks up a Student No. column under a letterhead", () => {
    const matrix = [
      ["Don Honorio Ventura State University"],
      ["No.", "Student No.", "Last Name", "First Name", "Middle Name"],
      [1, "2021-01234", "Cruz", "Juan", "Perez"],
      [2, "2021-05678", "Santos", "Maria", ""],
    ];
    expect(studentsFromImportMatrix(matrix)).toEqual([
      { name: "Cruz, Juan P.", studentNumber: "2021-01234" },
      { name: "Santos, Maria", studentNumber: "2021-05678" },
    ]);
  });

  it("reads a headerless list whose first column is student numbers", () => {
    const matrix = [
      ["2021-01234", "Cruz", "Juan", "Perez"],
      ["2021-05678", "Santos", "Maria", ""],
    ];
    expect(studentsFromImportMatrix(matrix)).toEqual([
      { name: "Cruz, Juan P.", studentNumber: "2021-01234" },
      { name: "Santos, Maria", studentNumber: "2021-05678" },
    ]);
  });

  it("leaves the number null without a number column", () => {
    expect(studentsFromImportMatrix([["Cruz", "Juan", "Perez"]])).toEqual([
      { name: "Cruz, Juan P.", studentNumber: null },
    ]);
  });

  it("reads a Name column next to an ID Number column", () => {
    const matrix = [
      ["ID Number", "Name"],
      ["202101234", "Juan Perez Cruz"],
    ];
    expect(studentsFromImportMatrix(matrix)).toEqual([{ name: "Cruz, Juan P.", studentNumber: "202101234" }]);
  });
});

describe("normalizeStudentNumber", () => {
  it("drops spaces, dashes and dots and uppercases", () => {
    expect(normalizeStudentNumber(" 2021-01234 ")).toBe("202101234");
    expect(normalizeStudentNumber("2021 01234")).toBe("202101234");
    expect(normalizeStudentNumber("sr-21.0042a")).toBe("SR210042A");
    expect(normalizeStudentNumber(null)).toBe("");
  });
});

describe("properCaseName", () => {
  it("fixes all-caps and all-lowercase names", () => {
    expect(properCaseName("DELA CRUZ, JUAN M.")).toBe("Dela Cruz, Juan M.");
    expect(properCaseName("de guzman, maria clara")).toBe("De Guzman, Maria Clara");
    expect(properCaseName("SANTOS-REYES, ANA")).toBe("Santos-Reyes, Ana");
    expect(properCaseName("O'NEIL, PATRICK")).toBe("O'Neil, Patrick");
    expect(properCaseName("PEÑA, NIÑO")).toBe("Peña, Niño");
    expect(properCaseName("CRUZ, MA. LUISA")).toBe("Cruz, Ma. Luisa");
    expect(properCaseName("STA.MARIA, ANGEL N.")).toBe("Sta.Maria, Angel N.");
    expect(properCaseName("STA. MARIA, ANGEL N.")).toBe("Sta. Maria, Angel N.");
  });

  it("keeps initials used as a given name, but not a surname like Ng", () => {
    expect(properCaseName("MORALES, KC Mae D.")).toBe("Morales, KC Mae D.");
    expect(properCaseName("Torres, LJ")).toBe("Torres, LJ");
    expect(properCaseName("NG, JOHN")).toBe("Ng, John");
    expect(properCaseName("CURAYAG, Teody S. JR.")).toBe("Curayag, Teody S. Jr.");
  });

  it("keeps suffixes right", () => {
    expect(properCaseName("REYES, JOSE JR.")).toBe("Reyes, Jose Jr.");
    expect(properCaseName("garcia, pedro iii")).toBe("Garcia, Pedro III");
  });

  it("keeps a word someone deliberately wrote in mixed case", () => {
    expect(properCaseName("McArthur, JOHN")).toBe("McArthur, John");
    expect(properCaseName("Abdon, Sabrina Krista R.")).toBe("Abdon, Sabrina Krista R.");
  });

  it("is applied when names are formatted for the roster", () => {
    expect(toLastNameFirst("JUAN SANTOS DELA CRUZ")).toBe("Dela Cruz, Juan S.");
    expect(studentsFromImportRows([{ "Last Name": "BALUYUT", "First Name": "MARK LESTER", "Middle Name": "MANALO" }])[0].name).toBe(
      "Baluyut, Mark Lester M.",
    );
  });
});
